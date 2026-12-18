import { Router } from 'express';
import * as radarController from '../controllers/radarController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { radarQuerySchema } from '../validators/radarValidators.js';

const router = Router();

router.use(authenticate, requireBusiness);
router.get('/', validate({ query: radarQuerySchema }), asyncHandler(radarController.getRadar));

export default router;
