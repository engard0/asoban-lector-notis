import { createClient } from 'redis';
import { config } from '../config';
import { logger } from '../config/logger';

export const redisClient = createClient({
  url: config.redis.url,
});

redisClient.on('error', (err) => {
  logger.error('Redis client error', err);
});

redisClient.on('connect', () => {
  logger.info('Redis connected');
});

export async function connectRedis() {
  await redisClient.connect();
}

export async function cacheGet(key: string): Promise<string | null> {
  return redisClient.get(key);
}

export async function cacheSet(key: string, value: string, ttlSeconds = 300): Promise<void> {
  await redisClient.set(key, value, { EX: ttlSeconds });
}

export async function cacheDel(key: string): Promise<void> {
  await redisClient.del(key);
}
