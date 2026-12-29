import { useState } from 'react';
import { ArrowLeft, Camera, CloudOff, Focus, Hand, HelpCircle, Sun } from 'lucide-react';
import { matchOfflineSymptoms } from '../advisory/lookup';
import { LeafThumb } from '../components/LeafThumb';
import type { ScanRecord, TreatmentEntry, TreatmentsKB } from '../types';

interface RetakeScreenProps {
  scan: ScanRecord;
  treatmentsKB: TreatmentsKB;
  isOnline: boolean;
  onBack: () => void;
  onRetake: () => void;
  onSelectMatch: (entry: TreatmentEntry) => void;
  onAskAi: () => void;
}

const SYMPTOMS = [
  { id: 'brown_spots_yellow_rings', label: 'Brown or black spots with yellow rings' },
  { id: 'white_powder', label: 'White powdery coating on upper/lower leaf' },
  { id: 'yellowing_edges', label: 'Yellowing leaf edges or scorched tips' },
  { id: 'tiny_insects', label: 'Tiny insects or webbing under leaf' },
];

export function RetakeScreen({
  scan,
  treatmentsKB,
  isOnline,
  onBack,
  onRetake,
  onSelectMatch,
  onAskAi,
}: RetakeScreenProps) {
  const [checked, setChecked] = useState<string[]>(['brown_spots_yellow_rings']);
  const [showMatches, setShowMatches] = useState(false);

  const toggle = (id: string) => {
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    setShowMatches(false);
  };

  const matches = matchOfflineSymptoms(treatmentsKB, checked);

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface">
      <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Scanner"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-headline text-headline-md text-on-surface">Unclear Scan</h1>
        </div>
        <span className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container tabular-nums">
          Conf {scan.confidence.toFixed(2)}
        </span>
      </header>

      <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg safe-pb">
        {/* Honest Abstention Banner */}
        <section className="bg-warning-container border border-harvest-gold rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start gap-gutter-md">
            <HelpCircle className="w-6 h-6 text-on-warning-container shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-on-warning-container">
                Not confident enough to diagnose
              </h2>
              <p className="font-body text-body-md text-on-warning-container">
                Confidence is below 0.60 or crop is unsupported. We will not guess a chemical treatment.
              </p>
            </div>
          </div>
          <LeafThumb
            cropKey="unclear"
            imageDataUrl={scan.imageDataUrl}
            alt="Shadowed unclear leaf photo"
            className="w-full h-32 rounded-sm border-harvest-gold"
          />
        </section>

        {/* Practical Retake Tips */}
        <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md text-on-surface">How to get a clear scan</h3>
          <ul className="flex flex-col gap-gutter-sm">
            <li className="flex items-center gap-gutter-sm">
              <Focus className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                Fill frame with one single leaf, 15–20 cm away
              </span>
            </li>
            <li className="flex items-center gap-gutter-sm">
              <Sun className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                Keep sun behind you so leaf is not shadowed
              </span>
            </li>
            <li className="flex items-center gap-gutter-sm">
              <Hand className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                Hold steady or place leaf on plain palm/paper
              </span>
            </li>
          </ul>
          <button
            type="button"
            onClick={onRetake}
            className="mt-gutter-xs w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-full bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-lg">Retake Photo</span>
          </button>
        </section>

        {/* Interactive Offline Symptom Checklist */}
        <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-on-surface">Offline Symptom Check</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Select visible signs to narrow likely causes without internet:
            </p>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {SYMPTOMS.map((s) => (
              <label
                key={s.id}
                className="flex items-center gap-gutter-md p-gutter-sm rounded-sm bg-surface border border-outline-variant cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={checked.includes(s.id)}
                  onChange={() => toggle(s.id)}
                  className="w-5 h-5 rounded accent-primary"
                />
                <span className="font-body text-body-md text-on-surface">{s.label}</span>
              </label>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowMatches(true)}
            className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg rounded-full bg-surface border border-outline-variant text-primary hover:bg-primary-container"
          >
            <span className="font-label text-label-lg tabular-nums">
              Check Local Matches ({matches.length})
            </span>
          </button>

          {showMatches && matches.length > 0 && (
            <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
              {matches.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => onSelectMatch(entry)}
                  className="w-full text-left p-gutter-md rounded-sm bg-surface border border-outline-variant hover:bg-surface-container flex flex-col gap-0.5"
                >
                  <span className="font-title text-title-md text-on-surface">
                    {entry.crop} — {entry.disease}
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">{entry.category}</span>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Online-Only AI Escalation */}
        <section className="border-t border-outline-variant pt-gutter-md pb-gutter-md flex flex-col gap-gutter-xs">
          <button
            type="button"
            disabled={!isOnline}
            onClick={onAskAi}
            className={`w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-full font-label text-label-lg ${
              isOnline
                ? 'bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green'
                : 'bg-surface-container-high text-on-surface-variant cursor-not-allowed'
            }`}
          >
            <CloudOff className="w-5 h-5" aria-hidden="true" />
            <span>Ask AI Assistant ({isOnline ? 'Online' : 'Online only'})</span>
          </button>
          {!isOnline && (
            <p className="font-body text-body-sm text-on-surface-variant text-center">
              Connect to mobile data or Wi-Fi to ask follow-up questions.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
