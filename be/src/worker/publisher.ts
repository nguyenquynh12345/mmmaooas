import path from 'node:path';
import { PostModel, PlatformAccountModel, VideoModel } from '../models/index.js';
import { getAdapter } from '../adapters/index.js';
import { decrypt } from '../lib/crypto.js';
import { env } from '../config/env.js';
import { uploadRoot } from '../middleware/upload.js';

// Quét các bài 'scheduled' đến giờ và đăng. Thay cho BullMQ/Redis bằng polling MongoDB.
async function tick() {
  const now = new Date();

  // Lấy 1 bài đến giờ và "khóa" bằng cách đổi sang 'publishing' (atomic).
  const post = await PostModel.findOneAndUpdate(
    { status: 'scheduled', scheduledAt: { $lte: now } },
    { $set: { status: 'publishing' }, $inc: { attempts: 1 } },
    { sort: { scheduledAt: 1 }, new: true }
  );
  if (!post) return;

  try {
    const account = await PlatformAccountModel.findById(post.platformAccountId);
    const video = await VideoModel.findById(post.videoId);
    if (!account) throw new Error('Tài khoản không tồn tại');
    if (!video) throw new Error('Video không tồn tại');

    const adapter = getAdapter(account.platform as never);
    const cookie = decrypt(account.cookieEncrypted);

    const result = await adapter.publish(cookie, {
      video: {
        filePath: path.join(uploadRoot, video.filePath),
        title: video.title,
        description: video.description ?? '',
      },
      caption: post.caption ?? '',
      hashtags: post.hashtags ?? [],
    });

    post.status = 'published';
    post.platformPostId = result.platformPostId;
    post.publishedUrl = result.publishedUrl;
    post.publishedAt = new Date();
    post.errorMessage = undefined;
    await post.save();
    console.log(`[publisher] Đã đăng ${account.platform} → ${result.publishedUrl}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (post.attempts >= env.maxPublishAttempts) {
      post.status = 'failed';
      post.errorMessage = message;
      console.error(`[publisher] Thất bại (hết lượt thử): ${message}`);
    } else {
      // Lên lịch lại với backoff đơn giản.
      post.status = 'scheduled';
      post.scheduledAt = new Date(Date.now() + post.attempts * 30_000);
      post.errorMessage = message;
      console.warn(`[publisher] Lỗi, thử lại lần ${post.attempts}: ${message}`);
    }
    await post.save();
  }
}

let timer: NodeJS.Timeout | null = null;
let running = false;

export function startPublisher() {
  const loop = async () => {
    if (running) return;
    running = true;
    try {
      // Xử lý nhiều bài mỗi vòng cho tới khi hết.
      // (mỗi tick lấy 1 bài để khóa atomic; lặp tối đa 20 bài/vòng)
      for (let i = 0; i < 20; i++) {
        const before = await PostModel.countDocuments({ status: 'scheduled', scheduledAt: { $lte: new Date() } });
        if (before === 0) break;
        await tick();
      }
    } catch (err) {
      console.error('[publisher] Lỗi vòng lặp:', err);
    } finally {
      running = false;
    }
  };
  timer = setInterval(() => void loop(), env.publisherIntervalSec * 1000);
  console.log(`[publisher] Bật (mỗi ${env.publisherIntervalSec}s)`);
}

export function stopPublisher() {
  if (timer) clearInterval(timer);
  timer = null;
}
