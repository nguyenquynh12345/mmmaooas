import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const POST_STATUSES = [
  'draft',
  'scheduled',
  'publishing',
  'published',
  'failed',
] as const;

const latestMetricsSchema = new Schema(
  {
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    collectedAt: { type: Date },
  },
  { _id: false }
);

const postSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    videoId: { type: Types.ObjectId, ref: 'Video', required: true },
    platformAccountId: { type: Types.ObjectId, ref: 'PlatformAccount', required: true },
    caption: { type: String, default: '' },
    hashtags: { type: [String], default: [] },
    scheduledAt: { type: Date },
    status: { type: String, enum: POST_STATUSES, default: 'draft' },
    platformPostId: { type: String },
    publishedUrl: { type: String },
    errorMessage: { type: String },
    publishedAt: { type: Date },
    attempts: { type: Number, default: 0 },
    // snapshot chỉ số mới nhất (đọc nhanh); lịch sử đầy đủ ở collection postMetrics
    latestMetrics: { type: latestMetricsSchema },
  },
  { timestamps: true }
);

// Worker quét các post đến giờ đăng
postSchema.index({ status: 1, scheduledAt: 1 });
postSchema.index({ userId: 1 });

export type Post = InferSchemaType<typeof postSchema>;
export const PostModel = model('Post', postSchema, 'posts');
