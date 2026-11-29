import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockSend, mockEnv } = vi.hoisted(() => ({
  mockSend: vi.fn(),
  mockEnv: {
    NODE_ENV: 'test',
    RESEND_API_KEY: undefined,
    EMAIL_FROM: undefined,
    RESEND_TEST_EMAIL: undefined,
    CLIENT_ORIGIN: 'http://localhost:5173',
  },
}));

vi.mock('resend', () => ({
  Resend: class {
    constructor(apiKey) {
      this.apiKey = apiKey;
      this.emails = { send: mockSend };
    }
  },
}));
vi.mock('../config/env.js', () => ({ env: mockEnv }));
vi.mock('../utils/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

describe('Resend email service', () => {
  beforeEach(() => {
    vi.resetModules();
    mockEnv.NODE_ENV = 'test';
    mockEnv.RESEND_API_KEY = undefined;
    mockEnv.EMAIL_FROM = undefined;
    mockEnv.RESEND_TEST_EMAIL = undefined;
    mockSend.mockReset();
  });

  it('keeps sending disabled when the API key is missing', async () => {
    const { sendTransactionalEmail } = await import('./emailService.js');
    const result = await sendTransactionalEmail({});

    expect(result).toEqual({ success: false, reason: 'disabled' });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('returns a clear failure when Resend rejects the request', async () => {
    mockEnv.RESEND_API_KEY = 'test_resend_key';
    mockEnv.EMAIL_FROM = 'CareSync <notifications@example.com>';
    mockSend.mockResolvedValue({ data: null, error: { message: 'provider error' } });

    const { sendTransactionalEmail } = await import('./emailService.js');
    const result = await sendTransactionalEmail({
      recipient: 'patient@example.com',
      eventType: 'welcome',
      idempotencyKey: 'welcome:user-id',
      data: { recipientName: 'Pat', message: 'Your account is ready.', details: [] },
    });

    expect(result).toEqual({ success: false, reason: 'provider_error' });
    expect(mockSend).toHaveBeenCalledWith(expect.objectContaining({
      from: 'CareSync <notifications@example.com>',
      to: 'patient@example.com',
      idempotencyKey: 'welcome:user-id',
    }));
  });

  it('returns the Resend message id after a successful send', async () => {
    mockEnv.RESEND_API_KEY = 'test_resend_key';
    mockEnv.EMAIL_FROM = 'CareSync <notifications@example.com>';
    mockSend.mockResolvedValue({ data: { id: 'resend-message-id' }, error: null });

    const { sendTransactionalEmail } = await import('./emailService.js');
    const result = await sendTransactionalEmail({
      recipient: 'patient@example.com',
      eventType: 'welcome',
      idempotencyKey: 'welcome:user-id',
      data: { recipientName: '<Pat>', message: 'Your account is ready.', details: [] },
    });

    expect(result).toEqual({ success: true, providerMessageId: 'resend-message-id' });
    expect(mockSend.mock.calls[0][0].html).toContain('&lt;Pat&gt;');
  });

  it('sends the configured development test message through the shared Resend service', async () => {
    mockEnv.NODE_ENV = 'development';
    mockEnv.RESEND_API_KEY = 'test_resend_key';
    mockEnv.EMAIL_FROM = 'CareSync <onboarding@resend.dev>';
    mockEnv.RESEND_TEST_EMAIL = 'owner@example.com';
    mockSend.mockResolvedValue({ data: { id: 'test-message-id' }, error: null });

    const { sendTestEmail } = await import('./emailService.js');
    const result = await sendTestEmail();

    expect(result).toEqual({ success: true, providerMessageId: 'test-message-id' });
    expect(mockSend).toHaveBeenCalledWith({
      from: 'CareSync <onboarding@resend.dev>',
      to: 'owner@example.com',
      subject: 'MediMitra Email Test',
      text: 'Your MediMitra Resend email integration is working.',
    });
  });

  it('reports Resend errors instead of claiming the test email was accepted', async () => {
    mockEnv.NODE_ENV = 'development';
    mockEnv.RESEND_API_KEY = 'test_resend_key';
    mockEnv.EMAIL_FROM = 'CareSync <onboarding@resend.dev>';
    mockEnv.RESEND_TEST_EMAIL = 'owner@example.com';
    mockSend.mockResolvedValue({ data: null, error: { message: 'rejected' } });

    const { sendTestEmail } = await import('./emailService.js');
    const result = await sendTestEmail();

    expect(result).toEqual({ success: false, reason: 'provider_error' });
  });

  it('does not send the development test email outside development', async () => {
    mockEnv.NODE_ENV = 'production';
    mockEnv.RESEND_API_KEY = 'test_resend_key';
    mockEnv.EMAIL_FROM = 'CareSync <onboarding@resend.dev>';
    mockEnv.RESEND_TEST_EMAIL = 'owner@example.com';

    const { sendTestEmail } = await import('./emailService.js');
    const result = await sendTestEmail();

    expect(result).toEqual({ success: false, reason: 'development_only' });
    expect(mockSend).not.toHaveBeenCalled();
  });

  it('links staff and patients to their existing protected portal routes', async () => {
    const { createEmailContent } = await import('./emailTemplateService.js');
    const staffEmail = createEmailContent({
      eventType: 'appointment_requested_doctor',
      data: { recipientName: 'Doctor', message: 'A new request.', details: [] },
    });
    const patientEmail = createEmailContent({
      eventType: 'reservation_status',
      data: { recipientName: 'Patient', message: 'Status changed.', details: [] },
    });
    const labStaffEmail = createEmailContent({
      eventType: 'lab_booking_requested_staff',
      data: { recipientName: 'Lab staff', message: 'New request.', details: [] },
    });
    const pharmacyStaffEmail = createEmailContent({
      eventType: 'reservation_requested_staff',
      data: { recipientName: 'Pharmacy staff', message: 'New request.', details: [] },
    });

    expect(staffEmail.html).toContain('href="http://localhost:5173/doctor"');
    expect(patientEmail.html).toContain('href="http://localhost:5173/reservations/my"');
    expect(labStaffEmail.html).toContain('href="http://localhost:5173/lab-dashboard"');
    expect(pharmacyStaffEmail.html).toContain('href="http://localhost:5173/pharmacy/inventory"');
  });
});
