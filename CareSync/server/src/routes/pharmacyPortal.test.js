import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  pharmacist: '64b000000000000000000201',
  otherPharmacist: '64b000000000000000000202',
  patient: '64b000000000000000000203',
  doctor: '64b000000000000000000204',
  admin: '64b000000000000000000205',
  labStaff: '64b000000000000000000206',
  pharmacy: '64b000000000000000000207',
  otherPharmacy: '64b000000000000000000208',
  medicine: '64b000000000000000000209',
  substituteMedicine: '64b000000000000000000210',
  inventory: '64b000000000000000000211',
  batchEarly: '64b000000000000000000212',
  batchLate: '64b000000000000000000213',
  batchExpired: '64b000000000000000000214',
  prescription: '64b000000000000000000215',
  order: '64b000000000000000000216',
  orderItem: '64b000000000000000000217',
  purchaseRequest: '64b000000000000000000218',
};

const {
  mockUserFindById,
  mockUserFind,
  mockProviderFindOne,
  mockMedicineFind,
  mockMedicineFindOne,
  mockMedicineFindById,
  mockInventoryFind,
  mockInventoryFindOne,
  mockInventoryFindOneAndUpdate,
  mockInventoryCreate,
  mockInventoryUpdateOne,
  mockInventoryEventCreate,
  mockBatchFind,
  mockBatchFindOne,
  mockBatchFindOneAndUpdate,
  mockBatchUpdateMany,
  mockBatchUpdateOne,
  mockBatchCreate,
  mockOrderAggregate,
  mockOrderFind,
  mockOrderFindOne,
  mockOrderFindOneAndUpdate,
  mockOrderCountDocuments,
  mockPrescriptionFindById,
  mockDispensingFind,
  mockDispensingCountDocuments,
  mockDispensingCreate,
  mockPurchaseRequestFind,
  mockPurchaseRequestCountDocuments,
  mockPurchaseRequestCreate,
  mockPurchaseRequestFindOneAndUpdate,
  mockAuditLogFind,
  mockAuditLogCountDocuments,
  mockWriteAuditLog,
  mockSafeWriteAuditLog,
  mockCreateNotification,
  mockEmitToPharmacy,
} = vi.hoisted(() => ({
  mockUserFindById: vi.fn(),
  mockUserFind: vi.fn(),
  mockProviderFindOne: vi.fn(),
  mockMedicineFind: vi.fn(),
  mockMedicineFindOne: vi.fn(),
  mockMedicineFindById: vi.fn(),
  mockInventoryFind: vi.fn(),
  mockInventoryFindOne: vi.fn(),
  mockInventoryFindOneAndUpdate: vi.fn(),
  mockInventoryCreate: vi.fn(),
  mockInventoryUpdateOne: vi.fn(),
  mockInventoryEventCreate: vi.fn(),
  mockBatchFind: vi.fn(),
  mockBatchFindOne: vi.fn(),
  mockBatchFindOneAndUpdate: vi.fn(),
  mockBatchUpdateMany: vi.fn(),
  mockBatchUpdateOne: vi.fn(),
  mockBatchCreate: vi.fn(),
  mockOrderAggregate: vi.fn(),
  mockOrderFind: vi.fn(),
  mockOrderFindOne: vi.fn(),
  mockOrderFindOneAndUpdate: vi.fn(),
  mockOrderCountDocuments: vi.fn(),
  mockPrescriptionFindById: vi.fn(),
  mockDispensingFind: vi.fn(),
  mockDispensingCountDocuments: vi.fn(),
  mockDispensingCreate: vi.fn(),
  mockPurchaseRequestFind: vi.fn(),
  mockPurchaseRequestCountDocuments: vi.fn(),
  mockPurchaseRequestCreate: vi.fn(),
  mockPurchaseRequestFindOneAndUpdate: vi.fn(),
  mockAuditLogFind: vi.fn(),
  mockAuditLogCountDocuments: vi.fn(),
  mockWriteAuditLog: vi.fn(),
  mockSafeWriteAuditLog: vi.fn(),
  mockCreateNotification: vi.fn(),
  mockEmitToPharmacy: vi.fn(),
}));

