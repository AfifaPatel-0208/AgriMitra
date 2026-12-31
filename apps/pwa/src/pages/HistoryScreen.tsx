import { useState } from 'react';
import { CheckCircle2, ChevronRight, Clock, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatShortDate } from '../advisory/lookup';
import { LeafThumb } from '../components/LeafThumb';
import { localizeCrop, localizeDiagnosis } from '../i18n/advisoryContent';
import { useLang } from '../i18n/translations';
import type { ScanRecord } from '../types';

interface HistoryScreenProps {
  scans: ScanRecord[];
  syncing: boolean;
  syncNote: string;
  onSyncNow: () => void;
  onOpenScan: (scan: ScanRecord) => void;
}

type FilterKey = 'all' | 'pending' | 'synced';

export function HistoryScreen({ scans, syncing, syncNote, onSyncNow, onOpenScan }: HistoryScreenProps) {
  const { lang } = useLang();
  const [filter, setFilter] = useState<FilterKey>('all');

  const pendingCount = scans.filter((s) => s.syncStatus === 'pending').length;
  const syncedCount = scans.filter((s) => s.syncStatus === 'synced').length;
  const filtered =
    filter === 'all' ? scans : scans.filter((s) => s.syncStatus === filter);

  return (
    <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg pb-24">
      <div className="flex items-center justify-between gap-gutter-sm">
        <h1 className="font-headline text-headline-lg text-on-surface">Scan History</h1>
        <button
          type="button"
          disabled={syncing}
          onClick={onSyncNow}
          className="inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md py-gutter-xs rounded-full bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green disabled:opacity-70"
        >
          <RefreshCw className={`w-[18px] h-[18px] ${syncing ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span className="font-label text-label-md">{syncing ? 'Syncing' : 'Sync now'}</span>
        </button>
      </div>

      {syncNote && (
        <div className="px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline-variant font-label text-label-md text-on-primary-container">
          {syncNote}
        </div>
      )}

      {/* Storage Persistence Reassurance */}
      <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-surface-container-low border border-outline-variant">
        <div className="flex items-center gap-gutter-sm">
          <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
          <span className="font-body text-body-sm text-on-surface">
            Saved on this device
          </span>
        </div>
        <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
          {scans.length} {scans.length === 1 ? 'scan' : 'scans'}
        </span>
      </div>

      {/* Filter Chips */}
      <div className="flex items-center gap-gutter-sm">
        {(
          [
            { key: 'all', label: `All (${scans.length})` },
            { key: 'pending', label: `Pending (${pendingCount})` },
            { key: 'synced', label: `Synced (${syncedCount})` },
          ] as Array<{ key: FilterKey; label: string }>
        ).map(({ key, label }) => {
          const active = filter === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(key)}
              className={`min-h-[36px] px-gutter-md py-gutter-xs rounded-full font-label text-label-md tabular-nums ${
                active
                  ? 'bg-primary text-on-primary'
                  : 'bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Chronological Scan Log */}
      <section className="flex flex-col gap-gutter-md">
        {filtered.length === 0 ? (
          <div className="p-gutter-xl rounded-md bg-surface-container-low border border-outline-variant text-center font-body text-body-md text-on-surface-variant">
            No scans match this filter yet.
          </div>
        ) : (
          filtered.map((scan) => (
            <button
              key={scan.id}
              type="button"
              onClick={() => onOpenScan(scan)}
              className="w-full text-left bg-surface border border-outline-variant rounded-md p-gutter-md flex items-center gap-gutter-md hover:bg-surface-container-low transition-colors duration-state-change ease-state-change"
            >
              <LeafThumb
                cropKey={scan.thumbKey}
                imageDataUrl={scan.imageDataUrl}
                alt={`${scan.crop} ${scan.diagnosis}`}
              />
              <div className="flex-1 min-w-0 flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-on-surface truncate">
                  {localizeCrop(scan.crop, lang)} — {localizeDiagnosis(scan.diagnosis, lang)}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  {formatShortDate(scan.createdAt)} • {Math.round(scan.confidence * 100)}% match
                </p>
                {scan.syncStatus === 'pending' ? (
                  <span className="inline-flex self-start items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    Pending sync
                  </span>
                ) : (
                  <span className="inline-flex self-start items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Synced
                  </span>
                )}
              </div>
              <ChevronRight className="w-5 h-5 text-on-surface-variant shrink-0" aria-hidden="true" />
            </button>
          ))
        )}
      </section>
    </main>
  );
}
