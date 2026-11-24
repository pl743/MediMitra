import { z } from 'zod';

const slotSchema = z.object({
  startTime: z.string().datetime({ offset: true }),
  endTime: z.string().datetime({ offset: true }),
}).refine((slot) => new Date(slot.endTime) > new Date(slot.startTime), {
  message: 'endTime must be after startTime',
  path: ['endTime'],
});

const profileFields = {
  specialty: z.string().trim().min(2).max(100),
  qualifications: z.array(z.string().trim().min(1).max(100)).max(20).default([]),
  experience: z.number().min(0).max(80).optional(),
  bio: z.string().trim().max(1000).optional(),
  consultationFee: z.number().min(0).max(1000000).optional(),
  languages: z.array(z.string().trim().min(1).max(50)).max(20).default([]),
};

export const createDoctorProfileSchema = z.object({
  ...profileFields,
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(2).max(50).optional(),
  phone: z.string().trim().max(15).optional(),
});

export const createDoctorSlotsSchema = z.object({
  slots: z.array(slotSchema).min(1).max(50),
});

export const updateDoctorSlotSchema = slotSchema;

export const updateDoctorProfileSchema = z.object({
  firstName: z.string().trim().min(2).max(50).optional(),
  lastName: z.string().trim().min(2).max(50).optional(),
  phone: z.string().trim().max(15).optional(),
  specialty: z.string().trim().min(2).max(100).optional(),
  qualifications: z.array(z.string().trim().min(1).max(100)).max(20).optional(),
  experience: z.number().min(0).max(80).optional(),
  bio: z.string().trim().max(1000).optional(),
  consultationFee: z.number().min(0).max(1000000).optional(),
  languages: z.array(z.string().trim().min(1).max(50)).max(20).optional(),
  acceptingPatients: z.boolean().optional(),
}).refine((profile) => Object.keys(profile).length > 0, {
  message: 'At least one profile field is required',
});

export const doctorSlotsQuerySchema = z.object({
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
}).refine(({ from, to }) => !from || !to || new Date(to) > new Date(from), {
  message: 'to must be after from',
});
