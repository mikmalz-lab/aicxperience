import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { validateBody } from '../middlewares/validate.middleware';
import { UpdateOrderStatusSchema } from '../schemas';
import {
  listReservations, confirmReservation, cancelReservation,
  listOrders, updateOrderStatus,
  listBigOrders, updateBigOrderStatus,
} from '../controllers/order.controller';
import { UpdateBigOrderSchema } from '../schemas';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

// Reservations (legacy — prefer /api/reservations routes)
router.get('/reservations', listReservations);
router.post('/reservations/:id/confirm', validateBody(UpdateOrderStatusSchema.pick({})), confirmReservation);
router.delete('/reservations/:id', cancelReservation);

// Online Orders
router.get('/orders', listOrders);
router.put('/orders/:id/status', validateBody(UpdateOrderStatusSchema), updateOrderStatus);

// Big Orders
router.get('/big-orders', listBigOrders);
router.put('/big-orders/:id', validateBody(UpdateBigOrderSchema), updateBigOrderStatus);

export default router;
