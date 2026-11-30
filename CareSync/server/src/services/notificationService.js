/**
 * notificationService.js — Creates in-app notifications and emits real-time Socket.IO events.
 */

import { Notification } from '../models/Notification.js';
import { emitToUser } from '../config/socket.js';

export async function createNotification(notificationData) {
  let notification;
  if (notificationData.dedupeKey) {
    const filter = { userId: notificationData.userId, dedupeKey: notificationData.dedupeKey };
    notification = await Notification.findOne(filter);
    if (notification) return notification;

    try {
      notification = await Notification.create(notificationData);
    } catch (error) {
      if (error.code !== 11000) throw error;
      notification = await Notification.findOne(filter);
      if (!notification) throw error;
      return notification;
    }
  } else {
    notification = await Notification.create(notificationData);
  }

  if (notification) {
    emitToUser(notification.userId, 'notification:new', { notification });
  }
  return notification;
}
