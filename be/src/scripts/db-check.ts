// Kiểm tra kết nối DB độc lập, không cần khởi động web server.
// Chạy: npm run db:check
import { connectDb, disconnectDb } from '../config/db.js';
import { UserModel, PlatformAccountModel, VideoModel, PostModel, PostMetricsModel } from '../models/index.js';

async function main() {
  await connectDb();

  const counts = {
    users: await UserModel.estimatedDocumentCount(),
    platformAccounts: await PlatformAccountModel.estimatedDocumentCount(),
    videos: await VideoModel.estimatedDocumentCount(),
    posts: await PostModel.estimatedDocumentCount(),
    postMetrics: await PostMetricsModel.estimatedDocumentCount(),
  };

  console.log('Số document mỗi collection:', counts);
  console.log('✅ Kết nối DB OK');

  await disconnectDb();
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Kết nối DB thất bại:', err);
  process.exit(1);
});
