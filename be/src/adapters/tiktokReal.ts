import type { FrameLocator, Page } from 'playwright';
import { env } from '../config/env.js';
import type { MetricsResult, Platform, PlatformAdapter, PublishInput, PublishResult } from './types.js';
import { withBrowser, saveDebugShot } from './browser.js';

type Scope = Page | FrameLocator;

/**
 * Đăng THẬT lên TikTok bằng cookie qua Playwright (web tiktok.com).
 *
 * ⚠️ Lưu ý:
 *  - TikTok có thể chặn bot/yêu cầu captcha (nhất là headless) → đăng có thể thất bại.
 *    Khi thất bại sẽ THROW (post chuyển 'failed' + lưu lỗi), KHÔNG báo thành công giả.
 *  - Cấu trúc trang TikTok hay đổi → có thể cần chỉnh selector. Mỗi lần lỗi sẽ lưu
 *    ảnh chụp màn hình trong thư mục debug để gỡ.
 */
export class TikTokPlaywrightAdapter implements PlatformAdapter {
  readonly platform: Platform = 'tiktok';

  async validateCookie(cookie: string): Promise<boolean> {
    try {
      return await withBrowser(cookie, async (page) => {
        await page.goto(env.tiktokUploadUrl, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForTimeout(3000);
        return !/\/login/i.test(page.url());
      });
    } catch (err) {
      // Không xác định được (lỗi hạ tầng) → không chặn lưu account.
      console.warn('[tiktok] validateCookie không chắc chắn:', err instanceof Error ? err.message : err);
      return true;
    }
  }

  async publish(cookie: string, input: PublishInput): Promise<PublishResult> {
    return withBrowser(cookie, async (page) => {
      try {
        await page.goto(env.tiktokUploadUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForTimeout(3000);

        if (/\/login/i.test(page.url())) {
          throw new Error('Cookie không đăng nhập được (bị chuyển tới trang login) — hãy cập nhật cookie.');
        }

        const scope = await findUploadScope(page);

        // Bắt ID/URL bài đăng thật từ response mạng khi đăng (chính xác hơn là đoán từ danh sách).
        const captured: { id: string | null; url: string | null } = { id: null, url: null };
        page.on('response', async (resp) => {
          try {
            const u = resp.url();
            if (!/create|publish|post|aweme|project|item/i.test(u)) return;
            if (!(resp.headers()['content-type'] ?? '').includes('json')) return;
            const data = await resp.json().catch(() => null);
            if (!data) return;
            const id = deepFind(data, ['aweme_id', 'awemeId', 'item_id', 'itemId']);
            const url = deepFind(data, ['share_url', 'shareUrl']);
            if (id && !captured.id) captured.id = String(id);
            if (url && !captured.url) captured.url = String(url);
          } catch {
            /* bỏ qua response không parse được */
          }
        });

        // 1) Chọn file video.
        const fileInput = scope.locator('input[type="file"]').first();
        await fileInput.waitFor({ state: 'attached', timeout: 30000 }).catch(() => {
          throw new Error('Không tìm thấy ô chọn file trên trang upload (TikTok có thể đã đổi giao diện hoặc chặn).');
        });
        await fileInput.setInputFiles(input.video.filePath);

        // 2) Chờ xử lý video + ô soạn caption hiện ra.
        const editor = scope.locator('div[contenteditable="true"], .public-DraftEditor-content').first();
        await editor.waitFor({ state: 'visible', timeout: 120000 }).catch(() => {
          throw new Error('Video không xử lý xong hoặc trình soạn caption không hiện (timeout).');
        });

        // Đóng các modal/popup che màn hình (TUXModal) trước khi thao tác.
        // Modal "Turn on automatic content checks?" thường hiện ngay sau khi upload xong.
        await page.waitForTimeout(2000);
        await dismissModals(page);

        // 3) Nhập caption — focus bằng JS để không bị overlay chặn click.
        await editor.evaluate((el) => (el as HTMLElement).focus()).catch(() => {});
        await page.waitForTimeout(300);
        await page.keyboard.press('Control+A');
        await page.keyboard.press('Delete');
        await page.keyboard.type(buildCaption(input), { delay: 15 });
        await page.waitForTimeout(2000);

        // 4) Đóng modal lần nữa rồi bấm Post (chờ nút bật).
        await dismissModals(page);
        const postBtn = scope.getByRole('button', { name: /^\s*(post|đăng)\s*$/i }).first();
        await postBtn.waitFor({ state: 'visible', timeout: 30000 }).catch(() => {
          throw new Error('Không tìm thấy nút Đăng (Post).');
        });
        for (let i = 0; i < 60; i++) {
          if (!(await postBtn.isDisabled().catch(() => false))) break;
          await page.waitForTimeout(2000);
        }
        await dismissModals(page);
        await postBtn.click({ timeout: 30000 }).catch(async () => {
          // Nếu vẫn bị che, thử đóng modal rồi click lần cuối.
          await dismissModals(page);
          await postBtn.click({ timeout: 15000 });
        });

        // 5) Xác nhận thành công.
        if (!(await waitForSuccess(page))) {
          throw new Error('Không xác nhận được đăng thành công (có thể bị captcha/chặn hoặc cần thao tác thủ công).');
        }

        // 6) Lấy URL/ID đúng của bài vừa đăng (ưu tiên dữ liệu bắt từ network).
        await page.waitForTimeout(3000);
        return await capturePostedUrl(page, captured);
      } catch (err) {
        const shot = await saveDebugShot(page, 'tiktok-publish-fail');
        const msg = err instanceof Error ? err.message : String(err);
        throw new Error(`${msg}${shot ? ` — ảnh gỡ lỗi: ${shot}` : ''}`);
      }
    });
  }

  async getMetrics(cookie: string, idOrUrl: string): Promise<MetricsResult> {
    try {
      return await withBrowser(cookie, async (page) => {
        const isUrl = idOrUrl.startsWith('http');
        const id = (idOrUrl.match(/(?:video|photo)\/(\d+)/) ?? [])[1] ?? (isUrl ? '' : idOrUrl);
        let handle: string | null = (idOrUrl.match(/@([^/?]+)/) ?? [])[1] ?? null;
        const url = isUrl ? idOrUrl : `https://www.tiktok.com/@me/video/${id}`;

        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
        await page.waitForTimeout(2500);

        // 1) Ưu tiên: đọc chỉ số từ JSON nhúng trong trang (gồm cả playCount = view).
        const embedded = await readEmbeddedStats(page, id);
        if (embedded && (embedded.views || embedded.likes || embedded.comments)) {
          return embedded;
        }

        // 2) Fallback: đọc từ DOM (like/comment/share) + view lấy từ lưới profile.
        const likes = await readCount(page, '[data-e2e="like-count"]');
        const comments = await readCount(page, '[data-e2e="comment-count"]');
        const shares = await readCount(page, '[data-e2e="share-count"]');
        if (!handle) handle = await getHandle(page);
        let views = embedded?.views ?? 0;
        if (!views && handle && id) {
          views = await readViewsFromProfile(page, handle, id);
        }

        return { views, likes, comments, shares };
      });
    } catch (err) {
      console.warn('[tiktok] getMetrics lỗi:', err instanceof Error ? err.message : err);
      return { views: 0, likes: 0, comments: 0, shares: 0 };
    }
  }
}

function buildCaption(input: PublishInput): string {
  const tags = input.hashtags.map((h) => `#${h.replace(/^#/, '')}`).join(' ');
  return [input.caption?.trim(), tags].filter(Boolean).join(' ').trim() || ' ';
}

// Đóng các modal/popup của TikTok che lên trình soạn thảo.
// Ví dụ phổ biến: "Turn on automatic content checks?" → bấm Cancel.
// Bám theo role nút (bền vững bất kể tên class/cấu trúc container).
const DISMISS_NAMES = [
  /^cancel$/i,
  /^hủy$/i,
  /^huỷ$/i,
  /^not now$/i,
  /^để sau$/i,
  /^skip$/i,
  /^bỏ qua$/i,
  /^maybe later$/i,
  /^no thanks$/i,
  /^close$/i,
  /^đóng$/i,
  /^got it$/i,
  /^đã hiểu$/i,
];

async function hasModal(page: Page): Promise<boolean> {
  const dialog = (await page.getByRole('dialog').count().catch(() => 0)) > 0;
  const overlay = (await page.locator('.TUXModal-overlay, [data-floating-ui-portal]').count().catch(() => 0)) > 0;
  return dialog || overlay;
}

export async function dismissModals(page: Page): Promise<void> {
  for (let i = 0; i < 6; i++) {
    if (!(await hasModal(page))) return;

    let clicked = false;

    // 1) Nút có tên phủ định/đóng (Cancel, Hủy, Close…).
    for (const re of DISMISS_NAMES) {
      const btn = page.getByRole('button', { name: re }).first();
      if ((await btn.count().catch(() => 0)) > 0 && (await btn.isVisible().catch(() => false))) {
        await btn.click({ force: true, timeout: 5000 }).catch(() => {});
        clicked = true;
        break;
      }
    }

    // 2) Nút đóng dấu X (aria-label / data-e2e).
    if (!clicked) {
      const x = page.locator('[aria-label="Close"], [data-e2e="modal-close-inner-button"]').first();
      if ((await x.count().catch(() => 0)) > 0 && (await x.isVisible().catch(() => false))) {
        await x.click({ force: true, timeout: 5000 }).catch(() => {});
        clicked = true;
      }
    }

    // 3) Cuối cùng: Escape.
    if (!clicked) await page.keyboard.press('Escape').catch(() => {});

    await page.waitForTimeout(1000);
  }
}

async function findUploadScope(page: Page): Promise<Scope> {
  const iframeSel = 'iframe[src*="upload"], iframe[data-tt*="upload"]';
  if ((await page.locator(iframeSel).count().catch(() => 0)) > 0) {
    return page.frameLocator(iframeSel);
  }
  return page;
}

async function waitForSuccess(page: Page): Promise<boolean> {
  const patterns = [/uploaded/i, /has been posted/i, /Manage your posts/i, /đã đăng/i, /tải lên thành công/i, /your videos/i];
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    if (/tiktokstudio\/content|\/content/i.test(page.url())) return true;
    for (const p of patterns) {
      if ((await page.getByText(p).count().catch(() => 0)) > 0) return true;
    }
    await page.waitForTimeout(2000);
  }
  return false;
}

async function capturePostedUrl(
  page: Page,
  captured: { id: string | null; url: string | null }
): Promise<PublishResult> {
  // 1) Tốt nhất: share_url bắt được từ network khi đăng.
  if (captured.url) {
    const m = captured.url.match(/(?:video|photo)\/(\d+)/);
    return { platformPostId: m?.[1] ?? captured.url, publishedUrl: captured.url };
  }

  // 2) Có aweme_id → tìm đúng link chứa ID đó trên trang quản lý (không vớ nhầm bài cũ).
  if (captured.id) {
    try {
      await page.goto('https://www.tiktok.com/tiktokstudio/content', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await page.waitForTimeout(3000);
      const link = page.locator(`a[href*="${captured.id}"]`).first();
      if ((await link.count().catch(() => 0)) > 0) {
        const href = await link.getAttribute('href');
        if (href) {
          const full = href.startsWith('http') ? href : `https://www.tiktok.com${href}`;
          return { platformPostId: captured.id, publishedUrl: full };
        }
      }
    } catch {
      /* bỏ qua */
    }
    // Dựng URL theo handle người dùng nếu lấy được.
    const handle = await getHandle(page);
    const url = handle
      ? `https://www.tiktok.com/@${handle}/video/${captured.id}`
      : `https://www.tiktok.com/video/${captured.id}`;
    return { platformPostId: captured.id, publishedUrl: url };
  }

  // 3) Không bắt được ID — KHÔNG đoán link cũ. Báo trạng thái không xác định.
  return {
    platformPostId: `tiktok_unknown_${Date.now()}`,
    publishedUrl: 'https://www.tiktok.com/tiktokstudio/content',
  };
}

// Lấy handle (@username) của tài khoản đang đăng nhập.
async function getHandle(page: Page): Promise<string | null> {
  try {
    const link = page.locator('a[href^="/@"]').first();
    if ((await link.count().catch(() => 0)) === 0) return null;
    const href = await link.getAttribute('href');
    const m = href?.match(/^\/@([^/?]+)/);
    return m?.[1] ?? null;
  } catch {
    return null;
  }
}

// Tìm sâu giá trị của một trong các key trong object/array JSON (BFS).
function deepFind(root: unknown, keys: string[]): string | number | null {
  const queue: unknown[] = [root];
  let steps = 0;
  while (queue.length && steps < 5000) {
    steps++;
    const cur = queue.shift();
    if (cur === null || typeof cur !== 'object') continue;
    for (const [k, v] of Object.entries(cur as Record<string, unknown>)) {
      if (keys.includes(k) && (typeof v === 'string' || typeof v === 'number') && String(v).length > 0) {
        return v as string | number;
      }
      if (v && typeof v === 'object') queue.push(v);
    }
  }
  return null;
}

// Đọc chỉ số từ JSON nhúng trong trang video (SIGI_STATE / __UNIVERSAL_DATA__).
// TikTok nhúng object stats: { playCount, diggCount, commentCount, shareCount }.
async function readEmbeddedStats(page: Page, videoId: string): Promise<MetricsResult | null> {
  const vid = videoId.replace(/\D/g, '');
  if (!vid) return null;

  // Truyền dưới dạng CHUỖI JS để tránh esbuild/tsx chèn helper (__name) gây lỗi trong dev.
  const js = `(() => {
    var parse = function(elId){ var el=document.getElementById(elId); if(!el||!el.textContent) return null; try{ return JSON.parse(el.textContent); }catch(e){ return null; } };
    var states = [parse('SIGI_STATE'), parse('__UNIVERSAL_DATA_FOR_REHYDRATION__')].filter(Boolean);
    for (var i=0;i<states.length;i++){ var im = states[i].ItemModule && states[i].ItemModule['${vid}']; if(im && im.statsV2) return im.statsV2; if(im && im.stats) return im.stats; }
    var findById = function(root){ var q=[root], n=0; while(q.length && n<30000){ n++; var cur=q.shift(); if(!cur || typeof cur!=='object') continue; var idv=String(cur.id||cur.awemeId||''); if(idv==='${vid}' && (cur.statsV2||cur.stats)) return cur.statsV2||cur.stats; var vals=Object.values(cur); for(var j=0;j<vals.length;j++){ if(vals[j] && typeof vals[j]==='object') q.push(vals[j]); } } return null; };
    for (var k=0;k<states.length;k++){ var r=findById(states[k]); if(r) return r; }
    return null;
  })()`;
  const stats = await page.evaluate(js).catch(() => null);

  if (!stats) return null;
  const s = stats as Record<string, unknown>;
  const num = (...keys: string[]) => {
    for (const k of keys) {
      const n = Number(s[k]);
      if (Number.isFinite(n) && n > 0) return n;
    }
    return 0;
  };
  return {
    views: num('playCount', 'play_count', 'viewCount'),
    likes: num('diggCount', 'digg_count', 'likeCount'),
    comments: num('commentCount', 'comment_count'),
    shares: num('shareCount', 'share_count'),
  };
}

// Đọc lượt xem (play count) của 1 video từ lưới trên trang profile.
async function readViewsFromProfile(page: Page, handle: string, id: string): Promise<number> {
  try {
    await page.goto(`https://www.tiktok.com/@${handle}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(3000);

    // Cuộn để lazy-load (video mới thường ở gần đầu nên vài lần là đủ).
    for (let i = 0; i < 6; i++) {
      const item = page.locator(`div[data-e2e="user-post-item"]:has(a[href*="${id}"])`).first();
      if ((await item.count().catch(() => 0)) > 0) {
        const viewsEl = item.locator('strong[data-e2e="video-views"]').first();
        if ((await viewsEl.count().catch(() => 0)) > 0) {
          return parseCount((await viewsEl.innerText().catch(() => '')).trim());
        }
      }
      await page.mouse.wheel(0, 2000);
      await page.waitForTimeout(1200);
    }
  } catch {
    /* bỏ qua → 0 */
  }
  return 0;
}

function parseCount(text: string): number {
  const m = text.replace(/,/g, '').match(/([\d.]+)\s*([KMB])?/i);
  if (!m) return 0;
  let n = parseFloat(m[1]);
  const unit = (m[2] ?? '').toUpperCase();
  if (unit === 'K') n *= 1e3;
  else if (unit === 'M') n *= 1e6;
  else if (unit === 'B') n *= 1e9;
  return Math.round(n);
}

async function readCount(page: Page, selector: string): Promise<number> {
  const el = page.locator(selector).first();
  if ((await el.count().catch(() => 0)) === 0) return 0;
  return parseCount((await el.innerText().catch(() => '')).trim());
}
