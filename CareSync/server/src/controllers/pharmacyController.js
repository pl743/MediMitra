/**
 * pharmacyController.js — Dedicated Pharmacy Staff Portal HTTP handlers.
 *
 * Security & privacy invariants:
 * - Every staff endpoint strictly scopes data to the pharmacy managed by req.user.id.
 * - Client-supplied pharmacyId is never trusted for authorization.
 * - Prescriptions cannot be edited by Pharmacy Staff; only order fulfillment is tracked.
 * - Patient data exposed on orders is strictly limited to necessary fulfillment details.
 * - Audit logs are read-only for Pharmacy Staff.
 */

import { AuditLog } from '../models/AuditLog.js';
import { DispensingRecord } from '../models/DispensingRecord.js';
import { Inventory } from '../models/Inventory.js';
import { InventoryEvent } from '../models/InventoryEvent.js';
import { Medicine } from '../models/Medicine.js';
import { MedicineBatch } from '../models/MedicineBatch.js';
import { PrescriptionOrder } from '../models/PrescriptionOrder.js';
import { Provider } from '../models/Provider.js';
import { PurchaseRequest } from '../models/PurchaseRequest.js';
import { User } from '../models/User.js';
import { emitToPharmacy } from '../config/socket.js';
import { createNotification } from '../services/notificationService.js';
import {
  dispenseOrderTransactionally,
  enrichOrderAvailability,
  markExpiredBatches,
  notifyPharmacyAlerts,
  syncInventoryFromBatches,
} from '../services/pharmacyService.js';
import { AppError } from '../utils/AppError.js';
import { safeWriteAuditLog } from '../utils/audit.js';
import { logger } from '../utils/logger.js';

const NEAR_EXPIRY_DAYS = 30;

