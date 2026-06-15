import { createApp } from './app.js';
import { connectDb, disconnectDb } from './config/db.js';
import { env, assertProdSecrets } from './config/env.js';
import { startWorkers, stopWorkers } from './worker/index.js';

async function main() {
  assertProdSecrets();
  await connectDb();

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[server] Đang chạy tại http://localhost:${env.port} (${env.nodeEnv})`);
  });

  startWorkers();

  const shutdown = async (signal: string) => {
    console.log(`\n[server] Nhận ${signal}, đang tắt...`);
    stopWorkers();
    server.close();
    await disconnectDb();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((err) => {
  console.error('[server] Khởi động thất bại:', err);
  process.exit(1);
});
