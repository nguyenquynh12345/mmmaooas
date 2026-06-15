import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getCookiesStatus, saveCookies, clearCookies } from '../lib/cookies.js';

export const settingsRouter = Router();
settingsRouter.use(requireAuth);

// Trạng thái cookie yt-dlp/Instagram (không trả nội dung cookie).
settingsRouter.get(
  '/cookies',
  requirePermission('accounts:read'),
  asyncHandler(async (_req, res) => {
    res.json(await getCookiesStatus());
  })
);

const putSchema = z.object({
  // Nội dung file cookies.txt (định dạng Netscape). Frontend đọc file rồi gửi text lên.
  cookies: z.string().min(1, 'Nội dung cookie không được rỗng'),
});

// Tải lên / cập nhật cookie — lưu MÃ HÓA vào DB.
settingsRouter.put(
  '/cookies',
  requirePermission('accounts:write'),
  asyncHandler(async (req, res) => {
    const { cookies } = putSchema.parse(req.body);
    await saveCookies(cookies);
    res.json(await getCookiesStatus());
  })
);

// Xóa cookie đã lưu.
settingsRouter.delete(
  '/cookies',
  requirePermission('accounts:write'),
  asyncHandler(async (_req, res) => {
    await clearCookies();
    res.status(204).end();
  })
);
