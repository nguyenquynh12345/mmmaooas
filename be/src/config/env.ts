import dotenv from 'dotenv';

dotenv.config();

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Thiếu biến môi trường bắt buộc: ${name} (xem .env.example)`);
  }
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 3000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  mongoUri: required('MONGODB_URI'),
  mongoDb: process.env.MONGODB_DB ?? 'social_poster',

  jwtSecret: process.env.JWT_SECRET ?? 'dev-insecure-jwt-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',

  // Khóa dùng để mã hóa cookie (AES-256-GCM). Bắt buộc đặt ở production.
  encryptionKey: process.env.ENCRYPTION_KEY ?? 'dev-insecure-encryption-passphrase-change-me',

  uploadDir: process.env.UPLOAD_DIR ?? 'uploads',
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 512),

  // Tải video đa nền tảng (yt-dlp). Thư mục chứa binary; để trống dùng PATH hệ thống.
  ytDlpDir: process.env.YTDLP_DIR ?? 'bin',
  ytDlpPath: process.env.YTDLP_PATH ?? '',
  // Giới hạn dung lượng video tải về (MB) để tránh tải file quá lớn.
  ytDlpMaxMb: Number(process.env.YTDLP_MAX_MB ?? 512),
  // Cookie cho yt-dlp (cần cho Instagram và nội dung yêu cầu đăng nhập).
  // Cách khuyến nghị: tải file cookies.txt lên trang Cài đặt (lưu mã hóa trong DB).
  // YTDLP_COOKIES_FILE chỉ còn là fallback khi DB chưa có cookie (tương thích ngược).
  ytDlpCookiesFile: process.env.YTDLP_COOKIES_FILE ?? '',
  ytDlpCookiesFromBrowser: process.env.YTDLP_COOKIES_FROM_BROWSER ?? '', // chrome | edge | firefox…

  // AI gen tiêu đề — Google Gemini (có free tier qua Google AI Studio).
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',

  // Worker (đơn vị: giây)
  publisherIntervalSec: Number(process.env.PUBLISHER_INTERVAL_SEC ?? 15),
  metricsIntervalSec: Number(process.env.METRICS_INTERVAL_SEC ?? 60),
  maxPublishAttempts: Number(process.env.MAX_PUBLISH_ATTEMPTS ?? 3),

  corsOrigin: process.env.CORS_ORIGIN ?? '*',

  // Playwright (đăng thật bằng cookie qua trình duyệt)
  playwrightHeadless: (process.env.PLAYWRIGHT_HEADLESS ?? 'true') !== 'false',
  playwrightDebugDir: process.env.PLAYWRIGHT_DEBUG_DIR ?? 'debug',
  tiktokUploadUrl: process.env.TIKTOK_UPLOAD_URL ?? 'https://www.tiktok.com/tiktokstudio/upload',
  // Nền tảng nào dùng adapter thật (Playwright). Mặc định chỉ tiktok.
  realPlatforms: (process.env.REAL_PLATFORMS ?? 'tiktok').split(',').map((s) => s.trim()).filter(Boolean),
};

export function assertProdSecrets() {
  if (env.nodeEnv !== 'production') return;
  const weak: string[] = [];
  if (env.jwtSecret.includes('dev-insecure')) weak.push('JWT_SECRET');
  if (env.encryptionKey.includes('dev-insecure')) weak.push('ENCRYPTION_KEY');
  if (weak.length) {
    throw new Error(`Ở production phải đặt biến: ${weak.join(', ')}`);
  }
}
