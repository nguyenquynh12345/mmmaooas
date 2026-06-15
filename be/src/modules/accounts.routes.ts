import { Router } from 'express';
import { z } from 'zod';
import { PlatformAccountModel, PLATFORMS } from '../models/index.js';
import { encrypt } from '../lib/crypto.js';
import { getAdapter } from '../adapters/index.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const accountsRouter = Router();
accountsRouter.use(requireAuth);

const createSchema = z.object({
  platform: z.enum(PLATFORMS),
  accountName: z.string().min(1),
  cookie: z.string().min(1, 'Cookie không được rỗng'),
});

// KHÔNG bao giờ trả cookie ra ngoài.
function publicView(acc: {
  id: string;
  platform: string;
  accountName: string;
  status: string;
  lastCheckedAt?: Date | null;
  createdAt?: Date;
}) {
  return {
    id: acc.id,
    platform: acc.platform,
    accountName: acc.accountName,
    status: acc.status,
    lastCheckedAt: acc.lastCheckedAt ?? null,
    createdAt: acc.createdAt,
  };
}

accountsRouter.get(
  '/',
  requirePermission('accounts:read'),
  asyncHandler(async (req, res) => {
    const accounts = await PlatformAccountModel.find({ userId: req.user!.sub }).sort({ createdAt: -1 });
    res.json(accounts.map((a) => publicView(a as never)));
  })
);

accountsRouter.post(
  '/',
  requirePermission('accounts:write'),
  asyncHandler(async (req, res) => {
    const { platform, accountName, cookie } = createSchema.parse(req.body);

    // Validate cookie qua adapter trước khi lưu.
    const adapter = getAdapter(platform);
    const valid = await adapter.validateCookie(cookie);

    const account = await PlatformAccountModel.create({
      userId: req.user!.sub,
      platform,
      accountName,
      cookieEncrypted: encrypt(cookie),
      status: valid ? 'active' : 'expired',
      lastCheckedAt: new Date(),
    });
    res.status(201).json(publicView(account as never));
  })
);

// Cập nhật cookie (khi cookie cũ hết hạn).
accountsRouter.put(
  '/:id/cookie',
  requirePermission('accounts:write'),
  asyncHandler(async (req, res) => {
    const { cookie } = z.object({ cookie: z.string().min(1) }).parse(req.body);
    const account = await PlatformAccountModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!account) throw new HttpError(404, 'Không tìm thấy tài khoản');

    const adapter = getAdapter(account.platform as never);
    const valid = await adapter.validateCookie(cookie);
    account.cookieEncrypted = encrypt(cookie);
    account.status = valid ? 'active' : 'expired';
    account.lastCheckedAt = new Date();
    await account.save();
    res.json(publicView(account as never));
  })
);

accountsRouter.delete(
  '/:id',
  requirePermission('accounts:write'),
  asyncHandler(async (req, res) => {
    const r = await PlatformAccountModel.deleteOne({ _id: req.params.id, userId: req.user!.sub });
    if (r.deletedCount === 0) throw new HttpError(404, 'Không tìm thấy tài khoản');
    res.status(204).end();
  })
);
