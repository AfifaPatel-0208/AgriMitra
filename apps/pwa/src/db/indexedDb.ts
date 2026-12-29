import type { RegionSelection, ScanRecord } from '../types';

const DB_NAME = 'agrimitra-db';
const DB_VERSION = 1;
const SCANS_STORE = 'scans';
const META_STORE = 'meta';

export const SEED_SCANS: ScanRecord[] = [
  {
    id: 'seed-tomato-01',
    createdAt: '2026-12-28T09:15:00+05:30',
    crop: 'Tomato',
    diagnosis: 'Early Blight',
    treatmentId: 'tomato_early_blight',
    confidence: 0.89,
    isUnclear: false,
    nutrientNote: {
      deficiency: 'Mild Nitrogen Note',
      detail: 'Mild lower-leaf yellowing suggests low Nitrogen. Avoid excess urea during active fungal spread.',
    },
    regionLabel: 'Pune, MH',
    syncStatus: 'pending',
    thumbKey: 'tomato',
    inferenceSource: 'demo-preview',
  },
  {
    id: 'seed-mango-02',
    createdAt: '2026-12-28T07:40:00+05:30',
    crop: 'Mango',
    diagnosis: 'Anthracnose',
    treatmentId: 'mango_anthracnose',
    confidence: 0.84,
    isUnclear: false,
    regionLabel: 'Pune, MH',
    syncStatus: 'pending',
    thumbKey: 'mango',
    inferenceSource: 'demo-preview',
  },
  {
    id: 'seed-banana-03',
    createdAt: '2026-12-26T17:10:00+05:30',
    crop: 'Banana',
    diagnosis: 'Potassium Deficiency',
    confidence: 0.78,
    isUnclear: false,
    nutrientNote: {
      deficiency: 'Potassium (K) Deficiency',
      detail: 'Yellowing and scorched brown margins on older leaf tips. Split SOP/MOP doses with light irrigation.',
    },
    regionLabel: 'Pune, MH',
    syncStatus: 'pending',
    thumbKey: 'banana',
    inferenceSource: 'demo-preview',
  },
  {
    id: 'seed-rice-04',
    createdAt: '2026-12-22T11:05:00+05:30',
    crop: 'Rice',
    diagnosis: 'Leaf Blast',
    treatmentId: 'rice_leaf_blast',
    confidence: 0.91,
    isUnclear: false,
    regionLabel: 'Pune, MH',
    syncStatus: 'synced',
    thumbKey: 'rice',
    inferenceSource: 'demo-preview',
  },
];

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(SCANS_STORE)) {
        db.createObjectStore(SCANS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function requestStoragePersistence(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
    return false;
  } catch {
    return false;
  }
}

export async function getStoragePersistedStatus(): Promise<boolean> {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      return await navigator.storage.persisted();
    }
    return false;
  } catch {
    return false;
  }
}

export async function loadScans(): Promise<ScanRecord[]> {
  try {
    const db = await openDb();
    const records = await new Promise<ScanRecord[]>((resolve, reject) => {
      const tx = db.transaction(SCANS_STORE, 'readonly');
      const req = tx.objectStore(SCANS_STORE).getAll();
      req.onsuccess = () => resolve(req.result as ScanRecord[]);
      req.onerror = () => reject(req.error);
    });

    if (records.length === 0) {
      const tx = db.transaction(SCANS_STORE, 'readwrite');
      const store = tx.objectStore(SCANS_STORE);
      for (const s of SEED_SCANS) store.put(s);
      await new Promise<void>((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
      return [...SEED_SCANS].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }

    return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [...SEED_SCANS];
  }
}

export async function saveScan(scan: ScanRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    tx.objectStore(SCANS_STORE).put(scan);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function markAllPendingSynced(): Promise<ScanRecord[]> {
  const db = await openDb();
  const scans = await loadScans();
  const updated = scans.map((s) => (s.syncStatus === 'pending' ? { ...s, syncStatus: 'synced' as const } : s));
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(SCANS_STORE, 'readwrite');
    const store = tx.objectStore(SCANS_STORE);
    for (const s of updated) store.put(s);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  return updated;
}

export async function loadSavedRegion(): Promise<RegionSelection> {
  const fallback: RegionSelection = {
    stateName: 'Maharashtra',
    stateCode: 'MH',
    districtName: 'Pune',
  };
  try {
    const db = await openDb();
    const res = await new Promise<{ key: string; value: RegionSelection } | undefined>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get('region');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return res?.value ?? fallback;
  } catch {
    return fallback;
  }
}

export async function saveRegion(region: RegionSelection): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key: 'region', value: region });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal in private browsing
  }
}

export async function loadLastSyncTime(): Promise<string> {
  try {
    const db = await openDb();
    const res = await new Promise<{ key: string; value: string } | undefined>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get('lastSync');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return res?.value ?? '2026-12-27T18:20:00+05:30';
  } catch {
    return '2026-12-27T18:20:00+05:30';
  }
}

export async function saveLastSyncTime(iso: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key: 'lastSync', value: iso });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal
  }
}
