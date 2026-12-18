import { io, type Socket } from 'socket.io-client';
import { REMOTE_HOST_WS } from '../config/env';
import store from '../store/app/store';
import { setSocketConnected } from '../store/reducers/appSlice';

let socketInstance: Socket | null = null;

export const getSocket = (): Socket => {
  if (!socketInstance) {
    socketInstance = io(REMOTE_HOST_WS, {
      transports: ['websocket', 'polling'],
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 15000,
    });

    socketInstance.on('connect', () => {
      store.dispatch(setSocketConnected(true));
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

export const connectSocket = (userId?: string): Socket => {
  const socket = getSocket();
  if (userId) {
    socket.auth = { user_id: userId };
  }
  if (!socket.connected) {
    socket.connect();
  }
  return socket;
};

export const disconnectSocket = (): void => {
  if (socketInstance) {
    socketInstance.disconnect();
    store.dispatch(setSocketConnected(false));
  }
};
