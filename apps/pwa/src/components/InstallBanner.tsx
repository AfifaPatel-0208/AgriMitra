import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DISMISS_KEY = 'agrimitra-install-dismissed';

export function InstallBanner() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // Don't show if already running as an installed PWA or previously dismissed this session
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (isStandalone || sessionStorage.getItem(DISMISS_KEY) === '1') {
      return;
    }

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setPromptEvent(e as BeforeInstallPromptEvent);
      setVisible(true);
    };

    const onAppInstalled = () => {
      setPromptEvent(null);
      setVisible(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    // iOS Safari fallback (does not fire beforeinstallprompt)
    const isIos = /iphone|ipad|ipod/i.test(window.navigator.userAgent);
    if (isIos) {
      setShowIosTip(true);
      setVisible(true);
    }

    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  if (!visible) return null;

  const handleInstall = async () => {
    if (!promptEvent) return;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      setVisible(false);
    }
    setPromptEvent(null);
  };

  const handleDismiss = () => {
    sessionStorage.setItem(DISMISS_KEY, '1');
    setVisible(false);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 lg:left-auto lg:right-6 lg:max-w-sm z-30 bg-surface border border-primary/40 shadow-xl rounded-xl p-gutter-md flex items-center gap-gutter-md"
    >
      <div className="w-10 h-10 rounded-full bg-surface-container flex items-center justify-center shrink-0">
        <Download className="w-5 h-5 text-primary" aria-hidden="true" />
      </div>

      <div className="flex-1 min-w-0">
        <p className="font-title text-title-md text-on-surface leading-tight">
          Add to Home Screen
        </p>
        <p className="font-body text-body-sm text-on-surface-variant">
          {showIosTip
            ? 'Tap Share, then "Add to Home Screen" for offline use.'
            : 'Install AgriMitra for quick offline access.'}
        </p>
      </div>

      {!showIosTip && promptEvent && (
        <button
          type="button"
          onClick={handleInstall}
          className="shrink-0 min-h-[36px] px-gutter-md rounded-full bg-primary text-on-primary font-label text-label-md hover:bg-fresh-leaf-green hover:text-on-fresh-leaf-green transition-colors"
        >
          Install
        </button>
      )}

      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Dismiss install prompt"
        className="w-8 h-8 rounded-full flex items-center justify-center text-on-surface-variant hover:bg-surface-container shrink-0"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
}
