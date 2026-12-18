import { Router } from 'express';
import * as interactionController from '../controllers/interactionController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createInteractionSchema,
  interactionIdParamSchema,
  leadIdParamSchema,
} from '../validators/interactionValidators.js';

const router = Router();

router.use(authenticate, requireBusiness);

router.get(
  '/leads/:leadId/interactions',
  validate({ params: leadIdParamSchema }),
  asyncHandler(interactionController.listInteractions)
);
router.post(
  '/leads/:leadId/interactions',
  validate({ params: leadIdParamSchema, body: createInteractionSchema }),
  asyncHandler(interactionController.createInteraction)
);
router.delete(
  '/interactions/:id',
  validate({ params: interactionIdParamSchema }),
  asyncHandler(interactionController.deleteInteraction)
);

export default router;
