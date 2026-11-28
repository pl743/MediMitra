import { Appointment } from '../models/Appointment.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { Prescription } from '../models/Prescription.js';
import { PrescriptionOrder } from '../models/PrescriptionOrder.js';
import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { emitToPharmacy } from '../config/socket.js';
import { createNotification } from '../services/notificationService.js';
import { matchCatalogMedicineForOrderItem } from '../services/pharmacyService.js';
import { AppError } from '../utils/AppError.js';
import { queuePrescriptionAvailableEmail } from '../services/emailNotificationService.js';
import { logger } from '../utils/logger.js';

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

export async function createPrescriptionOrder(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid prescription ID format', 400);
    const { pharmacyId, priority = 'normal', patientNotes, quantities = {} } = req.validatedData;

    const prescription = await Prescription.findById(req.params.id).lean();
    if (!prescription) throw new AppError('Prescription not found', 404);

    if (req.user.role === 'patient' && String(prescription.patientId) !== req.user.id) {
      throw new AppError('You can only order from your own prescriptions', 403);
    }
    if (req.user.role === 'doctor' && String(prescription.doctorId) !== req.user.id) {
      throw new AppError('You can only route prescriptions you issued', 403);
    }

    const pharmacy = await Provider.findOne({
      _id: pharmacyId,
      type: 'pharmacy',
      isActive: true,
      verificationStatus: 'verified',
    }).select('name managedBy').lean();
    if (!pharmacy) throw new AppError('Selected pharmacy is unavailable', 404);

    const existingActive = await PrescriptionOrder.findOne({
      prescriptionId: prescription._id,
      pharmacyId: pharmacy._id,
      status: { $in: ['pending', 'accepted', 'processing', 'partially_dispensed'] },
    }).select('_id').lean();
    if (existingActive) {
      throw new AppError('An active order for this prescription already exists at this pharmacy', 409);
    }

    const items = await Promise.all(
      (prescription.medicines || []).map(async (med) => {
        const matched = await matchCatalogMedicineForOrderItem(pharmacy._id, med.name);
        const requestedQty = Number(quantities[med.name]) || 1;
        return {
          prescribedMedicineName: med.name,
          dosage: med.dosage,
          frequency: med.frequency,
          duration: med.duration,
          instructions: med.instructions,
          prescribedQuantity: Math.max(1, requestedQty),
          dispensedQuantity: 0,
          ...(matched ? { matchedMedicineId: matched._id } : {}),
        };
      })
    );

    const issuedAt = prescription.issuedAt ? new Date(prescription.issuedAt) : new Date();
    const validUntil = new Date(issuedAt.getTime() + 90 * 24 * 60 * 60 * 1000);

    const order = await PrescriptionOrder.create({
      prescriptionId: prescription._id,
      patientId: prescription.patientId,
      doctorId: prescription.doctorId,
      pharmacyId: pharmacy._id,
      priority,
      patientNotes,
      items,
      validUntil,
      status: 'pending',
    });

    if (pharmacy.managedBy) {
      try {
        await createNotification({
          userId: pharmacy.managedBy,
          type: priority === 'urgent' ? 'prescription_order_urgent' : 'prescription_order_new',
          title: priority === 'urgent' ? 'Urgent prescription order received' : 'New prescription order received',
          message: `A ${priority} prescription order (${items.length} medicine(s)) was assigned to ${pharmacy.name}.`,
          relatedModel: 'PrescriptionOrder',
          relatedId: order._id,
        });
      } catch (err) {
        logger.warn({ error: err.message }, 'Prescription order created, but pharmacist notification failed');
      }
      emitToPharmacy(pharmacy._id, 'pharmacy:event', {
        kind: priority === 'urgent' ? 'prescription_order_urgent' : 'prescription_order_new',
        orderId: String(order._id),
        priority,
      });
    }

    res.status(201).json({ success: true, data: { order } });
  } catch (error) {
    next(error);
  }
}

export async function getMyPrescriptionOrders(req, res, next) {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = { patientId: req.user.id };
    const [orders, total] = await Promise.all([
      PrescriptionOrder.find(filter)
        .populate('pharmacyId', 'name address phone')
        .populate('doctorId', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PrescriptionOrder.countDocuments(filter),
    ]);
    res.status(200).json({
      success: true,
      data: { orders, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}
