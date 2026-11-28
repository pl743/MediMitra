/**
 * MedicineBatch.js — Batch-level inventory tracking for FEFO dispensing and expiry safety.
 *
 * Each Inventory record (pharmacy + medicine) can have multiple MedicineBatch records.
 * Expired batches must never be dispensed; FEFO selects active non-expired batches
 * with the earliest expiryDate first.
 */

import mongoose from 'mongoose';

const medicineBatchSchema = new mongoose.Schema(
  {
    pharmacyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    inventoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
    },
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    batchNumber: {
      type: String,
      required: [true, 'Batch number is required'],
      trim: true,
      maxlength: [80, 'Batch number cannot exceed 80 characters'],
    },
    manufacturingDate: {
      type: Date,
      required: [true, 'Manufacturing date is required'],
    },
    expiryDate: {
      type: Date,
      required: [true, 'Expiry date is required'],
    },
    quantity: {
      type: Number,
      required: true,
      min: [0, 'Batch quantity cannot be negative'],
    },
    initialQuantity: {
      type: Number,
      required: true,
      min: [0, 'Initial batch quantity cannot be negative'],
    },
    supplier: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      enum: ['active', 'depleted', 'expired', 'unavailable'],
      default: 'active',
    },
    markedUnavailableAt: { type: Date },
    markedUnavailableBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 300,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

medicineBatchSchema.index({ pharmacyId: 1, medicineId: 1, batchNumber: 1 }, { unique: true });
medicineBatchSchema.index({ pharmacyId: 1, medicineId: 1, status: 1, expiryDate: 1 });
medicineBatchSchema.index({ pharmacyId: 1, expiryDate: 1 });
medicineBatchSchema.index({ inventoryId: 1, status: 1 });

export const MedicineBatch = mongoose.model('MedicineBatch', medicineBatchSchema);
