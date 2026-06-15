import { MockAdapter } from './mockBase.js';
import type { Platform } from './types.js';

// TODO(thật): Facebook Graph API (Page/Reels video upload) với access token,
// hoặc Playwright. Chỉ số: views, reactions (like), comments, shares.
export class FacebookAdapter extends MockAdapter {
  readonly platform: Platform = 'facebook';
  protected baseUrl = 'https://facebook.com/reel/';
}
