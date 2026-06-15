// Đồng bộ index của tất cả models lên MongoDB.
// Chạy: npm run db:indexes
import { connectDb, disconnectDb } from '../config/db.js';
import { UserModel, PlatformAccountModel, VideoModel, PostModel, PostMetricsModel } from '../models/index.js';

async function main() {
  await connectDb();

  const models = [UserModel, PlatformAccountModel, VideoModel, PostModel, PostMetricsModel];
  for (const m of models) {
    await m.syncIndexes();
    console.log(`✓ Đồng bộ index: ${m.modelName}`);
  }

  console.log('✅ Đồng bộ index xong');
  await disconnectDb();
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Đồng bộ index thất bại:', err);
  process.exit(1);
});
