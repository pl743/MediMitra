/**
 * appointmentValidators.js — Simple JavaScript validators for appointment requests.
 */

import {
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalString,
  requireEnum,
  requireString,
  validateObjectId,
} from '../utils/validation.js';

export function createAppointmentSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'slotId', validateObjectId(raw.slotId, 'slotId', errors));
  assignIfDefined(data, 'reasonForVisit', optionalString(raw, 'reasonForVisit', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function rescheduleSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'newSlotId', validateObjectId(raw.newSlotId, 'newSlotId', errors));

  return finishValidation(errors, data);
}

export function cancelAppointmentSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { max: 500 }));

  return finishValidation(errors, data);
}

export function updateAppointmentStatusSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['confirmed', 'completed', 'no_show'], errors));

  return finishValidation(errors, data);
}

export function updateConsultationNotesSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'consultationNotes', requireString(raw, 'consultationNotes', errors, { max: 2000 }));

  return finishValidation(errors, data);
}
