import { Schema, model, Types, type InferSchemaType } from 'mongoose';

const postMetricsSchema = new Schema(
  {
    postId: { type: Types.ObjectId, ref: 'Post', required: true },
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    collectedAt: { type: Date, required: true },
  },
  { timestamps: { createdAt: 'createdAt', updatedAt: false } }
);

// Vẽ biểu đồ tăng trưởng theo thời gian
postMetricsSchema.index({ postId: 1, collectedAt: -1 });

export type PostMetrics = InferSchemaType<typeof postMetricsSchema>;
export const PostMetricsModel = model('PostMetrics', postMetricsSchema, 'postMetrics');
