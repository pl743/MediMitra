import cookieParser from 'cookie-parser';
import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '../utils/AppError.js';
import { signAccessToken } from '../utils/jwt.js';

const ids = {
  doctorA: '64b000000000000000000301',
  doctorB: '64b000000000000000000302',
  patient: '64b000000000000000000303',
  admin: '64b000000000000000000304',
  provider: '64b000000000000000000305',
};

const {
  profilesStore,
  mockUserFindById,
  mockDoctorProfileFindOne,
  mockUploadImageBuffer,
} = vi.hoisted(() => ({
  profilesStore: [],
  mockUserFindById: vi.fn(),
  mockDoctorProfileFindOne: vi.fn(),
  mockUploadImageBuffer: vi.fn(),
}));

vi.mock('../models/User.js', () => ({
  User: {
    findById: mockUserFindById,
    find: vi.fn(),
    findByIdAndUpdate: vi.fn(),
  },
}));

vi.mock('../models/DoctorProfile.js', () => ({
  DoctorProfile: {
    findOne: mockDoctorProfileFindOne,
  },
}));

vi.mock('../config/cloudinary.js', () => ({
  uploadImageBuffer: mockUploadImageBuffer,
}));

import doctorRoutes from './doctorRoutes.js';
import { errorHandler } from '../middleware/errorHandler.js';

const VALID_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const VALID_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const VALID_WEBP = Buffer.concat([
  Buffer.from('RIFF', 'ascii'),
  Buffer.from([0x24, 0x00, 0x00, 0x00]),
  Buffer.from('WEBP', 'ascii'),
  Buffer.from([0x56, 0x50, 0x38, 0x20]),
]);

function createTestApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use('/api/v1/doctors', doctorRoutes);
  app.use(errorHandler);
  return app;
}

function authCookie(userId, role) {
  const token = signAccessToken({ id: userId, role, email: `${role}@caresync.test` });
  return `accessToken=${token}`;
}

function makeProfileDoc(userId, extra = {}) {
  const doc = {
    _id: `profile-${userId}`,
    userId,
    providerId: ids.provider,
    specialty: 'Cardiology',
    verificationStatus: 'pending',
    profileImage: undefined,
    ...extra,
  };
  doc.save = vi.fn(async () => doc);
  doc.populate = vi.fn(async () => doc);
  return doc;
}

