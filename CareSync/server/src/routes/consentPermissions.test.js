import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  patient: '64b000000000000000000001',
  doctor: '64b000000000000000000002',
  otherDoctor: '64b000000000000000000003',
  appointment: '64b000000000000000000004',
  report: '64b000000000000000000005',
  booking: '64b000000000000000000006',
  consent: '64b000000000000000000007',
};

const reportFilename = '01234567-89ab-cdef-0123-456789abcdef.pdf';
const reportContent = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reportDirectory = path.isAbsolute(env.REPORT_STORAGE_DIR)
  ? env.REPORT_STORAGE_DIR
  : path.resolve(serverRoot, env.REPORT_STORAGE_DIR);
const reportPath = path.join(reportDirectory, reportFilename);

const {
  mockConsentFind,
  mockConsentFindOne,
  mockConsentCreate,
  mockConsentFindOneAndUpdate,
  mockAppointmentFindOne,
  mockAppointmentFindById,
  mockReportFindOne,
  mockReportFindById,
  mockBookingExists,
  mockBookingFindOne,
  mockBookingFindById,
  mockUserFindById,
  mockUserFindOne,
  mockWriteAuditLog,
  mockCreateNotification,
} = vi.hoisted(() => ({
  mockConsentFind: vi.fn(),
  mockConsentFindOne: vi.fn(),
  mockConsentCreate: vi.fn(),
  mockConsentFindOneAndUpdate: vi.fn(),
  mockAppointmentFindOne: vi.fn(),
  mockAppointmentFindById: vi.fn(),
  mockReportFindOne: vi.fn(),
  mockReportFindById: vi.fn(),
  mockBookingExists: vi.fn(),
  mockBookingFindOne: vi.fn(),
  mockBookingFindById: vi.fn(),
  mockUserFindById: vi.fn(),
  mockUserFindOne: vi.fn(),
  mockWriteAuditLog: vi.fn(),
  mockCreateNotification: vi.fn(),
}));

vi.mock('../models/ConsentRecord.js', () => ({
  ConsentRecord: {
    find: mockConsentFind,
    findOne: mockConsentFindOne,
    create: mockConsentCreate,
    findOneAndUpdate: mockConsentFindOneAndUpdate,
  },
}));
vi.mock('../models/Appointment.js', () => ({
  Appointment: {
    findOne: mockAppointmentFindOne,
    findById: mockAppointmentFindById,
  },
}));
vi.mock('../models/LabReport.js', () => ({
  LabReport: {
    findOne: mockReportFindOne,
    findById: mockReportFindById,
  },
}));
vi.mock('../models/LabBooking.js', () => ({
  LabBooking: {
    exists: mockBookingExists,
    findOne: mockBookingFindOne,
    findById: mockBookingFindById,
  },
}));
vi.mock('../models/User.js', () => ({
  User: {
    findById: mockUserFindById,
    findOne: mockUserFindOne,
  },
}));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: mockWriteAuditLog }));
vi.mock('../services/notificationService.js', () => ({ createNotification: mockCreateNotification }));

import appointmentRoutes from './appointmentRoutes.js';
import consentRoutes from './consentRoutes.js';
import reportRoutes from './reportRoutes.js';

function query(value) {
  const result = Promise.resolve(value);
  const chain = {
    select: vi.fn(() => chain),
    populate: vi.fn(() => chain),
    sort: vi.fn(() => chain),
    lean: vi.fn(() => result),
    then: (resolve, reject) => result.then(resolve, reject),
  };
  return chain;
}

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/consents', consentRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/reports', reportRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  });
  return app;
}

function authCookie(id, role) {
  return `accessToken=${signAccessToken({ id, role, email: `${role}@example.test` })}`;
}

const patientUser = { _id: ids.patient, role: 'patient', firstName: 'Pat', lastName: 'Example', isActive: true };
const doctorUser = { _id: ids.doctor, role: 'doctor', firstName: 'Dana', lastName: 'Doctor', isActive: true };
const otherDoctorUser = { _id: ids.otherDoctor, role: 'doctor', isActive: true };
const appointment = {
  _id: ids.appointment,
  patientId: { _id: ids.patient },
  doctorId: { _id: ids.otherDoctor },
  status: 'completed',
  bookingDetails: { slotStartTime: new Date('2026-10-01T10:00:00Z') },
  reasonForVisit: 'Follow-up',
};
const report = {
  _id: ids.report,
  patientId: ids.patient,
  labBookingId: ids.booking,
  originalFilename: 'blood-count.pdf',
  storedFilename: reportFilename,
  mimeType: 'application/pdf',
  fileSize: reportContent.length,
  status: 'published',
};

