/**
 * adminRoutes.js — Administrator dashboard and management.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as adminController from '../controllers/adminController.js';
import {
  adminListSchema,
  adminAppointmentsQuerySchema,
  createProviderSchema,
  doctorVerificationSchema,
  providerVerificationSchema,
  providerStatusSchema,
  updateProviderSchema,
  userStatusSchema,
} from '../validators/adminValidators.js';
import { purchaseRequestQuerySchema, reviewPurchaseRequestSchema } from '../validators/pharmacyValidators.js';

const router = Router();

// All admin routes require authentication AND admin role
router.use(authenticate, authorize('admin'));

router.get('/analytics', adminController.getAnalytics);
router.get('/appointments', validateQuery(adminAppointmentsQuerySchema), adminController.getAppointments);
router.get('/users', validateQuery(adminListSchema), adminController.getUsers);
router.patch('/users/:id/status', validate(userStatusSchema), adminController.updateUserStatus);
router.get('/doctors', validateQuery(adminListSchema), adminController.getDoctors);
router.patch('/doctors/:id/verification', validate(doctorVerificationSchema), adminController.verifyDoctor);
router.get('/providers', validateQuery(adminListSchema), adminController.getProviders);
router.post('/providers', validate(createProviderSchema), adminController.createProvider);
router.put('/providers/:id', validate(updateProviderSchema), adminController.updateProvider);
router.patch('/providers/:id/verification', validate(providerVerificationSchema), adminController.verifyProvider);
router.patch('/providers/:id/status', validate(providerStatusSchema), adminController.updateProviderStatus);
router.post('/imports', adminController.handleImport);
router.get('/imports', adminController.getImportJobs);
router.get('/audit-logs', validateQuery(adminListSchema), adminController.getAuditLogs);
router.get('/purchase-requests', validateQuery(purchaseRequestQuerySchema), adminController.getPurchaseRequests);
router.patch('/purchase-requests/:id/review', validate(reviewPurchaseRequestSchema), adminController.reviewPurchaseRequest);

export default router;
