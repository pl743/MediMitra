/**
 * reportRoutes.js — Protected lab report upload and download.
 */

import { Router } from 'express';
import multer from 'multer';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import * as reportController from '../controllers/reportController.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';
import { validate } from '../middleware/validate.js';
import { reportUploadSchema, reportVerificationSchema } from '../validators/labProfileValidators.js';

const router = Router();
const reportUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Number(env.UPLOAD_MAX_SIZE_BYTES), files: 1 },
  fileFilter(req, file, callback) {
    if (file.mimetype !== 'application/pdf') {
      return callback(new AppError('Only PDF reports are accepted', 400));
    }
    return callback(null, true);
  },
});

function parseReportUpload(req, res, next) {
  reportUpload.single('report')(req, res, (error) => {
    if (error instanceof multer.MulterError) {
      return next(new AppError(
        error.code === 'LIMIT_FILE_SIZE' ? 'Report file exceeds the configured size limit' : 'Invalid report upload',
        error.code === 'LIMIT_FILE_SIZE' ? 413 : 400
      ));
    }
    return next(error);
  });
}

router.use(authenticate);

router.get('/my', authorize('patient'), reportController.getMyReports);
// Lab staff uploads a report for a booking
router.post('/upload/:bookingId', authorize('lab_staff', 'admin'), parseReportUpload, validate(reportUploadSchema), reportController.uploadReport);
router.post('/:id/submit', authorize('lab_staff'), reportController.submitReportForVerification);
router.get('/verification-queue', authorize('admin'), reportController.getVerificationQueue);
router.patch(
  '/:id/verification',
  authorize('admin'),
  validate(reportVerificationSchema),
  reportController.verifyReport
);

// Patient (or authorized recipient) downloads their report
router.get('/:id/download', reportController.downloadReport);

export default router;
