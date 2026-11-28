/**
 * Public medicine catalog search and pharmacy-scoped catalog maintenance.
 */

import { Medicine } from '../models/Medicine.js';
import { getAssignedPharmacyId } from '../services/pharmacyAccessService.js';
import { AppError } from '../utils/AppError.js';
import { safeWriteAuditLog } from '../utils/audit.js';

function validateId(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError('Invalid ID format', 400);
}

function escaped(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function searchMedicines(req, res, next) {
  try {
    const { q, category, strength, form, page = 1, limit = 20 } = req.validatedQuery;
    const filter = { isActive: true };
    if (q) {
      const matcher = { $regex: escaped(q), $options: 'i' };
      filter.$or = [
        { brandName: matcher },
        { genericName: matcher },
        { manufacturer: matcher },
      ];
    }
    if (category) filter.category = { $regex: escaped(category), $options: 'i' };
    if (strength) filter.strength = { $regex: escaped(strength), $options: 'i' };
    if (form) filter.form = form;
    if (req.user?.role === 'pharmacist') {
      const pharmacyId = await getAssignedPharmacyId(req.user);
      filter.$and = [{
        $or: [
          { pharmacyId: { $exists: false } },
          { pharmacyId },
        ],
      }];
    }

    const skip = (page - 1) * limit;
    const [medicines, total] = await Promise.all([
      Medicine.find(filter)
        .populate('pharmacyId', 'name')
        .sort({ genericName: 1, brandName: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Medicine.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        medicines,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMedicineById(req, res, next) {
  try {
    validateId(req.params.id);
    const medicine = await Medicine.findOne({ _id: req.params.id, isActive: true }).lean();
    if (!medicine) throw new AppError('Medicine not found', 404);
    res.status(200).json({ success: true, data: { medicine } });
  } catch (error) {
    next(error);
  }
}

export async function createMedicine(req, res, next) {
  try {
    const pharmacyId = await getAssignedPharmacyId(req.user);
    const medicine = await Medicine.create({ ...req.validatedData, pharmacyId });
    await safeWriteAuditLog(req, {
      action: 'pharmacy.medicine.added',
      resourceType: 'Medicine',
      resourceId: medicine._id,
      metadata: { brandName: medicine.brandName, genericName: medicine.genericName },
    });
    res.status(201).json({ success: true, data: { medicine } });
  } catch (error) {
    next(error);
  }
}

export async function updateMedicine(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacyId = await getAssignedPharmacyId(req.user);
    const medicine = await Medicine.findOneAndUpdate(
      { _id: req.params.id, pharmacyId },
      { $set: req.validatedData },
      { new: true, runValidators: true }
    );
    if (!medicine) throw new AppError('Medicine not found', 404);
    await safeWriteAuditLog(req, {
      action: 'pharmacy.medicine.updated',
      resourceType: 'Medicine',
      resourceId: medicine._id,
      metadata: { fields: Object.keys(req.validatedData) },
    });
    res.status(200).json({ success: true, data: { medicine } });
  } catch (error) {
    next(error);
  }
}