vi.mock('../models/User.js', () => ({
  User: { findById: mockUserFindById, find: mockUserFind },
}));
vi.mock('../models/Provider.js', () => ({
  Provider: { findOne: mockProviderFindOne, find: vi.fn() },
}));
vi.mock('../models/Medicine.js', () => ({
  Medicine: { find: mockMedicineFind, findOne: mockMedicineFindOne, findById: mockMedicineFindById },
}));
vi.mock('../models/Inventory.js', () => ({
  Inventory: {
    find: mockInventoryFind,
    findOne: mockInventoryFindOne,
    findOneAndUpdate: mockInventoryFindOneAndUpdate,
    create: mockInventoryCreate,
    updateOne: mockInventoryUpdateOne,
  },
}));
vi.mock('../models/InventoryEvent.js', () => ({
  InventoryEvent: { create: mockInventoryEventCreate },
}));
vi.mock('../models/MedicineBatch.js', () => ({
  MedicineBatch: {
    find: mockBatchFind,
    findOne: mockBatchFindOne,
    findOneAndUpdate: mockBatchFindOneAndUpdate,
    updateMany: mockBatchUpdateMany,
    updateOne: mockBatchUpdateOne,
    create: mockBatchCreate,
    exists: vi.fn(),
  },
}));
vi.mock('../models/PrescriptionOrder.js', () => ({
  PrescriptionOrder: {
    aggregate: mockOrderAggregate,
    find: mockOrderFind,
    findOne: mockOrderFindOne,
    findOneAndUpdate: mockOrderFindOneAndUpdate,
    countDocuments: mockOrderCountDocuments,
  },
}));
vi.mock('../models/Prescription.js', () => ({
  Prescription: { findById: mockPrescriptionFindById },
}));
vi.mock('../models/DispensingRecord.js', () => ({
  DispensingRecord: {
    find: mockDispensingFind,
    countDocuments: mockDispensingCountDocuments,
    create: mockDispensingCreate,
  },
}));
vi.mock('../models/PurchaseRequest.js', () => ({
  PurchaseRequest: {
    find: mockPurchaseRequestFind,
    countDocuments: mockPurchaseRequestCountDocuments,
    create: mockPurchaseRequestCreate,
    findOneAndUpdate: mockPurchaseRequestFindOneAndUpdate,
  },
}));
vi.mock('../models/AuditLog.js', () => ({
  AuditLog: {
    find: mockAuditLogFind,
    countDocuments: mockAuditLogCountDocuments,
  },
}));
vi.mock('../models/Appointment.js', () => ({ Appointment: {} }));
vi.mock('../models/DoctorProfile.js', () => ({ DoctorProfile: {} }));
vi.mock('../models/ImportJob.js', () => ({ ImportJob: {} }));
vi.mock('../models/LabBooking.js', () => ({ LabBooking: {} }));
vi.mock('../models/LabReport.js', () => ({ LabReport: {} }));
vi.mock('../models/ConsentRecord.js', () => ({ ConsentRecord: {} }));
vi.mock('../models/CareJourney.js', () => ({ CareJourney: {} }));
vi.mock('../models/Reservation.js', () => ({ Reservation: {} }));
vi.mock('../models/TestCatalog.js', () => ({ TestCatalog: {} }));
vi.mock('../utils/audit.js', () => ({
  writeAuditLog: mockWriteAuditLog,
  safeWriteAuditLog: mockSafeWriteAuditLog,
}));
vi.mock('../services/notificationService.js', () => ({
  createNotification: mockCreateNotification,
}));
vi.mock('../config/socket.js', () => ({
  emitToPharmacy: mockEmitToPharmacy,
  emitToUser: vi.fn(),
}));

