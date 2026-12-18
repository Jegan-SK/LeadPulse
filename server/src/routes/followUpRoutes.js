import { Router } from 'express';
import * as followUpController from '../controllers/followUpController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { uuidParamSchema } from '../validators/leadValidators.js';
import {
  cancelFollowUpSchema,
  completeFollowUpSchema,
  createFollowUpSchema,
  listFollowUpsQuerySchema,
  updateFollowUpSchema,
} from '../validators/followUpValidators.js';

const router = Router();

router.use(authenticate, requireBusiness);

router.get('/', validate({ query: listFollowUpsQuerySchema }), asyncHandler(followUpController.listFollowUps));
router.post('/', validate({ body: createFollowUpSchema }), asyncHandler(followUpController.createFollowUp));
router.patch('/:id', validate({ params: uuidParamSchema, body: updateFollowUpSchema }), asyncHandler(followUpController.updateFollowUp));
router.post('/:id/complete', validate({ params: uuidParamSchema, body: completeFollowUpSchema }), asyncHandler(followUpController.completeFollowUp));
router.post('/:id/cancel', validate({ params: uuidParamSchema, body: cancelFollowUpSchema }), asyncHandler(followUpController.cancelFollowUp));

export default router;
