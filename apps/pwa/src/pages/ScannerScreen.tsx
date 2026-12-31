import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Camera, Image as ImageIcon, Sun, Wifi, WifiOff, Zap, ZapOff } from 'lucide-react';
import { LeafThumb } from '../components/LeafThumb';
import { localizeCrop } from '../i18n/advisoryContent';
import { useLang } from '../i18n/translations';
import type { CropThumbKey } from '../types';

interface ScannerScreenProps {
  initialCrop: string;
  isOnline: boolean;
  onBack: () => void;
  onCapture: (opts: { selectedCrop: string; imageDataUrl?: string; simulateUnclear?: boolean }) => Promise<void> | void;
}

const CROP_OPTIONS = ['Auto', 'Tomato', 'Mango', 'Grape', 'Cotton', 'Potato', 'Maize', 'Apple', 'Pepper', 'Banana', 'Rice', 'Lettuce'];

export function ScannerScreen({ initialCrop, isOnline, onBack, onCapture }: ScannerScreenProps) {
  const { lang, t } = useLang();
  const [selectedCrop, setSelectedCrop] = useState(initialCrop || 'Auto');
  const [flashOn, setFlashOn] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [uploadedPreview, setUploadedPreview] = useState<string | undefined>();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    setSelectedCrop(initialCrop || 'Auto');
  }, [initialCrop]);

  useEffect(() => {
    let mounted = true;
    async function startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!mounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setCameraActive(true);
        }
      } catch {
        // Permission denied or desktop without camera — fall back cleanly to preview / gallery upload
        setCameraActive(false);
      }
    }
    startCamera();
    return () => {
      mounted = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  const captureFromVideoOrPreview = async (simulateUnclear = false) => {
    if (analyzing) return;
    setAnalyzing(true);
    try {
      if (uploadedPreview && !simulateUnclear) {
        await onCapture({ selectedCrop, imageDataUrl: uploadedPreview, simulateUnclear: false });
        return;
      }
      if (cameraActive && videoRef.current && videoRef.current.videoWidth > 0) {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = 640;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
          await onCapture({ selectedCrop, imageDataUrl: dataUrl, simulateUnclear });
          return;
        }
      }
      await onCapture({ selectedCrop, simulateUnclear });
    } finally {
      setAnalyzing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setUploadedPreview(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const previewKey: CropThumbKey =
    selectedCrop === 'Mango'
      ? 'mango'
      : selectedCrop === 'Banana'
        ? 'banana'
        : selectedCrop === 'Rice' || selectedCrop === 'Maize'
          ? 'rice'
          : selectedCrop === 'Grape'
            ? 'grape'
            : selectedCrop === 'Cotton'
              ? 'cotton'
              : 'tomato';

  return (
    <div className="min-h-screen flex flex-col justify-between bg-surface">
      {/* Contextual Header */}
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
          <h1 className="font-headline text-headline-md text-on-surface">{t.scanLeafCta}</h1>
        </div>

        <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-full bg-surface-container border border-outline-variant">
          {isOnline ? (
            <Wifi className="w-4 h-4 text-primary" aria-hidden="true" />
          ) : (
            <WifiOff className="w-4 h-4 text-primary" aria-hidden="true" />
          )}
          <span className="font-label text-label-sm text-on-primary-container">
            {isOnline ? t.ready : t.offline}
          </span>
        </div>
      </header>

      <main className="flex-1 px-page-margin lg:px-0 py-gutter-md grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
        {/* Live Viewfinder — Left column on desktop */}
        <section className="lg:col-span-7 relative w-full aspect-[4/5] max-h-[420px] lg:max-h-[540px] rounded-xl overflow-hidden border-2 border-primary bg-surface-container shadow-sm flex items-center justify-center order-2 lg:order-1">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover ${cameraActive && !uploadedPreview ? 'block' : 'hidden'}`}
          />

          {uploadedPreview ? (
            <img
              src={uploadedPreview}
              alt="Selected leaf preview"
              className="w-full h-full object-cover"
            />
          ) : (
            !cameraActive && (
              <div className="w-full h-full flex flex-col items-center justify-center gap-gutter-sm p-gutter-lg">
                <LeafThumb
                  cropKey={previewKey}
                  alt={`${selectedCrop} viewfinder specimen`}
                  className="w-52 h-52 lg:w-64 lg:h-64 rounded-lg shadow-sm"
                />
                <span className="font-body text-body-sm text-on-surface-variant text-center max-w-xs">
                  {t.uploadTip}
                </span>
              </div>
            )
          )}

          {/* Crisp Corner Framing Brackets */}
          <div className="absolute inset-6 pointer-events-none flex flex-col justify-between">
            <div className="flex justify-between">
              <div className="w-8 h-8 border-t-4 border-l-4 border-sunlit-yellow rounded-tl-sm" />
              <div className="w-8 h-8 border-t-4 border-r-4 border-sunlit-yellow rounded-tr-sm" />
            </div>
            <div className="flex justify-between">
              <div className="w-8 h-8 border-b-4 border-l-4 border-sunlit-yellow rounded-bl-sm" />
              <div className="w-8 h-8 border-b-4 border-r-4 border-sunlit-yellow rounded-br-sm" />
            </div>
          </div>

          {/* High-contrast solid daylight tip strip */}
          <div className="absolute bottom-3 left-3 right-3 bg-surface border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex items-center gap-gutter-sm">
            <Sun className="w-[18px] h-[18px] text-primary shrink-0" aria-hidden="true" />
            <span className="font-label text-label-md text-on-surface">
              {analyzing ? t.scanningLeaf : t.daylightTip}
            </span>
          </div>
          {analyzing && (
            <div className="absolute inset-0 bg-[#131d07]/50 backdrop-blur-[2px] flex items-center justify-center">
              <div className="bg-surface px-gutter-lg py-gutter-md rounded-full shadow-lg flex items-center gap-gutter-sm">
                <span className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                <span className="font-label text-label-md text-on-surface">{t.scanningLeaf}</span>
              </div>
            </div>
          )}
        </section>

        {/* Controls Panel — Right column on desktop */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg order-1 lg:order-2">
          {/* Optional Crop Selector */}
          <section className="flex flex-col gap-gutter-sm lg:bg-surface lg:border lg:border-outline-variant lg:rounded-lg lg:p-gutter-lg">
            <span className="font-label text-label-md text-on-surface">
              {t.selectCropOptional}
            </span>
            <div className="flex items-center lg:flex-wrap gap-gutter-xs overflow-x-auto lg:overflow-visible pb-1">
              {CROP_OPTIONS.map((crop) => {
                const active = selectedCrop === crop;
                return (
                  <button
                    key={crop}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedCrop(crop)}
                    className={`shrink-0 min-h-[36px] px-gutter-md py-gutter-xs rounded-full font-label text-label-md transition-colors duration-state-change ease-state-change ${
                      active
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface border border-outline-variant text-on-surface hover:bg-surface-container-low'
                    }`}
                  >
                    {crop === 'Auto' ? t.autoDetect : localizeCrop(crop, lang)}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Camera Controls */}
          <footer className="py-gutter-xs flex items-center justify-around lg:bg-surface lg:border lg:border-outline-variant lg:rounded-lg lg:p-gutter-lg safe-pb">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload from gallery"
              className="flex flex-col items-center gap-gutter-xs min-w-[64px] py-gutter-xs rounded-md hover:bg-surface-container-low text-on-surface"
            >
              <span className="w-11 h-11 rounded-full border border-outline-variant bg-surface flex items-center justify-center">
                <ImageIcon className="w-[22px] h-[22px]" aria-hidden="true" />
              </span>
              <span className="font-label text-label-sm text-on-surface-variant">{t.gallery}</span>
            </button>

            <button
              type="button"
              disabled={analyzing}
              onClick={() => captureFromVideoOrPreview(false)}
              aria-label="Capture leaf photo"
              className="w-20 h-20 rounded-full bg-surface border-4 border-primary flex items-center justify-center hover:bg-surface-container-low active:scale-95 transition-transform duration-state-change ease-state-change disabled:opacity-60"
            >
              <span className="w-14 h-14 rounded-full bg-primary flex items-center justify-center text-on-primary">
                <Camera className="w-7 h-7" aria-hidden="true" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setFlashOn((f) => !f)}
              aria-label="Toggle flash"
              aria-pressed={flashOn}
              className="flex flex-col items-center gap-gutter-xs min-w-[64px] py-gutter-xs rounded-md hover:bg-surface-container-low text-on-surface"
            >
              <span
                className={`w-11 h-11 rounded-full border flex items-center justify-center ${
                  flashOn
                    ? 'bg-warning-container border-harvest-gold text-on-warning-container'
                    : 'border-outline-variant bg-surface text-on-surface'
                }`}
              >
                {flashOn ? <Zap className="w-[22px] h-[22px]" aria-hidden="true" /> : <ZapOff className="w-[22px] h-[22px]" aria-hidden="true" />}
              </span>
              <span className="font-label text-label-sm text-on-surface-variant">
                {flashOn ? t.flashOn : t.flashOff}
              </span>
            </button>
          </footer>
        </div>
      </main>
    </div>
  );
}
