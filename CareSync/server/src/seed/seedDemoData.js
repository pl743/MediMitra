import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { loadDemoDatabaseConfig, loadMainDemoDatabaseConfig } from '../config/demoDatabase.js';

const mainDatabaseConfirmation = process.argv
  .find((argument) => argument.startsWith('--confirm-main-database='))
  ?.split('=')[1];
const demoTarget = mainDatabaseConfirmation
  ? loadMainDemoDatabaseConfig(mainDatabaseConfirmation)
  : loadDemoDatabaseConfig();

const [{ env }, mongooseModule, userModule, providerModule, doctorProfileModule,
  doctorSlotModule, appointmentModule, labBookingModule, testCatalogModule, labReportModule,
  medicineModule, inventoryModule, inventoryEventModule, reservationModule, prescriptionModule,
  medicineBatchModule, prescriptionOrderModule, dispensingRecordModule, purchaseRequestModule,
  notificationService, careJourneyService, careJourneyModelModule, authService] = await Promise.all([
  import('../config/env.js'),
  import('mongoose'),
  import('../models/User.js'),
  import('../models/Provider.js'),
  import('../models/DoctorProfile.js'),
  import('../models/DoctorSlot.js'),
  import('../models/Appointment.js'),
  import('../models/LabBooking.js'),
  import('../models/TestCatalog.js'),
  import('../models/LabReport.js'),
  import('../models/Medicine.js'),
  import('../models/Inventory.js'),
  import('../models/InventoryEvent.js'),
  import('../models/Reservation.js'),
  import('../models/Prescription.js'),
  import('../models/MedicineBatch.js'),
  import('../models/PrescriptionOrder.js'),
  import('../models/DispensingRecord.js'),
  import('../models/PurchaseRequest.js'),
  import('../services/notificationService.js'),
  import('../services/careJourneyService.js'),
  import('../models/CareJourney.js'),
  import('../services/authService.js'),
]);

const mongoose = mongooseModule.default;
const { User } = userModule;
const { Provider } = providerModule;
const { DoctorProfile } = doctorProfileModule;
const { DoctorSlot } = doctorSlotModule;
const { Appointment } = appointmentModule;
const { LabBooking } = labBookingModule;
const { TestCatalog } = testCatalogModule;
const { LabReport } = labReportModule;
const { Medicine } = medicineModule;
const { Inventory } = inventoryModule;
const { InventoryEvent } = inventoryEventModule;
const { Reservation } = reservationModule;
const { Prescription } = prescriptionModule;
const { MedicineBatch } = medicineBatchModule;
const { PrescriptionOrder } = prescriptionOrderModule;
const { DispensingRecord } = dispensingRecordModule;
const { PurchaseRequest } = purchaseRequestModule;
const { createNotification } = notificationService;
const { addJourneyEvent } = careJourneyService;
const { CareJourney } = careJourneyModelModule;

const seedPrefix = 'caresync-demo-v1';
const now = new Date();
const passwordHash = await authService.hashPassword('CareSyncDemo!2026');

function stableId(kind, key) {
  const hex = createHash('sha256').update(`${seedPrefix}:${kind}:${key}`).digest('hex').slice(0, 24);
  return new mongoose.Types.ObjectId(hex);
}

function sameIdentity(existing, data, fields) {
  for (const field of fields) {
    const current = existing[field];
    const expected = data[field];
    if (String(current ?? '') !== String(expected ?? '')) {
      throw new Error(`A record conflicts with deterministic demo key ${field}; no existing data was changed.`);
    }
  }
}

async function ensureSeeded(Model, kind, key, data, identityFields, naturalKey) {
  const _id = stableId(kind, key);
  const existing = await Model.findById(_id);
  if (existing) sameIdentity(existing, data, identityFields);

  if (naturalKey) {
    const existingNaturalKey = await Model.findOne(naturalKey);
    if (existingNaturalKey && String(existingNaturalKey._id) !== String(_id)) {
      throw new Error(`A non-demo record already uses a required ${kind} key; no existing data was changed.`);
    }
  }

  await Model.updateOne(
    { _id },
    { $setOnInsert: { _id, ...data } },
    { upsert: true, runValidators: true }
  );
  const document = await Model.findById(_id);
  if (!document) throw new Error(`Could not create or load seeded ${kind} record.`);
  sameIdentity(document, data, identityFields);
  return document;
}

function demoEmail(localPart) {
  return `${localPart}@example.test`;
}

async function seedUser(key, profile, role, isVerified) {
  const email = demoEmail(profile.email);
  const data = {
    firstName: profile.firstName,
    lastName: profile.lastName,
    email,
    phone: profile.phone,
    passwordHash,
    role,
    isActive: true,
    isVerified,
    isDemoAccount: true,
    ...(role === 'patient' ? {
      age: profile.age,
      gender: profile.gender,
      city: profile.city,
      state: profile.state,
    } : {}),
    ...(role === 'admin' ? { isVerified: true } : {}),
  };
  const userId = stableId('user', key);
  const existingByEmail = await User.findOne({ email });
  if (existingByEmail && String(existingByEmail._id) !== String(userId)) {
    if (!existingByEmail.isDemoAccount) {
      throw new Error(`Refusing to overwrite an existing non-demo account: ${email}`);
    }
    throw new Error(`Demo account email ${email} is already assigned to a different account.`);
  }

  return ensureSeeded(User, 'user', key, data, ['email', 'role', 'isDemoAccount'], { email });
}

