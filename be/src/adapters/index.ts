import { env } from '../config/env.js';
import type { Platform, PlatformAdapter } from './types.js';
import { YouTubeAdapter } from './youtube.js';
import { TikTokAdapter } from './tiktok.js';
import { TikTokPlaywrightAdapter } from './tiktokReal.js';
import { FacebookAdapter } from './facebook.js';

function isReal(platform: string) {
  return env.realPlatforms.includes(platform);
}

const registry: Record<Platform, PlatformAdapter> = {
  // TikTok: dùng Playwright thật nếu REAL_PLATFORMS chứa "tiktok", ngược lại mô phỏng.
  tiktok: isReal('tiktok') ? new TikTokPlaywrightAdapter() : new TikTokAdapter(),
  // YouTube/Facebook hiện vẫn mô phỏng (chưa có tích hợp thật).
  youtube: new YouTubeAdapter(),
  facebook: new FacebookAdapter(),
};

console.log(
  `[adapters] tiktok=${isReal('tiktok') ? 'THẬT (Playwright)' : 'mô phỏng'}, youtube=mô phỏng, facebook=mô phỏng`
);

export function getAdapter(platform: Platform): PlatformAdapter {
  const adapter = registry[platform];
  if (!adapter) throw new Error(`Không có adapter cho nền tảng: ${platform}`);
  return adapter;
}

export type { Platform, PlatformAdapter } from './types.js';
