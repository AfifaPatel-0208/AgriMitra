import { formatShortDate } from '../advisory/lookup';
import type { RegionalAlert } from '../types';

interface AlertsScreenProps {
  districtName: string;
  alerts: RegionalAlert[];
  kbVersion: string;
  lastSyncedIso: string;
}

export function AlertsScreen({ districtName, alerts, kbVersion, lastSyncedIso }: AlertsScreenProps) {
  return (
    <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg pb-24">
      <div className="flex flex-col gap-gutter-xs">
        <h1 className="font-headline text-headline-lg text-on-surface">Regional Alerts</h1>
        <p className="font-body text-body-md text-on-surface-variant">
          Active crop advisories for {districtName} &amp; neighbouring blocks.
        </p>
      </div>

      {/* KB Patch Version & Last Synced Meta */}
      <div className="flex items-center justify-between px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline-variant">
        <span className="font-mono text-mono-sm text-on-primary-container">KB Patch {kbVersion}</span>
        <span className="font-body text-body-sm text-on-primary-container tabular-nums">
          Synced {formatShortDate(lastSyncedIso)}
        </span>
      </div>

      {/* District Outbreak Cards */}
      <section className="flex flex-col gap-gutter-md">
        {alerts.map((alert) => {
          const cardClass =
            alert.severity === 'high'
              ? 'bg-surface border-error'
              : alert.severity === 'watch'
                ? 'bg-surface border-harvest-gold'
                : 'bg-surface-container-low border-outline-variant';
          const badgeClass =
            alert.severity === 'high'
              ? 'bg-error text-on-error'
              : alert.severity === 'watch'
                ? 'bg-warning-container text-on-warning-container'
                : 'bg-success-container text-on-success-container';
          const badgeText =
            alert.severity === 'high'
              ? 'High Risk'
              : alert.severity === 'watch'
                ? 'Watch'
                : 'Seasonal Tip';

          return (
            <article key={alert.id} className={`border rounded-md p-gutter-lg flex flex-col gap-gutter-sm ${cardClass}`}>
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className={`inline-flex items-center px-gutter-sm py-0.5 rounded-full font-label text-label-sm ${badgeClass}`}>
                  {badgeText}
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">{alert.blocks}</span>
              </div>
              <h2 className="font-title text-title-lg text-on-surface">{alert.title}</h2>
              <p className="font-body text-body-md text-on-surface-variant">{alert.message}</p>
            </article>
          );
        })}
      </section>
    </main>
  );
}
