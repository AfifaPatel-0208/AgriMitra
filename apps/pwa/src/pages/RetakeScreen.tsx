import { useState } from 'react';
import { ArrowLeft, Camera, CloudOff, Focus, Hand, HelpCircle, Sparkles, Sun } from 'lucide-react';
import { matchOfflineSymptoms } from '../advisory/lookup';
import { LeafThumb } from '../components/LeafThumb';
import { localizeCrop, localizeDiagnosis, localizeTreatment } from '../i18n/advisoryContent';
import { useLang } from '../i18n/translations';
import type { ScanRecord, TreatmentEntry, TreatmentsKB } from '../types';

interface RetakeScreenProps {
  scan: ScanRecord;
  treatmentsKB: TreatmentsKB;
  isOnline: boolean;
  onBack: () => void;
  onRetake: (crop?: string) => void;
  onSelectMatch: (entry: TreatmentEntry) => void;
  onOpenTopGuess?: () => void;
  onAskAi: () => void;
}

const SYMPTOMS = [
  {
    id: 'brown_spots_yellow_rings',
    hi: 'पीले किनारे वाले भूरे या काले धब्बे',
    en: 'Brown or black spots with yellow rings',
  },
  {
    id: 'white_powder',
    hi: 'पत्ती के ऊपर या नीचे सफ़ेद पाउडर जैसा जमाव',
    en: 'White powdery coating on upper/lower leaf',
  },
  {
    id: 'yellowing_edges',
    hi: 'पत्ती के किनारे पीले पड़ना या झुलसना',
    en: 'Yellowing leaf edges or scorched tips',
  },
  {
    id: 'tiny_insects',
    hi: 'पत्ती के नीचे छोटे कीट या जाला',
    en: 'Tiny insects or webbing under leaf',
  },
];

const QUICK_RETRY_CROPS = ['Tomato', 'Potato', 'Mango', 'Grape', 'Cotton', 'Corn', 'Apple', 'Pepper'];

