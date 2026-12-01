import {
  addError,
  assignIfDefined,
  finishValidation,
  isPlainObject,
  optionalNumber,
  optionalString,
  requireEnum,
  requireString,
  validateBoolean,
  validateEnum,
  validateObjectId,
  validateStringArray,
} from '../utils/validation.js';

const INDIAN_PINCODE_RE = /^[1-9][0-9]{5}$/;
const PHONE_RE = /^(?:\+91[\s-]?)?[6-9]\d{9}$|^0\d{2,4}[\s-]?\d{6,8}$/;

function validateClinicProfileFields(raw, data, errors, { requireAllIfAny = false } = {}) {
  const hasAnyClinicField =
    raw.clinicName !== undefined ||
    raw.clinicAddress !== undefined ||
    raw.clinicCity !== undefined ||
    raw.clinicState !== undefined ||
    raw.clinicPincode !== undefined ||
    raw.clinicType !== undefined;

  if (!hasAnyClinicField) return;

  if (requireAllIfAny) {
    assignIfDefined(data, 'clinicName', requireString(raw, 'clinicName', errors, { min: 2, max: 100 }));
    assignIfDefined(data, 'clinicAddress', requireString(raw, 'clinicAddress', errors, { min: 5, max: 200 }));
    assignIfDefined(data, 'clinicCity', requireString(raw, 'clinicCity', errors, { min: 2, max: 80 }));
    assignIfDefined(data, 'clinicState', requireString(raw, 'clinicState', errors, { min: 2, max: 80 }));
  } else {
    assignIfDefined(data, 'clinicName', optionalString(raw, 'clinicName', errors, { min: 2, max: 100 }));
    assignIfDefined(data, 'clinicAddress', optionalString(raw, 'clinicAddress', errors, { min: 5, max: 200 }));
    assignIfDefined(data, 'clinicCity', optionalString(raw, 'clinicCity', errors, { min: 2, max: 80 }));
    assignIfDefined(data, 'clinicState', optionalString(raw, 'clinicState', errors, { min: 2, max: 80 }));
  }

  assignIfDefined(data, 'clinicType', validateEnum(raw.clinicType, 'clinicType', ['clinic', 'hospital'], errors));

  if (raw.clinicPincode !== undefined && raw.clinicPincode !== '') {
    const pincode = optionalString(raw, 'clinicPincode', errors, { min: 6, max: 6 });
    if (pincode !== undefined) {
      if (!INDIAN_PINCODE_RE.test(pincode)) {
        addError(errors, 'clinicPincode', 'PIN code must be a valid 6-digit Indian PIN code');
      } else {
        data.clinicPincode = pincode;
      }
    }
  }
}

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
  validateClinicProfileFields(raw, data, errors, { requireAllIfAny: true });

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

  const data = { slots };
  assignIfDefined(
    data,
    'providerId',
    validateObjectId(raw.providerId, 'providerId', errors, { optional: true })
  );

  return finishValidation(errors, data);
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
  validateClinicProfileFields(raw, data, errors, { requireAllIfAny: false });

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


function validateProviderAddress(rawAddress, errors, { partial = false } = {}) {
  if (!isPlainObject(rawAddress)) {
    addError(errors, 'address', 'Address must be an object');
    return undefined;
  }
  const addr = {};
  if (!partial || rawAddress.street !== undefined) {
    assignIfDefined(addr, 'street', requireString(rawAddress, 'street', errors, { min: 5, max: 200 }));
  }
  if (!partial || rawAddress.city !== undefined) {
    assignIfDefined(addr, 'city', requireString(rawAddress, 'city', errors, { min: 2, max: 80 }));
  }
  if (!partial || rawAddress.state !== undefined) {
    assignIfDefined(addr, 'state', requireString(rawAddress, 'state', errors, { min: 2, max: 80 }));
  }
  if (!partial || (rawAddress.pincode !== undefined && rawAddress.pincode !== '')) {
    const pin = partial
      ? optionalString(rawAddress, 'pincode', errors, { min: 6, max: 6 })
      : requireString(rawAddress, 'pincode', errors, { min: 6, max: 6 });
    if (pin !== undefined) {
      if (!INDIAN_PINCODE_RE.test(pin)) {
        addError(errors, 'address.pincode', 'PIN code must be a valid 6-digit Indian PIN code');
      } else {
        addr.pincode = pin;
      }
    }
  }
  return addr;
}

export function submitDoctorProviderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'name', requireString(raw, 'name', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'type', requireEnum(raw, 'type', ['clinic', 'hospital'], errors));

  if (raw.address === undefined) {
    addError(errors, 'address', 'Address is required');
  } else {
    assignIfDefined(data, 'address', validateProviderAddress(raw.address, errors, { partial: false }));
  }

  const rawPhone = raw.phone !== undefined ? raw.phone : raw.contactNumber;
  const phone = requireString({ phone: rawPhone }, 'phone', errors, { min: 10, max: 15 });
  if (phone !== undefined) {
    if (!PHONE_RE.test(phone)) {
      addError(errors, 'phone', 'Contact number must be a valid 10-digit mobile or landline number');
    } else {
      data.phone = phone;
    }
  }

  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500, allowEmpty: true }));
  assignIfDefined(data, 'department', requireString(raw, 'department', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'designation', optionalString(raw, 'designation', errors, { max: 100, allowEmpty: true }));
  assignIfDefined(
    data,
    'registrationDocument',
    optionalString(raw, 'registrationDocument', errors, { max: 500, allowEmpty: true })
  );

  return finishValidation(errors, data);
}

export function updateDoctorProviderSchema(raw) {
  if (!isPlainObject(raw)) return finishValidation(['Expected an object'], {});
  const errors = [];
  const data = {};

  assignIfDefined(data, 'name', optionalString(raw, 'name', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'type', validateEnum(raw.type, 'type', ['clinic', 'hospital'], errors));

  if (raw.address !== undefined) {
    assignIfDefined(data, 'address', validateProviderAddress(raw.address, errors, { partial: true }));
  }

  const rawPhone = raw.phone !== undefined ? raw.phone : raw.contactNumber;
  if (rawPhone !== undefined) {
    const phone = optionalString({ phone: rawPhone }, 'phone', errors, { min: 10, max: 15 });
    if (phone !== undefined) {
      if (!PHONE_RE.test(phone)) {
        addError(errors, 'phone', 'Contact number must be a valid 10-digit mobile or landline number');
      } else {
        data.phone = phone;
      }
    }
  }

  assignIfDefined(data, 'description', optionalString(raw, 'description', errors, { max: 500, allowEmpty: true }));
  assignIfDefined(data, 'department', optionalString(raw, 'department', errors, { min: 2, max: 100 }));
  assignIfDefined(data, 'designation', optionalString(raw, 'designation', errors, { max: 100, allowEmpty: true }));
  assignIfDefined(
    data,
    'registrationDocument',
    optionalString(raw, 'registrationDocument', errors, { max: 500, allowEmpty: true })
  );

  if (errors.length === 0 && Object.keys(data).length === 0) {
    addError(errors, '', 'At least one field must be provided to update');
  }

  return finishValidation(errors, data);
}
