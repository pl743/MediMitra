import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireEnum,
  requireNumber,
  requireString,
  validateAddressObject,
  validateBoolean,
  validateEnum,
  validateNumber,
  validateObjectId,
} from '../utils/validation.js';

export function pharmacyInventoryQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'category', optionalString(raw, 'category', errors, { max: 80 }));
  assignIfDefined(
    data,
    'stockStatus',
    validateEnum(raw.stockStatus, 'stockStatus', ['all', 'in_stock', 'low_stock', 'out_of_stock'], errors)
  );
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function addBatchSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'medicineId', validateObjectId(raw.medicineId, 'medicineId', errors));
  assignIfDefined(data, 'batchNumber', requireString(raw, 'batchNumber', errors, {
    min: 1,
    max: 80,
    requiredMessage: 'Batch number is required',
    minMessage: 'Batch number is required',
  }));
  assignIfDefined(data, 'manufacturingDate', requireString(raw, 'manufacturingDate', errors, {
    trim: false,
    validDate: true,
    requiredMessage: 'Valid manufacturing date is required',
    patternMessage: 'Valid manufacturing date is required',
  }));
  assignIfDefined(data, 'expiryDate', requireString(raw, 'expiryDate', errors, {
    trim: false,
    validDate: true,
    requiredMessage: 'Valid expiry date is required',
    patternMessage: 'Valid expiry date is required',
  }));
  assignIfDefined(data, 'quantity', requireNumber(raw, 'quantity', errors, {
    coerce: true,
    integer: true,
    min: 1,
    max: 1000000,
    minMessage: 'Quantity must be at least 1',
  }));
  assignIfDefined(data, 'price', optionalNumber(raw, 'price', errors, { coerce: true, min: 0 }));
  assignIfDefined(data, 'lowStockThreshold', optionalNumber(raw, 'lowStockThreshold', errors, { coerce: true, integer: true, min: 0 }));
  assignIfDefined(data, 'supplier', optionalString(raw, 'supplier', errors, { max: 120 }));
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 300 }));

  if (data.manufacturingDate && data.expiryDate && new Date(data.expiryDate) <= new Date(data.manufacturingDate)) {
    addError(errors, 'expiryDate', 'Expiry date must be after manufacturing date');
  }

  return finishValidation(errors, data);
}

export function batchListQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'medicineId', validateObjectId(raw.medicineId, 'medicineId', errors, { optional: true }));
  assignIfDefined(data, 'status', validateEnum(raw.status, 'status', ['active', 'depleted', 'expired', 'unavailable'], errors));
  assignIfDefined(data, 'filter', validateEnum(raw.filter, 'filter', ['all', 'active', 'expiring_soon', 'expired', 'unavailable'], errors));
  assignIfDefined(data, 'days', optionalNumber(raw, 'days', errors, { coerce: true, integer: true, min: 1, max: 365 }));
  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function markBatchUnavailableSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 300 }));

  return finishValidation(errors, data);
}

export function adjustStockSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'action', requireEnum(raw, 'action', ['increase', 'decrease'], errors));
  assignIfDefined(data, 'quantity', requireNumber(raw, 'quantity', errors, { coerce: true, integer: true, min: 1, max: 100000 }));
  assignIfDefined(data, 'batchId', validateObjectId(raw.batchId, 'batchId', errors, { optional: true }));
  assignIfDefined(data, 'batchNumber', optionalString(raw, 'batchNumber', errors, { min: 1, max: 80 }));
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

  if (data.manufacturingDate && data.expiryDate && new Date(data.expiryDate) <= new Date(data.manufacturingDate)) {
    addError(errors, 'expiryDate', 'Expiry date must be after manufacturing date');
  }

  return finishValidation(errors, data);
}

export function orderListQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(
    data,
    'status',
    validateEnum(raw.status, 'status', ['pending', 'accepted', 'processing', 'partially_dispensed', 'dispensed', 'rejected', 'cancelled'], errors)
  );
  assignIfDefined(data, 'priority', validateEnum(raw.priority, 'priority', ['normal', 'urgent'], errors));
  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'from', optionalString(raw, 'from', errors, { trim: false }));
  assignIfDefined(data, 'to', optionalString(raw, 'to', errors, { trim: false }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function orderDecisionSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['accepted', 'rejected'], errors));
  assignIfDefined(data, 'rejectionReason', optionalString(raw, 'rejectionReason', errors, { max: 500 }));

  if (data.status === 'rejected' && (!data.rejectionReason || data.rejectionReason.trim().length < 3)) {
    addError(errors, 'rejectionReason', 'A rejection reason (at least 3 characters) is required');
  }

  return finishValidation(errors, data);
}

