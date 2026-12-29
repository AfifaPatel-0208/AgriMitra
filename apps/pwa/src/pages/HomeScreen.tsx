import { AlertTriangle, Camera, ChevronRight, CloudOff, ShieldCheck } from 'lucide-react';
import { formatShortDate } from '../advisory/lookup';
import { LeafThumb } from '../components/LeafThumb';
import type { RegionalAlert, RouteId, ScanRecord } from '../types';

interface HomeScreenProps {
  pendingCount: number;
  recentScan?: ScanRecord;
  topAlert?: RegionalAlert;
  districtName: string;
  modelReadyOffline: boolean;
  onScan: (presetCrop?: string) => void;
  onOpenScan: (scan: ScanRecord) => void;
  onNavigate: (route: RouteId) => void;
}

const TIER_1_CROPS = ['Tomato', 'Mango', 'Grape', 'Cotton', 'Potato', 'Rice'];

export function HomeScreen({
  pendingCount,
  recentScan,
  topAlert,
  districtName,
  modelReadyOffline,
  onScan,
  onOpenScan,
  onNavigate,
}: HomeScreenProps) {
  return (
    <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg pb-24">
      {/* Offline-Ready Status Strip */}
      <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline-variant">
        <div className="flex items-center gap-gutter-sm">
          <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
          <span className="font-label text-label-md text-on-primary-container">
            {modelReadyOffline ? 'Models ready offline' : 'Preview mode (awaiting weights)'}
          </span>
        </div>
        <span className="font-mono text-mono-sm text-on-primary-container tabular-nums">15.8 MB</span>
      </div>

      {/* Primary Scan Leaf Action Card */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-display text-display-lg-mobile text-on-surface">Check crop leaf in seconds</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Works in the field with zero mobile data. Instant treatment &amp; soil care plan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onScan('Auto')}
          className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-xl py-gutter-md rounded-full bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary transition-colors duration-state-change ease-state-change"
        >
          <Camera className="w-[22px] h-[22px]" aria-hidden="true" />
          <span className="font-label text-label-lg">Scan Leaf</span>
        </button>
      </section>

      {/* Pending Sync Queue Banner */}
      {pendingCount > 0 && (
        <div
          role="alert"
          className="flex items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-warning-container border border-harvest-gold text-on-warning-container"
        >
          <div className="flex items-center gap-gutter-sm">
            <CloudOff className="w-5 h-5 text-on-warning-container shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md tabular-nums">
              {pendingCount} {pendingCount === 1 ? 'scan' : 'scans'} pending sync
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="font-label text-label-md underline text-on-warning-container shrink-0"
          >
            Queue
          </button>
        </div>
      )}

      {/* Tier-1 Crop Quick Chips */}
      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">Quick crop scan</h2>
          <span className="font-body text-body-sm text-on-surface-variant">Tier-1 offline</span>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          {TIER_1_CROPS.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => onScan(crop)}
              className="inline-flex items-center justify-center min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-md">{crop}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Scan Snippet */}
      {recentScan && (
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">Recent scan</h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="font-label text-label-md text-primary"
            >
              See all
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpenScan(recentScan)}
            className="w-full text-left bg-surface border border-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
          >
            <LeafThumb
              cropKey={recentScan.thumbKey}
              imageDataUrl={recentScan.imageDataUrl}
              alt={`${recentScan.crop} leaf scan`}
            />
            <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface truncate">
                {recentScan.crop} — {recentScan.diagnosis}
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                {formatShortDate(recentScan.createdAt)} • Saved on device
              </p>
              <span
                className={`inline-flex self-start items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                  recentScan.syncStatus === 'pending'
                    ? 'bg-warning-container text-on-warning-container'
                    : 'bg-success-container text-on-success-container'
                }`}
              >
                {recentScan.syncStatus === 'pending' ? 'Pending sync' : 'Synced'}
              </span>
            </div>
            <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0" aria-hidden="true" />
          </button>
        </section>
      )}

      {/* Top Regional Alert Preview */}
      {topAlert && (
        <section className="flex flex-col gap-gutter-sm">
          <div className="flex items-center justify-between">
            <h2 className="font-title text-title-md text-on-surface">{districtName} district alert</h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="font-label text-label-md text-primary"
            >
              All alerts
            </button>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className={`w-full text-left rounded-md p-gutter-md flex items-start gap-gutter-md border ${
              topAlert.severity === 'high'
                ? 'bg-error-container border-error text-on-error-container'
                : 'bg-warning-container border-harvest-gold text-on-warning-container'
            }`}
          >
            <AlertTriangle
              className={`w-[22px] h-[22px] shrink-0 mt-0.5 ${
                topAlert.severity === 'high' ? 'text-error' : 'text-on-warning-container'
              }`}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md">{topAlert.title}</h3>
              <p className="font-body text-body-sm">
                {topAlert.blocks}. {topAlert.message}
              </p>
            </div>
          </button>
        </section>
      )}
    </main>
  );
}
