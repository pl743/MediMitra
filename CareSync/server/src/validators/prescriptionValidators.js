import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireString,
  validateObjectId,
} from '../utils/validation.js';

export function createPrescriptionSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(
    data,
    'appointmentId',
    validateObjectId(raw.appointmentId, 'appointmentId', errors, { message: 'Invalid appointment ID' })
  );
  assignIfDefined(data, 'diagnosis', requireString(raw, 'diagnosis', errors, { min: 1, max: 1000 }));

  if (!Array.isArray(raw.medicines)) {
    addError(errors, 'medicines', 'medicines must be an array');
  } else if (raw.medicines.length < 1 || raw.medicines.length > 30) {
    addError(errors, 'medicines', 'medicines must contain between 1 and 30 entries');
  } else {
    const medicines = [];
    for (let i = 0; i < raw.medicines.length; i += 1) {
      const rawMed = raw.medicines[i];
      if (!isPlainObject(rawMed)) {
        addError(errors, `medicines.${i}`, 'Expected an object');
        continue;
      }
      const med = {};
      assignIfDefined(med, 'name', requireString(rawMed, 'name', errors, { min: 1, max: 120 }));
      assignIfDefined(med, 'dosage', requireString(rawMed, 'dosage', errors, { min: 1, max: 100 }));
      assignIfDefined(med, 'frequency', requireString(rawMed, 'frequency', errors, { min: 1, max: 100 }));
      assignIfDefined(med, 'duration', requireString(rawMed, 'duration', errors, { min: 1, max: 100 }));
      assignIfDefined(med, 'instructions', optionalString(rawMed, 'instructions', errors, { max: 500 }));
      medicines.push(med);
    }
    data.medicines = medicines;
  }

  return finishValidation(errors, data);
}