export function RetakeScreen({
  scan,
  treatmentsKB,
  isOnline,
  onBack,
  onRetake,
  onSelectMatch,
  onOpenTopGuess,
  onAskAi,
}: RetakeScreenProps) {
  const { lang } = useLang();
  const isHi = lang === 'hi';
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
            aria-label={isHi ? 'स्कैनर पर वापस जाएँ' : 'Back to Scanner'}
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-headline text-headline-md text-on-surface">
            {isHi ? 'अस्पष्ट स्कैन' : 'Unclear Scan'}
          </h1>
        </div>
        <span className="font-label text-label-sm px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container">
          {isHi ? 'कम स्पष्टता' : 'Low clarity'}
        </span>
      </header>

      <main className="flex-1 px-page-margin py-gutter-lg flex flex-col gap-gutter-lg safe-pb">
        {/* Honest Abstention Banner */}
        <section className="bg-warning-container border border-harvest-gold rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-start gap-gutter-md">
            <HelpCircle className="w-6 h-6 text-on-warning-container shrink-0" aria-hidden="true" />
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-lg text-on-warning-container">
                {isHi ? 'पक्की पहचान के लिए फ़ोटो स्पष्ट नहीं' : 'Not confident enough to diagnose'}
              </h2>
              <p className="font-body text-body-md text-on-warning-container">
                {isHi
                  ? 'फ़सल चुनकर दोबारा स्कैन करें या दिन की साफ़ रोशनी में एक पत्ती की फ़ोटो लें। हम अस्पष्ट फ़ोटो पर गलत इलाज नहीं सुझाते।'
                  : 'Try selecting your crop below and re-scanning, or retake a clearer photo in daylight. We avoid guessing treatments on unclear images.'}
              </p>
            </div>
          </div>
          <LeafThumb
            cropKey="unclear"
            imageDataUrl={scan.imageDataUrl}
            alt="Unclear leaf photo"
            className="w-full h-36 rounded-sm border-harvest-gold"
          />

          {/* Quick Crop Retry Chips (dramatically boosts accuracy on outdoor photos) */}
          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-sm text-on-warning-container">
              {isHi ? 'सही फ़सल चुनकर दोबारा स्कैन करें (बेहतर परिणाम):' : 'Select your crop & rescan (much more accurate):'}
            </span>
            <div className="flex flex-wrap gap-gutter-xs">
              {QUICK_RETRY_CROPS.map((crop) => (
                <button
                  key={crop}
                  type="button"
                  onClick={() => onRetake(crop)}
                  className="inline-flex items-center min-h-[32px] px-gutter-sm py-1 rounded-full bg-surface border border-harvest-gold text-on-surface font-label text-label-sm hover:bg-primary hover:text-on-primary transition-colors"
                >
                  {localizeCrop(crop, lang)}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Closest Offline Match (when model had a real non-Unknown candidate) */}
        {scan.topGuess && onOpenTopGuess && (
          <section className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-start gap-gutter-sm min-w-0">
              <Sparkles className="w-5 h-5 text-primary shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-label text-label-sm text-on-surface-variant">
                  {isHi ? 'सबसे नज़दीकी ऑफ़लाइन अनुमान' : 'Closest offline match'}
                </span>
                <span className="font-title text-title-md text-on-surface truncate">
                  {localizeCrop(scan.topGuess.crop, lang)} — {localizeDiagnosis(scan.topGuess.diagnosis, lang)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenTopGuess}
              className="shrink-0 min-h-[36px] px-gutter-md rounded-full bg-primary text-on-primary font-label text-label-sm"
            >
              {isHi ? 'देखें' : 'View'}
            </button>
          </section>
        )}

        {/* Practical Retake Tips */}
        <section className="bg-surface border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <h3 className="font-title text-title-md text-on-surface">
            {isHi ? 'साफ़ स्कैन के लिए सुझाव' : 'How to get a clear scan'}
          </h3>
          <ul className="flex flex-col gap-gutter-sm">
            <li className="flex items-center gap-gutter-sm">
              <Focus className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                {isHi ? '15–20 सेमी दूर से एक पत्ती फ़्रेम में भरें' : 'Fill frame with one single leaf, 15–20 cm away'}
              </span>
            </li>
            <li className="flex items-center gap-gutter-sm">
              <Sun className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                {isHi ? 'धूप पीछे रखें ताकि पत्ती पर छाया न पड़े' : 'Keep sun behind you so leaf is not shadowed'}
              </span>
            </li>
            <li className="flex items-center gap-gutter-sm">
              <Hand className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
              <span className="font-body text-body-md text-on-surface">
                {isHi ? 'हाथ स्थिर रखें या पत्ती को सादे काग़ज़ पर रखें' : 'Hold steady or place leaf on plain palm/paper'}
              </span>
            </li>
          </ul>
          <button
            type="button"
            onClick={() => onRetake('Auto')}
            className="mt-gutter-xs w-full inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-lg rounded-full bg-primary text-on-primary hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span className="font-label text-label-lg">{isHi ? 'दोबारा फ़ोटो लें' : 'Retake Photo'}</span>
          </button>
        </section>

        {/* Interactive Offline Symptom Checklist */}
        <section className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-on-surface">
              {isHi ? 'ऑफ़लाइन लक्षण जाँच' : 'Offline Symptom Check'}
            </h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              {isHi
                ? 'बिना इंटरनेट संभावित कारण जानने के लिए दिखने वाले लक्षण चुनें:'
                : 'Select visible signs to narrow likely causes without internet:'}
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
                <span className="font-body text-body-md text-on-surface">{isHi ? s.hi : s.en}</span>
              </label>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setShowMatches(true)}
            className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg rounded-full bg-surface border border-outline-variant text-primary hover:bg-primary-container"
          >
            <span className="font-label text-label-lg tabular-nums">
              {isHi ? `स्थानीय मिलान देखें (${matches.length})` : `Check Local Matches (${matches.length})`}
            </span>
          </button>

          {showMatches && matches.length > 0 && (
            <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
              {matches.map((entry) => {
                const loc = localizeTreatment(entry, lang);
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onSelectMatch(entry)}
                    className="w-full text-left p-gutter-md rounded-sm bg-surface border border-outline-variant hover:bg-surface-container flex flex-col gap-0.5"
                  >
                    <span className="font-title text-title-md text-on-surface">
                      {loc.crop} — {loc.disease}
                    </span>
                    <span className="font-body text-body-sm text-on-surface-variant">{loc.category}</span>
                  </button>
                );
              })}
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
            <span>
              {isHi
                ? `AI सहायक से पूछें (${isOnline ? 'ऑनलाइन' : 'केवल ऑनलाइन'})`
                : `Ask AI Assistant (${isOnline ? 'Online' : 'Online only'})`}
            </span>
          </button>
          {!isOnline && (
            <p className="font-body text-body-sm text-on-surface-variant text-center">
              {isHi
                ? 'सवाल पूछने के लिए मोबाइल डेटा या Wi-Fi से जुड़ें।'
                : 'Connect to mobile data or Wi-Fi to ask follow-up questions.'}
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
