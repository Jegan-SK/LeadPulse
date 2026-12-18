import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { getEnv } from './config/env.js';
import { query } from './config/db.js';
import { AppError } from './utils/AppError.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { apiLimiter } from './middleware/rateLimiters.js';
import authRoutes from './routes/authRoutes.js';
import businessRoutes from './routes/businessRoutes.js';
import leadRoutes from './routes/leadRoutes.js';
import interactionRoutes from './routes/interactionRoutes.js';
import followUpRoutes from './routes/followUpRoutes.js';
import radarRoutes from './routes/radarRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';

export function createApp() {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new AppError(403, 'CORS_FORBIDDEN', 'Origin not allowed by CORS.'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  if (!env.isTest) {
    app.use(morgan('dev'));
  }

  app.get('/api/health', async (_req, res) => {
    try {
      await query('SELECT 1');
      const currentEnv = getEnv();
      res.json({
        status: 'ok',
        database: 'connected',
        ai_mode: currentEnv.geminiApiKey ? 'gemini' : 'fallback',
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: 'degraded',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }
  });

  app.use('/api', apiLimiter);
  app.use('/api/auth', authRoutes);
  app.use('/api/business', businessRoutes);
  app.use('/api/leads', leadRoutes);
  app.use('/api', interactionRoutes);
  app.use('/api/follow-ups', followUpRoutes);
  app.use('/api/radar', radarRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api', analyticsRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
