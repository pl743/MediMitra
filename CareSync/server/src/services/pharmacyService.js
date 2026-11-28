/**
 * pharmacyService.js — Core pharmacy inventory, batch FEFO, expiry, dispensing, and alert services.
 */

import mongoose from 'mongoose';
import { DispensingRecord } from '../models/DispensingRecord.js';
import { Inventory } from '../models/Inventory.js';
import { InventoryEvent } from '../models/InventoryEvent.js';
import { Medicine } from '../models/Medicine.js';
import { MedicineBatch } from '../models/MedicineBatch.js';
import { Prescription } from '../models/Prescription.js';
import { PrescriptionOrder } from '../models/PrescriptionOrder.js';
import { emitToPharmacy } from '../config/socket.js';
import { createNotification } from './notificationService.js';
import { safeWriteAuditLog } from '../utils/audit.js';
import { AppError } from '../utils/AppError.js';
import { logger } from '../utils/logger.js';

const NEAR_EXPIRY_DAYS = 30;

function isTransactionUnsupportedError(error) {
  const message = String(error?.message || '');
  return (
    error?.code === 20 ||
    error?.codeName === 'IllegalOperation' ||
    message.includes('Transaction numbers are only allowed on a replica set member or mongos') ||
    message.includes('sessions are not supported')
  );
}

/**
 * Runs work inside a MongoDB transaction when supported, falling back cleanly
 * on standalone MongoDB instances where transactions are unsupported.
 */
async function runWithOptionalTransaction(work) {
  if (typeof mongoose.startSession !== 'function' || mongoose.connection?.readyState !== 1) {
    return work(null);
  }

  let session;
  try {
    session = await mongoose.startSession();
  } catch {
    return work(null);
  }

  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnsupportedError(error)) {
      return work(null);
    }
    throw error;
  } finally {
    await session.endSession().catch(() => {});
  }
}

export async function markExpiredBatches(pharmacyId, medicineId = null, session = null) {
  const now = new Date();
  const filter = {
    pharmacyId,
    status: 'active',
    expiryDate: { $lte: now },
  };
  if (medicineId) filter.medicineId = medicineId;

  const options = session ? { session } : {};
  const expiredBatches = await MedicineBatch.find(filter, null, options).lean();
  if (expiredBatches.length > 0) {
    await MedicineBatch.updateMany(filter, { $set: { status: 'expired' } }, options);
  }
  return expiredBatches;
}

/**
 * Recomputes Inventory.quantity, batchNumber, and expiryDate from active non-expired batches.
 */
export async function syncInventoryFromBatches(pharmacyId, medicineId, actorId = null, session = null) {
  const now = new Date();
  const options = session ? { session } : {};
  await markExpiredBatches(pharmacyId, medicineId, session);

  const activeBatches = await MedicineBatch.find(
    {
      pharmacyId,
      medicineId,
      status: 'active',
      expiryDate: { $gt: now },
      quantity: { $gt: 0 },
    },
    null,
    options
  )
    .sort({ expiryDate: 1, manufacturingDate: 1, _id: 1 })
    .lean();

  const totalActiveQty = activeBatches.reduce((sum, batch) => sum + batch.quantity, 0);
  const earliest = activeBatches[0] || null;

  // Mark 0-quantity active batches as depleted
  await MedicineBatch.updateMany(
    { pharmacyId, medicineId, status: 'active', quantity: { $lte: 0 } },
    { $set: { status: 'depleted' } },
    options
  );

  const updateSet = {
    quantity: totalActiveQty,
    confirmedAt: now,
    ...(actorId ? { updatedBy: actorId } : {}),
    ...(earliest
      ? { batchNumber: earliest.batchNumber, expiryDate: earliest.expiryDate }
      : {}),
  };

  const inventory = await Inventory.findOneAndUpdate(
    { pharmacyId, medicineId },
    { $set: updateSet },
    { new: true, ...options }
  );
  return { inventory, activeBatches, totalActiveQty };
}