describe('POST /api/v1/doctors/profile/image', () => {
  let app;

  beforeEach(() => {
    vi.clearAllMocks();
    app = createTestApp();
    profilesStore.length = 0;
    profilesStore.push(
      makeProfileDoc(ids.doctorA),
      makeProfileDoc(ids.doctorB, { profileImage: 'https://res.cloudinary.com/demo/image/upload/v1/doctor_b.jpg' })
    );

    mockUserFindById.mockImplementation((id) => {
      const roleMap = {
        [ids.doctorA]: 'doctor',
        [ids.doctorB]: 'doctor',
        [ids.patient]: 'patient',
        [ids.admin]: 'admin',
      };
      const role = roleMap[String(id)];
      const user = role
        ? { _id: id, role, email: `${role}@caresync.test`, isActive: true, firstName: 'Dr', lastName: 'Test' }
        : null;
      return {
        select: vi.fn().mockResolvedValue(user),
      };
    });

    mockDoctorProfileFindOne.mockImplementation(async (filter = {}) => {
      return profilesStore.find((p) => String(p.userId) === String(filter.userId)) || null;
    });

    mockUploadImageBuffer.mockResolvedValue({
      secure_url: 'https://res.cloudinary.com/demo/image/upload/v123/medimitra/doctors/doctor_a.jpg',
    });
  });

  it('rejects unauthenticated uploads', async () => {
    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .attach('image', VALID_JPEG, { filename: 'photo.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(401);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('rejects non-doctor roles (patient and admin)', async () => {
    const patientRes = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.patient, 'patient'))
      .attach('image', VALID_JPEG, { filename: 'photo.jpg', contentType: 'image/jpeg' });

    const adminRes = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.admin, 'admin'))
      .attach('image', VALID_JPEG, { filename: 'photo.jpg', contentType: 'image/jpeg' });

    expect(patientRes.status).toBe(403);
    expect(adminRes.status).toBe(403);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('rejects a request with no image file', async () => {
    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'));

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/image file is required/i);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('rejects unsupported file types', async () => {
    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', Buffer.from('<svg></svg>'), { filename: 'icon.svg', contentType: 'image/svg+xml' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/JPEG, PNG, and WebP/i);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('rejects files with invalid magic bytes even when mimetype is image/jpeg', async () => {
    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', Buffer.from('%PDF-1.4 fake image'), { filename: 'fake.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid JPEG, PNG, or WebP/i);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('rejects oversized images above 2 MB', async () => {
    const oversized = Buffer.concat([VALID_JPEG, Buffer.alloc(2 * 1024 * 1024 + 10)]);
    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', oversized, { filename: 'huge.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/2 MB/i);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('returns 404 when doctor profile does not exist yet', async () => {
    profilesStore.length = 0;

    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', VALID_PNG, { filename: 'avatar.png', contentType: 'image/png' });

    expect(res.status).toBe(404);
    expect(mockUploadImageBuffer).not.toHaveBeenCalled();
  });

  it('uploads valid JPEG, PNG, and WebP images and updates only the authenticated doctor profile', async () => {
    const webpRes = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .field('userId', ids.doctorB)
      .field('doctorId', ids.doctorB)
      .attach('image', VALID_WEBP, { filename: 'avatar.webp', contentType: 'image/webp' });

    expect(webpRes.status).toBe(200);
    expect(webpRes.body.success).toBe(true);
    expect(webpRes.body.data.profileImage).toBe(
      'https://res.cloudinary.com/demo/image/upload/v123/medimitra/doctors/doctor_a.jpg'
    );
    expect(mockUploadImageBuffer).toHaveBeenCalledWith(expect.any(Buffer), {
      folder: 'medimitra/doctors',
      publicId: `doctor_${ids.doctorA}`,
    });

    const doctorA = profilesStore.find((p) => p.userId === ids.doctorA);
    const doctorB = profilesStore.find((p) => p.userId === ids.doctorB);
    expect(doctorA.profileImage).toBe(
      'https://res.cloudinary.com/demo/image/upload/v123/medimitra/doctors/doctor_a.jpg'
    );
    expect(doctorA.verificationStatus).toBe('pending');
    expect(doctorA.save).toHaveBeenCalledTimes(1);
    expect(doctorB.profileImage).toBe('https://res.cloudinary.com/demo/image/upload/v1/doctor_b.jpg');
    expect(doctorB.save).not.toHaveBeenCalled();
  });

  it('allows pending-verification and verified doctors to replace their photo without changing verificationStatus', async () => {
    profilesStore[0].verificationStatus = 'pending';
    profilesStore[0].profileImage = 'https://res.cloudinary.com/demo/image/upload/v1/old.jpg';
    mockUploadImageBuffer.mockResolvedValueOnce({
      secure_url: 'https://res.cloudinary.com/demo/image/upload/v2/medimitra/doctors/doctor_a.jpg',
    });

    const pendingReplaceRes = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', VALID_JPEG, { filename: 'new.jpg', contentType: 'image/jpeg' });

    expect(pendingReplaceRes.status).toBe(200);
    expect(profilesStore[0].profileImage).toBe(
      'https://res.cloudinary.com/demo/image/upload/v2/medimitra/doctors/doctor_a.jpg'
    );
    expect(profilesStore[0].verificationStatus).toBe('pending');

    profilesStore[0].verificationStatus = 'verified';
    mockUploadImageBuffer.mockResolvedValueOnce({
      secure_url: 'https://res.cloudinary.com/demo/image/upload/v3/medimitra/doctors/doctor_a.jpg',
    });

    const verifiedReplaceRes = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', VALID_PNG, { filename: 'verified.png', contentType: 'image/png' });

    expect(verifiedReplaceRes.status).toBe(200);
    expect(profilesStore[0].profileImage).toBe(
      'https://res.cloudinary.com/demo/image/upload/v3/medimitra/doctors/doctor_a.jpg'
    );
    expect(profilesStore[0].verificationStatus).toBe('verified');
  });

  it('handles Cloudinary upload failures cleanly', async () => {
    mockUploadImageBuffer.mockRejectedValueOnce(new AppError('Image upload to Cloudinary failed', 502));

    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', VALID_PNG, { filename: 'avatar.png', contentType: 'image/png' });

    expect(res.status).toBe(502);
    expect(res.body.success).toBe(false);
    expect(profilesStore[0].profileImage).toBeUndefined();
  });

  it('handles missing Cloudinary configuration cleanly', async () => {
    mockUploadImageBuffer.mockRejectedValueOnce(
      new AppError('Cloudinary image hosting is not configured on the server', 503)
    );

    const res = await request(app)
      .post('/api/v1/doctors/profile/image')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .attach('image', VALID_JPEG, { filename: 'avatar.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(profilesStore[0].profileImage).toBeUndefined();
  });

  it('ignores profileImage in normal PUT /api/v1/doctors/profile JSON updates', async () => {
    const res = await request(app)
      .put('/api/v1/doctors/profile')
      .set('Cookie', authCookie(ids.doctorA, 'doctor'))
      .send({
        specialty: 'Neurology',
        profileImage: 'https://evil.example.com/spoof.png',
      });

    expect(res.status).toBe(200);
    expect(profilesStore[0].specialty).toBe('Neurology');
    expect(profilesStore[0].profileImage).toBeUndefined();
  });
});
