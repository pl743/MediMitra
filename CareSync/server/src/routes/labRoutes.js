/**
 * labRoutes.js — Lab directory and test catalog endpoints.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import * as labController from '../controllers/labController.js';
import { createTestCatalogSchema, updateTestCatalogSchema } from '../validators/labValidators.js';
import { labProfileUpdateSchema } from '../validators/labProfileValidators.js';

const router = Router();

// Public
router.get('/', labController.getLabs);
router.get('/tests', labController.getTestCatalog);
router.get('/tests/:id', labController.getTestById);
router.get('/my', authenticate, authorize('lab_staff'), labController.getMyLabs);
router.put('/my/:id', authenticate, authorize('lab_staff'), validate(labProfileUpdateSchema), labController.updateMyLab);
router.get('/:id', labController.getLabById);

// Lab staff can manage only tests belonging to their assigned laboratory.
router.get('/my/:id/tests', authenticate, authorize('lab_staff'), labController.getMyLabTests);
router.post('/my/:id/tests', authenticate, authorize('lab_staff'), validate(createTestCatalogSchema), labController.createTestCatalogEntry);
router.put('/my/:id/tests/:testId', authenticate, authorize('lab_staff'), validate(updateTestCatalogSchema), labController.updateTestCatalogEntry);

export default router;