describe('patient record consent permissions', () => {
  beforeAll(async () => {
    await mkdir(reportDirectory, { recursive: true });
    await writeFile(reportPath, reportContent);
  });

  afterAll(async () => {
    await unlink(reportPath).catch(() => {});
  });

  beforeEach(() => {
    vi.clearAllMocks();
    const userMap = {
      [ids.patient]: patientUser,
      [ids.doctor]: doctorUser,
      [ids.otherDoctor]: otherDoctorUser,
    };
    mockUserFindById.mockImplementation((id) => query(userMap[String(id)] || null));
    mockUserFindOne.mockResolvedValue(doctorUser);
    mockConsentFind.mockImplementation(() => query([]));
    mockConsentFindOne.mockResolvedValue(null);
    mockConsentCreate.mockResolvedValue({ _id: ids.consent, recipientId: ids.doctor });
    mockConsentFindOneAndUpdate.mockResolvedValue({ _id: ids.consent, isRevoked: true });
    mockAppointmentFindOne.mockImplementation(() => query({ _id: ids.appointment }));
    mockAppointmentFindById.mockImplementation(() => query(appointment));
    mockReportFindOne.mockImplementation(() => query({ ...report }));
    mockReportFindById.mockImplementation(() => query({ ...report }));
    mockBookingExists.mockResolvedValue(true);
    mockBookingFindOne.mockImplementation(() => query({ status: 'report_ready' }));
    mockBookingFindById.mockImplementation(() => query({ status: 'report_ready' }));
    mockWriteAuditLog.mockResolvedValue({});
    mockCreateNotification.mockResolvedValue({});
  });

  it('lets a patient grant consent for one of their published reports and notifies the recipient doctor', async () => {
    const response = await request(createApp())
      .post('/api/consents')
      .set('Cookie', authCookie(ids.patient, 'patient'))
      .send({
        recipientId: ids.doctor,
        recordType: 'LabReport',
        recordId: ids.report,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

    expect(response.status).toBe(201);
    expect(mockConsentCreate).toHaveBeenCalledWith(expect.objectContaining({
      patientId: ids.patient,
      recipientId: ids.doctor,
      recordType: 'LabReport',
      recordId: ids.report,
    }));
    expect(mockBookingExists).toHaveBeenCalledWith(expect.objectContaining({
      patientId: ids.patient,
      reportId: ids.report,
      status: 'report_ready',
    }));
    expect(mockCreateNotification).toHaveBeenCalledWith(expect.objectContaining({
      userId: ids.doctor,
      type: 'general',
    }));
  });

  it('does not allow consent to be granted for an unpublished report', async () => {
    mockBookingExists.mockResolvedValue(false);

    const response = await request(createApp())
      .post('/api/consents')
      .set('Cookie', authCookie(ids.patient, 'patient'))
      .send({
        recipientId: ids.doctor,
        recordType: 'LabReport',
        recordId: ids.report,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

    expect(response.status).toBe(409);
    expect(mockConsentCreate).not.toHaveBeenCalled();
  });

  it('does not allow consent to be granted for a report draft', async () => {
    mockReportFindOne.mockImplementation(() => query({ ...report, status: 'draft' }));

    const response = await request(createApp())
      .post('/api/consents')
      .set('Cookie', authCookie(ids.patient, 'patient'))
      .send({
        recipientId: ids.doctor,
        recordType: 'LabReport',
        recordId: ids.report,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      });

    expect(response.status).toBe(409);
    expect(mockBookingExists).not.toHaveBeenCalled();
    expect(mockConsentCreate).not.toHaveBeenCalled();
  });

  it('returns shared record details only to the intended doctor and hides inactive record details', async () => {
    const now = Date.now();
    mockConsentFind.mockImplementation(() => query([
      {
        _id: ids.consent,
        patientId: ids.patient,
        recipientId: ids.doctor,
        recordType: 'Appointment',
        recordId: ids.appointment,
        createdAt: new Date(now - 10_000),
        expiresAt: new Date(now + 60_000),
      },
      {
        _id: '64b000000000000000000008',
        patientId: ids.patient,
        recordType: 'LabReport',
        recordId: ids.report,
        createdAt: new Date(now - 20_000),
        expiresAt: new Date(now - 1_000),
      },
      {
        _id: '64b000000000000000000009',
        patientId: ids.patient,
        recordType: 'LabReport',
        recordId: ids.report,
        isRevoked: true,
        createdAt: new Date(now - 30_000),
        expiresAt: new Date(now + 60_000),
      },
      {
        _id: '64b000000000000000000010',
        patientId: ids.patient,
        recordType: 'LabReport',
        recordId: ids.report,
        createdAt: new Date(now - 40_000),
        expiresAt: new Date(now + 60_000),
      },
    ]));
    mockBookingFindOne.mockImplementation(() => query({ status: 'processing' }));

    const response = await request(createApp())
      .get('/api/consents/shared')
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(200);
    const records = response.body.data.records;
    expect(records[0]).toMatchObject({
      recordId: ids.appointment,
      patientName: 'Pat Example',
      recordName: 'Appointment record',
      status: 'active',
    });
    expect(records[1]).toMatchObject({ status: 'expired' });
    expect(records[2]).toMatchObject({ status: 'revoked' });
    expect(records[3]).toMatchObject({ status: 'unpublished' });
    expect(records[1]).not.toHaveProperty('recordId');
    expect(records[1]).not.toHaveProperty('patientName');
    expect(records[3]).not.toHaveProperty('recordId');
    expect(records[3]).not.toHaveProperty('patientName');
  });

  it('does not expose the doctor-only shared-record list to a patient', async () => {
    const response = await request(createApp())
      .get('/api/consents/shared')
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(response.status).toBe(403);
    expect(mockConsentFind).not.toHaveBeenCalled();
  });

  it('rejects direct appointment access without active consent and binds consent to the patient and doctor', async () => {
    const response = await request(createApp())
      .get(`/api/appointments/${ids.appointment}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
    expect(mockConsentFindOne).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'Appointment',
      recordId: ids.appointment,
      isRevoked: false,
      expiresAt: { $gt: expect.any(Date) },
    }));
  });

  it('denies access when a matching patient consent has expired', async () => {
    const storedConsent = {
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'Appointment',
      recordId: ids.appointment,
      isRevoked: false,
      expiresAt: new Date(Date.now() - 1_000),
    };
    mockConsentFindOne.mockImplementation((filter) => Promise.resolve(
      storedConsent.recipientId === filter.recipientId
      && storedConsent.patientId === filter.patientId
      && storedConsent.recordType === filter.recordType
      && storedConsent.recordId === filter.recordId
      && !storedConsent.isRevoked
      && storedConsent.expiresAt > filter.expiresAt.$gt
        ? storedConsent
        : null
    ));

    const response = await request(createApp())
      .get(`/api/appointments/${ids.appointment}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
  });

  it('denies access when a matching patient consent has been revoked', async () => {
    const storedConsent = {
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'Appointment',
      recordId: ids.appointment,
      isRevoked: true,
      expiresAt: new Date(Date.now() + 60_000),
    };
    mockConsentFindOne.mockImplementation((filter) => Promise.resolve(
      storedConsent.recipientId === filter.recipientId
      && storedConsent.patientId === filter.patientId
      && storedConsent.recordType === filter.recordType
      && storedConsent.recordId === filter.recordId
      && !storedConsent.isRevoked
      && storedConsent.expiresAt > filter.expiresAt.$gt
        ? storedConsent
        : null
    ));

    const response = await request(createApp())
      .get(`/api/appointments/${ids.appointment}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
  });

  it('rejects a changed appointment ID even when consent exists for a different record', async () => {
    const otherAppointmentId = '64b000000000000000000011';
    mockAppointmentFindById.mockImplementation(() => query({
      ...appointment,
      _id: otherAppointmentId,
      patientId: { _id: '64b000000000000000000012' },
    }));
    mockConsentFindOne.mockImplementation((filter) => (
      Promise.resolve(filter.recordId === ids.appointment ? { _id: ids.consent } : null)
    ));

    const response = await request(createApp())
      .get(`/api/appointments/${otherAppointmentId}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
    expect(mockConsentFindOne).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: ids.doctor,
      recordId: otherAppointmentId,
    }));
  });

  it('allows the recipient doctor to view an appointment only with an active patient-specific consent', async () => {
    mockConsentFindOne.mockResolvedValue({ _id: ids.consent });

    const response = await request(createApp())
      .get(`/api/appointments/${ids.appointment}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(200);
    expect(response.body.data.appointment._id).toBe(ids.appointment);
    expect(mockConsentFindOne).toHaveBeenCalledWith(expect.objectContaining({ patientId: ids.patient }));
  });

  it('denies a doctor report preview without active, published, record-specific consent', async () => {
    const response = await request(createApp())
      .get(`/api/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
    expect(mockConsentFindOne).toHaveBeenCalledWith(expect.objectContaining({
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'LabReport',
      recordId: ids.report,
      isRevoked: false,
      expiresAt: { $gt: expect.any(Date) },
    }));
  });

  it('allows the intended doctor to preview a published report while consent is active', async () => {
    mockConsentFindOne.mockResolvedValue({ _id: ids.consent });

    const response = await request(createApp())
      .get(`/api/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(200);
    expect(response.headers['content-disposition']).toContain('inline');
    expect(response.headers['content-disposition']).toContain(ids.report);
  });

  it('does not use consent to bypass unpublished report status', async () => {
    mockBookingFindOne.mockImplementation(() => query({ status: 'processing' }));
    mockConsentFindOne.mockResolvedValue({ _id: ids.consent });

    const response = await request(createApp())
      .get(`/api/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
    expect(mockConsentFindOne).not.toHaveBeenCalled();
  });

  it('allows patients to revoke only their own consent', async () => {
    const response = await request(createApp())
      .patch(`/api/consents/${ids.consent}/revoke`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(response.status).toBe(200);
    expect(mockConsentFindOneAndUpdate).toHaveBeenCalledWith(
      { _id: ids.consent, patientId: ids.patient, isRevoked: false },
      expect.any(Object),
      expect.any(Object)
    );

    const accessResponse = await request(createApp())
      .get(`/api/appointments/${ids.appointment}`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));
    expect(accessResponse.status).toBe(403);
  });
});
