/**
 * PurchaseRequest.js — Pharmacy stock replenishment requests.
 *
 * Pharmacy Staff create and track requests for their assigned pharmacy.
 * Only Administrators review (approve/reject) requests.
 */

import mongoose from 'mongoose';

const purchaseRequestItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Medicine',
      required: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    requestedQuantity: {
      type: Number,
      required: true,
      min: [1, 'Requested quantity must be at least 1'],
    },
    currentStock: {
      type: Number,
      min: 0,
      default: 0,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 250,
    },
  },
  { _id: false }
);

const purchaseRequestSchema = new mongoose.Schema(
  {
    pharmacyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    items: {
      type: [purchaseRequestItemSchema],
      required: true,
      validate: [(items) => items.length > 0, 'At least one medicine item is required'],
    },
    priority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: { type: Date },
    reviewNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

purchaseRequestSchema.index({ pharmacyId: 1, status: 1, createdAt: -1 });
purchaseRequestSchema.index({ status: 1, createdAt: -1 });

export const PurchaseRequest = mongoose.model('PurchaseRequest', purchaseRequestSchema);
