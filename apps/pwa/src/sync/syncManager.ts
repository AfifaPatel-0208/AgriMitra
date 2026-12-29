import { markAllPendingSynced, saveLastSyncTime } from '../db/indexedDb';
import type { ScanRecord } from '../types';

export interface SyncResult {
  syncedCount: number;
  scans: ScanRecord[];
  syncedAt: string;
  offline: boolean;
}

/**
 * Sync queue handler. When api/sync-scans.ts is deployed, replace the simulated
 * flush with POST /api/sync-scans and GET /api/alerts?district=...
 */
export async function syncPendingScans(currentScans: ScanRecord[]): Promise<SyncResult> {
  if (!navigator.onLine) {
    return {
      syncedCount: 0,
      scans: currentScans,
      syncedAt: '',
      offline: true,
    };
  }

  const pendingCount = currentScans.filter((s) => s.syncStatus === 'pending').length;
  const updated = await markAllPendingSynced();
  const syncedAt = new Date().toISOString();
  await saveLastSyncTime(syncedAt);

  return {
    syncedCount: pendingCount,
    scans: updated,
    syncedAt,
    offline: false,
  };
}
