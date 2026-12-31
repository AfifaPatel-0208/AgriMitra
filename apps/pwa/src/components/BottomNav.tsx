import { Bell, Camera, History, Home, Settings } from 'lucide-react';
import { useLang } from '../i18n/translations';
import type { RouteId } from '../types';

interface BottomNavProps {
  active: RouteId;
  pendingCount: number;
  onNavigate: (route: RouteId) => void;
}

const ITEMS: Array<{ id: RouteId; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'scan', label: 'Scan', icon: Camera },
  { id: 'history', label: 'History', icon: History },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function BottomNav({ active, pendingCount, onNavigate }: BottomNavProps) {
  const { t } = useLang();
  const labels: Record<RouteId, string> = {
    home: t.navHome,
    scan: t.navScan,
    history: t.navHistory,
    alerts: t.navAlerts,
    settings: t.navSettings,
    advisory: t.navHome,
    retake: t.navScan,
    chat: t.navHome,
  };
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-0 left-0 right-0 w-full z-20 bg-surface/95 backdrop-blur-sm border-t border-outline-variant grid grid-cols-5 min-h-[64px] safe-pb lg:hidden"
    >
      {ITEMS.map(({ id, label, icon: Icon }) => {
        const isActive = active === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => onNavigate(id)}
            aria-current={isActive ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-gutter-xs transition-colors duration-state-change ease-state-change ${
              isActive
                ? 'text-primary bg-surface-container-low'
                : 'text-on-surface-variant hover:bg-surface-container-low'
            }`}
          >
            <span className="relative">
              <Icon className="w-[22px] h-[22px]" strokeWidth={isActive ? 2.4 : 1.9} aria-hidden="true" />
              {id === 'history' && pendingCount > 0 && (
                <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-harvest-gold text-on-harvest-gold font-label text-[11px] leading-4 font-bold tabular-nums">
                  {pendingCount}
                </span>
              )}
            </span>
            <span className="font-label text-label-sm">{labels[id] || label}</span>
          </button>
        );
      })}
    </nav>
  );
}
