import { AuditLog } from '../models/AuditLog.js';
import { LabBooking } from '../models/LabBooking.js';
import { Provider } from '../models/Provider.js';
import { TestCatalog } from '../models/TestCatalog.js';
import { User } from '../models/User.js';
import { addJourneyEvent } from '../services/careJourneyService.js';
import { queueLabBookingStatusEmail } from '../services/emailNotificationService.js';
import { createNotification } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';
import { writeAuditLog } from '../utils/audit.js';

const workStatuses = [
  'requested',
  'confirmed',
  'rejected',
  'sample_collected',
  'processing',
  'completed',
  'awaiting_verification',
  'report_ready',
  'cancelled',
];

const delayStatuses = new Set([
  'requested',
  'confirmed',
  'sample_collected',
  'processing',
  'completed',
  'awaiting_verification',
]);

function validateId(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError('Invalid ID format', 400);
}

function pagination(query) {
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 10);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1) {
    throw new AppError('page and limit must be positive integers', 400);
  }
  const safeLimit = Math.min(50, limit);
  return { page, limit: safeLimit, skip: (page - 1) * safeLimit };
}

function dateRange(query) {
  const range = {};
  if (query.from !== undefined) {
    if (typeof query.from !== 'string' || Number.isNaN(Date.parse(query.from))) {
      throw new AppError('from must be a valid date', 400);
    }
    range.$gte = new Date(query.from);
  }
  if (query.to !== undefined) {
    if (typeof query.to !== 'string' || Number.isNaN(Date.parse(query.to))) {
      throw new AppError('to must be a valid date', 400);
    }
    const to = new Date(query.to);
    if (/^\d{4}-\d{2}-\d{2}$/.test(query.to)) to.setDate(to.getDate() + 1);
    range.$lt = to;
  }
  if (range.$gte && range.$lt && range.$gte >= range.$lt) {
    throw new AppError('from must be earlier than to', 400);
  }
  return range;
}

async function getAssignedLabIds(userId) {
  return Provider.find({
    type: 'laboratory',
    managedBy: userId,
    isActive: true,
  }).distinct('_id');
}

async function requireAssignedBooking(bookingId, userId) {
  validateId(bookingId);
  const booking = await LabBooking.findById(bookingId);
  if (!booking) throw new AppError('Lab booking not found', 404);
  const assigned = await Provider.exists({
    _id: booking.labId,
    type: 'laboratory',
    managedBy: userId,
    isActive: true,
  });
  if (!assigned) throw new AppError('Lab booking not found', 404);
  return booking;
}

async function notifyUser(userId, data) {
  try {
    await createNotification({
      userId,
      relatedModel: data.relatedModel || 'LabBooking',
      relatedId: data.relatedId,
      ...data,
    });
  } catch (error) {
    logger.error({ errorName: error.name, userId: String(userId) }, 'Could not create a laboratory notification');
  }
}

async function notifyBookingStatus(booking) {
  try {
    await queueLabBookingStatusEmail(booking);
  } catch (error) {
    logger.error(
      { errorName: error.name, labBookingId: String(booking._id) },
      'Laboratory status changed, but its email notification could not be queued'
    );
  }
}

async function recordJourneyEvent(booking, type, title) {
  try {
    await addJourneyEvent(String(booking.patientId), {
      type,
      title,
      refModel: 'LabBooking',
      refId: booking._id,
      transitionId: booking.updatedAt?.toISOString(),
    });
  } catch (error) {
    logger.warn(
      { error: error.message, labBookingId: String(booking._id) },
      'Laboratory workflow changed, but its care journey event could not be recorded'
    );
  }
}

