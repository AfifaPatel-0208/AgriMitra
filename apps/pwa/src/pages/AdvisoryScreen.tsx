import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookmarkCheck, FlaskConical, Leaf, MapPin, MessageSquare, Share2, Shield, ShieldCheck, Sprout, Volume2, VolumeX } from 'lucide-react';
import { LeafThumb } from '../components/LeafThumb';
import { localizeCrop, localizeDiagnosis, localizeNutrientNote, localizeTreatment } from '../i18n/advisoryContent';
import { getSpeechLocale, useLang } from '../i18n/translations';
import type { ScanRecord, TreatmentEntry } from '../types';

interface AdvisoryScreenProps {
  scan: ScanRecord;
  treatment: TreatmentEntry;
  isOnline: boolean;
  onBack: () => void;
  onAskAi: () => void;
}

type TabKey = 'organic' | 'chemical' | 'prevention';

function pickBestVoice(locale: string, lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const targetLocale = locale.toLowerCase();
  const targetLang = lang.toLowerCase();

  // Prefer on-device local voices first for instant, zero-latency offline playback
  return (
    voices.find((v) => v.localService && v.lang.toLowerCase() === targetLocale) ||
    voices.find((v) => v.localService && v.lang.toLowerCase().startsWith(targetLang)) ||
    voices.find((v) => v.lang.toLowerCase() === targetLocale) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(targetLang))
  );
}

