import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { listBigOrders, updateBigOrderStatus } from '../controllers/order.controller';
import { query } from '../../config/database';
import { Request, Response } from 'express';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

/**
 * GET /api/big-orders
 * List big order inquiries with optional status filter
 */
router.get('/', listBigOrders);

/**
 * GET /api/big-orders/:id
 * Get single big order
 */
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  const result = await query(
    'SELECT * FROM big_orders WHERE id = $1',
    [req.params.id]
  );
  if (result.rows.length === 0) {
    res.status(404).json({ success: false, message: 'Big order not found' });
    return;
  }
  res.json({ success: true, data: result.rows[0] });
});

/**
 * PUT /api/big-orders/:id
 * Update big order status or assign to account manager
 */
router.put('/:id', updateBigOrderStatus);

/**
 * GET /api/big-orders/stats
 * Big order statistics
 */
router.get('/stats/overview', async (_req: Request, res: Response): Promise<void> => {
  const result = await query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'inquiry')   as inquiry,
      COUNT(*) FILTER (WHERE status = 'quoted')    as quoted,
      COUNT(*) FILTER (WHERE status = 'confirmed') as confirmed,
      COUNT(*) FILTER (WHERE status = 'completed') as completed,
      COUNT(*) FILTER (WHERE DATE(created_at) = CURRENT_DATE) as today
    FROM big_orders
  `);
  res.json({ success: true, data: result.rows[0] });
});

export default router;
