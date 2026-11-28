import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  rejectUnknownKeys,
  requireEnum,
  requireString,
  validateBoolean,
  validateEnum,
} from '../utils/validation.js';

const CATEGORIES = ['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'];
const RESULT_TYPES = ['numeric', 'text'];
const CREATE_KEYS = [
  'name',
  'category',
  'description',
  'sampleType',
  'preparations',
  'reportTurnaround',
  'resultType',
  'resultUnit',
  'referenceRange',
];
const UPDATE_KEYS = [...CREATE_KEYS, 'isActive'];

export function createTestCatalogSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  rejectUnknownKeys(raw, CREATE_KEYS, errors);

  assignIfDefined(data, 'name', requireString(raw, 'name', errors, { min: 2, max: 120 }));
  assignIfDefined(data, 'category', requireEnum(raw, 'category', CATEGORIES, errors));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 1000 }));
  assignIfDefined(data, 'sampleType', optionalString(raw, 'sampleType', errors, { max: 100 }));
  assignIfDefined(data, 'preparations', optionalString(raw, 'preparations', errors, { max: 500 }));
  assignIfDefined(data, 'reportTurnaround', optionalString(raw, 'reportTurnaround', errors, { max: 100 }));
  assignIfDefined(data, 'resultType', validateEnum(raw.resultType, 'resultType', RESULT_TYPES, errors));
  assignIfDefined(data, 'resultUnit', optionalString(raw, 'resultUnit', errors, { max: 50 }));
  assignIfDefined(data, 'referenceRange', optionalString(raw, 'referenceRange', errors, { max: 100 }));

  return finishValidation(errors, data);
}

export function updateTestCatalogSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  rejectUnknownKeys(raw, UPDATE_KEYS, errors);

  assignIfDefined(data, 'name', optionalString(raw, 'name', errors, { min: 2, max: 120 }));
  assignIfDefined(data, 'category', validateEnum(raw.category, 'category', CATEGORIES, errors));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 1000 }));
  assignIfDefined(data, 'sampleType', optionalString(raw, 'sampleType', errors, { max: 100 }));
  assignIfDefined(data, 'preparations', optionalString(raw, 'preparations', errors, { max: 500 }));
  assignIfDefined(data, 'reportTurnaround', optionalString(raw, 'reportTurnaround', errors, { max: 100 }));
  assignIfDefined(data, 'resultType', validateEnum(raw.resultType, 'resultType', RESULT_TYPES, errors));
  assignIfDefined(data, 'resultUnit', optionalString(raw, 'resultUnit', errors, { max: 50 }));
  assignIfDefined(data, 'referenceRange', optionalString(raw, 'referenceRange', errors, { max: 100 }));
  assignIfDefined(data, 'isActive', validateBoolean(raw.isActive, 'isActive', errors));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one test catalog field must be provided');
  }

  return finishValidation(errors, data);
}
