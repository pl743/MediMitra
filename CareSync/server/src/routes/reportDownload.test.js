import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { env } from '../config/env.js';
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

const testFilename = 'demo-64b000000000000000000206.pdf';
const testPdfContent = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
const serverRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const storageDir = path.isAbsolute(env.REPORT_STORAGE_DIR)
  ? env.REPORT_STORAGE_DIR
  : path.resolve(serverRoot, env.REPORT_STORAGE_DIR);
const testPdfPath = path.join(storageDir, testFilename);

const {
  mockUserFindById,
  mockReportFindById,
  mockBookingFindOne,
  mockFindActiveConsent,
  mockProviderExists,
} = vi.hoisted(() => ({
  mockUserFindById: vi.fn(),
  mockReportFindById: vi.fn(),
  mockBookingFindOne: vi.fn(),
  mockFindActiveConsent: vi.fn(),
  mockProviderExists: vi.fn(),
}));

vi.mock('../models/User.js', () => ({
  User: { findById: mockUserFindById },
}));

vi.mock('../models/LabReport.js', () => ({
  LabReport: { findById: mockReportFindById },
}));

vi.mock('../models/LabBooking.js', () => ({
  LabBooking: { findOne: mockBookingFindOne },
}));

vi.mock('../models/Provider.js', () => ({
  Provider: { exists: mockProviderExists },
}));

vi.mock('../services/consentService.js', () => ({
  findActiveConsent: mockFindActiveConsent,
}));

vi.mock('../utils/audit.js', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
}));

import app from '../app.js';

function authCookie(userId, role) {
  const token = signAccessToken({ id: userId, role, email: `${role}@caresync.test` });
  return `accessToken=${token}`;
}

function selectResult(value) {
  return { select: vi.fn().mockResolvedValue(value) };
}

describe('lab report PDF preview authorization and streaming', () => {
  beforeAll(async () => {
    await mkdir(storageDir, { recursive: true });
    await writeFile(testPdfPath, testPdfContent);
  });

  afterAll(async () => {
    await unlink(testPdfPath).catch(() => {});
  });

  beforeEach(() => {
    vi.clearAllMocks();
    mockUserFindById.mockImplementation((id) =>
      selectResult({
        _id: id,
        role: id === ids.doctor ? 'doctor'
          : id === ids.admin ? 'admin'
            : id === ids.labStaff ? 'lab_staff'
              : 'patient',
        isActive: true,
        email: 'user@caresync.test',
      })
    );
    mockReportFindById.mockReturnValue(
      selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: testFilename,
        mimeType: 'application/pdf',
        originalFilename: 'blood-panel.pdf',
        status: 'published',
      })
    );
    mockBookingFindOne.mockReturnValue(
      selectResult({
        _id: ids.booking,
        status: 'report_ready',
        labId: ids.lab,
      })
    );
    mockFindActiveConsent.mockResolvedValue(null);
    mockProviderExists.mockResolvedValue(false);
  });

  it('allows the owning patient to preview their published PDF report', async () => {
    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('inline');
    expect(res.headers['content-disposition']).toContain(`lab-report-${ids.report}.pdf`);
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(res.body).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('rejects another patient trying to preview the report (IDOR protection)', async () => {
    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.otherPatient, 'patient'));

    expect(res.status).toBe(403);
    expect(res.body.message).toBe('Access denied');
  });

  it('rejects patient preview when the report is an unpublished draft', async () => {
    mockReportFindById.mockReturnValue(
      selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: testFilename,
        status: 'draft',
      })
    );

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(403);
  });

  it('allows an authorized doctor to preview a shared published PDF report', async () => {
    mockFindActiveConsent.mockResolvedValue({ _id: ids.consent });

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('inline');
    expect(res.headers['content-disposition']).toContain(`lab-report-${ids.report}.pdf`);
    expect(Buffer.from(res.body).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('rejects doctor preview when consent is missing, revoked, or expired', async () => {
    mockFindActiveConsent.mockResolvedValue(null);

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.doctor, 'doctor'));

    expect(res.status).toBe(403);
    expect(mockFindActiveConsent).toHaveBeenCalledWith({
      recipientId: ids.doctor,
      patientId: ids.patient,
      recordType: 'LabReport',
      recordId: ids.report,
    });
  });

  it('does not allow administrators to preview report contents', async () => {
    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.admin, 'admin'));

    expect(res.status).toBe(403);
    expect(mockProviderExists).not.toHaveBeenCalled();
  });

  it('allows assigned lab staff to preview an unpublished draft', async () => {
    mockReportFindById.mockReturnValue(selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: testFilename,
        mimeType: 'application/pdf',
        status: 'draft',
    }));
    mockBookingFindOne.mockReturnValue(selectResult({
        _id: ids.booking,
        status: 'completed',
        labId: ids.lab,
    }));
    mockProviderExists.mockResolvedValue(true);

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.labStaff, 'lab_staff'));

    expect(res.status).toBe(200);
  });

  it('rejects lab staff from another laboratory', async () => {
    mockProviderExists.mockResolvedValue(false);

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.labStaff, 'lab_staff'));

    expect(res.status).toBe(403);
  });

  it('returns 404 without leaking internal paths when the PDF file is missing on disk', async () => {
    mockReportFindById.mockReturnValue(
      selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: 'demo-aaaaaaaaaaaaaaaaaaaaaaaa.pdf',
        verificationStatus: 'approved',
      })
    );

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Report file could not be retrieved');
    expect(JSON.stringify(res.body)).not.toContain('CareSync');
  });

  it('rejects invalid stored file references without resolving them as paths', async () => {
    mockReportFindById.mockReturnValue(
      selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: '../outside.pdf',
        status: 'published',
      })
    );

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(404);
    expect(res.body.message).toBe('Report file not found');
  });

  it('rejects stored bytes that do not have a PDF signature', async () => {
    let res;
    try {
      await writeFile(testPdfPath, Buffer.from('<html>not a PDF</html>'));
      res = await request(app)
        .get(`/api/v1/reports/${ids.report}/preview`)
        .set('Cookie', authCookie(ids.patient, 'patient'));
    } finally {
      await writeFile(testPdfPath, testPdfContent);
    }

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Stored report file is not a valid PDF');
  });

  it('rejects a PDF whose stored size no longer matches its database metadata', async () => {
    mockReportFindById.mockReturnValue(
      selectResult({
        _id: ids.report,
        patientId: ids.patient,
        labId: ids.lab,
        labBookingId: ids.booking,
        storedFilename: testFilename,
        fileSize: 1,
        status: 'published',
      })
    );

    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/preview`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(409);
    expect(res.body.message).toBe('Stored report file does not match its saved metadata');
  });

  it('requires authentication for PDF previews', async () => {
    const res = await request(app).get(`/api/v1/reports/${ids.report}/preview`);

    expect(res.status).toBe(401);
  });

  it('rejects malformed report IDs before querying report data', async () => {
    const res = await request(app)
      .get('/api/v1/reports/not-a-report-id/preview')
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(400);
    expect(res.body.message).toBe('Invalid report ID format');
    expect(mockReportFindById).not.toHaveBeenCalled();
  });

  it('does not expose the former attachment-download route', async () => {
    const res = await request(app)
      .get(`/api/v1/reports/${ids.report}/download`)
      .set('Cookie', authCookie(ids.patient, 'patient'));

    expect(res.status).toBe(404);
  });
});
