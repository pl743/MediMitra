import { z } from 'zod';

const testFields = {
  name: z.string().trim().min(2).max(120),
  category: z.enum(['blood', 'urine', 'imaging', 'pathology', 'cardiology', 'neurology', 'other']),
  description: z.string().trim().max(1000).optional(),
  sampleType: z.string().trim().max(100).optional(),
  preparations: z.string().trim().max(500).optional(),
  reportTurnaround: z.string().trim().max(100).optional(),
  resultType: z.enum(['numeric', 'text']).optional(),
  resultUnit: z.string().trim().max(50).optional(),
  referenceRange: z.string().trim().max(100).optional(),
};

export const createTestCatalogSchema = z.object(testFields).strict();

export const updateTestCatalogSchema = z.object({
  ...Object.fromEntries(Object.entries(testFields).map(([key, schema]) => [key, schema.optional()])),
  isActive: z.boolean().optional(),
}).strict().refine((value) => Object.values(value).some((field) => field !== undefined), {
  message: 'At least one test catalog field must be provided',
});
