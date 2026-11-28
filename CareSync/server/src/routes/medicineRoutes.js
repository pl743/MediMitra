/**
 * medicineRoutes.js — Medicine catalog search and pharmacy-scoped management.
 */

import { Router } from 'express';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as medicineController from '../controllers/medicineController.js';
import {
  createMedicineSchema,
  medicineSearchSchema,
  updateMedicineSchema,
} from '../validators/medicineValidators.js';

const router = Router();

// Public medicine search
router.get('/search', optionalAuthenticate, validateQuery(medicineSearchSchema), medicineController.searchMedicines);
router.get('/:id', medicineController.getMedicineById);

// Pharmacy Staff can manage only medicines scoped to their assigned pharmacy.
router.post('/', authenticate, authorize('pharmacist'), validate(createMedicineSchema), medicineController.createMedicine);
router.put('/:id', authenticate, authorize('pharmacist'), validate(updateMedicineSchema), medicineController.updateMedicine);

export default router;
