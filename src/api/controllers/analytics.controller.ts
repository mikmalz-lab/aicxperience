import { Request, Response } from 'express';
import { query } from '../../config/database';

export async function getOverview(req: Request, res: Response): Promise<void> {
  const [convResult, resResult, orderResult, bigResult] = await Promise.all([
    query(`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'active') as active,
        COUNT(*) FILTER (WHERE DATE(started_at) = CURRENT_DATE) as today,
        COUNT(*) as total
      FROM conversations
    `),
    query(`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
        COUNT(*) FILTER (WHERE DATE(created_at) = CURRENT_DATE) as today
      FROM reservations
    `),
    query(`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'pending') as pending,
        COUNT(*) FILTER (WHERE status = 'accepted') as accepted,
        COUNT(*) FILTER (WHERE DATE(created_at) = CURRENT_DATE) as today
      FROM online_orders
    `),
    query(`
      SELECT COUNT(*) as total, COUNT(*) FILTER (WHERE status = 'inquiry') as pending
      FROM big_orders
    `),
  ]);

  res.json({
    success: true,
    data: {
      conversations: convResult.rows[0],
      reservations: resResult.rows[0],
      online_orders: orderResult.rows[0],
      big_orders: bigResult.rows[0],
    },
  });
}

export async function getConversationAnalytics(req: Request, res: Response): Promise<void> {
  const days = req.query['days'] ?? 7;
  const result = await query(
    `SELECT
      DATE(started_at) as date,
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE intent = 'reservation') as reservations,
      COUNT(*) FILTER (WHERE intent = 'online_order') as orders,
      COUNT(*) FILTER (WHERE intent = 'big_order') as big_orders,
      COUNT(*) FILTER (WHERE status = 'escalated') as escalated
    FROM conversations
    WHERE started_at >= NOW() - INTERVAL '1 day' * $1
    GROUP BY DATE(started_at)
    ORDER BY date DESC`,
    [parseInt(days as string, 10)]
  );
  res.json({ success: true, data: result.rows });
}

export async function getSalesAnalytics(req: Request, res: Response): Promise<void> {
  try {
    const days = req.query['days'] ?? 30;
    const daysInt = Math.min(365, Math.max(1, parseInt(days as string, 10)));

    const [reservationTrend, orderVolume, bigOrderStats, conversionRate] = await Promise.all([
      // Reservation trend by day
      query(
        `SELECT
          DATE(created_at) as date,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
          COUNT(*) FILTER (WHERE status = 'cancelled') as cancelled
        FROM reservations
        WHERE created_at >= NOW() - INTERVAL '1 day' * $1
        GROUP BY DATE(created_at)
        ORDER BY date DESC`,
        [daysInt]
      ),
      // Online order volume
      query(
        `SELECT
          DATE(created_at) as date,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'accepted') as accepted,
          COUNT(*) FILTER (WHERE order_type = 'delivery') as delivery,
          COUNT(*) FILTER (WHERE order_type = 'pickup') as pickup
        FROM online_orders
        WHERE created_at >= NOW() - INTERVAL '1 day' * $1
        GROUP BY DATE(created_at)
        ORDER BY date DESC`,
        [daysInt]
      ),
      // Big order stats
      query(
        `SELECT
          COUNT(*) as total_inquiries,
          COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
          COUNT(*) FILTER (WHERE status = 'completed') as completed,
          AVG(estimated_pax) as avg_pax
        FROM big_orders
        WHERE created_at >= NOW() - INTERVAL '1 day' * $1`,
        [daysInt]
      ),
      // Conversation-to-order conversion rate
      query(
        `SELECT
          COUNT(*) FILTER (WHERE intent IS NOT NULL) as with_intent,
          COUNT(*) FILTER (WHERE intent = 'reservation' AND status = 'completed') as reservation_completed,
          COUNT(*) FILTER (WHERE intent = 'online_order' AND status = 'completed') as order_completed,
          COUNT(*) FILTER (WHERE intent = 'big_order' AND status = 'completed') as bigorder_completed
        FROM conversations
        WHERE started_at >= NOW() - INTERVAL '1 day' * $1`,
        [daysInt]
      ),
    ]);

    res.json({
      success: true,
      period_days: daysInt,
      data: {
        reservation_trend: reservationTrend.rows,
        order_volume: orderVolume.rows,
        big_order_stats: bigOrderStats.rows[0],
        conversion: conversionRate.rows[0],
      },
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
}
