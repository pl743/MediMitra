/**
 * pharmacyRoutes.js — Pharmacy Staff Portal endpoints.
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate, validateQuery } from '../middleware/validate.js';
import * as pharmacyController from '../controllers/pharmacyController.js';
import {
  activityQuerySchema,
  addBatchSchema,
  adjustStockSchema,
  batchListQuerySchema,
  createPurchaseRequestSchema,
  dispenseOrderSchema,
  dispensingHistoryQuerySchema,
  markBatchUnavailableSchema,
  orderDecisionSchema,
  orderListQuerySchema,
  pharmacyInventoryQuerySchema,
  pharmacyProfileUpdateSchema,
  purchaseRequestQuerySchema,
} from '../validators/pharmacyValidators.js';

const router = Router();

// Verified pharmacy directory for patient/doctor prescription routing
router.get('/directory', authenticate, pharmacyController.getPharmacyDirectory);

// All routes below are strictly Pharmacy Staff only
router.use(authenticate, authorize('pharmacist'));

router.get('/dashboard', pharmacyController.getPharmacyDashboard);
router.get('/profile', pharmacyController.getMyPharmacyProfile);
router.put('/profile', validate(pharmacyProfileUpdateSchema), pharmacyController.updateMyPharmacyProfile);

router.get('/inventory', validateQuery(pharmacyInventoryQuerySchema), pharmacyController.getInventoryWithBatches);
router.post('/inventory/:id/adjust', validate(adjustStockSchema), pharmacyController.adjustInventoryStock);

router.get('/batches', validateQuery(batchListQuerySchema), pharmacyController.getBatches);
router.post('/batches', validate(addBatchSchema), pharmacyController.addBatch);
router.patch('/batches/:id/mark-unavailable', validate(markBatchUnavailableSchema), pharmacyController.markBatchUnavailable);

router.get('/alerts/low-stock', pharmacyController.getLowStockAlerts);
router.get('/alerts/expiry', pharmacyController.getExpiryAlerts);

router.get('/orders', validateQuery(orderListQuerySchema), pharmacyController.getPrescriptionOrders);
router.get('/orders/:id', pharmacyController.getPrescriptionOrderById);
router.patch('/orders/:id/decision', validate(orderDecisionSchema), pharmacyController.decidePrescriptionOrder);
router.post('/orders/:id/dispense', validate(dispenseOrderSchema), pharmacyController.dispensePrescriptionOrder);

router.get('/dispensing-history', validateQuery(dispensingHistoryQuerySchema), pharmacyController.getDispensingHistory);

router.get('/purchase-requests', validateQuery(purchaseRequestQuerySchema), pharmacyController.getPurchaseRequests);
router.post('/purchase-requests', validate(createPurchaseRequestSchema), pharmacyController.createPurchaseRequest);

router.get('/activity', validateQuery(activityQuerySchema), pharmacyController.getPharmacyActivity);

export default router;
