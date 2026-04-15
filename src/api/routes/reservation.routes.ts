import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { validateBody } from '../middlewares/validate.middleware';
import {
  ConfirmReservationSchema,
  CancelReservationSchema,
} from '../schemas';
import {
  listReservations,
  getReservation,
  confirmReservation,
  cancelReservation,
} from '../controllers/reservation.controller';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

// List & detail
router.get('/', listReservations);
router.get('/:id', getReservation);

// Status actions — validated
router.put('/:id/confirm', validateBody(ConfirmReservationSchema), confirmReservation);
router.put('/:id/cancel', validateBody(CancelReservationSchema), cancelReservation);

export default router;
