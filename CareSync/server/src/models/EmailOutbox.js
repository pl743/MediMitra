import mongoose from 'mongoose';

const emailEvents = [
  'welcome',
  'appointment_requested_patient',
  'appointment_requested_doctor',
  'appointment_approved',
  'appointment_rejected',
  'appointment_cancelled',
  'lab_booking_requested_patient',
  'lab_booking_requested_staff',
  'lab_booking_status',
  'lab_report_ready',
  'reservation_status',
  'reservation_requested_staff',
  'prescription_available',
];

const emailDetailSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, maxlength: 60 },
    value: { type: String, required: true, maxlength: 160 },
  },
  { _id: false }
);

const emailDataSchema = new mongoose.Schema(
  {
    recipientName: { type: String, default: 'there', maxlength: 120 },
    message: { type: String, required: true, maxlength: 300 },
    details: { type: [emailDetailSchema], default: [] },
  },
  { _id: false }
);

const emailOutboxSchema = new mongoose.Schema(
  {
    recipient: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'A valid recipient email is required'],
    },
    eventType: { type: String, enum: emailEvents, required: true },
    relatedRecordId: { type: mongoose.Schema.Types.ObjectId, required: true },
    idempotencyKey: { type: String, required: true, unique: true, maxlength: 256 },
    data: { type: emailDataSchema, required: true },
    status: {
      type: String,
      enum: ['pending', 'processing', 'sent', 'failed'],
      default: 'pending',
    },
    attempts: { type: Number, default: 0, min: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    processingStartedAt: Date,
    sentAt: Date,
    providerMessageId: String,
    lastError: { type: String, maxlength: 80 },
  },
  { timestamps: true }
);

emailOutboxSchema.index({ status: 1, nextAttemptAt: 1, createdAt: 1 });
emailOutboxSchema.index({ status: 1, processingStartedAt: 1 });

export const EmailOutbox = mongoose.model('EmailOutbox', emailOutboxSchema);
