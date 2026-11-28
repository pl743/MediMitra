import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireEnum,
  validateAddressObject,
} from '../utils/validation.js';

export function labProfileUpdateSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'name', optionalString(raw, 'name', errors, { min: 2, max: 100 }));
  if (raw.address !== undefined) {
    assignIfDefined(data, 'address', validateAddressObject(raw.address, 'address', errors, { partial: true }));
  }
  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 20 }));
  assignIfDefined(data, 'email', optionalString(raw, 'email', errors, { email: true, allowEmpty: true }));
  assignIfDefined(data, 'website', optionalString(raw, 'website', errors, { url: true, allowEmpty: true }));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));
  assignIfDefined(data, 'operatingHours', optionalString(raw, 'operatingHours', errors, { max: 200 }));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one laboratory profile field must be provided');
  }

  return finishValidation(errors, data);
}

export function reportUploadSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'summary', optionalString(raw, 'summary', errors, { max: 2000 }));

  return finishValidation(errors, data);
}

export function reportVerificationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['approved', 'rejected'], errors));
  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 500 }));

  if (data.status === 'rejected' && !data.reason) {
    addError(errors, 'reason', 'A reason is required when rejecting a report');
  }

  return finishValidation(errors, data);
}
