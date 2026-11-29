import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../middleware/errorHandler.js';

const {
  providersStore,
  associationsStore,
  notificationsStore,
  mockProvider,
  mockDoctorProvider,
  mockDoctorProfile,
  mockUser,
  mockCreateNotification,
  mockWriteAuditLog,
} = vi.hoisted(() => {
  const providersStore = [];
  const associationsStore = [];
  const notificationsStore = [];
  let seq = 1;
  const nextId = () => `6400000000000000000000${String(seq++).padStart(2, '0')}`;

  function matches(doc, filter = {}) {
    return Object.entries(filter).every(([key, val]) => {
      const actual = key.split('.').reduce((acc, part) => acc?.[part], doc);
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        if ('$in' in val) return val.$in.map(String).includes(String(actual));
        if ('$ne' in val) return String(actual) !== String(val.$ne);
        if ('$regex' in val) {
          const re = new RegExp(val.$regex, val.$options || '');
          return re.test(String(actual || ''));
        }
      }
      return String(actual) === String(val);
    });
  }

  function makeQuery(items, populateMap = {}) {
    let result = items.map((d) => ({ ...d }));
    const q = {
      populate(field) {
        const source = populateMap[field];
        if (source) {
          result = result.map((doc) => ({
            ...doc,
            [field]: source.find((s) => String(s._id) === String(doc[field])) || doc[field] || null,
          }));
        }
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
        return Promise.resolve(result);
      },
      distinct(field) {
        return Promise.resolve([...new Set(result.map((d) => d[field]).filter(Boolean))]);
      },
      then(resolve, reject) {
        return Promise.resolve(result).then(resolve, reject);
      },
    };
    return q;
  }

  function wrapDoc(doc, store) {
    doc.save = vi.fn(async () => {
      const idx = store.findIndex((item) => String(item._id) === String(doc._id));
      if (idx >= 0) store[idx] = doc;
      return doc;
    });
    return doc;
  }

  const mockProvider = {
    find: vi.fn((filter = {}) =>
      makeQuery(providersStore.filter((p) => matches(p, filter)))
    ),
    findOne: vi.fn((filter = {}) => {
      const found = providersStore.find((p) => matches(p, filter)) || null;
      return {
        select: () => Promise.resolve(found),
        then: (resolve, reject) => Promise.resolve(found ? wrapDoc(found, providersStore) : null).then(resolve, reject),
      };
    }),
    findById: vi.fn(async (id) => {
      const found = providersStore.find((p) => String(p._id) === String(id)) || null;
      return found ? wrapDoc(found, providersStore) : null;
    }),
    create: vi.fn(async (data) => {
      const doc = wrapDoc({ _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...data }, providersStore);
      providersStore.push(doc);
      return doc;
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
      makeQuery(associationsStore.filter((a) => matches(a, filter)), { providerId: providersStore })
    ),
    findOne: vi.fn((filter = {}) => {
      const found = associationsStore.find((a) => matches(a, filter)) || null;
      return {
        select: () => Promise.resolve(found),
        populate: () => Promise.resolve(found),
        then: (resolve, reject) => Promise.resolve(found ? wrapDoc(found, associationsStore) : null).then(resolve, reject),
      };
    }),
    create: vi.fn(async (data) => {
      const doc = wrapDoc({ _id: nextId(), createdAt: new Date(), updatedAt: new Date(), ...data }, associationsStore);
      associationsStore.push(doc);
      return doc;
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
    find: vi.fn(() => makeQuery([])),
    findOne: vi.fn(() => makeQuery([])),
  };

  const mockUser = {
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
    notificationsStore,
    mockProvider,
    mockDoctorProvider,
    mockDoctorProfile,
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
});
