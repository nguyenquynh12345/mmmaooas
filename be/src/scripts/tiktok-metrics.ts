// Kiểm tra đọc chỉ số (view/like/comment/share) của 1 video TikTok.
// Chạy: npx tsx src/scripts/tiktok-metrics.ts "cookies.txt" "https://www.tiktok.com/@user/video/ID"
import fs from 'node:fs';
import { TikTokPlaywrightAdapter } from '../adapters/tiktokReal.js';

const cookieFile = process.argv[2] ?? 'www.tiktok.com_cookies.txt';
const url = process.argv[3];

async function main() {
  if (!url) throw new Error('Thiếu URL video');
  const cookie = fs.readFileSync(cookieFile, 'utf8');
  const adapter = new TikTokPlaywrightAdapter();
  const m = await adapter.getMetrics(cookie, url);
  console.log('Chỉ số:', JSON.stringify(m, null, 2));
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Lỗi:', err instanceof Error ? err.message : err);
  process.exit(1);
});
