import { LabBooking } from '../models/LabBooking.js';
import { Provider } from '../models/Provider.js';
import { AppError } from '../utils/AppError.js';

function getPagination(query) {
  if ((query.page !== undefined && typeof query.page !== 'string')
      || (query.limit !== undefined && typeof query.limit !== 'string')) {
    throw new AppError('page and limit must be single integer values', 400);
  }
  const page = Number(query.page ?? 1);
  const limit = Number(query.limit ?? 10);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1) {
    throw new AppError('page and limit must be positive integers', 400);
  }
  const safeLimit = Math.min(50, limit);
  return { page, limit: safeLimit, skip: (page - 1) * safeLimit };
}

export async function getLabDashboard(req, res, next) {
  try {
    const pagination = getPagination(req.query || {});
    const labs = await Provider.find({
      type: 'laboratory',
      managedBy: req.user.id,
      isActive: true,
    })
      .select('name type address phone email website description operatingHours verificationStatus isActive')
      .lean();
    const labIds = labs.map((lab) => lab._id);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const tomorrowStart = new Date(todayStart);
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    const labFilter = { labId: { $in: labIds } };

    const [statusCounts, todayBookings, todayTotal, managedBookings, managedTotal] = await Promise.all([
      LabBooking.aggregate([
        { $match: labFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      LabBooking.find({
        ...labFilter,
        scheduledAt: { $gte: todayStart, $lt: tomorrowStart },
      })
        .populate('patientId', 'firstName lastName')
        .populate('labId', 'name')
        .populate('testId', 'name category sampleType')
        .populate('reportId', '_id originalFilename uploadedAt')
        .sort({ scheduledAt: 1 })
        .limit(100)
        .lean(),
      LabBooking.countDocuments({
        ...labFilter,
        scheduledAt: { $gte: todayStart, $lt: tomorrowStart },
      }),
      LabBooking.find({
        ...labFilter,
      })
        .populate('patientId', 'firstName lastName')
        .populate('labId', 'name')
        .populate('testId', 'name category sampleType')
        .populate('reportId', '_id originalFilename uploadedAt')
        .sort({ scheduledAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.limit)
        .lean(),
      LabBooking.countDocuments(labFilter),
    ]);

    const bookingsByStatus = Object.fromEntries(statusCounts.map(({ _id, count }) => [_id, count]));
    const pending = ['requested', 'confirmed', 'sample_collected', 'processing']
      .reduce((total, status) => total + (bookingsByStatus[status] || 0), 0);

    res.status(200).json({
      success: true,
      data: {
        labs,
        statistics: {
          total: statusCounts.reduce((total, { count }) => total + count, 0),
          pending,
          completed: bookingsByStatus.report_ready || 0,
          today: todayTotal,
          bookingsByStatus,
        },
        todayBookings,
        managedBookings,
        pagination: {
          page: pagination.page,
          limit: pagination.limit,
          total: managedTotal,
          pages: Math.ceil(managedTotal / pagination.limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}
