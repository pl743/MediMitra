/**
 * doctorController.js — Doctor directory and profile management.
 * Fully implemented in Phase 4.
 */

import { DoctorProfile } from '../models/DoctorProfile.js';
import { DoctorProvider } from '../models/DoctorProvider.js';
import { DoctorSlot } from '../models/DoctorSlot.js';
import { Provider } from '../models/Provider.js';
import { User } from '../models/User.js';
import { uploadImageBuffer } from '../config/cloudinary.js';
import { AppError } from '../utils/AppError.js';

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeText(value) {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
}

function flexibleRegex(value, boundaryMode = 'none') {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  let pattern = escapeRegex(normalized).replace(/\s+/g, '\\s+');
  if (boundaryMode === 'word') {
    pattern = `\\b${pattern}\\b`;
  } else if (boundaryMode === 'start') {
    pattern = `\\b${pattern}`;
  }
  return { $regex: pattern, $options: 'i' };
}

// Maps medical specialty nouns to/from practitioner titles stored in DoctorProfile.specialty
const specialtyAliasGroups = [
  ['cardiology', 'cardiologist'],
  ['dermatology', 'dermatologist'],
  ['neurology', 'neurologist'],
  ['orthopedics', 'orthopedic', 'orthopaedics', 'orthopaedic'],
  ['pediatrics', 'pediatrician', 'paediatrics', 'paediatrician'],
  ['gynecology', 'gynecologist', 'gynaecology', 'gynaecologist', 'obstetrics'],
  ['dentistry', 'dentist', 'dental'],
  ['general medicine', 'general physician', 'family medicine', 'internal medicine'],
  ['ophthalmology', 'ophthalmologist'],
  ['psychiatry', 'psychiatrist'],
  ['ent', 'otolaryngologist'],
  ['pulmonology', 'pulmonologist'],
  ['endocrinology', 'endocrinologist'],
];

function buildSpecialtyConditions(rawSpecialty) {
  const normalized = normalizeText(rawSpecialty);
  if (!normalized) return null;
  const lower = normalized.toLowerCase();
  const terms = new Set([normalized]);
  let matchedExactAlias = false;

  for (const group of specialtyAliasGroups) {
    if (group.includes(lower)) {
      matchedExactAlias = true;
    }
    if (
      group.some(
        (item) =>
          item === lower ||
          (lower.length >= 4 && (item.includes(lower) || lower.includes(item)))
      )
    ) {
      for (const item of group) terms.add(item);
    }
  }

  const orClauses = [];
  for (const term of terms) {
    const isShort = term.length <= 3;
    const mode = isShort ? (matchedExactAlias ? 'word' : 'start') : 'none';
    const matcher = flexibleRegex(term, mode);
    if (matcher) {
      orClauses.push({ specialty: matcher });
    }
  }
  const directMode = normalized.length <= 3 ? (matchedExactAlias ? 'word' : 'start') : 'none';
  const directMatcher = flexibleRegex(normalized, directMode);
  if (directMatcher) {
    orClauses.push({ qualifications: directMatcher });
    orClauses.push({ bio: directMatcher });
  }
  return orClauses.length === 1 ? orClauses[0] : { $or: orClauses };
}

