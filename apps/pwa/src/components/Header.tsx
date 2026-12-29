import { MapPin } from 'lucide-react';
import { AgriMitraLogo } from './AgriMitraLogo';

interface HeaderProps {
  regionShort: string;
  onRegionClick: () => void;
}

export function Header({ regionShort, onRegionClick }: HeaderProps) {
  return (
    <header className="sticky top-0 z-20 bg-surface border-b border-outline-variant px-page-margin py-gutter-md flex items-center justify-between gap-gutter-sm">
      <div className="flex items-center gap-gutter-sm">
        <div className="w-9 h-9 rounded-full bg-surface border border-outline-variant flex items-center justify-center shrink-0">
          <AgriMitraLogo size={28} />
        </div>
        <span className="font-headline text-headline-md text-on-surface">AgriMitra</span>
      </div>

      <button
        type="button"
        onClick={onRegionClick}
        className="inline-flex items-center gap-gutter-xs min-h-[36px] px-gutter-md py-gutter-xs rounded-full bg-surface-container-low border border-outline-variant text-on-surface hover:bg-surface-container transition-colors duration-state-change ease-state-change"
      >
        <MapPin className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
        <span className="font-label text-label-md">{regionShort}</span>
      </button>
    </header>
  );
}
