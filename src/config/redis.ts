import Redis from 'ioredis';
import { env } from './env';
import { logger } from '../utils/logger';

export const redis = new Redis(env.redisUrl, {
  maxRetriesPerRequest: null,
  retryStrategy: (times) => {
    if (times > 10) return null;
    return Math.min(times * 500, 5000);
  },
});

redis.on('connect', () => logger.info('✅ Redis connected'));
redis.on('error', (err) => logger.error({ err }, '❌ Redis error'));

export async function connectRedis(): Promise<void> {
  await redis.ping();
  logger.info('✅ Redis ping OK');
}

// Session helpers
export const SessionStore = {
  async get(key: string): Promise<string | null> {
    return redis.get(`session:${key}`);
  },
  async set(key: string, value: string, ttlSeconds = 3600): Promise<void> {
    await redis.setex(`session:${key}`, ttlSeconds, value);
  },
  async del(key: string): Promise<void> {
    await redis.del(`session:${key}`);
  },
  async expire(key: string, ttlSeconds: number): Promise<void> {
    await redis.expire(`session:${key}`, ttlSeconds);
  },
  async quit(): Promise<void> {
    await redis.quit();
  },
};
