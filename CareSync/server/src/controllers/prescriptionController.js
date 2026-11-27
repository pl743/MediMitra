import { Appointment } from '../models/Appointment.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { Prescription } from '../models/Prescription.js';
import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { queuePrescriptionAvailableEmail } from '../services/emailNotificationService.js';

function getPagination(query) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, Number.parseInt(query.limit, 10) || 10));
  return { page, limit, skip: (page - 1) * limit };
}

export async function createPrescription(req, res, next) {
  try {
    const [doctor, profile] = await Promise.all([
      User.findOne({
      _id: req.user.id,
      role: 'doctor',
      isActive: true,
      isVerified: true,
      }).select('_id'),
      DoctorProfile.findOne({ userId: req.user.id }),
    ]);
    if (!doctor || !profile || profile.verificationStatus !== 'verified' || !profile.providerId) {
      throw new AppError('Verified doctor access is required', 403);
    }
    const provider = await Provider.findOne({
      _id: profile.providerId,
      type: { $in: ['clinic', 'hospital'] },
      isActive: true,
      verificationStatus: 'verified',
    }).select('_id');
    if (!provider) throw new AppError('Verified doctor access is required', 403);

    const appointment = await Appointment.findOne({
      _id: req.validatedData.appointmentId,
      doctorId: req.user.id,
      status: 'completed',
    }).select('_id patientId');
    if (!appointment) throw new AppError('A completed appointment assigned to you is required', 404);
    const patient = await User.findOne({
      _id: appointment.patientId,
      role: 'patient',
      isActive: true,
    }).select('_id');
    if (!patient) throw new AppError('Patient account is unavailable', 404);

    const prescription = await Prescription.create({
      ...req.validatedData,
      doctorId: req.user.id,
      patientId: patient._id,
    }).catch((error) => {
      if (error.code === 11000) throw new AppError('A prescription already exists for this appointment', 409);
      throw error;
    });
    await queuePrescriptionAvailableEmail(prescription);
    res.status(201).json({ success: true, data: { prescription } });
  } catch (error) {
    next(error);
  }
}

async function getPrescriptions(req, res, next, ownerField) {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = { [ownerField]: req.user.id };
    const [prescriptions, total] = await Promise.all([
      Prescription.find(filter)
        .populate('doctorId', 'firstName lastName')
        .populate('patientId', 'firstName lastName')
        .populate('appointmentId', 'bookingDetails status')
        .sort({ issuedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Prescription.countDocuments(filter),
    ]);
    res.status(200).json({
      success: true,
      data: { prescriptions, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export function getMyPrescriptions(req, res, next) {
  return getPrescriptions(req, res, next, 'patientId');
}

export function getDoctorPrescriptions(req, res, next) {
  return getPrescriptions(req, res, next, 'doctorId');
}
