import { query } from '../config/database';
import { Reservation, ReservationSlots, ReservationStatus } from '../types';
import { logger } from '../utils/logger';

class ReservationService {
  /**
   * Create a new reservation
   */
  async createReservation(
    conversationId: string,
    slots: ReservationSlots,
    customerPhone: string
  ): Promise<Reservation> {
    const result = await query<Reservation>(
      `INSERT INTO reservations 
        (conversation_id, outlet_id, customer_phone, customer_name, date, time, party_size, special_request, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'pending')
       RETURNING *`,
      [
        conversationId,
        slots.outletId,
        customerPhone,
        slots.customerName ?? null,
        slots.date,
        slots.time,
        slots.partySize,
        slots.specialRequest ?? null,
      ]
    );

    const reservation = result.rows[0];
    logger.info(
      { reservationId: reservation.id, outlet: slots.outletName },
      '✅ Reservation created'
    );
    return reservation;
  }

  /**
   * Get reservations for an outlet (optionally filter by date/status)
   */
  async getByOutlet(
    outletId: string,
    filters: { date?: string; status?: ReservationStatus } = {}
  ): Promise<Reservation[]> {
    let sql = 'SELECT * FROM reservations WHERE outlet_id = $1';
    const params: any[] = [outletId];
    let idx = 2;

    if (filters.date) {
      sql += ` AND date = $${idx++}`;
      params.push(filters.date);
    }
    if (filters.status) {
      sql += ` AND status = $${idx++}`;
      params.push(filters.status);
    }

    sql += ' ORDER BY date ASC, time ASC';
    const result = await query<Reservation>(sql, params);
    return result.rows;
  }

  async getById(id: string): Promise<Reservation | null> {
    const result = await query<Reservation>('SELECT * FROM reservations WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }

  /**
   * Confirm a reservation (called by outlet/kasir)
   */
  async confirmReservation(id: string, confirmedBy: string): Promise<Reservation | null> {
    const result = await query<Reservation>(
      `UPDATE reservations 
       SET status = 'confirmed', confirmed_by = $1, confirmed_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status = 'pending'
       RETURNING *`,
      [confirmedBy, id]
    );
    return result.rows[0] ?? null;
  }

  /**
   * Cancel a reservation
   */
  async cancelReservation(id: string): Promise<boolean> {
    const result = await query(
      `UPDATE reservations SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  /**
   * Get all pending reservations (for dashboard)
   */
  async getPending(): Promise<Reservation[]> {
    const result = await query<Reservation>(
      `SELECT r.*, o.name as outlet_name 
       FROM reservations r
       JOIN outlets o ON r.outlet_id = o.id
       WHERE r.status = 'pending'
       ORDER BY r.date ASC, r.time ASC`
    );
    return result.rows;
  }

  /**
   * Format reservation summary for WhatsApp message
   */
  formatSummary(r: ReservationSlots, outletName: string): string {
    return (
      `📋 *Ringkasan Reservasi:*\n\n` +
      `📍 Outlet: ${outletName}\n` +
      `📅 Tanggal: ${r.date}\n` +
      `🕐 Jam: ${r.time}\n` +
      `👥 Jumlah: ${r.partySize} orang\n` +
      `🙍 Nama: ${r.customerName ?? '-'}\n` +
      (r.specialRequest ? `📝 Catatan: ${r.specialRequest}\n` : '')
    );
  }
}

export const reservationService = new ReservationService();
