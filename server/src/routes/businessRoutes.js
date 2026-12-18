import { Router } from 'express';
import * as businessController from '../controllers/businessController.js';
import { authenticate, requireBusiness, requireOwner } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { createBusinessSchema, updateBusinessSchema } from '../validators/businessValidators.js';

const router = Router();

router.use(authenticate);

router.get('/', requireBusiness, asyncHandler(businessController.getBusiness));
router.post('/', validate({ body: createBusinessSchema }), asyncHandler(businessController.createBusiness));
router.patch('/', requireBusiness, requireOwner, validate({ body: updateBusinessSchema }), asyncHandler(businessController.updateBusiness));
router.delete('/demo-data', requireBusiness, requireOwner, asyncHandler(businessController.deleteDemoData));

export default router;
