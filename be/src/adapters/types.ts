export type Platform = 'tiktok' | 'youtube' | 'facebook';

export interface PublishInput {
  video: { filePath: string; title: string; description?: string };
  caption: string;
  hashtags: string[];
}

export interface PublishResult {
  platformPostId: string;
  publishedUrl: string;
}

export interface MetricsResult {
  views: number;
  likes: number;
  comments: number;
  shares: number;
}

// Interface chung mọi nền tảng phải triển khai (mục 6 trong plan.md).
export interface PlatformAdapter {
  readonly platform: Platform;
  // Kiểm tra cookie còn hiệu lực không.
  validateCookie(cookie: string): Promise<boolean>;
  // Đăng video, trả về id + url bài đăng trên nền tảng.
  publish(cookie: string, input: PublishInput): Promise<PublishResult>;
  // Lấy chỉ số của 1 bài đăng.
  getMetrics(cookie: string, platformPostId: string): Promise<MetricsResult>;
}
