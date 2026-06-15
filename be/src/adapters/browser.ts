import path from 'node:path';
import fs from 'node:fs';
import { chromium, type Page } from 'playwright';
import { env } from '../config/env.js';
import { parseCookies } from './cookies.js';

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Mở 1 phiên trình duyệt đã nạp cookie, chạy callback rồi tự đóng.
export async function withBrowser<T>(
  cookieText: string,
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const browser = await chromium.launch({ headless: env.playwrightHeadless });
  try {
    const context = await browser.newContext({
      userAgent: UA,
      viewport: { width: 1366, height: 900 },
      locale: 'en-US',
    });
    const cookies = parseCookies(cookieText);
    if (cookies.length === 0) throw new Error('Cookie rỗng hoặc sai định dạng');
    await context.addCookies(cookies);

    const page = await context.newPage();
    return await fn(page);
  } finally {
    await browser.close();
  }
}

// Lưu ảnh chụp màn hình để gỡ lỗi khi thất bại.
export async function saveDebugShot(page: Page, label: string): Promise<string | null> {
  try {
    const dir = path.resolve(process.cwd(), env.playwrightDebugDir);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${label}-${Date.now()}.png`);
    await page.screenshot({ path: file, fullPage: true });
    return file;
  } catch {
    return null;
  }
}
