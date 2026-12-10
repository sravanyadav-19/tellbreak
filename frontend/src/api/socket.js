import { io } from 'socket.io-client';
import { SOCKET_URL, CONFIG_ERROR } from './config.js';

export function createGameSocket() {
  if (CONFIG_ERROR) return null;
  return io(SOCKET_URL, {
    path: '/socket.io',
    transports: ['websocket', 'polling'],
    autoConnect: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 500,
    reconnectionDelayMax: 5000,
    timeout: 10_000
  });
}

export function disposeGameSocket(socket) {
  if (!socket) return;
  socket.removeAllListeners();
  socket.io.removeAllListeners();
  socket.disconnect();
}
