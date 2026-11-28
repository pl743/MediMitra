import { ConsentRecord } from '../models/ConsentRecord.js';

export async function findActiveConsent({ recipientId, patientId, recordType, recordId, now = new Date() }) {
  return ConsentRecord.findOne({
    recipientId,
    patientId,
    recordType,
    recordId,
    isRevoked: false,
    expiresAt: { $gt: now },
  });
}
