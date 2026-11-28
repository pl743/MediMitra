/**
 * validation.js — Simple JavaScript request validation helpers.
 * All validators return { success: true, data } or { success: false, errors }.
 */

export const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATETIME_OFFSET_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i;

export function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isObjectId(value) {
  return typeof value === 'string' && OBJECT_ID_REGEX.test(value);
}

export function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_REGEX.test(value);
}

export function isValidUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

export function isIsoDateTime(value) {
  return typeof value === 'string' && ISO_DATETIME_OFFSET_REGEX.test(value) && !Number.isNaN(Date.parse(value));
}

export function isValidDateString(value) {
  return typeof value === 'string' && value.trim().length > 0 && !Number.isNaN(Date.parse(value));
}

export function addError(errors, field, message) {
  errors.push(field ? `${field}: ${message}` : message);
}

export function finishValidation(errors, data) {
  if (errors.length > 0) {
    return { success: false, errors };
  }
  return { success: true, data };
}

export function rejectUnknownKeys(input, allowedKeys, errors) {
  for (const key of Object.keys(input)) {
    if (!allowedKeys.includes(key)) {
      addError(errors, '', `Unrecognized key(s) in object: '${key}'`);
    }
  }
}

export function validateString(rawValue, field, errors, options = {}) {
  const {
    optional = false,
    trim = true,
    lowercase = false,
    min = null,
    max = null,
    pattern = null,
    patternMessage = 'Invalid format',
    email = false,
    url = false,
    datetime = false,
    validDate = false,
    allowEmpty = false,
    requiredMessage = `${field} is required`,
    minMessage = null,
    maxMessage = null,
  } = options;

  if (rawValue === undefined) return undefined;
  if (typeof rawValue !== 'string') {
    addError(errors, field, requiredMessage);
    return undefined;
  }

  let value = trim ? rawValue.trim() : rawValue;
  if (lowercase) value = value.toLowerCase();

  if (allowEmpty && value === '') return value;
  if (min !== null && value.length < min) {
    addError(errors, field, minMessage || `Must be at least ${min} character(s)`);
    return undefined;
  }
  if (max !== null && value.length > max) {
    addError(errors, field, maxMessage || `Cannot exceed ${max} character(s)`);
    return undefined;
  }
  if (email && !isValidEmail(value)) {
    addError(errors, field, 'Please provide a valid email address');
    return undefined;
  }
  if (url && !isValidUrl(value)) {
    addError(errors, field, 'Please provide a valid URL');
    return undefined;
  }
  if (datetime && !isIsoDateTime(value)) {
    addError(errors, field, 'Must be a valid ISO date-time with timezone offset');
    return undefined;
  }
  if (validDate && !isValidDateString(value)) {
    addError(errors, field, patternMessage);
    return undefined;
  }
  if (pattern && !pattern.test(value)) {
    addError(errors, field, patternMessage);
    return undefined;
  }

  void optional;
  return value;
}

export function requireString(input, field, errors, options = {}) {
  if (input[field] === undefined) {
    addError(errors, field, options.requiredMessage || `${field} is required`);
    return undefined;
  }
  return validateString(input[field], field, errors, options);
}

export function optionalString(input, field, errors, options = {}) {
  if (input[field] === undefined) return undefined;
  return validateString(input[field], field, errors, { ...options, optional: true });
}

export function validateNumber(rawValue, field, errors, options = {}) {
  const {
    coerce = false,
    integer = false,
    min = null,
    max = null,
    requiredMessage = `${field} is required`,
    minMessage = null,
    maxMessage = null,
  } = options;

  if (rawValue === undefined) return undefined;

  let value = rawValue;
  if (coerce) {
    if (
      rawValue === null ||
      rawValue === '' ||
      typeof rawValue === 'boolean' ||
      Array.isArray(rawValue)
    ) {
      addError(errors, field, 'Expected a valid number');
      return undefined;
    }
    value = Number(rawValue);
  }

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    addError(errors, field, typeof rawValue === 'undefined' ? requiredMessage : 'Expected a valid number');
    return undefined;
  }
  if (integer && !Number.isInteger(value)) {
    addError(errors, field, 'Expected a whole number');
    return undefined;
  }
  if (min !== null && value < min) {
    addError(errors, field, minMessage || `Must be at least ${min}`);
    return undefined;
  }
  if (max !== null && value > max) {
    addError(errors, field, maxMessage || `Cannot exceed ${max}`);
    return undefined;
  }

  return value;
}

