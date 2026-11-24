import { z } from 'zod';

export const labProfileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  address: z.object({
    street: z.string().trim().max(150).optional(),
    city: z.string().trim().min(1).max(100),
    state: z.string().trim().min(1).max(100),
    pincode: z.string().trim().max(20).optional(),
  }).partial().optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.union([z.string().trim().email(), z.literal('')]).optional(),
  website: z.union([z.string().trim().url(), z.literal('')]).optional(),
  description: z.string().trim().max(500).optional(),
  operatingHours: z.string().trim().max(200).optional(),
}).refine((value) => Object.values(value).some((field) => field !== undefined), {
  message: 'At least one laboratory profile field must be provided',
});

export const reportUploadSchema = z.object({
  summary: z.string().trim().max(2000).optional(),
});
