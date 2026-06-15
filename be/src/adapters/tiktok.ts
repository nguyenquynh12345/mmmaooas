import { MockAdapter } from './mockBase.js';
import type { Platform } from './types.js';

// TODO(thật): TikTok Content Posting API (cần đăng ký developer + OAuth),
// hoặc Playwright upload bằng cookie. Chỉ số: views, likes (tym), comments, shares.
export class TikTokAdapter extends MockAdapter {
  readonly platform: Platform = 'tiktok';
  protected baseUrl = 'https://www.tiktok.com/@account/video/';
}
