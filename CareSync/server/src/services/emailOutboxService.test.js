import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../models/EmailOutbox.js', () => ({
  EmailOutbox: {
    create: vi.fn(),
    findOneAndUpdate: vi.fn(),
    updateOne: vi.fn(),
    init: vi.fn(),
  },
}));
vi.mock('../config/env.js', () => ({
  env: {
    RESEND_API_KEY: 'test_resend_key',
    EMAIL_FROM: 'CareSync <notifications@example.com>',
  },
}));
vi.mock('../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock('./emailService.js', () => ({
  isEmailConfigured: vi.fn(() => true),
  sendTransactionalEmail: vi.fn(),
}));

import { EmailOutbox } from '../models/EmailOutbox.js';
import { sendTransactionalEmail } from './emailService.js';
import {
  enqueueEmail,
  initializeEmailOutbox,
  processPendingEmails,
  queueEmailSafely,
} from './emailOutboxService.js';

const emailDetails = {
  recipient: ' Patient@Example.com ',
  eventType: 'welcome',
  relatedRecordId: '507f1f77bcf86cd799439011',
  idempotencyKey: 'welcome:507f1f77bcf86cd799439011',
  data: { recipientName: 'Pat', message: 'Welcome.', details: [] },
};

describe('email outbox service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes and validates a recipient before creating a job', async () => {
    EmailOutbox.create.mockResolvedValue({ _id: 'email-job' });

    await enqueueEmail(emailDetails);

    expect(EmailOutbox.create).toHaveBeenCalledWith(expect.objectContaining({
      recipient: 'patient@example.com',
      idempotencyKey: emailDetails.idempotencyKey,
    }));
  });

  it('treats a repeated idempotency key as an already queued event', async () => {
    EmailOutbox.create.mockRejectedValue({ code: 11000 });

    await expect(queueEmailSafely(emailDetails)).resolves.toBe(false);
  });

  it('ensures the unique outbox index is ready before the worker starts', async () => {
    EmailOutbox.init.mockResolvedValue();

    await initializeEmailOutbox();

    expect(EmailOutbox.init).toHaveBeenCalledOnce();
  });

  it('processes a persisted pending job when the worker restarts', async () => {
    const job = {
      _id: 'email-job',
      status: 'pending',
      attempts: 1,
      eventType: 'welcome',
      idempotencyKey: emailDetails.idempotencyKey,
    };
    EmailOutbox.findOneAndUpdate.mockResolvedValue(job);
    EmailOutbox.updateOne.mockResolvedValue({ modifiedCount: 1 });
    sendTransactionalEmail.mockResolvedValue({
      success: true,
      providerMessageId: 'resend-message-id',
    });

    const processedCount = await processPendingEmails(1);

    expect(processedCount).toBe(1);
    expect(EmailOutbox.findOneAndUpdate.mock.calls[0][0].$or[0]).toMatchObject({
      status: 'pending',
      attempts: { $lt: 5 },
    });
    expect(EmailOutbox.updateOne).toHaveBeenCalledWith(
      { _id: 'email-job', status: 'processing' },
      expect.objectContaining({
        $set: expect.objectContaining({ status: 'sent', providerMessageId: 'resend-message-id' }),
      })
    );
    expect(sendTransactionalEmail).toHaveBeenCalledWith(job);
  });

  it('persists a failed delivery for a later retry', async () => {
    const job = {
      _id: 'email-job',
      status: 'pending',
      attempts: 1,
      eventType: 'welcome',
    };
    EmailOutbox.findOneAndUpdate.mockResolvedValue(job);
    EmailOutbox.updateOne.mockResolvedValue({ modifiedCount: 1 });
    sendTransactionalEmail.mockResolvedValue({ success: false, reason: 'provider_error' });

    await processPendingEmails(1);

    expect(EmailOutbox.updateOne).toHaveBeenCalledWith(
      { _id: 'email-job', status: 'processing' },
      expect.objectContaining({
        $set: expect.objectContaining({ status: 'pending', lastError: 'provider_error' }),
        $unset: { processingStartedAt: 1 },
      })
    );
  });
});
