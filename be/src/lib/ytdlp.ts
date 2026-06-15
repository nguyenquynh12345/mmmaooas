import path from 'node:path';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import YTDlpWrapNS from 'yt-dlp-wrap';
import { env } from '../config/env.js';
import { uploadRoot } from '../middleware/upload.js';
import { HttpError } from './http.js';
import { getCookiesFile } from './cookies.js';

// yt-dlp-wrap là CommonJS (exports.default = class) — gỡ lớp interop để lấy class thật.
const YTDlpWrap: any = (YTDlpWrapNS as any).default ?? YTDlpWrapNS;

const isWin = process.platform === 'win32';
const binDir = path.resolve(process.cwd(), env.ytDlpDir);
// Đường dẫn binary: ưu tiên YTDLP_PATH, nếu không thì <ytDlpDir>/yt-dlp(.exe).
const binaryPath = env.ytDlpPath || path.join(binDir, isWin ? 'yt-dlp.exe' : 'yt-dlp');

let ytDlp: any = null;
let initPromise: Promise<any> | null = null;

// Khởi tạo yt-dlp một lần; tự tải binary từ GitHub nếu chưa có.
async function getYtDlp(): Promise<any> {
  if (ytDlp) return ytDlp;
  if (!initPromise) {
    initPromise = (async () => {
      if (!env.ytDlpPath && !fs.existsSync(binaryPath)) {
        await fsp.mkdir(binDir, { recursive: true });
        console.log('[yt-dlp] Đang tải binary lần đầu…');
        await YTDlpWrap.downloadFromGithub(binaryPath);
        console.log('[yt-dlp] Tải binary xong:', binaryPath);
      }
      ytDlp = new YTDlpWrap(binaryPath);
      return ytDlp;
    })().catch((err) => {
      initPromise = null; // cho phép thử lại lần sau
      throw err;
    });
  }
  return initPromise;
}

export interface DownloadedVideo {
  filePath: string; // tên file trong uploadRoot
  title: string;
  size: number;
  sourceUrl: string;
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

// Cookie cho yt-dlp (Instagram/nội dung cần đăng nhập). Ưu tiên cookie đã lưu (DB/file), rồi tới trình duyệt.
async function cookieArgs(): Promise<string[]> {
  const file = await getCookiesFile();
  if (file) return ['--cookies', file];
  if (env.ytDlpCookiesFromBrowser) return ['--cookies-from-browser', env.ytDlpCookiesFromBrowser];
  return [];
}

const IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif', 'heic']);

// Thông báo lỗi khi yt-dlp chạy xong mà không tải được item nào (gần như luôn do cần đăng nhập).
function noItemHint(noun: string, hasCookies: boolean): string {
  return hasCookies
    ? `Không tải được ${noun}. Cookie có thể đã hết hạn hoặc tài khoản không có quyền xem bài này.`
    : `Không tải được ${noun}. Bài đăng có thể ở chế độ riêng tư hoặc nền tảng yêu cầu đăng nhập (Instagram thường vậy). Hãy tải lên file cookies.txt ở trang Cài đặt (hoặc đặt YTDLP_COOKIES_FROM_BROWSER).`;
}

async function init(): Promise<{ wrap: any; cookies: string[] }> {
  let wrap: any;
  try {
    wrap = await getYtDlp();
  } catch (err) {
    throw new HttpError(500, `Không khởi tạo được yt-dlp: ${(err as Error).message}`);
  }
  return { wrap, cookies: await cookieArgs() };
}

async function fetchTitle(wrap: any, url: string, cookies: string[], override?: string): Promise<string> {
  let title = override?.trim() || '';
  try {
    const info = (await wrap.getVideoInfo([url, ...cookies])) as { title?: string };
    if (!title && info?.title) title = info.title;
  } catch {
    // bỏ qua: vẫn tải được dù không lấy được metadata
  }
  return title;
}

// Tải 1 video từ URL bài đăng (TikTok/YouTube/Facebook/Instagram…) về uploadRoot.
export async function downloadFromUrl(url: string, titleOverride?: string): Promise<DownloadedVideo> {
  if (!isHttpUrl(url)) throw new HttpError(400, 'URL không hợp lệ');
  const { wrap, cookies } = await init();
  const title = await fetchTitle(wrap, url, cookies, titleOverride);

  const id = crypto.randomBytes(16).toString('hex');
  const outTemplate = path.join(uploadRoot, `${id}.%(ext)s`);

  const args = [
    url,
    '-o', outTemplate,
    // Chọn file mp4 progressive (có cả hình+tiếng) để khỏi cần ffmpeg ghép.
    '-f', 'best[ext=mp4]/best',
    '--no-playlist',
    '--no-part',
    `--max-filesize`, `${env.ytDlpMaxMb}m`,
    '--no-warnings',
    ...cookies,
  ];

  try {
    await wrap.execPromise(args);
  } catch (err) {
    throw new HttpError(422, `Không tải được video: ${(err as Error).message}`);
  }

  const files = await fsp.readdir(uploadRoot);
  const fileName = files.find((f) => f.startsWith(`${id}.`));
  if (!fileName) throw new HttpError(422, noItemHint('video', cookies.length > 0));

  const stat = await fsp.stat(path.join(uploadRoot, fileName));
  return { filePath: fileName, title: title || fileName, size: stat.size, sourceUrl: url };
}

const MAX_CAROUSEL = 30;

// Tải TẤT CẢ ảnh từ bài đăng (gồm carousel nhiều slide) về uploadRoot.
export async function downloadImagesFromUrl(url: string, titleOverride?: string): Promise<DownloadedVideo[]> {
  if (!isHttpUrl(url)) throw new HttpError(400, 'URL không hợp lệ');
  const { wrap, cookies } = await init();
  const baseTitle = await fetchTitle(wrap, url, cookies, titleOverride);

  const id = crypto.randomBytes(16).toString('hex');
  const prefix = `${id}__`;
  const outTemplate = path.join(uploadRoot, `${prefix}%(autonumber)03d.%(ext)s`);

  const args = [
    url,
    '-o', outTemplate,
    '--autonumber-start', '1',
    // Lấy tối đa MAX_CAROUSEL slide đầu tiên.
    '--playlist-items', `1-${MAX_CAROUSEL}`,
    `--max-filesize`, `${env.ytDlpMaxMb}m`,
    '--no-warnings',
    ...cookies,
  ];

  try {
    await wrap.execPromise(args);
  } catch (err) {
    throw new HttpError(422, `Không tải được ảnh: ${(err as Error).message}`);
  }

  const files = (await fsp.readdir(uploadRoot)).filter((f) => f.startsWith(prefix)).sort();

  // Bỏ các file không phải ảnh (vd: slide video trong carousel hỗn hợp).
  const images: string[] = [];
  for (const f of files) {
    const ext = path.extname(f).slice(1).toLowerCase();
    if (IMAGE_EXTS.has(ext)) images.push(f);
    else await fsp.rm(path.join(uploadRoot, f)).catch(() => {});
  }

  if (images.length === 0) throw new HttpError(422, noItemHint('ảnh', cookies.length > 0));

  const result: DownloadedVideo[] = [];
  for (let i = 0; i < images.length; i++) {
    const stat = await fsp.stat(path.join(uploadRoot, images[i]));
    const base = baseTitle || 'instagram';
    result.push({
      filePath: images[i],
      title: images.length > 1 ? `${base} (${i + 1})` : base,
      size: stat.size,
      sourceUrl: url,
    });
  }
  return result;
}
