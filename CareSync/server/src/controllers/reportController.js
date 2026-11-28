import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from '../config/env.js';
import { LabBooking } from '../models/LabBooking.js';
import { LabReport } from '../models/LabReport.js';
import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { findActiveConsent } from '../services/consentService.js';
import { addJourneyEvent } from '../services/careJourneyService.js';
import { createNotification } from '../services/notificationService.js';
import { queueLabBookingStatusEmail } from '../services/emailNotificationService.js';
import { writeAuditLog } from '../utils/audit.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

const SERVER_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function reportDirectory() {
  return path.isAbsolute(env.REPORT_STORAGE_DIR)
    ? env.REPORT_STORAGE_DIR
    : path.resolve(SERVER_ROOT, env.REPORT_STORAGE_DIR);
}

async function resolveReadableReportPath(storedFilename) {
  const primaryPath = path.join(reportDirectory(), storedFilename);
  try {
    await access(primaryPath, constants.R_OK);
    return primaryPath;
  } catch (primaryError) {
    const cwdPath = path.resolve(process.cwd(), env.REPORT_STORAGE_DIR, storedFilename);
    if (cwdPath !== primaryPath) {
      try {
        await access(cwdPath, constants.R_OK);
        return cwdPath;
      } catch {
        // Fall through and report primary error
      }
    }
    return primaryPath;
  }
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

async function createNotificationSafely(notification) {
  try {
    await createNotification(notification);
  } catch (error) {
    logger.error(
      { errorName: error.name, userId: String(notification.userId), relatedId: String(notification.relatedId || '') },
      'Report workflow changed, but a notification could not be recorded'
    );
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

export async function uploadReport(req, res, next) {
  let storedPath;
  let previousPath;
  let report;
  let existingReport;
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.bookingId)) throw new AppError('Invalid booking ID format', 400);
    if (!req.file) throw new AppError('A PDF report file is required', 400);
    if (req.file.mimetype !== 'application/pdf' || !req.file.buffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new AppError('The uploaded file is not a valid PDF report', 400);
    }

    const booking = await LabBooking.findById(req.params.bookingId);
    if (!booking) throw new AppError('Lab booking not found', 404);
    if (req.user.role !== 'admin' && !(await Provider.exists({
      _id: booking.labId,
      type: 'laboratory',
      managedBy: req.user.id,
      isActive: true,
    }))) {
      throw new AppError('Access denied', 403);
    }
    if (booking.status !== 'awaiting_verification' || booking.testResult?.status !== 'submitted') {
      throw new AppError('Submit the completed test result before uploading a report for verification', 409);
    }
    existingReport = booking.reportId
      ? await LabReport.findOne({ _id: booking.reportId, labBookingId: booking._id })
      : null;
    if (existingReport && existingReport.verificationStatus !== 'rejected') {
      throw new AppError('A report is already on file and cannot be replaced in its current state', 409);
    }

    const storedFilename = `${randomUUID()}.pdf`;
    const directory = reportDirectory();
    storedPath = path.join(directory, storedFilename);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(storedPath, req.file.buffer, { flag: 'wx', mode: 0o600 });

    const reportFields = {
      uploadedBy: req.user.id,
      storedFilename,
      originalFilename: path.basename(req.file.originalname || 'report.pdf').slice(0, 255),
      mimeType: 'application/pdf',
      fileSize: req.file.size,
      summary: req.validatedData.summary,
      uploadedAt: new Date(),
      verificationStatus: 'draft',
      submittedAt: undefined,
      verifiedAt: undefined,
      verifiedBy: undefined,
      verificationReason: undefined,
    };

    if (existingReport) {
      previousPath = path.join(reportDirectory(), existingReport.storedFilename);
      report = await LabReport.findOneAndUpdate(
        { _id: existingReport._id, verificationStatus: 'rejected' },
        { $set: reportFields },
        { new: true, runValidators: true }
      );
      if (!report) throw new AppError('The report changed before it could be replaced', 409);
    } else {
      report = await LabReport.create({
        labBookingId: booking._id,
        patientId: booking.patientId,
        labId: booking.labId,
        ...reportFields,
      });

      const linkedBooking = await LabBooking.findOneAndUpdate(
        { _id: booking._id, status: 'awaiting_verification', reportId: null },
        { $set: { reportId: report._id } },
        { new: true, runValidators: true }
      );
      if (!linkedBooking) throw new AppError('The booking changed before the report could be linked', 409);
    }

    await writeAuditLog(req, {
      action: 'lab_report.upload',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: { labBookingId: String(booking._id), fileSize: req.file.size },
    });
    if (previousPath) await removeStoredFile(previousPath);
    res.status(201).json({ success: true, data: { report } });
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

export async function submitReportForVerification(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid report ID format', 400);
    const report = await LabReport.findById(req.params.id);
    if (!report) throw new AppError('Report not found', 404);
    const assignedLab = await Provider.exists({
      _id: report.labId,
      type: 'laboratory',
      managedBy: req.user.id,
      isActive: true,
    });
    if (!assignedLab) throw new AppError('Report not found', 404);
    if (report.verificationStatus !== 'draft') {
      throw new AppError('Only draft reports can be submitted for verification', 409);
    }
    const booking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      labId: report.labId,
      reportId: report._id,
      status: 'awaiting_verification',
      'testResult.status': 'submitted',
    });
    if (!booking) throw new AppError('The completed booking and submitted test result are required', 409);

    const submitted = await LabReport.findOneAndUpdate(
      { _id: report._id, verificationStatus: 'draft' },
      { $set: { verificationStatus: 'pending_verification', submittedAt: new Date() } },
      { new: true, runValidators: true }
    );
    if (!submitted) throw new AppError('The report changed. Refresh and try again.', 409);

    await writeAuditLog(req, {
      action: 'lab_report.submit',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: { labBookingId: String(booking._id) },
    });
    const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
    await Promise.all(admins.map((admin) => createNotificationSafely({
      userId: admin._id,
      type: 'general',
      title: 'Lab report awaits verification',
      message: 'A completed laboratory report has been submitted for review.',
      relatedModel: 'LabReport',
      relatedId: report._id,
      dedupeKey: `lab-report-review:${report._id}`,
    })));
    res.status(200).json({ success: true, data: { report: submitted } });
  } catch (error) {
    next(error);
  }
}

