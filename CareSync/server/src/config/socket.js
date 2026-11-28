/**
 * socket.js — Real-time Socket.IO server singleton with HTTP-only cookie authentication.
 */

import { Server } from 'socket.io';
import { env } from './env.js';
import { User } from '../models/User.js';
import { Provider } from '../models/Provider.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';

let io = null;

function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== 'string') return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

export function initSocket(httpServer) {
  if (io) return io;

  io = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies.accessToken;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.id).select('_id role email isActive').lean();
      if (!user || !user.isActive) {
        return next(new Error('User account is unavailable'));
      }

      socket.user = {
        id: String(user._id),
        role: user.role,
        email: user.email,
      };
      return next();
    } catch {
      return next(new Error('Invalid or expired session'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user.id;
    socket.join(`user:${userId}`);

    if (socket.user.role === 'pharmacist') {
      try {
        const pharmacy = await Provider.findOne({
          managedBy: userId,
          type: 'pharmacy',
          isActive: true,
        }).select('_id').lean();
        if (pharmacy) {
          socket.join(`pharmacy:${String(pharmacy._id)}`);
        }
      } catch (error) {
        logger.warn({ error: error.message, userId }, 'Could not join pharmacy socket room');
      }
    }

    socket.on('error', (error) => {
      logger.warn({ error: error.message, userId }, 'Socket client error');
    });
  });

  return io;
}

export function getIO() {
  return io;
}

export function emitToUser(userId, event, payload) {
  if (!io || !userId) return;
  io.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToPharmacy(pharmacyId, event, payload) {
  if (!io || !pharmacyId) return;
  io.to(`pharmacy:${String(pharmacyId)}`).emit(event, payload);
}
