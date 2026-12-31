import { useEffect, useState } from 'react';
import { Bell, Camera, History, Home, MapPin, Settings } from 'lucide-react';
import { findTreatment, getAlertsForRegion, loadKnowledgeBase, type LoadedKnowledgeBase } from './advisory/lookup';
import { AgriMitraLogo } from './components/AgriMitraLogo';
import { BottomNav } from './components/BottomNav';
import { Header } from './components/Header';
import { InstallBanner } from './components/InstallBanner';
import { useLang } from './i18n/translations';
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
  const { t } = useLang();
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

    // Pre-warm offline speech synthesis voices so Advisory readout triggers instantly
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
    }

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
        ? `Synced ${result.syncedCount} pending ${result.syncedCount === 1 ? 'scan' : 'scans'}.`
        : 'All scans are already synced.',
    );
  };

  const handleRegionChange = async (next: RegionSelection) => {
    setRegion(next);
    await saveRegion(next);
  };

  if (!kb) {
    return (
      <div className="min-h-screen w-full bg-surface-container-low flex items-center justify-center p-gutter-xl">
        <p className="font-body text-body-md text-on-surface-variant">Loading offline knowledge base…</p>
      </div>
    );
  }

  const alerts = getAlertsForRegion(kb.regions, region);
  const currentScan = activeScan ?? scans[0];
  const currentTreatment = findTreatment(kb.treatments, currentScan?.treatmentId, currentScan?.crop);

  const isTaskFlow = route === 'scan' || route === 'advisory' || route === 'retake' || route === 'chat';

  const navItems: Array<{ id: RouteId; label: string; icon: typeof Home }> = [
    { id: 'home', label: t.navHome, icon: Home },
    { id: 'scan', label: t.navScanLeaf, icon: Camera },
    { id: 'history', label: t.navHistory, icon: History },
    { id: 'alerts', label: t.navAlerts, icon: Bell },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  return (
    <div className="min-h-screen w-full bg-surface-container-low/50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-surface border-r border-outline-variant p-gutter-lg gap-gutter-lg">
        <button
          type="button"
          onClick={() => setRoute('home')}
          className="flex items-center gap-gutter-sm text-left"
        >
          <div className="w-10 h-10 rounded-full bg-surface-container border border-outline-variant flex items-center justify-center shrink-0">
            <AgriMitraLogo size={28} />
          </div>
          <div className="flex flex-col">
            <span className="font-headline text-headline-md text-on-surface leading-tight">AgriMitra</span>
            <span className="font-body text-body-sm text-on-surface-variant">{t.appTagline}</span>
          </div>
        </button>

        <nav aria-label="Sidebar navigation" className="flex flex-col gap-gutter-xs flex-1">
          {navItems.map(({ id, label, icon: Icon }) => {
            const isActive = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRoute(id)}
                aria-current={isActive ? 'page' : undefined}
                className={`flex items-center justify-between px-gutter-md py-gutter-sm rounded-lg font-label text-label-lg transition-colors duration-state-change ease-state-change ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <span className="flex items-center gap-gutter-sm">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  <span>{label}</span>
                </span>
                {id === 'history' && pendingCount > 0 && (
                  <span
                    className={`min-w-[20px] h-5 px-1.5 rounded-full font-label text-[11px] leading-5 font-bold tabular-nums text-center ${
                      isActive
                        ? 'bg-harvest-gold text-on-harvest-gold'
                        : 'bg-warning-container text-on-warning-container'
                    }`}
                  >
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setRoute('settings')}
          className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container transition-colors"
        >
          <MapPin className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
          <div className="flex flex-col text-left min-w-0">
            <span className="font-label text-label-sm text-on-surface-variant">{t.regionLabel}</span>
            <span className="font-label text-label-md truncate">{regionShort}</span>
          </div>
        </button>
      </aside>

      {/* Main Responsive Content Pane */}
      <div className="flex-1 min-w-0 flex flex-col bg-surface lg:bg-transparent">
        {!isTaskFlow && (
          <div className="lg:hidden">
            <Header regionShort={regionShort} onRegionClick={() => setRoute('settings')} />
          </div>
        )}

        <div className="flex-1 flex flex-col w-full max-w-5xl mx-auto lg:px-gutter-xl lg:py-gutter-md">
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
              onRetake={(crop) => handleOpenScanner(crop || 'Auto')}
              onSelectMatch={handleSelectSymptomMatch}
              onOpenTopGuess={() => {
                if (!currentScan.topGuess) return;
                const g = currentScan.topGuess;
                setActiveScan({
                  ...currentScan,
                  crop: g.crop,
                  diagnosis: g.diagnosis,
                  treatmentId: g.treatmentId,
                  confidence: g.confidence,
                  isUnclear: false,
                });
                setRoute('advisory');
              }}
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
        </div>

        {!isTaskFlow && (
          <BottomNav active={route} pendingCount={pendingCount} onNavigate={setRoute} />
        )}
      </div>

      <InstallBanner />
    </div>
  );
}

export default App;
