import { io, type Socket } from 'socket.io-client';
import { remote_host_server, socket_path } from '../config/Constants';
import store from '../store/app/store';
import { setSocketConnected } from '../store/reducers/appSlice';

let socketInstance: Socket | null = null;
let currentRoomIdentity: string | null = null;
let boundRealtimeRoom: string | null = null;

const parseSocketPayloadArray = (raw: unknown): Record<string, unknown>[] => {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (x): x is Record<string, unknown> => Boolean(x && typeof x === 'object')
      );
    }
    if (parsed && typeof parsed === 'object') {
      return [parsed as Record<string, unknown>];
    }
  } catch {
    return [];
  }
  return [];
};

const notifySyncDataUpdated = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('yambi:sync-data-updated'));
  }
};

const bindRealtimeListeners = (socket: Socket, roomKey: string) => {
  if (!roomKey) return;
  if (boundRealtimeRoom && boundRealtimeRoom !== roomKey) {
    socket.off(`paymentsChanged${boundRealtimeRoom}`);
    socket.off(`reservationsChanged${boundRealtimeRoom}`);
    socket.off(`salesChanged${boundRealtimeRoom}`);
  }
  if (boundRealtimeRoom === roomKey) return;
  boundRealtimeRoom = roomKey;

  socket.on(`paymentsChanged${roomKey}`, (raw: unknown) => {
    const arr = parseSocketPayloadArray(raw);
    if (arr.length === 0) return;
    void import('./businessSyncService').then(async ({ upsertPaymentsInSqlite }) => {
      await upsertPaymentsInSqlite(arr);
      notifySyncDataUpdated();
    });
  });

  socket.on(`reservationsChanged${roomKey}`, (raw: unknown) => {
    const arr = parseSocketPayloadArray(raw);
    if (arr.length === 0) return;
    void import('./businessSyncService').then(async ({ upsertReservationsInSqlite }) => {
      await upsertReservationsInSqlite(arr);
      notifySyncDataUpdated();
    });
  });

  socket.on(`salesChanged${roomKey}`, (raw: unknown) => {
    const arr = parseSocketPayloadArray(raw);
    if (arr.length === 0) return;
    void import('./businessSyncService').then(async ({ upsertSalesInSqlite }) => {
      await upsertSalesInSqlite(arr);
      notifySyncDataUpdated();
    });
  });
};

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
      if (currentRoomIdentity && socketInstance) {
        socketInstance.emit('assemble', currentRoomIdentity);
        bindRealtimeListeners(socketInstance, currentRoomIdentity);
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
    bindRealtimeListeners(socket, roomKey);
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
  if (socketInstance && boundRealtimeRoom) {
    socketInstance.off(`paymentsChanged${boundRealtimeRoom}`);
    socketInstance.off(`reservationsChanged${boundRealtimeRoom}`);
    socketInstance.off(`salesChanged${boundRealtimeRoom}`);
  }
  boundRealtimeRoom = null;
  currentRoomIdentity = null;
  if (socketInstance) {
    socketInstance.disconnect();
    store.dispatch(setSocketConnected(false));
  }
};
