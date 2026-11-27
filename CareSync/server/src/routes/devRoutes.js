import { Router } from 'express';
import { sendDevelopmentTestEmail } from '../controllers/devController.js';

const router = Router();

router.post('/test-email', sendDevelopmentTestEmail);

export default router;
