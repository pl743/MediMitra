/**
 * DispensingRecord.js — Immutable dispensing ledger for pharmacy fulfillment.
 */

import mongoose from 'mongoose';

const dispensedItemSchema = new mongoose.Schema(
  {
    prescribedMedicineName: { type: String, required: true, trim: true, maxlength: 120 },
    medicineId: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
    inventoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventory', required: true },
    batchId: { type: mongoose.Schema.Types.ObjectId, ref: 'MedicineBatch', required: true },
    batchNumber: { type: String, required: true, trim: true, maxlength: 80 },
    expiryDate: { type: Date, required: true },
    prescribedQuantity: { type: Number, required: true, min: 1 },
    dispensedQuantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, min: 0 },
    isSubstitution: { type: Boolean, default: false },
    prescriberAuthorized: { type: Boolean, default: false },
    prescriberAuthorizationNote: { type: String, trim: true, maxlength: 300 },
    authorizedByDoctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { _id: false }
);

const dispensingRecordSchema = new mongoose.Schema(
  {
    pharmacyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PrescriptionOrder',
      required: true,
    },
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
    dispensedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    dispensedAt: {
      type: Date,
      default: Date.now,
    },
    items: {
      type: [dispensedItemSchema],
      required: true,
      validate: [(items) => items.length > 0, 'At least one dispensed item is required'],
    },
    notes: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

dispensingRecordSchema.index({ pharmacyId: 1, dispensedAt: -1 });
dispensingRecordSchema.index({ orderId: 1, dispensedAt: -1 });
dispensingRecordSchema.index({ patientId: 1, dispensedAt: -1 });

export const DispensingRecord = mongoose.model('DispensingRecord', dispensingRecordSchema);
