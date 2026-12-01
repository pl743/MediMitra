import { Appointment } from '../models/Appointment.js';
import { AuditLog } from '../models/AuditLog.js';
import { DoctorProfile } from '../models/DoctorProfile.js';
import { DoctorProvider } from '../models/DoctorProvider.js';
import { ImportJob } from '../models/ImportJob.js';
import { Inventory } from '../models/Inventory.js';
import { LabBooking } from '../models/LabBooking.js';
import { Provider } from '../models/Provider.js';
import { PurchaseRequest } from '../models/PurchaseRequest.js';
import { Reservation } from '../models/Reservation.js';
import { TestCatalog } from '../models/TestCatalog.js';
import { User } from '../models/User.js';
import { emitToPharmacy } from '../config/socket.js';
import { createNotification } from '../services/notificationService.js';
import { AppError } from '../utils/AppError.js';
import { writeAuditLog } from '../utils/audit.js';
import { logger } from '../utils/logger.js';

function getPagination(query, defaultLimit = 20, maxLimit = 100) {
  if ((query.page !== undefined && !['string', 'number'].includes(typeof query.page))
      || (query.limit !== undefined && !['string', 'number'].includes(typeof query.limit))) {
    throw new AppError('page and limit must be single integer values', 400);
  }

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? defaultLimit : Number(query.limit);

  if (!Number.isInteger(page) || page < 1) {
    throw new AppError('page must be a positive integer', 400);
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    throw new AppError(`limit must be an integer between 1 and ${maxLimit}`, 400);
  }

  return { page, limit, skip: (page - 1) * limit };
}

