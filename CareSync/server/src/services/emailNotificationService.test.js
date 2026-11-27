import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../models/User.js', () => ({
  User: { findById: vi.fn() },
}));
vi.mock('../models/Provider.js', () => ({
  Provider: { findById: vi.fn() },
}));
vi.mock('./emailOutboxService.js', () => ({
  queueEmailSafely: vi.fn(),
}));

import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { queueEmailSafely } from './emailOutboxService.js';
import {
  queueAppointmentRequestedEmails,
  queueAppointmentStatusEmail,
  queueLabBookingRequestedEmails,
  queueLabBookingStatusEmail,
  queuePrescriptionAvailableEmail,
  queueReservationRequestedEmails,
  queueReservationStatusEmail,
  queueWelcomeEmail,
} from './emailNotificationService.js';

const users = {
  patient: {
    _id: 'patient-id',
    firstName: 'Pat',
    lastName: 'Patient',
    email: 'patient@example.com',
    role: 'patient',
    isActive: true,
  },
  doctor: {
    _id: 'doctor-id',
    firstName: 'Doc',
    lastName: 'Doctor',
    email: 'doctor@example.com',
    role: 'doctor',
    isActive: true,
  },
  labStaff: {
    _id: 'lab-staff-id',
    firstName: 'Lab',
    lastName: 'Staff',
    email: 'lab@example.com',
    role: 'lab_staff',
    isActive: true,
  },
  pharmacist: {
    _id: 'pharmacist-id',
    firstName: 'Pharmacy',
    lastName: 'Staff',
    email: 'pharmacy@example.com',
    role: 'pharmacist',
    isActive: true,
  },
};

function mockUserLookup() {
  User.findById.mockImplementation((id) => ({
    select: () => ({
      lean: async () => Object.values(users).find((user) => user._id === String(id)),
    }),
  }));
}

describe('email notification events', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUserLookup();
    queueEmailSafely.mockResolvedValue(true);
  });

  it('queues a welcome message once per registered account', async () => {
    await queueWelcomeEmail(users.patient);

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      recipient: 'patient@example.com',
      eventType: 'welcome',
      idempotencyKey: 'welcome:patient-id',
    }));
  });

  it('queues the appointment request to the patient and assigned doctor', async () => {
    const appointment = {
      _id: 'appointment-id',
      patientId: 'patient-id',
      doctorId: 'doctor-id',
      reasonForVisit: 'private medical details',
      bookingDetails: {
        doctorName: 'Dr. Doctor',
        slotStartTime: new Date('2026-03-01T10:00:00.000Z'),
      },
    };

    await queueAppointmentRequestedEmails(appointment);

    const queuedEvents = queueEmailSafely.mock.calls.map(([job]) => job.eventType);
    expect(queuedEvents).toEqual([
      'appointment_requested_patient',
      'appointment_requested_doctor',
    ]);
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private medical details');
  });

  it.each([
    ['appointment_approved', 'Approved'],
    ['appointment_rejected', 'Declined'],
    ['appointment_cancelled', 'Cancelled'],
  ])('queues the patient appointment %s status', async (eventType, status) => {
    await queueAppointmentStatusEmail({
      _id: 'appointment-id',
      patientId: 'patient-id',
      updatedAt: new Date('2026-03-01T09:00:00.000Z'),
      bookingDetails: {
        doctorName: 'Dr. Doctor',
        slotStartTime: new Date('2026-03-01T10:00:00.000Z'),
      },
    }, eventType);

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      eventType,
      data: expect.objectContaining({
        details: expect.arrayContaining([expect.objectContaining({ label: 'Status', value: status })]),
      }),
    }));
  });

  it('queues the lab request for the patient and assigned lab staff', async () => {
    await queueLabBookingRequestedEmails({
      _id: 'lab-booking-id',
      patientId: 'patient-id',
      scheduledAt: new Date('2026-03-01T10:00:00.000Z'),
      bookingDetails: { testName: 'private test detail' },
    }, { name: 'Care Lab', managedBy: 'lab-staff-id' });

    const queuedEvents = queueEmailSafely.mock.calls.map(([job]) => job.eventType);
    expect(queuedEvents).toEqual([
      'lab_booking_requested_patient',
      'lab_booking_requested_staff',
    ]);
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private test detail');
  });

  it('notifies the patient that a published report is available without including it', async () => {
    Provider.findById.mockReturnValue({
      select: () => ({
        lean: async () => ({ name: 'Care Lab', type: 'laboratory' }),
      }),
    });

    await queueLabBookingStatusEmail({
      _id: 'lab-booking-id',
      patientId: 'patient-id',
      labId: 'lab-id',
      status: 'report_ready',
      updatedAt: new Date('2026-03-01T11:00:00.000Z'),
      bookingDetails: { testName: 'private test detail', labName: 'Care Lab' },
      reportId: 'private-report-id',
    });

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'lab_report_ready',
      data: expect.objectContaining({
        message: expect.stringContaining('access it securely'),
      }),
    }));
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private-report-id');
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private test detail');
  });

  it('queues an email when a lab booking status changes', async () => {
    Provider.findById.mockReturnValue({
      select: () => ({
        lean: async () => ({ name: 'Care Lab', type: 'laboratory' }),
      }),
    });

    await queueLabBookingStatusEmail({
      _id: 'lab-booking-id',
      patientId: 'patient-id',
      labId: 'lab-id',
      status: 'confirmed',
      updatedAt: new Date('2026-03-01T11:00:00.000Z'),
      bookingDetails: { labName: 'Care Lab' },
    });

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'lab_booking_status',
      idempotencyKey: expect.stringContaining(':confirmed:'),
    }));
  });

  it('queues pharmacy staff and patient messages without medicine details', async () => {
    Provider.findById.mockReturnValue({
      select: () => ({
        lean: async () => ({
          name: 'Care Pharmacy',
          type: 'pharmacy',
          managedBy: 'pharmacist-id',
        }),
      }),
    });

    await queueReservationRequestedEmails({
      _id: 'reservation-id',
      patientId: 'patient-id',
      medicineId: 'private-medicine-id',
    });

    const queuedEvents = queueEmailSafely.mock.calls.map(([job]) => job.eventType);
    expect(queuedEvents).toEqual(['reservation_status', 'reservation_requested_staff']);
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private-medicine-id');
  });

  it('queues a prescription portal notice without prescription details', async () => {
    await queuePrescriptionAvailableEmail({
      _id: 'prescription-id',
      patientId: 'patient-id',
      diagnosis: 'private diagnosis',
    });

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'prescription_available',
      data: expect.objectContaining({ message: expect.stringContaining('view it securely') }),
    }));
    expect(JSON.stringify(queueEmailSafely.mock.calls)).not.toContain('private diagnosis');
  });

  it('queues patient updates for medicine reservation status changes', async () => {
    await queueReservationStatusEmail({
      _id: 'reservation-id',
      patientId: 'patient-id',
      status: 'confirmed',
      updatedAt: new Date('2026-03-01T11:00:00.000Z'),
    });

    expect(queueEmailSafely).toHaveBeenCalledWith(expect.objectContaining({
      eventType: 'reservation_status',
      data: expect.objectContaining({
        details: [{ label: 'Status', value: 'Confirmed' }],
      }),
    }));
  });
});
