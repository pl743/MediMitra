import { EmailOutbox } from '../models/EmailOutbox.js';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { isEmailConfigured, sendTransactionalEmail } from './emailService.js';

const emailAddressPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_ATTEMPTS = 5;
const LEASE_DURATION_MS = 5 * 60 * 1000;

export async function initializeEmailOutbox() {
  await EmailOutbox.init();
}

function getRetryDelay(attempts) {
  return Math.min(30_000 * (2 ** Math.max(0, attempts - 1)), 60 * 60 * 1000);
}

export async function enqueueEmail(emailDetails) {
  const recipient = String(emailDetails.recipient || '').trim().toLowerCase();
  if (!emailAddressPattern.test(recipient)) {
    throw new Error('A valid email recipient is required');
  }

  const idempotencyKey = String(emailDetails.idempotencyKey || '');
  if (!idempotencyKey || idempotencyKey.length > 256) {
    throw new Error('A valid email idempotency key is required');
  }

  return EmailOutbox.create({
    recipient,
    eventType: emailDetails.eventType,
    relatedRecordId: emailDetails.relatedRecordId,
    idempotencyKey,
    data: emailDetails.data,
  });
}

export async function queueEmailSafely(emailDetails) {
  try {
    await enqueueEmail(emailDetails);
    return true;
  } catch (error) {
    if (error.code === 11000) {
      return false;
    }

    logger.error(
      {
        eventType: emailDetails.eventType,
        recordId: String(emailDetails.relatedRecordId),
        errorName: error.name,
      },
      'Email could not be added to the outbox'
    );
    return false;
  }
}

async function claimNextEmail(now) {
  const staleBefore = new Date(now.getTime() - LEASE_DURATION_MS);
  return EmailOutbox.findOneAndUpdate(
    {
      $or: [
        { status: 'pending', attempts: { $lt: MAX_ATTEMPTS }, nextAttemptAt: { $lte: now } },
        { status: 'processing', processingStartedAt: { $lte: staleBefore } },
      ],
    },
    {
      $set: { status: 'processing', processingStartedAt: now },
      $inc: { attempts: 1 },
    },
    { new: true, sort: { createdAt: 1 } }
  );
}

async function completeFailedAttempt(job, reason) {
  const isFinalAttempt = job.attempts >= MAX_ATTEMPTS;
  const update = {
    status: isFinalAttempt ? 'failed' : 'pending',
    lastError: reason,
  };
  if (!isFinalAttempt) {
    update.nextAttemptAt = new Date(Date.now() + getRetryDelay(job.attempts));
  }

  await EmailOutbox.updateOne(
    { _id: job._id, status: 'processing' },
    { $set: update, $unset: { processingStartedAt: 1 } }
  );

  if (isFinalAttempt) {
    logger.error(
      { eventType: job.eventType, outboxId: String(job._id) },
      'Transactional email exhausted its retry attempts'
    );
  }
}

export async function processPendingEmails(limit = 20) {
  if (!isEmailConfigured()) {
    return 0;
  }

  let processedCount = 0;
  for (let index = 0; index < limit; index += 1) {
    const job = await claimNextEmail(new Date());
    if (!job) break;

    if (job.attempts > MAX_ATTEMPTS) {
      await completeFailedAttempt(job, 'retry_limit_reached');
      continue;
    }

    const result = await sendTransactionalEmail(job);
    if (!result.success) {
      await completeFailedAttempt(job, result.reason || 'provider_error');
      continue;
    }

    await EmailOutbox.updateOne(
      { _id: job._id, status: 'processing' },
      {
        $set: {
          status: 'sent',
          sentAt: new Date(),
          providerMessageId: result.providerMessageId,
        },
        $unset: { processingStartedAt: 1, lastError: 1 },
      }
    );
    processedCount += 1;
  }

  return processedCount;
}

export function startEmailOutboxWorker(intervalMs = 15_000) {
  if (!env.RESEND_API_KEY) {
    logger.info('Transactional email is disabled because RESEND_API_KEY is not configured');
    return null;
  }
  if (!isEmailConfigured()) {
    logger.error('Transactional email worker was not started because EMAIL_FROM is invalid or missing');
    return null;
  }

  let isRunning = false;
  const run = async () => {
    if (isRunning) return;
    isRunning = true;
    try {
      await processPendingEmails();
    } catch (error) {
      logger.error({ errorName: error.name }, 'Email outbox processing failed');
    } finally {
      isRunning = false;
    }
  };

  void run();
  const timer = setInterval(run, intervalMs);
  timer.unref();
  return timer;
}
