import { randomUUID } from 'node:crypto';
import { mkdir, open, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { LabBooking } from '../models/LabBooking.js';
import { LabReport } from '../models/LabReport.js';
import { Provider } from '../models/Provider.js';
import { findActiveConsent } from '../services/consentService.js';
import { addJourneyEvent } from '../services/careJourneyService.js';
import { createNotification } from '../services/notificationService.js';
import { queueLabBookingStatusEmail } from '../services/emailNotificationService.js';
import { writeAuditLog } from '../utils/audit.js';
import { AppError } from '../utils/AppError.js';
import { isPublishedLabReport } from '../utils/labReport.js';
import { logger } from '../utils/logger.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PDF_SIGNATURE = Buffer.from('%PDF-');
const STORED_REPORT_FILENAME_PATTERN = /^(?:demo-)?[\da-f-]+\.pdf$/i;

function reportDirectory() {
  return path.isAbsolute(env.REPORT_STORAGE_DIR)
    ? env.REPORT_STORAGE_DIR
    : path.resolve(SERVER_ROOT, env.REPORT_STORAGE_DIR);
}

async function openReadableReport(storedFilename) {
  const primaryPath = path.join(reportDirectory(), storedFilename);
  const cwdPath = path.resolve(process.cwd(), env.REPORT_STORAGE_DIR, storedFilename);
  const candidates = [...new Set([primaryPath, cwdPath])];
  let firstError;
  let lastNonMissingError;

  for (const candidate of candidates) {
    try {
      return await open(candidate, 'r');
    } catch (error) {
      firstError ||= error;
      if (error.code !== 'ENOENT') lastNonMissingError = error;
    }
  }

  throw lastNonMissingError || firstError || new Error('Report file could not be opened');
}

async function removeStoredFile(filePath) {
  try {
    await unlink(filePath);
  } catch (error) {
    if (error.code !== 'ENOENT') {
      logger.error({ error: error.message, filePath }, 'Could not remove an unlinked report file');
    }
  }
}

async function queueBookingEmailSafely(booking) {
  try {
    await queueLabBookingStatusEmail(booking);
  } catch (error) {
    logger.error(
      { errorName: error.name, labBookingId: String(booking._id) },
      'Report workflow changed, but its email notification could not be queued'
    );
  }
}

function hasSubmittedTestResult(booking) {
  const result = booking.testResult;
  return result?.status === 'submitted'
    && ((typeof result.value === 'number' && Number.isFinite(result.value))
      || (typeof result.value === 'string' && result.value.trim().length > 0));
}

function publishedReportFilter(report) {
  return report.status === 'published'
    ? { status: 'published' }
    : { status: { $exists: false }, verificationStatus: { $in: ['approved', null] } };
}

function reportResponse(report) {
  const output = report.toObject();
  delete output.storedFilename;
  if (output.pendingRevision) delete output.pendingRevision.storedFilename;
  delete output.revisionHistory;
  return output;
}

function getPendingRevision(report) {
  const pendingRevision = report.pendingRevision;
  if (!pendingRevision) return null;
  const revisionData = typeof pendingRevision.toObject === 'function'
    ? pendingRevision.toObject()
    : pendingRevision;
  return Object.values(revisionData).some((value) => value !== undefined && value !== null)
    ? pendingRevision
    : null;
}

async function validateStoredPdfArtifact(artifact) {
  if (!STORED_REPORT_FILENAME_PATTERN.test(artifact.storedFilename || '')) {
    throw new AppError('The stored report file reference is missing or invalid. Re-upload the report before publishing.', 409);
  }
  if (artifact.mimeType !== 'application/pdf') {
    throw new AppError('The stored report metadata does not identify a PDF file. Re-upload the report before publishing.', 409);
  }
  if (!Number.isFinite(artifact.fileSize) || artifact.fileSize <= 0) {
    throw new AppError('The stored report file size is missing or invalid. Re-upload the report before publishing.', 409);
  }

  let fileHandle;
  try {
    fileHandle = await openReadableReport(artifact.storedFilename);
    const stats = await fileHandle.stat();
    if (!stats.isFile()) {
      throw new AppError('The stored report is not a regular file. Re-upload the report before publishing.', 409);
    }
    if (stats.size !== artifact.fileSize) {
      throw new AppError('The stored report file size does not match its upload metadata. Re-upload the report before publishing.', 409);
    }
    const signature = Buffer.alloc(PDF_SIGNATURE.length);
    const { bytesRead } = await fileHandle.read(signature, 0, signature.length, 0);
    if (bytesRead !== PDF_SIGNATURE.length || !signature.equals(PDF_SIGNATURE)) {
      throw new AppError('The stored report file is not a valid PDF. Re-upload the report before publishing.', 409);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    if (error.code === 'ENOENT') {
      throw new AppError('The uploaded report file is missing from secure storage. Re-upload it before publishing.', 409);
    }
    throw new AppError('The report file could not be retrieved for publication', 409);
  } finally {
    if (fileHandle) await fileHandle.close();
  }
}

export async function uploadReport(req, res, next) {
  let storedPath;
  let previousPath;
  let report;
  let booking;
  let existingReport;
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.bookingId)) throw new AppError('Invalid booking ID format', 400);
    if (req.user.role !== 'lab_staff') throw new AppError('Access denied', 403);
    if (!req.file) throw new AppError('A PDF report file is required', 400);
    if (req.file.mimetype !== 'application/pdf' || !req.file.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new AppError('The uploaded file is not a valid PDF report', 400);
    }

    booking = await LabBooking.findById(req.params.bookingId);
    if (!booking) throw new AppError('Lab booking not found', 404);
    if (!(await Provider.exists({
      _id: booking.labId,
      type: 'laboratory',
      managedBy: req.user.id,
      isActive: true,
    }))) {
      throw new AppError('Access denied', 403);
    }
    if (!hasSubmittedTestResult(booking)) {
      throw new AppError('Submit a completed test result before uploading a report', 409);
    }

    existingReport = await LabReport.findOne({ labBookingId: booking._id });
    if (existingReport && (
      String(existingReport.patientId) !== String(booking.patientId)
      || String(existingReport.labId) !== String(booking.labId)
    )) {
      throw new AppError('The report is not linked to this booking', 409);
    }

    const isCorrection = Boolean(existingReport && isPublishedLabReport(existingReport) && booking.status === 'report_ready');
    if (isCorrection && !req.validatedData.revisionReason?.trim()) {
      throw new AppError('A reason is required when correcting a published report', 400);
    }
    if (isCorrection && getPendingRevision(existingReport)) {
      throw new AppError('A report correction is already awaiting publication', 409);
    }
    if (!isCorrection && !['completed', 'awaiting_verification'].includes(booking.status)) {
      throw new AppError('Complete the test before uploading its report', 409);
    }
    if (existingReport && !isCorrection && !['draft', 'pending_verification', 'rejected'].includes(
      existingReport.status || existingReport.verificationStatus
    )) {
      throw new AppError('A published report must be corrected as a new revision', 409);
    }

    const storedFilename = `${randomUUID()}.pdf`;
    const directory = reportDirectory();
    storedPath = path.join(directory, storedFilename);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(storedPath, req.file.buffer, { flag: 'wx', mode: 0o600 });

    const uploadedAt = new Date();
    const revisionFields = {
      storedFilename,
      originalFilename: path.basename(req.file.originalname || 'report.pdf').slice(0, 255),
      mimeType: 'application/pdf',
      fileSize: req.file.size,
      summary: req.validatedData.summary,
      uploadedAt,
      uploadedBy: req.user.id,
    };

    if (isCorrection) {
      report = await LabReport.findOneAndUpdate(
        {
          _id: existingReport._id,
          ...publishedReportFilter(existingReport),
          pendingRevision: { $exists: false },
        },
        {
          $set: {
            status: 'published',
            pendingRevision: {
              ...revisionFields,
              revisionReason: req.validatedData.revisionReason.trim(),
              revisionNumber: (existingReport.revision || 1) + 1,
            },
          },
          $unset: { verificationStatus: 1 },
        },
        { new: true, runValidators: true }
      );
      if (!report) throw new AppError('The report changed before the correction could be saved', 409);
    } else if (existingReport) {
      previousPath = path.join(reportDirectory(), existingReport.storedFilename);
      report = await LabReport.findOneAndUpdate(
        {
          _id: existingReport._id,
          status: { $ne: 'published' },
          pendingRevision: { $exists: false },
        },
        {
          $set: {
            ...revisionFields,
            status: 'draft',
            revision: existingReport.revision || 1,
          },
          $unset: {
            verificationStatus: 1,
            verifiedAt: 1,
            verifiedBy: 1,
            verificationReason: 1,
            submittedAt: 1,
          },
        },
        { new: true, runValidators: true }
      );
      if (!report) throw new AppError('The report changed before it could be replaced', 409);
    } else {
      report = await LabReport.create({
        labBookingId: booking._id,
        patientId: booking.patientId,
        labId: booking.labId,
        ...revisionFields,
        status: 'draft',
        revision: 1,
      });

      const linkedBooking = await LabBooking.findOneAndUpdate(
        { _id: booking._id, status: { $in: ['completed', 'awaiting_verification'] }, 'testResult.status': 'submitted', reportId: null },
        { $set: { reportId: report._id } },
        { new: true, runValidators: true }
      );
      if (!linkedBooking) throw new AppError('The booking changed before the report could be linked', 409);
    }

    await writeAuditLog(req, {
      action: 'lab_report.upload',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: {
        labBookingId: String(booking._id),
        fileSize: req.file.size,
        revision: isCorrection ? (existingReport.revision || 1) + 1 : existingReport?.revision || 1,
      },
    });
    if (previousPath) await removeStoredFile(previousPath);
    res.status(201).json({ success: true, data: { report: reportResponse(report) } });
  } catch (error) {
    if (report?._id) {
      try {
        if (!existingReport) {
          await LabBooking.updateOne(
            { _id: report.labBookingId, reportId: report._id },
            { $set: { reportId: null } }
          );
          await LabReport.deleteOne({ _id: report._id });
        }
      } catch (cleanupError) {
        logger.error(
          { error: cleanupError.message, labReportId: String(report._id) },
          'Could not roll back an unlinked lab report'
        );
      }
    }
    if (storedPath && (!report || !existingReport)) await removeStoredFile(storedPath);
    next(error);
  }
}

