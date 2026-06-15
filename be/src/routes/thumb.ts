import path from 'node:path';
import fs from 'node:fs';
import { Router } from 'express';
import sharp from 'sharp';
import { uploadRoot } from '../middleware/upload.js';

export const thumbDir = path.join(uploadRoot, '.thumbs');
fs.mkdirSync(thumbDir, { recursive: true });

const THUMB_WIDTH = 480;

export const thumbRouter = Router();

// GET /thumb/<filename> → ảnh thu nhỏ (webp) cho lưới; cache ra đĩa, lần sau trả ngay.
thumbRouter.get('/:name', async (req, res) => {
  // Chỉ lấy tên file (chặn path traversal).
  const name = path.basename(req.params.name);
  const src = path.join(uploadRoot, name);
  if (!fs.existsSync(src)) {
    res.status(404).end();
    return;
  }

  const cache = path.join(thumbDir, `${name}.webp`);
  res.type('image/webp');

  if (fs.existsSync(cache)) {
    res.sendFile(cache);
    return;
  }

  try {
    await sharp(src).rotate().resize({ width: THUMB_WIDTH, withoutEnlargement: true }).webp({ quality: 72 }).toFile(cache);
    res.sendFile(cache);
  } catch {
    // Không phải ảnh hoặc lỗi xử lý → trả file gốc.
    res.type(path.extname(name) || 'application/octet-stream');
    res.sendFile(src);
  }
});

// Xóa cache thumbnail của một file (gọi khi xóa media).
export function removeThumb(name: string) {
  fs.rm(path.join(thumbDir, `${path.basename(name)}.webp`), { force: true }, () => {});
}
