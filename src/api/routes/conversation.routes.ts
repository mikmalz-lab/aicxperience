import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { validateBody, validateQuery } from '../middlewares/validate.middleware';
import { TakeoverConversationSchema } from '../schemas';
import { listConversations, getConversation, takeoverConversation } from '../controllers/conversation.controller';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

router.get('/', listConversations);
router.get('/:id', getConversation);
router.post('/:id/takeover', validateBody(TakeoverConversationSchema), takeoverConversation);

export default router;
