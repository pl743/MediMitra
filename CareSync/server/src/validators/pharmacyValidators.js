import { z } from 'zod';

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid ID format');

export const pharmacyInventoryQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const addBatchSchema = z.object({
  medicineId: objectIdSchema,
  batchNumber: z.string().trim().min(1, 'Batch number is required').max(80),
  manufacturingDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Valid manufacturing date is required'),
  expiryDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Valid expiry date is required'),
  quantity: z.coerce.number().int().min(1, 'Quantity must be at least 1').max(1000000),
  price: z.coerce.number().min(0).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  supplier: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(300).optional(),
}).superRefine((data, ctx) => {
  const mfg = new Date(data.manufacturingDate);
  const exp = new Date(data.expiryDate);
  if (exp <= mfg) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['expiryDate'],
      message: 'Expiry date must be after manufacturing date',
    });
  }
});

export const batchListQuerySchema = z.object({
  medicineId: objectIdSchema.optional(),
  status: z.enum(['active', 'depleted', 'expired', 'unavailable']).optional(),
  filter: z.enum(['all', 'active', 'expiring_soon', 'expired', 'unavailable']).optional(),
  days: z.coerce.number().int().min(1).max(365).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const markBatchUnavailableSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

export const adjustStockSchema = z.object({
  action: z.enum(['increase', 'decrease']),
  quantity: z.coerce.number().int().min(1).max(100000),
  batchId: objectIdSchema.optional(),
  batchNumber: z.string().trim().min(1).max(80).optional(),
  manufacturingDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid manufacturing date').optional(),
  expiryDate: z.string().refine((val) => !Number.isNaN(Date.parse(val)), 'Invalid expiry date').optional(),
  notes: z.string().trim().max(200).optional(),
}).superRefine((data, ctx) => {
  if (data.manufacturingDate && data.expiryDate) {
    if (new Date(data.expiryDate) <= new Date(data.manufacturingDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiryDate'],
        message: 'Expiry date must be after manufacturing date',
      });
    }
  }
});

export const orderListQuerySchema = z.object({
  status: z.enum(['pending', 'accepted', 'processing', 'partially_dispensed', 'dispensed', 'rejected', 'cancelled']).optional(),
  priority: z.enum(['normal', 'urgent']).optional(),
  q: z.string().trim().max(100).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const orderDecisionSchema = z.object({
  status: z.enum(['accepted', 'rejected']),
  rejectionReason: z.string().trim().max(500).optional(),
}).superRefine((data, ctx) => {
  if (data.status === 'rejected' && (!data.rejectionReason || data.rejectionReason.trim().length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['rejectionReason'],
      message: 'A rejection reason (at least 3 characters) is required',
    });
  }
});

export const dispenseOrderSchema = z.object({
  items: z.array(z.object({
    orderItemId: objectIdSchema.optional(),
    prescribedMedicineName: z.string().trim().min(1).max(120).optional(),
    medicineId: objectIdSchema,
    quantity: z.coerce.number().int().min(1).max(10000),
    batchId: objectIdSchema.optional(),
    isSubstitution: z.boolean().optional(),
    prescriberAuthorized: z.boolean().optional(),
    prescriberAuthorizationNote: z.string().trim().max(300).optional(),
    authorizedByDoctorId: objectIdSchema.optional(),
  })).min(1).max(30),
  notes: z.string().trim().max(500).optional(),
});

export const dispensingHistoryQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const createPurchaseRequestSchema = z.object({
  items: z.array(z.object({
    medicineId: objectIdSchema,
    requestedQuantity: z.coerce.number().int().min(1).max(100000),
    notes: z.string().trim().max(250).optional(),
  })).min(1).max(50),
  priority: z.enum(['normal', 'urgent']).optional(),
  notes: z.string().trim().max(500).optional(),
});

export const purchaseRequestQuerySchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected']).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const reviewPurchaseRequestSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  reviewNote: z.string().trim().max(500).optional(),
}).superRefine((data, ctx) => {
  if (data.status === 'rejected' && (!data.reviewNote || data.reviewNote.trim().length < 3)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reviewNote'],
      message: 'A review note is required when rejecting a purchase request',
    });
  }
});

export const createPrescriptionOrderSchema = z.object({
  pharmacyId: objectIdSchema,
  priority: z.enum(['normal', 'urgent']).optional(),
  patientNotes: z.string().trim().max(300).optional(),
  quantities: z.record(z.string(), z.coerce.number().int().min(1).max(1000)).optional(),
});

export const pharmacyProfileUpdateSchema = z.object({
  phone: z.string().trim().max(20).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  website: z.union([z.string().trim().url(), z.literal('')]).optional(),
  description: z.string().trim().max(500).optional(),
  operatingHours: z.string().trim().max(200).optional(),
  address: z.object({
    street: z.string().trim().max(150).optional(),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100),
    pincode: z.string().trim().max(20).optional(),
  }).partial().optional(),
}).refine((val) => Object.values(val).some((f) => f !== undefined), {
  message: 'At least one pharmacy profile field must be provided',
});

export const activityQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
