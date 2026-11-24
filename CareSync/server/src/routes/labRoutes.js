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

// The test catalog is global; only administrators can change it.
router.post('/tests', authenticate, authorize('admin'), validate(createTestCatalogSchema), labController.createTestCatalogEntry);
router.put('/tests/:id', authenticate, authorize('admin'), validate(updateTestCatalogSchema), labController.updateTestCatalogEntry);

export default router;
