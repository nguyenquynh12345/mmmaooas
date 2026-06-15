import { Router } from 'express';
import mongoose from 'mongoose';

export const healthRouter = Router();

const STATES: Record<number, string> = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

healthRouter.get('/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

healthRouter.get('/health/db', async (_req, res) => {
  const state = mongoose.connection.readyState;
  try {
    await mongoose.connection.db?.admin().ping();
    res.json({
      db: STATES[state] ?? String(state),
      dbName: mongoose.connection.name,
      ping: 'ok',
    });
  } catch (err) {
    res.status(503).json({
      db: STATES[state] ?? String(state),
      ping: 'failed',
      error: err instanceof Error ? err.message : String(err),
    });
  }
});
