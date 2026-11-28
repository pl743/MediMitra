import {
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  validateEnum,
} from '../utils/validation.js';

export function notificationListSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'unread', validateEnum(raw.unread, 'unread', ['true', 'false'], errors));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}