export async function getLabWorkboard(req, res, next) {
  try {
    const { page, limit, skip } = pagination(req.query);
    const labIds = await getAssignedLabIds(req.user.id);
    const filter = { labId: { $in: labIds } };

    if (req.query.status !== undefined) {
      if (typeof req.query.status !== 'string') throw new AppError('status must be a text value', 400);
      const statuses = req.query.status.split(',');
      if (statuses.some((status) => !workStatuses.includes(status))) throw new AppError('Invalid booking status', 400);
      filter.status = statuses.length === 1 ? statuses[0] : { $in: statuses };
    }
    const scheduledRange = dateRange(req.query);
    if (Object.keys(scheduledRange).length) filter.scheduledAt = scheduledRange;

    const search = req.query.q;
    if (search !== undefined) {
      if (typeof search !== 'string' || search.length > 100) throw new AppError('q must be text no longer than 100 characters', 400);
      if (search.trim()) {
        const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const matcher = { $regex: safeSearch, $options: 'i' };
        const [patients, tests] = await Promise.all([
          User.find({
            role: 'patient',
            $or: [{ firstName: matcher }, { lastName: matcher }],
          }).select('_id').limit(100).lean(),
          TestCatalog.find({ name: matcher }).select('_id').limit(100).lean(),
        ]);
        filter.$or = [
          { patientId: { $in: patients.map((patient) => patient._id) } },
          { testId: { $in: tests.map((test) => test._id) } },
          { 'bookingDetails.testName': matcher },
        ];
      }
    }

    const [bookings, total] = await Promise.all([
      LabBooking.find(filter)
        .populate('patientId', 'firstName lastName')
        .populate('labId', 'name')
        .populate('testId', 'name category sampleType resultType resultUnit referenceRange')
        .populate('reportId', '_id originalFilename uploadedAt status verificationStatus revision pendingRevision.originalFilename pendingRevision.revisionNumber pendingRevision.revisionReason')
        .sort({ priority: -1, scheduledAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      LabBooking.countDocuments(filter),
    ]);
    const now = new Date();

    res.status(200).json({
      success: true,
      data: {
        bookings: bookings.map((booking) => ({
          ...booking,
          isDelayed: delayStatuses.has(booking.status) && booking.scheduledAt < now,
          bookingDetails: {
            testName: booking.bookingDetails?.testName,
            labName: booking.bookingDetails?.labName,
            ...(booking.collectionType === 'home_collection'
              ? { collectionAddress: booking.bookingDetails?.collectionAddress }
              : {}),
          },
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function decideLabRequest(req, res, next) {
  try {
    const booking = await requireAssignedBooking(req.params.id, req.user.id);
    if (booking.status !== 'requested') throw new AppError('Only pending requests can be accepted or rejected', 409);

    const { status, reason } = req.validatedData;
    const updated = await LabBooking.findOneAndUpdate(
      { _id: booking._id, labId: booking.labId, status: 'requested' },
      {
        $set: {
          status,
          ...(status === 'rejected' ? { rejectionReason: reason } : {}),
        },
      },
      { new: true, runValidators: true }
    );
    if (!updated) throw new AppError('The request changed. Refresh and try again.', 409);

    await writeAuditLog(req, {
      action: status === 'confirmed' ? 'lab_request.accept' : 'lab_request.reject',
      resourceType: 'LabBooking',
      resourceId: booking._id,
      metadata: { status, reason: status === 'rejected' ? reason : undefined },
    });
    await notifyUser(booking.patientId, {
      type: 'lab_booking_updated',
      title: status === 'confirmed' ? 'Lab request accepted' : 'Lab request declined',
      message: status === 'confirmed'
        ? 'The laboratory accepted your diagnostic test request.'
        : `The laboratory declined your diagnostic test request${reason ? `: ${reason}` : '.'}`,
      relatedId: booking._id,
      dedupeKey: `lab-request-decision:${booking._id}:${updated.updatedAt.toISOString()}`,
    });
    await notifyBookingStatus(updated);
    if (status === 'confirmed') await recordJourneyEvent(updated, 'lab_booking_confirmed', 'Lab booking confirmed');
    res.status(200).json({ success: true, data: { booking: updated } });
  } catch (error) {
    next(error);
  }
}

export async function updateSampleCollection(req, res, next) {
  try {
    const booking = await requireAssignedBooking(req.params.id, req.user.id);
    if (booking.status !== 'confirmed') throw new AppError('Sample collection can only be recorded for an accepted request', 409);
    const { status, type, notes, reason } = req.validatedData;
    const now = new Date();
    const sample = status === 'collected'
      ? {
        status,
        type,
        notes: notes || '',
        collectedAt: now,
        collectedBy: req.user.id,
        notCollectedReason: undefined,
      }
      : {
        status,
        notCollectedReason: reason,
        notCollectedAt: now,
        recordedBy: req.user.id,
      };

    const updated = await LabBooking.findOneAndUpdate(
      { _id: booking._id, status: 'confirmed' },
      {
        $set: {
          sample,
          ...(status === 'collected' ? { status: 'sample_collected' } : {}),
        },
      },
      { new: true, runValidators: true }
    );
    if (!updated) throw new AppError('The request changed. Refresh and try again.', 409);

    await writeAuditLog(req, {
      action: status === 'collected' ? 'lab_sample.collect' : 'lab_sample.not_collected',
      resourceType: 'LabBooking',
      resourceId: booking._id,
      metadata: { status, sampleType: type, reason },
    });
    if (status === 'collected') {
      await notifyUser(booking.patientId, {
        type: 'lab_booking_updated',
        title: 'Sample collected',
        message: 'Your diagnostic sample has been collected.',
        relatedId: booking._id,
        dedupeKey: `lab-sample-collected:${booking._id}:${now.toISOString()}`,
      });
      await recordJourneyEvent(updated, 'sample_collected', 'Sample collected');
    }
    await notifyBookingStatus(updated);
    res.status(200).json({ success: true, data: { booking: updated } });
  } catch (error) {
    next(error);
  }
}

export async function updateProcessing(req, res, next) {
  try {
    const booking = await requireAssignedBooking(req.params.id, req.user.id);
    const { action, notes } = req.validatedData;
    if (action === 'start' && booking.status !== 'sample_collected') {
      throw new AppError('Only collected samples can enter processing', 409);
    }
    if (action === 'complete' && booking.status !== 'processing') {
      throw new AppError('Only tests in progress can be completed', 409);
    }

    const now = new Date();
    const updated = await LabBooking.findOneAndUpdate(
      { _id: booking._id, status: booking.status },
      {
        $set: {
          status: action === 'start' ? 'processing' : 'completed',
          ...(action === 'start'
            ? { 'processing.startedAt': now, 'processing.startedBy': req.user.id }
            : { 'processing.completedAt': now }),
          ...(notes !== undefined ? { 'processing.notes': notes } : {}),
        },
      },
      { new: true, runValidators: true }
    );
    if (!updated) throw new AppError('The request changed. Refresh and try again.', 409);

    await writeAuditLog(req, {
      action: action === 'start' ? 'lab_processing.start' : 'lab_processing.complete',
      resourceType: 'LabBooking',
      resourceId: booking._id,
      metadata: { status: updated.status },
    });
    if (action === 'start') await recordJourneyEvent(updated, 'lab_processing', 'Lab test processing');
    await notifyBookingStatus(updated);
    res.status(200).json({ success: true, data: { booking: updated } });
  } catch (error) {
    next(error);
  }
}

export async function saveLabResult(req, res, next) {
  try {
    const booking = await requireAssignedBooking(req.params.id, req.user.id);
    if (!['processing', 'completed'].includes(booking.status)) {
      throw new AppError('Results can only be entered while processing or after completion', 409);
    }
    if (booking.testResult?.status === 'submitted') {
      throw new AppError('Submitted test results cannot be edited', 409);
    }

    const test = await TestCatalog.findById(booking.testId).select('resultType resultUnit referenceRange');
    if (!test) throw new AppError('The selected test definition is unavailable', 409);
    const { value, unit, referenceRange, observations, submit } = req.validatedData;
    if (test.resultType === 'numeric' && typeof value !== 'number') {
      throw new AppError('This test requires a numeric result', 400);
    }
    if (test.resultType === 'text' && typeof value !== 'string') {
      throw new AppError('This test requires a text result', 400);
    }
    if (test.resultUnit && unit && unit !== test.resultUnit) {
      throw new AppError('Result unit must match the selected test definition', 400);
    }
    if (test.referenceRange && referenceRange && referenceRange !== test.referenceRange) {
      throw new AppError('Reference range must match the selected test definition', 400);
    }
    if (submit && booking.status !== 'completed') {
      throw new AppError('Complete processing before submitting test results', 409);
    }

    const now = new Date();
    const updated = await LabBooking.findOneAndUpdate(
      { _id: booking._id, status: booking.status, 'testResult.status': { $ne: 'submitted' } },
      {
        $set: {
          status: booking.status,
          testResult: {
            value,
            unit: test.resultUnit || unit || '',
            referenceRange: test.referenceRange || referenceRange || '',
            observations: observations || '',
            status: submit ? 'submitted' : 'draft',
            enteredBy: req.user.id,
            updatedAt: now,
            ...(submit ? { submittedAt: now } : {}),
          },
        },
      },
      { new: true, runValidators: true }
    );
    if (!updated) throw new AppError('The result changed. Refresh and try again.', 409);

    await writeAuditLog(req, {
      action: submit ? 'lab_result.submit' : 'lab_result.save',
      resourceType: 'LabBooking',
      resourceId: booking._id,
      metadata: { status: updated.testResult.status },
    });
    if (submit) await notifyBookingStatus(updated);
    res.status(200).json({ success: true, data: { booking: updated } });
  } catch (error) {
    next(error);
  }
}

export async function getMyLabActivity(req, res, next) {
  try {
    const activity = await AuditLog.find({
      actorId: req.user.id,
      resourceType: { $in: ['LabBooking', 'LabReport'] },
      action: { $regex: /^lab_(request|sample|processing|result|report)\./ },
    })
      .select('action resourceType resourceId createdAt success')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
    res.status(200).json({ success: true, data: { activity } });
  } catch (error) {
    next(error);
  }
}
