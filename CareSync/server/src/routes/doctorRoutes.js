/**
 * doctorRoutes.js — Doctor directory and profile endpoints.
 * GET /api/v1/doctors          — Search/list doctors
 * GET /api/v1/doctors/:id      — Doctor profile
 * GET /api/v1/doctors/:id/slots — Available slots for a doctor
 * POST /api/v1/doctors/:id/slots — Doctor creates slots (auth: doctor/admin)
 * PUT /api/v1/doctors/profile  — Update doctor profile (auth: doctor)
 */

import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as doctorController from '../controllers/doctorController.js';
import { AppError } from '../utils/AppError.js';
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
const MAX_PROFILE_IMAGE_BYTES = 2 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PROFILE_IMAGE_BYTES, files: 1 },
  fileFilter(req, file, callback) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      return callback(new AppError('Only JPEG, PNG, and WebP images are accepted', 400));
    }
    return callback(null, true);
  },
});

function parseProfileImageUpload(req, res, next) {
  profileImageUpload.single('image')(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      return next(new AppError(
        error.code === 'LIMIT_FILE_SIZE'
          ? 'Profile image must be 2 MB or smaller'
          : 'Invalid image upload',
        error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
      ));
    }
    return next(error);
  });
}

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
router.post('/profile/image', authenticate, authorize('doctor'), parseProfileImageUpload, doctorController.uploadProfileImage);
router.post('/:id/slots', authenticate, authorize('doctor'), validate(createDoctorSlotsSchema), doctorController.createSlots);
router.put('/slots/:slotId', authenticate, authorize('doctor'), validate(updateDoctorSlotSchema), doctorController.updateDoctorSlot);
router.delete('/slots/:slotId', authenticate, authorize('doctor'), doctorController.deleteDoctorSlot);
router.put('/profile', authenticate, authorize('doctor'), validate(updateDoctorProfileSchema), doctorController.updateDoctorProfile);

export default router;
