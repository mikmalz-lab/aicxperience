import { query } from '../config/database';
import { OnlineOrder, OrderSlots, OrderStatus } from '../types';
import { logger } from '../utils/logger';

class OrderService {
  /**
   * Create an online order record (when link is sent to customer)
   */
  async createOrder(
    conversationId: string,
    slots: OrderSlots,
    customerPhone: string,
    orderLink: string
  ): Promise<OnlineOrder> {
    const result = await query<OnlineOrder>(
      `INSERT INTO online_orders
        (conversation_id, outlet_id, customer_phone, order_link, order_type, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING *`,
      [
        conversationId,
        slots.outletId,
        customerPhone,
        orderLink,
        slots.orderType ?? 'delivery',
      ]
    );

    const order = result.rows[0];
    logger.info({ orderId: order.id }, '✅ Online order record created');
    return order;
  }

  async getById(id: string): Promise<OnlineOrder | null> {
    const result = await query<OnlineOrder>(
      'SELECT * FROM online_orders WHERE id = $1',
      [id]
    );
    return result.rows[0] ?? null;
  }

  async updateStatus(id: string, status: OrderStatus): Promise<boolean> {
    const extra = status === 'accepted' ? ', accepted_at = NOW()' : '';
    const result = await query(
      `UPDATE online_orders SET status = $1${extra}, updated_at = NOW() WHERE id = $2`,
      [status, id]
    );
    return (result.rowCount ?? 0) > 0;
  }

  async getPendingByOutlet(outletId: string): Promise<OnlineOrder[]> {
    const result = await query<OnlineOrder>(
      `SELECT * FROM online_orders WHERE outlet_id = $1 AND status = 'pending' ORDER BY created_at ASC`,
      [outletId]
    );
    return result.rows;
  }
}

export const orderService = new OrderService();
