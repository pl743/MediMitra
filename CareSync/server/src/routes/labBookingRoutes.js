/**
 * labBookingRoutes.js — Lab test booking management.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import * as labBookingController from '../controllers/labBookingController.js';
import { getLabDashboard } from '../controllers/labDashboardController.js';
import * as labWorkflowController from '../controllers/labWorkflowController.js';
import {
  labDecisionSchema,
  labResultSchema,
  processingUpdateSchema,
  sampleCollectionSchema,
} from '../validators/labWorkflowValidators.js';
import {
  cancelLabBookingSchema,
  createLabBookingSchema,
} from '../validators/labBookingValidators.js';

const router = Router();

router.use(authenticate);

router.post('/', authorize('patient'), validate(createLabBookingSchema), labBookingController.createLabBooking);
router.get('/my', authorize('patient'), labBookingController.getMyLabBookings);
router.get('/dashboard', authorize('lab_staff'), getLabDashboard);
router.get('/workboard', authorize('lab_staff'), labWorkflowController.getLabWorkboard);
router.get('/activity', authorize('lab_staff'), labWorkflowController.getMyLabActivity);
router.get('/lab-queue', authorize('lab_staff', 'admin'), labBookingController.getLabQueue);
router.patch(
  '/:id/decision',
  authorize('lab_staff'),
  validate(labDecisionSchema),
  labWorkflowController.decideLabRequest
);
router.patch(
  '/:id/sample',
  authorize('lab_staff'),
  validate(sampleCollectionSchema),
  labWorkflowController.updateSampleCollection
);
router.patch(
  '/:id/processing',
  authorize('lab_staff'),
  validate(processingUpdateSchema),
  labWorkflowController.updateProcessing
);
router.put(
  '/:id/result',
  authorize('lab_staff'),
  validate(labResultSchema),
  labWorkflowController.saveLabResult
);
router.get('/:id', labBookingController.getLabBookingById);
router.patch('/:id/cancel', validate(cancelLabBookingSchema), labBookingController.cancelLabBooking);
export default router;
