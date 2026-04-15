import { Router } from 'express';
import { handleEvolutionWebhook, handleMetaWebhook } from '../controllers/webhook.controller';
import { verifyEvolutionWebhook, verifyMetaWebhook } from '../middlewares/webhook-verify.middleware';

const router = Router();

// Evolution API webhook (POST) — used in MVP/dev with Evolution API
router.post('/evolution', verifyEvolutionWebhook, handleEvolutionWebhook);

// Meta WhatsApp Cloud API webhook (GET = verification, POST = messages)
router.get('/meta', verifyMetaWebhook);
router.post('/meta', handleMetaWebhook);

export default router;
