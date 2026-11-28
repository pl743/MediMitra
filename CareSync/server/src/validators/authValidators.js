/**
 * authValidators.js — Simple JavaScript validators for authentication requests.
 */

import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireString,
  validateEnum,
} from '../utils/validation.js';

const ROLES = ['patient', 'doctor', 'lab_staff', 'pharmacist'];
const GENDERS = ['female', 'male', 'other', 'prefer_not_to_say'];

export function registerSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'firstName', requireString(raw, 'firstName', errors, {
    min: 2,
    max: 50,
    requiredMessage: 'First name is required',
    minMessage: 'First name must be at least 2 characters',
    maxMessage: 'First name cannot exceed 50 characters',
  }));

  assignIfDefined(data, 'lastName', requireString(raw, 'lastName', errors, {
    min: 2,
    max: 50,
    requiredMessage: 'Last name is required',
    minMessage: 'Last name must be at least 2 characters',
    maxMessage: 'Last name cannot exceed 50 characters',
  }));

  assignIfDefined(data, 'email', requireString(raw, 'email', errors, {
    lowercase: true,
    email: true,
    requiredMessage: 'Email is required',
  }));

  const password = requireString(raw, 'password', errors, {
    trim: false,
    min: 8,
    max: 72,
    requiredMessage: 'Password is required',
    minMessage: 'Password must be at least 8 characters',
    maxMessage: 'Password cannot exceed 72 characters',
  });
  if (password !== undefined) {
    if (!/[A-Z]/.test(password)) addError(errors, 'password', 'Password must contain at least one uppercase letter');
    if (!/[a-z]/.test(password)) addError(errors, 'password', 'Password must contain at least one lowercase letter');
    if (!/[0-9]/.test(password)) addError(errors, 'password', 'Password must contain at least one number');
    data.password = password;
  }

  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 15 }));

  // Patients self-register by default; admin registration via public API is intentionally blocked
  data.role = validateEnum(raw.role, 'role', ROLES, errors, {
    defaultValue: 'patient',
    message: 'Role must be one of: patient, doctor, lab_staff, pharmacist',
  });

  return finishValidation(errors, data);
}

export function loginSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'email', requireString(raw, 'email', errors, {
    lowercase: true,
    email: true,
    requiredMessage: 'Email is required',
  }));

  assignIfDefined(data, 'password', requireString(raw, 'password', errors, {
    trim: false,
    min: 1,
    requiredMessage: 'Password is required',
    minMessage: 'Password is required',
  }));

  return finishValidation(errors, data);
}

export function updateProfileSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'firstName', optionalString(raw, 'firstName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'lastName', optionalString(raw, 'lastName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 15 }));
  assignIfDefined(data, 'age', optionalNumber(raw, 'age', errors, { coerce: true, integer: true, min: 0, max: 120 }));
  assignIfDefined(data, 'gender', validateEnum(raw.gender, 'gender', GENDERS, errors));
  assignIfDefined(data, 'city', optionalString(raw, 'city', errors, { max: 100 }));
  assignIfDefined(data, 'state', optionalString(raw, 'state', errors, { max: 100 }));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one profile field is required');
  }

  return finishValidation(errors, data);
}
