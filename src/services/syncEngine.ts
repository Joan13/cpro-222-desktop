import { getDb } from '../db/client';
import { getPendingOutboxCount } from '../db/repositories/authRepo';
import { connectSocket, getSocket } from './socket';
import store from '../store/app/store';
import {
  setIsSyncing,
  setLastSyncedAt,
  setSyncPendingCount,
} from '../store/reducers/appSlice';
import type { TSyncOutboxItem } from '../types/types';

let flushInFlight = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelayMs = 3000;
const MAX_RETRY_DELAY_MS = 60000;

const markEntitiesUploaded = async (
  entityType: string,
  entityIdsCsv: string
): Promise<void> => {
  const db = await getDb();
  if (!db) return;

  const ids = entityIdsCsv
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const tableMap: Record<string, string> = {
    sale: 'business_items_sale',
    payment: 'payments',
    item: 'business_articles',
    reservation: 'reservations',
    expense: 'expenses',
    grouped_transaction: 'grouped_transactions',
  };

  const table = tableMap[entityType];
  if (!table || ids.length === 0) return;

  for (const id of ids) {
    await db.execute(`UPDATE ${table} SET uploaded = 1 WHERE _id = $1`, [id]);
  }
};

const scheduleRetry = () => {
  if (retryTimer) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void flushSyncOutbox();
  }, retryDelayMs);
  retryDelayMs = Math.min(retryDelayMs * 2, MAX_RETRY_DELAY_MS);
};

export const resetRetryBackoff = () => {
  retryDelayMs = 3000;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
};

/**
 * Refreshes the Redux `syncPendingCount` badge from `assemble.db`.
 */
export const refreshPendingOutboxBadge = async (): Promise<number> => {
  const count = await getPendingOutboxCount();
  store.dispatch(setSyncPendingCount(count));
  return count;
};

/**
 * Drains the persistent `sync_outbox` queue over Socket.IO (`newSales`, `newPayments`, `newItems`, etc.).
 * Safe to call repeatedly: deduplicates concurrent runs and automatically backs off when offline.
 */
export const flushSyncOutbox = async (): Promise<void> => {
  if (flushInFlight) return;

  const state = store.getState();
  const isOnline = state.app.connected;
  const userId = state.user_data.user_id;

  const db = await getDb();
  if (!db) {
    return;
  }

  const pendingBefore = await refreshPendingOutboxBadge();
  if (pendingBefore === 0) {
    resetRetryBackoff();
    return;
  }

  if (!isOnline || !userId || userId === '0') {
    scheduleRetry();
    return;
  }

  const socket = getSocket();
  if (!socket.connected) {
    connectSocket(userId, state.user_data.phone_number);
    scheduleRetry();
    return;
  }

  flushInFlight = true;
  store.dispatch(setIsSyncing(true));

  try {
    const rows = await db.select<TSyncOutboxItem[]>(
      `SELECT id, entity_type, entity_id, event_name, payload_json, attempts, status, last_error, created_at, updated_at
       FROM sync_outbox
       WHERE status IN ('pending', 'failed')
       ORDER BY id ASC
       LIMIT 25`
    );

    let hadFailure = false;

    for (const row of rows) {
      if (!row.id) continue;
      if (!socket.connected) {
        hadFailure = true;
        break;
      }

      const now = new Date().toISOString();
      try {
        await db.execute(
          `UPDATE sync_outbox SET status = 'processing', attempts = attempts + 1, updated_at = $1 WHERE id = $2`,
          [now, row.id]
        );

        // Emit using the exact mobile Socket.IO event contract
        socket.emit(row.event_name, row.payload_json);

        await db.execute(
          `UPDATE sync_outbox SET status = 'done', last_error = NULL, updated_at = $1 WHERE id = $2`,
          [now, row.id]
        );
        await markEntitiesUploaded(row.entity_type, row.entity_id);
      } catch (err) {
        hadFailure = true;
        const message = err instanceof Error ? err.message : String(err);
        await db.execute(
          `UPDATE sync_outbox SET status = 'failed', last_error = $1, updated_at = $2 WHERE id = $3`,
          [message, now, row.id]
        );
      }
    }

    const remaining = await refreshPendingOutboxBadge();
    if (!hadFailure && remaining === 0) {
      resetRetryBackoff();
      store.dispatch(setLastSyncedAt(new Date().toISOString()));
    } else {
      scheduleRetry();
    }
  } finally {
    flushInFlight = false;
    store.dispatch(setIsSyncing(false));
  }
};

/**
 * Forces an immediate manual sync attempt (triggered from the DesktopShell badge).
 */
export const triggerManualSync = async (): Promise<void> => {
  resetRetryBackoff();
  await flushSyncOutbox();
};
