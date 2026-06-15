import { PostModel, PlatformAccountModel, PostMetricsModel } from '../models/index.js';
import { getAdapter } from '../adapters/index.js';
import { decrypt } from '../lib/crypto.js';
import { env } from '../config/env.js';

type PostDoc = InstanceType<typeof PostModel>;

// Crawl chỉ số cho 1 bài và lưu lại. Dùng cho cả worker lẫn nút "Crawl ngay".
export async function crawlPost(post: PostDoc) {
  const account = await PlatformAccountModel.findById(post.platformAccountId);
  if (!account) throw new Error('Tài khoản không tồn tại');
  if (!post.platformPostId) throw new Error('Bài chưa có ID nền tảng để crawl');

  const adapter = getAdapter(account.platform as never);
  const cookie = decrypt(account.cookieEncrypted);
  // Ưu tiên URL đầy đủ (chứa @handle) để adapter lấy được view từ trang profile.
  const target =
    post.publishedUrl && /\/(video|photo)\/\d+/.test(post.publishedUrl)
      ? post.publishedUrl
      : post.platformPostId;
  const m = await adapter.getMetrics(cookie, target);
  const collectedAt = new Date();

  await PostMetricsModel.create({ postId: post.id, ...m, collectedAt });
  post.latestMetrics = { ...m, collectedAt };
  await post.save();
  return { ...m, collectedAt };
}

// Định kỳ lấy chỉ số (view/like/comment/share) cho các bài đã 'published'.
async function crawlOnce() {
  const posts = await PostModel.find({ status: 'published', platformPostId: { $ne: null } }).limit(200);
  if (posts.length === 0) return;

  for (const post of posts) {
    try {
      await crawlPost(post);
    } catch (err) {
      console.error(`[metrics] Lỗi crawl post ${post.id}:`, err instanceof Error ? err.message : err);
    }
  }
  console.log(`[metrics] Đã crawl ${posts.length} bài`);
}

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startMetricsCrawler() {
  const loop = async () => {
    if (running) return;
    running = true;
    try {
      await crawlOnce();
    } finally {
      running = false;
    }
  };
  timer = setInterval(() => void loop(), env.metricsIntervalSec * 1000);
  console.log(`[metrics] Bật (mỗi ${env.metricsIntervalSec}s)`);
}

export function stopMetricsCrawler() {
  if (timer) clearInterval(timer);
  timer = null;
}
