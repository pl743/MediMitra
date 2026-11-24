/**
 * doctorController.js — Doctor directory and profile management.
 * Fully implemented in Phase 4.
 */

import { DoctorProfile } from '../models/DoctorProfile.js';
import { DoctorSlot } from '../models/DoctorSlot.js';
import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function getDoctors(req, res, next) {
  try {
    const { q, specialty, providerName, city } = req.query;
    const pageNum = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(50, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const profileFilter = { verificationStatus: 'verified' };

    if (specialty) profileFilter.specialty = { $regex: escapeRegex(specialty), $options: 'i' };

    if (q) {
      const nameTerms = q.trim().split(/\s+/).filter(Boolean);
      if (nameTerms.length) {
        profileFilter.userId = {
          $in: await User.find({
            role: 'doctor',
            isActive: true,
            isVerified: true,
            $and: nameTerms.map((term) => ({
              $or: [
                { firstName: { $regex: escapeRegex(term), $options: 'i' } },
                { lastName: { $regex: escapeRegex(term), $options: 'i' } },
              ],
            })),
          }).distinct('_id'),
        };
      }
    }

    if (providerName || city) {
      const providerFilter = {
        type: { $in: ['clinic', 'hospital'] },
        isActive: true,
        verificationStatus: 'verified',
      };
      if (providerName) providerFilter.name = { $regex: escapeRegex(providerName), $options: 'i' };
      if (city) providerFilter['address.city'] = { $regex: escapeRegex(city), $options: 'i' };
      profileFilter.providerId = { $in: await Provider.find(providerFilter).distinct('_id') };
    } else {
      profileFilter.providerId = {
        $in        : await Provider.find({
          type: { $in: ['clinic', 'hospital'] },
          isActive: true,
          verificationStatus: 'verified',
        }).distinct('_id'),
      };
    }

    profileFilter.userId = {
      ...(profileFilter.userId || {}),
      $in: profileFilter.userId?.$in
        ? profileFilter.userId.$in
        : await User.find({ role: 'doctor', isActive: true, isVerified: true }).distinct('_id'),
    };

    const [doctors, total] = await Promise.all([
      DoctorProfile.find(profileFilter)
        .populate('userId', 'firstName lastName email isActive isVerified')
        .populate('providerId', 'name address verificationStatus isActive')
        .sort({ specialty: 1, _id: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      DoctorProfile.countDocuments(profileFilter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        doctors,
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          pages: Math.ceil(total / limitNum),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorById(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid doctor ID format', 400);
    const profile = await DoctorProfile.findOne({ userId: req.params.id })
      .populate('userId', 'firstName lastName email phone isActive isVerified')
      .populate('providerId', 'name address phone operatingHours type isActive verificationStatus');

    if (
      !profile ||
      !profile.userId?.isActive ||
      !profile.userId?.isVerified ||
      profile.verificationStatus !== 'verified' ||
      !profile.providerId?.isActive ||
      profile.providerId?.verificationStatus !== 'verified'
      || !['clinic', 'hospital'].includes(profile.providerId?.type)
    ) {
      throw new AppError('Doctor not found', 404);
    }

    res.status(200).json({ success: true, data: { doctor: profile } });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorSlots(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid doctor ID format', 400);
    const profile = await DoctorProfile.findOne({ userId: req.params.id })
      .populate('userId', 'isActive isVerified')
      .populate('providerId', 'type isActive verificationStatus');
    if (
      !profile ||
      !profile.userId?.isActive ||
      !profile.userId?.isVerified ||
      profile.verificationStatus !== 'verified' ||
      !profile.providerId?.isActive ||
      profile.providerId?.verificationStatus !== 'verified'
      || !['clinic', 'hospital'].includes(profile.providerId?.type)
    ) {
      throw new AppError('Doctor not found', 404);
    }

    const now = new Date();
    const filter = {
      doctorId: req.params.id,
      isBooked: false,
      startTime: { $gte: now },
      endTime: { $gt: now },
    };

    if (req.query.date) {
      const dateValue = req.query.date;
      const day = new Date(`${dateValue}T00:00:00.000Z`);
      if (
        !/^\d{4}-\d{2}-\d{2}$/.test(dateValue) ||
        Number.isNaN(day.getTime()) ||
        day.toISOString().slice(0, 10) !== dateValue
      ) {
        throw new AppError('date must be a valid YYYY-MM-DD value', 400);
      }
      const nextDay = new Date(day);
      nextDay.setUTCDate(nextDay.getUTCDate() + 1);
      filter.startTime = {
        $gte: new Date(Math.max(day.getTime(), now.getTime())),
        $lt: nextDay,
      };
    } else {
      filter.startTime.$lt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    }

    const slots = await DoctorSlot.find(filter).sort({ startTime: 1 }).limit(50);
    res.status(200).json({ success: true, data: { slots } });
  } catch (error) {
    next(error);
  }
}

export async function getMyProfile(req, res, next) {
  try {
    const [profile, user] = await Promise.all([
      DoctorProfile.findOne({ userId: req.user.id }).populate('providerId', 'name address phone'),
      User.findById(req.user.id).select('firstName lastName email phone role isVerified'),
    ]);

    if (!profile || !user) throw new AppError('Doctor profile not found', 404);
    res.status(200).json({ success: true, data: { profile, user } });
  } catch (error) {
    next(error);
  }
}

export async function getMySlots(req, res, next) {
  try {
    const filter = { doctorId: req.user.id };
    if (req.validatedQuery.from || req.validatedQuery.to) {
      filter.startTime = {};
      if (req.validatedQuery.from) filter.startTime.$gte = new Date(req.validatedQuery.from);
      if (req.validatedQuery.to) filter.startTime.$lt = new Date(req.validatedQuery.to);
    } else {
      filter.startTime = { $gte: new Date() };
    }

    const slots = await DoctorSlot.find(filter).sort({ startTime: 1 }).limit(200);
    res.status(200).json({ success: true, data: { slots } });
  } catch (error) {
    next(error);
  }
}

export async function createDoctorProfile(req, res, next) {
  try {
    const existing = await DoctorProfile.findOne({ userId: req.user.id }).select('_id');
    if (existing) throw new AppError('Doctor profile already exists', 409);

    const { firstName, lastName, phone, ...profileData } = req.validatedData;
    const profile = await DoctorProfile.create({
      userId: req.user.id,
      ...profileData,
      verificationStatus: 'pending',
    });
    const userUpdates = { isVerified: false };
    if (firstName !== undefined) userUpdates.firstName = firstName;
    if (lastName !== undefined) userUpdates.lastName = lastName;
    if (phone !== undefined) userUpdates.phone = phone;
    await User.findByIdAndUpdate(
      req.user.id,
      { $set: userUpdates },
      { runValidators: true }
    );
    const user = await User.findById(req.user.id).select('firstName lastName email phone role isVerified');
    res.status(201).json({ success: true, data: { profile, user } });
  } catch (error) {
    next(error);
  }
}

export async function createSlots(req, res, next) {
  try {
    const { slots } = req.validatedData;
    const doctorId = req.params.id;
    if (!/^[a-f\d]{24}$/i.test(doctorId)) throw new AppError('Invalid doctor ID format', 400);

    // Verify the requester is the doctor or admin
    if (req.user.role === 'doctor' && req.user.id !== doctorId) {
      throw new AppError('You can only create slots for yourself', 403);
    }

    const [doctor, profile] = await Promise.all([
      User.findOne({ _id: doctorId, role: 'doctor', isActive: true, isVerified: true }).select('_id'),
      DoctorProfile.findOne({ userId: doctorId }),
    ]);
    if (!profile?.providerId) throw new AppError('Doctor profile and provider assignment are required', 404);
    if (!doctor || profile.verificationStatus !== 'verified') {
      throw new AppError('Doctor verification is required before publishing availability', 403);
    }
    const provider = await Provider.findOne({
      _id: profile.providerId,
      type: { $in: ['clinic', 'hospital'] },
      isActive: true,
      verificationStatus: 'verified',
    }).select('_id');
    if (!provider) throw new AppError('A verified clinic or hospital assignment is required', 403);

    const slotDocs = slots.map((s) => ({
      doctorId,
      providerId: profile.providerId,
      startTime: new Date(s.startTime),
      endTime: new Date(s.endTime),
    }));

    const now = new Date();
    if (slotDocs.some((slot) => slot.startTime <= now)) {
      throw new AppError('Availability slots must start in the future', 400);
    }

    const sortedSlots = [...slotDocs].sort((a, b) => a.startTime - b.startTime);
    for (let index = 1; index < sortedSlots.length; index += 1) {
      if (sortedSlots[index].startTime < sortedSlots[index - 1].endTime) {
        throw new AppError('Availability slots cannot overlap', 409);
      }
    }

    const conflict = await DoctorSlot.findOne({
      doctorId,
      $or: slotDocs.map((slot) => ({
        startTime: { $lt: slot.endTime },
        endTime: { $gt: slot.startTime },
      })),
    }).select('_id');
    if (conflict) throw new AppError('Availability overlaps an existing slot', 409);

    const created = await DoctorSlot.insertMany(slotDocs);

    res.status(201).json({
      success: true,
      message: `${Array.isArray(created) ? created.length : 0} slot(s) created`,
      data: { slots: created },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateDoctorSlot(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.slotId)) throw new AppError('Invalid slot ID format', 400);
    const { startTime, endTime } = req.validatedData;
    const start = new Date(startTime);
    const end = new Date(endTime);
    if (start <= new Date()) throw new AppError('Availability slots must start in the future', 400);

    const current = await DoctorSlot.findOne({
      _id: req.params.slotId,
      doctorId: req.user.id,
      isBooked: false,
      startTime: { $gt: new Date() },
    });
    if (!current) throw new AppError('Available slot not found', 404);

    const conflict = await DoctorSlot.findOne({
      _id: { $ne: current._id },
      doctorId: req.user.id,
      startTime: { $lt: end },
      endTime: { $gt: start },
    }).select('_id');
    if (conflict) throw new AppError('Availability overlaps an existing slot', 409);

    const updatedSlot = await DoctorSlot.findOneAndUpdate(
      { _id: current._id, doctorId: req.user.id, isBooked: false, startTime: { $gt: new Date() } },
      { $set: { startTime: start, endTime: end } },
      { new: true, runValidators: true }
    );
    if (!updatedSlot) throw new AppError('Slot was booked or changed. Refresh and try again.', 409);
    res.status(200).json({ success: true, data: { slot: updatedSlot } });
  } catch (error) {
    next(error);
  }
}

export async function deleteDoctorSlot(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.slotId)) throw new AppError('Invalid slot ID format', 400);
    const slot = await DoctorSlot.findOneAndDelete({
      _id: req.params.slotId,
      doctorId: req.user.id,
      isBooked: false,
      startTime: { $gt: new Date() },
    });
    if (!slot) throw new AppError('Available future slot not found', 404);
    res.status(200).json({ success: true, data: { slot } });
  } catch (error) {
    next(error);
  }
}

export async function updateDoctorProfile(req, res, next) {
  try {
    const allowedFields = ['specialty', 'qualifications', 'experience', 'bio', 'consultationFee', 'languages', 'acceptingPatients'];
    const updates = {};
    for (const field of allowedFields) {
      if (req.validatedData[field] !== undefined) updates[field] = req.validatedData[field];
    }

    const profile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!profile) throw new AppError('Doctor profile not found', 404);

    const { firstName, lastName, phone } = req.validatedData;
    const userUpdates = {};
    if (firstName !== undefined) userUpdates.firstName = firstName;
    if (lastName !== undefined) userUpdates.lastName = lastName;
    if (phone !== undefined) userUpdates.phone = phone;

    if (Object.keys(userUpdates).length) {
      await User.findByIdAndUpdate(req.user.id, { $set: userUpdates }, { runValidators: true });
    }
    Object.assign(profile, updates);
    await profile.save();
    const user = await User.findById(req.user.id).select('firstName lastName email phone role isVerified');
    res.status(200).json({ success: true, data: { profile, user } });
  } catch (error) {
    next(error);
  }
}
