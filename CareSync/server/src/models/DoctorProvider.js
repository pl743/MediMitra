/**
 * DoctorProvider.js — Many-to-many association between Doctors and Clinics/Hospitals (Providers).
 *
 * Allows a doctor to be associated with multiple clinics/hospitals and a clinic/hospital
 * to have multiple doctors, with department, optional designation, and approval status.
 */

import mongoose from 'mongoose';

const doctorProviderSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    providerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Provider',
      required: true,
    },
    department: {
      type: String,
      required: [true, 'Department or specialization is required'],
      trim: true,
      maxlength: [100, 'Department cannot exceed 100 characters'],
    },
    designation: {
      type: String,
      trim: true,
      maxlength: [100, 'Designation cannot exceed 100 characters'],
    },
    registrationDocument: {
      type: String,
      trim: true,
      maxlength: [500, 'Registration document reference cannot exceed 500 characters'],
    },
    status: {
      type: String,
      enum: ['pending', 'active', 'rejected', 'inactive'],
      default: 'pending',
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: [500, 'Rejection reason cannot exceed 500 characters'],
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    reviewedAt: Date,
  },
  { timestamps: true }
);

// Prevent duplicate doctor-workplace associations
doctorProviderSchema.index({ doctorId: 1, providerId: 1 }, { unique: true });
doctorProviderSchema.index({ providerId: 1, status: 1 });
doctorProviderSchema.index({ doctorId: 1, status: 1 });

export const DoctorProvider = mongoose.model('DoctorProvider', doctorProviderSchema);
