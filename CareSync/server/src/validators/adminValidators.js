import { z } from 'zod';

export const adminListSchema = z.object({
  role: z.enum(['patient', 'doctor', 'lab_staff', 'pharmacist', 'admin']).optional(),
  isActive: z.enum(['true', 'false']).optional(),
  type: z.enum(['hospital', 'clinic', 'laboratory', 'pharmacy']).optional(),
  verificationStatus: z.enum(['pending', 'verified', 'rejected']).optional(),
  action: z.string().trim().min(1).max(100).optional(),
  q: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const userStatusSchema = z.object({
  isActive: z.boolean(),
});

export const providerVerificationSchema = z.object({
  status: z.enum(['verified', 'rejected']),
});

const providerFields = {
  name: z.string().trim().min(2).max(100),
  type: z.enum(['hospital', 'clinic', 'laboratory', 'pharmacy']),
  address: z.object({
    street: z.string().trim().max(150).optional(),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100),
    pincode: z.string().trim().max(20).optional(),
  }),
  phone: z.string().trim().max(20).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  website: z.union([z.string().trim().url(), z.literal('')]).optional(),
  description: z.string().trim().max(500).optional(),
  operatingHours: z.string().trim().max(200).optional(),
};

const managedByField = z.string().regex(/^[a-f\d]{24}$/i).nullable().optional();

export const createProviderSchema = z.object({
  ...providerFields,
  managedBy: managedByField,
}).superRefine(({ type, managedBy }, context) => {
  if (managedBy && type !== 'laboratory') {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['managedBy'], message: 'Only laboratories can be assigned a lab staff manager' });
  }
});

export const updateProviderSchema = z.object({
  ...Object.fromEntries(Object.entries(providerFields).map(([key, schema]) => [
    key,
    key === 'address'
      ? schema.partial().optional()
      : schema.optional(),
  ])),
  managedBy: managedByField,
  isActive: z.boolean().optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined), {
  message: 'At least one provider field must be provided',
});

export const doctorVerificationSchema = z.object({
  status: z.enum(['verified', 'rejected']),
  providerId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
}).superRefine((value, context) => {
  if (value.status === 'verified' && !value.providerId) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['providerId'],
      message: 'A verified clinic or hospital must be assigned before approval',
    });
  }
});

export const adminAppointmentsQuerySchema = z.object({
  status: z.enum(['booked', 'confirmed', 'cancelled', 'completed', 'no_show']).optional(),
  doctorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  patientId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
}).refine(({ from, to }) => !from || !to || new Date(to) > new Date(from), {
  message: 'to must be after from',
});
