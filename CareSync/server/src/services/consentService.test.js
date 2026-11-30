import { describe, expect, it, vi } from 'vitest';

const { mockConsentFindOne } = vi.hoisted(() => ({
  mockConsentFindOne: vi.fn(),
}));

vi.mock('../models/ConsentRecord.js', () => ({
  ConsentRecord: { findOne: mockConsentFindOne },
}));

import { findActiveConsent } from './consentService.js';

describe('record-specific active consent lookup', () => {
  it('requires the exact recipient, patient, record, non-revoked status, and future expiry', async () => {
    const now = new Date('2026-11-30T12:00:00.000Z');
    const consent = { _id: 'active-consent' };
    mockConsentFindOne.mockResolvedValue(consent);

    await expect(findActiveConsent({
      recipientId: 'doctor-id',
      patientId: 'patient-id',
      recordType: 'LabReport',
      recordId: 'report-id',
      now,
    })).resolves.toBe(consent);

    expect(mockConsentFindOne).toHaveBeenCalledWith({
      recipientId: 'doctor-id',
      patientId: 'patient-id',
      recordType: 'LabReport',
      recordId: 'report-id',
      isRevoked: false,
      expiresAt: { $gt: now },
    });
  });
});
