import { Router } from 'express';
import { z } from 'zod';
import { PostModel, VideoModel, PlatformAccountModel } from '../models/index.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';

export const postsRouter = Router();
postsRouter.use(requireAuth);

const createSchema = z.object({
  videoId: z.string().min(1),
  // Đăng đồng loạt: 1 hoặc nhiều tài khoản nền tảng.
  platformAccountIds: z.array(z.string().min(1)).min(1),
  caption: z.string().default(''),
  hashtags: z.array(z.string()).default([]),
  // ISO datetime; bỏ trống = đăng ngay.
  scheduledAt: z.string().datetime().optional(),
});

postsRouter.get(
  '/',
  requirePermission('posts:read'),
  asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { userId: req.user!.sub };
    if (typeof req.query.status === 'string') filter.status = req.query.status;
    const posts = await PostModel.find(filter)
      .sort({ scheduledAt: 1, createdAt: -1 })
      .populate('videoId', 'title filePath')
      .populate('platformAccountId', 'platform accountName');
    res.json(posts);
  })
);

postsRouter.get(
  '/:id',
  requirePermission('posts:read'),
  asyncHandler(async (req, res) => {
    const post = await PostModel.findOne({ _id: req.params.id, userId: req.user!.sub })
      .populate('videoId', 'title filePath')
      .populate('platformAccountId', 'platform accountName');
    if (!post) throw new HttpError(404, 'Không tìm thấy bài đăng');
    res.json(post);
  })
);

postsRouter.post(
  '/',
  requirePermission('posts:write'),
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);

    const video = await VideoModel.findOne({ _id: body.videoId, userId: req.user!.sub, kind: { $ne: 'image' } });
    if (!video) throw new HttpError(404, 'Không tìm thấy video');

    const accounts = await PlatformAccountModel.find({
      _id: { $in: body.platformAccountIds },
      userId: req.user!.sub,
    });
    if (accounts.length !== body.platformAccountIds.length) {
      throw new HttpError(400, 'Có tài khoản không hợp lệ');
    }

    const scheduledAt = body.scheduledAt ? new Date(body.scheduledAt) : new Date();

    // Mỗi tài khoản → 1 Post (đăng đồng loạt).
    const posts = await PostModel.insertMany(
      accounts.map((acc) => ({
        userId: req.user!.sub,
        videoId: video.id,
        platformAccountId: acc.id,
        caption: body.caption,
        hashtags: body.hashtags,
        scheduledAt,
        status: 'scheduled',
      }))
    );

    res.status(201).json(posts);
  })
);

// Sửa tay link/ID bài đăng (khi tool bắt nhầm URL).
const linkSchema = z
  .object({
    publishedUrl: z.string().url().optional(),
    platformPostId: z.string().min(1).optional(),
  })
  .refine((d) => d.publishedUrl || d.platformPostId, {
    message: 'Cần ít nhất publishedUrl hoặc platformPostId',
  });

postsRouter.patch(
  '/:id/link',
  requirePermission('posts:write'),
  asyncHandler(async (req, res) => {
    const body = linkSchema.parse(req.body);
    const post = await PostModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!post) throw new HttpError(404, 'Không tìm thấy bài đăng');

    if (body.publishedUrl) {
      post.publishedUrl = body.publishedUrl;
      // Tự trích ID từ URL dạng .../video/<id> hoặc .../photo/<id>.
      const m = body.publishedUrl.match(/(?:video|photo)\/(\d+)/);
      if (m && !body.platformPostId) post.platformPostId = m[1];
    }
    if (body.platformPostId) post.platformPostId = body.platformPostId;
    await post.save();
    res.json(post);
  })
);

// Hủy bài chưa đăng.
postsRouter.post(
  '/:id/cancel',
  requirePermission('posts:write'),
  asyncHandler(async (req, res) => {
    const post = await PostModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!post) throw new HttpError(404, 'Không tìm thấy bài đăng');
    if (!['scheduled', 'draft', 'failed'].includes(post.status)) {
      throw new HttpError(409, `Không thể hủy bài ở trạng thái "${post.status}"`);
    }
    post.status = 'draft';
    await post.save();
    res.json(post);
  })
);

postsRouter.delete(
  '/:id',
  requirePermission('posts:write'),
  asyncHandler(async (req, res) => {
    const r = await PostModel.deleteOne({ _id: req.params.id, userId: req.user!.sub });
    if (r.deletedCount === 0) throw new HttpError(404, 'Không tìm thấy bài đăng');
    res.status(204).end();
  })
);
