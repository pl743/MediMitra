import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  patient: '64b000000000000000000101',
  staff: '64b000000000000000000102',
  admin: '64b000000000000000000103',
  booking: '64b000000000000000000104',
  lab: '64b000000000000000000105',
};

const {
  mockProviderExists,
  mockBookingFindById,
  mockBookingFindOneAndUpdate,
  mockUserFindById,
  mockWriteAuditLog,
  mockCreateNotification,
  mockQueueLabBookingStatusEmail,
  mockAddJourneyEvent,
} = vi.hoisted(() => ({
  mockProviderExists: vi.fn(),
  mockBookingFindById: vi.fn(),
  mockBookingFindOneAndUpdate: vi.fn(),
  mockUserFindById: vi.fn(),
  mockWriteAuditLog: vi.fn(),
  mockCreateNotification: vi.fn(),
  mockQueueLabBookingStatusEmail: vi.fn(),
  mockAddJourneyEvent: vi.fn(),
}));

vi.mock('../models/Provider.js', () => ({
  Provider: {
    exists: mockProviderExists,
  },
}));
vi.mock('../models/LabBooking.js', () => ({
  LabBooking: {
    findById: mockBookingFindById,
    findOneAndUpdate: mockBookingFindOneAndUpdate,
  },
}));
vi.mock('../models/User.js', () => ({
  User: {
    findById: mockUserFindById,
  },
}));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: mockWriteAuditLog }));
vi.mock('../services/notificationService.js', () => ({ createNotification: mockCreateNotification }));
vi.mock('../services/emailNotificationService.js', () => ({
  queueLabBookingStatusEmail: mockQueueLabBookingStatusEmail,
}));
vi.mock('../services/careJourneyService.js', () => ({ addJourneyEvent: mockAddJourneyEvent }));

import labBookingRoutes from './labBookingRoutes.js';
import reportRoutes from './reportRoutes.js';

function authCookie(role) {
  const id = role === 'patient' ? ids.patient : role === 'admin' ? ids.admin : ids.staff;
  return `accessToken=${signAccessToken({ id, role, email: `${role}@caresync.test` })}`;
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/lab-bookings', labBookingRoutes);
  app.use('/api/reports', reportRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  });
  return app;
}

describe('laboratory staff workflow permissions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) => ({
      select: vi.fn().mockResolvedValue({
        _id: id,
        role: id === ids.patient ? 'patient' : id === ids.admin ? 'admin' : 'lab_staff',
        email: 'staff@caresync.test',
        isActive: true,
      }),
    }));
    mockProviderExists.mockResolvedValue(false);
    mockBookingFindById.mockResolvedValue({
      _id: ids.booking,
      labId: ids.lab,
      patientId: ids.patient,
      status: 'requested',
      updatedAt: new Date(),
    });
    mockWriteAuditLog.mockResolvedValue({});
    mockCreateNotification.mockResolvedValue({});
    mockQueueLabBookingStatusEmail.mockResolvedValue(true);
    mockAddJourneyEvent.mockResolvedValue({});
  });

  it('rejects patient access to laboratory workflow mutations before resource lookup', async () => {
    const response = await request(createApp())
      .patch(`/api/lab-bookings/${ids.booking}/decision`)
      .set('Cookie', authCookie('patient'))
      .send({ status: 'confirmed' });

    expect(response.status).toBe(403);
    expect(mockBookingFindById).not.toHaveBeenCalled();
    expect(mockProviderExists).not.toHaveBeenCalled();
  });

  it('prevents staff from accepting a booking for an unassigned laboratory', async () => {
    const response = await request(createApp())
      .patch(`/api/lab-bookings/${ids.booking}/decision`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ status: 'confirmed' });

    expect(response.status).toBe(404);
    expect(mockBookingFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockWriteAuditLog).not.toHaveBeenCalled();
  });

  it('requires a rejection reason before the workflow controller is reached', async () => {
    const response = await request(createApp())
      .patch(`/api/lab-bookings/${ids.booking}/decision`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ status: 'rejected' });

    expect(response.status).toBe(400);
    expect(mockBookingFindById).not.toHaveBeenCalled();
  });

  it('removes the legacy administrator report verification endpoint', async () => {
    const response = await request(createApp())
      .patch(`/api/reports/${ids.booking}/verification`)
      .set('Cookie', authCookie('lab_staff'))
      .send({ status: 'approved' });

    expect(response.status).toBe(404);
    expect(mockWriteAuditLog).not.toHaveBeenCalled();
  });
});
