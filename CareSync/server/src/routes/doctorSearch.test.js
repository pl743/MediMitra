import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorHandler } from '../middleware/errorHandler.js';

const {
  mockUserFind,
  mockProviderFind,
  mockProviderCountDocuments,
  mockDoctorProfileFind,
  mockDoctorProfileCountDocuments,
  mockDoctorProviderFind,
} = vi.hoisted(() => {
  const users = [
    {
      _id: 'u1',
      firstName: 'Meera',
      lastName: 'Nair',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
    {
      _id: 'u2',
      firstName: 'Vikram',
      lastName: 'Verma',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
    {
      _id: 'u3',
      firstName: 'Ritu',
      lastName: 'Verma',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
    {
      _id: 'u4',
      firstName: 'Arjun',
      lastName: 'Rao',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
    {
      _id: 'u5',
      firstName: 'Pending',
      lastName: 'Doc',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
    {
      _id: 'u6',
      firstName: 'Inactive',
      lastName: 'Doc',
      role: 'doctor',
      isActive: false,
      isVerified: true,
    },
    {
      _id: 'u7',
      firstName: 'Lab',
      lastName: 'Doctor',
      role: 'doctor',
      isActive: true,
      isVerified: true,
    },
  ];

  const providers = [
    {
      _id: 'p1',
      name: 'City Heart Clinic',
      type: 'clinic',
      address: { street: '12 Marine Drive', city: 'Mumbai', state: 'MH', pincode: '400001' },
      phone: '+91-22-40001001',
      operatingHours: 'Mon-Sat 9:00 AM - 7:00 PM',
      description: 'Cardiac and primary care clinic.',
      verificationStatus: 'verified',
      isActive: true,
    },
    {
      _id: 'p2',
      name: 'Metro Multispeciality Hospital',
      type: 'hospital',
      address: { street: '45 Connaught Rd', city: 'Delhi', state: 'DL', pincode: '110001' },
      phone: '+91-11-40002002',
      operatingHours: '24x7',
      description: 'Full-service hospital.',
      verificationStatus: 'verified',
      isActive: true,
    },
    {
      _id: 'p3',
      name: 'Smile Dental Clinic',
      type: 'clinic',
      address: { street: '8 Indiranagar', city: 'Bengaluru', state: 'KA', pincode: '560038' },
      phone: '+91-80-40003003',
      operatingHours: 'Mon-Sat 10:00 AM - 6:00 PM',
      description: 'Comprehensive dental care.',
      verificationStatus: 'verified',
      isActive: true,
    },
    {
      _id: 'p4',
      name: 'Apex Diagnostics Lab',
      type: 'laboratory',
      address: { street: '99 Park St', city: 'Kolkata', state: 'WB', pincode: '700016' },
      phone: '+91-33-40004004',
      operatingHours: 'Daily 7:00 AM - 9:00 PM',
      description: 'Pathology laboratory.',
      verificationStatus: 'verified',
      isActive: true,
    },
  ];

  const profiles = [
    {
      _id: 'dp1',
      userId: 'u1',
      providerId: 'p1',
      verificationStatus: 'verified',
      specialty: 'Cardiologist',
      qualifications: ['MBBS', 'MD Cardiology'],
      experience: 12,
      bio: 'Heart failure and interventional care specialist.',
      consultationFee: 800,
      languages: ['English', 'Hindi'],
      acceptingPatients: true,
    },
    {
      _id: 'dp2',
      userId: 'u2',
      providerId: 'p2',
      verificationStatus: 'verified',
      specialty: 'ENT Specialist',
      qualifications: ['MBBS', 'MS ENT'],
      experience: 9,
      bio: 'Sinus, throat and ear care.',
      consultationFee: 600,
      languages: ['English', 'Hindi'],
      acceptingPatients: true,
    },
    {
      _id: 'dp3',
      userId: 'u3',
      providerId: 'p3',
      verificationStatus: 'verified',
      specialty: 'Dentist',
      qualifications: ['BDS', 'MDS'],
      experience: 7,
      bio: 'Dental implants and root canal therapy.',
      consultationFee: 500,
      languages: ['English', 'Kannada'],
      acceptingPatients: true,
    },
    {
      _id: 'dp4',
      userId: 'u4',
      providerId: 'p1',
      verificationStatus: 'verified',
      specialty: 'General Physician',
      qualifications: ['MBBS', 'MD General Medicine'],
      experience: 14,
      bio: 'Primary care and diabetes management.',
      consultationFee: 400,
      languages: ['English', 'Marathi'],
      acceptingPatients: false,
    },
    {
      _id: 'dp5',
      userId: 'u5',
      providerId: 'p1',
      verificationStatus: 'pending',
      specialty: 'Dermatologist',
      qualifications: ['MBBS'],
      experience: 2,
      bio: 'Pending verification.',
      consultationFee: 500,
      languages: ['English'],
      acceptingPatients: true,
    },
    {
      _id: 'dp6',
      userId: 'u6',
      providerId: 'p2',
      verificationStatus: 'verified',
      specialty: 'Neurologist',
      qualifications: ['DM Neurology'],
      experience: 11,
      bio: 'Inactive user account.',
      consultationFee: 900,
      languages: ['English'],
      acceptingPatients: true,
    },
    {
      _id: 'dp7',
      userId: 'u7',
      providerId: 'p4',
      verificationStatus: 'verified',
      specialty: 'Pathologist',
      qualifications: ['MD Pathology'],
      experience: 10,
      bio: 'Lab doctor.',
      consultationFee: 300,
      languages: ['English'],
      acceptingPatients: true,
    },
  ];

  const getPathValue = (obj, path) =>
    path.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj);

  const matchesCondition = (value, expected) => {
    if (expected instanceof RegExp) {
      if (Array.isArray(value)) {
        return value.some((item) => expected.test(String(item ?? '')));
      }
      return expected.test(String(value ?? ''));
    }
    if (expected && typeof expected === 'object' && !Array.isArray(expected)) {
      if ('$regex' in expected) {
        const regex =
          expected.$regex instanceof RegExp
            ? expected.$regex
            : new RegExp(expected.$regex, expected.$options || '');
        if (Array.isArray(value)) {
          return value.some((item) => regex.test(String(item ?? '')));
        }
        return regex.test(String(value ?? ''));
      }
      if ('$in' in expected) {
        const list = expected.$in.map(String);
        return Array.isArray(value)
          ? value.some((item) => list.includes(String(item)))
          : list.includes(String(value));
      }
      if ('$lte' in expected) {
        return Number(value) <= expected.$lte;
      }
    }
    return value === expected;
  };

  const matchesFilter = (doc, filter = {}) => {
    for (const [key, value] of Object.entries(filter)) {
      if (key === '$and') {
        if (!value.every((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      if (key === '$or') {
        if (!value.some((sub) => matchesFilter(doc, sub))) return false;
        continue;
      }
      const fieldValue = getPathValue(doc, key);
      if (!matchesCondition(fieldValue, value)) return false;
    }
    return true;
  };

  const makeQuery = (baseDocs, populateMap = {}) => {
    let docs = baseDocs.map((item) => ({ ...item }));
    const populatedFields = new Set();
    let skipCount = 0;
    let limitCount = null;

    const query = {
      select: vi.fn(() => query),
      populate: vi.fn((field) => {
        populatedFields.add(field);
        return query;
      }),
      sort: vi.fn(() => query),
      skip: vi.fn((n) => {
        skipCount = n;
        return query;
      }),
      limit: vi.fn((n) => {
        limitCount = n;
        return query;
      }),
      distinct: vi.fn(async (field) => {
        const seen = [];
        for (const doc of docs) {
          const val = doc[field];
          if (val !== undefined && !seen.includes(val)) seen.push(val);
        }
        return seen;
      }),
      lean: vi.fn(async () => {
        let sliced = docs.slice(skipCount, limitCount == null ? undefined : skipCount + limitCount);
        if (populatedFields.size > 0) {
          sliced = sliced.map((doc) => {
            const copy = { ...doc };
            for (const field of populatedFields) {
              const source = populateMap[field];
              if (source) {
                copy[field] = source.find((item) => item._id === doc[field]) || null;
              }
            }
            return copy;
          });
        }
        return sliced;
      }),
    };
    return query;
  };

  const userFind = vi.fn((filter = {}) => makeQuery(users.filter((doc) => matchesFilter(doc, filter))));
  const providerFind = vi.fn((filter = {}) =>
    makeQuery(providers.filter((doc) => matchesFilter(doc, filter)))
  );
  const doctorProfileFind = vi.fn((filter = {}) =>
    makeQuery(
      profiles.filter((doc) => matchesFilter(doc, filter)),
      { userId: users, providerId: providers }
    )
  );
  const doctorProfileCountDocuments = vi.fn(async (filter = {}) =>
    profiles.filter((doc) => matchesFilter(doc, filter)).length
  );
  const doctorProviderFind = vi.fn(() => makeQuery([]));
  const providerCountDocuments = vi.fn(async (filter = {}) =>
    providers.filter((doc) => matchesFilter(doc, filter)).length
  );

  return {
    mockUserFind: userFind,
    mockProviderFind: providerFind,
    mockProviderCountDocuments: providerCountDocuments,
    mockDoctorProfileFind: doctorProfileFind,
    mockDoctorProfileCountDocuments: doctorProfileCountDocuments,
    mockDoctorProviderFind: doctorProviderFind,
  };
});

vi.mock('../models/DoctorProvider.js', () => ({
  DoctorProvider: {
    find: mockDoctorProviderFind,
  },
}));
vi.mock('../models/User.js', () => ({
  User: {
    find: mockUserFind,
  },
}));

vi.mock('../models/Provider.js', () => ({
  Provider: {
    find: mockProviderFind,
    countDocuments: mockProviderCountDocuments,
  },
}));

vi.mock('../models/DoctorProfile.js', () => ({
  DoctorProfile: {
    find: mockDoctorProfileFind,
    countDocuments: mockDoctorProfileCountDocuments,
  },
}));

vi.mock('../models/DoctorSlot.js', () => ({
  DoctorSlot: {
    find: vi.fn(),
  },
}));

import doctorRoutes from './doctorRoutes.js';

const app = express();
app.use(express.json());
app.use('/api/v1/doctors', doctorRoutes);
app.use(errorHandler);

describe('Doctor Search and Clinic Search routes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns all eligible verified doctors when no filters are supplied and excludes pending/inactive/lab', async () => {
    const res = await request(app).get('/api/v1/doctors');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.pagination.total).toBe(4);
    const names = res.body.data.doctors.map((d) => `${d.userId.firstName} ${d.userId.lastName}`);
    expect(names).toEqual(['Meera Nair', 'Vikram Verma', 'Ritu Verma', 'Arjun Rao']);
    expect(res.body.data.doctors[0].providerId.name).toBe('City Heart Clinic');
  });

  it('strips Dr. prefix in doctor name query and resolves multi-term search cleanly', async () => {
    const res = await request(app).get('/api/v1/doctors').query({ q: 'Dr. Meera' });

    expect(res.status).toBe(200);
    expect(res.body.data.doctors).toHaveLength(1);
    expect(res.body.data.doctors[0].userId.firstName).toBe('Meera');
  });

  it('matches specialty nouns against stored practitioner titles without false ENT/Dentist overlap', async () => {
    const cardioRes = await request(app).get('/api/v1/doctors').query({ specialty: 'Cardiology' });
    expect(cardioRes.status).toBe(200);
    expect(cardioRes.body.data.doctors.map((d) => d.specialty)).toEqual(['Cardiologist']);

    const gmRes = await request(app).get('/api/v1/doctors').query({ specialty: 'General Medicine' });
    expect(gmRes.status).toBe(200);
    expect(gmRes.body.data.doctors.map((d) => d.specialty)).toEqual(['General Physician']);

    const entRes = await request(app).get('/api/v1/doctors').query({ specialty: 'ENT' });
    expect(entRes.status).toBe(200);
    expect(entRes.body.data.doctors.map((d) => d.specialty)).toEqual(['ENT Specialist']);
  });

  it('supports combined whitespace-tolerant filtering, availability/fee filters, and limit up to 100', async () => {
    const combinedRes = await request(app).get('/api/v1/doctors').query({
      specialty: 'Cardiologist',
      city: '  mumbai  ',
      providerName: 'City   Heart',
      limit: '999',
    });

    expect(combinedRes.status).toBe(200);
    expect(combinedRes.body.data.doctors).toHaveLength(1);
    expect(combinedRes.body.data.doctors[0].userId.firstName).toBe('Meera');
    expect(combinedRes.body.data.pagination.limit).toBe(100);

    const feeRes = await request(app).get('/api/v1/doctors').query({
      acceptingPatients: 'true',
      maxFee: '600',
    });

    expect(feeRes.status).toBe(200);
    expect(feeRes.body.data.doctors.map((d) => d.userId.firstName)).toEqual(['Vikram', 'Ritu']);
  });

  it('returns deduplicated sorted filter suggestions from verified doctors and clinic/hospital providers', async () => {
    const res = await request(app).get('/api/v1/doctors/filters');

    expect(res.status).toBe(200);
    expect(res.body.data.specialties).toEqual([
      'Cardiologist',
      'Dentist',
      'ENT Specialist',
      'General Physician',
    ]);
    expect(res.body.data.cities).toEqual(['Bengaluru', 'Delhi', 'Mumbai']);
    expect(res.body.data.clinics.map((c) => c.name)).toEqual([
      'City Heart Clinic',
      'Metro Multispeciality Hospital',
      'Smile Dental Clinic',
    ]);
  });

  it('returns deduplicated clinics with departments and associated doctors and supports combined filtering', async () => {
    const allClinicsRes = await request(app).get('/api/v1/doctors/clinics');

    expect(allClinicsRes.status).toBe(200);
    expect(allClinicsRes.body.data.clinics).toHaveLength(3);
    const cityHeart = allClinicsRes.body.data.clinics.find((c) => c.name === 'City Heart Clinic');
    expect(cityHeart.departments).toEqual(['Cardiologist', 'General Physician']);
    expect(cityHeart.doctors.map((d) => d.name)).toEqual(['Dr. Meera Nair', 'Dr. Arjun Rao']);

    const filteredRes = await request(app).get('/api/v1/doctors/clinics').query({
      q: 'City',
      department: 'Cardiology',
      city: 'Mumbai',
    });
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.data.clinics).toHaveLength(1);
    expect(filteredRes.body.data.clinics[0].name).toBe('City Heart Clinic');

    const emptyRes = await request(app).get('/api/v1/doctors/clinics').query({
      city: 'NonExistentCity',
    });
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.data.clinics).toEqual([]);
    expect(emptyRes.body.data.pagination.total).toBe(0);
  });
});
