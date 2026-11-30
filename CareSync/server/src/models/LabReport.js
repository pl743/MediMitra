/**
 * LabReport.js — Diagnostic report uploaded by lab staff.
 *
 * Security:
 * - Reports are stored with a server-generated UUID filename
 * - Only the patient and authorized doctor can access
 * - Reports are served through an authenticated API route, NOT a public URL
 */

import mongoose from 'mongoose';

const labReportSchema = new mongoose.Schema(
  {
    labBookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LabBooking',
      required: true,
      unique: true, // One report per booking
    },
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
    uploadedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    // Server-generated filename (never the original upload name)
    storedFilename: { type: String, required: true },
    originalFilename: { type: String }, // For display only
    mimeType: { type: String }, // Validated on upload
    fileSize: { type: Number }, // In bytes
    // Summary text (optional)
    summary: { type: String, maxlength: 2000 },
    uploadedAt: { type: Date, default: Date.now },
    status: {
      type: String,
      enum: ['draft', 'published'],
    },
    revision: { type: Number, min: 1, default: 1 },
    revisionReason: { type: String, maxlength: 500 },
    publishedAt: Date,
    publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    pendingRevision: {
      storedFilename: { type: String },
      originalFilename: { type: String },
      mimeType: { type: String },
      fileSize: { type: Number },
      summary: { type: String, maxlength: 2000 },
      revisionReason: { type: String, maxlength: 500 },
      revisionNumber: { type: Number, min: 2 },
      uploadedAt: Date,
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    },
    revisionHistory: [{
      _id: false,
      storedFilename: { type: String, required: true },
      originalFilename: String,
      mimeType: String,
      fileSize: Number,
      summary: { type: String, maxlength: 2000 },
      revision: { type: Number, required: true, min: 1 },
      revisionReason: { type: String, maxlength: 500 },
      uploadedAt: Date,
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      publishedAt: Date,
      publishedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    }],
    // Kept to read reports created before direct publication was introduced.
    verificationStatus: {
      type: String,
      enum: ['draft', 'pending_verification', 'rejected', 'approved'],
      default: undefined,
    },
    submittedAt: Date,
    verifiedAt: Date,
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verificationReason: { type: String, maxlength: 500 },
  },
  { timestamps: true }
);

labReportSchema.index({ patientId: 1 });
labReportSchema.index({ labId: 1, status: 1, uploadedAt: -1 });

export const LabReport = mongoose.model('LabReport', labReportSchema);
