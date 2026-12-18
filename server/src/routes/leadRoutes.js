import { Router } from 'express';
import * as leadController from '../controllers/leadController.js';
import { authenticate, requireBusiness } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createLeadSchema,
  listLeadsQuerySchema,
  updateLeadSchema,
  uuidParamSchema,
} from '../validators/leadValidators.js';

const router = Router();

router.use(authenticate, requireBusiness);

router.get('/', validate({ query: listLeadsQuerySchema }), asyncHandler(leadController.listLeads));
router.post('/', validate({ body: createLeadSchema }), asyncHandler(leadController.createLead));
router.get('/:id', validate({ params: uuidParamSchema }), asyncHandler(leadController.getLeadDetail));
router.patch('/:id', validate({ params: uuidParamSchema, body: updateLeadSchema }), asyncHandler(leadController.updateLead));
router.post('/:id/archive', validate({ params: uuidParamSchema }), asyncHandler(leadController.archiveLead));
router.post('/:id/restore', validate({ params: uuidParamSchema }), asyncHandler(leadController.restoreLead));

export default router;
