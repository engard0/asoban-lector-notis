import { config } from './config';
import { logger } from './config/logger';
import { connectRedis } from './db/redis';
import { createWorkers } from './jobs/queue';
import { startScheduler } from './jobs/scheduler';

async function start() {
  try {
    await connectRedis();
    logger.info('Redis connected (worker)');

    const workers = createWorkers();
    logger.info('Workers started: email-poll, extraction, matching, file-upload');

    startScheduler();
    logger.info('Scheduler started');

    // Graceful shutdown
    const shutdown = async () => {
      logger.info('Shutting down workers...');
      await Promise.all([
        workers.emailWorker.close(),
        workers.extractionWorker.close(),
        workers.matchingWorker.close(),
        workers.fileUploadWorker.close(),
      ]);
      process.exit(0);
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);
  } catch (err) {
    logger.error('Failed to start worker', err);
    process.exit(1);
  }
}

start();
