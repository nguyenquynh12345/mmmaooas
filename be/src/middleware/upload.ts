import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import { env } from '../config/env.js';

const uploadRoot = path.resolve(process.cwd(), env.uploadDir);
fs.mkdirSync(uploadRoot, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadRoot),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const name = crypto.randomBytes(16).toString('hex') + ext;
    cb(null, name);
  },
});

const ALLOWED_VIDEO = new Set(['video/mp4', 'video/quicktime', 'video/x-matroska', 'video/webm', 'video/x-msvideo']);
const ALLOWED_IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']);

export const uploadVideo = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_VIDEO.has(file.mimetype)) cb(null, true);
    else cb(new Error(`Định dạng video không hỗ trợ: ${file.mimetype}`));
  },
});

// Nhận cả video lẫn ảnh — dùng cho thư viện media.
export const uploadMedia = multer({
  storage,
  limits: { fileSize: env.maxUploadMb * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_VIDEO.has(file.mimetype) || ALLOWED_IMAGE.has(file.mimetype)) cb(null, true);
    else cb(new Error(`Định dạng không hỗ trợ: ${file.mimetype}`));
  },
});

// Suy ra loại media từ mimetype.
export function kindFromMime(mime: string): 'video' | 'image' {
  return mime.startsWith('image/') ? 'image' : 'video';
}

export { uploadRoot };
