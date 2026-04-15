import { Request, Response, NextFunction } from 'express';
import { redis } from '../../config/redis';
import { logger } from '../../utils/logger';

interface RateLimitOptions {
  windowMs: number;   // Time window in milliseconds
  max: number;        // Max requests per window
  keyPrefix: string;  // Redis key prefix
  message?: string;
}

/**
 * Redis-based rate limiter middleware
 */
function createRateLimiter(options: RateLimitOptions) {
  const { windowMs, max, keyPrefix, message } = options;
  const windowSec = Math.ceil(windowMs / 1000);

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const identifier = req.ip ?? req.headers['x-forwarded-for'] ?? 'unknown';
    const key = `ratelimit:${keyPrefix}:${identifier}`;

    try {
      const current = await redis.incr(key);

      if (current === 1) {
        // First request — set expiry
        await redis.expire(key, windowSec);
      }

      const ttl = await redis.ttl(key);
      res.setHeader('X-RateLimit-Limit', max);
      res.setHeader('X-RateLimit-Remaining', Math.max(0, max - current));
      res.setHeader('X-RateLimit-Reset', Date.now() + ttl * 1000);

      if (current > max) {
        logger.warn({ ip: identifier, key, current }, '⚠️ Rate limit exceeded');
        res.status(429).json({
          success: false,
          message: message ?? 'Too many requests, please try again later.',
          retryAfter: ttl,
        });
        return;
      }

      next();
    } catch (err) {
      // If Redis is down, allow the request (fail open)
      logger.error({ err }, '❌ Rate limiter Redis error, failing open');
      next();
    }
  };
}

// ── Pre-configured limiters ───────────────────────────────────────────────────

/**
 * Admin API rate limiter: 100 req/min per IP
 */
export const adminApiLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 100,
  keyPrefix: 'admin',
  message: 'Too many admin API requests. Limit: 100/min.',
});

/**
 * Webhook rate limiter: 300 req/min per IP (higher for legitimate webhook providers)
 */
export const webhookLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 300,
  keyPrefix: 'webhook',
  message: 'Webhook rate limit exceeded.',
});

/**
 * Strict limiter for sensitive endpoints: 10 req/min
 */
export const strictLimiter = createRateLimiter({
  windowMs: 60_000,
  max: 10,
  keyPrefix: 'strict',
  message: 'Too many requests on this endpoint.',
});

export { createRateLimiter };
