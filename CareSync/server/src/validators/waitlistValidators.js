import {
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireString,
  validateObjectId,
} from '../utils/validation.js';

export function joinWaitlistSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'doctorId', validateObjectId(raw.doctorId, 'doctorId', errors));
  assignIfDefined(data, 'preferredDateStart', requireString(raw, 'preferredDateStart', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'preferredDateEnd', requireString(raw, 'preferredDateEnd', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 300 }));

  return finishValidation(errors, data);
}
