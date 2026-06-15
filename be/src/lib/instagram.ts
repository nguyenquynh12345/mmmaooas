import { HttpError } from './http.js';
import { getCookiesText } from './cookies.js';
import { downloadImageFromUrl, type DownloadedImage } from './imageDownload.js';

// App-id công khai của Instagram web — cần cho endpoint API nội bộ.
const IG_APP_ID = '936619743392459';
const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const SHORTCODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export function isInstagramUrl(url: string): boolean {
  try {
    return /(^|\.)instagram\.com$/.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

function extractShortcode(url: string): string | null {
  const m = url.match(/\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/);
  return m ? m[1] : null;
}

// Giải mã shortcode (base64 url-safe) thành media pk dạng số.
function decodeShortcode(code: string): string {
  let id = 0n;
  for (const ch of code) {
    const idx = SHORTCODE_ALPHABET.indexOf(ch);
    if (idx < 0) throw new HttpError(400, 'Link Instagram không hợp lệ');
    id = id * 64n + BigInt(idx);
  }
  return id.toString();
}

// Đọc cookie instagram.com từ cookie đã lưu (Netscape) → header "Cookie".
async function readInstagramCookieHeader(): Promise<string> {
  const raw = await getCookiesText();
  if (!raw) {
    throw new HttpError(
      503,
      'Tải ảnh Instagram cần cookie đăng nhập. Hãy tải lên file cookies.txt (đã đăng nhập Instagram) ở trang Cài đặt.'
    );
  }
  const pairs: string[] = [];
  for (let line of raw.split(/\r?\n/)) {
    if (!line) continue;
    // Bỏ comment, nhưng giữ dòng cookie HttpOnly (#HttpOnly_…).
    if (line.startsWith('#') && !line.startsWith('#HttpOnly_')) continue;
    if (line.startsWith('#HttpOnly_')) line = line.slice('#HttpOnly_'.length);
    const f = line.split('\t');
    if (f.length < 7) continue;
    const [domain, , , , , name, value] = f;
    if (domain.includes('instagram.com') && name) pairs.push(`${name}=${value}`);
  }
  if (!pairs.length) throw new HttpError(503, 'File cookie không chứa cookie instagram.com hợp lệ.');
  return pairs.join('; ');
}

interface IgCandidate {
  url: string;
  width: number;
}
interface IgMedia {
  media_type: number;
  image_versions2?: { candidates: IgCandidate[] };
  video_versions?: { url: string }[];
}
interface IgItem extends IgMedia {
  caption?: { text?: string };
  user?: { username?: string };
  carousel_media?: IgMedia[];
}

function bestImageUrl(m: IgMedia): string | null {
  const c = m.image_versions2?.candidates;
  if (!c || !c.length) return null;
  return c.reduce((a, b) => (b.width > a.width ? b : a), c[0]).url;
}

// Tải TẤT CẢ ảnh của bài Instagram (kể cả carousel) qua API media info, dùng cookie.
export async function downloadInstagramImages(postUrl: string, titleOverride?: string): Promise<DownloadedImage[]> {
  const code = extractShortcode(postUrl);
  if (!code) throw new HttpError(400, 'Không nhận diện được mã bài Instagram trong link');
  const pk = decodeShortcode(code);
  const cookie = await readInstagramCookieHeader();

  let res: Response;
  try {
    res = await fetch(`https://www.instagram.com/api/v1/media/${pk}/info/`, {
      headers: { 'User-Agent': UA, 'x-ig-app-id': IG_APP_ID, Cookie: cookie, 'Accept-Language': 'en-US,en;q=0.9' },
    });
  } catch (err) {
    throw new HttpError(502, `Không gọi được Instagram: ${(err as Error).message}`);
  }
  if (res.status === 401 || res.status === 403) {
    throw new HttpError(401, 'Cookie Instagram không hợp lệ hoặc đã hết hạn — hãy xuất lại cookies.txt.');
  }
  if (!res.ok) throw new HttpError(502, `Instagram trả về HTTP ${res.status}`);

  const data = (await res.json()) as { items?: IgItem[] };
  const item = data.items?.[0];
  if (!item) throw new HttpError(422, 'Không đọc được dữ liệu bài đăng Instagram');

  const medias: IgMedia[] = item.carousel_media ?? [item];
  const urls = medias
    .filter((m) => m.media_type !== 2 && !m.video_versions?.length) // bỏ slide video
    .map(bestImageUrl)
    .filter((u): u is string => Boolean(u));

  if (!urls.length) throw new HttpError(422, 'Bài này không có ảnh (có thể là video/reel) — hãy dùng tab Video');

  const base =
    titleOverride?.trim() || item.caption?.text?.split('\n')[0]?.trim().slice(0, 100) || item.user?.username || 'instagram';

  const out: DownloadedImage[] = [];
  for (let i = 0; i < urls.length; i++) {
    const t = urls.length > 1 ? `${base} (${i + 1})` : base;
    const d = await downloadImageFromUrl(urls[i], t);
    if (d) {
      d.sourceUrl = postUrl;
      out.push(d);
    }
  }
  if (!out.length) throw new HttpError(422, 'Tải ảnh Instagram thất bại');
  return out;
}
