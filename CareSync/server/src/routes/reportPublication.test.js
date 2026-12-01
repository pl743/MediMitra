import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  patient: '64b000000000000000000301',
  staff: '64b000000000000000000302',
  otherStaff: '64b000000000000000000303',
  admin: '64b000000000000000000304',
  booking: '64b000000000000000000305',
  lab: '64b000000000000000000306',
  report: '64b000000000000000000307',
};

const {
  mockProviderExists,
  mockBookingFindById,
  mockBookingFindOne,
  mockBookingFindOneAndUpdate,
  mockBookingUpdateOne,
  mockReportFindOne,
  mockReportFindById,
  mockReportFindOneAndUpdate,
  mockReportCreate,
  mockReportDeleteOne,
  mockUserFindById,
  mockWriteAuditLog,
  mockCreateNotification,
  mockAddJourneyEvent,
  mockQueueLabBookingStatusEmail,
  mockUploadMedicalReportFile,
  mockVerifyMedicalReportFile,
  mockDeleteMedicalReportFile,
} = vi.hoisted(() => ({
  mockProviderExists: vi.fn(),
  mockBookingFindById: vi.fn(),
  mockBookingFindOne: vi.fn(),
  mockBookingFindOneAndUpdate: vi.fn(),
  mockBookingUpdateOne: vi.fn(),
  mockReportFindOne: vi.fn(),
  mockReportFindById: vi.fn(),
  mockReportFindOneAndUpdate: vi.fn(),
  mockReportCreate: vi.fn(),
  mockReportDeleteOne: vi.fn(),
  mockUserFindById: vi.fn(),
  mockWriteAuditLog: vi.fn(),
  mockCreateNotification: vi.fn(),
  mockAddJourneyEvent: vi.fn(),
  mockQueueLabBookingStatusEmail: vi.fn(),
  mockUploadMedicalReportFile: vi.fn(),
  mockVerifyMedicalReportFile: vi.fn(),
  mockDeleteMedicalReportFile: vi.fn(),
}));

vi.mock('../services/medicalReportStorage.js', () => ({
  deleteMedicalReportFile: mockDeleteMedicalReportFile,
  findMedicalReportFile: vi.fn(),
  openMedicalReportDownloadStream: vi.fn(),
  uploadMedicalReportFile: mockUploadMedicalReportFile,
  verifyMedicalReportFile: mockVerifyMedicalReportFile,
}));
vi.mock('../models/Provider.js', () => ({ Provider: { exists: mockProviderExists } }));
vi.mock('../models/LabBooking.js', () => ({
  LabBooking: {
    findById: mockBookingFindById,
    findOne: mockBookingFindOne,
    findOneAndUpdate: mockBookingFindOneAndUpdate,
    updateOne: mockBookingUpdateOne,
  },
}));
vi.mock('../models/LabReport.js', () => ({
  LabReport: {
    findOne: mockReportFindOne,
    findById: mockReportFindById,
    findOneAndUpdate: mockReportFindOneAndUpdate,
    create: mockReportCreate,
    deleteOne: mockReportDeleteOne,
  },
}));
vi.mock('../models/User.js', () => ({ User: { findById: mockUserFindById } }));
vi.mock('../services/consentService.js', () => ({ findActiveConsent: vi.fn() }));
vi.mock('../services/careJourneyService.js', () => ({ addJourneyEvent: mockAddJourneyEvent }));
vi.mock('../services/notificationService.js', () => ({ createNotification: mockCreateNotification }));
vi.mock('../services/emailNotificationService.js', () => ({
  queueLabBookingStatusEmail: mockQueueLabBookingStatusEmail,
}));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: mockWriteAuditLog }));

import reportRoutes from './reportRoutes.js';

function createApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/reports', reportRoutes);
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  });
  return app;
}

function authCookie(role) {
  const id = role === 'patient' ? ids.patient
    : role === 'admin' ? ids.admin
      : role === 'other_lab_staff' ? ids.otherStaff
        : ids.staff;
  return `accessToken=${signAccessToken({ id, role: role === 'other_lab_staff' ? 'lab_staff' : role, email: `${role}@caresync.test` })}`;
}

function reportDocument(values) {
  return {
    ...values,
    toObject: () => ({
      ...values,
      ...(values.pendingRevision ? { pendingRevision: { ...values.pendingRevision } } : {}),
      ...(Array.isArray(values.revisionHistory)
        ? { revisionHistory: values.revisionHistory.map((revision) => ({ ...revision })) }
        : {}),
    }),
  };
}

const booking = {
  _id: ids.booking,
  labId: ids.lab,
  patientId: ids.patient,
  status: 'completed',
  testResult: { status: 'submitted', value: 4.2 },
  updatedAt: new Date(),
};

