import { Request, Response } from 'express';
import { processIncomingMessage } from '../../services/conversation.service';
import { notificationService } from '../../services/notification.service';
import { extractPhoneFromJid, extractMessageText, EvolutionWebhookPayload } from '../../types/whatsapp.types';
import { normalizePhone, maskPhone } from '../../utils/phone.utils';
import { logger } from '../../utils/logger';
import { env } from '../../config/env';

/**
 * Handle incoming Evolution API webhook
 */
export async function handleEvolutionWebhook(req: Request, res: Response): Promise<void> {
  // Always respond 200 immediately to avoid Evolution API retries
  res.sendStatus(200);

  try {
    const payload = req.body as EvolutionWebhookPayload;

    // Only process incoming messages (not outgoing)
    if (payload.event !== 'messages.upsert') return;
    if (payload.data?.key?.fromMe) return;

    const jid = payload.data?.key?.remoteJid;
    if (!jid || jid.includes('@g.us')) return; // Skip group messages

    const phone = normalizePhone(extractPhoneFromJid(jid));
    const name = payload.data?.pushName;
    const text = extractMessageText(payload.data);
    const messageId = payload.data?.key?.id;

    if (!text) {
      logger.debug({ phone: maskPhone(phone) }, 'Non-text message received, skipping');
      return;
    }

    logger.info({ phone: maskPhone(phone), event: payload.event }, '📩 Webhook received');

    // ── Check if this is a kasir reply ──────────────────────────────
    // Kasir numbers are stored in DB — check if sender is a kasir
    const isKasirReply = await checkIfKasirNumber(phone);
    if (isKasirReply) {
      const handled = await notificationService.handleKasirReply(phone, text);
      if (handled) {
        logger.info({ phone: maskPhone(phone) }, '✅ Kasir reply handled');
        return;
      }
      // If not a confirmation reply, fall through to normal conversation
    }

    // ── Process as customer message ──────────────────────────────────
    await processIncomingMessage(phone, text, name, messageId);
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ Webhook processing error');
  }
}

/**
 * Handle Meta WhatsApp Cloud API webhook (POST)
 * For future migration to official API
 */
export async function handleMetaWebhook(req: Request, res: Response): Promise<void> {
  res.sendStatus(200);

  try {
    const { entry } = req.body;
    if (!entry?.length) return;

    for (const e of entry) {
      for (const change of e.changes ?? []) {
        if (change.field !== 'messages') continue;

        const messages = change.value?.messages;
        if (!messages?.length) continue;

        for (const message of messages) {
          if (message.type !== 'text') continue;

          const phone = normalizePhone(message.from);
          const text = message.text?.body;
          const name = change.value?.contacts?.[0]?.profile?.name;
          const messageId = message.id;

          if (text) {
            // ── Check if this is a kasir reply ──────────────────────────────
            const isKasirReply = await checkIfKasirNumber(phone);
            if (isKasirReply) {
              const handled = await notificationService.handleKasirReply(phone, text);
              if (handled) {
                logger.info({ phone: maskPhone(phone) }, '✅ Kasir reply handled via Meta API');
                continue;
              }
            }

            // ── Process as customer message ──────────────────────────────────
            await processIncomingMessage(phone, text, name, messageId);
          }
        }
      }
    }
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ Meta webhook processing error');
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────
import { pool } from '../../config/database';

async function checkIfKasirNumber(phone: string): Promise<boolean> {
  const result = await pool.query(
    'SELECT id FROM outlets WHERE wa_kasir_number = $1 AND is_active = true LIMIT 1',
    [phone]
  );
  return (result.rowCount ?? 0) > 0;
}