export async function getAnalytics(req, res, next) {
  try {
    const [users, patients, doctors, pendingDoctors, verifiedDoctors, appointments, providers, pharmacies,
      labBookings, reservations, labTests, inventoryItems, lowStockItems, providerStatuses,
      doctorStatuses, appointmentStatuses, labBookingStatuses, recentActivity,
      appointmentTrends, registrationTrends, patientTrends, doctorTrends, labTrends,
      activeUsers, registeredLabs, pendingAppointments] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: 'patient' }),
      User.countDocuments({ role: 'doctor' }),
      User.countDocuments({ role: 'doctor', isVerified: false }),
      User.countDocuments({ role: 'doctor', isVerified: true }),
      Appointment.countDocuments(),
      Provider.countDocuments(),
      Provider.countDocuments({ type: 'pharmacy' }),
      LabBooking.countDocuments(),
      Reservation.countDocuments(),
      TestCatalog.countDocuments({ isActive: true }),
      Inventory.countDocuments(),
      Inventory.countDocuments({
        isAvailable: true,
        $expr: { $lte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, '$lowStockThreshold'] },
      }),
      Provider.aggregate([{ $group: { _id: '$verificationStatus', count: { $sum: 1 } } }]),
      User.aggregate([
        { $match: { role: 'doctor' } },
        { $group: { _id: '$isVerified', count: { $sum: 1 } } },
      ]),
      Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      LabBooking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      AuditLog.find().sort({ createdAt: -1 }).limit(10)
        .populate('actorId', 'firstName lastName')
        .select('actorId action resourceType createdAt success')
        .lean(),
      Appointment.aggregate([
        { $match: { createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: { createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: { role: 'patient', createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: { role: 'doctor', createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      LabBooking.aggregate([
        { $match: { createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      User.countDocuments({ isActive: true }),
      Provider.countDocuments({ type: 'laboratory' }),
      Appointment.countDocuments({ status: { $in: ['booked', 'confirmed'] } }),
    ]);

    res.status(200).json({
      success: true,
      data: {
        users,
        patients,
        doctors,
        pendingDoctors,
        verifiedDoctors,
        appointments,
        providers,
        pharmacies,
        labBookings,
        reservations,
        labTests,
        inventoryItems,
        lowStockItems,
        providerStatuses: Object.fromEntries(providerStatuses.map(({ _id, count }) => [_id, count])),
        doctorStatuses: Object.fromEntries(doctorStatuses.map(({ _id, count }) => [String(_id), count])),
        appointmentStatuses: Object.fromEntries(appointmentStatuses.map(({ _id, count }) => [_id, count])),
        labBookingStatuses: Object.fromEntries(labBookingStatuses.map(({ _id, count }) => [_id, count])),
        appointmentTrends,
        registrationTrends,
        patientTrends,
        doctorTrends,
        labTrends,
        activeUsers,
        registeredLabs,
        pendingAppointments,
        recentActivity,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getUsers(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = {};

    if (query.role !== undefined) {
      const roles = ['patient', 'doctor', 'lab_staff', 'pharmacist', 'admin'];
      if (typeof query.role !== 'string' || !roles.includes(query.role)) {
        throw new AppError('Invalid user role', 400);
      }
      filter.role = query.role;
    }

    if (query.isActive !== undefined) {
      if (typeof query.isActive !== 'string' || !['true', 'false'].includes(query.isActive)) {
        throw new AppError('isActive must be true or false', 400);
      }
      filter.isActive = query.isActive === 'true';
    }
    if (query.q) {
      const matcher = { $regex: query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ firstName: matcher }, { lastName: matcher }, { email: matcher }];
    }

    const [users, total] = await Promise.all([
      User.find(filter).select('-passwordHash -passwordResetToken -refreshTokens')
        .sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: { users, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export async function getDoctors(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = { role: 'doctor' };
    if (query.isActive !== undefined) filter.isActive = query.isActive === 'true';
    if (query.q) {
      const matcher = { $regex: query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
      filter.$or = [{ firstName: matcher }, { lastName: matcher }, { email: matcher }];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('firstName lastName email phone isActive isVerified createdAt')
        .sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      User.countDocuments(filter),
    ]);
    const doctorIds = users.map((user) => user._id);
    const [profiles, associations] = doctorIds.length > 0
      ? await Promise.all([
          DoctorProfile.find({ userId: { $in: doctorIds } })
            .populate('providerId', 'name type verificationStatus isActive address')
            .lean(),
          DoctorProvider.find({ doctorId: { $in: doctorIds } })
            .populate('providerId', 'name type verificationStatus isActive address')
            .sort({ updatedAt: -1 })
            .lean(),
        ])
      : [[], []];
    const profileByUserId = new Map(profiles.map((profile) => [String(profile.userId), profile]));
    const associationsByDoctorId = new Map();
    for (const assoc of associations) {
      const key = String(assoc.doctorId);
      const list = associationsByDoctorId.get(key) || [];
      if (assoc.providerId) list.push(assoc);
      associationsByDoctorId.set(key, list);
    }
    res.status(200).json({
      success: true,
      data: {
        doctors: users.map((user) => ({
          ...user,
          profile: profileByUserId.get(String(user._id)) || null,
          clinicAssociations: associationsByDoctorId.get(String(user._id)) || [],
        })),
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyDoctor(req, res, next) {
  try {
    const { status, reason } = req.validatedData ?? req.body;
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid doctor ID format', 400);
    const doctor = await User.findOne({ _id: req.params.id, role: 'doctor' });
    if (!doctor) throw new AppError('Doctor not found', 404);
    const profile = await DoctorProfile.findOne({ userId: doctor._id });
    if (status === 'verified') {
      if (!profile) throw new AppError('A doctor profile is required before verification', 409);
      profile.verificationStatus = 'verified';
      profile.rejectionReason = undefined;
      profile.verifiedAt = new Date();
      profile.verifiedBy = req.user.id;
      await profile.save();
    } else if (profile) {
      profile.verificationStatus = 'rejected';
      profile.rejectionReason = reason;
      profile.verifiedAt = undefined;
      profile.verifiedBy = undefined;
      await profile.save();
    } else {
      throw new AppError('A doctor profile is required before rejection', 409);
    }

    doctor.isVerified = status === 'verified';
    await doctor.save();
    await writeAuditLog(req, {
      action: 'admin.verify_doctor',
      resourceType: 'User',
      resourceId: doctor._id,
      metadata: {
        status,
        reason: status === 'rejected' ? reason : undefined,
      },
    });
    res.status(200).json({
      success: true,
      data: {
        doctor: {
          _id: doctor._id,
          firstName: doctor.firstName,
          lastName: doctor.lastName,
          isActive: doctor.isActive,
          isVerified: doctor.isVerified,
        },
        profile,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAppointments(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = {};
    if (query.status) filter.status = query.status;
    if (query.doctorId) filter.doctorId = query.doctorId;
    if (query.patientId) filter.patientId = query.patientId;
    if (query.from || query.to) {
      filter['bookingDetails.slotStartTime'] = {};
      if (query.from) filter['bookingDetails.slotStartTime'].$gte = new Date(query.from);
      if (query.to) filter['bookingDetails.slotStartTime'].$lt = new Date(query.to);
    }
    const [appointments, total] = await Promise.all([
      Appointment.find(filter)
        .populate('doctorId', 'firstName lastName')
        .populate('patientId', 'firstName lastName')
        .populate('providerId', 'name')
        .sort({ 'bookingDetails.slotStartTime': -1 })
        .skip(skip).limit(limit).lean(),
      Appointment.countDocuments(filter),
    ]);
    res.status(200).json({
      success: true,
      data: { appointments, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    const { isActive } = req.validatedData ?? req.body;
    if (req.params.id === req.user.id && !isActive) {
      throw new AppError('You cannot deactivate your own account', 400);
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { isActive },
      { new: true, runValidators: true }
    );
    if (!user) throw new AppError('User not found', 404);
    await writeAuditLog(req, {
      action: 'admin.update_user_status',
      resourceType: 'User',
      resourceId: user._id,
      metadata: { isActive },
    });

    res.status(200).json({ success: true, data: { user } });
  } catch (error) {
    next(error);
  }
}

export async function getProviders(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = {};

    if (query.type !== undefined) {
      if (query.type === 'clinic_hospital') {
        filter.type = { $in: ['clinic', 'hospital'] };
      } else {
        const types = ['hospital', 'clinic', 'laboratory', 'pharmacy'];
        if (typeof query.type !== 'string' || !types.includes(query.type)) {
          throw new AppError('Invalid provider type', 400);
        }
        filter.type = query.type;
      }
    }
    if (query.verificationStatus !== undefined) {
      const statuses = ['pending', 'verified', 'rejected'];
      if (typeof query.verificationStatus !== 'string'
          || !statuses.includes(query.verificationStatus)) {
        throw new AppError('Invalid provider verification status', 400);
      }
      filter.verificationStatus = query.verificationStatus;
    }
    if (query.pendingUpdate !== undefined) {
      filter['pendingUpdate.status'] = query.pendingUpdate;
    }
    if (query.isActive !== undefined) {
      filter.isActive = query.isActive === 'true';
    }
    if (query.city) {
      filter['address.city'] = { $regex: query.city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }
    if (query.state) {
      filter['address.state'] = { $regex: query.state.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }
    if (query.q) {
      filter.name = { $regex: query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
    }

    const [providers, total, distinctCities, distinctStates] = await Promise.all([
      Provider.find(filter)
        .populate('createdBy', 'firstName lastName email phone')
        .populate('verifiedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Provider.countDocuments(filter),
      Provider.distinct('address.city', filter.type ? { type: filter.type } : {}),
      Provider.distinct('address.state', filter.type ? { type: filter.type } : {}),
    ]);

    const providerIds = providers.map((p) => p._id);
    const associations = providerIds.length > 0
      ? await DoctorProvider.find({ providerId: { $in: providerIds } })
        .populate('doctorId', 'firstName lastName email phone')
        .lean()
      : [];

    const creatorIds = providers.map((p) => p.createdBy?._id).filter(Boolean);
    const doctorProfiles = creatorIds.length > 0
      ? await DoctorProfile.find({ userId: { $in: creatorIds } })
        .select('userId specialty experience qualifications verificationStatus')
        .lean()
      : [];
    const profileByDoctorId = new Map(doctorProfiles.map((dp) => [String(dp.userId), dp]));

    const assocsByProvider = new Map();
    for (const assoc of associations) {
      const key = String(assoc.providerId);
      const list = assocsByProvider.get(key) || [];
      list.push(assoc);
      assocsByProvider.set(key, list);
    }

    const enrichedProviders = providers.map((p) => ({
      ...p,
      associations: assocsByProvider.get(String(p._id)) || [],
      submittingDoctorProfile: p.createdBy?._id
        ? profileByDoctorId.get(String(p.createdBy._id)) || null
        : null,
    }));

    res.status(200).json({
      success: true,
      data: {
        providers: enrichedProviders,
        filterOptions: {
          cities: distinctCities.filter(Boolean).sort((a, b) => a.localeCompare(b)),
          states: distinctStates.filter(Boolean).sort((a, b) => a.localeCompare(b)),
        },
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function verifyProvider(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid provider ID format', 400);
    const { status, reason } = req.validatedData ?? req.body;

    const provider = await Provider.findById(req.params.id);
    if (!provider) throw new AppError('Provider not found', 404);

    const hasPendingUpdate =
      provider.verificationStatus === 'verified' &&
      provider.pendingUpdate?.status === 'pending';

    if (hasPendingUpdate) {
      if (status === 'rejected' && ['clinic', 'hospital'].includes(provider.type) && !reason?.trim()) {
        throw new AppError('A rejection reason is required when rejecting a clinic or hospital', 400);
      }

      if (status === 'verified') {
        const updateData = provider.pendingUpdate;
        if (updateData.name && updateData.address?.city && updateData.address?.state) {
          const dupQuery = {
            _id: { $ne: provider._id },
            type: { $in: ['clinic', 'hospital'] },
            name: { $regex: `^${updateData.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
            'address.city': { $regex: `^${updateData.address.city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
            'address.state': { $regex: `^${updateData.address.state.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' },
          };
          if (updateData.address.pincode) {
            dupQuery['address.pincode'] = updateData.address.pincode.trim();
          }
          const duplicate = await Provider.findOne(dupQuery).select('_id');
          if (duplicate) {
            throw new AppError('Another clinic or hospital with this name and location already exists', 409);
          }
        }

        if (updateData.name !== undefined) provider.name = updateData.name;
        if (updateData.type !== undefined) provider.type = updateData.type;
        if (updateData.address !== undefined) {
          provider.address = {
            street: updateData.address.street,
            city: updateData.address.city,
            state: updateData.address.state,
            ...(updateData.address.pincode ? { pincode: updateData.address.pincode } : {}),
          };
        }
        if (updateData.phone !== undefined) provider.phone = updateData.phone;
        if (updateData.description !== undefined) provider.description = updateData.description;
        if (updateData.registrationDocument !== undefined) {
          provider.registrationDocument = updateData.registrationDocument;
        }

        const ownerUserId = updateData.submittedBy || provider.createdBy;
        if (
          ownerUserId &&
          (updateData.department !== undefined ||
            updateData.designation !== undefined ||
            updateData.registrationDocument !== undefined)
        ) {
          const ownerAssoc = await DoctorProvider.findOne({
            doctorId: ownerUserId,
            providerId: provider._id,
          });
          if (ownerAssoc && !Array.isArray(ownerAssoc)) {
            if (updateData.department !== undefined) ownerAssoc.department = updateData.department;
            if (updateData.designation !== undefined) ownerAssoc.designation = updateData.designation;
            if (updateData.registrationDocument !== undefined) {
              ownerAssoc.registrationDocument = updateData.registrationDocument;
            }
            if (typeof ownerAssoc.save === 'function') await ownerAssoc.save();
          }
        }

        provider.pendingUpdate = undefined;
        provider.rejectionReason = undefined;
        provider.verifiedAt = new Date();
        provider.verifiedBy = req.user.id;
        provider.isActive = true;
      } else {
        provider.pendingUpdate.status = 'rejected';
        provider.pendingUpdate.rejectionReason = reason?.trim() || undefined;
      }

      await provider.save();

      try {
        const assocDoctors = await DoctorProvider.find({ providerId: provider._id }).distinct('doctorId');
        const recipientIds = new Set(assocDoctors.map(String));
        if (provider.createdBy) recipientIds.add(String(provider.createdBy));

        await Promise.all(
          [...recipientIds].map((userId) =>
            createNotification({
              userId,
              type: status === 'verified' ? 'provider_approved' : 'provider_rejected',
              title:
                status === 'verified'
                  ? `${provider.name} Update Approved`
                  : `${provider.name} Update Rejected`,
              message:
                status === 'verified'
                  ? `Your requested update for "${provider.name}" has been approved by Admin.`
                  : `Your requested update for "${provider.name}" was rejected. Existing verified details remain active. Reason: ${reason?.trim() || 'Please review and submit again.'}`,
              relatedModel: 'Provider',
              relatedId: provider._id,
            })
          )
        );
      } catch (notifyError) {
        logger.error(
          { error: notifyError.message, providerId: String(provider._id) },
          'Provider update verification saved, but notification failed'
        );
      }

      await writeAuditLog(req, {
        action: 'admin.verify_provider',
        resourceType: 'Provider',
        resourceId: provider._id,
        metadata: {
          status,
          pendingUpdate: true,
          reason: status === 'rejected' ? reason : undefined,
        },
      });

      return res.status(200).json({ success: true, data: { provider } });
    }

    if (provider.verificationStatus === status) {
      throw new AppError(`Provider is already ${status}`, 409);
    }
    if (status === 'rejected' && ['clinic', 'hospital'].includes(provider.type) && !reason?.trim()) {
      throw new AppError('A rejection reason is required when rejecting a clinic or hospital', 400);
    }

    provider.verificationStatus = status;
    provider.verifiedAt = status === 'verified' ? new Date() : undefined;
    provider.verifiedBy = status === 'verified' ? req.user.id : undefined;
    provider.rejectionReason = status === 'rejected' ? (reason?.trim() || undefined) : undefined;
    if (status === 'verified') {
      provider.isActive = true;
    }
    await provider.save();

    if (status === 'verified') {
      await DoctorProvider.updateMany(
        { providerId: provider._id, status: { $in: ['pending', 'rejected'] } },
        {
          $set: {
            status: 'active',
            reviewedBy: req.user.id,
            reviewedAt: new Date(),
          },
          $unset: { rejectionReason: 1 },
        }
      );

      if (['clinic', 'hospital'].includes(provider.type) && provider.createdBy) {
        const ownerProfile = await DoctorProfile.findOne({ userId: provider.createdBy });
        if (
          ownerProfile &&
          !Array.isArray(ownerProfile) &&
          !ownerProfile.providerId &&
          typeof ownerProfile.save === 'function'
        ) {
          ownerProfile.providerId = provider._id;
          await ownerProfile.save();
        }
      }
    } else if (status === 'rejected') {
      await DoctorProvider.updateMany(
        { providerId: provider._id, status: { $in: ['pending', 'active'] } },
        {
          $set: {
            status: 'rejected',
            rejectionReason: reason?.trim() || undefined,
            reviewedBy: req.user.id,
            reviewedAt: new Date(),
          },
        }
      );
    }

    if (provider.managedBy) {
      await User.findOneAndUpdate({
        _id: provider.managedBy,
        role: { $ne: 'doctor' },
      }, { isVerified: status === 'verified' }, { runValidators: true });
    }

    // Notify submitting / associated doctors
    try {
      const assocDoctors = await DoctorProvider.find({ providerId: provider._id }).distinct('doctorId');
      const recipientIds = new Set(assocDoctors.map(String));
      if (provider.createdBy) recipientIds.add(String(provider.createdBy));

      await Promise.all(
        [...recipientIds].map((userId) =>
          createNotification({
            userId,
            type: status === 'verified' ? 'provider_approved' : 'provider_rejected',
            title: status === 'verified' ? `${provider.name} Approved` : `${provider.name} Rejected`,
            message:
              status === 'verified'
                ? `Your ${provider.type} "${provider.name}" has been approved by Admin and is now active.`
                : `Your ${provider.type} "${provider.name}" was rejected. Reason: ${reason?.trim() || 'Please review details and resubmit.'}`,
            relatedModel: 'Provider',
            relatedId: provider._id,
          })
        )
      );
    } catch (notifyError) {
      logger.error(
        { error: notifyError.message, providerId: String(provider._id) },
        'Provider verification updated, but notification failed'
      );
    }

    await writeAuditLog(req, {
      action: 'admin.verify_provider',
      resourceType: 'Provider',
      resourceId: provider._id,
      metadata: { status, reason: status === 'rejected' ? reason : undefined },
    });

    res.status(200).json({ success: true, data: { provider } });
  } catch (error) {
    next(error);
  }
}

export async function updateProviderStatus(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid provider ID format', 400);
    const { isActive } = req.validatedData ?? req.body;

    const provider = await Provider.findById(req.params.id);
    if (!provider) throw new AppError('Provider not found', 404);

    provider.isActive = isActive;
    await provider.save();

    if (!isActive) {
      await DoctorProvider.updateMany(
        { providerId: provider._id, status: 'active' },
        { $set: { status: 'inactive' } }
      );
      try {
        const assocDoctors = await DoctorProvider.find({ providerId: provider._id }).distinct('doctorId');
        const recipientIds = new Set(assocDoctors.map(String));
        if (provider.createdBy) recipientIds.add(String(provider.createdBy));

        await Promise.all(
          [...recipientIds].map((userId) =>
            createNotification({
              userId,
              type: 'provider_deactivated',
              title: `${provider.name} Deactivated`,
              message: `Your ${provider.type} "${provider.name}" has been deactivated by Admin.`,
              relatedModel: 'Provider',
              relatedId: provider._id,
            })
          )
        );
      } catch (notifyError) {
        logger.error(
          { error: notifyError.message, providerId: String(provider._id) },
          'Provider deactivated, but notification failed'
        );
      }
    } else if (provider.verificationStatus === 'verified') {
      await DoctorProvider.updateMany(
        { providerId: provider._id, status: 'inactive' },
        { $set: { status: 'active' } }
      );
    }

    await writeAuditLog(req, {
      action: 'admin.update_provider_status',
      resourceType: 'Provider',
      resourceId: provider._id,
      metadata: { isActive },
    });

    res.status(200).json({ success: true, data: { provider } });
  } catch (error) {
    next(error);
  }
}

export async function createProvider(req, res, next) {
  try {
    const { managedBy, ...providerData } = req.validatedData;
    if (managedBy) await requireProviderManager(managedBy, providerData.type);
    const provider = await Provider.create({
      ...providerData,
      ...(managedBy ? { managedBy } : {}),
      verificationStatus: 'pending',
      isActive: true,
    });
    await writeAuditLog(req, {
      action: 'admin.create_provider',
      resourceType: 'Provider',
      resourceId: provider._id,
      metadata: { type: provider.type },
    });
    res.status(201).json({ success: true, data: { provider } });
  } catch (error) {
    next(error);
  }
}

export async function updateProvider(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid provider ID format', 400);
    const existing = await Provider.findById(req.params.id);
    if (!existing) throw new AppError('Provider not found', 404);
    const updates = { ...req.validatedData };
    const requestedType = updates.type ?? existing.type;
    if (updates.managedBy !== undefined) {
      if (updates.managedBy === null) {
        delete updates.managedBy;
      } else {
        await requireProviderManager(updates.managedBy, requestedType);
      }
    } else if (requestedType !== existing.type && existing.managedBy) {
      throw new AppError('Unassign the staff manager before changing the provider type', 400);
    }

    const updateOperation = { $set: updates };
    if (req.validatedData.managedBy === null) updateOperation.$unset = { managedBy: 1 };
    const provider = await Provider.findByIdAndUpdate(
      req.params.id,
      updateOperation,
      { new: true, runValidators: true }
    );
    if (!provider) throw new AppError('Provider not found', 404);
    await writeAuditLog(req, {
      action: 'admin.update_provider',
      resourceType: 'Provider',
      resourceId: provider._id,
      metadata: { fields: Object.keys(req.validatedData) },
    });
    res.status(200).json({ success: true, data: { provider } });
  } catch (error) {
    next(error);
  }
}

async function requireProviderManager(userId, providerType) {
  const managerRole = {
    laboratory: 'lab_staff',
    pharmacy: 'pharmacist',
  }[providerType];
  if (!managerRole) {
    throw new AppError('Only laboratories and pharmacies can be assigned staff managers', 400);
  }
  const manager = await User.findOne({ _id: userId, role: managerRole, isActive: true }).select('_id');
  if (!manager) {
    const roleLabel = managerRole === 'lab_staff' ? 'lab staff' : 'Pharmacy Staff';
    throw new AppError(`Select an active ${roleLabel} account`, 400);
  }
}

export async function handleImport(req, res, next) {
  try {
    throw new AppError('Bulk import is not implemented yet', 501);
  } catch (error) {
    next(error);
  }
}

export async function getImportJobs(req, res, next) {
  try {
    const { page, limit, skip } = getPagination(req.query);
    const filter = {};
    if (req.query.type !== undefined) {
      const types = ['test_catalog', 'medicine_catalog', 'pharmacy_inventory'];
      if (typeof req.query.type !== 'string' || !types.includes(req.query.type)) {
        throw new AppError('Invalid import type', 400);
      }
      filter.type = req.query.type;
    }

    const [jobs, total] = await Promise.all([
      ImportJob.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ImportJob.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: { jobs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export async function getAuditLogs(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = {};
    if (query.action !== undefined) {
      if (typeof query.action !== 'string') throw new AppError('Invalid audit action', 400);
      filter.action = query.action;
    }
    if (query.q) {
      const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matcher = { $regex: escaped, $options: 'i' };
      filter.$or = [{ action: matcher }, { resourceType: matcher }];
    }
    if (query.from || query.to) {
      filter.createdAt = {};
      if (query.from) filter.createdAt.$gte = new Date(query.from);
      if (query.to) filter.createdAt.$lte = new Date(query.to);
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .populate('actorId', 'firstName lastName email')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: { logs, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseRequests(req, res, next) {
  try {
    const query = req.validatedQuery ?? req.query;
    const { page, limit, skip } = getPagination(query);
    const filter = {};
    if (query.status) filter.status = query.status;

    const [requests, total] = await Promise.all([
      PurchaseRequest.find(filter)
        .populate('pharmacyId', 'name address')
        .populate('requestedBy', 'firstName lastName email')
        .populate('reviewedBy', 'firstName lastName')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PurchaseRequest.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: { requests, pagination: { page, limit, total, pages: Math.ceil(total / limit) } },
    });
  } catch (error) {
    next(error);
  }
}

export async function reviewPurchaseRequest(req, res, next) {
  try {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw new AppError('Invalid purchase request ID format', 400);
    const { status, reviewNote } = req.validatedData ?? req.body;
    const now = new Date();

    const purchaseRequest = await PurchaseRequest.findOneAndUpdate(
      { _id: req.params.id, status: 'pending' },
      {
        $set: {
          status,
          reviewedBy: req.user.id,
          reviewedAt: now,
          ...(reviewNote ? { reviewNote } : {}),
        },
      },
      { new: true, runValidators: true }
    )
      .populate('pharmacyId', 'name managedBy')
      .populate('requestedBy', 'firstName lastName');

    if (!purchaseRequest) {
      const existing = await PurchaseRequest.findById(req.params.id).select('status').lean();
      if (!existing) throw new AppError('Purchase request not found', 404);
      throw new AppError(`Purchase request has already been ${existing.status}`, 409);
    }

    await writeAuditLog(req, {
      action: `admin.purchase_request_${status}`,
      resourceType: 'PurchaseRequest',
      resourceId: purchaseRequest._id,
      metadata: { status, reviewNote },
    });

    const recipientId = purchaseRequest.pharmacyId?.managedBy || purchaseRequest.requestedBy?._id;
    if (recipientId) {
      try {
        await createNotification({
          userId: recipientId,
          type: status === 'approved' ? 'purchase_request_approved' : 'purchase_request_rejected',
          title: `Purchase request ${status}`,
          message:
            status === 'approved'
              ? `Your stock replenishment request (${purchaseRequest.items.length} item(s)) was approved.${reviewNote ? ` Note: ${reviewNote}` : ''}`
              : `Your stock replenishment request was rejected: ${reviewNote}`,
          relatedModel: 'PurchaseRequest',
          relatedId: purchaseRequest._id,
        });
      } catch (err) {
        logger.warn({ error: err.message }, 'Purchase request reviewed but pharmacist notification failed');
      }
      if (purchaseRequest.pharmacyId?._id) {
        emitToPharmacy(purchaseRequest.pharmacyId._id, 'pharmacy:event', {
          kind: `purchase_request_${status}`,
          purchaseRequestId: String(purchaseRequest._id),
          status,
        });
      }
    }

    res.status(200).json({ success: true, data: { purchaseRequest } });
  } catch (error) {
    next(error);
  }
}
