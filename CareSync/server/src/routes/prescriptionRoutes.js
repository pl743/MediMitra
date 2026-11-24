import { Router } from 'express';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import * as prescriptionController from '../controllers/prescriptionController.js';
import { createPrescriptionSchema } from '../validators/prescriptionValidators.js';

const router = Router();

router.use(authenticate);
router.get('/my', authorize('patient'), prescriptionController.getMyPrescriptions);
router.get('/doctor', authorize('doctor'), prescriptionController.getDoctorPrescriptions);
router.post('/', authorize('doctor'), validate(createPrescriptionSchema), prescriptionController.createPrescription);

export default router;
