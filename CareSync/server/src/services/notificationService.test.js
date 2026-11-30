import { beforeEach, describe, expect, it, vi } from 'vitest';

const { mockNotificationFindOne, mockNotificationCreate, mockEmitToUser } = vi.hoisted(() => ({
  mockNotificationFindOne: vi.fn(),
  mockNotificationCreate: vi.fn(),
  mockEmitToUser: vi.fn(),
}));

vi.mock('../models/Notification.js', () => ({
  Notification: {
    findOne: mockNotificationFindOne,
    create: mockNotificationCreate,
  },
}));
vi.mock('../config/socket.js', () => ({ emitToUser: mockEmitToUser }));

import { createNotification } from './notificationService.js';

const notificationData = {
  userId: '64b000000000000000000501',
  type: 'report_ready',
  title: 'Your lab report is ready',
  message: 'A report is available.',
  dedupeKey: 'lab-report-published:report-1:1',
};

describe('notification deduplication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotificationFindOne.mockResolvedValue(null);
    mockNotificationCreate.mockResolvedValue({ ...notificationData, _id: 'notification-1' });
  });

  it('creates and emits a new deduplicated notification once', async () => {
    const notification = await createNotification(notificationData);

    expect(notification._id).toBe('notification-1');
    expect(mockNotificationCreate).toHaveBeenCalledWith(notificationData);
    expect(mockEmitToUser).toHaveBeenCalledOnce();
  });

  it('does not re-emit an existing deduplicated notification on retry', async () => {
    const existing = { ...notificationData, _id: 'notification-1' };
    mockNotificationFindOne.mockResolvedValue(existing);

    const notification = await createNotification(notificationData);

    expect(notification).toBe(existing);
    expect(mockNotificationCreate).not.toHaveBeenCalled();
    expect(mockEmitToUser).not.toHaveBeenCalled();
  });

  it('returns the concurrent winner without emitting a duplicate after a unique-key conflict', async () => {
    const existing = { ...notificationData, _id: 'notification-1' };
    mockNotificationCreate.mockRejectedValueOnce({ code: 11000 });
    mockNotificationFindOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existing);

    const notification = await createNotification(notificationData);

    expect(notification).toBe(existing);
    expect(mockEmitToUser).not.toHaveBeenCalled();
  });
});
