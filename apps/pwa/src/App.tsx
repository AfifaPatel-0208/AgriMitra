import { useEffect, useState } from 'react';
import { findTreatment, getAlertsForRegion, loadKnowledgeBase, type LoadedKnowledgeBase } from './advisory/lookup';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import {
  getStoragePersistedStatus,
  loadLastSyncTime,
  loadSavedRegion,
  loadScans,
  requestStoragePersistence,
  saveRegion,
  saveScan,
} from './db/indexedDb';
import { analyzeLeafPhoto, checkModelAvailability } from './ml/inference';
import { AdvisoryScreen } from './pages/AdvisoryScreen';
import { AlertsScreen } from './pages/AlertsScreen';
import { ChatScreen } from './pages/ChatScreen';
import { HistoryScreen } from './pages/HistoryScreen';
import { HomeScreen } from './pages/HomeScreen';
import { RetakeScreen } from './pages/RetakeScreen';
import { ScannerScreen } from './pages/ScannerScreen';
import { SettingsScreen } from './pages/SettingsScreen';
import { syncPendingScans } from './sync/syncManager';
import type { RegionSelection, RouteId, ScanRecord, TreatmentEntry } from './types';

export function App() {
  const [route, setRoute] = useState<RouteId>('home');
  const [kb, setKb] = useState<LoadedKnowledgeBase | null>(null);
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [activeScan, setActiveScan] = useState<ScanRecord | null>(null);
  const [scannerPresetCrop, setScannerPresetCrop] = useState<string>('Auto');
  const [region, setRegion] = useState<RegionSelection>({
    stateName: 'Maharashtra',
    stateCode: 'MH',
    districtName: 'Pune',
  });
  const [isOnline, setIsOnline] = useState<boolean>(navigator.onLine);
  const [storagePersisted, setStoragePersisted] = useState<boolean>(false);
  const [lastSyncedIso, setLastSyncedIso] = useState<string>('2026-12-27T18:20:00+05:30');
  const [modelReadyOffline, setModelReadyOffline] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [syncNote, setSyncNote] = useState<string>('');

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    (async () => {
      const [loadedKb, loadedScans, savedRegion, syncedIso, modelStatus, persisted] =
        await Promise.all([
          loadKnowledgeBase(),
          loadScans(),
          loadSavedRegion(),
          loadLastSyncTime(),
          checkModelAvailability(),
          requestStoragePersistence().then((ok) => ok || getStoragePersistedStatus()),
        ]);
      setKb(loadedKb);
      setScans(loadedScans);
      setActiveScan(loadedScans[0] ?? null);
      setRegion(savedRegion);
      setLastSyncedIso(syncedIso);
      setModelReadyOffline(modelStatus.diseaseModelPresent);
      setStoragePersisted(persisted);
    })();

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const regionShort = `${region.districtName}, ${region.stateCode}`;
  const pendingCount = scans.filter((s) => s.syncStatus === 'pending').length;

  const handleOpenScanner = (presetCrop = 'Auto') => {
    setScannerPresetCrop(presetCrop);
    setRoute('scan');
  };

  const handleCapture = async (opts: {
    selectedCrop: string;
    imageDataUrl?: string;
    simulateUnclear?: boolean;
  }) => {
    const result = await analyzeLeafPhoto({
      selectedCrop: opts.selectedCrop,
      regionLabel: regionShort,
      imageDataUrl: opts.imageDataUrl,
      simulateUnclear: opts.simulateUnclear,
    });
    await saveScan(result);
    setScans((prev) => [result, ...prev]);
    setActiveScan(result);
    setRoute(result.isUnclear ? 'retake' : 'advisory');
  };

  const handleOpenScan = (scan: ScanRecord) => {
    setActiveScan(scan);
    setRoute(scan.isUnclear ? 'retake' : 'advisory');
  };

  const handleSelectSymptomMatch = async (entry: TreatmentEntry) => {
    const record: ScanRecord = {
      id: `symptom-${Date.now()}`,
      createdAt: new Date().toISOString(),
      crop: entry.crop,
      diagnosis: entry.disease,
      treatmentId: entry.id,
      confidence: 0.65,
      isUnclear: false,
      regionLabel: regionShort,
      syncStatus: 'pending',
      thumbKey:
        entry.crop.toLowerCase() === 'mango'
          ? 'mango'
          : entry.crop.toLowerCase() === 'rice'
            ? 'rice'
            : entry.crop.toLowerCase() === 'grape'
              ? 'grape'
              : entry.crop.toLowerCase() === 'cotton'
                ? 'cotton'
                : 'tomato',
      inferenceSource: 'demo-preview',
    };
    await saveScan(record);
    setScans((prev) => [record, ...prev]);
    setActiveScan(record);
    setRoute('advisory');
  };

  const handleSyncNow = async () => {
    setSyncing(true);
    setSyncNote('');
    const result = await syncPendingScans(scans);
    setSyncing(false);
    if (result.offline) {
      setSyncNote('You are offline — scans stay safely queued on device.');
      return;
    }
    setScans(result.scans);
    setLastSyncedIso(result.syncedAt);
    setSyncNote(
      result.syncedCount > 0
        ? `Synced ${result.syncedCount} pending ${result.syncedCount === 1 ? 'scan' : 'scans'} (local preview).`
        : 'All scans are already synced.',
    );
  };

  const handleRegionChange = async (next: RegionSelection) => {
    setRegion(next);
    await saveRegion(next);
  };

  if (!kb) {
    return (
      <div className="min-h-screen w-full max-w-[390px] mx-auto bg-surface flex items-center justify-center p-gutter-xl">
        <p className="font-body text-body-md text-on-surface-variant">Loading offline knowledge base…</p>
      </div>
    );
  }

  const alerts = getAlertsForRegion(kb.regions, region);
  const currentScan = activeScan ?? scans[0];
  const currentTreatment = findTreatment(kb.treatments, currentScan?.treatmentId, currentScan?.crop);

  const isTaskFlow = route === 'scan' || route === 'advisory' || route === 'retake' || route === 'chat';

  return (
    <div className="min-h-screen w-full max-w-[390px] mx-auto bg-surface flex flex-col border-x border-outline-variant/40">
      {!isTaskFlow && (
        <Header regionShort={regionShort} onRegionClick={() => setRoute('settings')} />
      )}

      {route === 'home' && (
        <HomeScreen
          pendingCount={pendingCount}
          recentScan={scans[0]}
          topAlert={alerts[0]}
          districtName={region.districtName}
          modelReadyOffline={modelReadyOffline}
          onScan={handleOpenScanner}
          onOpenScan={handleOpenScan}
          onNavigate={setRoute}
        />
      )}

      {route === 'scan' && (
        <ScannerScreen
          initialCrop={scannerPresetCrop}
          isOnline={isOnline}
          onBack={() => setRoute('home')}
          onCapture={handleCapture}
        />
      )}

      {route === 'advisory' && currentScan && (
        <AdvisoryScreen
          scan={currentScan}
          treatment={currentTreatment}
          isOnline={isOnline}
          onBack={() => setRoute('home')}
          onAskAi={() => setRoute('chat')}
        />
      )}

      {route === 'retake' && currentScan && (
        <RetakeScreen
          scan={currentScan}
          treatmentsKB={kb.treatments}
          isOnline={isOnline}
          onBack={() => setRoute('scan')}
          onRetake={() => handleOpenScanner('Auto')}
          onSelectMatch={handleSelectSymptomMatch}
          onAskAi={() => setRoute('chat')}
        />
      )}

      {route === 'history' && (
        <HistoryScreen
          scans={scans}
          syncing={syncing}
          syncNote={syncNote}
          onSyncNow={handleSyncNow}
          onOpenScan={handleOpenScan}
        />
      )}

      {route === 'alerts' && (
        <AlertsScreen
          districtName={region.districtName}
          alerts={alerts}
          kbVersion={kb.regions.version}
          lastSyncedIso={lastSyncedIso}
        />
      )}

      {route === 'chat' && currentScan && (
        <ChatScreen
          scan={currentScan}
          treatment={currentTreatment}
          isOnline={isOnline}
          onBack={() => setRoute('advisory')}
        />
      )}

      {route === 'settings' && (
        <SettingsScreen
          regionsKB={kb.regions}
          region={region}
          storagePersisted={storagePersisted}
          lastSyncedIso={lastSyncedIso}
          modelReadyOffline={modelReadyOffline}
          onChangeRegion={handleRegionChange}
        />
      )}

      {!isTaskFlow && (
        <BottomNav active={route} pendingCount={pendingCount} onNavigate={setRoute} />
      )}
    </div>
  );
}

export default App;
