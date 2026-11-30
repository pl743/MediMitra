/**
 * LabBooking.js — Patient booking for a diagnostic test at a lab.
 *
 * Status flow:
 *   requested → confirmed → sample_collected → processing → completed
 *            → report_ready
 * Legacy bookings may still have the awaiting_verification status.
 *            → rejected / cancelled
 */

import mongoose from 'mongoose';

const labBookingSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    labId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    testId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TestCatalog',
      required: true,
    },
    // Optional: linked from a doctor's test recommendation
    referredByAppointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
    },
    collectionType: {
      type: String,
      enum: ['lab_visit', 'home_collection'],
      required: true,
    },
    scheduledAt: { type: Date, required: true },
    status: {
      type: String,
      enum: [
        'requested',
        'confirmed',
        'rejected',
        'sample_collected',
        'processing',
        'completed',
        'awaiting_verification',
        'report_ready',
        'cancelled',
      ],
      default: 'requested',
    },
    priority: {
      type: String,
      enum: ['routine', 'urgent'],
      default: 'routine',
    },
    rejectionReason: { type: String, maxlength: 500 },
    sample: {
      status: { type: String, enum: ['pending', 'collected', 'not_collected'], default: 'pending' },
      type: { type: String, trim: true, maxlength: 100 },
      collectedAt: Date,
      collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      notCollectedAt: Date,
      recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      notes: { type: String, maxlength: 1000 },
      notCollectedReason: { type: String, maxlength: 500 },
    },
    processing: {
      startedAt: Date,
      completedAt: Date,
      startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      notes: { type: String, maxlength: 1000 },
    },
    testResult: {
      value: mongoose.Schema.Types.Mixed,
      unit: { type: String, trim: true, maxlength: 50 },
      referenceRange: { type: String, trim: true, maxlength: 100 },
      observations: { type: String, trim: true, maxlength: 2000 },
      status: { type: String, enum: ['draft', 'submitted'] },
      enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      updatedAt: Date,
      submittedAt: Date,
    },
    // Snapshot of the price at time of booking
    bookingDetails: {
      testName: String,
      labName: String,
      priceAtBooking: Number,
      collectionAddress: String, // For home collection
    },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LabReport',
    },
    cancelledAt: Date,
    cancellationReason: String,
  },
  { timestamps: true }
);

labBookingSchema.index({ patientId: 1, status: 1, createdAt: -1 });
labBookingSchema.index({ labId: 1, status: 1, scheduledAt: 1 });
labBookingSchema.index({ labId: 1, priority: 1, status: 1 });

export const LabBooking = mongoose.model('LabBooking', labBookingSchema);
