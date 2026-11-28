import {
  addError,
  assignIfDefined,
  finishValidation,
  isObjectId,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireEnum,
  requireNumber,
  requireString,
  validateBoolean,
  validateEnum,
  validateObjectId,
} from '../utils/validation.js';

const MEDICINE_FORMS = ['tablet', 'capsule', 'syrup', 'injection', 'cream', 'drops', 'inhaler', 'other'];

export function medicineSearchSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'category', optionalString(raw, 'category', errors, { max: 80 }));
  assignIfDefined(data, 'strength', optionalString(raw, 'strength', errors, { max: 40 }));
  assignIfDefined(data, 'form', validateEnum(raw.form, 'form', MEDICINE_FORMS, errors));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function createMedicineSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'brandName', requireString(raw, 'brandName', errors, { min: 1, max: 100 }));
  assignIfDefined(data, 'genericName', requireString(raw, 'genericName', errors, { min: 1, max: 100, lowercase: true }));
  assignIfDefined(data, 'strength', optionalString(raw, 'strength', errors, { max: 40 }));
  assignIfDefined(data, 'form', requireEnum(raw, 'form', MEDICINE_FORMS, errors));
  assignIfDefined(data, 'manufacturer', optionalString(raw, 'manufacturer', errors, { max: 100 }));
  assignIfDefined(data, 'category', optionalString(raw, 'category', errors, { max: 80 }));
  assignIfDefined(data, 'requiresPrescription', validateBoolean(raw.requiresPrescription, 'requiresPrescription', errors));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function updateMedicineSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'brandName', optionalString(raw, 'brandName', errors, { min: 1, max: 100 }));
  assignIfDefined(data, 'genericName', optionalString(raw, 'genericName', errors, { min: 1, max: 100, lowercase: true }));
  assignIfDefined(data, 'strength', optionalString(raw, 'strength', errors, { max: 40 }));
  assignIfDefined(data, 'form', validateEnum(raw.form, 'form', MEDICINE_FORMS, errors));
  assignIfDefined(data, 'manufacturer', optionalString(raw, 'manufacturer', errors, { max: 100 }));
  assignIfDefined(data, 'category', optionalString(raw, 'category', errors, { max: 80 }));
  assignIfDefined(data, 'requiresPrescription', validateBoolean(raw.requiresPrescription, 'requiresPrescription', errors));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));
  assignIfDefined(data, 'isActive', validateBoolean(raw.isActive, 'isActive', errors));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one medicine field must be provided');
  }

  return finishValidation(errors, data);
}

export function inventorySearchSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));

  if (raw.medicineIds !== undefined) {
    const idsStr = optionalString(raw, 'medicineIds', errors, { trim: false, max: 2500 });
    if (idsStr !== undefined) {
      if (idsStr) {
        const parts = idsStr.split(',');
        if (parts.length > 100 || !parts.every((id) => isObjectId(id))) {
          addError(errors, 'medicineIds', 'medicineIds must be a comma-separated list of up to 100 valid IDs');
        }
      }
      data.medicineIds = idsStr;
    }
  }

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'inStock', validateEnum(raw.inStock, 'inStock', ['true', 'false'], errors));
  assignIfDefined(data, 'sort', validateEnum(raw.sort, 'sort', ['price_asc', 'price_desc', 'recent'], errors));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function inventoryListSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function createInventorySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'medicineId', validateObjectId(raw.medicineId, 'medicineId', errors));
  assignIfDefined(data, 'quantity', requireNumber(raw, 'quantity', errors, { integer: true, min: 0 }));
  assignIfDefined(data, 'price', requireNumber(raw, 'price', errors, { min: 0 }));
  assignIfDefined(data, 'lowStockThreshold', optionalNumber(raw, 'lowStockThreshold', errors, { integer: true, min: 0 }));
  assignIfDefined(data, 'batchNumber', optionalString(raw, 'batchNumber', errors, { max: 80 }));
  assignIfDefined(
    data,
    'manufacturingDate',
    optionalString(raw, 'manufacturingDate', errors, { trim: false, validDate: true, patternMessage: 'Invalid manufacturing date' })
  );
  assignIfDefined(
    data,
    'expiryDate',
    optionalString(raw, 'expiryDate', errors, { trim: false, validDate: true, patternMessage: 'Invalid expiry date' })
  );
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 200 }));

  return finishValidation(errors, data);
}

export function updateInventorySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'quantity', optionalNumber(raw, 'quantity', errors, { integer: true, min: 0 }));
  assignIfDefined(data, 'price', optionalNumber(raw, 'price', errors, { min: 0 }));
  assignIfDefined(data, 'lowStockThreshold', optionalNumber(raw, 'lowStockThreshold', errors, { integer: true, min: 0 }));
  assignIfDefined(data, 'isAvailable', validateBoolean(raw.isAvailable, 'isAvailable', errors));
  assignIfDefined(data, 'batchNumber', optionalString(raw, 'batchNumber', errors, { max: 80 }));
  assignIfDefined(
    data,
    'expiryDate',
    optionalString(raw, 'expiryDate', errors, { trim: false, validDate: true, patternMessage: 'Invalid expiry date' })
  );
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 200 }));

  const hasUpdatableField = ['quantity', 'price', 'lowStockThreshold', 'isAvailable', 'batchNumber', 'expiryDate']
    .some((key) => data[key] !== undefined);
  if (errors.length === 0 && !hasUpdatableField) {
    addError(errors, '', 'At least one inventory field must be provided');
  }

  return finishValidation(errors, data);
}

export function confirmStockSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'quantity', requireNumber(raw, 'quantity', errors, { integer: true, min: 0 }));
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 200 }));

  return finishValidation(errors, data);
}

export function inventoryHistorySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors, { optional: true }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}
