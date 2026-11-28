import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { LabBooking } from '../models/LabBooking.js';
import { LabReport } from '../models/LabReport.js';
import { Provider } from '../models/Provider.js';
import { findActiveConsent } from '../services/consentService.js';
import { writeAuditLog } from '../utils/audit.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

function reportDirectory() {
  return path.resolve(process.cwd(), env.REPORT_STORAGE_DIR);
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

export async function uploadReport(req, res, next) {
  let storedPath;
  let report;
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
    }))) {
      throw new AppError('Access denied', 403);
    }
    if (booking.status !== 'processing') {
      throw new AppError('A report can only be uploaded while the booking is processing', 409);
    }
    if (booking.reportId) throw new AppError('A report has already been uploaded for this booking', 409);

    const storedFilename = `${randomUUID()}.pdf`;
    const directory = reportDirectory();
    storedPath = path.join(directory, storedFilename);
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await writeFile(storedPath, req.file.buffer, { flag: 'wx', mode: 0o600 });

    report = await LabReport.create({
      labBookingId: booking._id,
      patientId: booking.patientId,
      labId: booking.labId,
      uploadedBy: req.user.id,
      storedFilename,
      originalFilename: path.basename(req.file.originalname || 'report.pdf').slice(0, 255),
      mimeType: 'application/pdf',
      fileSize: req.file.size,
      summary: req.validatedData.summary,
    });

    const linkedBooking = await LabBooking.findOneAndUpdate(
      { _id: booking._id, status: 'processing', reportId: null },
      { $set: { reportId: report._id } },
      { new: true, runValidators: true }
    );
    if (!linkedBooking) throw new AppError('The booking changed before the report could be linked', 409);

    await writeAuditLog(req, {
      action: 'report.upload',
      resourceType: 'LabReport',
      resourceId: report._id,
      metadata: { labBookingId: String(booking._id), fileSize: req.file.size },
    });
    res.status(201).json({ success: true, data: { report } });
  } catch (error) {
    if (report?._id) {
      try {
        await LabBooking.updateOne(
          { _id: report.labBookingId, reportId: report._id },
          { $set: { reportId: null } }
        );
        await LabReport.deleteOne({ _id: report._id });
      } catch (cleanupError) {
        logger.error(
          { error: cleanupError.message, labReportId: String(report._id) },
          'Could not roll back an unlinked lab report'
        );
      }
    }
    if (storedPath) await removeStoredFile(storedPath);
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
      .select('_id patientId labId labBookingId storedFilename mimeType originalFilename');
    if (!report) throw new AppError('Report not found', 404);

    const reportBooking = await LabBooking.findOne({
      _id: report.labBookingId,
      patientId: report.patientId,
      reportId: report._id,
    }).select('status');
    const isPublished = reportBooking?.status === 'report_ready';
    const isPatientOwner = report.patientId.toString() === req.user.id;
    const isPatient = isPatientOwner && isPublished;
    const consent = !isPatientOwner && isPublished && req.user.role === 'doctor'
      ? await findActiveConsent({
        recipientId: req.user.id,
        patientId: report.patientId.toString(),
        recordType: 'LabReport',
        recordId: report._id,
      })
      : null;
    const isAdmin = req.user.role === 'admin';
    const managesLab = !isPatient && !consent && !isAdmin && req.user.role === 'lab_staff'
      ? await Provider.exists({ _id: report.labId, type: 'laboratory', managedBy: req.user.id })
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
    const storedPath = path.join(reportDirectory(), report.storedFilename);
    res.type('application/pdf').set('Content-Disposition', `attachment; filename="lab-report-${report._id}.pdf"`);
    res.sendFile(storedPath, (error) => {
      if (error && !res.headersSent) next(new AppError('Report file could not be retrieved', error.code === 'ENOENT' ? 404 : 500));
    });
  } catch (error) {
    next(error);
  }
}
