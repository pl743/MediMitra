/**
 * TestCatalog.js — Diagnostic tests offered by a laboratory.
 *
 * LabBooking records reference a test from this catalog and the selected lab.
 * Legacy records without a labId remain readable for existing bookings.
 */

import mongoose from 'mongoose';

const testCatalogSchema = new mongoose.Schema(
  {
    labId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
    },
    name: {
      type: String,
      required: [true, 'Test name is required'],
      trim: true,
    },
    category: {
      type: String,
      required: true,
      enum: ['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other'],
    },
    description: { type: String, maxlength: 1000 },
    sampleType: { type: String, trim: true }, // "Blood", "Urine", "Saliva"
    preparations: { type: String, maxlength: 500 }, // "Fast for 8 hours before test"
    reportTurnaround: { type: String }, // "1-2 business days"
    resultType: { type: String, enum: ['numeric', 'text'], default: 'text' },
    resultUnit: { type: String, trim: true, maxlength: 50 },
    referenceRange: { type: String, trim: true, maxlength: 100 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

testCatalogSchema.index({ name: 'text', category: 1 });
testCatalogSchema.index(
  { labId: 1, name: 1 },
  { unique: true, partialFilterExpression: { labId: { $type: 'objectId' } } }
);

export const TestCatalog = mongoose.model('TestCatalog', testCatalogSchema);
