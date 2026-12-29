import { useState } from 'react';
import { AlertTriangle, LocateFixed } from 'lucide-react';
import { findNearestDistrict, formatShortDate } from '../advisory/lookup';
import type { RegionsKB, RegionSelection } from '../types';

interface SettingsScreenProps {
  regionsKB: RegionsKB;
  region: RegionSelection;
  storagePersisted: boolean;
  lastSyncedIso: string;
  modelReadyOffline: boolean;
  onChangeRegion: (r: RegionSelection) => void;
}

export function SettingsScreen({
  regionsKB,
  region,
  storagePersisted,
  lastSyncedIso,
  modelReadyOffline,
  onChangeRegion,
}: SettingsScreenProps) {
  const [gpsMessage, setGpsMessage] = useState('');

  const selectedState =
    regionsKB.states.find((s) => s.name === region.stateName) ?? regionsKB.states[0];

  const handleStateChange = (stateName: string) => {
    const next = regionsKB.states.find((s) => s.name === stateName) ?? regionsKB.states[0];
    onChangeRegion({
      stateName: next.name,
      stateCode: next.code,
      districtName: next.districts[0].name,
    });
  };

  const handleGpsRefresh = () => {
    if (!navigator.geolocation) {
      setGpsMessage('GPS unavailable — pick state & district manually.');
      return;
    }
    setGpsMessage('Checking GPS location...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nearest = findNearestDistrict(regionsKB, pos.coords.latitude, pos.coords.longitude);
        if (nearest) {
          onChangeRegion(nearest);
          setGpsMessage(`Matched nearest district: ${nearest.districtName}, ${nearest.stateCode}`);
        } else {
          setGpsMessage('Could not match district — pick manually.');
        }
      },
      () => setGpsMessage('Location denied — pick state & district manually.'),
      { timeout: 6000 },
    );
  };

  return (
    <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg pb-24">
      <h1 className="font-headline text-headline-lg text-on-surface">Settings &amp; Storage</h1>

      {/* Farm Region */}
      <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-md text-on-surface">Farm Region</h2>
          <button
            type="button"
            onClick={handleGpsRefresh}
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-surface-container border border-outline-variant text-primary font-label text-label-md hover:bg-primary-container"
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
            GPS Refresh
          </button>
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">State</span>
            <select
              value={region.stateName}
              onChange={(e) => handleStateChange(e.target.value)}
              className="rounded-sm border border-outline-variant bg-surface px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
            >
              {regionsKB.states.map((s) => (
                <option key={s.name} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">District</span>
            <select
              value={region.districtName}
              onChange={(e) =>
                onChangeRegion({
                  stateName: selectedState.name,
                  stateCode: selectedState.code,
                  districtName: e.target.value,
                })
              }
              className="rounded-sm border border-outline-variant bg-surface px-gutter-sm py-gutter-sm font-body text-body-md text-on-surface"
            >
              {selectedState.districts.map((d) => (
                <option key={d.name} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {gpsMessage && (
          <p className="font-body text-body-sm text-on-surface-variant">{gpsMessage}</p>
        )}
      </section>

      {/* Offline Model Pack Status */}
      <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Offline AI Models</h2>
          <span className="font-mono text-mono-sm text-primary tabular-nums">15.8 MB Total</span>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">Disease &amp; Pest (71 classes)</span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">8.0 MB FP16</span>
          </div>
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">Nutrients (11 classes, 4 crops)</span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">7.8 MB FP16</span>
          </div>
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">Local Knowledge Base</span>
            <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">{regionsKB.version}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">Weights Status</span>
            <span className="font-label text-label-sm text-primary">
              {modelReadyOffline ? 'Loaded locally' : 'Awaiting push'}
            </span>
          </div>
        </div>
      </section>

      {/* Browser Storage Persistence Status */}
      <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Device Storage</h2>
          <span
            className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
              storagePersisted
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            {storagePersisted ? 'Persistent' : 'Standard'}
          </span>
        </div>
        <p className="font-mono text-mono-sm text-on-surface-variant">
          navigator.storage.persist() = {String(storagePersisted)}
        </p>
        <p className="font-body text-body-sm text-on-surface-variant">
          Last KB sync: {formatShortDate(lastSyncedIso)}
        </p>
      </section>

      {/* Clear Data Warning */}
      <div
        role="alert"
        className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-error-container border border-error text-on-error-container"
      >
        <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
        <span className="font-body text-body-sm">
          Clearing browser site data while offline permanently deletes unsynced scans. Sync before clearing.
        </span>
      </div>
    </main>
  );
}