export async function getDoctors(req, res, next) {
  try {
    const q = normalizeText(req.query.q);
    const specialty = normalizeText(req.query.specialty);
    const providerName = normalizeText(req.query.providerName);
    const city = normalizeText(req.query.city);
    const state = normalizeText(req.query.state);
    const acceptingPatients = req.query.acceptingPatients;
    const maxFee = req.query.maxFee;

    const pageNum = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));
    const profileFilter = { verificationStatus: 'verified' };
    const andClauses = [];

    if (specialty) {
      const specialtyCond = buildSpecialtyConditions(specialty);
      if (specialtyCond) andClauses.push(specialtyCond);
    }

    if (acceptingPatients === 'true') {
      profileFilter.acceptingPatients = true;
    }

    if (maxFee !== undefined && maxFee !== '') {
      const parsedFee = Number(maxFee);
      if (Number.isFinite(parsedFee) && parsedFee >= 0) {
        profileFilter.consultationFee = { $lte: parsedFee };
      }
    }

    const userFilter = {
      role: 'doctor',
      isActive: true,
      isVerified: true,
    };

    if (q) {
      const cleanedName = q.replace(/^dr\.?\s+/i, '').trim();
      const nameTerms = (cleanedName || q).split(/\s+/).filter(Boolean);
      if (nameTerms.length) {
        userFilter.$and = nameTerms.map((term) => ({
          $or: [
            { firstName: { $regex: escapeRegex(term), $options: 'i' } },
            { lastName: { $regex: escapeRegex(term), $options: 'i' } },
          ],
        }));
      }
    }

    const providerFilter = {
      type: { $in: ['clinic', 'hospital'] },
      isActive: true,
      verificationStatus: 'verified',
    };
    if (providerName) providerFilter.name = flexibleRegex(providerName);
    if (city) providerFilter['address.city'] = flexibleRegex(city);
    if (state) providerFilter['address.state'] = flexibleRegex(state);

    const [eligibleUserIds, eligibleProviderIds] = await Promise.all([
      User.find(userFilter).distinct('_id'),
      Provider.find(providerFilter).distinct('_id'),
    ]);

    const activeAssocDoctorIds = eligibleProviderIds.length > 0
      ? await DoctorProvider.find({
        providerId: { $in: eligibleProviderIds },
        status: 'active',
        doctorId: { $in: eligibleUserIds },
      }).distinct('doctorId')
      : [];
    profileFilter.userId = { $in: eligibleUserIds };
    if (activeAssocDoctorIds.length > 0) {
      andClauses.push({
        $or: [
          { providerId: { $in: eligibleProviderIds } },
          { userId: { $in: activeAssocDoctorIds } },
        ],
      });
    } else {
        if (activeAssocDoctorIds.length === 0) profileFilter.providerId = { $in: eligibleProviderIds };
    }
      if (activeAssocDoctorIds.length === 0) profileFilter.providerId = { $in: eligibleProviderIds };
    if (andClauses.length > 0) {
      profileFilter.$and = andClauses;
    }

    const [doctors, total] = await Promise.all([
      DoctorProfile.find(profileFilter)
        .populate('userId', 'firstName lastName email isActive isVerified')
        .populate('providerId', 'name type address phone operatingHours verificationStatus isActive')
        .sort({ specialty: 1, _id: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      DoctorProfile.countDocuments(profileFilter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        doctors: await enrichDoctorsWithProviders(doctors),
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

export async function getDoctorFilterOptions(req, res, next) {
  try {
    const [eligibleUserIds, eligibleProviders] = await Promise.all([
      User.find({ role: 'doctor', isActive: true, isVerified: true }).distinct('_id'),
      Provider.find({
        type: { $in: ['clinic', 'hospital'] },
        isActive: true,
        verificationStatus: 'verified',
      })
        .select('_id name type address.city address.state')
        .sort({ name: 1 })
        .lean(),
    ]);

    const providerIds = eligibleProviders.map((provider) => provider._id);
    const assocDocIdsForFilter = providerIds.length > 0
      ? await DoctorProvider.find({ status: 'active', providerId: { $in: providerIds }, doctorId: { $in: eligibleUserIds } }).distinct('doctorId')
      : [];
    const profiles = await DoctorProfile.find({
      verificationStatus: 'verified',
      userId: { $in: eligibleUserIds },
      ...(assocDocIdsForFilter.length > 0
        ? { $or: [{ providerId: { $in: providerIds } }, { userId: { $in: assocDocIdsForFilter } }] }
        : { providerId: { $in: providerIds } }),
    })
      .select('specialty')
      .lean();

    const specialtyMap = new Map();
    for (const profile of profiles) {
      const val = normalizeText(profile.specialty);
      if (val && !specialtyMap.has(val.toLowerCase())) {
        specialtyMap.set(val.toLowerCase(), val);
      }
    }

    const cityMap = new Map();
    const stateMap = new Map();
    for (const provider of eligibleProviders) {
      const cityVal = normalizeText(provider.address?.city);
      if (cityVal && !cityMap.has(cityVal.toLowerCase())) {
        cityMap.set(cityVal.toLowerCase(), cityVal);
      }
      const stateVal = normalizeText(provider.address?.state);
      if (stateVal && !stateMap.has(stateVal.toLowerCase())) {
        stateMap.set(stateVal.toLowerCase(), stateVal);
      }
    }

    res.status(200).json({
      success: true,
      data: {
        specialties: [...specialtyMap.values()].sort((a, b) => a.localeCompare(b)),
        cities: [...cityMap.values()].sort((a, b) => a.localeCompare(b)),
        states: [...stateMap.values()].sort((a, b) => a.localeCompare(b)),
        clinics: eligibleProviders.map((p) => ({
          _id: p._id,
          name: p.name,
          type: p.type,
          city: p.address?.city || '',
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getClinics(req, res, next) {
  try {
    const q = normalizeText(req.query.q);
    const city = normalizeText(req.query.city);
    const state = normalizeText(req.query.state);
    const department = normalizeText(req.query.department || req.query.specialty);
    const type = normalizeText(req.query.type).toLowerCase();

    const pageNum = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 12));

    const providerFilter = {
      type: ['clinic', 'hospital'].includes(type) ? type : { $in: ['clinic', 'hospital'] },
      isActive: true,
      verificationStatus: 'verified',
    };

    if (q) providerFilter.name = flexibleRegex(q);
    if (city) providerFilter['address.city'] = flexibleRegex(city);
    if (state) providerFilter['address.state'] = flexibleRegex(state);

    const eligibleUserIds = await User.find({
      role: 'doctor',
      isActive: true,
      isVerified: true,
    }).distinct('_id');

    if (department) {
      const deptCond = buildSpecialtyConditions(department);
      const matchingProviderIds = await DoctorProfile.find({
        verificationStatus: 'verified',
        userId: { $in: eligibleUserIds },
        ...(deptCond || {}),
      }).distinct('providerId');
      providerFilter._id = { $in: matchingProviderIds };
    }

    const [clinics, total] = await Promise.all([
      Provider.find(providerFilter)
        .select('name type address phone operatingHours description')
        .sort({ name: 1, _id: 1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .lean(),
      Provider.countDocuments(providerFilter),
    ]);

    const clinicIds = clinics.map((c) => c._id);
    const doctorProfiles = clinicIds.length > 0
      ? await DoctorProfile.find({
        verificationStatus: 'verified',
        userId: { $in: eligibleUserIds },
        providerId: { $in: clinicIds },
      })
        .populate('userId', 'firstName lastName')
        .select('userId providerId specialty qualifications consultationFee acceptingPatients')
        .sort({ specialty: 1 })
        .lean()
      : [];

    const assocRecords = clinicIds.length > 0
      ? await DoctorProvider.find({
        status: 'active',
        providerId: { $in: clinicIds },
        doctorId: { $in: eligibleUserIds },
      })
        .populate('doctorId', 'firstName lastName')
        .lean()
      : [];
    const assocDoctorIds = assocRecords.map((a) => a.doctorId?._id).filter(Boolean);
    const assocProfiles = assocDoctorIds.length > 0
      ? await DoctorProfile.find({
        verificationStatus: 'verified',
        userId: { $in: assocDoctorIds },
      })
        .select('userId specialty qualifications consultationFee acceptingPatients')
        .lean()
      : [];
    const assocProfileByUser = new Map(assocProfiles.map((p) => [String(p.userId), p]));

    const doctorsByClinic = new Map();
    for (const profile of doctorProfiles) {
      if (!profile.userId) continue;
      const key = String(profile.providerId);
      const list = doctorsByClinic.get(key) || [];
      list.push({
        _id: profile._id,
        userId: profile.userId._id,
        name: `Dr. ${profile.userId.firstName || ''} ${profile.userId.lastName || ''}`.trim(),
        specialty: profile.specialty,
        qualifications: profile.qualifications || [],
        consultationFee: profile.consultationFee,
        acceptingPatients: profile.acceptingPatients !== false,
      });
      doctorsByClinic.set(key, list);
    }

    for (const assoc of assocRecords) {
      if (!assoc.doctorId?._id) continue;
      const prof = assocProfileByUser.get(String(assoc.doctorId._id));
      if (!prof) continue;
      const key = String(assoc.providerId);
      const list = doctorsByClinic.get(key) || [];
      if (list.some((d) => String(d.userId) === String(assoc.doctorId._id))) continue;
      list.push({
        _id: prof._id,
        userId: assoc.doctorId._id,
        name: `Dr. ${assoc.doctorId.firstName || ''} ${assoc.doctorId.lastName || ''}`.trim(),
        specialty: assoc.department || prof.specialty,
        designation: assoc.designation,
        qualifications: prof.qualifications || [],
        consultationFee: prof.consultationFee,
        acceptingPatients: prof.acceptingPatients !== false,
      });
      doctorsByClinic.set(key, list);
    }

    const enrichedClinics = clinics.map((clinic) => {
      const associatedDoctors = doctorsByClinic.get(String(clinic._id)) || [];
      const deptMap = new Map();
      for (const doc of associatedDoctors) {
        const s = normalizeText(doc.specialty);
        if (s && !deptMap.has(s.toLowerCase())) deptMap.set(s.toLowerCase(), s);
      }
      return {
        ...clinic,
        departments: [...deptMap.values()],
        doctors: associatedDoctors,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        clinics: enrichedClinics,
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
    const [profile, activeAssocs] = await Promise.all([
      DoctorProfile.findOne({ userId: req.params.id })
        .populate('userId', 'firstName lastName email phone isActive isVerified')
        .populate('providerId', 'name address phone operatingHours type isActive verificationStatus'),
      DoctorProvider.find({ doctorId: req.params.id, status: 'active' })
        .populate('providerId', 'name address phone operatingHours type isActive verificationStatus')
        .lean(),
    ]);

    const approvedProviders = collectApprovedProviders(profile, activeAssocs);

    if (
      !profile ||
      !profile.userId?.isActive ||
      !profile.userId?.isVerified ||
      profile.verificationStatus !== 'verified' ||
      approvedProviders.length === 0
    ) {
      throw new AppError('Doctor not found', 404);
    }

    res.status(200).json({ success: true, data: { doctor: profile, approvedProviders } });
  } catch (error) {
    next(error);
  }
}

export async function getDoctorSlots(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid doctor ID format', 400);
    const [profile, activeAssocs] = await Promise.all([
      DoctorProfile.findOne({ userId: req.params.id })
        .populate('userId', 'isActive isVerified')
        .populate('providerId', 'type isActive verificationStatus'),
      DoctorProvider.find({ doctorId: req.params.id, status: 'active' })
        .populate('providerId', 'type isActive verificationStatus')
        .lean(),
    ]);
    const approvedProviders = collectApprovedProviders(profile, activeAssocs);
    if (
      !profile ||
      !profile.userId?.isActive ||
      !profile.userId?.isVerified ||
      profile.verificationStatus !== 'verified' ||
      approvedProviders.length === 0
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
    if (!profile) throw new AppError('Doctor profile is required', 404);
    if (!doctor || profile.verificationStatus !== 'verified') {
      throw new AppError('Doctor verification is required before publishing availability', 403);
    }
    const requestedProviderId = req.validatedData.providerId || profile.providerId;
    if (!requestedProviderId) {
      throw new AppError('Doctor profile and provider assignment are required', 404);
    }
    const isPrimaryProvider = profile.providerId && String(profile.providerId) === String(requestedProviderId);
    const hasActiveAssoc = isPrimaryProvider
      ? true
      : Boolean(await DoctorProvider.findOne({ doctorId, providerId: requestedProviderId, status: 'active' }).select('_id'));
    if (!hasActiveAssoc) {
      throw new AppError('You are not actively associated with the selected clinic or hospital', 403);
    }
    const provider = await Provider.findOne({
      _id: requestedProviderId,
      type: { $in: ['clinic', 'hospital'] },
      isActive: true,
      verificationStatus: 'verified',
    }).select('_id');
    if (!provider) throw new AppError('A verified clinic or hospital assignment is required', 403);

    const slotDocs = slots.map((s) => ({
      doctorId,
      providerId: provider._id,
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

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function isValidImageSignature(buffer, mimetype) {
  if (!Buffer.isBuffer(buffer)) return false;

  if (mimetype === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimetype === 'image/png') {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(PNG_SIGNATURE);
  }
  if (mimetype === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function uploadProfileImage(req, res, next) {
  try {
    if (!req.file) {
      throw new AppError('An image file is required', 400);
    }

    if (!isValidImageSignature(req.file.buffer, req.file.mimetype)) {
      throw new AppError('The uploaded file is not a valid JPEG, PNG, or WebP image', 400);
    }

    const profile = await DoctorProfile.findOne({ userId: req.user.id });
    if (!profile) {
      throw new AppError('Create your doctor profile before uploading a profile photo', 404);
    }

    const uploadResult = await uploadImageBuffer(req.file.buffer, {
      folder: 'medimitra/doctors',
      publicId: `doctor_${req.user.id}`,
    });

    profile.profileImage = uploadResult.secure_url;
    await profile.save();
    await profile.populate('providerId', 'name address phone');

    res.status(200).json({
      success: true,
      message: 'Profile image updated successfully',
      data: {
        profileImage: profile.profileImage,
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
}


function collectApprovedProviders(profile, activeAssocs = []) {
  const list = [];
  const seen = new Set();

  for (const assoc of activeAssocs) {
    const p = assoc?.providerId;
    if (!p || !p.isActive || p.verificationStatus !== 'verified' || !['clinic', 'hospital'].includes(p.type)) {
      continue;
    }
    const id = String(p._id);
    if (seen.has(id)) continue;
    seen.add(id);
    list.push({
      _id: p._id,
      name: p.name,
      type: p.type,
      address: p.address,
      phone: p.phone,
      operatingHours: p.operatingHours,
      department: assoc.department,
      designation: assoc.designation,
    });
  }

  const primary = profile?.providerId;
  if (
    primary &&
    primary.isActive &&
    primary.verificationStatus === 'verified' &&
    ['clinic', 'hospital'].includes(primary.type) &&
    !seen.has(String(primary._id))
  ) {
    list.unshift({
      _id: primary._id,
      name: primary.name,
      type: primary.type,
      address: primary.address,
      phone: primary.phone,
      operatingHours: primary.operatingHours,
    });
  }

  return list;
}

async function enrichDoctorsWithProviders(doctors) {
  const doctorUserIds = doctors.map((d) => d.userId?._id).filter(Boolean);
  const activeAssocs = doctorUserIds.length > 0
    ? await DoctorProvider.find({ doctorId: { $in: doctorUserIds }, status: 'active' })
      .populate('providerId', 'name type address phone operatingHours verificationStatus isActive')
      .lean()
    : [];

  const assocsByDoctor = new Map();
  for (const assoc of activeAssocs) {
    const key = String(assoc.doctorId);
    const arr = assocsByDoctor.get(key) || [];
    arr.push(assoc);
    assocsByDoctor.set(key, arr);
  }

  return doctors.map((doc) => {
    const uid = String(doc.userId?._id || '');
    return {
      ...doc,
      approvedProviders: collectApprovedProviders(doc, assocsByDoctor.get(uid) || []),
    };
  });
}

function buildDuplicateProviderQuery({ name, address }, excludeId = null) {
  const query = {
    type: { $in: ['clinic', 'hospital'] },
    name: { $regex: `^${escapeRegex(normalizeText(name))}$`, $options: 'i' },
    'address.city': { $regex: `^${escapeRegex(normalizeText(address.city))}$`, $options: 'i' },
    'address.state': { $regex: `^${escapeRegex(normalizeText(address.state))}$`, $options: 'i' },
    'address.pincode': normalizeText(address.pincode),
  };
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  return query;
}

export async function getMyProviders(req, res, next) {
  try {
    const [associations, profile] = await Promise.all([
      DoctorProvider.find({ doctorId: req.user.id })
        .populate(
          'providerId',
          'name type address phone description registrationDocument verificationStatus rejectionReason isActive createdBy verifiedAt createdAt updatedAt'
        )
        .sort({ updatedAt: -1 })
        .lean(),
      DoctorProfile.findOne({ userId: req.user.id })
        .populate(
          'providerId',
          'name type address phone description registrationDocument verificationStatus rejectionReason isActive createdBy verifiedAt createdAt updatedAt'
        )
        .lean(),
    ]);

    const items = associations
      .filter((assoc) => assoc.providerId)
      .map((assoc) => ({
        _id: assoc._id,
        provider: assoc.providerId,
        department: assoc.department,
        designation: assoc.designation || '',
        registrationDocument: assoc.registrationDocument || assoc.providerId.registrationDocument || '',
        associationStatus: assoc.status,
        rejectionReason: assoc.providerId.rejectionReason || assoc.rejectionReason || '',
        isOwner: String(assoc.providerId.createdBy || '') === String(req.user.id),
        createdAt: assoc.createdAt,
        updatedAt: assoc.updatedAt,
      }));

    if (
      profile?.providerId &&
      ['clinic', 'hospital'].includes(profile.providerId.type) &&
      !items.some((item) => String(item.provider._id) === String(profile.providerId._id))
    ) {
      items.push({
        _id: `primary-${profile.providerId._id}`,
        provider: profile.providerId,
        department: profile.specialty || 'General',
        designation: 'Primary Practice',
        registrationDocument: profile.providerId.registrationDocument || '',
        associationStatus:
          profile.providerId.isActive && profile.providerId.verificationStatus === 'verified'
            ? 'active'
            : profile.providerId.verificationStatus,
        rejectionReason: profile.providerId.rejectionReason || '',
        isOwner: String(profile.providerId.createdBy || '') === String(req.user.id),
        createdAt: profile.providerId.createdAt,
        updatedAt: profile.providerId.updatedAt,
      });
    }

    res.status(200).json({ success: true, data: { providers: items } });
  } catch (error) {
    next(error);
  }
}

export async function submitMyProvider(req, res, next) {
  try {
    const {
      name,
      type,
      address,
      phone,
      description,
      department,
      designation,
      registrationDocument,
    } = req.validatedData;

    const existingProvider = await Provider.findOne(buildDuplicateProviderQuery({ name, address }));
    if (existingProvider) {
      const existingAssoc = await DoctorProvider.findOne({
        doctorId: req.user.id,
        providerId: existingProvider._id,
      });
      if (existingAssoc) {
        throw new AppError(
          'You have already submitted or been associated with this clinic or hospital.',
          409
        );
      }

      const association = await DoctorProvider.create({
        doctorId: req.user.id,
        providerId: existingProvider._id,
        department,
        designation,
        registrationDocument,
        status: 'pending',
      });

      return res.status(201).json({
        success: true,
        message: 'Linked to existing clinic/hospital and submitted for Admin approval.',
        data: { provider: existingProvider, association, reusedExistingProvider: true },
      });
    }

    const provider = await Provider.create({
      name,
      type,
      address,
      phone,
      description,
      registrationDocument,
      createdBy: req.user.id,
      verificationStatus: 'pending',
      isActive: true,
    });

    const association = await DoctorProvider.create({
      doctorId: req.user.id,
      providerId: provider._id,
      department,
      designation,
      registrationDocument,
      status: 'pending',
    });

    res.status(201).json({
      success: true,
      message: 'Clinic/Hospital submitted for Admin approval.',
      data: { provider, association, reusedExistingProvider: false },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateMyProvider(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid provider ID format', 400);

    const [provider, association] = await Promise.all([
      Provider.findById(req.params.id),
      DoctorProvider.findOne({ doctorId: req.user.id, providerId: req.params.id }),
    ]);

    if (!provider || !association) {
      throw new AppError('Clinic or hospital submission not found', 404);
    }
    if (String(provider.createdBy || '') !== String(req.user.id)) {
      throw new AppError('You can only edit clinics or hospitals that you submitted', 403);
    }
    if (!['pending', 'rejected'].includes(provider.verificationStatus)) {
      throw new AppError('Approved clinics or hospitals cannot be edited directly', 403);
    }

    const data = req.validatedData;
    const nextName = data.name ?? provider.name;
    const nextAddress = {
      street: data.address?.street ?? provider.address?.street,
      city: data.address?.city ?? provider.address?.city,
      state: data.address?.state ?? provider.address?.state,
      pincode: data.address?.pincode ?? provider.address?.pincode,
    };

    const duplicate = await Provider.findOne(
      buildDuplicateProviderQuery({ name: nextName, address: nextAddress }, provider._id)
    ).select('_id');
    if (duplicate) {
      throw new AppError('Another clinic or hospital with this name and location already exists', 409);
    }

    if (data.name !== undefined) provider.name = data.name;
    if (data.type !== undefined) provider.type = data.type;
    if (data.address !== undefined) provider.address = nextAddress;
    if (data.phone !== undefined) provider.phone = data.phone;
    if (data.description !== undefined) provider.description = data.description;
    if (data.registrationDocument !== undefined) provider.registrationDocument = data.registrationDocument;

    if (data.department !== undefined) association.department = data.department;
    if (data.designation !== undefined) association.designation = data.designation;
    if (data.registrationDocument !== undefined) association.registrationDocument = data.registrationDocument;

    await Promise.all([provider.save(), association.save()]);

    res.status(200).json({
      success: true,
      message: 'Submission updated successfully.',
      data: { provider, association },
    });
  } catch (error) {
    next(error);
  }
}

export async function resubmitMyProvider(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid provider ID format', 400);

    const [provider, association] = await Promise.all([
      Provider.findById(req.params.id),
      DoctorProvider.findOne({ doctorId: req.user.id, providerId: req.params.id }),
    ]);

    if (!provider || !association) {
      throw new AppError('Clinic or hospital submission not found', 404);
    }
    if (String(provider.createdBy || '') !== String(req.user.id)) {
      throw new AppError('You can only resubmit clinics or hospitals that you submitted', 403);
    }
    if (provider.verificationStatus !== 'rejected') {
      throw new AppError('Only rejected submissions can be resubmitted', 409);
    }

    provider.verificationStatus = 'pending';
    provider.rejectionReason = undefined;
    provider.verifiedAt = undefined;
    provider.verifiedBy = undefined;

    association.status = 'pending';
    association.rejectionReason = undefined;
    association.reviewedAt = undefined;
    association.reviewedBy = undefined;

    await Promise.all([provider.save(), association.save()]);

    res.status(200).json({
      success: true,
      message: 'Submission resubmitted for Admin approval.',
      data: { provider, association },
    });
  } catch (error) {
    next(error);
  }
}
