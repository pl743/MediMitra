import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../middleware/errorHandler.js';

const {
  providersStore,
  associationsStore,
  profilesStore,
  usersStore,
  slotsStore,
  notificationsStore,
  mockProvider,
  mockDoctorProvider,
  mockDoctorProfile,
  mockDoctorSlot,
  mockUser,
  mockCreateNotification,
  mockWriteAuditLog,
} = vi.hoisted(() => {
  const providersStore = [];
  const associationsStore = [];
  const profilesStore = [];
  const usersStore = [];
  const slotsStore = [];
  const notificationsStore = [];
  let seq = 1;
  const nextId = () => `6400000000000000000000${String(seq++).padStart(2, '0')}`;

  function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, val]) => {
      if (key === '$or' && Array.isArray(val)) {
        return val.some((clause) => matches(doc, clause));
      }
      const actual = key.split('.').reduce((acc, part) => acc?.[part], doc);
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if ('$in' in val) return val.$in.map(String).includes(String(actual));
        if ('$ne' in val) return String(actual) !== String(val.$ne);
        if ('$lt' in val || '$gt' in val) {
          const time = new Date(actual).getTime();
          if ('$lt' in val && !(time < new Date(val.$lt).getTime())) return false;
          if ('$gt' in val && !(time > new Date(val.$gt).getTime())) return false;
          return true;
        }
        if ('$regex' in val) {
          const re = new RegExp(val.$regex, val.$options || '');
          return re.test(String(actual || ''));
        }
      }
      return String(actual) === String(val);
    });
  }

  function resolvePopulated(doc, field, populateMap) {
    const source = populateMap[field];
    if (!source) return doc[field];
    const targetId = doc[field]?._id || doc[field];
    return source.find((s) => String(s._id) === String(targetId)) || doc[field] || null;
  }

  function makeQuery(items, populateMap = {}, { single = false, store = null } = {}) {
    let result = items.map((d) => ({ ...d }));
    const q = {
      populate(field) {
        result = result.map((doc) => ({
          ...doc,
          [field]: resolvePopulated(doc, field, populateMap),
        }));
        return q;
      },
      select() {
        return q;
      },
      sort() {
        return q;
      },
      skip(n) {
        result = result.slice(n);
        return q;
      },
      limit(n) {
        result = result.slice(0, n);
        return q;
      },
      lean() {
        return Promise.resolve(single ? (result[0] || null) : result);
      },
      distinct(field) {
        return Promise.resolve([...new Set(result.map((d) => d[field]).filter(Boolean))]);
      },
      then(resolve, reject) {
        if (single) {
          const first = result[0] || null;
          const wrapped = first && store ? wrapDoc(first, store, populateMap) : first;
          return Promise.resolve(wrapped).then(resolve, reject);
        }
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return q;
  }

  function wrapDoc(doc, store, populateMap = {}) {
    doc.save = vi.fn(async () => {
      const idx = store.findIndex((item) => String(item._id) === String(doc._id));
      const clean = { ...doc };
      delete clean.save;
      delete clean.populate;
      for (const [k, source] of Object.entries(populateMap)) {
        if (clean[k] && typeof clean[k] === 'object' && clean[k]._id && source) {
          clean[k] = clean[k]._id;
        }
      }
      if (idx >= 0) store[idx] = clean;
      return doc;
    });
    doc.populate = vi.fn(async (field) => {
      doc[field] = resolvePopulated(doc, field, populateMap);
      return doc;
    });
    return doc;
  }

  const populateLookup = {
    providerId: providersStore,
    userId: usersStore,
    doctorId: usersStore,
  };

  const mockProvider = {
    find: vi.fn((filter = {}) =>
      makeQuery(providersStore.filter((p) => matches(p, filter)))
    ),
    findOne: vi.fn((filter = {}) => {
      const found = providersStore.find((p) => matches(p, filter)) || null;
      return makeQuery(found ? [found] : [], populateLookup, { single: true, store: providersStore });
    }),
    findById: vi.fn(async (id) => {
      const found = providersStore.find((p) => String(p._id) === String(id)) || null;
      return found ? wrapDoc({ ...found }, providersStore, populateLookup) : null;
    }),
    create: vi.fn(async (data) => {
      const doc = { _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...data };
      providersStore.push(doc);
      return wrapDoc({ ...doc }, providersStore, populateLookup);
    }),
    countDocuments: vi.fn(async (filter = {}) => providersStore.filter((p) => matches(p, filter)).length),
    distinct: vi.fn(async (field, filter = {}) =>
      [...new Set(
        providersStore
          .filter((p) => matches(p, filter))
          .map((p) => field.split('.').reduce((acc, k) => acc?.[k], p))
          .filter(Boolean)
      )]
    ),
  };

  const mockDoctorProvider = {
    find: vi.fn((filter = {}) =>
      makeQuery(associationsStore.filter((a) => matches(a, filter)), populateLookup)
    ),
    findOne: vi.fn((filter = {}) => {
      const found = associationsStore.find((a) => matches(a, filter)) || null;
      return makeQuery(found ? [found] : [], populateLookup, { single: true, store: associationsStore });
    }),
    create: vi.fn(async (data) => {
      const doc = { _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...data };
      associationsStore.push(doc);
      return wrapDoc({ ...doc }, associationsStore, populateLookup);
    }),
    updateMany: vi.fn(async (filter, update) => {
      for (const assoc of associationsStore) {
        if (matches(assoc, filter)) {
          if (update.$set) Object.assign(assoc, update.$set);
          if (update.$unset) {
            for (const k of Object.keys(update.$unset)) delete assoc[k];
          }
        }
      }
      return { modifiedCount: 1 };
    }),
  };

  const mockDoctorProfile = {
    find: vi.fn((filter = {}) =>
      makeQuery(profilesStore.filter((p) => matches(p, filter)), populateLookup)
    ),
    findOne: vi.fn((filter = {}) => {
      const found = profilesStore.find((p) => matches(p, filter)) || null;
      return makeQuery(found ? [found] : [], populateLookup, { single: true, store: profilesStore });
    }),
    create: vi.fn(async (data) => {
      const doc = { _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...data };
      profilesStore.push(doc);
      return wrapDoc({ ...doc }, profilesStore, populateLookup);
    }),
  };

  const mockDoctorSlot = {
    findOne: vi.fn((filter = {}) => {
      const found = slotsStore.find((s) => matches(s, filter)) || null;
      return makeQuery(found ? [found] : [], populateLookup, { single: true, store: slotsStore });
    }),
    insertMany: vi.fn(async (docs) => {
      const created = docs.map((d) => ({ _id: nextId(), ...d }));
      slotsStore.push(...created);
      return created;
    }),
  };

  const mockUser = {
    find: vi.fn((filter = {}) =>
      makeQuery(usersStore.filter((u) => matches(u, filter)))
    ),
    countDocuments: vi.fn(async (filter = {}) => usersStore.filter((u) => matches(u, filter)).length),
    findById: vi.fn((id) => {
      const found = usersStore.find((u) => String(u._id) === String(id)) || null;
      return makeQuery(found ? [found] : [], {}, { single: true, store: usersStore });
    }),
    findOne: vi.fn((filter = {}) => {
      const found = usersStore.find((u) => matches(u, filter)) || null;
      return makeQuery(found ? [found] : [], {}, { single: true, store: usersStore });
    }),
    findByIdAndUpdate: vi.fn(async (id, update) => {
      const found = usersStore.find((u) => String(u._id) === String(id)) || null;
      if (found && update.$set) Object.assign(found, update.$set);
      return found;
    }),
    findOneAndUpdate: vi.fn(async () => null),
  };

  const mockCreateNotification = vi.fn(async (payload) => {
    notificationsStore.push(payload);
    return payload;
  });

  const mockWriteAuditLog = vi.fn(async () => {});

  return {
    providersStore,
    associationsStore,
    profilesStore,
    usersStore,
    slotsStore,
    notificationsStore,
    mockProvider,
    mockDoctorProvider,
    mockDoctorProfile,
    mockDoctorSlot,
    mockUser,
    mockCreateNotification,
    mockWriteAuditLog,
  };
});

