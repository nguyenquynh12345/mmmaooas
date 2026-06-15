import { Schema, model, type InferSchemaType } from 'mongoose';

// Kho cấu hình chung dạng key/value. Giá trị nhạy cảm (cookie) LƯU DẠNG MÃ HÓA (AES).
const settingSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    // Giá trị đã mã hóa (AES-256-GCM) — không bao giờ lưu plaintext, không log ra.
    valueEncrypted: { type: String, required: true },
  },
  { timestamps: true }
);

export type Setting = InferSchemaType<typeof settingSchema>;
export const SettingModel = model('Setting', settingSchema, 'settings');
