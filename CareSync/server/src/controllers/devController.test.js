import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockEnv, mockSendTestEmail } = vi.hoisted(() => ({
  mockEnv: { NODE_ENV: 'development' },
  mockSendTestEmail: vi.fn(),
}));

vi.mock('../config/env.js', () => ({ env: mockEnv }));
vi.mock('../services/emailService.js', () => ({
  sendTestEmail: mockSendTestEmail,
}));

import devRoutes from '../routes/devRoutes.js';

function createApp() {
  const app = express();
  app.use('/api/dev', devRoutes);
  return app;
}

describe('development test email endpoint', () => {
  beforeEach(() => {
    mockEnv.NODE_ENV = 'development';
    mockSendTestEmail.mockReset();
  });

  it('returns success only after the email service accepts the test email', async () => {
    mockSendTestEmail.mockResolvedValue({ success: true, providerMessageId: 'test-id' });

    const response = await request(createApp()).post('/api/dev/test-email');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      message: 'Resend accepted the test email.',
    });
  });

  it('returns an error when Resend rejects the test email', async () => {
    mockSendTestEmail.mockResolvedValue({ success: false, reason: 'provider_error' });

    const response = await request(createApp()).post('/api/dev/test-email');

    expect(response.status).toBe(502);
    expect(response.body.success).toBe(false);
  });

  it('returns not found and never calls Resend outside development', async () => {
    mockEnv.NODE_ENV = 'production';

    const response = await request(createApp()).post('/api/dev/test-email');

    expect(response.status).toBe(404);
    expect(mockSendTestEmail).not.toHaveBeenCalled();
  });
});