export async function notifyPharmacyAlerts({ pharmacy, inventory, medicine, batches = [] }) {
  if (!pharmacy?.managedBy || !inventory) return;
  const now = new Date();
  const nearExpiryCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  const available = Math.max(0, inventory.quantity - (inventory.reservedQuantity || 0));
  const medLabel = medicine?.brandName || 'Medicine';

  try {
    if (available <= (inventory.lowStockThreshold ?? 10)) {
      await createNotification({
        userId: pharmacy.managedBy,
        type: 'low_stock_alert',
        title: available === 0 ? `Out of stock: ${medLabel}` : `Low stock alert: ${medLabel}`,
        message: `${medLabel} has ${available} unit(s) available (threshold: ${inventory.lowStockThreshold ?? 10}).`,
        relatedModel: 'Inventory',
        relatedId: inventory._id,
        dedupeKey: `low-stock:${pharmacy._id}:${inventory._id}:${available <= 0 ? 'oos' : 'low'}:${now.toISOString().slice(0, 10)}`,
      });
      emitToPharmacy(pharmacy._id, 'pharmacy:event', {
        kind: 'low_stock_alert',
        inventoryId: String(inventory._id),
        medicineName: medLabel,
        availableQuantity: available,
      });
    }

    const nearExpiry = batches.filter(
      (b) => b.status === 'active' && b.quantity > 0 && new Date(b.expiryDate) > now && new Date(b.expiryDate) <= nearExpiryCutoff
    );
    if (nearExpiry.length > 0) {
      const earliest = nearExpiry[0];
      await createNotification({
        userId: pharmacy.managedBy,
        type: 'expiry_alert',
        title: `Near-expiry alert: ${medLabel}`,
        message: `Batch ${earliest.batchNumber} (${earliest.quantity} units) expires on ${new Date(earliest.expiryDate).toLocaleDateString()}.`,
        relatedModel: 'MedicineBatch',
        relatedId: earliest._id,
        dedupeKey: `expiry-alert:${pharmacy._id}:${earliest._id}:${now.toISOString().slice(0, 10)}`,
      });
      emitToPharmacy(pharmacy._id, 'pharmacy:event', {
        kind: 'expiry_alert',
        batchId: String(earliest._id),
        batchNumber: earliest.batchNumber,
        medicineName: medLabel,
        expiryDate: earliest.expiryDate,
      });
    }
  } catch (error) {
    logger.warn({ error: error.message, pharmacyId: String(pharmacy._id) }, 'Could not emit pharmacy alert notification');
  }
}

function normalizeName(value = '') {
  return String(value).trim().toLowerCase();
}

export async function matchCatalogMedicineForOrderItem(pharmacyId, prescribedName) {
  const clean = normalizeName(prescribedName);
  if (!clean) return null;

  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matcher = { $regex: escaped, $options: 'i' };

  const candidates = await Medicine.find({
    isActive: true,
    $and: [
      { $or: [{ pharmacyId: { $exists: false } }, { pharmacyId: null }, { pharmacyId }] },
      { $or: [{ brandName: matcher }, { genericName: matcher }] },
    ],
  }).limit(10).lean();

  if (candidates.length === 0) return null;

  const exact = candidates.find(
    (m) => normalizeName(m.brandName) === clean || normalizeName(m.genericName) === clean
  );
  return exact || candidates[0];
}

