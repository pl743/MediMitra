import { Appointment } from '../models/Appointment.js';
import { LabBooking } from '../models/LabBooking.js';
import { ConsentRecord } from '../models/ConsentRecord.js';
import { LabReport } from '../models/LabReport.js';
import { User } from '../models/User.js';
import { createNotification } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { isPublishedLabReport } from '../utils/labReport.js';
import { writeAuditLog } from '../utils/audit.js';
import { logger } from '../utils/logger.js';

const MAX_CONSENT_DURATION_MS = 365 * 24 * 60 * 60 * 1000;

export async function createConsent(req, res, next) {
  try {
    const { recipientId, recordType, recordId, expiresAt } = req.validatedData;
    const expiration = new Date(expiresAt);
    const now = new Date();
    if (expiration <= now || expiration.getTime() > now.getTime() + MAX_CONSENT_DURATION_MS) {
      throw new AppError('Consent expiry must be in the next 365 days', 400);
    }

    const recipient = await User.findOne({
      _id: recipientId,
      role: 'doctor',
      isActive: true,
      isVerified: true,
    });
    if (!recipient) throw new AppError('An active doctor recipient is required', 400);

    const record = recordType === 'Appointment'
      ? await Appointment.findOne({ _id: recordId, patientId: req.user.id }).select('_id')
      : await LabReport.findOne({ _id: recordId, patientId: req.user.id }).select('_id labBookingId status verificationStatus');
    if (!record) throw new AppError('Record not found for this patient', 404);
    if (recordType === 'LabReport' && (!isPublishedLabReport(record) || !(await LabBooking.exists({
      _id: record.labBookingId,
      patientId: req.user.id,
      reportId: recordId,
      status: 'report_ready',
    })))) {
      throw new AppError('Lab report is not yet available', 409);
    }

    const existing = await ConsentRecord.findOne({
      patientId: req.user.id,
      recipientId,
      recordType,
      recordId,
      isRevoked: false,
      expiresAt: { $gt: now },
    });
    if (existing) throw new AppError('An active consent already exists for this record and doctor', 409);

    const consent = await ConsentRecord.create({
      patientId: req.user.id,
      recipientId,
      recordType,
      recordId,
      expiresAt: expiration,
    });
    await writeAuditLog(req, {
      action: 'consent.create',
      resourceType: recordType,
      resourceId: recordId,
      metadata: { consentId: String(consent._id), recipientId: String(recipientId) },
    });
    try {
      await createNotification({
        userId: recipientId,
        type: 'general',
        title: 'A patient shared a medical record',
        message: 'A patient has shared a specific medical record with you. Open Medical Records in your Doctor Dashboard to review it.',
        dedupeKey: `record-shared:${consent._id}`,
      });
    } catch (error) {
      logger.warn(
        { error: error.message, consentId: String(consent._id), recipientId },
        'Could not notify doctor about a newly shared medical record'
      );
    }
    res.status(201).json({ success: true, data: { consent } });
  } catch (error) {
    next(error);
  }
}

export async function getMyConsents(req, res, next) {
  try {
    const consents = await ConsentRecord.find({ patientId: req.user.id })
      .populate('recipientId', 'firstName lastName')
      .sort({ createdAt: -1 })
      .lean();
    res.status(200).json({ success: true, data: { consents } });
  } catch (error) {
    next(error);
  }
}

export async function getSharedRecords(req, res, next) {
  try {
    const consents = await ConsentRecord.find({ recipientId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();
    const now = new Date();
    const records = [];

    for (const consent of consents) {
      const base = {
        consentId: String(consent._id),
        recordType: consent.recordType,
        sharedAt: consent.createdAt,
        expiresAt: consent.expiresAt,
      };

      if (consent.isRevoked) {
        records.push({ ...base, status: 'revoked' });
        continue;
      }
      if (new Date(consent.expiresAt) <= now) {
        records.push({ ...base, status: 'expired' });
        continue;
      }

      if (consent.recordType === 'Appointment') {
        const appointment = await Appointment.findOne({
          _id: consent.recordId,
          patientId: consent.patientId,
        }).select('_id bookingDetails status');
        if (!appointment) continue;

        const patient = await User.findById(consent.patientId).select('firstName lastName');
        if (!patient) continue;

        records.push({
          ...base,
          recordId: String(appointment._id),
          recordName: 'Appointment record',
          recordTypeLabel: 'Appointment',
          patientName: [patient.firstName, patient.lastName].filter(Boolean).join(' ') || 'Patient',
          status: 'active',
          appointment: {
            status: appointment.status,
            date: appointment.bookingDetails?.slotStartTime || null,
          },
        });
        continue;
      }

      const report = await LabReport.findOne({
        _id: consent.recordId,
        patientId: consent.patientId,
      }).select('_id labBookingId originalFilename uploadedAt status verificationStatus');
      if (!report) continue;

      const booking = await LabBooking.findOne({
        _id: report.labBookingId,
        patientId: consent.patientId,
        reportId: report._id,
      }).select('status');
      if (booking?.status !== 'report_ready' || !isPublishedLabReport(report)) {
        records.push({ ...base, status: 'unpublished' });
        continue;
      }

      const patient = await User.findById(consent.patientId).select('firstName lastName');
      if (!patient) continue;

      records.push({
        ...base,
        recordId: String(report._id),
        recordName: report.originalFilename || 'Lab report',
        recordTypeLabel: 'Lab report',
        patientName: [patient.firstName, patient.lastName].filter(Boolean).join(' ') || 'Patient',
        status: 'active',
      });
    }

    res.status(200).json({ success: true, data: { records } });
  } catch (error) {
    next(error);
  }
}

export async function revokeConsent(req, res, next) {
  try {
    const consent = await ConsentRecord.findOneAndUpdate(
      { _id: req.params.id, patientId: req.user.id, isRevoked: false },
      { $set: { isRevoked: true, revokedAt: new Date() } },
      { new: true }
    );
    if (!consent) throw new AppError('Active consent not found', 404);
    await writeAuditLog(req, {
      action: 'consent.revoke',
      resourceType: consent.recordType,
      resourceId: consent.recordId,
      metadata: { consentId: String(consent._id), recipientId: String(consent.recipientId) },
    });
    res.status(200).json({ success: true, data: { consent } });
  } catch (error) {
    next(error);
  }
}