export function dispenseOrderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  if (!Array.isArray(raw.items)) {
    addError(errors, 'items', 'items must be an array');
  } else if (raw.items.length < 1 || raw.items.length > 30) {
    addError(errors, 'items', 'items must contain between 1 and 30 entries');
  } else {
    const items = [];
    for (let i = 0; i < raw.items.length; i += 1) {
      const rawItem = raw.items[i];
      if (!isPlainObject(rawItem)) {
        addError(errors, `items.${i}`, 'Expected an object');
        continue;
      }
      const item = {};
      assignIfDefined(item, 'orderItemId', validateObjectId(rawItem.orderItemId, `items.${i}.orderItemId`, errors, { optional: true }));
      assignIfDefined(item, 'prescribedMedicineName', optionalString(rawItem, 'prescribedMedicineName', errors, { min: 1, max: 120 }));
      assignIfDefined(item, 'medicineId', validateObjectId(rawItem.medicineId, `items.${i}.medicineId`, errors));
      assignIfDefined(item, 'quantity', requireNumber(rawItem, 'quantity', errors, { coerce: true, integer: true, min: 1, max: 10000 }));
      assignIfDefined(item, 'batchId', validateObjectId(rawItem.batchId, `items.${i}.batchId`, errors, { optional: true }));
      assignIfDefined(item, 'isSubstitution', validateBoolean(rawItem.isSubstitution, `items.${i}.isSubstitution`, errors));
      assignIfDefined(item, 'prescriberAuthorized', validateBoolean(rawItem.prescriberAuthorized, `items.${i}.prescriberAuthorized`, errors));
      assignIfDefined(item, 'prescriberAuthorizationNote', optionalString(rawItem, 'prescriberAuthorizationNote', errors, { max: 300 }));
      assignIfDefined(item, 'authorizedByDoctorId', validateObjectId(rawItem.authorizedByDoctorId, `items.${i}.authorizedByDoctorId`, errors, { optional: true }));
      items.push(item);
    }
    data.items = items;
  }

  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function dispensingHistoryQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'from', optionalString(raw, 'from', errors, { trim: false }));
  assignIfDefined(data, 'to', optionalString(raw, 'to', errors, { trim: false }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function createPurchaseRequestSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  if (!Array.isArray(raw.items)) {
    addError(errors, 'items', 'items must be an array');
  } else if (raw.items.length < 1 || raw.items.length > 50) {
    addError(errors, 'items', 'items must contain between 1 and 50 entries');
  } else {
    const items = [];
    for (let i = 0; i < raw.items.length; i += 1) {
      const rawItem = raw.items[i];
      if (!isPlainObject(rawItem)) {
        addError(errors, `items.${i}`, 'Expected an object');
        continue;
      }
      const item = {};
      assignIfDefined(item, 'medicineId', validateObjectId(rawItem.medicineId, `items.${i}.medicineId`, errors));
      assignIfDefined(
        item,
        'requestedQuantity',
        requireNumber(rawItem, 'requestedQuantity', errors, { coerce: true, integer: true, min: 1, max: 100000 })
      );
      assignIfDefined(item, 'notes', optionalString(rawItem, 'notes', errors, { max: 250 }));
      items.push(item);
    }
    data.items = items;
  }

  assignIfDefined(data, 'priority', validateEnum(raw.priority, 'priority', ['normal', 'urgent'], errors));
  assignIfDefined(data, 'notes', optionalString(raw, 'notes', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function purchaseRequestQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', validateEnum(raw.status, 'status', ['pending', 'approved', 'rejected'], errors));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function reviewPurchaseRequestSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['approved', 'rejected'], errors));
  assignIfDefined(data, 'reviewNote', optionalString(raw, 'reviewNote', errors, { max: 500 }));

  if (data.status === 'rejected' && (!data.reviewNote || data.reviewNote.trim().length < 3)) {
    addError(errors, 'reviewNote', 'A review note is required when rejecting a purchase request');
  }

  return finishValidation(errors, data);
}

export function createPrescriptionOrderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'pharmacyId', validateObjectId(raw.pharmacyId, 'pharmacyId', errors));
  assignIfDefined(data, 'priority', validateEnum(raw.priority, 'priority', ['normal', 'urgent'], errors));
  assignIfDefined(data, 'patientNotes', optionalString(raw, 'patientNotes', errors, { max: 300 }));

  if (raw.quantities !== undefined) {
    if (!isPlainObject(raw.quantities)) {
      addError(errors, 'quantities', 'quantities must be an object');
    } else {
      const cleanedQuantities = {};
      for (const [key, value] of Object.entries(raw.quantities)) {
        const qty = validateNumber(value, `quantities.${key}`, errors, {
          coerce: true,
          integer: true,
          min: 1,
          max: 1000,
        });
        if (qty !== undefined) cleanedQuantities[key] = qty;
      }
      data.quantities = cleanedQuantities;
    }
  }

  return finishValidation(errors, data);
}

export function pharmacyProfileUpdateSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 20 }));
  assignIfDefined(data, 'email', optionalString(raw, 'email', errors, { email: true, allowEmpty: true }));
  assignIfDefined(data, 'website', optionalString(raw, 'website', errors, { url: true, allowEmpty: true }));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));
  assignIfDefined(data, 'operatingHours', optionalString(raw, 'operatingHours', errors, { max: 200 }));

  if (raw.address !== undefined) {
    assignIfDefined(data, 'address', validateAddressObject(raw.address, 'address', errors, { partial: true }));
  }

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one pharmacy profile field must be provided');
  }

  return finishValidation(errors, data);
}

export function activityQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}
