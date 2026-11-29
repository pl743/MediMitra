/**
 * doctorRoutes.js — Doctor directory and profile endpoints.
 * GET /api/v1/doctors          — Search/list doctors
 * GET /api/v1/doctors/:id      — Doctor profile
 * GET /api/v1/doctors/:id/slots — Available slots for a doctor
 * POST /api/v1/doctors/:id/slots — Doctor creates slots (auth: doctor/admin)
 * PUT /api/v1/doctors/profile  — Update doctor profile (auth: doctor)
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as doctorController from '../controllers/doctorController.js';
import {
  createDoctorSlotsSchema,
  createDoctorProfileSchema,
  doctorSlotsQuerySchema,
  submitDoctorProviderSchema,
  updateDoctorProviderSchema,
  updateDoctorProfileSchema,
  updateDoctorSlotSchema,
} from '../validators/doctorValidators.js';

const router = Router();

// Public routes — no auth needed
router.get('/', doctorController.getDoctors);
router.get('/filters', doctorController.getDoctorFilterOptions);
router.get('/clinics', doctorController.getClinics);
router.get('/profile', authenticate, authorize('doctor'), doctorController.getMyProfile);
router.get('/slots/my', authenticate, authorize('doctor'), validateQuery(doctorSlotsQuerySchema), doctorController.getMySlots);
router.get('/my-providers', authenticate, authorize('doctor'), doctorController.getMyProviders);
router.post('/my-providers', authenticate, authorize('doctor'), validate(submitDoctorProviderSchema), doctorController.submitMyProvider);
router.put('/my-providers/:id', authenticate, authorize('doctor'), validate(updateDoctorProviderSchema), doctorController.updateMyProvider);
router.post('/my-providers/:id/resubmit', authenticate, authorize('doctor'), doctorController.resubmitMyProvider);
router.get('/:id', doctorController.getDoctorById);
router.get('/:id/slots', doctorController.getDoctorSlots);

// Protected routes
router.post('/profile', authenticate, authorize('doctor'), validate(createDoctorProfileSchema), doctorController.createDoctorProfile);
router.post('/:id/slots', authenticate, authorize('doctor'), validate(createDoctorSlotsSchema), doctorController.createSlots);
router.put('/slots/:slotId', authenticate, authorize('doctor'), validate(updateDoctorSlotSchema), doctorController.updateDoctorSlot);
router.delete('/slots/:slotId', authenticate, authorize('doctor'), doctorController.deleteDoctorSlot);
router.put('/profile', authenticate, authorize('doctor'), validate(updateDoctorProfileSchema), doctorController.updateDoctorProfile);

export default router;
