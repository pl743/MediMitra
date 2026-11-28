import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireEnum,
  requireString,
  validateEnum,
  validateObjectId,
} from '../utils/validation.js';

export function createLabBookingSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'labId', validateObjectId(raw.labId, 'labId', errors));
  assignIfDefined(data, 'testId', validateObjectId(raw.testId, 'testId', errors));
  assignIfDefined(data, 'collectionType', requireEnum(raw, 'collectionType', ['lab_visit', 'home_collection'], errors));
  assignIfDefined(data, 'scheduledAt', requireString(raw, 'scheduledAt', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'collectionAddress', optionalString(raw, 'collectionAddress', errors, { min: 5, max: 500 }));
  assignIfDefined(data, 'priority', validateEnum(raw.priority, 'priority', ['routine', 'urgent'], errors));

  if (data.scheduledAt && new Date(data.scheduledAt).getTime() <= Date.now()) {
    addError(errors, 'scheduledAt', 'scheduledAt must be in the future');
  }
  if (data.collectionType === 'home_collection' && !data.collectionAddress) {
    addError(errors, 'collectionAddress', 'collectionAddress is required for home collection');
  }

  return finishValidation(errors, data);
}

export function cancelLabBookingSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function updateLabBookingStatusSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(
    data,
    'status',
    requireEnum(raw, 'status', ['confirmed', 'sample_collected', 'processing', 'completed'], errors)
  );

  return finishValidation(errors, data);
}