const patientProfiles = [
  { firstName: 'Aarav', lastName: 'Kulkarni', email: 'aarav.kulkarni', phone: '+919000000001', age: 28, gender: 'male', city: 'Pune', state: 'Maharashtra' },
  { firstName: 'Ananya', lastName: 'Iyer', email: 'ananya.iyer', phone: '+919000000002', age: 34, gender: 'female', city: 'Chennai', state: 'Tamil Nadu' },
  { firstName: 'Ishaan', lastName: 'Mehta', email: 'ishaan.mehta', phone: '+919000000003', age: 41, gender: 'male', city: 'Ahmedabad', state: 'Gujarat' },
  { firstName: 'Kavya', lastName: 'Nair', email: 'kavya.nair', phone: '+919000000004', age: 25, gender: 'female', city: 'Kochi', state: 'Kerala' },
  { firstName: 'Rohan', lastName: 'Deshmukh', email: 'rohan.deshmukh', phone: '+919000000005', age: 53, gender: 'male', city: 'Mumbai', state: 'Maharashtra' },
  { firstName: 'Saanvi', lastName: 'Rao', email: 'saanvi.rao', phone: '+919000000006', age: 31, gender: 'female', city: 'Bengaluru', state: 'Karnataka' },
  { firstName: 'Arjun', lastName: 'Chatterjee', email: 'arjun.chatterjee', phone: '+919000000007', age: 46, gender: 'male', city: 'Kolkata', state: 'West Bengal' },
  { firstName: 'Diya', lastName: 'Sharma', email: 'diya.sharma', phone: '+919000000008', age: 22, gender: 'female', city: 'Jaipur', state: 'Rajasthan' },
  { firstName: 'Vivaan', lastName: 'Joshi', email: 'vivaan.joshi', phone: '+919000000009', age: 37, gender: 'male', city: 'Nagpur', state: 'Maharashtra' },
  { firstName: 'Meera', lastName: 'Pillai', email: 'meera.pillai', phone: '+919000000010', age: 59, gender: 'female', city: 'Thiruvananthapuram', state: 'Kerala' },
  { firstName: 'Aditya', lastName: 'Sen', email: 'aditya.sen', phone: '+919000000011', age: 30, gender: 'male', city: 'Bhubaneswar', state: 'Odisha' },
  { firstName: 'Nisha', lastName: 'Reddy', email: 'nisha.reddy', phone: '+919000000012', age: 43, gender: 'female', city: 'Hyderabad', state: 'Telangana' },
  { firstName: 'Kabir', lastName: 'Malhotra', email: 'kabir.malhotra', phone: '+919000000013', age: 26, gender: 'male', city: 'New Delhi', state: 'Delhi' },
  { firstName: 'Tara', lastName: 'Menon', email: 'tara.menon', phone: '+919000000014', age: 48, gender: 'female', city: 'Coimbatore', state: 'Tamil Nadu' },
  { firstName: 'Reyansh', lastName: 'Patil', email: 'reyansh.patil', phone: '+919000000015', age: 33, gender: 'male', city: 'Nashik', state: 'Maharashtra' },
  { firstName: 'Zoya', lastName: 'Khan', email: 'zoya.khan', phone: '+919000000016', age: 39, gender: 'female', city: 'Lucknow', state: 'Uttar Pradesh' },
];

const doctorProfiles = [
  { firstName: 'Meera', lastName: 'Iyer', email: 'meera.iyer.doctor', phone: '+919100000001', specialty: 'General Physician', qualifications: ['MBBS', 'MD (General Medicine)'], experience: 12, consultationFee: 700, languages: ['English', 'Hindi', 'Tamil'], clinic: 0 },
  { firstName: 'Arjun', lastName: 'Rao', email: 'arjun.rao.doctor', phone: '+919100000002', specialty: 'Cardiologist', qualifications: ['MBBS', 'MD (Medicine)', 'DM (Cardiology)'], experience: 15, consultationFee: 1200, languages: ['English', 'Hindi', 'Kannada'], clinic: 1 },
  { firstName: 'Kavita', lastName: 'Menon', email: 'kavita.menon.doctor', phone: '+919100000003', specialty: 'Dermatologist', qualifications: ['MBBS', 'MD (Dermatology)'], experience: 9, consultationFee: 850, languages: ['English', 'Hindi', 'Malayalam'], clinic: 2 },
  { firstName: 'Rohan', lastName: 'Deshmukh', email: 'rohan.deshmukh.doctor', phone: '+919100000004', specialty: 'Orthopedic', qualifications: ['MBBS', 'MS (Orthopaedics)'], experience: 14, consultationFee: 1000, languages: ['English', 'Hindi', 'Marathi'], clinic: 0 },
  { firstName: 'Nisha', lastName: 'Kapoor', email: 'nisha.kapoor.doctor', phone: '+919100000005', specialty: 'Pediatrician', qualifications: ['MBBS', 'MD (Pediatrics)'], experience: 11, consultationFee: 800, languages: ['English', 'Hindi', 'Punjabi'], clinic: 1 },
  { firstName: 'Imran', lastName: 'Sheikh', email: 'imran.sheikh.doctor', phone: '+919100000006', specialty: 'Dentist', qualifications: ['BDS', 'MDS (Conservative Dentistry)'], experience: 10, consultationFee: 600, languages: ['English', 'Hindi', 'Urdu'], clinic: 2 },
  { firstName: 'Devika', lastName: 'Bose', email: 'devika.bose.doctor', phone: '+919100000007', specialty: 'Neurologist', qualifications: ['MBBS', 'MD (Medicine)', 'DM (Neurology)'], experience: 16, consultationFee: 1400, languages: ['English', 'Hindi', 'Bengali'], clinic: 1 },
  { firstName: 'Ananya', lastName: 'Sen', email: 'ananya.sen.doctor', phone: '+919100000008', specialty: 'Gynecologist', qualifications: ['MBBS', 'MS (Obstetrics and Gynaecology)'], experience: 8, consultationFee: 900, languages: ['English', 'Hindi', 'Bengali'], clinic: null },
];

const clinicData = [
  { name: 'Demo Arogya Family Clinic', city: 'Pune', state: 'Maharashtra', street: '12 College Road', pincode: '411001', phone: '+912000000001' },
  { name: 'Demo Nirmal Care Centre', city: 'Bengaluru', state: 'Karnataka', street: '28 Lake View Avenue', pincode: '560001', phone: '+918000000002' },
  { name: 'Demo Sehat Multispecialty Clinic', city: 'New Delhi', state: 'Delhi', street: '7 Garden Enclave', pincode: '110001', phone: '+911100000003' },
];

const labData = [
  { name: 'Demo Asha Diagnostics', city: 'Pune', state: 'Maharashtra', street: '5 Wellness Park', pincode: '411002', phone: '+912000000101', staff: { firstName: 'Sanjay', lastName: 'Bhat', email: 'lab.staff.pune', phone: '+919200000101' } },
  { name: 'Demo Nadi Clinical Laboratory', city: 'Bengaluru', state: 'Karnataka', street: '16 Cedar Lane', pincode: '560002', phone: '+918000000102', staff: { firstName: 'Priya', lastName: 'Kannan', email: 'lab.staff.bengaluru', phone: '+919200000102' } },
  { name: 'Demo Prerna Pathology Centre', city: 'Chennai', state: 'Tamil Nadu', street: '21 Marina View', pincode: '600001', phone: '+914400000103', staff: { firstName: 'Vikram', lastName: 'Das', email: 'lab.staff.chennai', phone: '+919200000103' } },
  { name: 'Demo Sattva Diagnostic Laboratory', city: 'Hyderabad', state: 'Telangana', street: '9 Jubilee Garden', pincode: '500001', phone: '+914000000104', staff: { firstName: 'Farah', lastName: 'Ali', email: 'lab.staff.hyderabad', phone: '+919200000104' } },
];

