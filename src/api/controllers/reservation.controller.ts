import { Request, Response } from 'express';
import { reservationService } from '../../services/reservation.service';
import { whatsappService } from '../../services/whatsapp.service';
import { logger } from '../../utils/logger';
import { parsePagination } from '../../types/common.types';
import { query } from '../../config/database';
import { ReservationStatus } from '../../types';

/**
 * GET /api/reservations
 * List all reservations with optional filters
 */
export async function listReservations(req: Request, res: Response): Promise<void> {
  try {
    const outlet_id = req.query.outlet_id as string | undefined;
    const date = req.query.date as string | undefined;
    const status = req.query.status as ReservationStatus | undefined;
    const { page, limit, offset } = parsePagination(req.query);

    if (outlet_id) {
      const reservations = await reservationService.getByOutlet(outlet_id, { date, status });
      res.json({ success: true, data: reservations, total: reservations.length, page, limit });
      return;
    }

    // All reservations with pagination — use parameterized query to avoid injection
    const params: any[] = [limit, offset];
    let whereClause = '';
    if (status) {
      whereClause = 'WHERE r.status = $3';
      params.push(status);
    }

    const result = await query(
      `SELECT r.*, o.name as outlet_name, o.city as outlet_city
       FROM reservations r
       JOIN outlets o ON r.outlet_id = o.id
       ${whereClause}
       ORDER BY r.date ASC, r.time ASC
       LIMIT $1 OFFSET $2`,
      params
    );

    const countResult = await query(
      `SELECT COUNT(*) as total FROM reservations${status ? ` WHERE status = $1` : ''}`,
      status ? [status] : []
    );

    res.json({
      success: true,
      data: result.rows,
      total: parseInt(countResult.rows[0].total, 10),
      page,
      limit,
    });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ listReservations error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

/**
 * GET /api/reservations/:id
 * Get single reservation
 */
export async function getReservation(req: Request, res: Response): Promise<void> {
  const id = req.params['id'] as string;
  const reservation = await reservationService.getById(id);
  if (!reservation) {
    res.status(404).json({ success: false, message: 'Reservation not found' });
    return;
  }
  res.json({ success: true, data: reservation });
}

/**
 * PUT /api/reservations/:id/confirm
 * Confirm a reservation (admin/kasir side)
 */
export async function confirmReservation(req: Request, res: Response): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const { confirmed_by } = req.body;

    const reservation = await reservationService.confirmReservation(id, confirmed_by ?? 'admin');
    if (!reservation) {
      res.status(404).json({ success: false, message: 'Reservation not found or already confirmed' });
      return;
    }

    // Notify customer via WhatsApp (non-blocking - failure is logged, not thrown)
    whatsappService.sendText(
      reservation.customer_phone,
      `✅ *Reservasi Dikonfirmasi!*\n\n` +
      `Halo Kak ${reservation.customer_name ?? ''}! 😊\n\n` +
      `Reservasi Anda telah *dikonfirmasi* oleh outlet kami:\n` +
      `📅 Tanggal: ${reservation.date}\n` +
      `🕐 Jam: ${String(reservation.time).substring(0, 5)}\n` +
      `👥 Jumlah: ${reservation.party_size} orang\n\n` +
      `Kami tunggu kedatangan Kakak! 🥩❤️`
    ).catch((notifErr: any) => logger.warn({ notifErr }, 'Failed to notify customer of confirmation'));

    res.json({ success: true, data: reservation });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ confirmReservation error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}

/**
 * PUT /api/reservations/:id/cancel
 * Cancel a reservation
 */
export async function cancelReservation(req: Request, res: Response): Promise<void> {
  try {
    const id = req.params['id'] as string;
    const reason = req.body.reason as string | undefined;

    // Get reservation before cancelling (for customer notification)
    const reservation = await reservationService.getById(id);
    if (!reservation) {
      res.status(404).json({ success: false, message: 'Reservation not found' });
      return;
    }

    const ok = await reservationService.cancelReservation(id);
    if (!ok) {
      res.status(400).json({ success: false, message: 'Failed to cancel reservation' });
      return;
    }

    // Notify customer (non-blocking)
    whatsappService.sendText(
      reservation.customer_phone,
      `❌ *Reservasi Dibatalkan*\n\n` +
      `Maaf Kak ${reservation.customer_name ?? ''}! 😔\n\n` +
      `Reservasi Anda pada ${reservation.date} jam ${String(reservation.time).substring(0, 5)} ` +
      `untuk ${reservation.party_size} orang tidak dapat kami proses saat ini.\n\n` +
      (reason ? `Alasan: ${reason}\n\n` : '') +
      `Silakan hubungi kami kembali atau reservasi ulang ya Kak. Mohon maaf atas ketidaknyamanannya 🙏`
    ).catch((notifErr: any) => logger.warn({ notifErr }, 'Failed to notify customer of cancellation'));

    res.json({ success: true, message: 'Reservation cancelled' });
  } catch (err: any) {
    logger.error({ err: err.message }, '❌ cancelReservation error');
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
}