const draftReport = reportDocument({
  _id: ids.report,
  labBookingId: ids.booking,
  patientId: ids.patient,
  labId: ids.lab,
  uploadedBy: ids.staff,
  fileId: '000000000000000000000001',
  originalFilename: 'results.pdf',
  mimeType: 'application/pdf',
  fileSize: 64,
  status: 'draft',
  revision: 1,
  uploadedAt: new Date(),
  pendingRevision: {},
});

describe('lab report direct publication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) => ({
      select: vi.fn().mockResolvedValue({
        _id: id,
        role: id === ids.patient ? 'patient' : id === ids.admin ? 'admin' : 'lab_staff',
        email: 'user@caresync.test',
        isActive: true,
      }),
    }));
    mockProviderExists.mockImplementation(async (filter) => filter.managedBy === ids.staff);
    mockBookingFindById.mockResolvedValue({ ...booking });
    mockBookingFindOne.mockResolvedValue({ ...booking });
    mockBookingFindOneAndUpdate.mockImplementation(async (filter, update) => ({
      ...booking,
      status: update.$set.status,
    }));
    mockBookingUpdateOne.mockResolvedValue({});
    mockReportFindOne.mockResolvedValue(null);
    mockReportFindById.mockResolvedValue(reportDocument({ ...draftReport }));
    mockReportFindOneAndUpdate.mockResolvedValue(reportDocument({ ...draftReport }));
    mockReportCreate.mockResolvedValue(reportDocument({ ...draftReport }));
    mockReportDeleteOne.mockResolvedValue({});
    mockWriteAuditLog.mockResolvedValue({});
    mockCreateNotification.mockResolvedValue({});
    mockAddJourneyEvent.mockResolvedValue({});
    mockQueueLabBookingStatusEmail.mockResolvedValue(true);
    mockUploadMedicalReportFile.mockResolvedValue('000000000000000000000009');
    mockVerifyMedicalReportFile.mockImplementation(async (fileId, size) => ({
      file: { _id: fileId, length: size },
      valid: true,
    }));
    mockDeleteMedicalReportFile.mockResolvedValue(undefined);
  });

  it('lets assigned lab staff save a draft without publishing it', async () => {
    mockReportCreate.mockResolvedValue(reportDocument({ ...draftReport }));
    const response = await request(createApp())
      .post(`/api/reports/upload/${ids.booking}`)
      .set('Cookie', authCookie('lab_staff'))
      .attach('report', Buffer.from('%PDF-1.4\nreport'), { filename: 'results.pdf', contentType: 'application/pdf' });

    expect(response.status).toBe(201);
    expect(response.body.data.report.status).toBe('draft');
    expect(response.body.data.report.storedFilename).toBeUndefined();
    expect(response.body.data.report).toMatchObject({
      originalFilename: 'results.pdf',
      mimeType: 'application/pdf',
      fileSize: expect.any(Number),
    });
    expect(mockReportCreate).toHaveBeenCalledWith(expect.objectContaining({
      fileId: '000000000000000000000009',
      mimeType: 'application/pdf',
      fileSize: expect.any(Number),
    }));
    expect(mockUploadMedicalReportFile).toHaveBeenCalledWith(
      expect.stringMatching(/medical-report-[\da-f-]+\.upload$/i),
      expect.objectContaining({
        originalFilename: 'results.pdf',
        contentType: 'application/pdf',
        fileSize: expect.any(Number),
        uploadedBy: ids.staff,
      })
    );
    expect(mockBookingFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: expect.objectContaining({ $in: ['completed', 'awaiting_verification'] }) }),
      expect.objectContaining({ $set: { reportId: ids.report } }),
      expect.any(Object)
    );
    expect(mockCreateNotification).not.toHaveBeenCalled();
  });

  it('rejects a PDF MIME upload whose actual bytes do not have a PDF signature', async () => {
    const response = await request(createApp())
      .post(`/api/reports/upload/${ids.booking}`)
      .set('Cookie', authCookie('lab_staff'))
      .attach('report', Buffer.from('<html>not a PDF</html>'), {
        filename: 'results.pdf',
        contentType: 'application/pdf',
      });

    expect(response.status).toBe(400);
    expect(response.body.message).toMatch(/not a valid PDF/i);
    expect(mockUploadMedicalReportFile).not.toHaveBeenCalled();
    expect(mockReportCreate).not.toHaveBeenCalled();
  });

  it('publishes the assigned lab draft to the patient and notifies once with a dedupe key', async () => {
    mockReportFindById.mockResolvedValue(reportDocument({ ...draftReport }));
    mockReportFindOneAndUpdate.mockResolvedValue(reportDocument({
      ...draftReport,
      status: 'published',
      publishedAt: new Date(),
      publishedBy: ids.staff,
    }));

    const response = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('lab_staff'));

    expect(response.status).toBe(200);
    expect(response.body.data.report.status).toBe('published');
    expect(mockVerifyMedicalReportFile).toHaveBeenCalledWith(draftReport.fileId, 64);
    expect(mockBookingFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: expect.objectContaining({ $in: ['completed', 'awaiting_verification'] }) }),
      { $set: { status: 'report_ready' } },
      expect.any(Object)
    );
    expect(mockCreateNotification).toHaveBeenCalledWith(expect.objectContaining({
      userId: ids.patient,
      type: 'report_ready',
      relatedModel: 'LabReport',
      dedupeKey: `lab-report-published:${ids.report}:1`,
    }));
  });

  it('rejects publication when the stored file does not have a PDF signature', async () => {
    mockVerifyMedicalReportFile.mockResolvedValue({
      file: { _id: draftReport.fileId, length: 64 },
      valid: false,
      reason: 'signature',
    });
    const response = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('lab_staff'));

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/stored report file is not a valid PDF/i);
    expect(mockReportFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockBookingFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockCreateNotification).not.toHaveBeenCalled();
  });

  it('returns a clear error when the uploaded file is missing from storage', async () => {
    mockVerifyMedicalReportFile.mockResolvedValue(null);
    const response = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('lab_staff'));

    expect(response.status).toBe(409);
    expect(response.body.message).toMatch(/missing from GridFS/i);
    expect(mockReportFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockBookingFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('blocks Admin and unassigned laboratory staff from report mutations', async () => {
    const adminResponse = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('admin'));
    expect(adminResponse.status).toBe(403);

    const otherLabResponse = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('other_lab_staff'));
    expect(otherLabResponse.status).toBe(404);
    expect(mockReportFindById).toHaveBeenCalledTimes(1);
    expect(mockReportFindOneAndUpdate).not.toHaveBeenCalled();
    expect(mockCreateNotification).not.toHaveBeenCalled();
  });

  it('preserves the published PDF when staging and publishing a correction', async () => {
    const published = reportDocument({
      ...draftReport,
      status: 'published',
      fileId: '000000000000000000000011',
      revision: 1,
      publishedAt: new Date(),
      publishedBy: ids.staff,
    });
    const correction = {
      fileId: '000000000000000000000012',
      originalFilename: 'corrected.pdf',
      mimeType: 'application/pdf',
      fileSize: 70,
      summary: undefined,
      revisionReason: 'Corrected an identified transcription error',
      revisionNumber: 2,
      uploadedAt: new Date(),
      uploadedBy: ids.staff,
    };
    mockBookingFindById.mockResolvedValue({ ...booking, status: 'report_ready' });
    mockReportFindOne.mockResolvedValue(published);
    mockReportFindOneAndUpdate.mockResolvedValue(reportDocument({ ...published, pendingRevision: correction }));

    const upload = await request(createApp())
      .post(`/api/reports/upload/${ids.booking}`)
      .set('Cookie', authCookie('lab_staff'))
      .field('revisionReason', correction.revisionReason)
      .attach('report', Buffer.from('%PDF-1.4\ncorrected'), { filename: 'corrected.pdf', contentType: 'application/pdf' });

    expect(upload.status).toBe(201);
    expect(mockReportFindOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'published', pendingRevision: { $exists: false } }),
      expect.objectContaining({
        $set: expect.objectContaining({
          pendingRevision: expect.objectContaining({ revisionNumber: 2 }),
        }),
      }),
      expect.any(Object)
    );

    mockReportFindById.mockResolvedValue(reportDocument({ ...published, pendingRevision: correction }));
    mockReportFindOneAndUpdate.mockResolvedValue(reportDocument({
      ...published,
      fileId: '000000000000000000000009',
      revision: 2,
      revisionHistory: [{ revision: 1, storedFilename: published.storedFilename }],
    }));
    mockVerifyMedicalReportFile.mockImplementation(async (fileId, size) => ({
      file: { _id: fileId, length: size },
      valid: true,
    }));
    mockBookingFindOne.mockResolvedValue({ ...booking, status: 'report_ready' });

    const publish = await request(createApp())
      .post(`/api/reports/${ids.report}/publish`)
      .set('Cookie', authCookie('lab_staff'));

    expect(publish.status).toBe(200);
    expect(mockReportFindOneAndUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'published', 'pendingRevision.revisionNumber': 2 }),
      expect.objectContaining({
        $push: { revisionHistory: expect.objectContaining({ revision: 1, fileId: published.fileId }) },
        $set: expect.objectContaining({ fileId: correction.fileId, revision: 2 }),
        $unset: { pendingRevision: 1, storedFilename: 1 },
      }),
      expect.any(Object)
    );
  });
});
