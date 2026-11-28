import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  patient: '64b000000000000000000101',
  otherPatient: '64b000000000000000000102',
  doctor: '64b000000000000000000103',
  provider: '64b000000000000000000104',
  appointment: '64b000000000000000000105',
};

const {
  mockUserFindById,
  mockAppointmentFind,
  mockAppointmentCountDocuments,
  mockAppointmentFindById,
} = vi.hoisted(() => ({
  mockUserFindById: vi.fn(),
  mockAppointmentFind: vi.fn(),
  mockAppointmentCountDocuments: vi.fn(),
  mockAppointmentFindById: vi.fn(),
}));

vi.mock('../models/User.js', () => ({
  User: {
    findById: mockUserFindById,
    findOne: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  },
}));

vi.mock('../models/Appointment.js', () => ({
  Appointment: {
    find: mockAppointmentFind,
    countDocuments: mockAppointmentCountDocuments,
    findById: mockAppointmentFindById,
  },
}));

vi.mock('../models/DoctorSlot.js', () => ({ DoctorSlot: {} }));
vi.mock('../models/DoctorProfile.js', () => ({ DoctorProfile: {} }));
vi.mock('../models/Provider.js', () => ({ Provider: {} }));
vi.mock('../models/Prescription.js', () => ({ Prescription: {} }));
vi.mock('../models/LabBooking.js', () => ({ LabBooking: {} }));
vi.mock('../models/LabReport.js', () => ({ LabReport: {} }));
vi.mock('../models/Inventory.js', () => ({ Inventory: {} }));
vi.mock('../models/Reservation.js', () => ({ Reservation: {} }));
vi.mock('../services/consentService.js', () => ({ findActiveConsent: vi.fn().mockResolvedValue(null) }));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: vi.fn().mockResolvedValue(undefined) }));

import adminRoutes from './adminRoutes.js';
import appointmentRoutes from './appointmentRoutes.js';
import authRoutes from './authRoutes.js';
import inventoryRoutes from './inventoryRoutes.js';
import labBookingRoutes from './labBookingRoutes.js';
import prescriptionRoutes from './prescriptionRoutes.js';
import reservationRoutes from './reservationRoutes.js';
import { errorHandler } from '../middleware/errorHandler.js';

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/admin', adminRoutes);
  app.use('/api/v1/appointments', appointmentRoutes);
  app.use('/api/v1/prescriptions', prescriptionRoutes);
  app.use('/api/v1/lab-bookings', labBookingRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/reservations', reservationRoutes);
  app.use(errorHandler);
  return app;
}

function authCookie(userId, role) {
  const token = signAccessToken({ id: userId, role, email: `${role}@caresync.test` });
  return `accessToken=${token}`;
}

describe('patient portal permissions and privacy', () => {
  let app;

  beforeEach(() => {
    vi.clearAllMocks();
    app = createTestApp();
    const defaultPatient = {
      _id: ids.patient,
      role: 'patient',
      isActive: true,
      email: 'patient@caresync.test',
    };
    mockUserFindById.mockReturnValue({
      select: vi.fn().mockResolvedValue(defaultPatient),
      then: (resolve) => resolve(defaultPatient),
    });
  });

  it('blocks patient access to admin, doctor, lab staff, and pharmacy staff endpoints', async () => {
    const cookie = authCookie(ids.patient, 'patient');

    const [adminRes, doctorSchedRes, rxCreateRes, labQueueRes, invRes, resRespondRes] = await Promise.all([
      request(app).get('/api/v1/admin/analytics').set('Cookie', cookie),
      request(app).get('/api/v1/appointments/doctor-schedule').set('Cookie', cookie),
      request(app)
        .post('/api/v1/prescriptions')
        .set('Cookie', cookie)
        .send({ appointmentId: ids.appointment, diagnosis: 'Test', medicines: [] }),
      request(app).get('/api/v1/lab-bookings/lab-queue').set('Cookie', cookie),
      request(app).get('/api/v1/inventory/pharmacy').set('Cookie', cookie),
      request(app)
        .patch(`/api/v1/reservations/${ids.appointment}/respond`)
        .set('Cookie', cookie)
        .send({ status: 'confirmed' }),
    ]);

    expect(adminRes.status).toBe(403);
    expect(doctorSchedRes.status).toBe(403);
    expect(rxCreateRes.status).toBe(403);
    expect(labQueueRes.status).toBe(403);
    expect(invRes.status).toBe(403);
    expect(resRespondRes.status).toBe(403);
  });

  it('prevents a patient from marking their own appointment as completed', async () => {
    const cookie = authCookie(ids.patient, 'patient');
    const res = await request(app)
      .patch(`/api/v1/appointments/${ids.appointment}/status`)
      .set('Cookie', cookie)
      .send({ status: 'completed' });

    expect(res.status).toBe(403);
  });

  it('prevents a patient from viewing another patient’s appointment (IDOR protection)', async () => {
    const cookie = authCookie(ids.patient, 'patient');
    const chain = {
      populate: vi.fn().mockReturnThis(),
      then: (resolve) =>
        resolve({
          _id: ids.appointment,
          patientId: { _id: ids.otherPatient },
          doctorId: { _id: ids.doctor },
          providerId: { _id: ids.provider },
          status: 'booked',
        }),
    };
    mockAppointmentFindById.mockReturnValue(chain);

    const res = await request(app)
      .get(`/api/v1/appointments/${ids.appointment}`)
      .set('Cookie', cookie);

    expect(res.status).toBe(403);
  });

  it('scopes /appointments/my to authenticated patientId and applies status/search/date filters', async () => {
    const cookie = authCookie(ids.patient, 'patient');
    const chain = {
      populate: vi.fn().mockReturnThis(),
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    };
    mockAppointmentFind.mockReturnValue(chain);
    mockAppointmentCountDocuments.mockResolvedValue(0);

    const res = await request(app)
      .get('/api/v1/appointments/my')
      .query({ status: 'confirmed', q: 'Mehta', from: '2026-01-01', to: '2026-12-31', patientId: ids.otherPatient })
      .set('Cookie', cookie);

    expect(res.status).toBe(200);
    expect(mockAppointmentFind).toHaveBeenCalledTimes(1);
    const filterUsed = mockAppointmentFind.mock.calls[0][0];
    expect(filterUsed.patientId).toBe(ids.patient);
    expect(filterUsed.status).toBe('confirmed');
    expect(filterUsed.$or).toBeDefined();
    expect(filterUsed['bookingDetails.slotStartTime']).toBeDefined();
  });

  it('strips/ignores privileged fields on profile update and only saves permitted fields', async () => {
    const cookie = authCookie(ids.patient, 'patient');
    const fakeUser = {
      _id: ids.patient,
      firstName: 'Aarav',
      lastName: 'Sharma',
      phone: '9999999999',
      role: 'patient',
      isActive: true,
      isVerified: false,
      save: vi.fn().mockResolvedValue(true),
    };
    mockUserFindById.mockReturnValue({
      select: vi.fn().mockResolvedValue(fakeUser),
      then: (resolve) => resolve(fakeUser),
    });

    const res = await request(app)
      .patch('/api/v1/auth/profile')
      .set('Cookie', cookie)
      .send({
        firstName: 'Aarav',
        city: 'Pune',
        role: 'admin',
        isVerified: true,
      });

    expect(res.status).toBe(200);
    expect(fakeUser.city).toBe('Pune');
    expect(fakeUser.role).toBe('patient');
    expect(fakeUser.isVerified).toBe(false);
    expect(fakeUser.save).toHaveBeenCalledTimes(1);
  });
});
