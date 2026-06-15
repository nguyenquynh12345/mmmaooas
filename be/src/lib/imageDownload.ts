import path from 'node:path';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import { uploadRoot } from '../middleware/upload.js';
import { env } from '../config/env.js';
import { HttpError } from './http.js';

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

export interface DownloadedImage {
  filePath: string;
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

// Thử tải ảnh trực tiếp từ URL (link ảnh thuần). Trả về null nếu URL không phải
// ảnh trực tiếp (vd: link bài đăng Instagram trả về HTML) để gọi tầng yt-dlp.
export async function downloadImageFromUrl(url: string, titleOverride?: string): Promise<DownloadedImage | null> {
  if (!isHttpUrl(url)) throw new HttpError(400, 'URL không hợp lệ');

  let res: Response;
  try {
    res = await fetch(url, { redirect: 'follow' });
  } catch {
    return null; // không fetch được trực tiếp → để yt-dlp thử
  }
  if (!res.ok) return null;

  const mime = (res.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = EXT_BY_MIME[mime];
  if (!ext) return null; // không phải ảnh trực tiếp → để yt-dlp thử

  const buf = Buffer.from(await res.arrayBuffer());
  const maxBytes = env.maxUploadMb * 1024 * 1024;
  if (buf.byteLength > maxBytes) throw new HttpError(413, `Ảnh vượt giới hạn ${env.maxUploadMb}MB`);

  const fileName = crypto.randomBytes(16).toString('hex') + ext;
  await fsp.writeFile(path.join(uploadRoot, fileName), buf);

  // Tiêu đề: ưu tiên override, không thì lấy tên file trong URL.
  let title = titleOverride?.trim() || '';
  if (!title) {
    try {
      title = decodeURIComponent(new URL(url).pathname.split('/').pop() || '') || fileName;
    } catch {
      title = fileName;
    }
  }

  return { filePath: fileName, title, size: buf.byteLength, sourceUrl: url };
}
