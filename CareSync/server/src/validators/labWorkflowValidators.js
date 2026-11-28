import { z } from 'zod';

const optionalReason = z.string().trim().max(500).optional();

export const labDecisionSchema = z.object({
  status: z.enum(['confirmed', 'rejected']),
  reason: optionalReason,
}).superRefine((value, context) => {
  if (value.status === 'rejected' && !value.reason) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['reason'],
      message: 'A reason is required when rejecting a test request',
    });
  }
});

export const sampleCollectionSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('collected'),
    type: z.string().trim().min(1).max(100),
    notes: z.string().trim().max(1000).optional(),
  }),
  z.object({
    status: z.literal('not_collected'),
    reason: z.string().trim().min(1).max(500),
  }),
]);

export const processingUpdateSchema = z.object({
  action: z.enum(['start', 'complete']),
  notes: z.string().trim().max(1000).optional(),
});

export const labResultSchema = z.object({
  value: z.union([
    z.number().finite(),
    z.string().trim().min(1).max(500),
  ]),
  unit: z.string().trim().max(50).optional(),
  referenceRange: z.string().trim().max(100).optional(),
  observations: z.string().trim().max(2000).optional(),
  submit: z.boolean().default(false),
});
