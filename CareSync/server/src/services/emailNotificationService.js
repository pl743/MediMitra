import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { queueEmailSafely } from './emailOutboxService.js';
import { logger } from '../utils/logger.js';

function getFullName(user) {
  return `${user.firstName} ${user.lastName}`.trim();
}

function formatDateTime(dateValue) {
  if (!dateValue) return '';
  return new Date(dateValue).toLocaleString('en-US', {
    timeZone: 'UTC',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function statusLabel(status) {
  return status.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function queueToUser({
  userId,
  expectedRole,
  eventType,
  relatedRecordId,
  idempotencyKey,
  message,
  details = [],
}) {
  try {
    const user = await User.findById(userId).select('firstName lastName email role isActive').lean();
    if (!user || user.role !== expectedRole || !user.isActive || !user.email) {
      logger.warn(
        { eventType, recordId: String(relatedRecordId) },
        'Transactional email recipient is unavailable or has an unexpected role'
      );
      return false;
    }

    return queueEmailSafely({
      recipient: user.email,
      eventType,
      relatedRecordId,
      idempotencyKey,
      data: {
        recipientName: getFullName(user),
        message,
        details,
      },
    });
  } catch (error) {
    logger.error(
      { eventType, recordId: String(relatedRecordId), errorName: error.name },
      'Could not prepare a transactional email'
    );
    return false;
  }
}

export async function queueWelcomeEmail(user) {
  return queueEmailSafely({
    recipient: user.email,
    eventType: 'welcome',
    relatedRecordId: user._id,
    idempotencyKey: `welcome:${user._id}`,
    data: {
      recipientName: getFullName(user),
      message: 'Your MediMitra account is ready. Sign in to manage your healthcare bookings.',
    },
  });
}

export async function queueAppointmentRequestedEmails(appointment) {
  const appointmentId = appointment._id;
  const scheduledAt = formatDateTime(appointment.bookingDetails?.slotStartTime);
  const doctorName = appointment.bookingDetails?.doctorName || 'your doctor';
  const dateDetails = scheduledAt ? [{ label: 'Date and time (UTC)', value: scheduledAt }] : [];

  await Promise.all([
    queueToUser({
      userId: appointment.patientId,
      expectedRole: 'patient',
      eventType: 'appointment_requested_patient',
      relatedRecordId: appointmentId,
      idempotencyKey: `appointment-requested:patient:${appointmentId}`,
      message: 'We received your appointment request. It is waiting for the doctor to respond.',
      details: [{ label: 'Doctor', value: doctorName }, ...dateDetails],
    }),
    queueToUser({
      userId: appointment.doctorId,
      expectedRole: 'doctor',
      eventType: 'appointment_requested_doctor',
      relatedRecordId: appointmentId,
      idempotencyKey: `appointment-requested:doctor:${appointmentId}`,
      message: 'A patient has requested an appointment. Sign in to review the request.',
      details: dateDetails,
    }),
  ]);
}

export async function queueAppointmentStatusEmail(appointment, eventType) {
  const messages = {
    appointment_approved: {
      status: 'Approved',
      message: 'Your appointment has been approved.',
    },
    appointment_rejected: {
      status: 'Declined',
      message: 'The doctor could not accept this appointment request.',
    },
    appointment_cancelled: {
      status: 'Cancelled',
      message: 'Your appointment was cancelled.',
    },
  };
  const event = messages[eventType];
  if (!event) return false;

  const appointmentId = appointment._id;
  const transitionId = appointment.updatedAt?.toISOString() || String(appointmentId);
  const scheduledAt = formatDateTime(appointment.bookingDetails?.slotStartTime);
  const details = [
    { label: 'Doctor', value: appointment.bookingDetails?.doctorName || 'Your doctor' },
    ...(scheduledAt ? [{ label: 'Date and time (UTC)', value: scheduledAt }] : []),
    { label: 'Status', value: event.status },
  ];

  return queueToUser({
    userId: appointment.patientId,
    expectedRole: 'patient',
    eventType,
    relatedRecordId: appointmentId,
    idempotencyKey: `${eventType}:${appointmentId}:${transitionId}`,
    message: event.message,
    details,
  });
}

export async function queueLabBookingRequestedEmails(booking, lab) {
  const bookingId = booking._id;
  const scheduledAt = formatDateTime(booking.scheduledAt);
  const details = [
    { label: 'Laboratory', value: lab.name },
    ...(scheduledAt ? [{ label: 'Date and time (UTC)', value: scheduledAt }] : []),
    { label: 'Status', value: 'Requested' },
  ];
  const jobs = [
    queueToUser({
      userId: booking.patientId,
      expectedRole: 'patient',
      eventType: 'lab_booking_requested_patient',
      relatedRecordId: bookingId,
      idempotencyKey: `lab-booking-requested:patient:${bookingId}`,
      message: 'Your lab booking request was submitted successfully.',
      details,
    }),
  ];

  if (lab.managedBy) {
    jobs.push(queueToUser({
      userId: lab.managedBy,
      expectedRole: 'lab_staff',
      eventType: 'lab_booking_requested_staff',
      relatedRecordId: bookingId,
      idempotencyKey: `lab-booking-requested:staff:${bookingId}`,
      message: 'A new booking request was assigned to your laboratory. Sign in to review it.',
      details: scheduledAt ? [{ label: 'Date and time (UTC)', value: scheduledAt }] : [],
    }));
  }

  await Promise.all(jobs);
}

export async function queueLabBookingStatusEmail(booking) {
  let labName = booking.bookingDetails?.labName || 'your laboratory';
  try {
    const lab = await Provider.findById(booking.labId).select('name type').lean();
    if (lab?.type === 'laboratory') labName = lab.name;
  } catch (error) {
    logger.error(
      { recordId: String(booking._id), errorName: error.name },
      'Could not load the laboratory name for a booking email'
    );
  }

  const isReportReady = booking.status === 'report_ready';
  const eventType = isReportReady ? 'lab_report_ready' : 'lab_booking_status';
  const transitionId = booking.updatedAt?.toISOString() || String(booking._id);
  const scheduledAt = formatDateTime(booking.scheduledAt);

  return queueToUser({
    userId: booking.patientId,
    expectedRole: 'patient',
    eventType,
    relatedRecordId: booking._id,
    idempotencyKey: `${eventType}:${booking._id}:${booking.status}:${transitionId}`,
    message: isReportReady
      ? 'Your report is ready. Sign in to MediMitra to access it securely.'
      : 'Your lab booking has a new status. Sign in to view the latest details.',
    details: [
      { label: 'Laboratory', value: labName },
      ...(scheduledAt ? [{ label: 'Date and time (UTC)', value: scheduledAt }] : []),
      { label: 'Status', value: statusLabel(booking.status) },
    ],
  });
}

export async function queueReservationRequestedEmails(reservation) {
  let pharmacy;
  try {
    pharmacy = await Provider.findById(reservation.pharmacyId)
      .select('name type managedBy')
      .lean();
  } catch (error) {
    logger.error(
      { recordId: String(reservation._id), errorName: error.name },
      'Could not load the pharmacy for a reservation email'
    );
  }

  const reservationId = reservation._id;
  const details = [
    { label: 'Pharmacy', value: pharmacy?.name || 'Your pharmacy' },
    { label: 'Status', value: 'Pending' },
  ];
  const jobs = [
    queueToUser({
      userId: reservation.patientId,
      expectedRole: 'patient',
      eventType: 'reservation_status',
      relatedRecordId: reservationId,
      idempotencyKey: `reservation-requested:patient:${reservationId}`,
      message: 'Your medicine reservation request was sent to the pharmacy.',
      details,
    }),
  ];

  if (pharmacy?.type === 'pharmacy' && pharmacy.managedBy) {
    jobs.push(queueToUser({
      userId: pharmacy.managedBy,
      expectedRole: 'pharmacist',
      eventType: 'reservation_requested_staff',
      relatedRecordId: reservationId,
      idempotencyKey: `reservation-requested:staff:${reservationId}`,
      message: 'A new medicine reservation request was assigned to your pharmacy. Sign in to review it.',
    }));
  }

  await Promise.all(jobs);
}

export async function queueReservationStatusEmail(reservation) {
  const reservationId = reservation._id;
  const transitionId = reservation.updatedAt?.toISOString() || String(reservation.respondedAt || reservationId);
  return queueToUser({
    userId: reservation.patientId,
    expectedRole: 'patient',
    eventType: 'reservation_status',
    relatedRecordId: reservationId,
    idempotencyKey: `reservation-status:${reservationId}:${reservation.status}:${transitionId}`,
    message: 'Your medicine reservation has a new status. Sign in to view the latest details.',
    details: [{ label: 'Status', value: statusLabel(reservation.status) }],
  });
}

export async function queuePrescriptionAvailableEmail(prescription) {
  return queueToUser({
    userId: prescription.patientId,
    expectedRole: 'patient',
    eventType: 'prescription_available',
    relatedRecordId: prescription._id,
    idempotencyKey: `prescription-available:${prescription._id}`,
    message: 'A prescription is available in your account. Sign in to view it securely.',
  });
}
