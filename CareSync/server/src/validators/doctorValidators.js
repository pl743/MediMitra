import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireString,
  validateBoolean,
  validateStringArray,
} from '../utils/validation.js';

function validateSingleSlot(rawSlot, fieldPrefix, errors) {
  if (!isPlainObject(rawSlot)) {
    addError(errors, fieldPrefix, 'Slot must be an object');
    return undefined;
  }

  const startTime = requireString(rawSlot, 'startTime', errors, { trim: false, datetime: true });
  const endTime = requireString(rawSlot, 'endTime', errors, { trim: false, datetime: true });

  if (startTime && endTime && !(new Date(endTime) > new Date(startTime))) {
    addError(errors, fieldPrefix ? `${fieldPrefix}.endTime` : 'endTime', 'endTime must be after startTime');
  }

  return { startTime, endTime };
}

export function createDoctorProfileSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'specialty', requireString(raw, 'specialty', errors, { min: 2, max: 100 }));
  data.qualifications = validateStringArray(raw.qualifications, 'qualifications', errors, {
    maxItems: 20,
    maxLen: 100,
    defaultValue: [],
  });
  assignIfDefined(data, 'experience', optionalNumber(raw, 'experience', errors, { min: 0, max: 80 }));
  assignIfDefined(data, 'bio', optionalString(raw, 'bio', errors, { max: 1000 }));
  assignIfDefined(data, 'consultationFee', optionalNumber(raw, 'consultationFee', errors, { min: 0, max: 1000000 }));
  data.languages = validateStringArray(raw.languages, 'languages', errors, {
    maxItems: 20,
    maxLen: 50,
    defaultValue: [],
  });
  assignIfDefined(data, 'firstName', optionalString(raw, 'firstName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'lastName', optionalString(raw, 'lastName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 15 }));

  return finishValidation(errors, data);
}

export function createDoctorSlotsSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];

  if (!Array.isArray(raw.slots)) {
    addError(errors, 'slots', 'slots must be an array');
    return finishValidation(errors, {});
  }
  if (raw.slots.length < 1 || raw.slots.length > 50) {
    addError(errors, 'slots', 'slots must contain between 1 and 50 items');
    return finishValidation(errors, {});
  }

  const slots = [];
  for (let i = 0; i < raw.slots.length; i += 1) {
    const slot = validateSingleSlot(raw.slots[i], `slots.${i}`, errors);
    if (slot) slots.push(slot);
  }

  return finishValidation(errors, { slots });
}

export function updateDoctorSlotSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const slot = validateSingleSlot(raw, '', errors);
  return finishValidation(errors, slot || {});
}

export function updateDoctorProfileSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'firstName', optionalString(raw, 'firstName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'lastName', optionalString(raw, 'lastName', errors, { min: 2, max: 50 }));
  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 15 }));
  assignIfDefined(data, 'specialty', optionalString(raw, 'specialty', errors, { min: 2, max: 100 }));
  assignIfDefined(
    data,
    'qualifications',
    validateStringArray(raw.qualifications, 'qualifications', errors, { maxItems: 20, maxLen: 100 })
  );
  assignIfDefined(data, 'experience', optionalNumber(raw, 'experience', errors, { min: 0, max: 80 }));
  assignIfDefined(data, 'bio', optionalString(raw, 'bio', errors, { max: 1000 }));
  assignIfDefined(data, 'consultationFee', optionalNumber(raw, 'consultationFee', errors, { min: 0, max: 1000000 }));
  assignIfDefined(
    data,
    'languages',
    validateStringArray(raw.languages, 'languages', errors, { maxItems: 20, maxLen: 50 })
  );
  assignIfDefined(data, 'acceptingPatients', validateBoolean(raw.acceptingPatients, 'acceptingPatients', errors));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one profile field is required');
  }

  return finishValidation(errors, data);
}

export function doctorSlotsQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'from', optionalString(raw, 'from', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'to', optionalString(raw, 'to', errors, { trim: false, datetime: true }));

  if (data.from && data.to && !(new Date(data.to) > new Date(data.from))) {
    addError(errors, '', 'to must be after from');
  }

  return finishValidation(errors, data);
}
