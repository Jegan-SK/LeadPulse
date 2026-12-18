import { Router } from 'express';
import * as analyticsController from '../controllers/analyticsController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, requireBusiness);
router.get('/overview', asyncHandler(analyticsController.getOverview));
router.get('/analytics', asyncHandler(analyticsController.getAnalytics));

export default router;
