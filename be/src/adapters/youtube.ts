import { MockAdapter } from './mockBase.js';
import type { Platform } from './types.js';

// TODO(thật): YouTube Data API v3 — videos.insert (resumable upload) để đăng,
// YouTube Analytics API để lấy views/likes/comments.
export class YouTubeAdapter extends MockAdapter {
  readonly platform: Platform = 'youtube';
  protected baseUrl = 'https://youtube.com/watch?v=';
}
