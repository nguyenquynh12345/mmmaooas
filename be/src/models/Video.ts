import { Schema, model, Types, type InferSchemaType } from 'mongoose';

const videoSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    // Loại media: 'video' (đăng được) hoặc 'image' (ảnh trong thư viện).
    kind: { type: String, enum: ['video', 'image'], default: 'video' },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    filePath: { type: String, required: true },
    thumbnail: { type: String },
    duration: { type: Number }, // giây
    size: { type: Number }, // byte
    sourceUrl: { type: String }, // URL gốc nếu tải từ nền tảng khác
  },
  { timestamps: true }
);

videoSchema.index({ userId: 1 });

export type Video = InferSchemaType<typeof videoSchema>;
export const VideoModel = model('Video', videoSchema, 'videos');