const pharmacyData = [
  { name: 'Demo Arogya Community Pharmacy', city: 'Pune', state: 'Maharashtra', street: '3 Market Square', pincode: '411003', phone: '+912000000201', staff: { firstName: 'Neel', lastName: 'Shah', email: 'pharmacy.staff.pune', phone: '+919300000201' } },
  { name: 'Demo Jeevan Wellness Pharmacy', city: 'Bengaluru', state: 'Karnataka', street: '11 Green Street', pincode: '560003', phone: '+918000000202', staff: { firstName: 'Aditi', lastName: 'Rao', email: 'pharmacy.staff.bengaluru', phone: '+919300000202' } },
  { name: 'Demo Uday Care Pharmacy', city: 'Chennai', state: 'Tamil Nadu', street: '8 River Road', pincode: '600002', phone: '+914400000203', staff: { firstName: 'Rahul', lastName: 'Nambiar', email: 'pharmacy.staff.chennai', phone: '+919300000203' } },
];

const labTests = [
  { name: 'Complete Blood Count (CBC)', category: 'blood', sampleType: 'Blood', reportTurnaround: '1 business day', preparations: 'No special preparation for this demonstration listing.' },
  { name: 'Lipid Profile', category: 'blood', sampleType: 'Blood', reportTurnaround: '1 business day', preparations: 'Preparation instructions are illustrative only.' },
  { name: 'Liver Function Test', category: 'blood', sampleType: 'Blood', reportTurnaround: '1-2 business days', preparations: 'Preparation instructions are illustrative only.' },
  { name: 'Kidney Function Test', category: 'blood', sampleType: 'Blood', reportTurnaround: '1-2 business days', preparations: 'Preparation instructions are illustrative only.' },
  { name: 'Thyroid Profile', category: 'blood', sampleType: 'Blood', reportTurnaround: '1 business day', preparations: 'No special preparation for this demonstration listing.' },
  { name: 'Blood Glucose', category: 'blood', sampleType: 'Blood', reportTurnaround: 'Same day', preparations: 'Preparation instructions are illustrative only.' },
  { name: 'Vitamin D', category: 'blood', sampleType: 'Blood', reportTurnaround: '2 business days', preparations: 'No special preparation for this demonstration listing.' },
  { name: 'HbA1c', category: 'blood', sampleType: 'Blood', reportTurnaround: '1-2 business days', preparations: 'No special preparation for this demonstration listing.' },
];

const medicines = [
  { brandName: 'DemoRelief Paracetamol', genericName: 'paracetamol', strength: '500 mg', form: 'tablet', category: 'Analgesic', price: 18, quantity: 36 },
  { brandName: 'HydraDemo ORS', genericName: 'oral rehydration salts', strength: '21 g sachet', form: 'other', category: 'Rehydration', price: 22, quantity: 25 },
  { brandName: 'DemoCetirizine', genericName: 'cetirizine', strength: '10 mg', form: 'tablet', category: 'Antihistamine', price: 24, quantity: 18 },
  { brandName: 'DemoSaline Nasal Drops', genericName: 'sodium chloride', strength: '0.65%', form: 'drops', category: 'Nasal care', price: 48, quantity: 16 },
  { brandName: 'DemoCalamine Lotion', genericName: 'calamine', strength: '8%', form: 'other', category: 'Skin care', price: 72, quantity: 14 },
  { brandName: 'DemoAntacid Suspension', genericName: 'aluminium hydroxide and magnesium hydroxide', strength: '200 mg/200 mg per 5 ml', form: 'syrup', category: 'Antacid', price: 95, quantity: 13 },
  { brandName: 'DemoVitamin C', genericName: 'ascorbic acid', strength: '500 mg', form: 'tablet', category: 'Vitamin supplement', price: 55, quantity: 8 },
  { brandName: 'DemoLubricating Eye Drops', genericName: 'carboxymethylcellulose sodium', strength: '0.5%', form: 'drops', category: 'Eye care', price: 110, quantity: 21 },
  { brandName: 'DemoPetroleum Jelly', genericName: 'petrolatum', strength: '100%', form: 'cream', category: 'Skin care', price: 64, quantity: 32 },
  { brandName: 'DemoPsyllium Fibre', genericName: 'psyllium husk', strength: '3.5 g sachet', form: 'other', category: 'Digestive wellness', price: 88, quantity: 19 },
  { brandName: 'DemoOral Rinse', genericName: 'chlorhexidine gluconate', strength: '0.2%', form: 'other', category: 'Oral care', price: 92, quantity: 11 },
  { brandName: 'DemoTopical Balm', genericName: 'menthol and camphor', strength: '5% / 3%', form: 'cream', category: 'Topical care', price: 79, quantity: 7 },
  { brandName: 'DemoVitamin D', genericName: 'cholecalciferol', strength: '1000 IU', form: 'capsule', category: 'Vitamin supplement', price: 105, quantity: 26 },
  { brandName: 'DemoZinc Supplement', genericName: 'zinc gluconate', strength: '20 mg', form: 'tablet', category: 'Mineral supplement', price: 68, quantity: 17 },
  { brandName: 'DemoAloe Skin Gel', genericName: 'aloe vera gel', strength: '10%', form: 'cream', category: 'Skin care', price: 125, quantity: 15 },
  { brandName: 'DemoElectrolyte Sachet', genericName: 'electrolyte salts', strength: '4.5 g sachet', form: 'other', category: 'Rehydration', price: 19, quantity: 9 },
  { brandName: 'DemoGauze Saline', genericName: 'sterile saline', strength: '0.9%', form: 'other', category: 'First aid', price: 34, quantity: 28 },
  { brandName: 'DemoBenzoyl Peroxide Gel', genericName: 'benzoyl peroxide', strength: '2.5%', form: 'cream', category: 'Skin care', price: 145, quantity: 12 },
  { brandName: 'DemoDextromethorphan Syrup', genericName: 'dextromethorphan', strength: '10 mg/5 ml', form: 'syrup', category: 'Cough care', price: 98, quantity: 0 },
  { brandName: 'DemoFolic Acid', genericName: 'folic acid', strength: '400 mcg', form: 'tablet', category: 'Vitamin supplement', price: 42, quantity: 23 },
  { brandName: 'DemoHydrocortisone Cream', genericName: 'hydrocortisone', strength: '1%', form: 'cream', category: 'Skin care', price: 86, quantity: 10 },
  { brandName: 'DemoArtificial Tears', genericName: 'hypromellose', strength: '0.3%', form: 'drops', category: 'Eye care', price: 102, quantity: 6 },
  { brandName: 'DemoIron Supplement', genericName: 'ferrous fumarate', strength: '200 mg', form: 'tablet', category: 'Mineral supplement', price: 75, quantity: 20 },
  { brandName: 'DemoAntiseptic Solution', genericName: 'povidone-iodine', strength: '10%', form: 'other', category: 'First aid', price: 118, quantity: 5 },
];

