import { beforeEach, describe, expect, it, vi } from 'vitest';

const ids = {
  admin: '64b000000000000000000401',
  booking: '64b000000000000000000402',
  lab: '64b000000000000000000403',
  patient: '64b000000000000000000404',
};

const { mockFind, mockFindById, mockCountDocuments } = vi.hoisted(() => ({
  mockFind: vi.fn(),
  mockFindById: vi.fn(),
  mockCountDocuments: vi.fn(),
}));

vi.mock('../models/LabBooking.js', () => ({
  LabBooking: {
    find: mockFind,
    findById: mockFindById,
    countDocuments: mockCountDocuments,
  },
}));

import { getLabBookingById, getLabQueue } from './labBookingController.js';

const medicalBooking = {
  _id: ids.booking,
  patientId: { _id: ids.patient, firstName: 'Patient', lastName: 'Name' },
  labId: { _id: ids.lab, name: 'Central Lab' },
  testId: { _id: '64b000000000000000000405', name: 'Sensitive test' },
  status: 'report_ready',
  reportId: '64b000000000000000000406',
  testResult: { value: 'sensitive result', observations: 'sensitive findings' },
  bookingDetails: { testName: 'Sensitive test' },
  scheduledAt: new Date(),
  priority: 'routine',
  createdAt: new Date(),
  updatedAt: new Date(),
  toObject() {
    return { ...this };
  },
};

function query(value) {
  let projection;
  const chain = {
    select: vi.fn((fields) => {
      projection = fields;
      return chain;
    }),
    populate: vi.fn(() => chain),
    sort: vi.fn(() => chain),
    skip: vi.fn(() => chain),
    limit: vi.fn(() => chain),
    lean: vi.fn(async () => {
      if (projection === '_id labId status scheduledAt createdAt updatedAt priority') {
        return [Object.fromEntries(
          projection.split(' ').map((field) => [field, field === 'labId' ? medicalBooking.labId : medicalBooking[field]])
        )];
      }
      return value;
    }),
    then: (resolve, reject) => Promise.resolve(value).then(resolve, reject),
  };
  return chain;
}

function response() {
  const res = {
    statusCode: 0,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
  return res;
}

describe('administrative lab booking privacy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFind.mockImplementation(() => query([medicalBooking]));
    mockFindById.mockImplementation(() => query(medicalBooking));
    mockCountDocuments.mockResolvedValue(1);
  });

  it('omits patient identifiers, test results, and report links from the admin booking queue', async () => {
    const res = response();
    await getLabQueue({ query: {}, user: { id: ids.admin, role: 'admin' } }, res, vi.fn());

    expect(mockFind).toHaveBeenCalledOnce();
    expect(mockFind.mock.results[0].value.select).toHaveBeenCalledWith(
      '_id labId status scheduledAt createdAt updatedAt priority'
    );
    expect(res.body.data.bookings[0]).not.toHaveProperty('testResult');
    expect(res.body.data.bookings[0]).not.toHaveProperty('reportId');
    expect(res.body.data.bookings[0]).not.toHaveProperty('patientId');
  });

  it('omits report contents and patient details from the admin booking detail response', async () => {
    const res = response();
    await getLabBookingById(
      { params: { id: ids.booking }, user: { id: ids.admin, role: 'admin' } },
      res,
      vi.fn()
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.data.booking).toMatchObject({
      _id: ids.booking,
      status: 'report_ready',
      labId: medicalBooking.labId,
    });
    expect(res.body.data.booking).not.toHaveProperty('testResult');
    expect(res.body.data.booking).not.toHaveProperty('reportId');
    expect(res.body.data.booking).not.toHaveProperty('patientId');
    expect(JSON.stringify(res.body)).not.toContain('sensitive result');
    expect(JSON.stringify(res.body)).not.toContain('sensitive findings');
  });
});