vi.mock('../middleware/authenticate.js', () => ({
  authenticate: (req, res, next) => {
    const role = req.headers['x-test-role'];
    const id = req.headers['x-test-user-id'];
    if (!role || !id) {
      return res.status(401).json({ success: false, message: 'Authentication required' });
    }
    req.user = { id, role };
    next();
  },
}));

vi.mock('../models/Provider.js', () => ({ Provider: mockProvider }));
vi.mock('../models/DoctorProvider.js', () => ({ DoctorProvider: mockDoctorProvider }));
vi.mock('../models/DoctorProfile.js', () => ({ DoctorProfile: mockDoctorProfile }));
vi.mock('../models/DoctorSlot.js', () => ({ DoctorSlot: mockDoctorSlot }));
vi.mock('../models/User.js', () => ({ User: mockUser }));
vi.mock('../services/notificationService.js', () => ({ createNotification: mockCreateNotification }));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: mockWriteAuditLog }));

import doctorRoutes from './doctorRoutes.js';
import adminRoutes from './adminRoutes.js';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/doctors', doctorRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use(errorHandler);
  return app;
}

describe('Doctor Clinic & Hospital Registration and Admin Approval Workflow', () => {
  const docId1 = '650000000000000000000001';
  const docId2 = '650000000000000000000002';
  const adminId = '650000000000000000000099';
  const patientId = '650000000000000000000050';

  beforeEach(() => {
    providersStore.length = 0;
    associationsStore.length = 0;
    profilesStore.length = 0;
    usersStore.length = 0;
    slotsStore.length = 0;
    notificationsStore.length = 0;
    vi.clearAllMocks();
  });

  it('allows doctor to submit a clinic and a hospital with pending status and prevents duplicates', async () => {
    const app = createApp();

    const clinicRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'MediMitra Heart Clinic',
        type: 'clinic',
        address: { street: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
        phone: '9876543210',
        department: 'Cardiology',
        designation: 'Senior Consultant',
      });

    expect(clinicRes.status).toBe(201);
    expect(clinicRes.body.data.provider.verificationStatus).toBe('pending');
    expect(clinicRes.body.data.provider.createdBy).toBe(docId1);
    expect(clinicRes.body.data.association.status).toBe('pending');

    const hospitalRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'City Care Hospital',
        type: 'hospital',
        address: { street: '45 FC Road', city: 'Pune', state: 'Maharashtra', pincode: '411004' },
        phone: '9876543211',
        department: 'General Medicine',
      });

    expect(hospitalRes.status).toBe(201);
    expect(providersStore).toHaveLength(2);

    // Duplicate submission by same doctor
    const dupRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'MediMitra Heart Clinic',
        type: 'clinic',
        address: { street: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
        phone: '9876543210',
        department: 'Cardiology',
      });

    expect(dupRes.status).toBe(409);
  });

  it('validates Indian PIN code and phone number and blocks unauthorized roles', async () => {
    const app = createApp();

    const badPinRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'Invalid Pin Clinic',
        type: 'clinic',
        address: { street: '10 Main Street', city: 'Pune', state: 'Maharashtra', pincode: '01234' },
        phone: '9876543210',
        department: 'Cardiology',
      });
    expect(badPinRes.status).toBe(400);

    const patientRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'patient')
      .set('x-test-user-id', patientId)
      .send({
        name: 'Patient Clinic',
        type: 'clinic',
        address: { street: '10 Main Street', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
        phone: '9876543210',
        department: 'Cardiology',
      });
    expect(patientRes.status).toBe(403);
  });

  it('runs complete Admin approve, reject with reason, doctor edit & resubmit, and deactivate workflow', async () => {
    const app = createApp();

    const clinicRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'Sunrise Clinic',
        type: 'clinic',
        address: { street: '12 MG Road', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
        phone: '9876543210',
        department: 'Cardiology',
      });
    const clinicId = clinicRes.body.data.provider._id;

    const hospitalRes = await request(app)
      .post('/api/v1/doctors/my-providers')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        name: 'Metro Hospital',
        type: 'hospital',
        address: { street: '45 FC Road', city: 'Pune', state: 'Maharashtra', pincode: '411004' },
        phone: '9876543211',
        department: 'Orthopedics',
      });
    const hospitalId = hospitalRes.body.data.provider._id;

    // Patient cannot access admin providers endpoint
    const patientAdminRes = await request(app)
      .get('/api/v1/admin/providers?type=clinic_hospital')
      .set('x-test-role', 'patient')
      .set('x-test-user-id', patientId);
    expect(patientAdminRes.status).toBe(403);

    // Admin sees both pending submissions
    const adminListRes = await request(app)
      .get('/api/v1/admin/providers?type=clinic_hospital&verificationStatus=pending')
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId);
    expect(adminListRes.status).toBe(200);
    expect(adminListRes.body.data.providers).toHaveLength(2);

    // Admin approves Sunrise Clinic
    const approveRes = await request(app)
      .patch(`/api/v1/admin/providers/${clinicId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.provider.verificationStatus).toBe('verified');
    expect(associationsStore.find((a) => String(a.providerId) === clinicId).status).toBe('active');
    expect(notificationsStore.some((n) => n.type === 'provider_approved')).toBe(true);

    // Rejecting without reason fails
    const rejectNoReason = await request(app)
      .patch(`/api/v1/admin/providers/${hospitalId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'rejected' });
    expect(rejectNoReason.status).toBe(400);

    // Admin rejects Metro Hospital with reason
    const rejectRes = await request(app)
      .patch(`/api/v1/admin/providers/${hospitalId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'rejected', reason: 'Registration number missing' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.provider.rejectionReason).toBe('Registration number missing');
    expect(notificationsStore.some((n) => n.type === 'provider_rejected')).toBe(true);

    // Another doctor cannot edit docId1's hospital
    const otherDocEdit = await request(app)
      .put(`/api/v1/doctors/my-providers/${hospitalId}`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId2)
      .send({ name: 'Hijacked Hospital' });
    expect([403, 404]).toContain(otherDocEdit.status);

    // Submitting doctor edits & resubmits rejected hospital
    const editRes = await request(app)
      .put(`/api/v1/doctors/my-providers/${hospitalId}`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({ registrationDocument: 'MH-REG-2026-991' });
    expect(editRes.status).toBe(200);

    const resubmitRes = await request(app)
      .post(`/api/v1/doctors/my-providers/${hospitalId}/resubmit`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1);
    expect(resubmitRes.status).toBe(200);
    expect(resubmitRes.body.data.provider.verificationStatus).toBe('pending');
    expect(resubmitRes.body.data.provider.rejectionReason).toBeUndefined();

    // Admin deactivates Sunrise Clinic
    const deactivateRes = await request(app)
      .patch(`/api/v1/admin/providers/${clinicId}/status`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ isActive: false });
    expect(deactivateRes.status).toBe(200);
    expect(deactivateRes.body.data.provider.isActive).toBe(false);
    expect(associationsStore.find((a) => String(a.providerId) === clinicId).status).toBe('inactive');
    expect(notificationsStore.some((n) => n.type === 'provider_deactivated')).toBe(true);
  });

  it('allows new doctor profile creation with clinic details and prevents auto-claiming existing shared clinics', async () => {
    const app = createApp();
    usersStore.push(
      { _id: docId1, firstName: 'Asha', lastName: 'Rao', role: 'doctor', isActive: true, isVerified: false },
      { _id: docId2, firstName: 'Ravi', lastName: 'Mehta', role: 'doctor', isActive: true, isVerified: false }
    );

    const createRes = await request(app)
      .post('/api/v1/doctors/profile')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        specialty: 'Cardiology',
        experience: 8,
        consultationFee: 600,
        clinicName: 'Rao Heart Care',
        clinicAddress: '101 MG Road, Camp',
        clinicCity: 'Pune',
        clinicState: 'Maharashtra',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.profile.verificationStatus).toBe('pending');
    expect(createRes.body.data.profile.providerId.name).toBe('Rao Heart Care');
    expect(createRes.body.data.profile.providerId.verificationStatus).toBe('pending');
    expect(providersStore).toHaveLength(1);
    expect(providersStore[0].createdBy).toBe(docId1);
    expect(associationsStore).toHaveLength(1);

    // Another doctor cannot auto-associate via matching clinic name and location during profile creation
    const hijackAttempt = await request(app)
      .post('/api/v1/doctors/profile')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId2)
      .send({
        specialty: 'Cardiology',
        clinicName: 'Rao Heart Care',
        clinicAddress: '101 MG Road, Camp',
        clinicCity: 'Pune',
        clinicState: 'Maharashtra',
      });

    expect(hijackAttempt.status).toBe(409);
    expect(profilesStore).toHaveLength(1);
  });

  it('stores verified clinic edits as pendingUpdate, preserves doctor verification, and updates public details only after admin approval', async () => {
    const app = createApp();
    const existingClinicId = '650000000000000000000101';
    usersStore.push(
      { _id: docId1, firstName: 'Asha', lastName: 'Rao', role: 'doctor', isActive: true, isVerified: true },
      { _id: docId2, firstName: 'Ravi', lastName: 'Mehta', role: 'doctor', isActive: true, isVerified: true }
    );
    providersStore.push({
      _id: existingClinicId,
      name: 'Rao Approved Clinic',
      type: 'clinic',
      address: { street: '10 Old Street', city: 'Pune', state: 'Maharashtra', pincode: '411001' },
      phone: '9876543210',
      createdBy: docId1,
      verificationStatus: 'verified',
      isActive: true,
    });
    profilesStore.push({
      _id: '650000000000000000000201',
      userId: docId1,
      providerId: existingClinicId,
      specialty: 'Cardiology',
      verificationStatus: 'verified',
    });
    associationsStore.push({
      _id: '650000000000000000000301',
      doctorId: docId1,
      providerId: existingClinicId,
      department: 'Cardiology',
      status: 'active',
    });

    // Verified doctor edits clinic details through PUT /doctors/profile
    const editRes = await request(app)
      .put('/api/v1/doctors/profile')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({
        specialty: 'Interventional Cardiology',
        clinicName: 'Rao Updated Heart Center',
        clinicAddress: '202 New Avenue',
        clinicCity: 'Mumbai',
        clinicState: 'Maharashtra',
      });

    expect(editRes.status).toBe(200);
    // Doctor verification remains untouched
    expect(editRes.body.data.profile.verificationStatus).toBe('verified');
    expect(usersStore[0].isVerified).toBe(true);
    // Live approved clinic info stays unchanged until admin approves
    expect(providersStore[0].name).toBe('Rao Approved Clinic');
    expect(providersStore[0].address.city).toBe('Pune');
    expect(providersStore[0].verificationStatus).toBe('verified');
    expect(providersStore[0].pendingUpdate.status).toBe('pending');
    expect(providersStore[0].pendingUpdate.name).toBe('Rao Updated Heart Center');
    expect(providersStore[0].pendingUpdate.address.city).toBe('Mumbai');

    // Public patient view still sees old approved details only
    const publicBeforeApproval = await request(app).get(`/api/v1/doctors/${docId1}`);
    expect(publicBeforeApproval.status).toBe(200);
    expect(publicBeforeApproval.body.data.approvedProviders[0].name).toBe('Rao Approved Clinic');
    expect(publicBeforeApproval.body.data.approvedProviders[0].address.city).toBe('Pune');

    // Unrelated doctor cannot modify docId1's clinic via my-providers
    const unauthorizedMyProvider = await request(app)
      .put(`/api/v1/doctors/my-providers/${existingClinicId}`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId2)
      .send({ name: 'Hijacked Name' });
    expect([403, 404]).toContain(unauthorizedMyProvider.status);

    // Admin filters pending updates and approves
    const pendingList = await request(app)
      .get('/api/v1/admin/providers?type=clinic_hospital&pendingUpdate=pending')
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId);
    expect(pendingList.status).toBe(200);
    expect(pendingList.body.data.providers).toHaveLength(1);

    const approveUpdateRes = await request(app)
      .patch(`/api/v1/admin/providers/${existingClinicId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });
    expect(approveUpdateRes.status).toBe(200);
    expect(providersStore[0].name).toBe('Rao Updated Heart Center');
    expect(providersStore[0].address.street).toBe('202 New Avenue');
    expect(providersStore[0].address.city).toBe('Mumbai');
    expect(providersStore[0].pendingUpdate).toBeUndefined();

    // Public patient view now reflects approved clinic details
    const publicAfterApproval = await request(app).get(`/api/v1/doctors/${docId1}`);
    expect(publicAfterApproval.status).toBe(200);
    expect(publicAfterApproval.body.data.approvedProviders[0].name).toBe('Rao Updated Heart Center');
    expect(publicAfterApproval.body.data.approvedProviders[0].address.city).toBe('Mumbai');
  });

  it('rejects pending clinic update without disturbing verified clinic or doctor verification and blocks non-owner edits', async () => {
    const app = createApp();
    const sharedHospitalId = '650000000000000000000102';
    const ownedClinicId = '650000000000000000000103';

    usersStore.push(
      { _id: docId1, firstName: 'Asha', lastName: 'Rao', role: 'doctor', isActive: true, isVerified: true },
      { _id: docId2, firstName: 'Ravi', lastName: 'Mehta', role: 'doctor', isActive: true, isVerified: true }
    );
    providersStore.push(
      {
        _id: sharedHospitalId,
        name: 'Admin Shared Hospital',
        type: 'hospital',
        address: { street: '1 Hospital Way', city: 'Delhi', state: 'Delhi', pincode: '110001' },
        createdBy: adminId,
        verificationStatus: 'verified',
        isActive: true,
      },
      {
        _id: ownedClinicId,
        name: 'Rao Clinic',
        type: 'clinic',
        address: { street: '55 Civil Lines', city: 'Jaipur', state: 'Rajasthan', pincode: '302006' },
        createdBy: docId1,
        verificationStatus: 'pending',
        isActive: true,
      }
    );
    profilesStore.push(
      {
        _id: '650000000000000000000202',
        userId: docId2,
        providerId: sharedHospitalId,
        specialty: 'Neurology',
        verificationStatus: 'verified',
      },
      {
        _id: '650000000000000000000203',
        userId: docId1,
        providerId: '650000000000000000000999',
        specialty: 'Cardiology',
        verificationStatus: 'verified',
      }
    );
    associationsStore.push(
      {
        _id: '650000000000000000000302',
        doctorId: docId2,
        providerId: sharedHospitalId,
        department: 'Neurology',
        status: 'active',
      },
      {
        _id: '650000000000000000000303',
        doctorId: docId1,
        providerId: ownedClinicId,
        department: 'Cardiology',
        status: 'pending',
      }
    );

    // Non-owner doctor associated with shared hospital cannot change shared clinic address
    const forbiddenEdit = await request(app)
      .put('/api/v1/doctors/profile')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId2)
      .send({
        clinicName: 'Renamed Shared Hospital',
      });
    expect(forbiddenEdit.status).toBe(403);
    expect(providersStore[0].name).toBe('Admin Shared Hospital');

    // Non-owner doctor CAN still update their bio when clinic fields remain unchanged
    const allowedBioEdit = await request(app)
      .put('/api/v1/doctors/profile')
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId2)
      .send({
        bio: 'Updated bio',
        clinicName: 'Admin Shared Hospital',
        clinicAddress: '1 Hospital Way',
        clinicCity: 'Delhi',
        clinicState: 'Delhi',
      });
    expect(allowedBioEdit.status).toBe(200);
    expect(profilesStore[0].bio).toBe('Updated bio');

    // Approving docId1's second clinic does NOT overwrite docId1's existing valid providerId
    const approveSecond = await request(app)
      .patch(`/api/v1/admin/providers/${ownedClinicId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });
    expect(approveSecond.status).toBe(200);
    expect(profilesStore[1].providerId).toBe('650000000000000000000999');

    // Submitting and rejecting a pending update on the verified clinic keeps approved info active
    const submitEdit = await request(app)
      .put(`/api/v1/doctors/my-providers/${ownedClinicId}`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({ name: 'Unverified New Name' });
    expect(submitEdit.status).toBe(200);
    expect(submitEdit.body.data.pendingUpdateSubmitted).toBe(true);

    const rejectUpdate = await request(app)
      .patch(`/api/v1/admin/providers/${ownedClinicId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'rejected', reason: 'License mismatch' });
    expect(rejectUpdate.status).toBe(200);
    expect(providersStore[1].name).toBe('Rao Clinic');
    expect(providersStore[1].verificationStatus).toBe('verified');
    expect(providersStore[1].pendingUpdate.status).toBe('rejected');
    expect(providersStore[1].pendingUpdate.rejectionReason).toBe('License mismatch');
    expect(profilesStore[1].verificationStatus).toBe('verified');
  });

  it('links DoctorProfile.providerId when empty upon admin clinic approval and creates slots using approved association', async () => {
    const app = createApp();
    const newClinicId = '650000000000000000000104';

    usersStore.push({
      _id: docId1,
      firstName: 'Asha',
      lastName: 'Rao',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    });
    profilesStore.push({
      _id: '650000000000000000000204',
      userId: docId1,
      specialty: 'Dermatology',
      verificationStatus: 'verified',
    });
    providersStore.push({
      _id: newClinicId,
      name: 'Skin Care Clinic',
      type: 'clinic',
      address: { street: '9 Park Street', city: 'Kolkata', state: 'West Bengal', pincode: '700016' },
      createdBy: docId1,
      verificationStatus: 'pending',
      isActive: true,
    });
    associationsStore.push({
      _id: '650000000000000000000304',
      doctorId: docId1,
      providerId: newClinicId,
      department: 'Dermatology',
      status: 'pending',
    });

    const approveRes = await request(app)
      .patch(`/api/v1/admin/providers/${newClinicId}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });

    expect(approveRes.status).toBe(200);
    expect(profilesStore[0].providerId).toBe(newClinicId);

    const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const futureEnd = new Date(Date.now() + 24.5 * 60 * 60 * 1000).toISOString();
    const slotRes = await request(app)
      .post(`/api/v1/doctors/${docId1}/slots`)
      .set('x-test-role', 'doctor')
      .set('x-test-user-id', docId1)
      .send({ slots: [{ startTime: futureStart, endTime: futureEnd }] });

    expect(slotRes.status).toBe(201);
    expect(slotsStore).toHaveLength(1);
    expect(slotsStore[0].providerId).toBe(newClinicId);
  });

  it('returns doctor clinic associations in admin doctors list and verifies doctors without altering clinic association or clinic status', async () => {
    const app = createApp();
    const pendingClinicId = '650000000000000000000105';
    const docId3 = '650000000000000000000003';

    usersStore.push(
      { _id: docId1, firstName: 'Asha', lastName: 'Rao', email: 'asha@test.com', role: 'doctor', isActive: true, isVerified: false },
      { _id: docId2, firstName: 'Ravi', lastName: 'Mehta', email: 'ravi@test.com', role: 'doctor', isActive: true, isVerified: false },
      { _id: docId3, firstName: 'Neha', lastName: 'Joshi', email: 'neha@test.com', role: 'doctor', isActive: true, isVerified: false }
    );
    providersStore.push({
      _id: pendingClinicId,
      name: 'Rao Pending Clinic',
      type: 'clinic',
      address: { street: '10 MG Road', city: 'Pune', state: 'Maharashtra' },
      createdBy: docId1,
      verificationStatus: 'pending',
      isActive: true,
    });
    profilesStore.push(
      { _id: '650000000000000000000205', userId: docId1, providerId: pendingClinicId, specialty: 'Cardiology', verificationStatus: 'pending' },
      { _id: '650000000000000000000206', userId: docId2, specialty: 'Dermatology', verificationStatus: 'pending' },
      { _id: '650000000000000000000207', userId: docId3, specialty: 'Pediatrics', verificationStatus: 'pending' }
    );
    associationsStore.push({
      _id: '650000000000000000000305',
      doctorId: docId1,
      providerId: pendingClinicId,
      department: 'Cardiology',
      status: 'pending',
    });

    // Admin fetches doctor list
    const listRes = await request(app)
      .get('/api/v1/admin/doctors')
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId);
    expect(listRes.status).toBe(200);
    const listedDoc1 = listRes.body.data.doctors.find((d) => String(d._id) === docId1);
    const listedDoc2 = listRes.body.data.doctors.find((d) => String(d._id) === docId2);
    expect(listedDoc1.profile.providerId.name).toBe('Rao Pending Clinic');
    expect(listedDoc1.profile.providerId.verificationStatus).toBe('pending');
    expect(listedDoc2.profile.providerId).toBeNull();
    expect(listedDoc2.clinicAssociations).toEqual([]);

    // Admin verifies docId1 without choosing any clinic manually: preserves pending clinic & keeps clinic pending
    const verifyDoc1 = await request(app)
      .patch(`/api/v1/admin/doctors/${docId1}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });
    expect(verifyDoc1.status).toBe(200);
    expect(verifyDoc1.body.data.doctor.isVerified).toBe(true);
    expect(profilesStore[0].verificationStatus).toBe('verified');
    expect(profilesStore[0].providerId).toBe(pendingClinicId);
    expect(providersStore[0].verificationStatus).toBe('pending');

    // Admin verifies docId2 who has no clinic submitted: verifies doctor and does not assign any clinic
    const verifyDoc2 = await request(app)
      .patch(`/api/v1/admin/doctors/${docId2}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'verified' });
    expect(verifyDoc2.status).toBe(200);
    expect(profilesStore[1].verificationStatus).toBe('verified');
    expect(profilesStore[1].providerId).toBeUndefined();

    // Admin rejects docId3 with reason
    const rejectDoc3 = await request(app)
      .patch(`/api/v1/admin/doctors/${docId3}/verification`)
      .set('x-test-role', 'admin')
      .set('x-test-user-id', adminId)
      .send({ status: 'rejected', reason: 'Missing registration number' });
    expect(rejectDoc3.status).toBe(200);
    expect(profilesStore[2].verificationStatus).toBe('rejected');
    expect(usersStore[2].isVerified).toBe(false);
  });
});
