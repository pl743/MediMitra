import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireEnum,
  requireString,
  validateBoolean,
  validateString,
} from '../utils/validation.js';

export function labDecisionSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['confirmed', 'rejected'], errors));
  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 500 }));

  if (data.status === 'rejected' && !data.reason) {
    addError(errors, 'reason', 'A reason is required when rejecting a test request');
  }

  return finishValidation(errors, data);
}

export function sampleCollectionSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  const status = requireEnum(raw, 'status', ['collected', 'not_collected'], errors);
  if (status === 'collected') {
    data.status = 'collected';
    assignIfDefined(data, 'type', requireString(raw, 'type', errors, { min: 1, max: 100 }));
    assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 1000 }));
  } else if (status === 'not_collected') {
    data.status = 'not_collected';
    assignIfDefined(data, 'reason', requireString(raw, 'reason', errors, { min: 1, max: 500 }));
  }

  return finishValidation(errors, data);
}

export function processingUpdateSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'action', requireEnum(raw, 'action', ['start', 'complete'], errors));
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 1000 }));

  return finishValidation(errors, data);
}

export function labResultSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  if (raw.value === undefined) {
    addError(errors, 'value', 'value is required');
  } else if (typeof raw.value === 'number') {
    if (!Number.isFinite(raw.value)) {
      addError(errors, 'value', 'Expected a finite number');
    } else {
      data.value = raw.value;
    }
  } else {
    assignIfDefined(data, 'value', validateString(raw.value, 'value', errors, { min: 1, max: 500 }));
  }

  assignIfDefined(data, 'unit', optionalString(raw, 'unit', errors, { max: 50 }));
  assignIfDefined(data, 'referenceRange', optionalString(raw, 'referenceRange', errors, { max: 100 }));
  assignIfDefined(data, 'observations', optionalString(raw, 'observations', errors, { max: 2000 }));
  data.submit = validateBoolean(raw.submit, 'submit', errors, false);

  return finishValidation(errors, data);
}
