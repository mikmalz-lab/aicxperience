/**
 * Notification worker — processes the BullMQ reminder queue.
 * Extracted from notification.service.ts for cleaner separation.
 * 
 * This file is the canonical worker definition.
 * notification.service.ts exports startNotificationWorker() for backward compat.
 */

import { Worker, Job } from 'bullmq';
import { redis } from '../../config/redis';
import { whatsappService } from '../../services/whatsapp.service';
import { reservationService } from '../../services/reservation.service';
import { orderService } from '../../services/order.service';
import { env } from '../../config/env';
import { logger } from '../../utils/logger';
import { NotificationPayload } from '../../types';
import { QUEUE_NAME } from '../notification.queue';

// ── Worker processor ──────────────────────────────────────────────────────────

async function processReminderJob(job: Job<NotificationPayload>): Promise<void> {
  const { referenceType, referenceId, kasirPhone, attempt } = job.data;

  logger.info({ referenceType, referenceId, attempt, jobId: job.id }, '⏰ Processing reminder job');

  // Check if order/reservation is still pending
  let isPending = false;
  if (referenceType === 'reservation') {
    const res = await reservationService.getById(referenceId);
    isPending = res?.status === 'pending';
  } else if (referenceType === 'online_order') {
    const ord = await orderService.getById(referenceId);
    isPending = ord?.status === 'pending';
  }

  if (!isPending) {
    logger.info({ referenceId, referenceType }, '✅ Already confirmed/cancelled — stopping reminders');
    return;
  }

  // Send reminder to kasir
  const shortId = referenceId.substring(0, 8);
  const urgencyPrefix = attempt >= 5 ? '🚨 *URGENT!* ' : '⚠️ ';

  const reminderText =
    `${urgencyPrefix}*REMINDER #${attempt} — Belum Dikonfirmasi!*\n\n` +
    `Pesanan ID: *${shortId}*\n` +
    `Jenis: ${referenceType === 'reservation' ? 'Reservasi' : 'Online Order'}\n\n` +
    `Segera konfirmasi!\n` +
    `✅ Balas *OK ${shortId}* untuk terima\n` +
    `❌ Balas *TOLAK ${shortId}* untuk tolak\n` +
    (attempt >= 5 ? '\n🚨 Manager sedang dihubungi karena tidak ada respons...' : '');

  await whatsappService.sendText(kasirPhone, reminderText);
  logger.info({ kasirPhone, attempt, shortId }, `📲 Reminder #${attempt} sent to kasir`);

  // Escalate to manager after 5 failed attempts
  if (attempt >= 5 && env.notification.escalationPhone) {
    const escalationMsg =
      `🚨 *ESKALASI NOTIFIKASI!*\n\n` +
      `Outlet tidak merespons pesanan *${shortId}* (${referenceType}) sudah *${attempt}x* reminder.\n` +
      `Nomor kasir: ${kasirPhone}\n\n` +
      `Tolong segera tindak lanjuti! 🙏`;

    await whatsappService.sendText(env.notification.escalationPhone, escalationMsg);
    logger.warn({ referenceId, attempt }, '🚨 Escalated to manager');
  }

  // Re-queue next reminder if not at max
  if (attempt < env.notification.maxReminders) {
    const { notificationQueue } = await import('../notification.queue');
    await notificationQueue.add(
      'reminder',
      { ...job.data, attempt: attempt + 1 },
      {
        delay: env.notification.reminderIntervalMs,
        jobId: `${referenceType}-${referenceId}-reminder`,
      }
    );
  } else {
    logger.warn({ referenceId, attempt }, '⚠️ Max reminders reached, giving up');
  }
}

// ── Worker factory ────────────────────────────────────────────────────────────

export function createNotificationWorker(): Worker<NotificationPayload> {
  const worker = new Worker<NotificationPayload>(
    QUEUE_NAME,
    processReminderJob,
    {
      connection: redis,
      concurrency: 10,
    }
  );

  worker.on('completed', (job) => {
    logger.debug({ jobId: job.id }, '✅ Notification job completed');
  });

  worker.on('failed', (job, err) => {
    logger.error({ jobId: job?.id, err: err.message }, '❌ Notification job failed');
  });

  worker.on('stalled', (jobId) => {
    logger.warn({ jobId }, '⚠️ Notification job stalled');
  });

  logger.info('🚀 Notification worker started');
  return worker;
}
