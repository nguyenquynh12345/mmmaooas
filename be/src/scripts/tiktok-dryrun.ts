// DRY-RUN: upload video lên trang TikTok + đóng modal, KHÔNG bấm Post.
// Dùng để kiểm chứng việc đóng popup "Turn on automatic content checks?".
// Chạy: npx tsx src/scripts/tiktok-dryrun.ts "cookies.txt" "uploads\video.mp4"
import fs from 'node:fs';
import path from 'node:path';
import { withBrowser, saveDebugShot } from '../adapters/browser.js';
import { dismissModals } from '../adapters/tiktokReal.js';
import { env } from '../config/env.js';

const cookieFile = process.argv[2] ?? 'www.tiktok.com_cookies.txt';
const videoFile = path.resolve(process.argv[3] ?? 'uploads/4fd29f96d81e11f993a96b2f505dd1bc.mp4');

async function main() {
  const raw = fs.readFileSync(cookieFile, 'utf8');
  if (!fs.existsSync(videoFile)) throw new Error('Không thấy file video: ' + videoFile);
  console.log('• Video:', videoFile);

  await withBrowser(raw, async (page) => {
    await page.goto(env.tiktokUploadUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(3000);

    const fileInput = page.locator('input[type="file"]').first();
    await fileInput.setInputFiles(videoFile);
    console.log('• Đã chọn file, chờ xử lý…');

    const editor = page.locator('div[contenteditable="true"], .public-DraftEditor-content').first();
    await editor.waitFor({ state: 'visible', timeout: 120000 });
    await page.waitForTimeout(2500);

    const before = (await page.getByRole('dialog').count().catch(() => 0)) > 0;
    const shotBefore = await saveDebugShot(page, 'dryrun-before');
    console.log(`• Trước khi đóng: có dialog = ${before} (ảnh: ${shotBefore})`);

    await dismissModals(page);
    await page.waitForTimeout(1500);

    const after = (await page.getByRole('dialog').count().catch(() => 0)) > 0;
    const shotAfter = await saveDebugShot(page, 'dryrun-after');
    console.log(`• Sau khi đóng: còn dialog = ${after} (ảnh: ${shotAfter})`);
    console.log(after ? '❌ Modal VẪN CÒN' : '✅ Modal đã đóng');

    // Thử focus + nhập caption để xác nhận không bị chặn.
    await editor.evaluate((el) => (el as HTMLElement).focus()).catch(() => {});
    await page.keyboard.type('test caption dryrun', { delay: 15 });
    await page.waitForTimeout(500);
    const shotCaption = await saveDebugShot(page, 'dryrun-caption');
    console.log(`• Ảnh sau khi nhập caption: ${shotCaption}`);
    console.log('• KHÔNG bấm Post (chỉ nháp).');
  });

  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
