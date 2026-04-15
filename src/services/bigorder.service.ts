import { query } from '../config/database';
import { BigOrder, BigOrderSlots, BigOrderStatus } from '../types';
import { logger } from '../utils/logger';

class BigOrderService {
  /**
   * Create a big order inquiry
   */
  async createBigOrder(
    conversationId: string,
    slots: BigOrderSlots,
    customerPhone: string
  ): Promise<BigOrder> {
    const result = await query<BigOrder>(
      `INSERT INTO big_orders
        (conversation_id, customer_phone, customer_name, event_type, event_date, estimated_pax, budget_range, special_request, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'inquiry')
       RETURNING *`,
      [
        conversationId,
        customerPhone,
        slots.contactName ?? null,
        slots.eventType ?? null,
        slots.eventDate ?? null,
        slots.estimatedPax ?? null,
        slots.budgetRange ?? null,
        slots.specialRequest ?? null,
      ]
    );

    const order = result.rows[0];
    logger.info({ bigOrderId: order.id }, '✅ Big order inquiry created');
    return order;
  }

  async getById(id: string): Promise<BigOrder | null> {
    const result = await query<BigOrder>('SELECT * FROM big_orders WHERE id = $1', [id]);
    return result.rows[0] ?? null;
  }

  async updateStatus(id: string, status: BigOrderStatus, assignedTo?: string): Promise<boolean> {
    const result = await query(
      `UPDATE big_orders SET status = $1, assigned_to = COALESCE($2, assigned_to), updated_at = NOW() WHERE id = $3`,
      [status, assignedTo ?? null, id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getPendingInquiries(): Promise<BigOrder[]> {
    const result = await query<BigOrder>(
      `SELECT * FROM big_orders WHERE status = 'inquiry' ORDER BY created_at ASC`
    );
    return result.rows;
  }

  /**
   * Format big order summary for WhatsApp message
   */
  formatSummary(slots: BigOrderSlots): string {
    return (
      `📋 *Ringkasan Big Order:*\n\n` +
      `🎉 Jenis Acara: ${slots.eventType ?? '-'}\n` +
      `📅 Tanggal: ${slots.eventDate ?? 'Belum ditentukan'}\n` +
      `👥 Estimasi Tamu: ${slots.estimatedPax ?? '-'} orang\n` +
      `💰 Budget: ${slots.budgetRange ?? 'Belum disebutkan'}\n` +
      `🙍 PIC: ${slots.contactName ?? '-'}\n` +
      (slots.specialRequest ? `📝 Catatan: ${slots.specialRequest}\n` : '')
    );
  }
}

export const bigOrderService = new BigOrderService();
