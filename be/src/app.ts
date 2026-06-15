import express from 'express';
import cors from 'cors';
import { healthRouter } from './routes/health.js';
import { authRouter } from './modules/auth.routes.js';
import { accountsRouter } from './modules/accounts.routes.js';
import { videosRouter } from './modules/videos.routes.js';
import { postsRouter } from './modules/posts.routes.js';
import { metricsRouter } from './modules/metrics.routes.js';
import { aiRouter } from './modules/ai.routes.js';
import { usersRouter } from './modules/users.routes.js';
import { rolesRouter } from './modules/roles.routes.js';
import { settingsRouter } from './modules/settings.routes.js';
import { errorHandler } from './middleware/error.js';
import { uploadRoot } from './middleware/upload.js';
import { thumbRouter } from './routes/thumb.js';
import { env } from './config/env.js';

export function createApp() {
  const app = express();

  app.use(cors({ origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',') }));
  app.use(express.json({ limit: '1mb' }));

  // File video tĩnh (dev/local). Production nên dùng S3/MinIO + CDN.
  app.use('/uploads', express.static(uploadRoot));
  // Ảnh thu nhỏ cho lưới thư viện (resize + cache).
  app.use('/thumb', thumbRouter);

  app.use('/api', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/accounts', accountsRouter);
  app.use('/api/videos', videosRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/metrics', metricsRouter);
  app.use('/api/ai', aiRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/roles', rolesRouter);
  app.use('/api/settings', settingsRouter);

  app.get('/', (_req, res) => {
    res.json({ name: 'social-poster-backend', version: '0.1.0' });
  });

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not Found' });
  });

  app.use(errorHandler);

  return app;
}
