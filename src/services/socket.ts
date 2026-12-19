import { io, type Socket } from 'socket.io-client';
import { remote_host_server, socket_path } from '../config/Constants';
import store from '../store/app/store';
import { setSocketConnected } from '../store/reducers/appSlice';

let socketInstance: Socket | null = null;
let currentRoomIdentity: string | null = null;

export const getSocket = (): Socket => {
  if (!socketInstance) {
    socketInstance = io(remote_host_server, {
      path: socket_path,
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 15000,
    });

    socketInstance.on('connect', () => {
      store.dispatch(setSocketConnected(true));
      if (currentRoomIdentity) {
        socketInstance?.emit('assemble', currentRoomIdentity);
      }
      // Automatically flush any offline-queued sales, expenses, payments, etc.
      void import('./syncEngine').then(({ flushSyncOutbox, resetRetryBackoff }) => {
        resetRetryBackoff();
        void flushSyncOutbox();
      });
    });

    socketInstance.on('disconnect', () => {
      store.dispatch(setSocketConnected(false));
    });

    socketInstance.on('connect_error', () => {
      store.dispatch(setSocketConnected(false));
    });
  }

  return socketInstance;
};

export const connectSocket = (userId?: string, phoneNumber?: string): Socket => {
  const socket = getSocket();
  const roomKey = phoneNumber?.trim() || userId?.trim() || '';
  if (roomKey) {
    currentRoomIdentity = roomKey;
  }
  if (userId) {
    socket.auth = { user_id: userId };
  }
  if (!socket.connected) {
    socket.connect();
  } else if (roomKey) {
    socket.emit('assemble', roomKey);
  }
  return socket;
};

export const disconnectSocket = (): void => {
  currentRoomIdentity = null;
  if (socketInstance) {
    socketInstance.disconnect();
    store.dispatch(setSocketConnected(false));
  }
};
