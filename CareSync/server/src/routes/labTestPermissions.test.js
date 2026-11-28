import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  admin: '64b000000000000000000001',
  staff: '64b000000000000000000002',
  ownLab: '64b000000000000000000003',
  otherLab: '64b000000000000000000004',
  test: '64b000000000000000000005',
};

const { mockProviderFindOne, mockTestCreate, mockTestUpdate, mockUserFindById } = vi.hoisted(() => ({
  mockProviderFindOne: vi.fn(),
  mockTestCreate: vi.fn(),
  mockTestUpdate: vi.fn(),
  mockUserFindById: vi.fn(),
}));

vi.mock('../models/Provider.js', () => ({
  Provider: { findOne: mockProviderFindOne },
}));
vi.mock('../models/TestCatalog.js', () => ({
  TestCatalog: {
    create: mockTestCreate,
    findOneAndUpdate: mockTestUpdate,
  },
}));
vi.mock('../models/User.js', () => ({
  User: { findById: mockUserFindById },
}));

import labRoutes from './labRoutes.js';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/labs', labRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  });
  return app;
}

function authCookie(role) {
  const id = role === 'admin' ? ids.admin : ids.staff;
  return `accessToken=${signAccessToken({ id, role, email: `${role}@example.test` })}`;
}

describe('lab test catalog permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) => ({
      select: vi.fn().mockResolvedValue({
        _id: id,
        role: id === ids.admin ? 'admin' : 'lab_staff',
        email: 'test@example.test',
        isActive: true,
      }),
    }));
    mockProviderFindOne.mockImplementation(({ _id, managedBy }) => ({
      select: () => ({
        lean: async () => (_id === ids.ownLab && managedBy === ids.staff ? { _id } : null),
      }),
    }));
    mockTestCreate.mockResolvedValue({ _id: ids.test, name: 'CBC', labId: ids.ownLab });
    mockTestUpdate.mockResolvedValue({ _id: ids.test, name: 'CBC' });
  });

  it('rejects Admin direct writes to the Lab Staff test-management endpoint', async () => {
    const response = await request(createApp())
      .post(`/api/labs/my/${ids.ownLab}/tests`)
      .set('Cookie', authCookie('admin'))
      .send({ name: 'CBC', category: 'blood' });

    expect(response.status).toBe(403);
    expect(mockTestCreate).not.toHaveBeenCalled();
  });

  it('rejects Admin direct updates to the Lab Staff test-management endpoint', async () => {
    const response = await request(createApp())
      .put(`/api/labs/my/${ids.ownLab}/tests/${ids.test}`)
      .set('Cookie', authCookie('admin'))
      .send({ name: 'CBC Plus' });

    expect(response.status).toBe(403);
    expect(mockTestUpdate).not.toHaveBeenCalled();
  });

  it('allows assigned Lab Staff to create a test with server-derived lab ownership', async () => {
    const response = await request(createApp())
      .post(`/api/labs/my/${ids.ownLab}/tests`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ name: 'CBC', category: 'blood' });

    expect(response.status).toBe(201);
    expect(mockTestCreate).toHaveBeenCalledWith(expect.objectContaining({
      name: 'CBC',
      labId: ids.ownLab,
      createdBy: ids.staff,
    }));
  });

  it('rejects a Lab Staff user attempting to write to another laboratory', async () => {
    const response = await request(createApp())
      .post(`/api/labs/my/${ids.otherLab}/tests`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ name: 'CBC', category: 'blood' });

    expect(response.status).toBe(404);
    expect(mockTestCreate).not.toHaveBeenCalled();
  });

  it('allows assigned staff to edit their test using a lab-scoped update query', async () => {
    const response = await request(createApp())
      .put(`/api/labs/my/${ids.ownLab}/tests/${ids.test}`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ name: 'CBC Plus' });

    expect(response.status).toBe(200);
    expect(mockTestUpdate).toHaveBeenCalledWith(
      { _id: ids.test, labId: ids.ownLab },
      { $set: { name: 'CBC Plus' } },
      { new: true, runValidators: true }
    );
  });

  it('does not allow staff to edit a test owned by a different lab', async () => {
    mockTestUpdate.mockResolvedValue(null);

    const response = await request(createApp())
      .put(`/api/labs/my/${ids.ownLab}/tests/${ids.test}`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ name: 'CBC Plus' });

    expect(response.status).toBe(404);
  });

  it('rejects price or ownership fields instead of accepting them from the client', async () => {
    const response = await request(createApp())
      .post(`/api/labs/my/${ids.ownLab}/tests`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ name: 'CBC', category: 'blood', price: 1, labId: ids.otherLab });

    expect(response.status).toBe(400);
    expect(mockTestCreate).not.toHaveBeenCalled();
  });

  it('rejects Admin access to the former global catalog write endpoint', async () => {
    const response = await request(createApp())
      .post('/api/labs/tests')
      .set('Cookie', authCookie('admin'))
      .send({ name: 'CBC', category: 'blood' });

    expect(response.status).toBe(404);
    expect(mockTestCreate).not.toHaveBeenCalled();
  });

  it('rejects Admin updates through the former global catalog endpoint', async () => {
    const response = await request(createApp())
      .put(`/api/labs/tests/${ids.test}`)
      .set('Cookie', authCookie('admin'))
      .send({ name: 'CBC Plus' });

    expect(response.status).toBe(404);
    expect(mockTestUpdate).not.toHaveBeenCalled();
  });
});
