import bcrypt from 'bcryptjs';
import { connectDb, disconnectDb } from '../config/db.js';
import { UserModel } from '../models/index.js';

const ADMIN_EMAIL = 'admin@gmail.com';
const ADMIN_PASSWORD = 'admin';

async function main() {
  await connectDb();

  const existing = await UserModel.findOne({ email: ADMIN_EMAIL });

  if (existing) {
    // Update existing account to admin with full permissions cleared (inherit from role)
    existing.role = 'admin';
    existing.permissions = undefined as any;
    existing.passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await existing.save();
    console.log(`[create-admin] Đã cập nhật tài khoản ${ADMIN_EMAIL} → role=admin, password reset.`);
  } else {
    // Create new admin account
    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await UserModel.create({
      email: ADMIN_EMAIL,
      passwordHash,
      role: 'admin',
      // permissions: undefined → kế thừa toàn bộ quyền từ role admin
    });
    console.log(`[create-admin] Đã tạo tài khoản ${ADMIN_EMAIL} với role=admin thành công.`);
  }

  await disconnectDb();
  process.exit(0);
}

main().catch((err) => {
  console.error('[create-admin] Lỗi:', err);
  process.exit(1);
});
