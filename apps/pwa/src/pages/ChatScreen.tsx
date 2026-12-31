import { useState } from 'react';
import { ArrowLeft, Send, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import { LeafThumb } from '../components/LeafThumb';
import { LANGUAGE_OPTIONS, useLang } from '../i18n/translations';
import type { ScanRecord, TreatmentEntry } from '../types';

const API_BASE = ((import.meta.env.VITE_API_URL as string | undefined) || '').replace(/\/$/, '');

interface ChatScreenProps {
  scan: ScanRecord;
  treatment: TreatmentEntry;
  isOnline: boolean;
  onBack: () => void;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  ref?: string;
}

export function ChatScreen({ scan, treatment, isOnline, onBack }: ChatScreenProps) {
  const { lang } = useLang();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'm1',
      role: 'user',
      text: `It rained lightly this morning. Should I spray for ${scan.diagnosis} now or wait?`,
    },
    {
      id: 'm2',
      role: 'assistant',
      text: `Wait until the leaves are completely dry, ideally around 4:30–5:30 PM today. Wet foliage washes off spray before it sticks.`,
      ref: `Dosage ref: Local KB • ${treatment.organic.title}`,
    },
    {
      id: 'm3',
      role: 'user',
      text: 'Can I mix Trichoderma with chemical fungicide in the same tank?',
    },
    {
      id: 'm4',
      role: 'assistant',
      text: 'Never mix Trichoderma with chemical fungicides—keep at least a 5-day gap if you switch from organic to chemical spray.',
    },
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = input.trim();
    if (!q || !isOnline || sending) return;
    setInput('');
    setSending(true);
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);

    try {
      const langName = LANGUAGE_OPTIONS.find((l) => l.code === lang)?.englishName ?? 'English';
      const res = await fetch(`${API_BASE}/api/gemini-fallback`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: `${q} (Please reply simply in ${langName}.)`,
          crop: scan.crop,
          diagnosis: scan.diagnosis,
          regionLabel: scan.regionLabel,
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { detail?: string };
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text:
              errData.detail ||
              `Could not connect right now. Your saved treatment plan for ${scan.crop} — ${scan.diagnosis} is still available offline.`,
            ref: `Local KB • ${treatment.chemical.title}`,
          },
        ]);
        return;
      }
      const data = (await res.json()) as { answer: string; model?: string };
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          ref: `AgriMitra Assistant`,
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: `Could not connect right now. Your saved treatment plan for ${scan.crop} — ${scan.diagnosis} is still available offline.`,
          ref: `Dosage ref: Local KB • ${treatment.chemical.title}`,
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface">
      <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to Advisory"
            className="inline-flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>
          <h1 className="font-headline text-headline-md text-on-surface">AI Follow-Up</h1>
        </div>

        <span
          className={`inline-flex items-center gap-1 px-gutter-md py-gutter-xs rounded-full font-label text-label-sm ${
            isOnline
              ? 'bg-success-container text-on-success-container'
              : 'bg-warning-container text-on-warning-container'
          }`}
        >
          {isOnline ? <Wifi className="w-4 h-4" aria-hidden="true" /> : <WifiOff className="w-4 h-4" aria-hidden="true" />}
          {isOnline ? 'Online' : 'Offline'}
        </span>
      </header>

      <main className="flex-1 px-page-margin py-gutter-md flex flex-col gap-gutter-md justify-between">
        <div className="flex flex-col gap-gutter-md">
          {/* Active Scan Context Strip */}
          <div className="flex items-center gap-gutter-md p-gutter-sm rounded-md bg-surface-container-low border border-outline-variant">
            <LeafThumb
              cropKey={scan.thumbKey}
              imageDataUrl={scan.imageDataUrl}
              alt="Active scan"
              className="w-12 h-12 rounded-sm"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-title text-title-md text-on-surface truncate">
                {scan.crop} — {scan.diagnosis}
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {scan.regionLabel} • AgriMitra Assistant
              </span>
            </div>
          </div>

          {/* Safeguard Notice */}
          <div className="flex items-start gap-gutter-sm p-gutter-md rounded-md bg-surface-container border border-outline-variant">
            <ShieldCheck className="w-[18px] h-[18px] text-primary shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-body text-body-sm text-on-primary-container">
              Chemical dosages come strictly from the verified local knowledge base. Offline mode disables this chat and keeps your saved KB plan.
            </p>
          </div>

          {/* Messages */}
          <div className="flex flex-col gap-gutter-md pb-4">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div
                  key={m.id}
                  className="self-end max-w-[85%] bg-primary text-on-primary rounded-md px-gutter-md py-gutter-sm"
                >
                  <p className="font-body text-body-md">{m.text}</p>
                </div>
              ) : (
                <div
                  key={m.id}
                  className="self-start max-w-[90%] bg-surface-container-low border border-outline-variant text-on-surface rounded-md px-gutter-md py-gutter-sm flex flex-col gap-gutter-xs"
                >
                  <p className="font-body text-body-md">{m.text}</p>
                  {m.ref && (
                    <p className="font-mono text-mono-sm text-on-surface-variant">{m.ref}</p>
                  )}
                </div>
              ),
            )}
          </div>
        </div>

        {/* Bottom Input Bar */}
        <form
          onSubmit={handleSubmit}
          className="sticky bottom-0 bg-surface border-t border-outline-variant pt-gutter-md pb-gutter-sm safe-pb flex items-center gap-gutter-sm"
        >
          <input
            type="text"
            value={input}
            disabled={!isOnline || sending}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              !isOnline
                ? 'Reconnect to ask follow-up questions'
                : sending
                  ? 'Asking AgriMitra AI…'
                  : 'Ask about timing, weather, or soil...'
            }
            className="flex-1 min-h-[44px] rounded-full border border-outline-variant bg-surface px-gutter-lg font-body text-body-md text-on-surface focus:outline-none focus:border-primary disabled:bg-surface-container-high disabled:text-on-surface-variant"
          />
          <button
            type="submit"
            disabled={!isOnline || !input.trim() || sending}
            aria-label="Send question"
            className="w-11 h-11 rounded-full bg-primary text-on-primary flex items-center justify-center shrink-0 hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green disabled:bg-surface-container-high disabled:text-on-surface-variant"
          >
            <Send className="w-5 h-5" aria-hidden="true" />
          </button>
        </form>
      </main>
    </div>
  );
}
