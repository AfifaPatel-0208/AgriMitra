import { useState } from 'react';
import { AlertTriangle, Languages, LocateFixed } from 'lucide-react';
import { findNearestDistrict, formatShortDate } from '../advisory/lookup';
import { LANGUAGE_OPTIONS, useLang } from '../i18n/translations';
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
  const { lang, setLang, t } = useLang();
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
    <main className="flex-1 px-page-margin lg:px-0 py-gutter-lg flex flex-col gap-gutter-lg pb-24 lg:pb-8">
      <h1 className="font-headline text-headline-lg text-on-surface">{t.settingsTitle}</h1>

      {/* Language Switcher */}
      <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Languages className="w-5 h-5 text-primary shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-title text-title-md text-on-surface">{t.languageTitle}</h2>
              <p className="font-body text-body-sm text-on-surface-variant">{t.languageHint}</p>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-gutter-sm">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = lang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                aria-pressed={active}
                onClick={() => setLang(opt.code)}
                className={`min-h-[48px] px-gutter-sm py-gutter-xs rounded-lg font-label text-label-md transition-colors flex flex-col items-center justify-center ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container'
                }`}
              >
                <span className="font-bold">{opt.nativeName}</span>
                {opt.code !== 'en' && (
                  <span
                    className={`text-[10px] leading-tight ${
                      active ? 'text-on-primary/80' : 'text-on-surface-variant'
                    }`}
                  >
                    {opt.englishName}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Farm Region */}
      <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between gap-gutter-sm">
          <h2 className="font-title text-title-md text-on-surface">{t.farmRegion}</h2>
          <button
            type="button"
            onClick={handleGpsRefresh}
            className="inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full bg-surface-container border border-outline-variant text-primary font-label text-label-md hover:bg-primary-container"
          >
            <LocateFixed className="w-4 h-4" aria-hidden="true" />
            {t.gpsRefresh}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-surface-variant">{t.stateLabel}</span>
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
            <span className="font-label text-label-sm text-on-surface-variant">{t.districtLabel}</span>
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
          <h2 className="font-title text-title-md text-on-surface">{t.offlineAdvisory}</h2>
          <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
            {modelReadyOffline ? t.statusReady : t.statusAvailable}
          </span>
        </div>
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">{t.diseasePestDetection}</span>
            <span className="font-label text-label-sm text-primary">{t.enabled}</span>
          </div>
          <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
            <span className="font-body text-body-md text-on-surface">{t.nutrientCheck}</span>
            <span className="font-label text-label-sm text-primary">{t.enabled}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="font-body text-body-md text-on-surface">{t.lastUpdated}</span>
            <span className="font-body text-body-sm text-on-surface-variant">
              {formatShortDate(lastSyncedIso)}
            </span>
          </div>
        </div>
      </section>

      {/* Device Storage Status */}
      <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">{t.deviceStorage}</h2>
          <span
            className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
              storagePersisted
                ? 'bg-success-container text-on-success-container'
                : 'bg-warning-container text-on-warning-container'
            }`}
          >
            {storagePersisted ? t.storageProtected : t.storageStandard}
          </span>
        </div>
        <p className="font-body text-body-sm text-on-surface-variant">
          {t.storageNote}
        </p>
      </section>

      {/* Clear Data Warning */}
      <div
        role="alert"
        className="flex items-start gap-gutter-md p-gutter-md rounded-md bg-error-container border border-error text-on-error-container"
      >
        <AlertTriangle className="w-5 h-5 text-error shrink-0 mt-0.5" aria-hidden="true" />
        <span className="font-body text-body-sm">
          {t.clearDataWarning}
        </span>
      </div>
    </main>
  );
}