const appointmentPlan = [
  ['booked', 0, 1, 24], ['booked', 1, 1, 30], ['booked', 2, 2, 36],
  ['booked', 3, 3, 42], ['booked', 4, 4, 48],
  ['confirmed', 5, 5, 28], ['confirmed', 6, 6, 34], ['confirmed', 7, 0, 40],
  ['confirmed', 8, 1, 46], ['confirmed', 9, 2, 52],
  ['completed', 10, 3, -72], ['completed', 11, 4, -120], ['completed', 12, 5, -168],
  ['completed', 13, 6, -216], ['completed', 14, 0, -264], ['completed', 15, 1, -312],
  ['completed', 0, 2, -360],
  ['cancelled', 1, 3, -48], ['cancelled', 2, 4, -96], ['cancelled', 3, 5, -144], ['cancelled', 4, 6, -192],
  ['no_show', 5, 0, -24], ['no_show', 6, 1, -288], ['no_show', 7, 2, -336],
];

const labBookingPlan = [
  'report_ready', 'requested', 'requested',
  'confirmed', 'confirmed', 'confirmed',
  'sample_collected', 'sample_collected', 'sample_collected',
  'processing', 'processing', 'processing',
  'requested', 'report_ready', 'report_ready',
  'cancelled', 'cancelled', 'cancelled',
];

const reservationPlan = [
  { patient: 0, inventory: 0, status: 'pending', quantity: 1 },
  { patient: 1, inventory: 1, status: 'confirmed', quantity: 2 },
  { patient: 2, inventory: 2, status: 'rejected', quantity: 1 },
  { patient: 3, inventory: 8, status: 'cancelled', quantity: 1 },
  { patient: 4, inventory: 9, status: 'expired', quantity: 1 },
  { patient: 5, inventory: 10, status: 'fulfilled', quantity: 1 },
  { patient: 6, inventory: 16, status: 'pending', quantity: 1 },
  { patient: 7, inventory: 17, status: 'confirmed', quantity: 1 },
  { patient: 8, inventory: 18, status: 'rejected', quantity: 1 },
];

function makeFutureDate(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000);
}

function makePastDate(hoursAgo) {
  return new Date(Date.now() - hoursAgo * 60 * 60 * 1000);
}

function makeTodayDate(hourOffset) {
  const date = new Date();
  date.setHours(now.getHours() + 2 + hourOffset, 30, 0, 0);
  if (date <= now || date.getDate() !== now.getDate()) return makeFutureDate(2 + hourOffset);
  return date;
}

function publicProviderData(provider) {
  return {
    name: provider.name,
    type: provider.type,
    address: {
      street: provider.street,
      city: provider.city,
      state: provider.state,
      pincode: provider.pincode,
    },
    phone: provider.phone,
    email: provider.email,
    description: 'DEMONSTRATION DATA - fictional facility for CareSync presentation use only.',
    operatingHours: 'Mon-Sat 9:00 AM-6:00 PM (demonstration schedule)',
    isActive: true,
    verificationStatus: 'verified',
    verifiedAt: now,
  };
}

