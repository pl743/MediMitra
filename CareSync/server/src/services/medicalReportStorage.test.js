import { PassThrough, Readable } from 'node:stream';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockBucket, mockDatabase, mockGridFsBucket } = vi.hoisted(() => ({
  mockBucket: {
    delete: vi.fn(),
    find: vi.fn(),
    openDownloadStream: vi.fn(),
    openUploadStream: vi.fn(),
  },
  mockDatabase: {},
  mockGridFsBucket: vi.fn(),
}));

vi.mock('mongoose', () => {
  class ObjectId {
    constructor(value) {
      this.value = String(value);
    }

    toString() {
      return this.value;
    }
  }

  return {
    default: {
      connection: { db: mockDatabase, readyState: 1 },
      mongo: { GridFSBucket: mockGridFsBucket },
      Types: { ObjectId },
      isValidObjectId: (value) => /^[a-f\d]{24}$/i.test(String(value)),
    },
  };
});

import {
  deleteMedicalReportFile,
  findMedicalReportFile,
  getMedicalReportBucket,
  openMedicalReportDownloadStream,
  uploadMedicalReportStream,
  verifyMedicalReportFile,
} from './medicalReportStorage.js';

const fileId = '64b000000000000000000001';
const pdf = Buffer.from('%PDF-1.4\nstreamed report');
const metadata = {
  originalFilename: 'report.pdf',
  contentType: 'application/pdf',
  fileSize: pdf.length,
  uploadedAt: new Date('2026-01-01T00:00:00.000Z'),
  uploadedBy: '64b000000000000000000002',
};

describe('medical report GridFS storage adapter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGridFsBucket.mockImplementation(() => mockBucket);
    mockBucket.delete.mockResolvedValue(undefined);
    mockBucket.find.mockReturnValue({
      toArray: vi.fn().mockResolvedValue([{ _id: fileId, length: pdf.length, metadata }]),
    });
    mockBucket.openDownloadStream.mockImplementation(() => Readable.from([pdf]));
    mockBucket.openUploadStream.mockImplementation(() => {
      const uploadStream = new PassThrough();
      const chunks = [];
      uploadStream.id = fileId;
      uploadStream.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
      uploadStream.capturedBytes = chunks;
      return uploadStream;
    });
  });

  it('streams PDF bytes into the medicalReports bucket using the existing database', async () => {
    const storedId = await uploadMedicalReportStream(Readable.from([pdf]), metadata);

    expect(storedId).toBe(fileId);
    expect(mockGridFsBucket).toHaveBeenCalledWith(mockDatabase, { bucketName: 'medicalReports' });
    expect(mockBucket.openUploadStream).toHaveBeenCalledWith('report.pdf', { metadata });
    const stream = mockBucket.openUploadStream.mock.results[0].value;
    expect(Buffer.concat(stream.capturedBytes)).toEqual(pdf);
    expect(getMedicalReportBucket()).toBe(mockBucket);
  });

  it('looks up, validates, streams, and deletes files by GridFS object ID', async () => {
    const file = await findMedicalReportFile(fileId);
    expect(file.length).toBe(pdf.length);

    const verification = await verifyMedicalReportFile(fileId, pdf.length);
    expect(verification.valid).toBe(true);

    const stream = openMedicalReportDownloadStream(fileId);
    expect(stream).toBeDefined();
    await deleteMedicalReportFile(fileId);
    expect(mockBucket.delete).toHaveBeenCalledWith(expect.objectContaining({ value: fileId }));
  });

  it('refuses malformed GridFS IDs without querying or opening a file', async () => {
    expect(await findMedicalReportFile('not-an-object-id')).toBeNull();
    expect(mockBucket.find).not.toHaveBeenCalled();
    expect(() => openMedicalReportDownloadStream('not-an-object-id'))
      .toThrow('Invalid GridFS medical report ID');
  });
});
