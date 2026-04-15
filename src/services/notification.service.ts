import { Queue, Worker, Job } from 'bullmq';
import { redis } from '../config/redis';
import { whatsappService } from './whatsapp.service';
import { reservationService } from './reservation.service';
import { orderService } from './order.service';
import { bigOrderService } from './bigorder.service';
import { outletService } from './outlet.service';
import { query } from '../config/database';
import { env } from '../config/env';
import { logger } from '../utils/logger';
import { NotificationPayload } from '../types';

// ============================================
// QUEUE SETUP
// ============================================
const QUEUE_NAME = 'kasir-notifications';

export const notificationQueue = new Queue(QUEUE_NAME, {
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

// ============================================
// NOTIFICATION SERVICE CLASS
// ============================================
class NotificationService {
  /**
   * Send notification to outlet kasir for a new RESERVATION
   */
  async notifyKasirReservation(
    reservationId: string,
    customerPhone: string
  ): Promise<void> {
    const reservation = await reservationService.getById(reservationId);
    if (!reservation) return;

    const outlet = await outletService.getOutletById(reservation.outlet_id);
    if (!outlet) return;

    const message =
      `🔔 *PESANAN RESERVASI BARU!*\n\n` +
      `📍 Outlet: ${outlet.name}\n` +
      `📅 Tanggal: ${reservation.date}\n` +
      `🕐 Jam: ${String(reservation.time).substring(0, 5)}\n` +
      `👥 Jumlah: ${reservation.party_size} orang\n` +
      `🙍 Nama: ${reservation.customer_name ?? '-'}\n` +
      `📱 HP: ${customerPhone}\n` +
      (reservation.special_request ? `📝 Catatan: ${reservation.special_request}\n` : '') +
      `\n` +
      `✅ Balas "OK ${reservationId.substring(0, 8)}" untuk konfirmasi\n` +
      `❌ Balas "TOLAK ${reservationId.substring(0, 8)}" untuk tolak`;

    // Send first notification
    await whatsappService.sendText(outlet.wa_kasir_number, message);

    // Log notification
    await this.logNotification({
      targetType: 'kasir',
      targetPhone: outlet.wa_kasir_number,
      referenceType: 'reservation',
      referenceId: reservationId,
      messageContent: message,
    });

    // Schedule reminders
    await this.scheduleReminder({
      referenceType: 'reservation',
      referenceId: reservationId,
      kasirPhone: outlet.wa_kasir_number,
      outletId: outlet.id,
      messageContent: message,
      attempt: 1,
    });

    logger.info({ reservationId, kasir: outlet.wa_kasir_number }, '📲 Kasir notified for reservation');
  }

  /**
   * Send notification to outlet kasir for a new ONLINE ORDER
   */
  async notifyKasirOrder(orderId: string, customerPhone: string): Promise<void> {
    const order = await orderService.getById(orderId);
    if (!order) return;

    const outlet = await outletService.getOutletById(order.outlet_id);
    if (!outlet) return;

    const message =
      `🔔 *PESANAN ONLINE BARU!*\n\n` +
      `📍 Outlet: ${outlet.name}\n` +
      `📱 Pelanggan: ${customerPhone}\n` +
      `🚀 Tipe: ${order.order_type === 'delivery' ? 'Delivery' : 'Pickup'}\n` +
      `🔗 Link Order: ${order.order_link ?? '-'}\n\n` +
      `✅ Balas "TERIMA ${orderId.substring(0, 8)}" untuk konfirmasi\n` +
      `❌ Balas "TOLAK ${orderId.substring(0, 8)}" untuk tolak`;

    await whatsappService.sendText(outlet.wa_kasir_number, message);

    await this.logNotification({
      targetType: 'kasir',
      targetPhone: outlet.wa_kasir_number,
      referenceType: 'online_order',
      referenceId: orderId,
      messageContent: message,
    });

    await this.scheduleReminder({
      referenceType: 'online_order',
      referenceId: orderId,
      kasirPhone: outlet.wa_kasir_number,
      outletId: outlet.id,
      messageContent: message,
      attempt: 1,
    });

    logger.info({ orderId, kasir: outlet.wa_kasir_number }, '📲 Kasir notified for online order');
  }

  /**
   * Send notification to big order team
   */
  async notifyBigOrderTeam(bigOrderId: string, customerPhone: string): Promise<void> {
    const bigOrder = await bigOrderService.getById(bigOrderId);
    if (!bigOrder) return;

    const escalationPhone = env.notification.escalationPhone;
    if (!escalationPhone) {
      logger.warn('No escalation phone set, skipping big order notification');
      return;
    }

    const message =
      `🔔 *BIG ORDER INQUIRY BARU!*\n\n` +
      `📱 Pelanggan: ${customerPhone}\n` +
      `🙍 PIC: ${bigOrder.customer_name ?? '-'}\n` +
      `🎉 Acara: ${bigOrder.event_type ?? '-'}\n` +
      `📅 Tanggal: ${bigOrder.event_date ?? 'TBD'}\n` +
      `👥 Estimasi: ${bigOrder.estimated_pax ?? '-'} orang\n` +
      `💰 Budget: ${bigOrder.budget_range ?? 'TBD'}\n` +
      (bigOrder.special_request ? `📝 Catatan: ${bigOrder.special_request}\n` : '') +
      `\nID: ${bigOrderId.substring(0, 8)}\n` +
      `\nSegera follow up ke pelanggan ya! 🙏`;

    await whatsappService.sendText(escalationPhone, message);

    await this.logNotification({
      targetType: 'manager',
      targetPhone: escalationPhone,
      referenceType: 'big_order',
      referenceId: bigOrderId,
      messageContent: message,
    });

    logger.info({ bigOrderId, escalationPhone }, '📲 Big order team notified');
  }

  /**
   * Handle kasir reply message (e.g., "OK abc12345" or "TERIMA abc12345")
   */
  async handleKasirReply(kasirPhone: string, message: string): Promise<boolean> {
    const lower = message.toLowerCase().trim();

    const okMatch = lower.match(/^(ok|terima|siap|konfirmasi|acc)\s+([a-f0-9-]{8})/i);
    const rejectMatch = lower.match(/^(tolak|cancel|batal)\s+([a-f0-9-]{8})/i);

    if (okMatch) {
      const shortId = okMatch[2];
      await this.confirmByShortId(shortId, kasirPhone, 'confirmed');
      return true;
    }

    if (rejectMatch) {
      const shortId = rejectMatch[2];
      await this.confirmByShortId(shortId, kasirPhone, 'cancelled');
      return true;
    }

    return false;
  }

  // ============================================
  // PRIVATE HELPERS
  // ============================================

  private async scheduleReminder(payload: NotificationPayload): Promise<void> {
    await notificationQueue.add(
      'reminder',
      payload,
      {
        delay: env.notification.reminderIntervalMs,
        jobId: `${payload.referenceType}-${payload.referenceId}-reminder`,
      }
    );
  }

  private async logNotification(data: {
    targetType: string;
    targetPhone: string;
    referenceType: string;
    referenceId: string;
    messageContent: string;
  }): Promise<void> {
    await query(
      `INSERT INTO notification_logs (target_type, target_phone, reference_type, reference_id, message_content)
       VALUES ($1, $2, $3, $4, $5)`,
      [data.targetType, data.targetPhone, data.referenceType, data.referenceId, data.messageContent]
    );
  }

  private async confirmByShortId(
    shortId: string,
    kasirPhone: string,
    action: 'confirmed' | 'cancelled'
  ): Promise<void> {
    // Try reservation first
    const resResult = await query(
      `SELECT id FROM reservations WHERE LEFT(id::text, 8) = $1 AND status = 'pending' LIMIT 1`,
      [shortId]
    );
    if (resResult.rows.length > 0) {
      const rid = resResult.rows[0].id;
      if (action === 'confirmed') {
        await reservationService.confirmReservation(rid, `kasir:${kasirPhone}`);
      } else {
        await reservationService.cancelReservation(rid);
      }
      // Remove pending reminders
      await notificationQueue.remove(`reservation-${rid}-reminder`);
      logger.info({ rid, action }, '✅ Reservation status updated by kasir reply');
      return;
    }

    // Try online order
    const orderResult = await query(
      `SELECT id FROM online_orders WHERE LEFT(id::text, 8) = $1 AND status = 'pending' LIMIT 1`,
      [shortId]
    );
    if (orderResult.rows.length > 0) {
      const oid = orderResult.rows[0].id;
      await orderService.updateStatus(oid, action === 'confirmed' ? 'accepted' : 'cancelled');
      await notificationQueue.remove(`online_order-${oid}-reminder`);
      logger.info({ oid, action }, '✅ Order status updated by kasir reply');
    }
  }
}

export const notificationService = new NotificationService();

// ============================================
// REMINDER WORKER
// ============================================
export function startNotificationWorker(): Worker {
  const worker = new Worker(
    QUEUE_NAME,
    async (job: Job<NotificationPayload>) => {
      const { referenceType, referenceId, kasirPhone, attempt } = job.data;

      // Check if already confirmed
      let isPending = false;
      if (referenceType === 'reservation') {
        const res = await reservationService.getById(referenceId);
        isPending = res?.status === 'pending';
      } else if (referenceType === 'online_order') {
        const ord = await orderService.getById(referenceId);
        isPending = ord?.status === 'pending';
      }

      if (!isPending) {
        logger.info({ referenceId, referenceType }, '✅ Already confirmed, stopping reminders');
        return;
      }

      const shortId = referenceId.substring(0, 8);
      const reminderText =
        `⚠️ *REMINDER #${attempt} — Belum Dikonfirmasi!*\n\n` +
        `Pesanan ID: ${shortId}\n` +
        `Segera konfirmasi!\n\n` +
        `✅ Balas "OK ${shortId}" untuk terima\n` +
        `❌ Balas "TOLAK ${shortId}" untuk tolak\n\n` +
        (attempt >= 5 ? '🚨 Sudah 5x tidak direspons! Manager sedang dihubungi...' : '');

      await whatsappService.sendText(kasirPhone, reminderText);

      // Escalate to manager after 5 failed attempts
      if (attempt >= 5 && env.notification.escalationPhone) {
        await whatsappService.sendText(
          env.notification.escalationPhone,
          `🚨 *ESKALASI!*\nOutlet tidak merespons notifikasi pesanan ${shortId} sudah ${attempt}x.\nTolong cek segera!`
        );
      }

      // Re-queue next reminder
      if (attempt < env.notification.maxReminders) {
        await notificationQueue.add(
          'reminder',
          { ...job.data, attempt: attempt + 1 },
          {
            delay: env.notification.reminderIntervalMs,
            jobId: `${referenceType}-${referenceId}-reminder`,
          }
        );
      }
    },
    { connection: redis, concurrency: 10 }
  );

  worker.on('completed', (job) =>
    logger.debug({ jobId: job.id }, '✅ Notification job completed')
  );
  worker.on('failed', (job, err) =>
    logger.error({ jobId: job?.id, err: err.message }, '❌ Notification job failed')
  );

  logger.info('🚀 Notification worker started');
  return worker;
}
