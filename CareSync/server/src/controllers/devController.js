import { env } from '../config/env.js';
import { sendTestEmail } from '../services/emailService.js';

export async function sendDevelopmentTestEmail(req, res, next) {
  if (env.NODE_ENV !== 'development') {
    return res.status(404).json({ success: false, message: 'Not found' });
  }

  try {
    const result = await sendTestEmail();
    if (!result.success) {
      const statusCode = result.reason === 'provider_error' ? 502 : 503;
      return res.status(statusCode).json({
        success: false,
        message: 'MediMitra could not send the test email.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Resend accepted the test email.',
    });
  } catch (error) {
    return next(error);
  }
}
