import crypto from 'node:crypto';
import type { MetricsResult, PlatformAdapter, Platform, PublishInput, PublishResult } from './types.js';

/**
 * Adapter mô phỏng — cho phép toàn bộ luồng (lên lịch → đăng → crawl chỉ số)
 * chạy end-to-end mà KHÔNG đụng tới TikTok/YouTube/Facebook thật.
 *
 * Để tích hợp thật, kế thừa class này và override publish()/getMetrics():
 *   - YouTube: dùng YouTube Data API v3 (resumable upload) + YouTube Analytics API.
 *   - TikTok : Content Posting API (cần đăng ký developer + OAuth).
 *   - Facebook: Graph API (Page/Reels) với access token.
 *   - Hoặc Playwright headless dùng cookie khi không có API (lưu ý ToS + rủi ro ban).
 */
export abstract class MockAdapter implements PlatformAdapter {
  abstract readonly platform: Platform;
  protected abstract baseUrl: string;

  async validateCookie(cookie: string): Promise<boolean> {
    // Mô phỏng: coi là hợp lệ nếu cookie không rỗng.
    // Thật: mở phiên/headless hoặc gọi API "me" để xác nhận.
    return typeof cookie === 'string' && cookie.trim().length > 0;
  }

  async publish(cookie: string, input: PublishInput): Promise<PublishResult> {
    if (!(await this.validateCookie(cookie))) {
      throw new Error('Cookie không hợp lệ');
    }
    // Mô phỏng độ trễ upload và sinh id giả.
    const platformPostId = `${this.platform}_${crypto.randomBytes(6).toString('hex')}`;
    return {
      platformPostId,
      publishedUrl: `${this.baseUrl}${platformPostId}`,
    };
  }

  async getMetrics(_cookie: string, platformPostId: string): Promise<MetricsResult> {
    // Mô phỏng tăng trưởng theo thời gian dựa trên hash của id (ổn định, không phụ thuộc Math.random).
    const seed = parseInt(platformPostId.replace(/\D/g, '').slice(0, 6) || '1', 10) || 1;
    const minutes = Math.floor(Date.now() / 60000) % 100000;
    const base = (minutes * (seed % 7 + 1)) % 100000;
    const views = base * 10 + (seed % 500);
    return {
      views,
      likes: Math.floor(views * 0.08),
      comments: Math.floor(views * 0.01),
      shares: Math.floor(views * 0.005),
    };
  }
}
