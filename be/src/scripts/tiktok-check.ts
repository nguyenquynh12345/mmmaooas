// Kiểm tra cookie TikTok: đăng nhập + mở trang upload (KHÔNG đăng gì).
// Chạy: npx tsx src/scripts/tiktok-check.ts "C:\\đường\\dẫn\\cookies.txt"
import fs from 'node:fs';
import { parseCookies } from '../adapters/cookies.js';
import { withBrowser, saveDebugShot } from '../adapters/browser.js';
import { env } from '../config/env.js';

const file = process.argv[2] ?? 'www.tiktok.com_cookies.txt';

async function main() {
  const raw = fs.readFileSync(file, 'utf8');
  const cookies = parseCookies(raw);
  console.log(`• Đọc ${cookies.length} cookie từ: ${file}`);
  const hasSession = cookies.some((c) => c.name === 'sessionid');
  console.log(`• Có sessionid: ${hasSession ? 'CÓ' : 'KHÔNG'}`);

  await withBrowser(raw, async (page) => {
    await page.goto(env.tiktokUploadUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(5000);
    const url = page.url();
    const loggedIn = !/\/login/i.test(url);
    console.log(`• URL sau khi vào trang upload: ${url}`);
    console.log(`• Đăng nhập được: ${loggedIn ? 'CÓ ✅' : 'KHÔNG ❌ (cookie hết hạn?)'}`);

    const fileInputs = await page.locator('input[type="file"]').count();
    const iframes = await page.locator('iframe[src*="upload"]').count();
    console.log(`• Số input[file] thấy trên page: ${fileInputs}; iframe upload: ${iframes}`);

    const shot = await saveDebugShot(page, 'tiktok-check');
    console.log(`• Ảnh màn hình: ${shot}`);
  });

  console.log('\nXong (không đăng gì).');
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
