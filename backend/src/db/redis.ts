import { createClient, RedisClientType } from 'redis';
import { config } from '../config';
import { logger } from '../config/logger';

let redisClient: RedisClientType | null = null;

if (config.redis.enabled && config.redis.url) {
  redisClient = createClient({ url: config.redis.url }) as RedisClientType;
  redisClient.on('error', (err: Error) => logger.error('Redis client error', err));
  redisClient.on('connect', () => logger.info('Redis connected'));
}

export async function connectRedis(): Promise<void> {
  if (!config.redis.enabled || !redisClient) {
    logger.info('Redis disabled (REDIS_ENABLED=false or no REDIS_URL); cache and job queue off');
    return;
  }
  await redisClient.connect();
}

export async function cacheGet(key: string): Promise<string | null> {
  if (!redisClient) return null;
  return redisClient.get(key);
}

export async function cacheSet(key: string, value: string, ttlSeconds = 300): Promise<void> {
  if (!redisClient) return;
  await redisClient.set(key, value, { EX: ttlSeconds });
}

export async function cacheDel(key: string): Promise<void> {
  if (!redisClient) return;
  await redisClient.del(key);
}