export async function getVerificationQueue(req, res, next) {
  try {
    const reports = await LabReport.find({ verificationStatus: 'pending_verification' })
      .populate('patientId', 'firstName lastName')
      .populate('labId', 'name')
      .populate({
        path: 'labBookingId',
        select: 'scheduledAt status testId',
        populate: { path: 'testId', select: 'name category' },
      })
      .select('_id labBookingId patientId labId originalFilename fileSize summary submittedAt')
      .sort({ submittedAt: 1 })
      .limit(100)
      .lean();
    res.status(200).json({ success: true, data: { reports } });
  } catch (error) {
    next(error);
  }
}

export async function verifyReport(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid report ID format', 400);
    const { status, reason } = req.validatedData;
    const report = await LabReport.findOne({
      _id: req.params.id,
      verificationStatus: 'pending_verification',
    });
    if (!report) throw new AppError('Pending report not found', 404);
    const booking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      labId: report.labId,
      reportId: report._id,
      status: 'awaiting_verification',
      'testResult.status': 'submitted',
    });
    if (!booking) throw new AppError('The report is not linked to an eligible booking', 409);

    const now = new Date();
    const nextBookingStatus = status === 'approved' ? 'report_ready' : 'completed';
    const updatedBooking = await LabBooking.findOneAndUpdate(
      { _id: booking._id, status: 'awaiting_verification', reportId: report._id },
      {
        $set: {
          status: nextBookingStatus,
          ...(status === 'rejected' ? { 'testResult.status': 'draft' } : {}),
        },
      },
      { new: true, runValidators: true }
    );
    if (!updatedBooking) throw new AppError('The booking changed before review completed', 409);

    const verifiedReport = await LabReport.findOneAndUpdate(
      { _id: report._id, verificationStatus: 'pending_verification' },
      {
        $set: {
          verificationStatus: status,
          verificationReason: status === 'rejected' ? reason : undefined,
          verifiedAt: now,
          verifiedBy: req.user.id,
        },
      },
      { new: true, runValidators: true }
    );
    if (!verifiedReport) {
      await LabBooking.findOneAndUpdate(
        { _id: booking._id, status: nextBookingStatus, reportId: report._id },
        {
          $set: {
            status: 'awaiting_verification',
            ...(status === 'rejected' ? { 'testResult.status': 'submitted' } : {}),
          },
        },
        { new: true, runValidators: true }
      );
      throw new AppError('The report changed before review completed', 409);
    }

    await writeAuditLog(req, {
      action: status === 'approved' ? 'lab_report.approve' : 'lab_report.reject',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: { labBookingId: String(booking._id), reason: status === 'rejected' ? reason : undefined },
    });
    if (status === 'approved') {
      try {
        await addJourneyEvent(String(booking.patientId), {
          type: 'report_ready',
          title: 'Diagnostic report ready',
          refModel: 'LabBooking',
          refId: booking._id,
          transitionId: now.toISOString(),
        });
      } catch (error) {
        logger.warn(
          { error: error.message, labBookingId: String(booking._id) },
          'Report was approved, but its care journey event could not be recorded'
        );
      }
      await createNotificationSafely({
        userId: booking.patientId,
        type: 'report_ready',
        title: 'Your lab report is ready',
        message: 'Your verified diagnostic report is now available in Medical Records.',
        relatedModel: 'LabReport',
        relatedId: report._id,
        dedupeKey: `lab-report-approved:${report._id}`,
      });
      await queueBookingEmailSafely(updatedBooking);
      const lab = await Provider.findById(report.labId).select('managedBy').lean();
      if (lab?.managedBy) {
        await createNotificationSafely({
          userId: lab.managedBy,
          type: 'lab_report_approved',
          title: 'Lab report approved',
          message: 'Your submitted diagnostic report passed verification.',
          relatedModel: 'LabReport',
          relatedId: report._id,
          dedupeKey: `lab-report-approved-staff:${report._id}`,
        });
      }
    } else {
      const lab = await Provider.findById(report.labId).select('managedBy').lean();
      if (lab?.managedBy) {
        await createNotificationSafely({
          userId: lab.managedBy,
          type: 'lab_verification_rejected',
          title: 'Lab report needs revision',
          message: `A submitted report was returned for revision: ${reason}`,
          relatedModel: 'LabReport',
          relatedId: report._id,
          dedupeKey: `lab-report-rejected:${report._id}:${now.toISOString()}`,
        });
      }
    }

    res.status(200).json({ success: true, data: { report: verifiedReport, booking: updatedBooking } });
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
        { verificationStatus: 'approved' },
        { verificationStatus: { $exists: false } },
      ],
    })
      .select('_id labBookingId originalFilename mimeType fileSize summary uploadedAt')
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
      .select('_id patientId labId labBookingId storedFilename mimeType originalFilename verificationStatus');
    if (!report) throw new AppError('Report not found', 404);

    const reportBooking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      labId: report.labId,
      reportId: report._id,
    }).select('status labId');
    const isPublished = reportBooking?.status === 'report_ready'
      && (!report.verificationStatus || report.verificationStatus === 'approved');
    const isPatientOwner = report.patientId.toString() === req.user.id;
    const isPatient = isPatientOwner && isPublished;
    let consent = !isPatientOwner && isPublished && req.user.role === 'doctor'
      ? await findActiveConsent({
        recipientId: req.user.id,
        patientId: report.patientId.toString(),
        recordType: 'LabReport',
        recordId: report._id,
      })
      : null;
    const isAdmin = req.user.role === 'admin';
    const managesLab = Boolean(reportBooking) && !isPatient && !consent && !isAdmin && req.user.role === 'lab_staff'
      ? await Provider.exists({
        _id: report.labId,
        type: 'laboratory',
        managedBy: req.user.id,
        isActive: true,
      })
      : false;
    const allowed = isPatient || Boolean(consent) || isAdmin || Boolean(managesLab);
    await writeAuditLog(req, {
      action: 'report.access',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: { consentGranted: Boolean(consent), labManagerAccess: Boolean(managesLab), reportPublished: isPublished },
      success: allowed,
      failureReason: allowed ? undefined : 'Published patient ownership, lab assignment, administrator role, or active recipient consent required',
    });
    if (!allowed) throw new AppError('Access denied', 403);

    if (!/^(?:demo-)?[\da-f-]+\.pdf$/i.test(report.storedFilename || '')) throw new AppError('Report file not found', 404);
    const storedPath = await resolveReadableReportPath(report.storedFilename);
    res
      .type('application/pdf')
      .set('Content-Disposition', `attachment; filename="lab-report-${report._id}.pdf"`)
      .set('Cache-Control', 'private, no-store')
      .set('X-Content-Type-Options', 'nosniff');
    res.sendFile(storedPath, (error) => {
      if (error && !res.headersSent) {
        res.type('application/json');
        next(new AppError('Report file could not be retrieved', error.code === 'ENOENT' ? 404 : 500));
      }
    });
  } catch (error) {
    next(error);
  }
}
