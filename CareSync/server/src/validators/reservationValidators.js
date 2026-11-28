import {
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireEnum,
  requireNumber,
  validateEnum,
  validateObjectId,
} from '../utils/validation.js';

const RESERVATION_STATUSES = ['pending', 'confirmed', 'rejected', 'cancelled', 'expired', 'fulfilled'];

export function createReservationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'inventoryId', validateObjectId(raw.inventoryId, 'inventoryId', errors));
  assignIfDefined(data, 'quantity', requireNumber(raw, 'quantity', errors, { integer: true, min: 1, max: 1000 }));
  assignIfDefined(data, 'patientNotes', optionalString(raw, 'patientNotes', errors, { max: 300 }));

  return finishValidation(errors, data);
}

export function reservationListSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'status', validateEnum(raw.status, 'status', RESERVATION_STATUSES, errors));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function respondReservationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['confirmed', 'rejected', 'fulfilled'], errors));
  assignIfDefined(data, 'rejectionReason', optionalString(raw, 'rejectionReason', errors, { max: 300 }));

  return finishValidation(errors, data);
}

export function cancelReservationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 300 }));

  return finishValidation(errors, data);
}