export async function publishReport(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid report ID format', 400);
    const report = await LabReport.findById(req.params.id);
    if (!report) throw new AppError('Report not found', 404);
    if (req.user.role !== 'lab_staff') throw new AppError('Access denied', 403);
    const assignedLab = await Provider.exists({
      _id: report.labId,
      type: 'laboratory',
      managedBy: req.user.id,
      isActive: true,
    });
    if (!assignedLab) throw new AppError('Report not found', 404);
    const booking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      labId: report.labId,
      reportId: report._id,
    });
    if (!booking) throw new AppError('The report is not linked to an eligible booking', 409);
    if (!hasSubmittedTestResult(booking)) {
      throw new AppError('A completed test result is required before publishing', 409);
    }
    const pendingRevision = getPendingRevision(report);
    const artifact = pendingRevision || report;
    await validateStoredPdfArtifact(artifact);

    const now = new Date();
    let publishedReport = report;
    let updatedBooking = booking;
    const isCorrection = Boolean(pendingRevision);

    if (isCorrection) {
      if (booking.status !== 'report_ready' || !isPublishedLabReport(report) || report.status !== 'published') {
        throw new AppError('Only a published report can be corrected', 409);
      }
      const revision = pendingRevision;
      publishedReport = await LabReport.findOneAndUpdate(
        {
          _id: report._id,
          ...publishedReportFilter(report),
          'pendingRevision.revisionNumber': revision.revisionNumber,
        },
        {
          $push: {
            revisionHistory: {
              storedFilename: report.storedFilename,
              originalFilename: report.originalFilename,
              mimeType: report.mimeType,
              fileSize: report.fileSize,
              summary: report.summary,
              revision: report.revision || 1,
              revisionReason: report.revisionReason,
              uploadedAt: report.uploadedAt,
              uploadedBy: report.uploadedBy,
              publishedAt: report.publishedAt,
              publishedBy: report.publishedBy,
            },
          },
          $set: {
            storedFilename: revision.storedFilename,
            originalFilename: revision.originalFilename,
            mimeType: revision.mimeType,
            fileSize: revision.fileSize,
            summary: revision.summary,
            revision: revision.revisionNumber,
            revisionReason: revision.revisionReason,
            uploadedAt: revision.uploadedAt,
            uploadedBy: revision.uploadedBy,
            publishedAt: now,
            publishedBy: req.user.id,
          },
          $unset: { pendingRevision: 1 },
        },
        { new: true, runValidators: true }
      );
      if (!publishedReport) throw new AppError('The report correction changed. Refresh and try again.', 409);
    } else if (isPublishedLabReport(report)) {
      if (booking.status !== 'report_ready') {
        updatedBooking = await LabBooking.findOneAndUpdate(
          {
            _id: booking._id,
            status: { $in: ['completed', 'awaiting_verification'] },
            reportId: report._id,
            'testResult.status': 'submitted',
          },
          { $set: { status: 'report_ready' } },
          { new: true, runValidators: true }
        );
        if (!updatedBooking) throw new AppError('The booking changed before publication completed', 409);
      }
    } else {
      if (!['draft', 'pending_verification'].includes(report.status || report.verificationStatus)
        || !['completed', 'awaiting_verification'].includes(booking.status)) {
        throw new AppError('Only a completed report draft can be published', 409);
      }
      publishedReport = await LabReport.findOneAndUpdate(
        { _id: report._id, status: { $ne: 'published' } },
        {
          $set: { status: 'published', publishedAt: now, publishedBy: req.user.id, revision: report.revision || 1 },
          $unset: { verificationStatus: 1, verifiedAt: 1, verifiedBy: 1, verificationReason: 1 },
        },
        { new: true, runValidators: true }
      );
      if (!publishedReport) throw new AppError('The report changed before publication completed', 409);
      updatedBooking = await LabBooking.findOneAndUpdate(
        {
          _id: booking._id,
          status: { $in: ['completed', 'awaiting_verification'] },
          reportId: report._id,
          'testResult.status': 'submitted',
        },
        { $set: { status: 'report_ready' } },
        { new: true, runValidators: true }
      );
      if (!updatedBooking) throw new AppError('The booking changed before publication completed', 409);
    }

    if (publishedReport !== report) {
      await writeAuditLog(req, {
        action: isCorrection ? 'lab_report.revise' : 'lab_report.publish',
        resourceType: 'LabReport',
        resourceId: report._id,
        metadata: { labBookingId: String(booking._id), revision: publishedReport.revision || 1 },
      });
    }
    if (!isCorrection) {
      try {
        await addJourneyEvent(String(booking.patientId), {
          type: 'report_ready',
          title: 'Diagnostic report ready',
          refModel: 'LabBooking',
          refId: booking._id,
          transitionId: publishedReport.publishedAt?.toISOString() || now.toISOString(),
        });
      } catch (error) {
        logger.warn(
          { error: error.message, labBookingId: String(booking._id) },
          'Report was published, but its care journey event could not be recorded'
        );
      }
      await queueBookingEmailSafely(updatedBooking);
    }
    await createNotification({
      userId: booking.patientId,
      type: 'report_ready',
      title: isCorrection ? 'Your lab report has been updated' : 'Your lab report is ready',
      message: isCorrection
        ? 'A corrected version of your diagnostic report is now available in Medical Records.'
        : 'Your diagnostic report is now available in Medical Records.',
      relatedModel: 'LabReport',
      relatedId: report._id,
      dedupeKey: `lab-report-published:${report._id}:${publishedReport.revision || 1}`,
    });

    res.status(200).json({
      success: true,
      data: { report: reportResponse(publishedReport), booking: updatedBooking },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyReports(req, res, next) {
  try {
    const publishedBookings = await LabBooking.find({
      patientId: req.user.id,
      status: 'report_ready',
    }).distinct('_id');
    const reports = await LabReport.find({
      patientId: req.user.id,
      labBookingId: { $in: publishedBookings },
      $or: [
        { status: 'published' },
        { status: { $exists: false }, verificationStatus: 'approved' },
        { status: { $exists: false }, verificationStatus: { $exists: false } },
      ],
    })
      .select('_id labBookingId originalFilename mimeType fileSize summary uploadedAt publishedAt revision revisionReason revisionHistory.revision revisionHistory.originalFilename revisionHistory.publishedAt revisionHistory.revisionReason')
      .sort({ uploadedAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: { reports } });
  } catch (error) {
    next(error);
  }
}

export async function downloadReport(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid report ID format', 400);
    const report = await LabReport.findById(req.params.id)
      .select('_id patientId labId labBookingId storedFilename mimeType fileSize originalFilename status verificationStatus revision revisionHistory pendingRevision');
    if (!report) throw new AppError('Report not found', 404);

    const reportBooking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      labId: report.labId,
      reportId: report._id,
    }).select('status labId');
    const isPublished = reportBooking?.status === 'report_ready' && isPublishedLabReport(report);
    const isPatientOwner = report.patientId.toString() === req.user.id;
    const isPatient = req.user.role === 'patient' && isPatientOwner && isPublished;
    const consent = req.user.role === 'doctor' && isPublished
      ? await findActiveConsent({
        recipientId: req.user.id,
        patientId: report.patientId.toString(),
        recordType: 'LabReport',
        recordId: report._id,
      })
      : null;
    const managesLab = Boolean(reportBooking) && req.user.role === 'lab_staff'
      ? await Provider.exists({
        _id: report.labId,
        type: 'laboratory',
        managedBy: req.user.id,
        isActive: true,
      })
      : false;
    const requestedRevision = req.query.revision;
    let fileVersion;
    if (requestedRevision !== undefined) {
      if (requestedRevision === 'draft') {
        const pendingRevision = getPendingRevision(report);
        if (managesLab && pendingRevision) fileVersion = pendingRevision;
      } else if (/^[1-9]\d*$/.test(String(requestedRevision))) {
        const revisionNumber = Number(requestedRevision);
        fileVersion = revisionNumber === (report.revision || 1)
          ? report
          : report.revisionHistory?.find((revision) => revision.revision === revisionNumber);
      } else {
        throw new AppError('Invalid report revision', 400);
      }
    } else {
      fileVersion = report;
    }

    const canReadPublished = isPatient || Boolean(consent);
    const canReadDraft = requestedRevision === 'draft' && Boolean(managesLab && fileVersion);
    const allowed = Boolean(fileVersion) && (canReadPublished || canReadDraft || Boolean(managesLab));
    await writeAuditLog(req, {
      action: 'report.access',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: {
        consentGranted: Boolean(consent),
        labManagerAccess: Boolean(managesLab),
        reportPublished: isPublished,
        revision: fileVersion?.revision || fileVersion?.revisionNumber || report.revision || 1,
      },
      success: allowed,
      failureReason: allowed ? undefined : 'Published patient ownership, authorized laboratory assignment, or active recipient consent required',
    });
    if (!allowed) throw new AppError('Access denied', 403);

    if (!STORED_REPORT_FILENAME_PATTERN.test(fileVersion.storedFilename || '')) {
      throw new AppError('Report file not found', 404);
    }

    let fileHandle;
    let fileStats;
    try {
      fileHandle = await openReadableReport(fileVersion.storedFilename);
      fileStats = await fileHandle.stat();
      if (!fileStats.isFile()) {
        throw new AppError('Stored report file is not a regular file', 409);
      }
      if (Number.isFinite(fileVersion.fileSize) && fileStats.size !== fileVersion.fileSize) {
        throw new AppError('Stored report file does not match its saved metadata', 409);
      }
      const signature = Buffer.alloc(PDF_SIGNATURE.length);
      const { bytesRead } = await fileHandle.read(signature, 0, signature.length, 0);
      if (bytesRead !== PDF_SIGNATURE.length || !signature.equals(PDF_SIGNATURE)) {
        throw new AppError('Stored report file is not a valid PDF', 409);
      }
    } catch (error) {
      if (fileHandle) await fileHandle.close().catch(() => {});
      if (error instanceof AppError) throw error;
      if (error.code === 'ENOENT') {
        throw new AppError('Report file could not be retrieved', 404);
      }
      throw new AppError('Report file could not be retrieved', 500);
    }

    let reportStream;
    try {
      reportStream = fileHandle.createReadStream({ autoClose: true });
      fileHandle = null;
    } catch (error) {
      await fileHandle.close().catch(() => {});
      throw error;
    }

    res
      .status(200)
      .type('application/pdf')
      .set('Content-Disposition', `attachment; filename="lab-report-${report._id}.pdf"`)
      .set('Cache-Control', 'private, no-store')
      .set('X-Content-Type-Options', 'nosniff')
      .set('Content-Length', String(fileStats.size));
    reportStream.on('error', (error) => {
      logger.error(
        { errorCode: error.code || 'UNKNOWN' },
        'Could not stream a stored lab report'
      );
      if (res.headersSent || res.destroyed) {
        res.destroy();
      } else {
        next(new AppError('Report file could not be retrieved', 500));
      }
    });
    reportStream.pipe(res);
  } catch (error) {
    next(error);
  }
}
