import { io } from 'socket.io-client';
import { apiBaseUrl } from './api.js';

const socketBaseUrl = apiBaseUrl.replace(/\/api\/v1\/?$/, '');

let socketInstance = null;

export function getSocket() {
  return socketInstance;
}

export function connectSocket() {
  if (socketInstance) {
    if (!socketInstance.connected) {
      socketInstance.connect();
    }
    return socketInstance;
  }

  socketInstance = io(socketBaseUrl, {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    reconnectionAttempts: 5,
    reconnectionDelay: 1500,
  });

  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
}