export function AdvisoryScreen({ scan, treatment, isOnline, onBack, onAskAi }: AdvisoryScreenProps) {
  const { lang, t } = useLang();
  const [tab, setTab] = useState<TabKey>('organic');
  const [sharedNote, setSharedNote] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const startTimerRef = useRef<number | null>(null);

  const localTreatment = useMemo(() => localizeTreatment(treatment, lang), [treatment, lang]);
  const displayCrop = useMemo(() => localizeCrop(scan.crop, lang), [scan.crop, lang]);
  const displayDiagnosis = useMemo(() => localizeDiagnosis(scan.diagnosis, lang), [scan.diagnosis, lang]);
  const localNutrientNote = useMemo(
    () => (scan.nutrientNote ? localizeNutrientNote(scan.nutrientNote, lang) : undefined),
    [scan.nutrientNote, lang],
  );
  const activePanel = localTreatment[tab];

  const speechChunks = useMemo(() => {
    const chunks = [
      `${displayCrop} — ${displayDiagnosis}. ${Math.round(scan.confidence * 100)}% ${t.matchSuffix}.`,
      localTreatment.summary,
      `${activePanel.title}: ${activePanel.instruction}`,
      `${t.soilCare}: ${localTreatment.soilCare}`,
    ];
    if (localNutrientNote) {
      chunks.push(`${t.secondaryNutrientPrefix}: ${localNutrientNote.deficiency}. ${localNutrientNote.detail}`);
    }
    return chunks.filter(Boolean);
  }, [displayCrop, displayDiagnosis, scan.confidence, localTreatment, activePanel, localNutrientNote, t]);

  const stopSpeech = useCallback(() => {
    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
      }
    }
    setSpeaking(false);
  }, []);

  const speakAdvisory = useCallback(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;

    if (startTimerRef.current !== null) {
      window.clearTimeout(startTimerRef.current);
      startTimerRef.current = null;
    }

    const hadActive = synth.speaking || synth.pending;
    if (hadActive) synth.cancel();

    const enqueue = () => {
      const locale = getSpeechLocale(lang);
      const voice = pickBestVoice(locale, lang);

      // Queue short chunks so the title/diagnosis starts speaking immediately
      speechChunks.forEach((chunk, idx) => {
        const utterance = new SpeechSynthesisUtterance(chunk);
        utterance.lang = locale;
        utterance.rate = 1.0;
        if (voice) utterance.voice = voice;

        if (idx === 0) {
          utterance.onstart = () => setSpeaking(true);
        }
        if (idx === speechChunks.length - 1) {
          utterance.onend = () => setSpeaking(false);
        }
        utterance.onerror = () => setSpeaking(false);
        synth.speak(utterance);
      });
    };

    // Only pause briefly if we had to cancel an in-flight utterance (Chrome/Android cancel-speak bug)
    if (hadActive) {
      startTimerRef.current = window.setTimeout(enqueue, 40);
    } else {
      enqueue();
    }
  }, [lang, speechChunks]);

  const speakRef = useRef(speakAdvisory);
  speakRef.current = speakAdvisory;

  // Trigger automatically ONCE when opening a scan or switching language (never on unrelated re-renders)
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      // Pre-warm voices list
      window.speechSynthesis.getVoices();
    }
    speakRef.current();
    return () => stopSpeech();
  }, [scan.id, lang, stopSpeech]);

  const handleShare = async () => {
    const lines = [
      `AgriMitra — ${displayCrop} (${displayDiagnosis})`,
      `${t.matchSuffix}: ${Math.round(scan.confidence * 100)}% • ${scan.regionLabel}`,
      '',
      `${localTreatment.scientificName}`,
      `${localTreatment.summary}`,
      '',
      `${activePanel.title}: ${activePanel.instruction}`,
      `${t.soilCare}: ${localTreatment.soilCare}`,
    ];
    if (localNutrientNote) {
      lines.push(`${t.secondaryNutrientPrefix}: ${localNutrientNote.deficiency} — ${localNutrientNote.detail}`);
    }
    const text = lines.join('\n');
    if (navigator.share) {
      try {
        await navigator.share({ title: `AgriMitra: ${displayCrop}`, text });
        return;
      } catch {
        // user cancelled
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      setSharedNote(lang === 'hi' ? 'सलाह कॉपी हो गई' : 'Copied advisory summary');
      setTimeout(() => setSharedNote(''), 2000);
    } catch {
      setSharedNote(lang === 'hi' ? 'इतिहास में ऑफ़लाइन सहेजा गया' : 'Saved offline in History');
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
          <h1 className="font-headline text-headline-md text-on-surface">{t.advisoryPlan}</h1>
        </div>
        <div className="flex items-center gap-gutter-xs">
          <button
            type="button"
            onClick={speaking ? stopSpeech : speakAdvisory}
            aria-label={speaking ? 'Stop voice readout' : 'Read advisory aloud'}
            className={`inline-flex items-center justify-center w-10 h-10 rounded-full border transition-colors ${
              speaking
                ? 'bg-primary border-primary text-on-primary'
                : 'bg-surface border-outline-variant text-on-surface hover:bg-surface-container-low'
            }`}
          >
            {speaking ? <VolumeX className="w-5 h-5" aria-hidden="true" /> : <Volume2 className="w-5 h-5" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={handleShare}
            aria-label="Share advisory"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <Share2 className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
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
                {Math.round(scan.confidence * 100)}% {t.matchSuffix}
              </div>
            </div>
            <div className="p-gutter-lg flex flex-col gap-gutter-sm">
              <div>
                <h2 className="font-headline text-headline-lg text-on-surface">
                  {displayCrop} — {displayDiagnosis}
                </h2>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {localTreatment.scientificName} • {localTreatment.category}
                </p>
              </div>
              <p className="font-body text-body-md text-on-surface">{localTreatment.summary}</p>
            </div>
          </section>

          {/* Secondary Nutrient Note */}
          {localNutrientNote && (
            <section className="bg-tertiary-container border border-harvest-gold rounded-md p-gutter-md flex items-start gap-gutter-md">
              <Leaf className="w-5 h-5 text-on-tertiary-container shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-gutter-xs">
                <h3 className="font-title text-title-md text-on-tertiary-container">
                  {t.secondaryNutrientPrefix}: {localNutrientNote.deficiency}
                </h3>
                <p className="font-body text-body-sm text-on-tertiary-container">{localNutrientNote.detail}</p>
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
              {t.verifiedGuidance}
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
                { key: 'organic', label: t.tabOrganic, Icon: Sprout },
                { key: 'chemical', label: t.tabChemical, Icon: FlaskConical },
                { key: 'prevention', label: t.tabPrevention, Icon: Shield },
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
              <h3 className="font-title text-title-md text-on-surface">{t.soilCare}</h3>
              <p className="font-body text-body-md text-on-surface-variant">{localTreatment.soilCare}</p>
            </div>
            <div className="border-t border-outline-variant pt-gutter-sm flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-xs">
                <MapPin className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
                <span className="font-body text-body-sm text-on-surface">
                  {scan.regionLabel} • {localTreatment.seasonTag}
                </span>
              </div>
              <span className="font-mono text-mono-sm text-primary">{t.savedShort}</span>
            </div>
          </section>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-gutter-sm pb-gutter-md">
            <div className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] px-gutter-md rounded-full bg-surface-container border border-outline-variant text-primary">
              <BookmarkCheck className="w-[18px] h-[18px]" aria-hidden="true" />
              <span className="font-label text-label-md">{t.savedOffline}</span>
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
              <span>{isOnline ? t.askAiOnline : t.askAiOffline}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
