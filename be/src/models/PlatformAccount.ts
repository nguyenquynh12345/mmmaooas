import { Schema, model, Types, type InferSchemaType } from 'mongoose';

export const PLATFORMS = ['tiktok', 'youtube', 'facebook'] as const;
export const ACCOUNT_STATUSES = ['active', 'expired', 'banned'] as const;

const platformAccountSchema = new Schema(
  {
    userId: { type: Types.ObjectId, ref: 'User', required: true },
    platform: { type: String, enum: PLATFORMS, required: true },
    accountName: { type: String, required: true },
    // Cookie LƯU DẠNG MÃ HÓA (AES) — không bao giờ lưu plaintext, không log ra.
    cookieEncrypted: { type: String, required: true },
    status: { type: String, enum: ACCOUNT_STATUSES, default: 'active' },
    lastCheckedAt: { type: Date },
  },
  { timestamps: true }
);

platformAccountSchema.index({ userId: 1, platform: 1 });

export type PlatformAccount = InferSchemaType<typeof platformAccountSchema>;
export const PlatformAccountModel = model('PlatformAccount', platformAccountSchema, 'platformAccounts');
