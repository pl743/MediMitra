import {
  assignIfDefined,
  finishValidation,
  isPlainObject,
  requireEnum,
  requireString,
  validateObjectId,
} from '../utils/validation.js';

export function createConsentSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'recipientId', validateObjectId(raw.recipientId, 'recipientId', errors));
  assignIfDefined(data, 'recordType', requireEnum(raw, 'recordType', ['LabReport', 'Appointment'], errors));
  assignIfDefined(data, 'recordId', validateObjectId(raw.recordId, 'recordId', errors));
  assignIfDefined(data, 'expiresAt', requireString(raw, 'expiresAt', errors, { trim: false, datetime: true }));

  return finishValidation(errors, data);
}
