import { z } from 'zod';

export const createPrescriptionSchema = z.object({
  appointmentId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid appointment ID'),
  diagnosis: z.string().trim().min(1).max(1000),
  medicines: z.array(z.object({
    name: z.string().trim().min(1).max(120),
    dosage: z.string().trim().min(1).max(100),
    frequency: z.string().trim().min(1).max(100),
    duration: z.string().trim().min(1).max(100),
    instructions: z.string().trim().max(500).optional(),
  })).min(1).max(30),
});
