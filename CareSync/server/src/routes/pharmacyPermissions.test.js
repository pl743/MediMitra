import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  admin: '64b000000000000000000001',
  staff: '64b000000000000000000002',
  ownPharmacy: '64b000000000000000000003',
  otherPharmacy: '64b000000000000000000004',
  ownMedicine: '64b000000000000000000005',
  sharedMedicine: '64b000000000000000000006',
};

const {
  mockProviderFindOne,
  mockMedicineCreate,
  mockMedicineFind,
  mockMedicineCountDocuments,
  mockMedicineFindOne,
  mockMedicineFindOneAndUpdate,
  mockInventoryCreate,
  mockInventoryFindOneAndUpdate,
  mockInventoryEventCreate,
  mockReservationFindById,
  mockUserFindById,
} = vi.hoisted(() => ({
  mockProviderFindOne: vi.fn(),
  mockMedicineCreate: vi.fn(),
  mockMedicineFind: vi.fn(),
  mockMedicineCountDocuments: vi.fn(),
  mockMedicineFindOne: vi.fn(),
  mockMedicineFindOneAndUpdate: vi.fn(),
  mockInventoryCreate: vi.fn(),
  mockInventoryFindOneAndUpdate: vi.fn(),
  mockInventoryEventCreate: vi.fn(),
  mockReservationFindById: vi.fn(),
  mockUserFindById: vi.fn(),
}));

vi.mock('../models/Provider.js', () => ({
  Provider: { findOne: mockProviderFindOne },
}));
vi.mock('../models/Medicine.js', () => ({
  Medicine: {
    create: mockMedicineCreate,
    find: mockMedicineFind,
    countDocuments: mockMedicineCountDocuments,
    findOne: mockMedicineFindOne,
    findOneAndUpdate: mockMedicineFindOneAndUpdate,
  },
}));
vi.mock('../models/Inventory.js', () => ({
  Inventory: {
    create: mockInventoryCreate,
    findOneAndUpdate: mockInventoryFindOneAndUpdate,
  },
}));
vi.mock('../models/InventoryEvent.js', () => ({
  InventoryEvent: { create: mockInventoryEventCreate },
}));
vi.mock('../models/Reservation.js', () => ({
  Reservation: { findById: mockReservationFindById },
}));
vi.mock('../models/User.js', () => ({
  User: { findById: mockUserFindById },
}));
vi.mock('../models/MedicineBatch.js', () => ({
  MedicineBatch: { create: vi.fn().mockResolvedValue({}) },
}));
vi.mock('../utils/audit.js', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
  safeWriteAuditLog: vi.fn().mockResolvedValue(undefined),
}));

import inventoryRoutes from './inventoryRoutes.js';
import medicineRoutes from './medicineRoutes.js';
import reservationRoutes from './reservationRoutes.js';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/medicines', medicineRoutes);
  app.use('/api/inventory', inventoryRoutes);
  app.use('/api/reservations', reservationRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    return res.status(error.statusCode || 500).json({ success: false, message: error.message });
  });
  return app;
}

function authCookie(role) {
  const id = role === 'admin' ? ids.admin : ids.staff;
  return `accessToken=${signAccessToken({ id, role, email: `${role}@example.test` })}`;
}

