import { Router } from 'express';
import { Types } from 'mongoose';
import { PostMetricsModel, PostModel } from '../models/index.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { crawlPost } from '../worker/metricsCrawler.js';

export const metricsRouter = Router();
metricsRouter.use(requireAuth);

// Crawl chỉ số NGAY cho 1 bài (không chờ worker định kỳ).
metricsRouter.post(
  '/posts/:id/crawl',
  requirePermission('metrics:read'),
  asyncHandler(async (req, res) => {
    const post = await PostModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!post) throw new HttpError(404, 'Không tìm thấy bài đăng');
    if (post.status !== 'published' || !post.platformPostId) {
      throw new HttpError(409, 'Bài chưa đăng nên chưa có chỉ số để crawl');
    }
    const metrics = await crawlPost(post);
    res.json({ latestMetrics: metrics });
  })
);

// Lịch sử chỉ số của 1 bài (để vẽ biểu đồ tăng trưởng).
metricsRouter.get(
  '/posts/:id/history',
  requirePermission('metrics:read'),
  asyncHandler(async (req, res) => {
    const post = await PostModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!post) throw new HttpError(404, 'Không tìm thấy bài đăng');
    const history = await PostMetricsModel.find({ postId: post.id }).sort({ collectedAt: 1 });
    res.json(history);
  })
);

// Tổng quan dashboard: tổng view/like/comment, đếm theo trạng thái, theo nền tảng.
metricsRouter.get(
  '/summary',
  requirePermission('metrics:read'),
  asyncHandler(async (req, res) => {
    const userId = new Types.ObjectId(req.user!.sub);

    const [totals] = await PostModel.aggregate([
      { $match: { userId, status: 'published' } },
      {
        $group: {
          _id: null,
          views: { $sum: { $ifNull: ['$latestMetrics.views', 0] } },
          likes: { $sum: { $ifNull: ['$latestMetrics.likes', 0] } },
          comments: { $sum: { $ifNull: ['$latestMetrics.comments', 0] } },
          shares: { $sum: { $ifNull: ['$latestMetrics.shares', 0] } },
          publishedCount: { $sum: 1 },
        },
      },
    ]);

    const byStatus = await PostModel.aggregate([
      { $match: { userId } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);

    const byPlatform = await PostModel.aggregate([
      { $match: { userId, status: 'published' } },
      {
        $lookup: {
          from: 'platformAccounts',
          localField: 'platformAccountId',
          foreignField: '_id',
          as: 'acc',
        },
      },
      { $unwind: '$acc' },
      {
        $group: {
          _id: '$acc.platform',
          views: { $sum: { $ifNull: ['$latestMetrics.views', 0] } },
          likes: { $sum: { $ifNull: ['$latestMetrics.likes', 0] } },
          posts: { $sum: 1 },
        },
      },
    ]);

    res.json({
      totals: totals ?? { views: 0, likes: 0, comments: 0, shares: 0, publishedCount: 0 },
      byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
      byPlatform,
    });
  })
);