export function requireNumber(input, field, errors, options = {}) {
  if (input[field] === undefined) {
    addError(errors, field, options.requiredMessage || `${field} is required`);
    return undefined;
  }
  return validateNumber(input[field], field, errors, options);
}

export function optionalNumber(input, field, errors, options = {}) {
  if (input[field] === undefined) return undefined;
  return validateNumber(input[field], field, errors, options);
}

export function validateEnum(rawValue, field, allowedValues, errors, options = {}) {
  const { defaultValue, message } = options;
  if (rawValue === undefined) return defaultValue;
  if (typeof rawValue !== 'string' || !allowedValues.includes(rawValue)) {
    addError(errors, field, message || `Must be one of: ${allowedValues.join(', ')}`);
    return undefined;
  }
  return rawValue;
}

export function requireEnum(input, field, allowedValues, errors, options = {}) {
  if (input[field] === undefined) {
    addError(errors, field, options.message || `${field} is required`);
    return undefined;
  }
  return validateEnum(input[field], field, allowedValues, errors, options);
}

export function validateBoolean(rawValue, field, errors, defaultValue = undefined) {
  if (rawValue === undefined) return defaultValue;
  if (typeof rawValue !== 'boolean') {
    addError(errors, field, 'Expected a boolean value');
    return undefined;
  }
  return rawValue;
}

export function requireBoolean(input, field, errors) {
  if (input[field] === undefined) {
    addError(errors, field, `${field} is required`);
    return undefined;
  }
  return validateBoolean(input[field], field, errors);
}

export function validateObjectId(rawValue, field, errors, { optional = false, nullable = false, message = 'Invalid ID format' } = {}) {
  if (rawValue === undefined) {
    if (!optional) addError(errors, field, message);
    return undefined;
  }
  if (nullable && rawValue === null) return null;
  if (!isObjectId(rawValue)) {
    addError(errors, field, message);
    return undefined;
  }
  return rawValue;
}

export function validateStringArray(rawValue, field, errors, { maxItems = 20, maxLen = 100, defaultValue = undefined } = {}) {
  if (rawValue === undefined) return defaultValue;
  if (!Array.isArray(rawValue)) {
    addError(errors, field, 'Expected an array');
    return undefined;
  }
  if (rawValue.length > maxItems) {
    addError(errors, field, `Cannot have more than ${maxItems} items`);
    return undefined;
  }
  const cleaned = [];
  for (let i = 0; i < rawValue.length; i += 1) {
    const item = validateString(rawValue[i], `${field}.${i}`, errors, { min: 1, max: maxLen });
    if (item !== undefined) cleaned.push(item);
  }
  return cleaned;
}

export function validateAddressObject(rawAddress, field, errors, { partial = false } = {}) {
  if (!isPlainObject(rawAddress)) {
    addError(errors, field, 'Address must be an object');
    return undefined;
  }

  const address = {};
  const street = optionalString(rawAddress, 'street', errors, { max: 150 });
  if (street !== undefined) address.street = street;

  const city = partial
    ? optionalString(rawAddress, 'city', errors, { min: 1, max: 100 })
    : requireString(rawAddress, 'city', errors, { min: 1, max: 100 });
  if (city !== undefined) address.city = city;

  const state = partial
    ? optionalString(rawAddress, 'state', errors, { min: 1, max: 100 })
    : requireString(rawAddress, 'state', errors, { min: 1, max: 100 });
  if (state !== undefined) address.state = state;

  const pincode = optionalString(rawAddress, 'pincode', errors, { max: 20 });
  if (pincode !== undefined) address.pincode = pincode;

  return address;
}

export function assignIfDefined(target, key, value) {
  if (value !== undefined) target[key] = value;
}
