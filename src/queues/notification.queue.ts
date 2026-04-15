/**
 * BullMQ notification queue definition.
 * Extracted from notification.service.ts for cleaner separation of concerns.
 * 
 * The queue itself is exported from notification.service for backward compat,
 * but new code should import from here.
 */

import { Queue, QueueEvents } from 'bullmq';
import { redis } from '../config/redis';
import { env } from '../config/env';
import { NotificationPayload } from '../types';

export const QUEUE_NAME = 'kasir-notifications';

// ── Queue ─────────────────────────────────────────────────────────────────────

export const notificationQueue = new Queue<NotificationPayload>(QUEUE_NAME, {
  connection: redis,
  defaultJobOptions: {
    attempts: env.notification.maxReminders,
    backoff: {
      type: 'fixed',
      delay: env.notification.reminderIntervalMs,
    },
    removeOnComplete: { count: 100 },
    removeOnFail: { count: 50 },
  },
});

// ── Queue Events (for monitoring) ─────────────────────────────────────────────

export const queueEvents = new QueueEvents(QUEUE_NAME, { connection: redis });

// ── Queue helpers ─────────────────────────────────────────────────────────────

/**
 * Schedule a kasir reminder job with deduplication via jobId
 */
export async function scheduleReminder(
  payload: NotificationPayload,
  delayMs: number
): Promise<void> {
  await notificationQueue.add('reminder', payload, {
    delay: delayMs,
    jobId: `${payload.referenceType}-${payload.referenceId}-reminder`,
  });
}

/**
 * Cancel all pending reminders for a specific order/reservation
 */
export async function cancelReminder(
  referenceType: string,
  referenceId: string
): Promise<void> {
  const jobId = `${referenceType}-${referenceId}-reminder`;
  const job = await notificationQueue.getJob(jobId);
  if (job) {
    await job.remove();
  }
}

/**
 * Get queue health stats
 */
export async function getQueueStats() {
  const [waiting, active, completed, failed, delayed] = await Promise.all([
    notificationQueue.getWaitingCount(),
    notificationQueue.getActiveCount(),
    notificationQueue.getCompletedCount(),
    notificationQueue.getFailedCount(),
    notificationQueue.getDelayedCount(),
  ]);

  return { waiting, active, completed, failed, delayed };
}
