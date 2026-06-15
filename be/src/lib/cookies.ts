import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { SettingModel } from '../models/index.js';
import { encrypt, decrypt } from './crypto.js';
import { env } from '../config/env.js';

// Cookie cho yt-dlp / Instagram được lưu MÃ HÓA trong DB (Setting.key = COOKIES_KEY).
// Nếu DB chưa có thì fallback về file YTDLP_COOKIES_FILE (tương thích ngược với cấu hình cũ).
export const COOKIES_KEY = 'ytdlp_cookies';

const tmpDir = path.resolve(process.cwd(), 'tmp');
const tmpFile = path.join(tmpDir, 'ytdlp-cookies.txt');

// Đọc cookie đã lưu trong DB (giải mã); null nếu không có / giải mã lỗi.
async function readFromDb(): Promise<string | null> {
  const doc = await SettingModel.findOne({ key: COOKIES_KEY }).lean<{ valueEncrypted: string } | null>();
  if (!doc?.valueEncrypted) return null;
  try {
    return decrypt(doc.valueEncrypted);
  } catch {
    return null; // payload hỏng / sai khóa
  }
}

// Nội dung cookie dạng text (Netscape). Ưu tiên DB, rồi tới file env. null nếu chưa cấu hình.
export async function getCookiesText(): Promise<string | null> {
  const fromDb = await readFromDb();
  if (fromDb) return fromDb;
  if (env.ytDlpCookiesFile && fs.existsSync(env.ytDlpCookiesFile)) {
    return fs.readFileSync(env.ytDlpCookiesFile, 'utf8');
  }
  return null;
}

// Đường dẫn file cookie cho yt-dlp (cờ --cookies cần file thật).
// Cookie trong DB được ghi ra file tạm; nếu không có thì dùng thẳng file env. null nếu chưa cấu hình.
export async function getCookiesFile(): Promise<string | null> {
  const fromDb = await readFromDb();
  if (fromDb) {
    await fsp.mkdir(tmpDir, { recursive: true });
    await fsp.writeFile(tmpFile, fromDb, 'utf8');
    return tmpFile;
  }
  if (env.ytDlpCookiesFile && fs.existsSync(env.ytDlpCookiesFile)) return env.ytDlpCookiesFile;
  return null;
}

// Lưu (hoặc cập nhật) cookie — luôn mã hóa trước khi ghi.
export async function saveCookies(text: string): Promise<void> {
  await SettingModel.updateOne(
    { key: COOKIES_KEY },
    { $set: { valueEncrypted: encrypt(text.trim()) } },
    { upsert: true }
  );
}

// Xóa cookie khỏi DB + file tạm.
export async function clearCookies(): Promise<void> {
  await SettingModel.deleteOne({ key: COOKIES_KEY });
  await fsp.rm(tmpFile, { force: true }).catch(() => {});
}

export interface CookiesStatus {
  configured: boolean;
  source: 'db' | 'env' | 'none';
  instagram: boolean; // có chứa cookie instagram.com không
  updatedAt: Date | null;
}

// Trạng thái để hiển thị — KHÔNG bao giờ trả nội dung cookie ra ngoài.
export async function getCookiesStatus(): Promise<CookiesStatus> {
  const doc = await SettingModel.findOne({ key: COOKIES_KEY }).lean<{ valueEncrypted: string; updatedAt: Date } | null>();
  if (doc?.valueEncrypted) {
    let instagram = false;
    try {
      instagram = /instagram\.com/i.test(decrypt(doc.valueEncrypted));
    } catch {
      /* bỏ qua */
    }
    return { configured: true, source: 'db', instagram, updatedAt: doc.updatedAt ?? null };
  }
  if (env.ytDlpCookiesFile && fs.existsSync(env.ytDlpCookiesFile)) {
    const instagram = /instagram\.com/i.test(fs.readFileSync(env.ytDlpCookiesFile, 'utf8'));
    return { configured: true, source: 'env', instagram, updatedAt: null };
  }
  return { configured: false, source: 'none', instagram: false, updatedAt: null };
}
