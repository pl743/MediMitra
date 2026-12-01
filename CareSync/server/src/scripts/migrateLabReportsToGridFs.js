import { open, stat } from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { LabReport } from '../models/LabReport.js';
import {
  getMedicalReportBucket,
  uploadMedicalReportFile,
  verifyMedicalReportFile,
} from '../services/medicalReportStorage.js';

const apply = process.argv.includes('--apply');
const sourceArgument = process.argv.find((argument) => argument.startsWith('--source-dir='));
const sourceDirectory = path.resolve(
  sourceArgument?.slice('--source-dir='.length) || path.resolve('private', 'reports')
);
const pdfSignature = Buffer.from('%PDF-');
let migrated = 0;
let alreadyStored = 0;
let missing = 0;

function artifactEntries(report) {
  return [
    {
      key: 'current',
      value: report,
      fileIdPath: 'fileId',
      filenamePath: 'storedFilename',
      sizePath: 'fileSize',
      mimeTypePath: 'mimeType',
      originalFilenamePath: 'originalFilename',
    },
    ...(report.pendingRevision ? [{
      key: 'pending',
      value: report.pendingRevision,
      fileIdPath: 'pendingRevision.fileId',
      filenamePath: 'pendingRevision.storedFilename',
      sizePath: 'pendingRevision.fileSize',
      mimeTypePath: 'pendingRevision.mimeType',
      originalFilenamePath: 'pendingRevision.originalFilename',
    }] : []),
    ...(report.revisionHistory || []).map((value, index) => ({
      key: `history-${index}-${value.revision}`,
      value,
      fileIdPath: `revisionHistory.${index}.fileId`,
      filenamePath: `revisionHistory.${index}.storedFilename`,
      sizePath: `revisionHistory.${index}.fileSize`,
      mimeTypePath: `revisionHistory.${index}.mimeType`,
      originalFilenamePath: `revisionHistory.${index}.originalFilename`,
    })),
  ];
}

async function validateSourceFile(filePath, expectedSize) {
  const fileStats = await stat(filePath);
  if (!fileStats.isFile() || fileStats.size <= 0
    || (Number.isFinite(expectedSize) && fileStats.size !== expectedSize)) {
    throw new Error('size-mismatch');
  }
  const fileHandle = await open(filePath, 'r');
  try {
    const signature = Buffer.alloc(pdfSignature.length);
    const { bytesRead } = await fileHandle.read(signature, 0, signature.length, 0);
    if (bytesRead !== pdfSignature.length || !signature.equals(pdfSignature)) {
      throw new Error('invalid-pdf');
    }
  } finally {
    await fileHandle.close();
  }
  return fileStats.size;
}

async function migrateArtifact(report, artifact) {
  if (artifact.value.fileId) {
    const verification = await verifyMedicalReportFile(
      String(artifact.value.fileId),
      artifact.value.fileSize
    );
    if (verification?.valid) {
      alreadyStored += 1;
    } else {
      console.warn(`INVALID ${String(report._id)} ${artifact.key}: existing GridFS reference failed verification and was left unchanged`);
      missing += 1;
    }
    return;
  }

  const filename = artifact.value.storedFilename;
  const reportId = String(report._id);
  const label = `${reportId} ${artifact.key}`;
  if (!filename || path.basename(filename) !== filename) {
    console.warn(`MISSING ${label}: no safe legacy filename is recorded`);
    missing += 1;
    return;
  }

  const sourcePath = path.resolve(sourceDirectory, filename);
  if (!sourcePath.startsWith(`${sourceDirectory}${path.sep}`)) {
    console.warn(`MISSING ${label}: legacy path is outside the migration directory`);
    missing += 1;
    return;
  }

  let fileSize;
  try {
    fileSize = await validateSourceFile(sourcePath, artifact.value.fileSize);
  } catch (error) {
    if (error.code === 'ENOENT') {
      console.warn(`MISSING ${label}: ${filename} is not present in the migration directory`);
      missing += 1;
      return;
    }
    console.warn(`INVALID ${label}: the legacy PDF failed size or signature verification`);
    missing += 1;
    return;
  }

  const migrationKey = `${reportId}:${artifact.key}`;
  const bucket = getMedicalReportBucket();
  const existingFiles = await bucket.find({ 'metadata.migrationKey': migrationKey }).toArray();
  let fileId;
  if (existingFiles.length) {
    const existing = existingFiles[0];
    const verification = await verifyMedicalReportFile(String(existing._id), fileSize);
    if (!verification?.valid) {
      throw new Error(`Existing GridFS migration artifact failed verification for ${label}`);
    }
    fileId = existing._id;
  } else {
    if (!apply) {
      console.info(`WOULD MIGRATE ${label}: ${filename} (${fileSize} bytes)`);
      return;
    }

    fileId = await uploadMedicalReportFile(sourcePath, {
      originalFilename: artifact.value.originalFilename || filename,
      contentType: 'application/pdf',
      fileSize,
      uploadedAt: artifact.value.uploadedAt || report.uploadedAt || new Date(),
      uploadedBy: artifact.value.uploadedBy ? String(artifact.value.uploadedBy) : String(report.uploadedBy || ''),
      migrationKey,
      legacyStoredFilename: filename,
    });
    const verification = await verifyMedicalReportFile(String(fileId), fileSize);
    if (!verification?.valid) {
      throw new Error(`GridFS verification failed for migrated report artifact ${label}`);
    }
  }

  if (!apply) {
    console.info(`ALREADY MIGRATED ${label}: verified GridFS copy exists`);
    alreadyStored += 1;
    return;
  }

  const filter = {
    _id: report._id,
    [artifact.fileIdPath]: { $in: [null] },
    [artifact.filenamePath]: filename,
  };
  const updates = {
    [artifact.fileIdPath]: fileId,
    [artifact.sizePath]: fileSize,
    [artifact.mimeTypePath]: 'application/pdf',
  };
  if (!artifact.value.originalFilename) {
    updates[artifact.originalFilenamePath] = filename;
  }
  const result = await LabReport.updateOne(filter, {
    $set: updates,
  });
  if (result.modifiedCount !== 1) {
    const current = await LabReport.findById(report._id).lean();
    const currentArtifact = artifactEntries(current || {}).find((entry) => entry.key === artifact.key);
    if (String(currentArtifact?.value.fileId || '') !== String(fileId)) {
      throw new Error(`Report reference changed during migration for ${label}; no reference was overwritten`);
    }
  }
  migrated += 1;
  console.info(`MIGRATED ${label}: GridFS file verified; original left untouched`);
}

async function main() {
  if (sourceDirectory === path.parse(sourceDirectory).root) {
    throw new Error('Refusing to use a filesystem root as the migration source directory');
  }
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  const cursor = LabReport.find({}).cursor();
  for await (const report of cursor) {
    for (const artifact of artifactEntries(report)) {
      await migrateArtifact(report, artifact);
    }
  }
  console.info(`Migration summary: migrated=${migrated}, already-stored=${alreadyStored}, missing-or-invalid=${missing}, mode=${apply ? 'apply' : 'dry-run'}`);
  if (missing) process.exitCode = 2;
}

try {
  await main();
} catch (error) {
  const safeMessage = String(error.message || 'unknown error')
    .replace(/mongodb(?:\+srv)?:\/\/\S+/gi, '[redacted MongoDB URI]');
  console.error(`Lab report migration failed: ${safeMessage}`);
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
