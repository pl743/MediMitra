/**
 * PrescriptionOrder.js — Pharmacy fulfillment order linked to an immutable doctor Prescription.
 *
 * Pharmacy Staff NEVER edit the original Prescription document.
 * All fulfillment workflow states, acceptance/rejection, and dispensing progress
 * live on PrescriptionOrder, scoped strictly to the assigned pharmacy.
 */

import mongoose from 'mongoose';

const orderItemSchema = new mongoose.Schema(
  {
    prescribedMedicineName: { type: String, required: true, trim: true, maxlength: 120 },
    dosage: { type: String, required: true, trim: true, maxlength: 100 },
    frequency: { type: String, required: true, trim: true, maxlength: 100 },
    duration: { type: String, required: true, trim: true, maxlength: 100 },
    instructions: { type: String, trim: true, maxlength: 500 },
    prescribedQuantity: { type: Number, required: true, min: 1, default: 1 },
    dispensedQuantity: { type: Number, required: true, min: 0, default: 0 },
    matchedMedicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine' },
    substitution: {
      isSubstituted: { type: Boolean, default: false },
      substitutedMedicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine' },
      substitutedMedicineName: { type: String, trim: true, maxlength: 120 },
      prescriberAuthorized: { type: Boolean, default: false },
      prescriberAuthorizationNote: { type: String, trim: true, maxlength: 300 },
      authorizedByDoctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      authorizedAt: { type: Date },
    },
  },
  { _id: true }
);

const prescriptionOrderSchema = new mongoose.Schema(
  {
    prescriptionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prescription',
      required: true,
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    pharmacyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'accepted',
        'processing',
        'partially_dispensed',
        'dispensed',
        'rejected',
        'cancelled',
      ],
      default: 'pending',
    },
    priority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: [(items) => items.length > 0, 'At least one prescribed medicine item is required'],
    },
    validUntil: {
      type: Date,
      required: true,
    },
    patientNotes: { type: String, trim: true, maxlength: 300 },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    acceptedAt: { type: Date },
    acceptedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    rejectedAt: { type: Date },
    rejectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    dispensedAt: { type: Date },
    dispensedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

prescriptionOrderSchema.index({ pharmacyId: 1, status: 1, createdAt: -1 });
prescriptionOrderSchema.index({ patientId: 1, createdAt: -1 });
prescriptionOrderSchema.index({ prescriptionId: 1, pharmacyId: 1 });

export const PrescriptionOrder = mongoose.model('PrescriptionOrder', prescriptionOrderSchema);
