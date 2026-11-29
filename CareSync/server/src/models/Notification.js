/**
 * Notification.js — In-app notifications for users.
 *
 * Created programmatically when key events happen:
 * - Appointment booked/cancelled
 * - Lab booking status update
 * - Reservation accepted/rejected
 * - Report ready
 * - Waitlist slot offered
 */

import mongoose from 'mongoose';

const notificationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: [
        'appointment_booked',
        'appointment_confirmed',
        'appointment_cancelled',
        'appointment_completed',
        'appointment_no_show',
        'lab_booking_created',
        'lab_booking_confirmed',
        'lab_booking_updated',
        'lab_request_urgent',
        'lab_verification_rejected',
        'lab_report_approved',
        'report_ready',
        'reservation_confirmed',
        'reservation_rejected',
        'waitlist_offer',
        'follow_up_pending',
        'prescription_order_new',
        'prescription_order_urgent',
        'prescription_order_status',
        'low_stock_alert',
        'expiry_alert',
        'purchase_request_created',
        'purchase_request_approved',
        'purchase_request_rejected',
        'provider_approved',
        'provider_rejected',
        'provider_deactivated',
        'general',
      ],
      required: true,
    },
    title: { type: String, required: true, maxlength: 100 },
    message: { type: String, required: true, maxlength: 500 },
    isRead: { type: Boolean, default: false },
    readAt: { type: Date },
    dedupeKey: { type: String },
    // Link to the related record for deep-linking
    relatedModel: {
      type: String,
      enum: [
        'Appointment',
        'LabBooking',
        'LabReport',
        'Reservation',
        'Waitlist',
        'CareJourney',
        'PrescriptionOrder',
        'Inventory',
        'MedicineBatch',
        'PurchaseRequest',
        'DispensingRecord',
        'Provider',
        null,
      ],
    },
    relatedId: { type: mongoose.Schema.Types.ObjectId },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index(
  { userId: 1, dedupeKey: 1 },
  { unique: true, partialFilterExpression: { dedupeKey: { $type: 'string' } } }
);

export const Notification = mongoose.model('Notification', notificationSchema);
