import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { validateQuery } from '../middlewares/validate.middleware';
import { AnalyticsDaysQuerySchema } from '../schemas';
import { getOverview, getConversationAnalytics, getSalesAnalytics } from '../controllers/analytics.controller';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

router.get('/overview', getOverview);
router.get('/conversations', validateQuery(AnalyticsDaysQuerySchema), getConversationAnalytics);
router.get('/sales', validateQuery(AnalyticsDaysQuerySchema), getSalesAnalytics);

export default router;