function createDemoPdf() {
  const stream = [
    'BT',
    '/F1 16 Tf',
    '50 740 Td',
    '(DEMONSTRATION DATA - FICTIONAL PLACEHOLDER) Tj',
    '0 -32 Td',
    '/F1 11 Tf',
    '(This file contains no patient test results.) Tj',
    '0 -20 Td',
    '(It is not a diagnosis or medical advice.) Tj',
    '0 -20 Td',
    '(Created only to demonstrate secure report access.) Tj',
    'ET',
  ].join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream`,
  ];
  let document = '%PDF-1.4\n';
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(document, 'ascii'));
    document += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(document, 'ascii');
  document += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    document += `${String(offset).padStart(10, '0')} 00000 n \n`;
  }
  document += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(document, 'ascii');
}

const demoPdf = createDemoPdf();

async function persistPrivateDemoReportFile(filename) {
  const directory = path.resolve(process.cwd(), env.REPORT_STORAGE_DIR);
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const filePath = path.join(directory, filename);
  try {
    await writeFile(filePath, demoPdf, { flag: 'wx', mode: 0o600 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const existingContents = await readFile(filePath);
    if (!existingContents.equals(demoPdf)) {
      throw new Error(`Refusing to replace an unexpected private report file: ${filename}`);
    }
  }
  return filePath;
}

async function seedDemoData() {
  if (env.NODE_ENV !== demoTarget.mode) throw new Error('Seed environment changed after demo database validation.');
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  if (mongoose.connection.name !== demoTarget.databaseName) {
    throw new Error('Connected database name does not match the explicitly validated demo target.');
  }
  console.log(`Environment: ${demoTarget.mode}; database: ${demoTarget.databaseName}`);

  const counts = {};
  const admin = await seedUser('admin', {
    firstName: 'CareSync', lastName: 'Demo Admin', email: 'admin', phone: '+919999000001',
  }, 'admin', true);
  counts.users = 1;

  const patients = [];
  for (let index = 0; index < patientProfiles.length; index += 1) {
    patients.push(await seedUser(`patient-${index + 1}`, patientProfiles[index], 'patient', true));
  }
  counts.patients = patients.length;
  counts.users += patients.length;

  const doctors = [];
  for (let index = 0; index < doctorProfiles.length; index += 1) {
    const profile = doctorProfiles[index];
    doctors.push(await seedUser(
      `doctor-${index + 1}`,
      profile,
      'doctor',
      index < 7
    ));
  }
  counts.doctors = doctors.length;
  counts.users += doctors.length;

  const labStaff = [];
  const labs = [];
  for (let index = 0; index < labData.length; index += 1) {
    const lab = labData[index];
    const staff = await seedUser(`lab-staff-${index + 1}`, lab.staff, 'lab_staff', true);
    labStaff.push(staff);
    counts.users += 1;
    const providerData = {
      ...publicProviderData({
        ...lab,
        type: 'laboratory',
        email: demoEmail(lab.staff.email),
      }),
      managedBy: staff._id,
      verifiedBy: admin._id,
    };
    labs.push(await ensureSeeded(
      Provider,
      'provider',
      `laboratory-${index + 1}`,
      providerData,
      ['name', 'type', 'managedBy'],
    ));
  }
  counts.labs = labs.length;

  const pharmacists = [];
  const pharmacies = [];
  for (let index = 0; index < pharmacyData.length; index += 1) {
    const pharmacy = pharmacyData[index];
    const staff = await seedUser(`pharmacy-staff-${index + 1}`, pharmacy.staff, 'pharmacist', true);
    pharmacists.push(staff);
    counts.users += 1;
    const providerData = {
      ...publicProviderData({
        ...pharmacy,
        type: 'pharmacy',
        email: demoEmail(pharmacy.staff.email),
      }),
      managedBy: staff._id,
      verifiedBy: admin._id,
    };
    pharmacies.push(await ensureSeeded(
      Provider,
      'provider',
      `pharmacy-${index + 1}`,
      providerData,
      ['name', 'type', 'managedBy'],
    ));
  }
  counts.pharmacies = pharmacies.length;
  counts.pharmacists = pharmacists.length;

  const clinics = [];
  for (let index = 0; index < clinicData.length; index += 1) {
    const clinic = clinicData[index];
    clinics.push(await ensureSeeded(
      Provider,
      'provider',
      `clinic-${index + 1}`,
      {
        ...publicProviderData({ ...clinic, type: 'clinic', email: demoEmail(`clinic.${index + 1}`) }),
        verifiedBy: admin._id,
      },
      ['name', 'type'],
    ));
  }
  counts.clinics = clinics.length;
  counts.providers = counts.labs + counts.pharmacies + counts.clinics;

  const doctorProfilesByIndex = [];
  for (let index = 0; index < doctorProfiles.length; index += 1) {
    const doctor = doctorProfiles[index];
    const verified = index < 7;
    doctorProfilesByIndex.push(await ensureSeeded(
      DoctorProfile,
      'doctor-profile',
      `doctor-${index + 1}`,
      {
        userId: doctors[index]._id,
        ...(verified ? { providerId: clinics[doctor.clinic]._id } : {}),
        verificationStatus: verified ? 'verified' : 'pending',
        ...(verified ? { verifiedAt: now, verifiedBy: admin._id } : {}),
        specialty: doctor.specialty,
        qualifications: doctor.qualifications,
        experience: doctor.experience,
        bio: `DEMONSTRATION PROFILE - fictional ${doctor.specialty.toLowerCase()} practice for CareSync. Not a real clinician or source of medical advice.`,
        consultationFee: doctor.consultationFee,
        languages: doctor.languages,
        acceptingPatients: verified,
      },
      ['userId', 'specialty'],
      { userId: doctors[index]._id },
    ));
  }
  counts.doctorProfiles = doctorProfilesByIndex.length;

  const availableSlots = [];
  const appointments = [];
  for (let index = 0; index < appointmentPlan.length; index += 1) {
    const [status, patientIndex, doctorIndex, hoursOffset] = appointmentPlan[index];
    const doctor = doctors[doctorIndex];
    const profile = doctorProfiles[doctorIndex];
    const provider = clinics[profile.clinic];
    const slotStart = hoursOffset > 0 ? makeFutureDate(hoursOffset) : makePastDate(Math.abs(hoursOffset));
    const slotEnd = new Date(slotStart.getTime() + 30 * 60 * 1000);
    const slotBooked = status !== 'cancelled';
    const slot = await ensureSeeded(
      DoctorSlot,
      'doctor-slot',
      `appointment-${index + 1}`,
      {
        doctorId: doctor._id,
        providerId: provider._id,
        startTime: slotStart,
        endTime: slotEnd,
        isBooked: slotBooked,
        appointmentId: slotBooked ? stableId('appointment', `appointment-${index + 1}`) : null,
      },
      ['doctorId', 'providerId'],
    );
    const completed = status === 'completed';
    const appointmentData = {
      patientId: patients[patientIndex]._id,
      doctorId: doctor._id,
      providerId: provider._id,
      slotId: slot._id,
      status,
      reasonForVisit: 'DEMONSTRATION DATA - fictional routine wellness consultation.',
      ...(completed ? {
        consultationNotes: 'DEMONSTRATION DATA - fictional consultation note; not a diagnosis or medical advice.',
        completedAt: new Date(slotEnd.getTime() + 15 * 60 * 1000),
      } : {}),
      ...(status === 'cancelled' ? {
        cancelledAt: now,
        cancelledBy: 'patient',
        cancellationReason: 'DEMONSTRATION DATA - fictional cancellation.',
      } : {}),
      bookingDetails: {
        slotStartTime: slotStart,
        slotEndTime: slotEnd,
        doctorName: `Dr. ${profile.firstName} ${profile.lastName}`,
        providerName: provider.name,
        consultationFee: profile.consultationFee,
      },
    };
    const appointment = await ensureSeeded(
      Appointment,
      'appointment',
      `appointment-${index + 1}`,
      appointmentData,
      ['patientId', 'doctorId', 'slotId'],
    );
    if (String(slot.appointmentId || '') !== String(slotBooked ? appointment._id : '')) {
      throw new Error('A seeded appointment and doctor slot are not linked consistently.');
    }
    appointments.push(appointment);
  }
  for (let index = 0; index < doctors.length - 1; index += 1) {
    const doctor = doctors[index];
    const doctorProfile = doctorProfiles[index];
    const provider = clinics[doctorProfile.clinic];
    const slotStart = makeFutureDate(72 + index * 2);
    availableSlots.push(await ensureSeeded(
      DoctorSlot,
      'doctor-slot',
      `available-${index + 1}`,
      {
        doctorId: doctor._id,
        providerId: provider._id,
        startTime: slotStart,
        endTime: new Date(slotStart.getTime() + 30 * 60 * 1000),
        isBooked: false,
        appointmentId: null,
      },
      ['doctorId', 'providerId'],
    ));
  }
  counts.appointments = appointments.length;
  counts.doctorSlots = appointments.length + availableSlots.length;

  const tests = [];
  for (let index = 0; index < labTests.length; index += 1) {
    const test = labTests[index];
    tests.push(await ensureSeeded(
      TestCatalog,
      'test-catalog',
      `test-${index + 1}`,
      {
        ...test,
        description: `DEMONSTRATION DATA - fictional ${test.name} catalog listing; no clinical guidance is provided.`,
        isActive: true,
        createdBy: admin._id,
      },
      ['name'],
      { name: test.name },
    ));
  }
  counts.tests = tests.length;

  const labBookings = [];
  const reports = [];
  for (let index = 0; index < labBookingPlan.length; index += 1) {
    const status = labBookingPlan[index];
    const patient = patients[index % patients.length];
    const labIndex = index % labs.length;
    const lab = labs[labIndex];
    const test = tests[index % tests.length];
    const scheduledAt = status === 'requested'
      ? makeTodayDate(index)
      : status === 'confirmed'
        ? makeFutureDate(3 + index)
        : status === 'report_ready' || status === 'cancelled'
          ? makePastDate(24 + index * 3)
          : makeFutureDate(2 + index);
    const reportId = status === 'report_ready' ? stableId('lab-report', `booking-${index + 1}`) : undefined;
    const bookingData = {
      patientId: patient._id,
      labId: lab._id,
      testId: test._id,
      collectionType: index % 2 === 0 ? 'lab_visit' : 'home_collection',
      scheduledAt,
      status,
      bookingDetails: {
        testName: test.name,
        labName: lab.name,
        priceAtBooking: 450 + (index % 5) * 125,
        ...(index % 2 === 1 ? { collectionAddress: `${lab.address.street}, ${lab.address.city}` } : {}),
      },
      ...(reportId ? { reportId } : {}),
      ...(status === 'cancelled' ? {
        cancelledAt: now,
        cancellationReason: 'DEMONSTRATION DATA - fictional cancellation.',
      } : {}),
    };
    const booking = await ensureSeeded(
      LabBooking,
      'lab-booking',
      `booking-${index + 1}`,
      bookingData,
      ['patientId', 'labId', 'testId'],
    );
    labBookings.push(booking);

    if (status === 'report_ready') {
      const reportKey = `booking-${index + 1}`;
      const filename = `demo-${reportId.toString()}.pdf`;
      await persistPrivateDemoReportFile(filename);
      reports.push(await ensureSeeded(
        LabReport,
        'lab-report',
        reportKey,
        {
          labBookingId: booking._id,
          patientId: patient._id,
          labId: lab._id,
          uploadedBy: labStaff[labIndex]._id,
          storedFilename: filename,
          originalFilename: `demo-lab-report-${index + 1}.pdf`,
          mimeType: 'application/pdf',
          fileSize: demoPdf.length,
          summary: 'DEMONSTRATION DATA - fictional private placeholder; no clinical result or medical advice.',
          status: 'published',
          revision: 1,
          publishedAt: now,
          publishedBy: labStaff[labIndex]._id,
        },
        ['labBookingId', 'storedFilename'],
        { labBookingId: booking._id },
      ));
    }
  }
  counts.labBookings = labBookings.length;
  counts.labReports = reports.length;

  const medicineDocuments = [];
  for (let index = 0; index < medicines.length; index += 1) {
    const medicine = medicines[index];
    medicineDocuments.push(await ensureSeeded(
      Medicine,
      'medicine',
      `medicine-${index + 1}`,
      {
        brandName: medicine.brandName,
        genericName: medicine.genericName,
        strength: medicine.strength,
        form: medicine.form,
        manufacturer: `Demo ${['Navira BioWorks', 'Aarogya Formulations', 'Nirmal Health Labs'][index % 3]}`,
        category: medicine.category,
        requiresPrescription: false,
        description: 'DEMONSTRATION DATA - synthetic catalog item only; not a recommendation or prescription.',
        isActive: true,
      },
      ['brandName', 'genericName'],
    ));
  }
  counts.medicines = medicineDocuments.length;

  const inventoryDocuments = [];
  for (let index = 0; index < medicines.length; index += 1) {
    const pharmacyIndex = Math.floor(index / 8);
    const localIndex = index % 8;
    const pharmacy = pharmacies[pharmacyIndex];
    const medicine = medicineDocuments[index];
    const reservationsForInventory = reservationPlan
      .filter((reservation) => reservation.inventory === index);
    const reservedQuantity = reservationsForInventory
      .filter((reservation) => ['pending', 'confirmed'].includes(reservation.status))
      .reduce((total, reservation) => total + reservation.quantity, 0);
    const fulfilledQuantity = reservationsForInventory
      .filter((reservation) => reservation.status === 'fulfilled')
      .reduce((total, reservation) => total + reservation.quantity, 0);
    const inventoryData = {
      pharmacyId: pharmacy._id,
      medicineId: medicine._id,
      quantity: Math.max(0, medicines[index].quantity - fulfilledQuantity),
      reservedQuantity,
      price: medicines[index].price,
      confirmedAt: now,
      isAvailable: !(localIndex === 7 || medicines[index].quantity === 0),
      lowStockThreshold: 10,
      batchNumber: `DEMO-${now.getFullYear()}-${String(index + 1).padStart(4, '0')}`,
      expiryDate: new Date(now.getFullYear() + 1 + (index % 3), (index * 2) % 12, 28),
      updatedBy: pharmacists[pharmacyIndex]._id,
    };
    inventoryDocuments.push(await ensureSeeded(
      Inventory,
      'inventory',
      `inventory-${index + 1}`,
      inventoryData,
      ['pharmacyId', 'medicineId'],
      { pharmacyId: pharmacy._id, medicineId: medicine._id },
    ));
  }
  counts.inventory = inventoryDocuments.length;

  const reservationDocuments = [];
  for (let index = 0; index < reservationPlan.length; index += 1) {
    const planned = reservationPlan[index];
    const inventory = inventoryDocuments[planned.inventory];
    const pharmacyIndex = Math.floor(planned.inventory / 8);
    const status = planned.status;
    const patient = patients[planned.patient];
    const data = {
      patientId: patient._id,
      inventoryId: inventory._id,
      pharmacyId: inventory.pharmacyId,
      medicineId: inventory.medicineId,
      quantity: planned.quantity,
      status,
      priceAtReservation: inventory.price,
      expiresAt: status === 'expired' ? makePastDate(72) : makeFutureDate(72),
      patientNotes: 'DEMONSTRATION DATA - fictional stock reservation only; not a prescription.',
      ...(status !== 'pending' ? {
        respondedAt: now,
        respondedBy: ['rejected', 'confirmed', 'fulfilled'].includes(status)
          ? pharmacists[pharmacyIndex]._id
          : patient._id,
      } : {}),
      ...(status === 'rejected' ? { rejectionReason: 'DEMONSTRATION DATA - fictional response.' } : {}),
      ...(status === 'cancelled' ? { cancellationReason: 'DEMONSTRATION DATA - fictional cancellation.' } : {}),
    };
    reservationDocuments.push(await ensureSeeded(
      Reservation,
      'reservation',
      `reservation-${index + 1}`,
      data,
      ['patientId', 'inventoryId', 'medicineId'],
    ));
  }
  counts.reservations = reservationDocuments.length;

  let inventoryEventCount = 0;
  for (let index = 0; index < inventoryDocuments.length; index += 1) {
    const inventory = inventoryDocuments[index];
    await ensureSeeded(
      InventoryEvent,
      'inventory-event',
      `stock-${index + 1}`,
      {
        inventoryId: inventory._id,
        pharmacyId: inventory.pharmacyId,
        medicineId: inventory.medicineId,
        type: 'stock_add',
        quantityDelta: inventory.quantity,
        quantityAfter: inventory.quantity,
        performedBy: inventory.updatedBy,
        notes: 'DEMONSTRATION DATA - synthetic pharmacy opening stock.',
      },
      ['inventoryId', 'pharmacyId', 'medicineId'],
    );
    inventoryEventCount += 1;
  }
  for (let index = 0; index < reservationDocuments.length; index += 1) {
    const reservation = reservationDocuments[index];
    const plan = reservationPlan[index];
    const pharmacyIndex = Math.floor(plan.inventory / 8);
    const eventType = ['rejected', 'cancelled', 'expired'].includes(plan.status)
      ? 'reservation_release'
      : plan.status === 'fulfilled'
        ? 'stock_remove'
        : 'reservation';
    await ensureSeeded(
      InventoryEvent,
      'inventory-event',
      `reservation-${index + 1}`,
      {
        inventoryId: reservation.inventoryId,
        pharmacyId: reservation.pharmacyId,
        medicineId: reservation.medicineId,
        type: eventType,
        quantityDelta: plan.status === 'fulfilled' ? -plan.quantity : 0,
        quantityAfter: inventoryDocuments[plan.inventory].quantity,
        performedBy: ['pending', 'cancelled', 'expired'].includes(plan.status)
          ? patients[plan.patient]._id
          : pharmacists[pharmacyIndex]._id,
        relatedReservationId: reservation._id,
        notes: 'DEMONSTRATION DATA - synthetic reservation state.',
      },
      ['inventoryId', 'relatedReservationId'],
    );
    inventoryEventCount += 1;
  }
  counts.inventoryEvents = inventoryEventCount;

  const completedAppointments = appointments.filter((appointment) => appointment.status === 'completed');
  const prescriptionAppointments = [
    completedAppointments.find((appointment) => String(appointment.patientId) === String(patients[0]._id)),
    ...completedAppointments
      .filter((appointment) => String(appointment.patientId) !== String(patients[0]._id))
      .slice(0, 2),
  ].filter(Boolean);
  const seededPrescriptions = [];
  for (let index = 0; index < prescriptionAppointments.length; index += 1) {
    const appointment = prescriptionAppointments[index];
    seededPrescriptions.push(await ensureSeeded(
      Prescription,
      'prescription',
      `prescription-${index + 1}`,
      {
        patientId: appointment.patientId,
        doctorId: appointment.doctorId,
        appointmentId: appointment._id,
        diagnosis: 'DEMO ONLY - fictional software workflow placeholder; not a real diagnosis or medical advice.',
        medicines: [{
          name: medicines[index]?.brandName || 'DemoRelief Paracetamol',
          dosage: medicines[index]?.strength || '500 mg',
          frequency: 'Twice daily',
          duration: '5 days',
          instructions: 'DEMONSTRATION ONLY. Synthetic workflow placeholder.',
        }],
        issuedAt: now,
      },
      ['appointmentId', 'patientId', 'doctorId'],
      { appointmentId: appointment._id },
    ));
  }
  counts.prescriptions = prescriptionAppointments.length;

  // Seed MedicineBatches (including near-expiry and multi-batch for FEFO demo)
  let batchCount = 0;
  for (let index = 0; index < inventoryDocuments.length; index += 1) {
    const inventory = inventoryDocuments[index];
    const pharmacyIndex = Math.floor(index / 8);
    if (inventory.quantity > 0) {
      const mfgDate = makePastDate(24 * 60);
      const isNearExpiryItem = index % 8 === 2;
      const expDate = isNearExpiryItem
        ? makeFutureDate(24 * 14)
        : inventory.expiryDate;
      await ensureSeeded(
        MedicineBatch,
        'medicine-batch',
        `batch-primary-${index + 1}`,
        {
          pharmacyId: inventory.pharmacyId,
          inventoryId: inventory._id,
          medicineId: inventory.medicineId,
          batchNumber: inventory.batchNumber || `DEMO-${now.getFullYear()}-${String(index + 1).padStart(4, '0')}`,
          manufacturingDate: mfgDate,
          expiryDate: expDate,
          quantity: inventory.quantity,
          initialQuantity: inventory.quantity,
          supplier: 'Demo MedSupply Distributors',
          status: 'active',
          createdBy: pharmacists[pharmacyIndex]._id,
        },
        ['pharmacyId', 'medicineId', 'batchNumber'],
      );
      batchCount += 1;
    }
    if (index % 8 === 0) {
      // Seed an expired batch sample for expired-restriction testing
      await ensureSeeded(
        MedicineBatch,
        'medicine-batch',
        `batch-expired-${index + 1}`,
        {
          pharmacyId: inventory.pharmacyId,
          inventoryId: inventory._id,
          medicineId: inventory.medicineId,
          batchNumber: `EXP-DEMO-${String(index + 1).padStart(3, '0')}`,
          manufacturingDate: makePastDate(24 * 400),
          expiryDate: makePastDate(24 * 10),
          quantity: 4,
          initialQuantity: 4,
          supplier: 'Demo MedSupply Distributors',
          status: 'expired',
          notes: 'DEMONSTRATION DATA - expired sample batch; blocked from dispensing.',
          createdBy: pharmacists[pharmacyIndex]._id,
        },
        ['pharmacyId', 'medicineId', 'batchNumber'],
      );
      batchCount += 1;
    }
  }
  counts.medicineBatches = batchCount;

  // Seed PrescriptionOrders and DispensingRecords
  const orderStatuses = ['pending', 'accepted', 'dispensed'];
  let orderCount = 0;
  let dispensingCount = 0;
  for (let index = 0; index < seededPrescriptions.length; index += 1) {
    const prescription = seededPrescriptions[index];
    const pharmacy = pharmacies[0];
    const pharmacist = pharmacists[0];
    const med = medicineDocuments[index];
    const inv = inventoryDocuments[index];
    const status = orderStatuses[index % orderStatuses.length];
    const order = await ensureSeeded(
      PrescriptionOrder,
      'prescription-order',
      `order-${index + 1}`,
      {
        prescriptionId: prescription._id,
        patientId: prescription.patientId,
        doctorId: prescription.doctorId,
        pharmacyId: pharmacy._id,
        status,
        priority: index === 0 ? 'urgent' : 'normal',
        validUntil: makeFutureDate(24 * 60),
        patientNotes: 'DEMONSTRATION DATA - synthetic prescription order.',
        items: [{
          prescribedMedicineName: prescription.medicines[0].name,
          dosage: prescription.medicines[0].dosage,
          frequency: prescription.medicines[0].frequency,
          duration: prescription.medicines[0].duration,
          instructions: prescription.medicines[0].instructions,
          prescribedQuantity: 2,
          dispensedQuantity: status === 'dispensed' ? 2 : 0,
          matchedMedicineId: med._id,
        }],
        ...(status !== 'pending' ? { acceptedAt: now, acceptedBy: pharmacist._id } : {}),
        ...(status === 'dispensed' ? { dispensedAt: now, dispensedBy: pharmacist._id } : {}),
      },
      ['prescriptionId', 'pharmacyId'],
    );
    orderCount += 1;

    if (status === 'dispensed') {
      const primaryBatchId = stableId('medicine-batch', `batch-primary-${index + 1}`);
      await ensureSeeded(
        DispensingRecord,
        'dispensing-record',
        `dispensing-${index + 1}`,
        {
          pharmacyId: pharmacy._id,
          orderId: order._id,
          prescriptionId: prescription._id,
          patientId: prescription.patientId,
          doctorId: prescription.doctorId,
          dispensedBy: pharmacist._id,
          dispensedAt: now,
          items: [{
            prescribedMedicineName: prescription.medicines[0].name,
            medicineId: med._id,
            inventoryId: inv._id,
            batchId: primaryBatchId,
            batchNumber: inv.batchNumber,
            expiryDate: inv.expiryDate,
            prescribedQuantity: 2,
            dispensedQuantity: 2,
            unitPrice: inv.price,
            isSubstitution: false,
          }],
          notes: 'DEMONSTRATION DATA - synthetic dispensing history.',
        },
        ['orderId', 'pharmacyId'],
      );
      dispensingCount += 1;
    }
  }
  counts.prescriptionOrders = orderCount;
  counts.dispensingRecords = dispensingCount;

  // Seed PurchaseRequest for first pharmacy
  await ensureSeeded(
    PurchaseRequest,
    'purchase-request',
    'purchase-1',
    {
      pharmacyId: pharmacies[0]._id,
      requestedBy: pharmacists[0]._id,
      items: [{
        medicineId: medicineDocuments[6]._id,
        medicineName: `${medicineDocuments[6].brandName} (${medicineDocuments[6].genericName})`,
        requestedQuantity: 50,
        currentStock: inventoryDocuments[6].quantity,
        notes: 'DEMONSTRATION DATA - low stock replenishment.',
      }],
      priority: 'normal',
      notes: 'DEMONSTRATION DATA - monthly replenishment request.',
      status: 'pending',
    },
    ['pharmacyId', 'requestedBy'],
  );
  counts.purchaseRequests = 1;

  const appointmentJourneyEvents = {
    booked: 'appointment_booked',
    confirmed: 'appointment_confirmed',
    completed: 'consultation_completed',
    cancelled: 'appointment_cancelled',
    no_show: 'appointment_no_show',
  };
  let notificationCount = 0;
  for (const appointment of appointments) {
    const eventType = appointmentJourneyEvents[appointment.status];
    await addJourneyEvent(String(appointment.patientId), {
      type: eventType,
      title: `DEMO: ${appointment.status.replaceAll('_', ' ')} appointment`,
      status: ['booked', 'confirmed'].includes(appointment.status)
        ? 'pending'
        : appointment.status === 'completed'
          ? 'completed'
          : appointment.status === 'cancelled'
            ? 'cancelled'
            : 'failed',
      description: 'DEMONSTRATION DATA - fictional care journey event; not medical advice.',
      refModel: 'Appointment',
      refId: appointment._id,
      transitionId: `${seedPrefix}:appointment`,
    });
    const notificationType = {
      booked: 'appointment_booked',
      confirmed: 'appointment_confirmed',
      completed: 'appointment_completed',
      cancelled: 'appointment_cancelled',
      no_show: 'appointment_no_show',
    }[appointment.status];
    await createNotification({
      userId: appointment.patientId,
      type: notificationType,
      title: `DEMO: ${appointment.status.replace('_', ' ')} appointment`,
      message: `DEMONSTRATION DATA - fictional appointment with ${appointment.bookingDetails.doctorName}.`,
      relatedModel: 'Appointment',
      relatedId: appointment._id,
      dedupeKey: `${seedPrefix}:appointment:${appointment._id}`,
    });
    notificationCount += 1;
  }

  const labJourneyEvents = {
    requested: 'lab_booking_created',
    confirmed: 'lab_booking_confirmed',
    sample_collected: 'sample_collected',
    processing: 'lab_processing',
    report_ready: 'report_ready',
    cancelled: 'lab_booking_cancelled',
  };
  for (const booking of labBookings) {
    await addJourneyEvent(String(booking.patientId), {
      type: labJourneyEvents[booking.status],
      title: `DEMO: ${booking.status.replaceAll('_', ' ')} diagnostic booking`,
      status: booking.status === 'report_ready'
        ? 'completed'
        : booking.status === 'cancelled'
          ? 'cancelled'
          : 'pending',
      description: booking.status === 'report_ready'
        ? 'DEMONSTRATION DATA - private placeholder report; no clinical results.'
        : 'DEMONSTRATION DATA - fictional diagnostic workflow event.',
      refModel: 'LabBooking',
      refId: booking._id,
      transitionId: `${seedPrefix}:lab-booking`,
    });
    await createNotification({
      userId: booking.patientId,
      type: booking.status === 'requested'
        ? 'lab_booking_created'
        : booking.status === 'confirmed'
          ? 'lab_booking_confirmed'
          : booking.status === 'report_ready'
            ? 'report_ready'
            : 'lab_booking_updated',
      title: `DEMO: ${booking.status.replaceAll('_', ' ')} lab booking`,
      message: `DEMONSTRATION DATA - ${booking.bookingDetails.testName} at ${booking.bookingDetails.labName}.`,
      relatedModel: 'LabBooking',
      relatedId: booking._id,
      dedupeKey: `${seedPrefix}:lab-booking:${booking._id}`,
    });
    const lab = labs.find((candidate) => String(candidate._id) === String(booking.labId));
    await createNotification({
      userId: lab.managedBy,
      type: 'general',
      title: 'DEMO: Laboratory booking assigned',
      message: `DEMONSTRATION DATA - ${booking.bookingDetails.testName} is listed in the lab queue.`,
      relatedModel: 'LabBooking',
      relatedId: booking._id,
      dedupeKey: `${seedPrefix}:lab-staff:${booking._id}`,
    });
    notificationCount += 2;
  }
  counts.notifications = notificationCount;
  counts.careJourneys = await CareJourney.countDocuments({
    patientId: { $in: patients.map((patient) => patient._id) },
  });
  counts.careJourneyEvents = appointments.length + labBookings.length;

  console.log('CareSync demo records ensured:');
  for (const [model, count] of Object.entries(counts)) console.log(`  ${model}: ${count}`);
  console.log('Demo data is fictional. Login details are documented in the development README.');
}

try {
  await seedDemoData();
} finally {
  await mongoose.disconnect();
}
