import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';

/**
 * Verify Evolution API webhook signature (if configured)
 * Evolution API can send a webhook key in the header
 */
export function verifyEvolutionWebhook(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Evolution API sends apikey in header
  const incomingKey = req.headers['apikey'] as string | undefined;

  // In dev mode, skip verification
  if (env.isDev) {
    next();
    return;
  }

  if (!incomingKey || incomingKey !== env.evolution.apiKey) {
    logger.warn({ ip: req.ip }, '⚠️ Invalid webhook signature');
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  next();
}

/**
 * Meta WhatsApp Cloud API webhook verification (GET request challenge)
 */
export function verifyMetaWebhook(req: Request, res: Response): void {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === env.waVerifyToken) {
    logger.info('✅ Meta webhook verified');
    res.status(200).send(challenge);
  } else {
    res.status(403).json({ error: 'Forbidden' });
  }
}
