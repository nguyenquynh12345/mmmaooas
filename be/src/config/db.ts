import mongoose from 'mongoose';
import { env } from './env.js';
import { RoleModel } from '../models/index.js';

mongoose.set('strictQuery', true);

let connected = false;

async function seedDefaultRoles() {
  const defaultRoles = [
    {
      key: 'admin',
      name: 'Quản trị viên',
      description: 'Quyền cao nhất, quản lý toàn bộ hệ thống',
      permissions: [
        'accounts:read', 'accounts:write',
        'videos:read', 'videos:write',
        'posts:read', 'posts:write',
        'metrics:read',
        'ai:use',
        'users:read', 'users:write',
        'roles:read', 'roles:write'
      ]
    },
    {
      key: 'member',
      name: 'Thành viên',
      description: 'Có quyền upload, hẹn giờ đăng và xem chỉ số',
      permissions: [
        'accounts:read', 'accounts:write',
        'videos:read', 'videos:write',
        'posts:read', 'posts:write',
        'metrics:read',
        'ai:use'
      ]
    },
    {
      key: 'viewer',
      name: 'Chỉ xem',
      description: 'Chỉ có quyền xem thông tin, không thể thay đổi dữ liệu',
      permissions: [
        'accounts:read',
        'videos:read',
        'posts:read',
        'metrics:read'
      ]
    }
  ];

  for (const role of defaultRoles) {
    const exists = await RoleModel.findOne({ key: role.key });
    if (!exists) {
      await RoleModel.create(role);
      console.log(`[db] Seeded default role: ${role.key}`);
    }
  }
}

export async function connectDb(): Promise<typeof mongoose> {
  if (connected) return mongoose;

  mongoose.connection.on('connected', () => {
    console.log(`[db] Đã kết nối MongoDB → ${env.mongoDb}`);
  });
  mongoose.connection.on('error', (err) => {
    console.error('[db] Lỗi kết nối MongoDB:', err.message);
  });
  mongoose.connection.on('disconnected', () => {
    console.warn('[db] Mất kết nối MongoDB');
  });

  await mongoose.connect(env.mongoUri, {
    dbName: env.mongoDb,
    serverSelectionTimeoutMS: 8000,
  });

  connected = true;

  try {
    await seedDefaultRoles();
  } catch (err) {
    console.error('[db] Lỗi seeding default roles:', err);
  }

  return mongoose;
}

export async function disconnectDb(): Promise<void> {
  if (!connected) return;
  await mongoose.disconnect();
  connected = false;
}