export async function enrichOrderAvailability(pharmacyId, order) {
  const now = new Date();
  const nearExpiryCutoff = new Date(now.getTime() + NEAR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  await markExpiredBatches(pharmacyId);

  const enrichedItems = await Promise.all(
    (order.items || []).map(async (item) => {
      let matchedMedicine = null;
      if (item.matchedMedicineId) {
        matchedMedicine = await Medicine.findById(item.matchedMedicineId)
          .select('brandName genericName strength form category requiresPrescription')
          .lean();
      }
      if (!matchedMedicine) {
        matchedMedicine = await matchCatalogMedicineForOrderItem(pharmacyId, item.prescribedMedicineName);
      }

      let inventory = null;
      let validBatches = [];
      let expiredStockQty = 0;

      if (matchedMedicine) {
        inventory = await Inventory.findOne({
          pharmacyId,
          medicineId: matchedMedicine._id,
        }).lean();

        const batches = await MedicineBatch.find({
          pharmacyId,
          medicineId: matchedMedicine._id,
        })
          .sort({ expiryDate: 1, manufacturingDate: 1, _id: 1 })
          .lean();

        validBatches = batches.filter(
          (b) => b.status === 'active' && b.quantity > 0 && new Date(b.expiryDate) > now
        );
        expiredStockQty = batches
          .filter((b) => (b.status === 'expired' || new Date(b.expiryDate) <= now) && b.quantity > 0)
          .reduce((sum, b) => sum + b.quantity, 0);
      }

      const activeBatchTotal = validBatches.reduce((sum, b) => sum + b.quantity, 0);
      const reservedQty = inventory?.reservedQuantity || 0;
      const availableQuantity = inventory?.isAvailable
        ? Math.max(0, (validBatches.length > 0 ? activeBatchTotal : (inventory.quantity || 0)) - reservedQty)
        : 0;

      const remainingToDispense = Math.max(0, (item.prescribedQuantity || 1) - (item.dispensedQuantity || 0));

      return {
        ...item,
        remainingToDispense,
        matchedMedicine,
        availability: {
          inCatalog: Boolean(matchedMedicine),
          inInventory: Boolean(inventory),
          isAvailable: Boolean(inventory?.isAvailable && availableQuantity > 0),
          availableQuantity,
          reservedQuantity: reservedQty,
          unitPrice: inventory?.price ?? null,
          canFulfillRequested: availableQuantity >= remainingToDispense && remainingToDispense > 0,
          expiredStockQty,
          validBatches: validBatches.map((b) => ({
            _id: b._id,
            batchNumber: b.batchNumber,
            manufacturingDate: b.manufacturingDate,
            expiryDate: b.expiryDate,
            quantity: b.quantity,
            isNearExpiry: new Date(b.expiryDate) <= nearExpiryCutoff,
          })),
        },
      };
    })
  );

  return {
    ...order,
    isExpiredPrescription: order.validUntil ? new Date(order.validUntil) <= now : false,
    items: enrichedItems,
  };
}

/**
 * Dispenses prescribed items atomically using FEFO batch deduction and
 * preventing expired stock, overselling, or unauthorized substitutions.
 */
export async function dispenseOrderTransactionally({ orderId, pharmacy, payload, user, req }) {
  const now = new Date();

  const order = await PrescriptionOrder.findOne({ _id: orderId, pharmacyId: pharmacy._id });
  if (!order) {
    throw new AppError('Prescription order not found', 404);
  }
  if (!['accepted', 'processing', 'partially_dispensed'].includes(order.status)) {
    throw new AppError(`Cannot dispense an order with status "${order.status}". Accept the order first.`, 409);
  }
  if (order.validUntil && new Date(order.validUntil) <= now) {
    throw new AppError('Prescription validity has expired and cannot be dispensed', 409);
  }

  const prescription = await Prescription.findById(order.prescriptionId).select('_id doctorId patientId issuedAt').lean();
  if (!prescription) {
    throw new AppError('Linked doctor prescription record not found', 404);
  }

  const rollbackSteps = [];

  const executeDispense = async (session) => {
    const opts = session ? { session } : {};
    const dispensedItems = [];
    const affectedMedicines = [];

    for (const reqItem of payload.items) {
      const orderItem = order.items.find((oi) => {
        if (reqItem.orderItemId && String(oi._id) === String(reqItem.orderItemId)) return true;
        if (
          reqItem.prescribedMedicineName &&
          normalizeName(oi.prescribedMedicineName) === normalizeName(reqItem.prescribedMedicineName)
        ) {
          return true;
        }
        if (oi.matchedMedicineId && String(oi.matchedMedicineId) === String(reqItem.medicineId)) {
          return true;
        }
        return false;
      });

      if (!orderItem) {
        throw new AppError('One or more items do not match the prescribed medicines on this order', 400);
      }

      const remainingNeeded = orderItem.prescribedQuantity - orderItem.dispensedQuantity;
      if (remainingNeeded <= 0) {
        throw new AppError(`${orderItem.prescribedMedicineName} has already been fully dispensed`, 409);
      }
      if (reqItem.quantity > remainingNeeded) {
        throw new AppError(
          `Cannot dispense ${reqItem.quantity} unit(s) of ${orderItem.prescribedMedicineName}; only ${remainingNeeded} remaining`,
          409
        );
      }

      const medicine = await Medicine.findOne({ _id: reqItem.medicineId, isActive: true }, null, opts).lean();
      if (!medicine) {
        throw new AppError('Selected medicine is not active in the catalog', 404);
      }
      if (medicine.pharmacyId && String(medicine.pharmacyId) !== String(pharmacy._id)) {
        throw new AppError('You can only dispense medicines belonging to your pharmacy', 403);
      }

      // Check substitution authorization rules
      const expectedMedicine = orderItem.matchedMedicineId
        ? String(orderItem.matchedMedicineId)
        : null;
      const nameMatches =
        normalizeName(medicine.brandName) === normalizeName(orderItem.prescribedMedicineName) ||
        normalizeName(medicine.genericName) === normalizeName(orderItem.prescribedMedicineName);
      const isSubstitution =
        Boolean(reqItem.isSubstitution) ||
        (expectedMedicine !== null && expectedMedicine !== String(medicine._id)) ||
        (expectedMedicine === null && !nameMatches);

      if (isSubstitution) {
        if (!reqItem.prescriberAuthorized || !reqItem.prescriberAuthorizationNote?.trim()) {
          throw new AppError(
            `Medicine substitution for "${orderItem.prescribedMedicineName}" requires explicit prescriber authorization and authorization note`,
            403
          );
        }
      }

      // Check Inventory existence & availability
      const inventory = await Inventory.findOne(
        { pharmacyId: pharmacy._id, medicineId: medicine._id },
        null,
        opts
      );
      if (!inventory || !inventory.isAvailable) {
        throw new AppError(`${medicine.brandName} is currently unavailable in your pharmacy inventory`, 409);
      }

      // Mark any expired batches first so they can never be selected
      await markExpiredBatches(pharmacy._id, medicine._id, session);

      // Verify batch stock & FEFO deduction
      const batchDeductions = [];
      if (reqItem.batchId) {
        const specificBatch = await MedicineBatch.findOne(
          {
            _id: reqItem.batchId,
            pharmacyId: pharmacy._id,
            medicineId: medicine._id,
          },
          null,
          opts
        );
        if (!specificBatch) {
          throw new AppError('Selected batch not found for this medicine in your pharmacy', 404);
        }
        if (specificBatch.status === 'expired' || new Date(specificBatch.expiryDate) <= now) {
          if (specificBatch.status === 'active') {
            specificBatch.status = 'expired';
            await specificBatch.save(opts);
          }
          throw new AppError(`Batch ${specificBatch.batchNumber} is expired and cannot be dispensed`, 409);
        }
        if (specificBatch.status !== 'active') {
          throw new AppError(`Batch ${specificBatch.batchNumber} is ${specificBatch.status} and cannot be dispensed`, 409);
        }

        const updatedBatch = await MedicineBatch.findOneAndUpdate(
          {
            _id: specificBatch._id,
            pharmacyId: pharmacy._id,
            medicineId: medicine._id,
            status: 'active',
            expiryDate: { $gt: now },
            quantity: { $gte: reqItem.quantity },
          },
          { $inc: { quantity: -reqItem.quantity } },
          { new: true, ...opts }
        );
        if (!updatedBatch) {
          throw new AppError(`Insufficient quantity in batch ${specificBatch.batchNumber}`, 409);
        }
        if (updatedBatch.quantity === 0) {
          await MedicineBatch.updateOne({ _id: updatedBatch._id }, { $set: { status: 'depleted' } }, opts);
        }
        if (!session) {
          rollbackSteps.push(async () => {
            await MedicineBatch.updateOne(
              { _id: updatedBatch._id },
              { $inc: { quantity: reqItem.quantity }, $set: { status: 'active' } }
            );
          });
        }
        batchDeductions.push({ batch: updatedBatch, taken: reqItem.quantity });
      } else {
        // FEFO (First Expiry, First Out): earliest valid expiry first
        const candidateBatches = await MedicineBatch.find(
          {
            pharmacyId: pharmacy._id,
            medicineId: medicine._id,
            status: 'active',
            expiryDate: { $gt: now },
            quantity: { $gt: 0 },
          },
          null,
          opts
        )
          .sort({ expiryDate: 1, manufacturingDate: 1, _id: 1 })
          .lean();

        const totalValidBatchQty = candidateBatches.reduce((sum, b) => sum + b.quantity, 0);
        if (totalValidBatchQty < reqItem.quantity) {
          throw new AppError(
            `Insufficient non-expired batch stock for ${medicine.brandName} (available in valid batches: ${totalValidBatchQty}, requested: ${reqItem.quantity})`,
            409
          );
        }

        let remainingToTake = reqItem.quantity;
        for (const candidate of candidateBatches) {
          if (remainingToTake <= 0) break;
          const take = Math.min(remainingToTake, candidate.quantity);
          const updatedBatch = await MedicineBatch.findOneAndUpdate(
            {
              _id: candidate._id,
              pharmacyId: pharmacy._id,
              medicineId: medicine._id,
              status: 'active',
              expiryDate: { $gt: now },
              quantity: { $gte: take },
            },
            { $inc: { quantity: -take } },
            { new: true, ...opts }
          );
          if (!updatedBatch) {
            throw new AppError('Concurrent stock update detected; please retry dispensing', 409);
          }
          if (updatedBatch.quantity === 0) {
            await MedicineBatch.updateOne({ _id: updatedBatch._id }, { $set: { status: 'depleted' } }, opts);
          }
          if (!session) {
            rollbackSteps.push(async () => {
              await MedicineBatch.updateOne(
                { _id: updatedBatch._id },
                { $inc: { quantity: take }, $set: { status: 'active' } }
              );
            });
          }
          batchDeductions.push({ batch: updatedBatch, taken: take });
          remainingToTake -= take;
        }
      }

      // Atomically deduct from Inventory while respecting reservedQuantity
      const updatedInventory = await Inventory.findOneAndUpdate(
        {
          _id: inventory._id,
          pharmacyId: pharmacy._id,
          isAvailable: true,
          $expr: { $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, reqItem.quantity] },
        },
        {
          $inc: { quantity: -reqItem.quantity },
          $set: { confirmedAt: now, updatedBy: user.id },
        },
        { new: true, ...opts }
      );
      if (!updatedInventory) {
        throw new AppError(
          `Insufficient unreserved inventory stock for ${medicine.brandName}`,
          409
        );
      }
      if (!session) {
        rollbackSteps.push(async () => {
          await Inventory.updateOne(
            { _id: updatedInventory._id },
            { $inc: { quantity: reqItem.quantity } }
          );
        });
      }

      // Sync earliest batch info on Inventory
      const remainingActiveBatches = await MedicineBatch.find(
        { pharmacyId: pharmacy._id, medicineId: medicine._id, status: 'active', expiryDate: { $gt: now }, quantity: { $gt: 0 } },
        null,
        opts
      )
        .sort({ expiryDate: 1, _id: 1 })
        .lean();
      if (remainingActiveBatches[0]) {
        await Inventory.updateOne(
          { _id: updatedInventory._id },
          {
            $set: {
              batchNumber: remainingActiveBatches[0].batchNumber,
              expiryDate: remainingActiveBatches[0].expiryDate,
            },
          },
          opts
        );
      }

      await InventoryEvent.create(
        [
          {
            inventoryId: updatedInventory._id,
            pharmacyId: pharmacy._id,
            medicineId: medicine._id,
            type: 'dispense',
            quantityDelta: -reqItem.quantity,
            quantityAfter: updatedInventory.quantity,
            performedBy: user.id,
            notes: `Dispensed for order ${String(order._id).slice(-6)}`,
          },
        ],
        opts
      );

      orderItem.dispensedQuantity += reqItem.quantity;
      if (!orderItem.matchedMedicineId) {
        orderItem.matchedMedicineId = medicine._id;
      }
      if (isSubstitution) {
        orderItem.substitution = {
          isSubstituted: true,
          substitutedMedicineId: medicine._id,
          substitutedMedicineName: `${medicine.brandName} (${medicine.strength || medicine.form})`,
          prescriberAuthorized: true,
          prescriberAuthorizationNote: reqItem.prescriberAuthorizationNote.trim(),
          authorizedByDoctorId: reqItem.authorizedByDoctorId || order.doctorId,
          authorizedAt: now,
        };
      }

      for (const { batch, taken } of batchDeductions) {
        dispensedItems.push({
          prescribedMedicineName: orderItem.prescribedMedicineName,
          medicineId: medicine._id,
          inventoryId: updatedInventory._id,
          batchId: batch._id,
          batchNumber: batch.batchNumber,
          expiryDate: batch.expiryDate,
          prescribedQuantity: orderItem.prescribedQuantity,
          dispensedQuantity: taken,
          unitPrice: updatedInventory.price,
          isSubstitution,
          prescriberAuthorized: isSubstitution ? true : false,
          prescriberAuthorizationNote: isSubstitution ? reqItem.prescriberAuthorizationNote.trim() : undefined,
          authorizedByDoctorId: isSubstitution ? (reqItem.authorizedByDoctorId || order.doctorId) : undefined,
        });
      }

      affectedMedicines.push({
        inventory: updatedInventory,
        medicine,
        batches: remainingActiveBatches,
      });
    }

    const allDispensed = order.items.every((oi) => oi.dispensedQuantity >= oi.prescribedQuantity);
    order.status = allDispensed ? 'dispensed' : 'partially_dispensed';
    order.dispensedAt = now;
    order.dispensedBy = user.id;
    await order.save(opts);

    const [dispensingRecord] = await DispensingRecord.create(
      [
        {
          pharmacyId: pharmacy._id,
          orderId: order._id,
          prescriptionId: order.prescriptionId,
          patientId: order.patientId,
          doctorId: order.doctorId,
          dispensedBy: user.id,
          dispensedAt: now,
          items: dispensedItems,
          notes: payload.notes,
        },
      ],
      opts
    );

    return { order, dispensingRecord, affectedMedicines };
  };

  let outcome;
  try {
    outcome = await runWithOptionalTransaction(executeDispense);
  } catch (error) {
    // Compensate when running without multi-document transactions (standalone MongoDB)
    for (const undo of rollbackSteps.reverse()) {
      await undo().catch((undoErr) => {
        logger.error({ error: undoErr.message }, 'Dispense rollback step failed');
      });
    }
    throw error;
  }

  await safeWriteAuditLog(req, {
    action: 'pharmacy.medicine.dispensed',
    resourceType: 'DispensingRecord',
    resourceId: outcome.dispensingRecord._id,
    metadata: {
      orderId: String(order._id),
      prescriptionId: String(order.prescriptionId),
      status: outcome.order.status,
      itemCount: outcome.dispensingRecord.items.length,
    },
  });

  try {
    await createNotification({
      userId: order.patientId,
      type: 'prescription_order_status',
      title: outcome.order.status === 'dispensed' ? 'Prescription order dispensed' : 'Prescription partially dispensed',
      message: `Your prescription order at ${pharmacy.name} has been ${outcome.order.status.replace('_', ' ')}.`,
      relatedModel: 'PrescriptionOrder',
      relatedId: order._id,
    });
  } catch (err) {
    logger.warn({ error: err.message }, 'Dispense succeeded but patient notification failed');
  }

  emitToPharmacy(pharmacy._id, 'pharmacy:event', {
    kind: 'order_dispensed',
    orderId: String(order._id),
    status: outcome.order.status,
  });

  for (const item of outcome.affectedMedicines) {
    await notifyPharmacyAlerts({
      pharmacy,
      inventory: item.inventory,
      medicine: item.medicine,
      batches: item.batches,
    });
  }

  return outcome;
}
