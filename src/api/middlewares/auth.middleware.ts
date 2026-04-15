import { Request, Response, NextFunction } from 'express';
import { env } from '../../config/env';

/**
 * Middleware to authenticate admin API requests
 * Uses Bearer token or x-api-key header
 */
export function adminAuth(req: Request, res: Response, next: NextFunction): void {
  const apiKey =
    req.headers['x-api-key'] ||
    req.headers.authorization?.replace('Bearer ', '');

  if (!apiKey || apiKey !== env.adminApiKey) {
    res.status(401).json({ success: false, message: 'Unauthorized' });
    return;
  }
  next();
}
