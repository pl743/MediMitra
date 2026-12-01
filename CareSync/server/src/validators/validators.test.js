import { describe, expect, it } from 'vitest';
import {
  createProviderSchema,
  doctorVerificationSchema,
  updateProviderSchema,
} from './adminValidators.js';
import { loginSchema, registerSchema, updateProfileSchema } from './authValidators.js';
import { createLabBookingSchema } from './labBookingValidators.js';
import { createTestCatalogSchema, updateTestCatalogSchema } from './labValidators.js';
import { labResultSchema, sampleCollectionSchema } from './labWorkflowValidators.js';
import { createMedicineSchema, inventorySearchSchema, updateInventorySchema } from './medicineValidators.js';
import {
  addBatchSchema,
  createPrescriptionOrderSchema,
  orderDecisionSchema,
} from './pharmacyValidators.js';
import { createPrescriptionSchema } from './prescriptionValidators.js';
import {
  createDoctorProfileSchema,
  createDoctorSlotsSchema,
  updateDoctorProfileSchema,
} from './doctorValidators.js';

const validId = '64b000000000000000000101';

describe('Plain JS request validators', () => {
  it('validates registerSchema defaults, email lowercasing, password rules, and blocks unknown fields', () => {
    const okRes = registerSchema({
      firstName: '  Asha ',
      lastName: ' Patel ',
      email: ' Asha@Example.com ',
      password: 'Password1',
      isVerified: true,
      extraField: 'hack',
    });

    expect(okRes.success).toBe(true);
    expect(okRes.data).toEqual({
      firstName: 'Asha',
      lastName: 'Patel',
      email: 'asha@example.com',
      password: 'Password1',
      role: 'patient',
    });

    const badPass = registerSchema({
      firstName: 'Asha',
      lastName: 'Patel',
      email: 'asha@example.com',
      password: 'weak',
    });
    expect(badPass.success).toBe(false);

    const adminReg = registerSchema({
      firstName: 'Asha',
      lastName: 'Patel',
      email: 'asha@example.com',
      password: 'Password1',
      role: 'admin',
    });
    expect(adminReg.success).toBe(false);

    expect(loginSchema({ email: ' User@Test.com ', password: 'x' }).data).toEqual({
      email: 'user@test.com',
      password: 'x',
    });
    expect(updateProfileSchema({}).success).toBe(false);
    expect(updateProfileSchema({ age: '25' }).data).toEqual({ age: 25 });
  });

  it('enforces admin provider and doctor verification rules cleanly', () => {
    const badManager = createProviderSchema({
      name: 'City Clinic',
      type: 'clinic',
      address: { city: 'Pune', state: 'MH' },
      managedBy: validId,
    });
    expect(badManager.success).toBe(false);

    const nullManager = createProviderSchema({
      name: 'Care Pharmacy',
      type: 'pharmacy',
      address: { city: 'Pune', state: 'MH' },
      email: '',
      managedBy: null,
    });
    expect(nullManager.success).toBe(true);
    expect(nullManager.data.managedBy).toBeNull();

    expect(updateProviderSchema({}).success).toBe(false);
    expect(doctorVerificationSchema({ status: 'verified' }).success).toBe(true);
    expect(doctorVerificationSchema({ status: 'rejected', reason: 'no' }).success).toBe(false);
    expect(doctorVerificationSchema({ status: 'verified', providerId: validId }).success).toBe(true);
  });

  it('enforces lab booking, strict test catalog, and lab workflow rules', () => {
    const pastBooking = createLabBookingSchema({
      labId: validId,
      testId: validId,
      collectionType: 'home_collection',
      scheduledAt: '2020-01-01T10:00:00Z',
    });
    expect(pastBooking.success).toBe(false);

    const strictBad = createTestCatalogSchema({
      name: 'Complete Blood Count',
      category: 'blood',
      unknownField: 'abc',
    });
    expect(strictBad.success).toBe(false);
    expect(updateTestCatalogSchema({}).success).toBe(false);

    expect(sampleCollectionSchema({ status: 'collected', type: 'Blood' }).success).toBe(true);
    expect(sampleCollectionSchema({ status: 'not_collected' }).success).toBe(false);

    const resVal = labResultSchema({ value: 12.5 });
    expect(resVal.success).toBe(true);
    expect(resVal.data.submit).toBe(false);
  });

  it('enforces medicine, batch expiry, pharmacy order, and prescription rules', () => {
    const med = createMedicineSchema({
      brandName: 'Crocin',
      genericName: ' Paracetamol ',
      form: 'tablet',
    });
    expect(med.success).toBe(true);
    expect(med.data.genericName).toBe('paracetamol');

    expect(inventorySearchSchema({ medicineIds: 'bad-id' }).success).toBe(false);
    expect(updateInventorySchema({ notes: 'only notes' }).success).toBe(false);

    const badBatch = addBatchSchema({
      medicineId: validId,
      batchNumber: 'B1',
      manufacturingDate: '2026-06-01',
      expiryDate: '2026-01-01',
      quantity: '10',
    });
    expect(badBatch.success).toBe(false);

    expect(orderDecisionSchema({ status: 'rejected', rejectionReason: 'ab' }).success).toBe(false);

    const order = createPrescriptionOrderSchema({
      pharmacyId: validId,
      quantities: { med1: '2' },
    });
    expect(order.success).toBe(true);
    expect(order.data.quantities).toEqual({ med1: 2 });

    const rx = createPrescriptionSchema({
      appointmentId: validId,
      diagnosis: 'Viral fever',
      medicines: [{ name: 'Paracetamol', dosage: '500mg', frequency: 'BD', duration: '3 days' }],
    });
    expect(rx.success).toBe(true);
  });

  it('validates doctor profile clinic fields cleanly with optional pincode', () => {
    const okCreate = createDoctorProfileSchema({
      specialty: 'Cardiology',
      clinicName: '  Hope Heart Clinic ',
      clinicAddress: ' 12 MG Road, Camp ',
      clinicCity: ' Pune ',
      clinicState: ' Maharashtra ',
      clinicPincode: '',
    });
    expect(okCreate.success).toBe(true);
    expect(okCreate.data.clinicName).toBe('Hope Heart Clinic');
    expect(okCreate.data.clinicAddress).toBe('12 MG Road, Camp');
    expect(okCreate.data.clinicCity).toBe('Pune');
    expect(okCreate.data.clinicState).toBe('Maharashtra');
    expect(okCreate.data.clinicPincode).toBeUndefined();

    const partialCreate = createDoctorProfileSchema({
      specialty: 'Cardiology',
      clinicName: 'Hope Heart Clinic',
    });
    expect(partialCreate.success).toBe(false);

    const badPin = updateDoctorProfileSchema({
      clinicName: 'Hope Clinic',
      clinicPincode: '01234',
    });
    expect(badPin.success).toBe(false);

    const okUpdate = updateDoctorProfileSchema({
      clinicCity: ' Nashik ',
      clinicState: ' Maharashtra ',
    });
    expect(okUpdate.success).toBe(true);
    expect(okUpdate.data.clinicCity).toBe('Nashik');

    const slotWithProvider = createDoctorSlotsSchema({
      providerId: validId,
      slots: [{ startTime: '2026-12-10T10:00:00Z', endTime: '2026-12-10T10:30:00Z' }],
    });
    expect(slotWithProvider.success).toBe(true);
    expect(slotWithProvider.data.providerId).toBe(validId);
  });
});
