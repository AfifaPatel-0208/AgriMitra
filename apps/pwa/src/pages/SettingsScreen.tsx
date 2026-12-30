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
      setGpsMessage('Location is unavailable on this browser — pick state & district manually.');
      return;
    }
    setGpsMessage('Detecting your location...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        const nearest = findNearestDistrict(regionsKB, latitude, longitude);

        // If online, try high-precision reverse-geocoding (locality / village / neighbourhood)
        if (navigator.onLine) {
          try {
            const res = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&zoom=16`,
            );
            if (res.ok) {
              const data = (await res.json()) as {
                address?: {
                  neighbourhood?: string;
                  suburb?: string;
                  village?: string;
                  town?: string;
                  state_district?: string;
                  county?: string;
                  city?: string;
                  state?: string;
                };
              };
              const addr = data.address;
              const locality = addr?.village || addr?.neighbourhood || addr?.suburb || addr?.town;
              const detectedCity = (addr?.state_district || addr?.county || addr?.city || '')
                .replace(/\s+District$/i, '')
                .trim();
              const detectedState = addr?.state;
              if ((locality || detectedCity) && detectedState) {
                const stateMatch = regionsKB.states.find(
                  (s) => s.name.toLowerCase() === detectedState.toLowerCase(),
                );
                const stateCode = stateMatch?.code ?? nearest?.stateCode ?? detectedState.slice(0, 2).toUpperCase();
                const displayDistrict =
                  locality && detectedCity && locality.toLowerCase() !== detectedCity.toLowerCase()
                    ? `${locality}, ${detectedCity}`
                    : locality || detectedCity;
                const accuracyM = Math.round(pos.coords.accuracy);
                onChangeRegion({
                  stateName: stateMatch?.name ?? detectedState,
                  stateCode,
                  districtName: displayDistrict,
                });
                setGpsMessage(`Location set to ${displayDistrict}, ${stateCode} (±${accuracyM} m)`);
                return;
              }
            }
          } catch {
            // Fall through cleanly to offline Haversine match
          }
        }

        if (nearest) {
          onChangeRegion({
            stateName: nearest.stateName,
            stateCode: nearest.stateCode,
            districtName: nearest.districtName,
          });
          setGpsMessage(
            `Nearest advisory region: ${nearest.districtName}, ${nearest.stateCode} (~${nearest.distanceKm} km away)`,
          );
        } else {
          setGpsMessage('Could not match a district — please pick manually.');
        }
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setGpsMessage('Location permission blocked — allow it in browser settings or pick manually.');
        } else if (err.code === err.TIMEOUT) {
          setGpsMessage('Location timed out — try again or pick state & district manually.');
        } else {
          setGpsMessage('Location unavailable on this device — pick state & district manually.');
        }
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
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
              {!selectedState.districts.some((d) => d.name === region.districtName) && (
                <option value={region.districtName}>{region.districtName}</option>
              )}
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

      {/* Offline Advisory Pack Status */}
      <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Offline Advisory</h2>
          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
            {modelReadyOffline ? 'Ready' : 'Available'}
          </span>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">Disease &amp; Pest Detection</span>
            <span className="font-label text-label-sm text-primary">Enabled</span>
          </div>
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">Nutrient Deficiency Check</span>
            <span className="font-label text-label-sm text-primary">Enabled</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">Last Updated</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {formatShortDate(lastSyncedIso)}
            </span>
          </div>
        </div>
      </section>

      {/* Device Storage Status */}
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
            {storagePersisted ? 'Protected' : 'Standard'}
          </span>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          Your saved scans stay on this device until you reconnect to sync.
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
