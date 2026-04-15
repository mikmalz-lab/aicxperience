import { Router } from 'express';
import { adminAuth } from '../middlewares/auth.middleware';
import { adminApiLimiter } from '../middlewares/rate-limiter.middleware';
import { validateBody } from '../middlewares/validate.middleware';
import { CreateOutletSchema, UpdateOutletSchema } from '../schemas';
import { listOutlets, getOutlet, createOutlet, updateOutlet, searchOutlets, deactivateOutlet } from '../controllers/outlet.controller';

const router = Router();
router.use(adminAuth);
router.use(adminApiLimiter);

router.get('/', listOutlets);
router.get('/search', searchOutlets);
router.get('/:id', getOutlet);
router.post('/', validateBody(CreateOutletSchema), createOutlet);
router.put('/:id', validateBody(UpdateOutletSchema), updateOutlet);
router.delete('/:id', deactivateOutlet);

export default router;
