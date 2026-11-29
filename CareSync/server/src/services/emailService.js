import { Resend } from 'resend';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { createEmailContent } from './emailTemplateService.js';

const emailAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
let resendClient;

function getResendClient() {
  if (!resendClient) {
    resendClient = new Resend(env.RESEND_API_KEY);
  }
  return resendClient;
}

function getSenderAddress() {
  const senderMatch = env.EMAIL_FROM.match(/<([^<>]+)>/);
  return senderMatch ? senderMatch[1] : env.EMAIL_FROM;
}

export function isEmailConfigured() {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return false;
  }

  return emailAddressPattern.test(getSenderAddress());
}

export async function sendTransactionalEmail(job) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return { success: false, reason: 'disabled' };
  }

  if (!isEmailConfigured()) {
    logger.error('Email sender configuration is invalid');
    return { success: false, reason: 'invalid_configuration' };
  }

  try {
    const content = createEmailContent(job);
    const { data, error } = await getResendClient().emails.send({
      from: env.EMAIL_FROM,
      to: job.recipient,
      subject: content.subject,
      html: content.html,
      idempotencyKey: job.idempotencyKey,
    });

    if (error || !data?.id) {
      logger.error({ eventType: job.eventType }, 'Resend rejected a transactional email');
      return { success: false, reason: 'provider_error' };
    }

    logger.info({ eventType: job.eventType }, 'Transactional email sent');
    return { success: true, providerMessageId: data.id };
  } catch (error) {
    logger.error(
      { eventType: job.eventType, errorName: error.name },
      'Transactional email could not be sent'
    );
    return { success: false, reason: 'provider_error' };
  }
}

export async function sendTestEmail() {
  if (env.NODE_ENV !== 'development') {
    return { success: false, reason: 'development_only' };
  }

  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return { success: false, reason: 'disabled' };
  }

  if (!isEmailConfigured() || getSenderAddress() !== 'onboarding@resend.dev') {
    logger.error('Development test email requires the onboarding@resend.dev sender');
    return { success: false, reason: 'invalid_configuration' };
  }

  const recipient = (env.RESEND_TEST_EMAIL || '').trim();
  if (!emailAddressPattern.test(recipient)) {
    return { success: false, reason: 'invalid_test_recipient' };
  }

  try {
    const { data, error } = await getResendClient().emails.send({
      from: env.EMAIL_FROM,
      to: recipient,
      subject: 'MediMitra Email Test',
      text: 'Your MediMitra Resend email integration is working.',
    });

    if (error || !data?.id) {
      logger.error('Resend rejected the development test email');
      return { success: false, reason: 'provider_error' };
    }

    logger.info('Resend accepted the development test email');
    return { success: true, providerMessageId: data.id };
  } catch (error) {
    logger.error(
      { errorName: error.name },
      'Development test email could not be sent'
    );
    return { success: false, reason: 'provider_error' };
  }
}
