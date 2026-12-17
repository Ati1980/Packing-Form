import React from 'react';

export interface ViewSwitcherTabItem<T extends string = string> {
  key: T;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
}

interface ViewSwitcherTabsProps<T extends string = string> {
  ariaLabel: string;
  activeKey: T;
  onChange: (key: T) => void;
  tabs: ViewSwitcherTabItem<T>[];
  className?: string;
}

const TAB_TONES = [
  {
    active:
      'bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 text-white shadow-[0_8px_22px_-4px_rgba(14,165,233,0.58)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/90 text-sky-800 border border-sky-200/90 hover:bg-gradient-to-r hover:from-cyan-50 hover:to-sky-100/90 hover:border-sky-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-sky-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-cyan-400 to-blue-500 text-white shadow-sm shadow-sky-400/40',
    badgeActive: 'bg-white text-sky-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-sm shadow-sky-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 text-white shadow-[0_8px_22px_-4px_rgba(192,38,211,0.55)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/90 text-purple-800 border border-purple-200/90 hover:bg-gradient-to-r hover:from-violet-50 hover:to-fuchsia-100/90 hover:border-fuchsia-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-fuchsia-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-sm shadow-fuchsia-400/40',
    badgeActive: 'bg-white text-fuchsia-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-sm shadow-fuchsia-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-pink-500 via-rose-500 to-orange-500 text-white shadow-[0_8px_22px_-4px_rgba(244,63,94,0.55)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/90 text-rose-800 border border-rose-200/90 hover:bg-gradient-to-r hover:from-pink-50 hover:to-orange-100/90 hover:border-rose-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-rose-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-pink-500 to-orange-500 text-white shadow-sm shadow-rose-400/40',
    badgeActive: 'bg-white text-rose-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-pink-500 to-orange-500 text-white shadow-sm shadow-rose-400/35',
  },
] as const;

export function ViewSwitcherTabs<T extends string>({
  ariaLabel,
  activeKey,
  onChange,
  tabs,
  className = '',
}: ViewSwitcherTabsProps<T>) {
  return (
    <div
      className={`p-[2.5px] rounded-[22px] bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400 shadow-[0_14px_34px_-10px_rgba(168,85,247,0.44),0_6px_16px_-6px_rgba(6,182,212,0.3)] transition-all duration-300 ${className}`}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="p-1.5 sm:p-2 rounded-[19.5px] bg-gradient-to-r from-sky-50/95 via-fuchsia-50/95 to-amber-50/95 backdrop-blur-xl grid grid-cols-3 gap-1.5 sm:gap-2.5"
      >
        {tabs.map((tab, idx) => {
          const isActive = activeKey === tab.key;
          const tone = TAB_TONES[idx % TAB_TONES.length];
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChange(tab.key)}
              className={`group relative flex items-center justify-center gap-1.5 sm:gap-2.5 py-2.5 sm:py-3 px-2 sm:px-4 rounded-2xl text-xs sm:text-sm font-extrabold tracking-tight transition-all duration-200 cursor-pointer font-display active:scale-[0.98] ${
                isActive ? tone.active : tone.inactive
              }`}
            >
              <span
                className={`w-6 h-6 sm:w-7 sm:h-7 rounded-xl flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? tone.iconActive : tone.iconInactive
                }`}
              >
                {tab.icon}
              </span>
              <span className="truncate">{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-2 py-0.5 text-[11px] sm:text-xs font-mono font-black rounded-full transition-colors shrink-0 ${
                    isActive ? tone.badgeActive : tone.badgeInactive
                  }`}
                >
                  {tab.badge}
                </span>
              )}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-white shadow-[0_0_8px_rgba(255,255,255,0.95)] animate-pulse shrink-0"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default ViewSwitcherTabs;