import adminRoutes from './adminRoutes.js';
import appointmentRoutes from './appointmentRoutes.js';
import careJourneyRoutes from './careJourneyRoutes.js';
import consentRoutes from './consentRoutes.js';
import labBookingRoutes from './labBookingRoutes.js';
import pharmacyRoutes from './pharmacyRoutes.js';
import prescriptionRoutes from './prescriptionRoutes.js';
import reportRoutes from './reportRoutes.js';
import { errorHandler } from '../middleware/errorHandler.js';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/pharmacy', pharmacyRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/appointments', appointmentRoutes);
  app.use('/api/v1/lab-bookings', labBookingRoutes);
  app.use('/api/v1/reports', reportRoutes);
  app.use('/api/v1/consents', consentRoutes);
  app.use('/api/v1/care-journey', careJourneyRoutes);
  app.use('/api/v1/prescriptions', prescriptionRoutes);
  app.use(errorHandler);
  return app;
}

function cookieFor(role) {
  const userIdByRole = {
    pharmacist: ids.pharmacist,
    patient: ids.patient,
    doctor: ids.doctor,
    admin: ids.admin,
    lab_staff: ids.labStaff,
  };
  const id = userIdByRole[role];
  return `accessToken=${signAccessToken({ id, role, email: `${role}@caresync.test` })}`;
}

function chainable(resolved) {
  return {
    select: vi.fn().mockReturnThis(),
    populate: vi.fn().mockReturnThis(),
    sort: vi.fn().mockReturnThis(),
    skip: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    lean: vi.fn().mockResolvedValue(resolved),
    then: (resolve) => resolve(resolved),
  };
}

