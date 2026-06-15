import path from 'node:path';
import fs from 'node:fs/promises';
import { Router } from 'express';
import { Types } from 'mongoose';
import { VideoModel, PostModel } from '../models/index.js';
import { uploadMedia, kindFromMime, uploadRoot } from '../middleware/upload.js';
import { asyncHandler, HttpError } from '../lib/http.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { downloadFromUrl, downloadImagesFromUrl } from '../lib/ytdlp.js';
import { downloadImageFromUrl } from '../lib/imageDownload.js';
import { isInstagramUrl, downloadInstagramImages } from '../lib/instagram.js';
import { removeThumb } from '../routes/thumb.js';

export const videosRouter = Router();
videosRouter.use(requireAuth);

// Lọc theo loại media. Video gồm cả tài liệu cũ chưa có trường kind.
function kindFilter(kind?: string) {
  if (kind === 'image') return { kind: 'image' };
  if (kind === 'video') return { kind: { $ne: 'image' } };
  return {};
}

// GET /videos?kind=video|image&page=1&limit=12  → danh sách có phân trang.
videosRouter.get(
  '/',
  requirePermission('videos:read'),
  asyncHandler(async (req, res) => {
    const userId = req.user!.sub;
    const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(60, Math.max(1, Number(req.query.limit) || 12));
    const filter = { userId, ...kindFilter(kind) };

    const [items, total] = await Promise.all([
      VideoModel.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      VideoModel.countDocuments(filter),
    ]);

    // Số bài đăng đang dùng mỗi video (để biết có xóa được không).
    const counts = await PostModel.aggregate<{ _id: Types.ObjectId; c: number }>([
      { $match: { userId: new Types.ObjectId(userId) } },
      { $group: { _id: '$videoId', c: { $sum: 1 } } },
    ]);
    const map = new Map(counts.map((x) => [String(x._id), x.c]));

    res.json({
      items: items.map((v) => {
        const kind = v.kind ?? 'video';
        return {
          ...v,
          kind,
          url: `/uploads/${v.filePath}`,
          // Ảnh dùng bản thu nhỏ cho lưới; video dùng chính file (lấy khung hình).
          thumbUrl: kind === 'image' ? `/thumb/${v.filePath}` : `/uploads/${v.filePath}`,
          postCount: map.get(String(v._id)) ?? 0,
        };
      }),
      total,
      page,
      limit,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  })
);

// Upload file (video hoặc ảnh) từ máy.
videosRouter.post(
  '/',
  requirePermission('videos:write'),
  uploadMedia.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Thiếu file (field "file")');
    const video = await VideoModel.create({
      userId: req.user!.sub,
      kind: kindFromMime(req.file.mimetype),
      title: req.body.title || req.file.originalname,
      description: req.body.description || '',
      filePath: req.file.filename, // tên file trong uploadDir
      size: req.file.size,
    });
    res.status(201).json(video);
  })
);

// Tải media từ URL: ảnh tải trực tiếp, video qua yt-dlp đa nền tảng.
videosRouter.post(
  '/from-url',
  requirePermission('videos:write'),
  asyncHandler(async (req, res) => {
    const url = String(req.body.url ?? '').trim();
    if (!url) throw new HttpError(400, 'Thiếu URL (field "url")');
    const kind = req.body.kind === 'image' ? 'image' : 'video';

    if (kind === 'image') {
      // 1) Link ảnh trực tiếp → tải thẳng.
      // 2) Bài Instagram → API media info (lấy hết slide, cần cookie).
      // 3) Nền tảng khác → yt-dlp bóc ảnh.
      const direct = await downloadImageFromUrl(url, req.body.title);
      const items = direct
        ? [direct]
        : isInstagramUrl(url)
          ? await downloadInstagramImages(url, req.body.title)
          : await downloadImagesFromUrl(url, req.body.title);

      const docs = [];
      for (const it of items) {
        docs.push(
          await VideoModel.create({
            userId: req.user!.sub,
            kind: 'image',
            title: it.title,
            description: req.body.description || '',
            filePath: it.filePath,
            size: it.size,
            sourceUrl: it.sourceUrl,
          })
        );
      }
      res.status(201).json({ title: docs[0].title, count: docs.length });
      return;
    }

    const downloaded = await downloadFromUrl(url, req.body.title);
    const video = await VideoModel.create({
      userId: req.user!.sub,
      kind,
      title: downloaded.title,
      description: req.body.description || '',
      filePath: downloaded.filePath,
      size: downloaded.size,
      sourceUrl: downloaded.sourceUrl,
    });
    res.status(201).json(video);
  })
);

// Xóa nhiều media cùng lúc. Bỏ qua mục đang được dùng bởi bài đăng.
videosRouter.post(
  '/bulk-delete',
  requirePermission('videos:write'),
  asyncHandler(async (req, res) => {
    const ids = Array.isArray(req.body.ids) ? req.body.ids.filter((x: unknown) => typeof x === 'string') : [];
    if (!ids.length) throw new HttpError(400, 'Thiếu danh sách id cần xóa');

    const videos = await VideoModel.find({ _id: { $in: ids }, userId: req.user!.sub });
    const used = await PostModel.find({ videoId: { $in: videos.map((v) => v.id) } }).distinct('videoId');
    const usedSet = new Set(used.map(String));

    let deleted = 0;
    for (const v of videos) {
      if (usedSet.has(String(v.id))) continue;
      await v.deleteOne();
      await fs.rm(path.join(uploadRoot, v.filePath)).catch(() => {});
      removeThumb(v.filePath);
      deleted++;
    }
    res.json({ deleted, skipped: videos.length - deleted });
  })
);

videosRouter.delete(
  '/:id',
  requirePermission('videos:write'),
  asyncHandler(async (req, res) => {
    const video = await VideoModel.findOne({ _id: req.params.id, userId: req.user!.sub });
    if (!video) throw new HttpError(404, 'Không tìm thấy media');

    const usedBy = await PostModel.countDocuments({ videoId: video.id });
    if (usedBy > 0) throw new HttpError(409, 'Đang được dùng bởi bài đăng, không thể xóa');

    await video.deleteOne();
    await fs.rm(path.join(uploadRoot, video.filePath)).catch(() => {});
    removeThumb(video.filePath);
    res.status(204).end();
  })
);
