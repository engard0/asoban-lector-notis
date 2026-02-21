import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';

import { config } from './config';
import { logger } from './config/logger';
import { connectRedis } from './db/redis';
import { errorHandler } from './middleware/errorHandler';

import authRoutes from './routes/auth';
import departmentRoutes from './routes/departments';
import notificationRoutes from './routes/notifications';
import taskRoutes from './routes/tasks';
import caseRoutes from './routes/cases';
import adminRoutes from './routes/admin';

const app = express();

// Middleware
app.use(helmet());
app.use(cors({ origin: config.frontendUrl, credentials: true }));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(morgan('combined', { stream: { write: (msg) => logger.info(msg.trim()) } }));

// Rate limiting
const limiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api/', limiter);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/departments', departmentRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/cases', caseRoutes);
app.use('/api/admin', adminRoutes);

// Error handler
app.use(errorHandler);

async function start() {
  try {
    await connectRedis();
    logger.info('Redis connected');

    app.listen(config.port, () => {
      logger.info(`API server running on port ${config.port}`);
    });
  } catch (err) {
    logger.error('Failed to start server', err);
    process.exit(1);
  }
}

start();

export default app;
