import { connectDb, disconnectDb } from '../config/db.js';
import { UserModel } from '../models/index.js';

async function main() {
  await connectDb();
  
  const res = await UserModel.updateMany({}, { role: 'admin' });
  console.log(`[script] Đã cập nhật ${res.modifiedCount} người dùng thành vai trò admin.`);
  
  await disconnectDb();
  process.exit(0);
}

main().catch((err) => {
  console.error('[script] Lỗi cập nhật admin:', err);
  process.exit(1);
});
