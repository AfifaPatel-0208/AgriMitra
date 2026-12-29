import type { CropThumbKey } from '../types';

interface LeafThumbProps {
  cropKey: CropThumbKey;
  imageDataUrl?: string;
  alt: string;
  className?: string;
}

const SPECIMEN_IMAGES: Partial<Record<CropThumbKey, string>> = {
  tomato: '/images/leaf-tomato.jpg',
  mango: '/images/leaf-mango.jpg',
  grape: '/images/leaf-grape.jpg',
  cotton: '/images/leaf-cotton.jpg',
  banana: '/images/leaf-banana.jpg',
};

/**
 * Displays a farmer's real captured/uploaded leaf photo when available,
 * photorealistic offline crop specimens for supported demo crops,
 * or a crisp botanical SVG fallback for unclear/other entries.
 */
export function LeafThumb({ cropKey, imageDataUrl, alt, className = 'w-16 h-16 rounded-sm' }: LeafThumbProps) {
  const src = imageDataUrl ?? SPECIMEN_IMAGES[cropKey];
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        className={`${className} object-cover border border-outline-variant/70 shrink-0`}
      />
    );
  }

  const palette: Record<CropThumbKey, { bg: string; leaf: string; vein: string; spot: string; accent?: string }> = {
    tomato: { bg: '#EEF3E3', leaf: '#587529', vein: '#8CAF46', spot: '#4A2E14', accent: '#E6B84C' },
    mango: { bg: '#F4F2E3', leaf: '#4B671C', vein: '#7D9E3A', spot: '#2F1F12', accent: '#9B7634' },
    banana: { bg: '#FFF7DF', leaf: '#71951E', vein: '#B7CE58', spot: '#7A541E', accent: '#EDDA5E' },
    rice: { bg: '#EEF3E3', leaf: '#628228', vein: '#9AB84F', spot: '#5D4622', accent: '#D8C16E' },
    grape: { bg: '#F2F5E8', leaf: '#5E7C29', vein: '#92B04B', spot: '#DCD9C4', accent: '#EDDA5E' },
    cotton: { bg: '#F6F4E8', leaf: '#587529', vein: '#8FA84E', spot: '#6D4B16', accent: '#F4BE38' },
    unclear: { bg: '#E0E4D5', leaf: '#74796C', vein: '#9AA092', spot: '#43483D', accent: '#B8BCAC' },
  };
  const c = palette[cropKey] ?? palette.tomato;

  return (
    <div
      className={`${className} border border-outline-variant shrink-0 overflow-hidden flex items-center justify-center`}
      style={{ backgroundColor: c.bg }}
      role="img"
      aria-label={alt}
    >
      <svg viewBox="0 0 80 80" className="w-full h-full" fill="none">
        {cropKey === 'unclear' ? (
          <>
            <path d="M12 66C24 44 38 26 56 14C62 34 52 56 26 68L12 66Z" fill={c.leaf} opacity="0.55" />
            <path d="M30 72C42 46 58 30 72 24C74 44 62 62 36 74L30 72Z" fill="#43483D" opacity="0.5" />
            <rect x="0" y="0" width="80" height="80" fill="#181D14" opacity="0.08" />
          </>
        ) : (
          <>
            <path
              d="M19 63C17 39 33 17 61 16C62 43 44 62 19 63Z"
              fill={c.leaf}
            />
            <path d="M14 68L22 60" stroke="#4B5D22" strokeWidth="3" strokeLinecap="round" />
            <path d="M21 61C34 45 45 33 58 19" stroke={c.vein} strokeWidth="2" strokeLinecap="round" />
            <path d="M32 49L26 40M39 41L33 32M47 32L42 25" stroke={c.vein} strokeWidth="1.2" strokeLinecap="round" />
            <path d="M35 46L44 50M43 38L52 41" stroke={c.vein} strokeWidth="1.2" strokeLinecap="round" />
            {cropKey === 'tomato' && (
              <>
                <circle cx="34" cy="39" r="5.5" fill={c.accent} opacity="0.9" />
                <circle cx="34" cy="39" r="3.4" fill={c.spot} />
                <circle cx="48" cy="43" r="4" fill={c.accent} opacity="0.9" />
                <circle cx="48" cy="43" r="2.2" fill={c.spot} />
              </>
            )}
            {cropKey === 'mango' && (
              <>
                <ellipse cx="42" cy="31" rx="5.5" ry="3.2" transform="rotate(-24 42 31)" fill={c.spot} />
                <circle cx="33" cy="48" r="3" fill={c.spot} />
                <circle cx="51" cy="36" r="2.2" fill={c.accent} />
              </>
            )}
            {cropKey === 'banana' && (
              <>
                <path d="M51 18C59 25 62 35 58 46L52 43C55 34 53 26 47 21L51 18Z" fill={c.accent} />
                <path d="M55 24C59 29 60 36 57 43" stroke={c.spot} strokeWidth="2.5" strokeLinecap="round" />
              </>
            )}
            {cropKey === 'rice' && (
              <>
                <ellipse cx="38" cy="36" rx="7" ry="2.6" transform="rotate(-38 38 36)" fill={c.accent} />
                <ellipse cx="38" cy="36" rx="4.5" ry="1.4" transform="rotate(-38 38 36)" fill={c.spot} />
              </>
            )}
            {cropKey === 'grape' && (
              <>
                <circle cx="36" cy="35" r="4.5" fill={c.spot} opacity="0.9" />
                <circle cx="46" cy="45" r="3.8" fill={c.spot} opacity="0.85" />
              </>
            )}
            {cropKey === 'cotton' && (
              <>
                <circle cx="37" cy="40" r="2.4" fill={c.accent} />
                <circle cx="43" cy="34" r="2" fill={c.spot} />
                <circle cx="47" cy="42" r="2.2" fill={c.accent} />
              </>
            )}
          </>
        )}
      </svg>
    </div>
  );
}
