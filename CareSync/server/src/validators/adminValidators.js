import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireBoolean,
  requireEnum,
  requireString,
  validateAddressObject,
  validateBoolean,
  validateEnum,
  validateObjectId,
} from '../utils/validation.js';

const ROLES = ['patient', 'doctor', 'lab_staff', 'pharmacist', 'admin'];
const PROVIDER_TYPES = ['hospital', 'clinic', 'laboratory', 'pharmacy'];
const ADMIN_PROVIDER_FILTER_TYPES = [...PROVIDER_TYPES, 'clinic_hospital'];
const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'];

export function adminListSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'role', validateEnum(raw.role, 'role', ROLES, errors));
  assignIfDefined(data, 'isActive', validateEnum(raw.isActive, 'isActive', ['true', 'false'], errors));
  assignIfDefined(data, 'type', validateEnum(raw.type, 'type', ADMIN_PROVIDER_FILTER_TYPES, errors));
  assignIfDefined(
    data,
    'verificationStatus',
    validateEnum(raw.verificationStatus, 'verificationStatus', VERIFICATION_STATUSES, errors)
  );
  assignIfDefined(
    data,
    'pendingUpdate',
    validateEnum(raw.pendingUpdate, 'pendingUpdate', ['pending', 'rejected'], errors)
  );
  assignIfDefined(data, 'action', optionalString(raw, 'action', errors, { min: 1, max: 100 }));
  assignIfDefined(data, 'city', optionalString(raw, 'city', errors, { max: 80 }));
  assignIfDefined(data, 'state', optionalString(raw, 'state', errors, { max: 80 }));
  assignIfDefined(data, 'q', optionalString(raw, 'q', errors, { max: 100 }));
  assignIfDefined(data, 'from', optionalString(raw, 'from', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'to', optionalString(raw, 'to', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  return finishValidation(errors, data);
}

export function userStatusSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'isActive', requireBoolean(raw, 'isActive', errors));

  return finishValidation(errors, data);
}

export function providerVerificationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['verified', 'rejected'], errors));
  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { min: 3, max: 500 }));

  return finishValidation(errors, data);
}

export function createProviderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'name', requireString(raw, 'name', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'type', requireEnum(raw, 'type', PROVIDER_TYPES, errors));

  if (raw.address === undefined) {
    addError(errors, 'address', 'Address is required');
  } else {
    assignIfDefined(data, 'address', validateAddressObject(raw.address, 'address', errors));
  }

  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 20 }));
  assignIfDefined(data, 'email', optionalString(raw, 'email', errors, { email: true, allowEmpty: true }));
  assignIfDefined(data, 'website', optionalString(raw, 'website', errors, { url: true, allowEmpty: true }));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));
  assignIfDefined(data, 'operatingHours', optionalString(raw, 'operatingHours', errors, { max: 200 }));
  assignIfDefined(
    data,
    'managedBy',
    validateObjectId(raw.managedBy, 'managedBy', errors, { optional: true, nullable: true })
  );

  if (data.managedBy && !['laboratory', 'pharmacy'].includes(data.type)) {
    addError(errors, 'managedBy', 'Only laboratories and pharmacies can be assigned staff managers');
  }

  return finishValidation(errors, data);
}

export function updateProviderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'name', optionalString(raw, 'name', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'type', validateEnum(raw.type, 'type', PROVIDER_TYPES, errors));

  if (raw.address !== undefined) {
    assignIfDefined(data, 'address', validateAddressObject(raw.address, 'address', errors, { partial: true }));
  }

  assignIfDefined(data, 'phone', optionalString(raw, 'phone', errors, { max: 20 }));
  assignIfDefined(data, 'email', optionalString(raw, 'email', errors, { email: true, allowEmpty: true }));
  assignIfDefined(data, 'website', optionalString(raw, 'website', errors, { url: true, allowEmpty: true }));
  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500 }));
  assignIfDefined(data, 'operatingHours', optionalString(raw, 'operatingHours', errors, { max: 200 }));
  assignIfDefined(
    data,
    'managedBy',
    validateObjectId(raw.managedBy, 'managedBy', errors, { optional: true, nullable: true })
  );
  assignIfDefined(data, 'isActive', validateBoolean(raw.isActive, 'isActive', errors));

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one provider field must be provided');
  }

  return finishValidation(errors, data);
}


export function doctorVerificationSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'status', requireEnum(raw, 'status', ['verified', 'rejected'], errors));
  assignIfDefined(
    data,
    'providerId',
    validateObjectId(raw.providerId, 'providerId', errors, { optional: true })
  );
  assignIfDefined(data, 'reason', optionalString(raw, 'reason', errors, { min: 3, max: 500 }));

  // Doctor profile verification is independent of clinic/hospital association.
  // Admin does not need to assign a provider to verify a doctor.

  if (data.status === 'rejected' && !data.reason) {
    addError(errors, 'reason', 'A rejection reason is required');
  }

  return finishValidation(errors, data);
}


export function adminAppointmentsQuerySchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(
    data,
    'status',
    validateEnum(raw.status, 'status', ['booked', 'confirmed', 'cancelled', 'completed', 'no_show'], errors)
  );
  assignIfDefined(data, 'doctorId', validateObjectId(raw.doctorId, 'doctorId', errors, { optional: true }));
  assignIfDefined(data, 'patientId', validateObjectId(raw.patientId, 'patientId', errors, { optional: true }));
  assignIfDefined(data, 'from', optionalString(raw, 'from', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'to', optionalString(raw, 'to', errors, { trim: false, datetime: true }));
  assignIfDefined(data, 'page', optionalNumber(raw, 'page', errors, { coerce: true, integer: true, min: 1 }));
  assignIfDefined(data, 'limit', optionalNumber(raw, 'limit', errors, { coerce: true, integer: true, min: 1, max: 100 }));

  if (data.from && data.to && !(new Date(data.to) > new Date(data.from))) {
    addError(errors, '', 'to must be after from');
  }

  return finishValidation(errors, data);
}

export function providerStatusSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'isActive', requireBoolean(raw, 'isActive', errors));

  return finishValidation(errors, data);
}