function validateId(id) {
  if (!/^[a-f\d]{24}$/i.test(id)) throw new AppError('Invalid ID format', 400);
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getPagination(query, defaultLimit = 20, maxLimit = 100) {
  const page = Math.max(1, Number(query.page ?? 1) || 1);
  const limit = Math.min(maxLimit, Math.max(1, Number(query.limit ?? defaultLimit) || defaultLimit));
  return { page, limit, skip: (page - 1) * limit };
}

async function getAssignedPharmacy(userId) {
  const pharmacy = await Provider.findOne({
    managedBy: userId,
    type: 'pharmacy',
    isActive: true,
  })
    .select('name type address phone email website description operatingHours verificationStatus isActive managedBy')
    .lean();
  return pharmacy;
}

async function requireAssignedPharmacy(userId) {
  const pharmacy = await getAssignedPharmacy(userId);
  if (!pharmacy) {
    throw new AppError('No active pharmacy is assigned to your account', 404);
  }
  return pharmacy;
}

function decorateInventoryItem(item, batchStatsMap, now, nearExpiryCutoff) {
  const availableQuantity = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
  const stats = batchStatsMap.get(String(item.medicineId?._id || item.medicineId)) || {
    batchCount: 0,
    activeBatchCount: 0,
    expiringSoonCount: 0,
    expiredCount: 0,
    nearestExpiryDate: item.expiryDate || null,
    nearestBatchNumber: item.batchNumber || null,
  };
  let stockStatus = 'in_stock';
  if (availableQuantity <= 0) stockStatus = 'out_of_stock';
  else if (availableQuantity <= (item.lowStockThreshold ?? 10)) stockStatus = 'low_stock';

  const nearestExpiry = stats.nearestExpiryDate ? new Date(stats.nearestExpiryDate) : null;
  const isNearExpiry = Boolean(nearestExpiry && nearestExpiry > now && nearestExpiry <= nearExpiryCutoff);
  const isExpired = Boolean(nearestExpiry && nearestExpiry <= now);

  return {
    ...item,
    availableQuantity,
    stockStatus,
    batchSummary: stats,
    isNearExpiry,
    isExpired,
  };
}

export async function getPharmacyDirectory(req, res, next) {
  try {
    const pharmacies = await Provider.find({
      type: 'pharmacy',
      isActive: true,
      verificationStatus: 'verified',
    })
      .select('name address phone operatingHours')
      .sort({ name: 1 })
      .lean();
    res.status(200).json({ success: true, data: { pharmacies } });
  } catch (error) {
    next(error);
  }
}

export async function getPharmacyDashboard(req, res, next) {
  try {
    const pharmacy = await getAssignedPharmacy(req.user.id);
    if (!pharmacy) {
      return res.status(200).json({
        success: true,
        data: {
          pharmacy: null,
          statistics: {
            totalMedicines: 0,
            totalAvailableStock: 0,
            pendingOrders: 0,
            processingOrders: 0,
            dispensedOrders: 0,
            lowStockMedicines: 0,
            expiringSoonMedicines: 0,
            expiredBatches: 0,
            pendingPurchaseRequests: 0,
          },
          recentOrders: [],
          inventoryOverview: [],
          lowStockAlerts: [],
          expiryAlerts: [],
          recentDispensing: [],
          recentActivities: [],
          categoryDistribution: [],
          stockStatusSummary: { inStock: 0, lowStock: 0, outOfStock: 0 },
          orderStatusOverview: {},
        },
      });
    }

    const now = new Date();
    const nearExpiryCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
    await markExpiredBatches(pharmacy._id);

    const [
      inventoryItems,
      batches,
      orderStatusAggregation,
      recentOrders,
      recentDispensing,
      pendingPurchaseRequests,
      recentAuditLogs,
    ] = await Promise.all([
      Inventory.find({ pharmacyId: pharmacy._id })
        .populate('medicineId', 'brandName genericName strength form category manufacturer requiresPrescription')
        .sort({ updatedAt: -1 })
        .lean(),
      MedicineBatch.find({ pharmacyId: pharmacy._id })
        .populate('medicineId', 'brandName genericName strength form')
        .sort({ expiryDate: 1 })
        .lean(),
      PrescriptionOrder.aggregate([
        { $match: { pharmacyId: pharmacy._id } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      PrescriptionOrder.find({ pharmacyId: pharmacy._id })
        .populate('patientId', 'firstName lastName age gender')
        .populate('doctorId', 'firstName lastName')
        .populate('prescriptionId', 'issuedAt')
        .sort({ priority: -1, createdAt: -1 })
        .limit(6)
        .lean(),
      DispensingRecord.find({ pharmacyId: pharmacy._id })
        .populate('patientId', 'firstName lastName')
        .populate('dispensedBy', 'firstName lastName')
        .populate('items.medicineId', 'brandName genericName strength form')
        .sort({ dispensedAt: -1 })
        .limit(6)
        .lean(),
      PurchaseRequest.countDocuments({ pharmacyId: pharmacy._id, status: 'pending' }),
      AuditLog.find({
        actorId: req.user.id,
        action: { $regex: /^pharmacy\./ },
      })
        .select('action resourceType resourceId metadata createdAt')
        .sort({ createdAt: -1 })
        .limit(8)
        .lean(),
    ]);

    const totalMedicines = inventoryItems.length;
    const totalAvailableStock = inventoryItems.reduce(
      (sum, item) => sum + Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0)),
      0
    );

    const categoryMap = new Map();
    let inStockCount = 0;
    let lowStockCount = 0;
    let outOfStockCount = 0;
    const decoratedInventory = inventoryItems.map((item) => {
      const availableQuantity = Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0));
      const threshold = item.lowStockThreshold ?? 10;
      if (availableQuantity <= 0) outOfStockCount += 1;
      else if (availableQuantity <= threshold) lowStockCount += 1;
      else inStockCount += 1;

      const cat = item.medicineId?.category?.trim() || 'General';
      const entry = categoryMap.get(cat) || { category: cat, medicineCount: 0, availableStock: 0 };
      entry.medicineCount += 1;
      entry.availableStock += availableQuantity;
      categoryMap.set(cat, entry);

      return { ...item, availableQuantity };
    });

    const lowStockItems = decoratedInventory.filter(
      (item) => item.availableQuantity <= (item.lowStockThreshold ?? 10)
    );
    const categoryDistribution = [...categoryMap.values()]
      .sort((a, b) => b.availableStock - a.availableStock)
      .slice(0, 8);

    const nearExpiryBatches = batches.filter(
      (b) => b.status === 'active' && b.quantity > 0 && new Date(b.expiryDate) > now && new Date(b.expiryDate) <= nearExpiryCutoff
    );
    const expiredBatches = batches.filter(
      (b) => (b.status === 'expired' || new Date(b.expiryDate) <= now) && b.quantity > 0
    );
    const expiringMedicineIds = new Set(
      nearExpiryBatches.map((b) => String(b.medicineId?._id || b.medicineId))
    );

    const orderStatusOverview = Object.fromEntries(
      orderStatusAggregation.map(({ _id, count }) => [_id, count])
    );

    const pendingOrders = orderStatusOverview.pending || 0;
    const processingOrders =
      (orderStatusOverview.accepted || 0) +
      (orderStatusOverview.processing || 0) +
      (orderStatusOverview.partially_dispensed || 0);
    const dispensedOrders = orderStatusOverview.dispensed || 0;

    return res.status(200).json({
      success: true,
      data: {
        pharmacy,
        statistics: {
          totalMedicines,
          totalAvailableStock,
          pendingOrders,
          processingOrders,
          dispensedOrders,
          lowStockMedicines: lowStockItems.length,
          expiringSoonMedicines: expiringMedicineIds.size,
          expiredBatches: expiredBatches.length,
          pendingPurchaseRequests,
        },
        recentOrders,
        inventoryOverview: decoratedInventory.slice(0, 6),
        lowStockAlerts: lowStockItems.slice(0, 6),
        expiryAlerts: [...expiredBatches, ...nearExpiryBatches].slice(0, 6),
        recentDispensing,
        recentActivities: recentAuditLogs,
        categoryDistribution,
        stockStatusSummary: {
          inStock: inStockCount,
          lowStock: lowStockCount,
          outOfStock: outOfStockCount,
        },
        orderStatusOverview,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getMyPharmacyProfile(req, res, next) {
  try {
    const pharmacy = await getAssignedPharmacy(req.user.id);
    res.status(200).json({ success: true, data: { pharmacy } });
  } catch (error) {
    next(error);
  }
}

export async function updateMyPharmacyProfile(req, res, next) {
  try {
    const existing = await requireAssignedPharmacy(req.user.id);
    const updates = { ...req.validatedData };
    if (updates.address) {
      for (const [key, val] of Object.entries(updates.address)) {
        updates[`address.${key}`] = val;
      }
      delete updates.address;
    }

    const pharmacy = await Provider.findOneAndUpdate(
      { _id: existing._id, type: 'pharmacy', managedBy: req.user.id },
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select('name type address phone email website description operatingHours verificationStatus isActive')
      .lean();

    await safeWriteAuditLog(req, {
      action: 'pharmacy.profile.updated',
      resourceType: 'Provider',
      resourceId: existing._id,
      metadata: { fields: Object.keys(req.validatedData) },
    });

    res.status(200).json({ success: true, data: { pharmacy } });
  } catch (error) {
    next(error);
  }
}

export async function getInventoryWithBatches(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { q, category, stockStatus, page, limit } = req.validatedQuery;
    const now = new Date();
    const nearExpiryCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
    await markExpiredBatches(pharmacy._id);

    const medicineFilter = {};
    if (q) {
      const matcher = { $regex: escapeRegex(q), $options: 'i' };
      medicineFilter.$or = [{ brandName: matcher }, { genericName: matcher }, { manufacturer: matcher }];
    }
    if (category) {
      medicineFilter.category = { $regex: escapeRegex(category), $options: 'i' };
    }

    const filter = { pharmacyId: pharmacy._id };
    if (Object.keys(medicineFilter).length > 0) {
      const matchingIds = await Medicine.find(medicineFilter).distinct('_id');
      filter.medicineId = { $in: matchingIds };
    }

    const [items, batches] = await Promise.all([
      Inventory.find(filter)
        .populate('medicineId', 'brandName genericName manufacturer category strength form description requiresPrescription isActive')
        .sort({ updatedAt: -1 })
        .lean(),
      MedicineBatch.find({ pharmacyId: pharmacy._id }).sort({ expiryDate: 1 }).lean(),
    ]);

    const batchStatsMap = new Map();
    for (const batch of batches) {
      const key = String(batch.medicineId);
      const current = batchStatsMap.get(key) || {
        batchCount: 0,
        activeBatchCount: 0,
        expiringSoonCount: 0,
        expiredCount: 0,
        nearestExpiryDate: null,
        nearestBatchNumber: null,
      };
      current.batchCount += 1;
      const exp = new Date(batch.expiryDate);
      if (batch.status === 'active' && batch.quantity > 0 && exp > now) {
        current.activeBatchCount += 1;
        if (!current.nearestExpiryDate || exp < new Date(current.nearestExpiryDate)) {
          current.nearestExpiryDate = batch.expiryDate;
          current.nearestBatchNumber = batch.batchNumber;
        }
        if (exp <= nearExpiryCutoff) {
          current.expiringSoonCount += 1;
        }
      } else if ((batch.status === 'expired' || exp <= now) && batch.quantity > 0) {
        current.expiredCount += 1;
      }
      batchStatsMap.set(key, current);
    }

    let decorated = items.map((item) => decorateInventoryItem(item, batchStatsMap, now, nearExpiryCutoff));
    const summary = {
      totalItems: decorated.length,
      inStockCount: decorated.filter((item) => item.stockStatus === 'in_stock').length,
      lowStockCount: decorated.filter((item) => item.stockStatus === 'low_stock').length,
      outOfStockCount: decorated.filter((item) => item.stockStatus === 'out_of_stock').length,
    };
    if (stockStatus && stockStatus !== 'all') {
      decorated = decorated.filter((item) => item.stockStatus === stockStatus);
    }

    const { page: safePage, limit: safeLimit, skip } = getPagination({ page, limit }, 20, 100);
    const total = decorated.length;
    const paged = decorated.slice(skip, skip + safeLimit);

    res.status(200).json({
      success: true,
      data: {
        items: paged,
        summary,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function adjustInventoryStock(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const inventory = await Inventory.findOne({ _id: req.params.id, pharmacyId: pharmacy._id });
    if (!inventory) throw new AppError('Inventory item not found', 404);

    const medicine = await Medicine.findById(inventory.medicineId).select('brandName genericName').lean();
    const { action, quantity, batchId, batchNumber, manufacturingDate, expiryDate, notes } = req.validatedData;
    const now = new Date();

    if (action === 'increase') {
      let targetBatch;
      if (batchId) {
        targetBatch = await MedicineBatch.findOne({
          _id: batchId,
          pharmacyId: pharmacy._id,
          medicineId: inventory.medicineId,
        });
        if (!targetBatch) throw new AppError('Selected batch not found', 404);
        if (targetBatch.status === 'expired' || new Date(targetBatch.expiryDate) <= now) {
          throw new AppError('Cannot add stock to an expired batch; create a new batch instead', 409);
        }
        targetBatch.quantity += quantity;
        targetBatch.initialQuantity += quantity;
        targetBatch.status = 'active';
        await targetBatch.save();
      } else if (batchNumber && manufacturingDate && expiryDate) {
        targetBatch = await MedicineBatch.create({
          pharmacyId: pharmacy._id,
          inventoryId: inventory._id,
          medicineId: inventory.medicineId,
          batchNumber,
          manufacturingDate: new Date(manufacturingDate),
          expiryDate: new Date(expiryDate),
          quantity,
          initialQuantity: quantity,
          status: new Date(expiryDate) <= now ? 'expired' : 'active',
          notes,
          createdBy: req.user.id,
        }).catch((err) => {
          if (err.code === 11000) throw new AppError('A batch with this batch number already exists for this medicine', 409);
          throw err;
        });
      } else {
        // Increase newest active non-expired batch if batches exist, otherwise update Inventory directly
        targetBatch = await MedicineBatch.findOne({
          pharmacyId: pharmacy._id,
          medicineId: inventory.medicineId,
          status: 'active',
          expiryDate: { $gt: now },
        }).sort({ expiryDate: -1 });
        if (targetBatch) {
          targetBatch.quantity += quantity;
          targetBatch.initialQuantity += quantity;
          await targetBatch.save();
        }
      }

      const hasBatches = await MedicineBatch.exists({ pharmacyId: pharmacy._id, medicineId: inventory.medicineId });
      let updatedInventory;
      if (hasBatches) {
        ({ inventory: updatedInventory } = await syncInventoryFromBatches(pharmacy._id, inventory.medicineId, req.user.id));
      } else {
        updatedInventory = await Inventory.findOneAndUpdate(
          { _id: inventory._id, pharmacyId: pharmacy._id },
          { $inc: { quantity }, $set: { confirmedAt: now, updatedBy: req.user.id } },
          { new: true }
        );
      }

      await InventoryEvent.create({
        inventoryId: updatedInventory._id,
        pharmacyId: pharmacy._id,
        medicineId: inventory.medicineId,
        type: 'stock_add',
        quantityDelta: quantity,
        quantityAfter: updatedInventory.quantity,
        performedBy: req.user.id,
        notes: notes || (targetBatch ? `Added to batch ${targetBatch.batchNumber}` : 'Stock increased'),
      });

      await safeWriteAuditLog(req, {
        action: 'pharmacy.stock.increased',
        resourceType: 'Inventory',
        resourceId: updatedInventory._id,
        metadata: {
          medicineName: medicine?.brandName,
          delta: quantity,
          quantityAfter: updatedInventory.quantity,
          batchNumber: targetBatch?.batchNumber,
        },
      });

      return res.status(200).json({ success: true, data: { item: updatedInventory } });
    }

    // Decrease stock safely respecting reservedQuantity and FEFO batches
    const available = Math.max(0, inventory.quantity - (inventory.reservedQuantity || 0));
    if (quantity > available) {
      throw new AppError(`Cannot decrease by ${quantity}; only ${available} unreserved unit(s) available`, 409);
    }

    const hasBatches = await MedicineBatch.exists({ pharmacyId: pharmacy._id, medicineId: inventory.medicineId });
    if (hasBatches) {
      await markExpiredBatches(pharmacy._id, inventory.medicineId);
      if (batchId) {
        const updatedBatch = await MedicineBatch.findOneAndUpdate(
          {
            _id: batchId,
            pharmacyId: pharmacy._id,
            medicineId: inventory.medicineId,
            status: 'active',
            quantity: { $gte: quantity },
          },
          { $inc: { quantity: -quantity } },
          { new: true }
        );
        if (!updatedBatch) throw new AppError('Selected active batch has insufficient stock', 409);
        if (updatedBatch.quantity === 0) {
          updatedBatch.status = 'depleted';
          await updatedBatch.save();
        }
      } else {
        const activeBatches = await MedicineBatch.find({
          pharmacyId: pharmacy._id,
          medicineId: inventory.medicineId,
          status: 'active',
          expiryDate: { $gt: now },
          quantity: { $gt: 0 },
        }).sort({ expiryDate: 1, _id: 1 });
        const totalActive = activeBatches.reduce((sum, b) => sum + b.quantity, 0);
        if (totalActive < quantity) {
          throw new AppError(`Insufficient active non-expired batch stock (${totalActive} available)`, 409);
        }
        let rem = quantity;
        for (const batch of activeBatches) {
          if (rem <= 0) break;
          const take = Math.min(rem, batch.quantity);
          batch.quantity -= take;
          if (batch.quantity === 0) batch.status = 'depleted';
          await batch.save();
          rem -= take;
        }
      }
      const { inventory: synced, activeBatches } = await syncInventoryFromBatches(
        pharmacy._id,
        inventory.medicineId,
        req.user.id
      );

      await InventoryEvent.create({
        inventoryId: synced._id,
        pharmacyId: pharmacy._id,
        medicineId: inventory.medicineId,
        type: 'stock_remove',
        quantityDelta: -quantity,
        quantityAfter: synced.quantity,
        performedBy: req.user.id,
        notes: notes || 'Stock decreased',
      });

      await safeWriteAuditLog(req, {
        action: 'pharmacy.stock.decreased',
        resourceType: 'Inventory',
        resourceId: synced._id,
        metadata: {
          medicineName: medicine?.brandName,
          delta: -quantity,
          quantityAfter: synced.quantity,
        },
      });

      await notifyPharmacyAlerts({ pharmacy, inventory: synced, medicine, batches: activeBatches });
      return res.status(200).json({ success: true, data: { item: synced } });
    }

    const updatedInventory = await Inventory.findOneAndUpdate(
      {
        _id: inventory._id,
        pharmacyId: pharmacy._id,
        $expr: { $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, quantity] },
      },
      { $inc: { quantity: -quantity }, $set: { confirmedAt: now, updatedBy: req.user.id } },
      { new: true }
    );
    if (!updatedInventory) throw new AppError('Insufficient unreserved stock', 409);

    await InventoryEvent.create({
      inventoryId: updatedInventory._id,
      pharmacyId: pharmacy._id,
      medicineId: inventory.medicineId,
      type: 'stock_remove',
      quantityDelta: -quantity,
      quantityAfter: updatedInventory.quantity,
      performedBy: req.user.id,
      notes: notes || 'Stock decreased',
    });

    await safeWriteAuditLog(req, {
      action: 'pharmacy.stock.decreased',
      resourceType: 'Inventory',
      resourceId: updatedInventory._id,
      metadata: {
        medicineName: medicine?.brandName,
        delta: -quantity,
        quantityAfter: updatedInventory.quantity,
      },
    });

    await notifyPharmacyAlerts({ pharmacy, inventory: updatedInventory, medicine });
    return res.status(200).json({ success: true, data: { item: updatedInventory } });
  } catch (error) {
    next(error);
  }
}

export async function getBatches(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { medicineId, status, filter: viewFilter = 'all', days = 30, q, page, limit } = req.validatedQuery;
    const { page: safePage, limit: safeLimit, skip } = getPagination({ page, limit }, 20, 100);
    const now = new Date();
    const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    await markExpiredBatches(pharmacy._id, medicineId || null);

    const mongoFilter = { pharmacyId: pharmacy._id };
    if (medicineId) mongoFilter.medicineId = medicineId;
    if (status) mongoFilter.status = status;

    if (viewFilter === 'active') {
      mongoFilter.status = 'active';
      mongoFilter.expiryDate = { $gt: now };
      mongoFilter.quantity = { $gt: 0 };
    } else if (viewFilter === 'expiring_soon') {
      mongoFilter.status = 'active';
      mongoFilter.expiryDate = { $gt: now, $lte: cutoff };
      mongoFilter.quantity = { $gt: 0 };
    } else if (viewFilter === 'expired') {
      mongoFilter.$or = [{ status: 'expired' }, { expiryDate: { $lte: now } }];
    } else if (viewFilter === 'unavailable') {
      mongoFilter.status = 'unavailable';
    }

    if (q) {
      const matcher = { $regex: escapeRegex(q), $options: 'i' };
      const matchingMedicineIds = await Medicine.find({
        $or: [{ brandName: matcher }, { genericName: matcher }],
      }).distinct('_id');
      mongoFilter.$and = [
        ...(mongoFilter.$and || []),
        { $or: [{ batchNumber: matcher }, { medicineId: { $in: matchingMedicineIds } }] },
      ];
    }

    const [batches, total] = await Promise.all([
      MedicineBatch.find(mongoFilter)
        .populate('medicineId', 'brandName genericName strength form category')
        .sort({ expiryDate: 1, createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      MedicineBatch.countDocuments(mongoFilter),
    ]);

    const decorated = batches.map((batch) => {
      const exp = new Date(batch.expiryDate);
      const daysUntilExpiry = Math.ceil((exp.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
      return {
        ...batch,
        isExpired: batch.status === 'expired' || exp <= now,
        isNearExpiry: batch.status === 'active' && exp > now && exp <= cutoff,
        daysUntilExpiry,
      };
    });

    res.status(200).json({
      success: true,
      data: {
        batches: decorated,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function addBatch(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const {
      medicineId,
      batchNumber,
      manufacturingDate,
      expiryDate,
      quantity,
      price,
      lowStockThreshold,
      supplier,
      notes,
    } = req.validatedData;

    const medicine = await Medicine.findOne({ _id: medicineId, isActive: true }).lean();
    if (!medicine) throw new AppError('Active medicine not found', 404);
    if (medicine.pharmacyId && String(medicine.pharmacyId) !== String(pharmacy._id)) {
      throw new AppError('You can only add batches for medicines belonging to your pharmacy', 403);
    }

    let inventory = await Inventory.findOne({ pharmacyId: pharmacy._id, medicineId: medicine._id });
    if (!inventory) {
      if (price === undefined) {
        throw new AppError('Unit price is required when adding the first batch for a medicine', 400);
      }
      inventory = await Inventory.create({
        pharmacyId: pharmacy._id,
        medicineId: medicine._id,
        quantity: 0,
        reservedQuantity: 0,
        price,
        lowStockThreshold: lowStockThreshold ?? 10,
        confirmedAt: new Date(),
        updatedBy: req.user.id,
      });
    }

    const now = new Date();
    const expDate = new Date(expiryDate);
    const initialStatus = expDate <= now ? 'expired' : 'active';

    const batch = await MedicineBatch.create({
      pharmacyId: pharmacy._id,
      inventoryId: inventory._id,
      medicineId: medicine._id,
      batchNumber,
      manufacturingDate: new Date(manufacturingDate),
      expiryDate: expDate,
      quantity,
      initialQuantity: quantity,
      supplier,
      status: initialStatus,
      notes,
      createdBy: req.user.id,
    }).catch((err) => {
      if (err.code === 11000) {
        throw new AppError(`Batch "${batchNumber}" already exists for ${medicine.brandName}`, 409);
      }
      throw err;
    });

    const { inventory: updatedInventory, activeBatches } = await syncInventoryFromBatches(
      pharmacy._id,
      medicine._id,
      req.user.id
    );

    if (initialStatus === 'active') {
      await InventoryEvent.create({
        inventoryId: updatedInventory._id,
        pharmacyId: pharmacy._id,
        medicineId: medicine._id,
        type: 'batch_add',
        quantityDelta: quantity,
        quantityAfter: updatedInventory.quantity,
        performedBy: req.user.id,
        notes: `Batch ${batchNumber} added (expires ${expDate.toISOString().slice(0, 10)})`,
      });
    }

    await safeWriteAuditLog(req, {
      action: 'pharmacy.batch.added',
      resourceType: 'MedicineBatch',
      resourceId: batch._id,
      metadata: {
        medicineName: medicine.brandName,
        batchNumber,
        quantity,
        expiryDate: expDate.toISOString(),
        status: initialStatus,
      },
    });

    await notifyPharmacyAlerts({ pharmacy, inventory: updatedInventory, medicine, batches: activeBatches });

    res.status(201).json({
      success: true,
      data: { batch, inventory: updatedInventory },
    });
  } catch (error) {
    next(error);
  }
}

export async function markBatchUnavailable(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const batch = await MedicineBatch.findOne({ _id: req.params.id, pharmacyId: pharmacy._id });
    if (!batch) throw new AppError('Medicine batch not found', 404);
    if (batch.status === 'unavailable') {
      throw new AppError('This batch is already marked unavailable', 409);
    }

    const previousQty = batch.quantity;
    const now = new Date();
    batch.status = 'unavailable';
    batch.markedUnavailableAt = now;
    batch.markedUnavailableBy = req.user.id;
    if (req.validatedData?.reason) {
      batch.notes = req.validatedData.reason;
    }
    await batch.save();

    const { inventory: updatedInventory } = await syncInventoryFromBatches(
      pharmacy._id,
      batch.medicineId,
      req.user.id
    );

    const medicine = await Medicine.findById(batch.medicineId).select('brandName').lean();

    if (updatedInventory) {
      await InventoryEvent.create({
        inventoryId: updatedInventory._id,
        pharmacyId: pharmacy._id,
        medicineId: batch.medicineId,
        type: 'batch_expired',
        quantityDelta: -previousQty,
        quantityAfter: updatedInventory.quantity,
        performedBy: req.user.id,
        notes: req.validatedData?.reason || `Batch ${batch.batchNumber} marked unavailable`,
      });
    }

    await safeWriteAuditLog(req, {
      action: 'pharmacy.batch.expired_unavailable',
      resourceType: 'MedicineBatch',
      resourceId: batch._id,
      metadata: {
        medicineName: medicine?.brandName,
        batchNumber: batch.batchNumber,
        quantityRemoved: previousQty,
        reason: req.validatedData?.reason || 'Marked unavailable',
      },
    });

    res.status(200).json({ success: true, data: { batch, inventory: updatedInventory } });
  } catch (error) {
    next(error);
  }
}

export async function getLowStockAlerts(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { page, limit, skip } = getPagination(req.query, 20, 100);
    await markExpiredBatches(pharmacy._id);

    const items = await Inventory.find({
      pharmacyId: pharmacy._id,
      $expr: { $lte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, '$lowStockThreshold'] },
    })
      .populate('medicineId', 'brandName genericName strength form category manufacturer')
      .sort({ quantity: 1 })
      .lean();

    const total = items.length;
    const paged = items.slice(skip, skip + limit).map((item) => ({
      ...item,
      availableQuantity: Math.max(0, (item.quantity || 0) - (item.reservedQuantity || 0)),
    }));

    res.status(200).json({
      success: true,
      data: {
        alerts: paged,
        pagination: {
          page,
          limit,
          total,
          pages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getExpiryAlerts(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const days = Math.min(365, Math.max(1, Number(req.query.days ?? NEAR_EXPIRY_DAYS) || NEAR_EXPIRY_DAYS));
    const { page, limit, skip } = getPagination(req.query, 20, 100);
    const now = new Date();
    const cutoff = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    await markExpiredBatches(pharmacy._id);

    const filter = {
      pharmacyId: pharmacy._id,
      quantity: { $gt: 0 },
      status: { $in: ['active', 'expired'] },
      expiryDate: { $lte: cutoff },
    };

    const [batches, total] = await Promise.all([
      MedicineBatch.find(filter)
        .populate('medicineId', 'brandName genericName strength form category')
        .sort({ expiryDate: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      MedicineBatch.countDocuments(filter),
    ]);

    const alerts = batches.map((b) => {
      const exp = new Date(b.expiryDate);
      return {
        ...b,
        isExpired: b.status === 'expired' || exp <= now,
        daysUntilExpiry: Math.ceil((exp.getTime() - now.getTime()) / (24 * 60 * 60 * 1000)),
      };
    });

    res.status(200).json({
      success: true,
      data: {
        alerts,
        pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPrescriptionOrders(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { status, priority, q, from, to, page, limit } = req.validatedQuery;
    const { page: safePage, limit: safeLimit, skip } = getPagination({ page, limit }, 15, 100);

    const filter = { pharmacyId: pharmacy._id };
    if (status) filter.status = status;
    if (priority) filter.priority = priority;
    if (from || to) {
      filter.createdAt = {};
      if (from && !Number.isNaN(Date.parse(from))) filter.createdAt.$gte = new Date(from);
      if (to && !Number.isNaN(Date.parse(to))) {
        const end = new Date(to);
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end.setDate(end.getDate() + 1);
        filter.createdAt.$lt = end;
      }
    }
    if (q) {
      const matcher = { $regex: escapeRegex(q), $options: 'i' };
      const [patients, doctors] = await Promise.all([
        User.find({ role: 'patient', $or: [{ firstName: matcher }, { lastName: matcher }] }).distinct('_id'),
        User.find({ role: 'doctor', $or: [{ firstName: matcher }, { lastName: matcher }] }).distinct('_id'),
      ]);
      filter.$or = [
        { patientId: { $in: patients } },
        { doctorId: { $in: doctors } },
        { 'items.prescribedMedicineName': matcher },
      ];
    }

    const [orders, total] = await Promise.all([
      PrescriptionOrder.find(filter)
        .populate('patientId', 'firstName lastName age gender')
        .populate('doctorId', 'firstName lastName')
        .populate('prescriptionId', 'issuedAt')
        .sort({ priority: -1, createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      PrescriptionOrder.countDocuments(filter),
    ]);

    const now = new Date();
    res.status(200).json({
      success: true,
      data: {
        orders: orders.map((o) => ({
          ...o,
          isExpiredPrescription: o.validUntil ? new Date(o.validUntil) <= now : false,
        })),
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPrescriptionOrderById(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const order = await PrescriptionOrder.findOne({ _id: req.params.id, pharmacyId: pharmacy._id })
      .populate('patientId', 'firstName lastName age gender phone')
      .populate('doctorId', 'firstName lastName')
      .populate('prescriptionId', 'issuedAt')
      .lean();
    if (!order) throw new AppError('Prescription order not found', 404);

    const enriched = await enrichOrderAvailability(pharmacy._id, order);

    await safeWriteAuditLog(req, {
      action: 'pharmacy.order.accessed',
      resourceType: 'PrescriptionOrder',
      resourceId: order._id,
      metadata: { patientId: String(order.patientId?._id || order.patientId) },
    });

    res.status(200).json({ success: true, data: { order: enriched } });
  } catch (error) {
    next(error);
  }
}

export async function decidePrescriptionOrder(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { status, rejectionReason } = req.validatedData;
    const now = new Date();

    const update = {
      status,
      ...(status === 'accepted'
        ? { acceptedAt: now, acceptedBy: req.user.id }
        : { rejectedAt: now, rejectedBy: req.user.id, rejectionReason }),
    };

    const order = await PrescriptionOrder.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: pharmacy._id, status: 'pending' },
      { $set: update },
      { new: true, runValidators: true }
    )
      .populate('patientId', 'firstName lastName age gender')
      .populate('doctorId', 'firstName lastName');

    if (!order) {
      const existing = await PrescriptionOrder.findOne({ _id: req.params.id, pharmacyId: pharmacy._id }).select('status');
      if (!existing) throw new AppError('Prescription order not found', 404);
      throw new AppError(`Order has already been ${existing.status} and cannot be changed`, 409);
    }

    await safeWriteAuditLog(req, {
      action: status === 'accepted' ? 'pharmacy.order.accepted' : 'pharmacy.order.rejected',
      resourceType: 'PrescriptionOrder',
      resourceId: order._id,
      metadata: {
        status,
        ...(rejectionReason ? { rejectionReason } : {}),
      },
    });

    try {
      await createNotification({
        userId: order.patientId?._id || order.patientId,
        type: 'prescription_order_status',
        title: status === 'accepted' ? 'Prescription order accepted' : 'Prescription order rejected',
        message:
          status === 'accepted'
            ? `${pharmacy.name} accepted your prescription order and is preparing it.`
            : `${pharmacy.name} could not fulfill your prescription order: ${rejectionReason}`,
        relatedModel: 'PrescriptionOrder',
        relatedId: order._id,
      });
    } catch (err) {
      logger.warn({ error: err.message }, 'Order decision saved but notification failed');
    }

    emitToPharmacy(pharmacy._id, 'pharmacy:event', {
      kind: 'order_status_changed',
      orderId: String(order._id),
      status,
    });

    res.status(200).json({ success: true, data: { order } });
  } catch (error) {
    next(error);
  }
}

export async function dispensePrescriptionOrder(req, res, next) {
  try {
    validateId(req.params.id);
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const outcome = await dispenseOrderTransactionally({
      orderId: req.params.id,
      pharmacy,
      payload: req.validatedData,
      user: req.user,
      req,
    });
    res.status(200).json({
      success: true,
      message: 'Medicine dispensed and inventory updated atomically.',
      data: {
        order: outcome.order,
        dispensingRecord: outcome.dispensingRecord,
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getDispensingHistory(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { q, from, to, page, limit } = req.validatedQuery;
    const { page: safePage, limit: safeLimit, skip } = getPagination({ page, limit }, 20, 100);

    const filter = { pharmacyId: pharmacy._id };
    if (from || to) {
      filter.dispensedAt = {};
      if (from && !Number.isNaN(Date.parse(from))) filter.dispensedAt.$gte = new Date(from);
      if (to && !Number.isNaN(Date.parse(to))) {
        const end = new Date(to);
        if (/^\d{4}-\d{2}-\d{2}$/.test(to)) end.setDate(end.getDate() + 1);
        filter.dispensedAt.$lt = end;
      }
    }
    if (q) {
      const matcher = { $regex: escapeRegex(q), $options: 'i' };
      const patients = await User.find({
        role: 'patient',
        $or: [{ firstName: matcher }, { lastName: matcher }],
      }).distinct('_id');
      filter.$or = [
        { patientId: { $in: patients } },
        { 'items.prescribedMedicineName': matcher },
        { 'items.batchNumber': matcher },
      ];
    }

    const [records, total] = await Promise.all([
      DispensingRecord.find(filter)
        .populate('patientId', 'firstName lastName')
        .populate('doctorId', 'firstName lastName')
        .populate('dispensedBy', 'firstName lastName')
        .populate('items.medicineId', 'brandName genericName strength form')
        .sort({ dispensedAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      DispensingRecord.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        records,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function getPurchaseRequests(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { status, page, limit } = req.validatedQuery;
    const { page: safePage, limit: safeLimit, skip } = getPagination({ page, limit }, 20, 100);

    const filter = { pharmacyId: pharmacy._id };
    if (status) filter.status = status;

    const [requests, total] = await Promise.all([
      PurchaseRequest.find(filter)
        .populate('requestedBy', 'firstName lastName')
        .populate('reviewedBy', 'firstName lastName')
        .populate('items.medicineId', 'brandName genericName strength form')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .lean(),
      PurchaseRequest.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        requests,
        pagination: {
          page: safePage,
          limit: safeLimit,
          total,
          pages: Math.max(1, Math.ceil(total / safeLimit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

export async function createPurchaseRequest(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { items, priority = 'normal', notes } = req.validatedData;

    const medicineIds = items.map((i) => i.medicineId);
    const [medicines, inventories] = await Promise.all([
      Medicine.find({ _id: { $in: medicineIds }, isActive: true }).lean(),
      Inventory.find({ pharmacyId: pharmacy._id, medicineId: { $in: medicineIds } }).lean(),
    ]);
    const medicineMap = new Map(medicines.map((m) => [String(m._id), m]));
    const inventoryMap = new Map(inventories.map((inv) => [String(inv.medicineId), inv]));

    const resolvedItems = items.map((item) => {
      const med = medicineMap.get(String(item.medicineId));
      if (!med) throw new AppError('One or more selected medicines are not active in the catalog', 404);
      if (med.pharmacyId && String(med.pharmacyId) !== String(pharmacy._id)) {
        throw new AppError('You can only request stock for medicines accessible to your pharmacy', 403);
      }
      const inv = inventoryMap.get(String(item.medicineId));
      return {
        medicineId: med._id,
        medicineName: `${med.brandName} (${med.genericName}${med.strength ? ` ${med.strength}` : ''})`,
        requestedQuantity: item.requestedQuantity,
        currentStock: inv ? Math.max(0, inv.quantity - (inv.reservedQuantity || 0)) : 0,
        notes: item.notes,
      };
    });

    const purchaseRequest = await PurchaseRequest.create({
      pharmacyId: pharmacy._id,
      requestedBy: req.user.id,
      items: resolvedItems,
      priority,
      notes,
      status: 'pending',
    });

    await safeWriteAuditLog(req, {
      action: 'pharmacy.purchase_request.created',
      resourceType: 'PurchaseRequest',
      resourceId: purchaseRequest._id,
      metadata: {
        itemCount: resolvedItems.length,
        priority,
      },
    });

    // Notify active admins for review
    try {
      const admins = await User.find({ role: 'admin', isActive: true }).select('_id').lean();
      await Promise.all(
        admins.map((admin) =>
          createNotification({
            userId: admin._id,
            type: 'purchase_request_created',
            title: `New pharmacy purchase request (${pharmacy.name})`,
            message: `${pharmacy.name} submitted a ${priority} replenishment request for ${resolvedItems.length} medicine(s).`,
            relatedModel: 'PurchaseRequest',
            relatedId: purchaseRequest._id,
          })
        )
      );
    } catch (err) {
      logger.warn({ error: err.message }, 'Purchase request created but admin notification failed');
    }

    res.status(201).json({ success: true, data: { purchaseRequest } });
  } catch (error) {
    next(error);
  }
}

export async function getPharmacyActivity(req, res, next) {
  try {
    const pharmacy = await requireAssignedPharmacy(req.user.id);
    const { page, limit, skip } = getPagination(req.validatedQuery, 25, 100);
    const filter = {
      actorId: req.user.id,
      action: { $regex: /^pharmacy\./ },
    };

    const [activity, total] = await Promise.all([
      AuditLog.find(filter)
        .select('action resourceType resourceId metadata createdAt success')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    res.status(200).json({
      success: true,
      data: {
        pharmacyId: pharmacy._id,
        activity,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      },
    });
  } catch (error) {
    next(error);
  }
}
