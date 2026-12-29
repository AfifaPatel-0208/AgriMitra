import { markAllPendingSynced, saveLastSyncTime } from '../db/indexedDb';
import type { RegionalAlert, ScanRecord } from '../types';

const API_BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') || 'http://127.0.0.1:8000';

export interface SyncResult {
  syncedCount: number;
  scans: ScanRecord[];
  syncedAt: string;
  offline: boolean;
  mode: 'api' | 'local-preview';
}

/**
 * Syncs pending offline scans from IndexedDB to the FastAPI + SQLite backend.
 * Falls back cleanly to keeping scans queued when offline or when the API is unreachable.
 */
export async function syncPendingScans(currentScans: ScanRecord[]): Promise<SyncResult> {
  if (!navigator.onLine) {
    return {
      syncedCount: 0,
      scans: currentScans,
      syncedAt: '',
      offline: true,
      mode: 'local-preview',
    };
  }

  const pending = currentScans.filter((s) => s.syncStatus === 'pending');

  // Avoid sending large base64 data URLs inside the sync batch
  const payload = {
    scans: pending.map(({ imageDataUrl: _omit, syncStatus: _status, ...rest }) => rest),
  };

  try {
    const res = await fetch(`${API_BASE}/api/sync-scans`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      throw new Error(`Sync API returned ${res.status}`);
    }

    const data = (await res.json()) as { syncedCount: number; syncedAt: string };
    const updated = await markAllPendingSynced();
    const syncedAt = data.syncedAt || new Date().toISOString();
    await saveLastSyncTime(syncedAt);

    return {
      syncedCount: data.syncedCount ?? pending.length,
      scans: updated,
      syncedAt,
      offline: false,
      mode: 'api',
    };
  } catch {
    // Backend server not running locally — keep scans safely queued on device
    return {
      syncedCount: 0,
      scans: currentScans,
      syncedAt: '',
      offline: true,
      mode: 'local-preview',
    };
  }
}

export async function fetchRemoteAlerts(district: string): Promise<RegionalAlert[] | null> {
  if (!navigator.onLine) return null;
  try {
    const res = await fetch(`${API_BASE}/api/alerts?district=${encodeURIComponent(district)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { alerts?: RegionalAlert[] };
    return Array.isArray(data.alerts) ? data.alerts : null;
  } catch {
    return null;
  }
}
