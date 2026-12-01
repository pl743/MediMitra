import { Readable } from 'node:stream';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  patient: '64b000000000000000000201',
  otherPatient: '64b000000000000000000202',
  doctor: '64b000000000000000000203',
  admin: '64b000000000000000000208',
  labStaff: '64b000000000000000000209',
  lab: '64b000000000000000000204',
  booking: '64b000000000000000000205',
  report: '64b000000000000000000206',
  consent: '64b000000000000000000207',
};

const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const {
  mockUserFindById,
  mockReportFindById,
  mockBookingFindOne,
  mockFindActiveConsent,
  mockVerifyMedicalReportFile,
  mockOpenMedicalReportDownloadStream,
  mockProviderExists,
} = vi.hoisted(() => ({
  mockUserFindById: vi.fn(),
  mockReportFindById: vi.fn(),
  mockBookingFindOne: vi.fn(),
  mockFindActiveConsent: vi.fn(),
  mockVerifyMedicalReportFile: vi.fn(),
  mockOpenMedicalReportDownloadStream: vi.fn(),
  mockProviderExists: vi.fn(),
}));

vi.mock('../models/User.js', () => ({ User: { findById: mockUserFindById } }));
vi.mock('../models/LabReport.js', () => ({ LabReport: { findById: mockReportFindById } }));
vi.mock('../models/LabBooking.js', () => ({ LabBooking: { findOne: mockBookingFindOne } }));
vi.mock('../models/Provider.js', () => ({ Provider: { exists: mockProviderExists } }));
vi.mock('../services/consentService.js', () => ({ findActiveConsent: mockFindActiveConsent }));
vi.mock('../services/medicalReportStorage.js', () => ({
  deleteMedicalReportFile: vi.fn(),
  findMedicalReportFile: vi.fn(),
  openMedicalReportDownloadStream: mockOpenMedicalReportDownloadStream,
  uploadMedicalReportFile: vi.fn(),
  verifyMedicalReportFile: mockVerifyMedicalReportFile,
}));
vi.mock('../utils/audit.js', () => ({ writeAuditLog: vi.fn().mockResolvedValue(undefined) }));

import app from '../app.js';

function authCookie(userId, role) {
  const token = signAccessToken({ id: userId, role, email: `${role}@medimitra.test` });
  return `accessToken=${token}`;
}

function queryResult(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

const report = {
  _id: ids.report,
  patientId: ids.patient,
  labId: ids.lab,
  labBookingId: ids.booking,
  fileId: '64b000000000000000000210',
  mimeType: 'application/pdf',
  fileSize: pdf.length,
  originalFilename: 'blood panel_日本.pdf',
  status: 'published',
  revision: 1,
};

describe('authenticated GridFS report downloads', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) => queryResult({
      _id: id,
      role: id === ids.doctor ? 'doctor'
        : id === ids.admin ? 'admin'
          : id === ids.labStaff ? 'lab_staff'
            : 'patient',
      isActive: true,
      email: 'user@medimitra.test',
    }));
    mockReportFindById.mockReturnValue(queryResult({ ...report }));
    mockBookingFindOne.mockReturnValue(queryResult({ status: 'report_ready' }));
    mockFindActiveConsent.mockResolvedValue({ _id: ids.consent });
    mockVerifyMedicalReportFile.mockResolvedValue({
      file: { _id: report.fileId, length: pdf.length },
      valid: true,
    });
    mockOpenMedicalReportDownloadStream.mockImplementation(() => Readable.from([pdf]));
    mockProviderExists.mockResolvedValue(false);
  });

  it('streams a patient-owned published report as an attachment with its original filename', async () => {
    const response = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/pdf');
    expect(response.headers['content-disposition']).toContain('attachment;');
    expect(response.headers['content-disposition']).toContain("filename*=UTF-8''blood%20panel_%E6%97%A5%E6%9C%AC.pdf");
    expect(response.headers['cache-control']).toContain('private');
    expect(response.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(response.body)).toEqual(pdf);
    expect(mockOpenMedicalReportDownloadStream).toHaveBeenCalledWith(report.fileId);
  });

  it('allows a doctor to download only the record covered by active consent', async () => {
    const response = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(200);
    expect(mockFindActiveConsent).toHaveBeenCalledWith({
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'LabReport',
      recordId: ids.report,
    });
  });

  it.each(['missing', 'revoked', 'expired'])('rejects doctor access when consent is %s', async () => {
    mockFindActiveConsent.mockResolvedValue(null);

    const response = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(response.status).toBe(403);
    expect(response.body.message).toBe('Access denied');
    expect(mockOpenMedicalReportDownloadStream).not.toHaveBeenCalled();
  });

  it('does not allow administrator or lab staff access to patient PDFs', async () => {
    const adminResponse = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.admin, 'admin'));
    const labResponse = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.labStaff, 'lab_staff'));

    expect(adminResponse.status).toBe(403);
    expect(labResponse.status).toBe(403);
    expect(mockOpenMedicalReportDownloadStream).not.toHaveBeenCalled();
  });

  it('rejects another patient and unpublished reports', async () => {
    const otherPatientResponse = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.otherPatient, 'patient'));
    expect(otherPatientResponse.status).toBe(403);

    mockBookingFindOne.mockReturnValue(queryResult({ status: 'completed' }));
    const unpublishedResponse = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.patient, 'patient'));
    expect(unpublishedResponse.status).toBe(403);
  });

  it('requires authentication and rejects malformed report IDs before querying', async () => {
    const unauthenticated = await request(app).get(`/api/v1/reports/${ids.report}/download`);
    const malformed = await request(app)
      .get('/api/v1/reports/not-a-report-id/download')
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(unauthenticated.status).toBe(401);
    expect(malformed.status).toBe(400);
    expect(malformed.body.message).toBe('Invalid report ID format');
    expect(mockReportFindById).not.toHaveBeenCalled();
  });

  it('returns a proper missing-file error instead of a successful empty download', async () => {
    mockVerifyMedicalReportFile.mockResolvedValue(null);

    const response = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(response.status).toBe(404);
    expect(response.body.message).toBe('Report file not found in GridFS');
    expect(mockOpenMedicalReportDownloadStream).not.toHaveBeenCalled();
  });

  it('rejects GridFS objects that do not contain a valid PDF signature', async () => {
    mockVerifyMedicalReportFile.mockResolvedValue({
      file: { _id: report.fileId, length: pdf.length },
      valid: false,
      reason: 'signature',
    });

    const response = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(response.status).toBe(409);
    expect(response.body.message).toBe('Stored report file is not a valid PDF');
  });
});
