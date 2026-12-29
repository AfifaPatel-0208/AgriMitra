import { useState } from 'react';
import { ArrowLeft, BookmarkCheck, FlaskConical, Leaf, MapPin, MessageSquare, Share2, Shield, ShieldCheck, Sprout } from 'lucide-react';
import { LeafThumb } from '../components/LeafThumb';
import type { ScanRecord, TreatmentEntry } from '../types';

interface AdvisoryScreenProps {
  scan: ScanRecord;
  treatment: TreatmentEntry;
  isOnline: boolean;
  onBack: () => void;
  onAskAi: () => void;
}

type TabKey = 'organic' | 'chemical' | 'prevention';

export function AdvisoryScreen({ scan, treatment, isOnline, onBack, onAskAi }: AdvisoryScreenProps) {
  const [tab, setTab] = useState<TabKey>('organic');
  const [sharedNote, setSharedNote] = useState('');

  const activePanel = treatment[tab];

  const handleShare = async () => {
    const text = `AgriMitra Advisory: ${scan.crop} — ${scan.diagnosis} (${Math.round(
      scan.confidence * 100,
    )}% conf). ${activePanel.title}: ${activePanel.instruction}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `AgriMitra: ${scan.crop}`, text });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setSharedNote('Copied advisory summary');
      setTimeout(() => setSharedNote(''), 2000);
    } catch {
      setSharedNote('Saved offline in History');
      setTimeout(() => setSharedNote(''), 2000);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Home"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-headline text-headline-md text-on-surface">Advisory Plan</h1>
        </div>
        <button
          type="button"
          onClick={handleShare}
          aria-label="Share advisory"
          className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
        >
          <Share2 className="w-5 h-5" aria-hidden="true" />
        </button>
      </header>

      <main className="flex-1 px-page-margin lg:px-0 py-gutter-lg grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start safe-pb">
        {sharedNote && (
          <div className="lg:col-span-12 px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline-variant font-label text-label-md text-on-primary-container text-center">
            {sharedNote}
          </div>
        )}

        {/* Left Column: Diagnosis Summary & Nutrient Note */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          {/* Diagnosis Summary Card */}
          <section className="bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm flex flex-col">
            <div className="relative h-52 lg:h-64 w-full bg-surface-container flex items-center justify-center">
              <LeafThumb
                cropKey={scan.thumbKey}
                imageDataUrl={scan.imageDataUrl}
                alt={`${scan.crop} ${scan.diagnosis}`}
                className="w-full h-full rounded-none border-0"
              />
              <div
                className={`absolute top-3 left-3 px-gutter-md py-1 rounded-full font-label text-label-sm shadow-sm tabular-nums ${
                  scan.confidence >= 0.75
                    ? 'bg-success text-on-success'
                    : 'bg-harvest-gold text-on-harvest-gold'
                }`}
              >
                {Math.round(scan.confidence * 100)}% confident • {scan.inferenceSource === 'tfjs-offline' ? 'Offline AI' : 'Preview'}
              </div>
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-lg text-on-surface">
                  {scan.crop} — {scan.diagnosis}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {treatment.scientificName} • {treatment.category}
                </p>
              </div>
              <p className="font-body text-body-md text-on-surface">{treatment.summary}</p>
            </div>
          </section>

          {/* Secondary Nutrient Note */}
          {scan.nutrientNote && (
            <section className="bg-tertiary-container border border-harvest-gold rounded-md p-gutter-md flex items-start gap-gutter-md">
              <Leaf className="w-5 h-5 text-on-tertiary-container shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-md text-on-tertiary-container">
                  Secondary Nutrient Note: {scan.nutrientNote.deficiency}
                </h3>
                <p className="font-body text-body-sm text-on-tertiary-container">{scan.nutrientNote.detail}</p>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Treatments, Soil Care & Actions */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-lg">
          {/* Verified Local KB Trust Cue */}
          <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-md bg-surface-container border border-outline-variant">
            <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md text-on-primary-container">
              Verified local KB — never LLM-invented
            </span>
          </div>

          {/* Curated Dosage Tabs */}
          <section className="flex flex-col gap-gutter-md">
            <div
              role="tablist"
              aria-label="Treatment options"
              className="grid grid-cols-3 gap-gutter-xs p-gutter-xs rounded-md bg-surface-container border border-outline-variant"
            >
              {([
                { key: 'organic', label: 'Organic', Icon: Sprout },
                { key: 'chemical', label: 'Chemical', Icon: FlaskConical },
                { key: 'prevention', label: 'Prevention', Icon: Shield },
              ] as const).map(({ key, label, Icon }) => {
                const active = tab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTab(key)}
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md transition-colors duration-state-change ease-state-change ${
                      active
                        ? 'bg-primary text-on-primary shadow-sm'
                        : 'text-on-surface-variant hover:bg-surface-container-low'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div
              role="tabpanel"
              className="p-gutter-lg rounded-md bg-surface border border-outline-variant shadow-sm flex flex-col gap-gutter-sm"
            >
              <h3 className="font-title text-title-md text-on-surface">{activePanel.title}</h3>
              <p className="font-body text-body-md text-on-surface">{activePanel.instruction}</p>
              <p className="font-mono text-mono-sm text-on-surface-variant">{activePanel.meta}</p>
            </div>
          </section>

          {/* Soil Care & Region Match */}
          <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-title text-title-md text-on-surface">Soil Care</h3>
              <p className="font-body text-body-md text-on-surface-variant">{treatment.soilCare}</p>
            </div>
            <div className="border-t border-outline-variant pt-gutter-sm flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <MapPin className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
                <span className="font-body text-body-sm text-on-surface">
                  {scan.regionLabel} • {treatment.seasonTag}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-primary">Saved</span>
            </div>
          </section>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-gutter-sm pb-gutter-md">
            <div className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-full bg-surface-container border border-outline-variant text-primary">
              <BookmarkCheck className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="font-label text-label-md">Saved offline</span>
            </div>
            <button
              type="button"
              onClick={onAskAi}
              className={`inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-full font-label text-label-md transition-colors duration-state-change ease-state-change ${
                isOnline
                  ? 'bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green'
                  : 'bg-surface-container-high text-on-surface-variant'
              }`}
            >
              <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
              <span>{isOnline ? 'Ask AI (Online)' : 'AI (Offline)'}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
