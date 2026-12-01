import { createReadStream } from 'node:fs';
import { pipeline } from 'node:stream/promises';
import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

const BUCKET_NAME = 'medicalReports';
let cachedDatabase;
let cachedBucket;

export function getMedicalReportBucket() {
  const database = mongoose.connection.db;
  if (!database || mongoose.connection.readyState !== 1) {
    throw new Error('MongoDB must be connected before accessing medical reports');
  }
  if (database !== cachedDatabase) {
    cachedDatabase = database;
    cachedBucket = new mongoose.mongo.GridFSBucket(database, { bucketName: BUCKET_NAME });
  }
  return cachedBucket;
}

export async function uploadMedicalReportStream(source, metadata) {
  const bucket = getMedicalReportBucket();
  const uploadStream = bucket.openUploadStream(metadata.originalFilename, { metadata });
  try {
    await pipeline(source, uploadStream);
    return uploadStream.id;
  } catch (error) {
    try {
      await bucket.delete(uploadStream.id);
    } catch (cleanupError) {
      logger.error(
        { err: cleanupError, fileId: String(uploadStream.id) },
        'Could not remove an incomplete GridFS medical report'
      );
    }
    throw error;
  }
}

export function uploadMedicalReportFile(filePath, metadata) {
  return uploadMedicalReportStream(createReadStream(filePath), metadata);
}

export function openMedicalReportDownloadStream(fileId, options) {
  if (!mongoose.isValidObjectId(fileId)) {
    throw new TypeError('Invalid GridFS medical report ID');
  }
  return getMedicalReportBucket().openDownloadStream(new mongoose.Types.ObjectId(fileId), options);
}

export async function findMedicalReportFile(fileId) {
  if (!mongoose.isValidObjectId(fileId)) return null;
  const files = await getMedicalReportBucket()
    .find({ _id: new mongoose.Types.ObjectId(fileId) })
    .toArray();
  return files[0] || null;
}

export async function deleteMedicalReportFile(fileId) {
  if (!mongoose.isValidObjectId(fileId)) return;
  await getMedicalReportBucket().delete(new mongoose.Types.ObjectId(fileId));
}

export async function verifyMedicalReportFile(fileId, expectedSize) {
  const file = await findMedicalReportFile(fileId);
  if (!file) return null;
  if (file.length !== expectedSize || file.metadata?.contentType !== 'application/pdf') {
    return { file, valid: false, reason: 'metadata' };
  }

  const stream = openMedicalReportDownloadStream(fileId, { start: 0, end: 5 });
  let signature = Buffer.alloc(0);
  try {
    for await (const chunk of stream) {
      signature = Buffer.concat([signature, chunk]).subarray(0, 5);
      if (signature.length >= 5) break;
    }
  } finally {
    stream.destroy();
  }

  const valid = signature.equals(Buffer.from('%PDF-'));
  return { file, valid, reason: valid ? undefined : 'signature' };
}