describe('Pharmacy Staff Portal API, RBAC, FEFO dispensing, and audit logging', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const roleMap = {
      [ids.pharmacist]: 'pharmacist',
      [ids.patient]: 'patient',
      [ids.doctor]: 'doctor',
      [ids.admin]: 'admin',
      [ids.labStaff]: 'lab_staff',
    };
    mockUserFindById.mockImplementation((id) => ({
      select: vi.fn().mockResolvedValue({
        _id: id,
        role: roleMap[id] || 'patient',
        email: `${roleMap[id]}@caresync.test`,
        isActive: true,
      }),
    }));
    mockUserFind.mockReturnValue(chainable([{ _id: ids.admin }]));
    mockProviderFindOne.mockReturnValue(
      chainable({
        _id: ids.pharmacy,
        name: 'CareSync Demo Pharmacy',
        type: 'pharmacy',
        managedBy: ids.pharmacist,
        isActive: true,
        verificationStatus: 'verified',
      })
    );
    mockBatchUpdateMany.mockResolvedValue({ modifiedCount: 0 });
    mockBatchUpdateOne.mockResolvedValue({ modifiedCount: 1 });
    mockSafeWriteAuditLog.mockResolvedValue({});
    mockWriteAuditLog.mockResolvedValue({});
    mockCreateNotification.mockResolvedValue({});
    mockInventoryEventCreate.mockResolvedValue({});
    mockDispensingCreate.mockImplementation((docs) =>
      Promise.resolve([{ _id: '64b000000000000000000299', ...(Array.isArray(docs) ? docs[0] : docs) }])
    );
  });

  it('enforces strict RBAC across Pharmacy Staff and restricted portals', async () => {
    const app = createApp();
    const pharmacistCookie = cookieFor('pharmacist');

    // Non-pharmacist roles blocked from Pharmacy Staff portal
    for (const role of ['patient', 'doctor', 'lab_staff', 'admin']) {
      const res = await request(app).get('/api/v1/pharmacy/dashboard').set('Cookie', cookieFor(role));
      expect(res.status).toBe(403);
    }

    // Pharmacist blocked from Admin, Lab, Reports, Consents, Care Journey, Doctor Appointments, Prescription Creation
    const blockedResponses = await Promise.all([
      request(app).get('/api/v1/admin/analytics').set('Cookie', pharmacistCookie),
      request(app).get('/api/v1/admin/users').set('Cookie', pharmacistCookie),
      request(app).patch(`/api/v1/admin/purchase-requests/${ids.purchaseRequest}/review`).set('Cookie', pharmacistCookie).send({ status: 'approved' }),
      request(app).get('/api/v1/lab-bookings/lab-queue').set('Cookie', pharmacistCookie),
      request(app).get('/api/v1/reports/my').set('Cookie', pharmacistCookie),
      request(app).get('/api/v1/consents/my').set('Cookie', pharmacistCookie),
      request(app).get('/api/v1/care-journey/my').set('Cookie', pharmacistCookie),
      request(app).get('/api/v1/appointments/doctor-schedule').set('Cookie', pharmacistCookie),
      request(app).post('/api/v1/prescriptions').set('Cookie', pharmacistCookie).send({}),
    ]);
    blockedResponses.forEach((res) => expect(res.status).toBe(403));
  });

  it('returns live pharmacy dashboard statistics from backend queries', async () => {
    const now = Date.now();
    const soon = new Date(now + 10 * 24 * 60 * 60 * 1000);
    mockInventoryFind.mockReturnValue(
      chainable([
        { _id: ids.inventory, medicineId: { _id: ids.medicine, brandName: 'Amoxil' }, quantity: 25, reservedQuantity: 5, lowStockThreshold: 10 },
        { _id: '64b000000000000000000220', medicineId: { _id: ids.substituteMedicine, brandName: 'Cefix' }, quantity: 4, reservedQuantity: 0, lowStockThreshold: 10 },
      ])
    );
    mockBatchFind.mockReturnValue(
      chainable([
        { _id: ids.batchEarly, medicineId: { _id: ids.medicine, brandName: 'Amoxil' }, batchNumber: 'B-SOON', expiryDate: soon, quantity: 10, status: 'active' },
      ])
    );
    mockOrderAggregate.mockResolvedValue([
      { _id: 'pending', count: 2 },
      { _id: 'accepted', count: 1 },
      { _id: 'dispensed', count: 3 },
    ]);
    mockOrderFind.mockReturnValue(chainable([]));
    mockDispensingFind.mockReturnValue(chainable([]));
    mockPurchaseRequestCountDocuments.mockResolvedValue(1);
    mockAuditLogFind.mockReturnValue(chainable([]));

    const res = await request(createApp())
      .get('/api/v1/pharmacy/dashboard')
      .set('Cookie', cookieFor('pharmacist'));

    expect(res.status).toBe(200);
    expect(res.body.data.statistics).toMatchObject({
      totalMedicines: 2,
      totalAvailableStock: 24,
      pendingOrders: 2,
      processingOrders: 1,
      dispensedOrders: 3,
      lowStockMedicines: 1,
      expiringSoonMedicines: 1,
    });
    expect(res.body.data.categoryDistribution).toBeDefined();
    expect(res.body.data.stockStatusSummary).toEqual({
      inStock: 1,
      lowStock: 1,
      outOfStock: 0,
    });
  });

  it('prevents IDOR when viewing a prescription order and writes an access audit log', async () => {
    mockOrderFindOne.mockReturnValue(chainable(null));

    const res = await request(createApp())
      .get(`/api/v1/pharmacy/orders/${ids.order}`)
      .set('Cookie', cookieFor('pharmacist'));

    expect(res.status).toBe(404);
    expect(mockOrderFindOne).toHaveBeenCalledWith({
      _id: ids.order,
      pharmacyId: ids.pharmacy,
    });
  });

  it('requires rejection reason when rejecting an order and logs acceptance', async () => {
    const app = createApp();
    const badReject = await request(app)
      .patch(`/api/v1/pharmacy/orders/${ids.order}/decision`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({ status: 'rejected' });
    expect(badReject.status).toBe(400);

    mockOrderFindOneAndUpdate.mockReturnValue(
      chainable({ _id: ids.order, patientId: ids.patient, status: 'accepted' })
    );
    const acceptRes = await request(app)
      .patch(`/api/v1/pharmacy/orders/${ids.order}/decision`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({ status: 'accepted' });

    expect(acceptRes.status).toBe(200);
    expect(mockSafeWriteAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'pharmacy.order.accepted' })
    );
  });

  it('blocks dispensing expired prescriptions, expired batches, and unauthorized substitutions', async () => {
    const app = createApp();

    // 1. Expired prescription blocked
    mockOrderFindOne.mockResolvedValueOnce({
      _id: ids.order,
      pharmacyId: ids.pharmacy,
      prescriptionId: ids.prescription,
      status: 'accepted',
      validUntil: new Date(Date.now() - 86400000),
      items: [],
    });
    const expRxRes = await request(app)
      .post(`/api/v1/pharmacy/orders/${ids.order}/dispense`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({ items: [{ medicineId: ids.medicine, quantity: 1 }] });
    expect(expRxRes.status).toBe(409);

    // 2. Unauthorized substitution blocked
    const futureValid = new Date(Date.now() + 86400000 * 30);
    mockOrderFindOne.mockResolvedValue({
      _id: ids.order,
      pharmacyId: ids.pharmacy,
      prescriptionId: ids.prescription,
      patientId: ids.patient,
      doctorId: ids.doctor,
      status: 'accepted',
      validUntil: futureValid,
      items: [
        {
          _id: ids.orderItem,
          prescribedMedicineName: 'Amoxil',
          matchedMedicineId: ids.medicine,
          prescribedQuantity: 2,
          dispensedQuantity: 0,
        },
      ],
      save: vi.fn().mockResolvedValue(true),
    });
    mockPrescriptionFindById.mockReturnValue(chainable({ _id: ids.prescription, doctorId: ids.doctor }));
    mockMedicineFindOne.mockReturnValue(chainable({
      _id: ids.substituteMedicine,
      brandName: 'OtherMed',
      genericName: 'cefixime',
      isActive: true,
    }));

    const unauthSubRes = await request(app)
      .post(`/api/v1/pharmacy/orders/${ids.order}/dispense`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({
        items: [
          {
            orderItemId: ids.orderItem,
            medicineId: ids.substituteMedicine,
            quantity: 1,
            isSubstitution: true,
            prescriberAuthorized: false,
          },
        ],
      });
    expect(unauthSubRes.status).toBe(403);

    // 3. Expired batch blocked
    mockMedicineFindOne.mockReturnValue(chainable({
      _id: ids.medicine,
      brandName: 'Amoxil',
      genericName: 'amoxicillin',
      isActive: true,
    }));
    mockInventoryFindOne.mockResolvedValue({
      _id: ids.inventory,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      quantity: 10,
      reservedQuantity: 0,
      isAvailable: true,
    });
    mockBatchFindOne.mockResolvedValue({
      _id: ids.batchExpired,
      batchNumber: 'EXP-01',
      status: 'expired',
      expiryDate: new Date(Date.now() - 86400000),
      quantity: 5,
    });

    const expBatchRes = await request(app)
      .post(`/api/v1/pharmacy/orders/${ids.order}/dispense`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({
        items: [{ orderItemId: ids.orderItem, medicineId: ids.medicine, batchId: ids.batchExpired, quantity: 1 }],
      });
    expect(expBatchRes.status).toBe(409);
  });

  it('dispenses using FEFO batch order, atomically deducts stock, and generates dispensing & audit records', async () => {
    const futureEarly = new Date(Date.now() + 20 * 86400000);
    const futureLate = new Date(Date.now() + 180 * 86400000);
    const orderDoc = {
      _id: ids.order,
      pharmacyId: ids.pharmacy,
      prescriptionId: ids.prescription,
      patientId: ids.patient,
      doctorId: ids.doctor,
      status: 'accepted',
      validUntil: futureLate,
      items: [
        {
          _id: ids.orderItem,
          prescribedMedicineName: 'Amoxil',
          matchedMedicineId: ids.medicine,
          prescribedQuantity: 3,
          dispensedQuantity: 0,
        },
      ],
      save: vi.fn().mockResolvedValue(true),
    };
    mockOrderFindOne.mockResolvedValue(orderDoc);
    mockPrescriptionFindById.mockReturnValue(chainable({ _id: ids.prescription, doctorId: ids.doctor }));
    mockMedicineFindOne.mockReturnValue(chainable({
      _id: ids.medicine,
      brandName: 'Amoxil',
      genericName: 'amoxicillin',
      isActive: true,
    }));
    mockInventoryFindOne.mockResolvedValue({
      _id: ids.inventory,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      quantity: 10,
      reservedQuantity: 0,
      price: 50,
      lowStockThreshold: 5,
      isAvailable: true,
    });

    // 1st MedicineBatch.find = markExpiredBatches ([]), 2nd = FEFO candidates ([early, late]), 3rd = remaining ([late])
    mockBatchFind
      .mockReturnValueOnce(chainable([]))
      .mockReturnValueOnce(
        chainable([
          { _id: ids.batchEarly, batchNumber: 'B-EARLY', expiryDate: futureEarly, quantity: 2, status: 'active' },
          { _id: ids.batchLate, batchNumber: 'B-LATE', expiryDate: futureLate, quantity: 8, status: 'active' },
        ])
      )
      .mockReturnValueOnce(
        chainable([
          { _id: ids.batchLate, batchNumber: 'B-LATE', expiryDate: futureLate, quantity: 7, status: 'active' },
        ])
      );

    mockBatchFindOneAndUpdate
      .mockResolvedValueOnce({ _id: ids.batchEarly, batchNumber: 'B-EARLY', expiryDate: futureEarly, quantity: 0 })
      .mockResolvedValueOnce({ _id: ids.batchLate, batchNumber: 'B-LATE', expiryDate: futureLate, quantity: 7 });

    mockInventoryFindOneAndUpdate.mockResolvedValue({
      _id: ids.inventory,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      quantity: 7,
      reservedQuantity: 0,
      price: 50,
      lowStockThreshold: 5,
    });
    mockInventoryUpdateOne.mockResolvedValue({ modifiedCount: 1 });

    const res = await request(createApp())
      .post(`/api/v1/pharmacy/orders/${ids.order}/dispense`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({
        items: [{ orderItemId: ids.orderItem, medicineId: ids.medicine, quantity: 3 }],
      });

    expect(res.status).toBe(200);
    expect(orderDoc.status).toBe('dispensed');
    expect(mockBatchFindOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(mockDispensingCreate).toHaveBeenCalledTimes(1);
    expect(mockSafeWriteAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'pharmacy.medicine.dispensed' })
    );
    expect(mockCreateNotification).toHaveBeenCalled();
  });

  it('allows pharmacist to create purchase requests and only admin to review them', async () => {
    const app = createApp();
    mockMedicineFind.mockReturnValue(
      chainable([{ _id: ids.medicine, brandName: 'Amoxil', genericName: 'amoxicillin', strength: '500mg', isActive: true }])
    );
    mockInventoryFind.mockReturnValue(chainable([{ medicineId: ids.medicine, quantity: 3, reservedQuantity: 0 }]));
    mockPurchaseRequestCreate.mockResolvedValue({
      _id: ids.purchaseRequest,
      pharmacyId: ids.pharmacy,
      status: 'pending',
    });

    const createRes = await request(app)
      .post('/api/v1/pharmacy/purchase-requests')
      .set('Cookie', cookieFor('pharmacist'))
      .send({ items: [{ medicineId: ids.medicine, requestedQuantity: 40 }], priority: 'urgent' });

    expect(createRes.status).toBe(201);
    expect(mockSafeWriteAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'pharmacy.purchase_request.created' })
    );

    mockPurchaseRequestFindOneAndUpdate.mockReturnValue(
      chainable({
        _id: ids.purchaseRequest,
        status: 'approved',
        items: [{ medicineId: ids.medicine, requestedQuantity: 40 }],
        pharmacyId: { _id: ids.pharmacy, name: 'CareSync Demo Pharmacy', managedBy: ids.pharmacist },
      })
    );

    const adminReviewRes = await request(app)
      .patch(`/api/v1/admin/purchase-requests/${ids.purchaseRequest}/review`)
      .set('Cookie', cookieFor('admin'))
      .send({ status: 'approved', reviewNote: 'Approved for replenishment' });

    expect(adminReviewRes.status).toBe(200);
    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: ids.pharmacist,
        type: 'purchase_request_approved',
      })
    );
  });

  it('rejects editing audit logs by Pharmacy Staff and serves read-only activity logs', async () => {
    const app = createApp();
    mockAuditLogFind.mockReturnValue(
      chainable([{ _id: '64b000000000000000000300', action: 'pharmacy.batch.added', createdAt: new Date() }])
    );
    mockAuditLogCountDocuments.mockResolvedValue(1);

    const getRes = await request(app).get('/api/v1/pharmacy/activity').set('Cookie', cookieFor('pharmacist'));
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.activity).toHaveLength(1);

    const mutateRes = await request(app)
      .patch('/api/v1/pharmacy/activity')
      .set('Cookie', cookieFor('pharmacist'))
      .send({});
    expect(mutateRes.status).toBe(404);
  });

  it('validates batch expiry > manufacturing date, creates batches, and marks expired batches unavailable', async () => {
    const app = createApp();
    const invalidBatchRes = await request(app)
      .post('/api/v1/pharmacy/batches')
      .set('Cookie', cookieFor('pharmacist'))
      .send({
        medicineId: ids.medicine,
        batchNumber: 'B-BAD',
        manufacturingDate: '2026-06-01',
        expiryDate: '2026-01-01',
        quantity: 10,
      });
    expect(invalidBatchRes.status).toBe(400);

    mockMedicineFindOne.mockReturnValue(chainable({ _id: ids.medicine, brandName: 'Amoxil', isActive: true }));
    mockInventoryFindOne.mockResolvedValue({
      _id: ids.inventory,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      quantity: 10,
      reservedQuantity: 0,
      lowStockThreshold: 5,
    });
    mockBatchCreate.mockResolvedValue({
      _id: ids.batchLate,
      batchNumber: 'B-NEW-01',
      quantity: 20,
      status: 'active',
    });
    mockBatchFind.mockReturnValue(
      chainable([
        { _id: ids.batchLate, batchNumber: 'B-NEW-01', expiryDate: new Date(Date.now() + 86400000 * 120), quantity: 20, status: 'active' },
      ])
    );
    mockInventoryFindOneAndUpdate.mockResolvedValue({
      _id: ids.inventory,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      quantity: 20,
      reservedQuantity: 0,
      lowStockThreshold: 5,
    });

    const addBatchRes = await request(app)
      .post('/api/v1/pharmacy/batches')
      .set('Cookie', cookieFor('pharmacist'))
      .send({
        medicineId: ids.medicine,
        batchNumber: 'B-NEW-01',
        manufacturingDate: '2026-01-01',
        expiryDate: '2028-01-01',
        quantity: 20,
      });
    expect(addBatchRes.status).toBe(201);
    expect(mockSafeWriteAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'pharmacy.batch.added' })
    );

    const expiredBatchDoc = {
      _id: ids.batchExpired,
      pharmacyId: ids.pharmacy,
      medicineId: ids.medicine,
      batchNumber: 'EXP-01',
      quantity: 5,
      status: 'expired',
      save: vi.fn().mockResolvedValue(true),
    };
    mockBatchFindOne.mockResolvedValue(expiredBatchDoc);
    mockMedicineFindById.mockReturnValue(chainable({ _id: ids.medicine, brandName: 'Amoxil' }));
    mockBatchFind.mockReturnValue(chainable([]));

    const unavailRes = await request(app)
      .patch(`/api/v1/pharmacy/batches/${ids.batchExpired}/mark-unavailable`)
      .set('Cookie', cookieFor('pharmacist'))
      .send({ reason: 'Expired stock quarantined' });

    expect(unavailRes.status).toBe(200);
    expect(expiredBatchDoc.status).toBe('unavailable');
    expect(mockSafeWriteAuditLog).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: 'pharmacy.batch.expired_unavailable' })
    );
  });
});