describe('pharmacy medicine and inventory permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) => ({
      select: vi.fn().mockResolvedValue({
        _id: id,
        role: id === ids.admin ? 'admin' : 'pharmacist',
        email: 'test@example.test',
        isActive: true,
      }),
    }));
    mockProviderFindOne.mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: ids.ownPharmacy }),
    });
    mockMedicineCreate.mockResolvedValue({ _id: ids.ownMedicine });
    const searchQuery = {
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      lean: vi.fn().mockResolvedValue([]),
    };
    mockMedicineFind.mockReturnValue(searchQuery);
    mockMedicineCountDocuments.mockResolvedValue(0);
    mockMedicineFindOne.mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: ids.sharedMedicine }),
    });
    mockMedicineFindOneAndUpdate.mockResolvedValue({ _id: ids.ownMedicine });
    mockInventoryCreate.mockResolvedValue({ _id: '64b000000000000000000007' });
    mockInventoryEventCreate.mockResolvedValue({});
  });

  it('rejects Admin direct medicine creation and updates', async () => {
    const app = createApp();
    const createResponse = await request(app)
      .post('/api/medicines')
      .set('Cookie', authCookie('admin'))
      .send({ brandName: 'Example', genericName: 'example', form: 'tablet' });
    const updateResponse = await request(app)
      .put(`/api/medicines/${ids.ownMedicine}`)
      .set('Cookie', authCookie('admin'))
      .send({ isActive: false });

    expect(createResponse.status).toBe(403);
    expect(updateResponse.status).toBe(403);
    expect(mockMedicineCreate).not.toHaveBeenCalled();
    expect(mockMedicineFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('creates pharmacy catalog entries using the assigned pharmacy, not a client-supplied ID', async () => {
    const response = await request(createApp())
      .post('/api/medicines')
      .set('Cookie', authCookie('pharmacist'))
      .send({
        brandName: 'Example',
        genericName: 'example',
        form: 'tablet',
        pharmacyId: ids.otherPharmacy,
      });

    expect(response.status).toBe(201);
    expect(mockMedicineCreate).toHaveBeenCalledWith(expect.objectContaining({
      brandName: 'Example',
      pharmacyId: ids.ownPharmacy,
    }));
    expect(mockMedicineCreate.mock.calls[0][0]).not.toHaveProperty('pharmacyId', ids.otherPharmacy);
  });

  it('updates only medicine entries owned by the assigned pharmacy', async () => {
    const response = await request(createApp())
      .put(`/api/medicines/${ids.ownMedicine}`)
      .set('Cookie', authCookie('pharmacist'))
      .send({ brandName: 'Updated name' });

    expect(response.status).toBe(200);
    expect(mockMedicineFindOneAndUpdate).toHaveBeenCalledWith(
      { _id: ids.ownMedicine, pharmacyId: ids.ownPharmacy },
      { $set: { brandName: 'Updated name' } },
      { new: true, runValidators: true }
    );
  });

  it('limits Pharmacy Staff catalog search to shared and assigned-pharmacy entries', async () => {
    const response = await request(createApp())
      .get('/api/medicines/search')
      .set('Cookie', authCookie('pharmacist'));

    expect(response.status).toBe(200);
    expect(mockMedicineFind).toHaveBeenCalledWith(expect.objectContaining({
      $and: [{
        $or: [
          { pharmacyId: { $exists: false } },
          { pharmacyId: ids.ownPharmacy },
        ],
      }],
    }));
  });

  it('rejects inventory writes for a pharmacy ID supplied by the client when it is not assigned', async () => {
    const response = await request(createApp())
      .post('/api/inventory')
      .set('Cookie', authCookie('pharmacist'))
      .send({
        pharmacyId: ids.otherPharmacy,
        medicineId: ids.sharedMedicine,
        quantity: 5,
        price: 2,
      });

    expect(response.status).toBe(403);
    expect(mockInventoryCreate).not.toHaveBeenCalled();
  });

  it('creates inventory under the assigned pharmacy when the request omits a pharmacy ID', async () => {
    const response = await request(createApp())
      .post('/api/inventory')
      .set('Cookie', authCookie('pharmacist'))
      .send({
        medicineId: ids.sharedMedicine,
        quantity: 5,
        price: 2,
      });

    expect(response.status).toBe(201);
    expect(mockInventoryCreate).toHaveBeenCalledWith(expect.objectContaining({
      pharmacyId: ids.ownPharmacy,
      medicineId: ids.sharedMedicine,
    }));
  });

  it('rejects inventory updates that specify a different pharmacy', async () => {
    const response = await request(createApp())
      .put('/api/inventory/64b000000000000000000007')
      .set('Cookie', authCookie('pharmacist'))
      .send({ pharmacyId: ids.otherPharmacy, quantity: 8 });

    expect(response.status).toBe(403);
    expect(mockInventoryFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects adding another pharmacy’s catalog medicine to assigned inventory', async () => {
    mockMedicineFindOne.mockReturnValue({
      select: vi.fn().mockResolvedValue({ _id: ids.ownMedicine, pharmacyId: ids.otherPharmacy }),
    });

    const response = await request(createApp())
      .post('/api/inventory')
      .set('Cookie', authCookie('pharmacist'))
      .send({
        medicineId: ids.ownMedicine,
        quantity: 5,
        price: 2,
      });

    expect(response.status).toBe(403);
    expect(mockInventoryCreate).not.toHaveBeenCalled();
  });

  it('rejects Admin direct stock writes', async () => {
    const app = createApp();
    const createResponse = await request(app)
      .post('/api/inventory')
      .set('Cookie', authCookie('admin'))
      .send({
        pharmacyId: ids.ownPharmacy,
        medicineId: ids.sharedMedicine,
        quantity: 5,
        price: 2,
      });
    const updateResponse = await request(app)
      .put('/api/inventory/64b000000000000000000007')
      .set('Cookie', authCookie('admin'))
      .send({ quantity: 8 });

    expect(createResponse.status).toBe(403);
    expect(updateResponse.status).toBe(403);
    expect(mockInventoryCreate).not.toHaveBeenCalled();
  });

  it('rejects Admin direct reservation responses', async () => {
    const response = await request(createApp())
      .patch('/api/reservations/64b000000000000000000008/respond')
      .set('Cookie', authCookie('admin'))
      .send({ status: 'confirmed' });

    expect(response.status).toBe(403);
    expect(mockReservationFindById).not.toHaveBeenCalled();
  });
});
