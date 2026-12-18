import { Router } from 'express';
import * as aiController from '../controllers/aiController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { aiLimiter } from '../middleware/rateLimiters.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { leadIdParamSchema } from '../validators/interactionValidators.js';
import {
  generateDraftRequestSchema,
  listInsightsQuerySchema,
  recordSentMessageSchema,
} from '../validators/aiValidators.js';

const router = Router();

router.use(authenticate, requireBusiness);

router.get('/status', asyncHandler(aiController.getStatus));
router.get('/insights', validate({ query: listInsightsQuerySchema }), asyncHandler(aiController.listInsights));
router.post(
  '/leads/:leadId/analyze',
  aiLimiter,
  validate({ params: leadIdParamSchema }),
  asyncHandler(aiController.analyzeLead)
);
router.post(
  '/leads/:leadId/draft',
  aiLimiter,
  validate({ params: leadIdParamSchema, body: generateDraftRequestSchema }),
  asyncHandler(aiController.generateDraft)
);
router.post(
  '/leads/:leadId/record-sent',
  validate({ params: leadIdParamSchema, body: recordSentMessageSchema }),
  asyncHandler(aiController.recordSent)
);

export default router;
