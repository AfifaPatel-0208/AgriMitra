import { AlertTriangle, Camera, ChevronRight, CloudOff, ShieldCheck } from 'lucide-react';
import { formatShortDate } from '../advisory/lookup';
import { LeafThumb } from '../components/LeafThumb';
import { localizeCrop, localizeDiagnosis } from '../i18n/advisoryContent';
import { useLang } from '../i18n/translations';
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

const TIER_1_CROPS = ['Mango', 'Tomato', 'Grape', 'Cotton', 'Potato', 'Corn'];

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
  const { lang, t } = useLang();
  return (
    <main className="flex-1 px-page-margin lg:px-0 py-gutter-lg flex flex-col gap-gutter-lg pb-24 lg:pb-8">
      {/* Offline-Ready Status Strip */}
      <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-full bg-surface-container border border-outline-variant/70">
        <div className="flex items-center gap-gutter-sm">
          <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
          <span className="font-label text-label-md text-on-primary-container">
            {modelReadyOffline ? t.offlineReady : t.offlineReady}
          </span>
        </div>
        <span className="w-2.5 h-2.5 rounded-full bg-success" aria-hidden="true" />
      </div>

      {/* Primary Scan Leaf Hero Card with Farm Photo */}
      <section className="relative rounded-xl overflow-hidden shadow-md border border-outline-variant/60 min-h-[220px] lg:min-h-[280px] flex flex-col justify-end">
        <img
          src="/images/hero-field.jpg"
          alt="Sunlit green crop field at morning"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#131d07]/90 via-[#18250a]/60 to-[#18250a]/20" />
        <div className="relative p-gutter-lg lg:p-gutter-xl flex flex-col lg:flex-row lg:items-end lg:justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs max-w-xl">
            <span className="inline-flex self-start items-center px-gutter-sm py-0.5 rounded-full bg-white/20 backdrop-blur-sm text-white font-label text-label-sm">
              {t.zeroInternet}
            </span>
            <h1 className="font-display text-display-lg-mobile lg:text-display-lg text-white drop-shadow-sm">
              {t.heroTitle}
            </h1>
            <p className="font-body text-body-md lg:text-body-lg text-white/90">
              {t.heroSubtitle}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onScan('Auto')}
            className="w-full lg:w-auto lg:min-w-[200px] inline-flex items-center justify-center gap-gutter-sm min-h-[52px] px-gutter-xl py-gutter-md rounded-full bg-harvest-gold text-on-harvest-gold hover:bg-sunlit-yellow shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white transition-colors duration-state-change ease-state-change shrink-0"
          >
            <Camera className="w-[22px] h-[22px]" aria-hidden="true" />
            <span className="font-label text-label-lg">{t.scanLeafCta}</span>
          </button>
        </div>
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
              {pendingCount} {pendingCount === 1 ? t.pendingSyncOne : t.pendingSyncMany}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className="font-label text-label-md underline text-on-warning-container shrink-0"
          >
            {t.queueBtn}
          </button>
        </div>
      )}

      {/* Tier-1 Crop Quick Chips */}
      <section className="flex flex-col gap-gutter-sm">
        <div className="flex items-center justify-between">
          <h2 className="font-title text-title-md text-on-surface">{t.quickCropScan}</h2>
        </div>
        <div className="flex flex-wrap gap-gutter-sm">
          {TIER_1_CROPS.map((crop) => (
            <button
              key={crop}
              type="button"
              onClick={() => onScan(crop)}
              className="inline-flex items-center justify-center min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
            >
              <span className="font-label text-label-md">{localizeCrop(crop, lang)}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Scan & District Alert — 2-column on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-lg">
        {/* Recent Scan Snippet */}
        {recentScan && (
          <section className="flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between">
              <h2 className="font-title text-title-md text-on-surface">{t.recentScan}</h2>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="font-label text-label-md text-primary"
              >
                {t.seeAll}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onOpenScan(recentScan)}
              className="w-full h-full text-left bg-surface border border-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:bg-surface-container-low shadow-sm transition-colors duration-state-change ease-state-change"
            >
              <LeafThumb
                cropKey={recentScan.thumbKey}
                imageDataUrl={recentScan.imageDataUrl}
                alt={`${recentScan.crop} leaf scan`}
              />
              <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-md text-on-surface truncate">
                  {localizeCrop(recentScan.crop, lang)} — {localizeDiagnosis(recentScan.diagnosis, lang)}
                </h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {formatShortDate(recentScan.createdAt)} • {t.savedOnDevice}
                </p>
                <span
                  className={`inline-flex self-start items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${
                    recentScan.syncStatus === 'pending'
                      ? 'bg-warning-container text-on-warning-container'
                      : 'bg-success-container text-on-success-container'
                  }`}
                >
                  {recentScan.syncStatus === 'pending' ? t.pendingSyncBadge : t.syncedBadge}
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
              <h2 className="font-title text-title-md text-on-surface">{districtName} {t.districtAlertSuffix}</h2>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="font-label text-label-md text-primary"
              >
                {t.allAlerts}
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className={`w-full h-full text-left rounded-md p-gutter-md flex items-start gap-gutter-md border shadow-sm ${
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
      </div>
    </main>
  );
}
