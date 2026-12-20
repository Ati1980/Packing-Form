import React from 'react';

export interface ViewSwitcherTabItem<T extends string = string> {
  key: T;
  label: string;
  icon: React.ReactNode;
  badge?: number | string;
}

export type ViewSwitcherTheme = 'default' | 'blue' | 'brown';

interface ViewSwitcherTabsProps<T extends string = string> {
  ariaLabel: string;
  activeKey: T;
  onChange: (key: T) => void;
  tabs: ViewSwitcherTabItem<T>[];
  className?: string;
  theme?: ViewSwitcherTheme;
}

const DEFAULT_TAB_TONES = [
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

const BLUE_TAB_TONES = [
  {
    active:
      'bg-gradient-to-r from-cyan-500 via-sky-500 to-blue-600 text-white shadow-[0_8px_22px_-4px_rgba(14,165,233,0.58)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-sky-800 border border-sky-200/90 hover:bg-gradient-to-r hover:from-cyan-50 hover:to-sky-100/90 hover:border-sky-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-sky-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-cyan-400 to-blue-500 text-white shadow-sm shadow-sky-400/40',
    badgeActive: 'bg-white text-sky-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-cyan-500 to-blue-500 text-white shadow-sm shadow-sky-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 text-white shadow-[0_8px_22px_-4px_rgba(37,99,235,0.55)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-blue-800 border border-blue-200/90 hover:bg-gradient-to-r hover:from-blue-50 hover:to-indigo-100/90 hover:border-blue-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-blue-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-400/40',
    badgeActive: 'bg-white text-blue-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-sm shadow-blue-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-sky-500 via-indigo-500 to-cyan-500 text-white shadow-[0_8px_22px_-4px_rgba(59,130,246,0.55)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-indigo-800 border border-indigo-200/90 hover:bg-gradient-to-r hover:from-sky-50 hover:to-cyan-100/90 hover:border-cyan-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-cyan-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-sky-500 to-cyan-500 text-white shadow-sm shadow-cyan-400/40',
    badgeActive: 'bg-white text-indigo-600 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-sky-500 to-indigo-500 text-white shadow-sm shadow-indigo-400/35',
  },
] as const;

const BROWN_TAB_TONES = [
  {
    active:
      'bg-gradient-to-r from-amber-500 via-orange-500 to-amber-700 text-white shadow-[0_8px_22px_-4px_rgba(217,119,6,0.58)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-amber-900 border border-amber-200/90 hover:bg-gradient-to-r hover:from-amber-50 hover:to-orange-100/90 hover:border-amber-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-amber-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-amber-400 to-orange-600 text-white shadow-sm shadow-amber-400/40',
    badgeActive: 'bg-white text-amber-700 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-orange-600 via-amber-700 to-amber-900 text-white shadow-[0_8px_22px_-4px_rgba(180,83,9,0.58)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-amber-950 border border-orange-200/90 hover:bg-gradient-to-r hover:from-orange-50 hover:to-amber-100/90 hover:border-orange-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-orange-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-orange-500 to-amber-800 text-white shadow-sm shadow-orange-400/40',
    badgeActive: 'bg-white text-orange-800 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-orange-500 to-amber-800 text-white shadow-sm shadow-orange-400/35',
  },
  {
    active:
      'bg-gradient-to-r from-yellow-500 via-amber-600 to-orange-600 text-white shadow-[0_8px_22px_-4px_rgba(234,88,12,0.55)] ring-2 ring-white/85 scale-[1.01]',
    inactive:
      'bg-white/92 text-amber-900 border border-yellow-300/80 hover:bg-gradient-to-r hover:from-yellow-50 hover:to-amber-100/90 hover:border-amber-300 hover:-translate-y-0.5 hover:shadow-md hover:shadow-amber-500/15',
    iconActive: 'bg-white/25 text-white shadow-inner',
    iconInactive: 'bg-gradient-to-br from-yellow-500 to-amber-700 text-white shadow-sm shadow-amber-400/40',
    badgeActive: 'bg-white text-amber-800 shadow-sm',
    badgeInactive: 'bg-gradient-to-r from-yellow-500 to-amber-700 text-white shadow-sm shadow-amber-400/35',
  },
] as const;

const WRAPPER_THEMES: Record<ViewSwitcherTheme, { outer: string; inner: string }> = {
  default: {
    outer:
      'bg-gradient-to-r from-cyan-400 via-fuchsia-500 to-amber-400 shadow-[0_14px_34px_-10px_rgba(168,85,247,0.44),0_6px_16px_-6px_rgba(6,182,212,0.3)]',
    inner: 'bg-gradient-to-r from-sky-50/95 via-fuchsia-50/95 to-amber-50/95',
  },
  blue: {
    outer:
      'bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-600 shadow-[0_14px_34px_-10px_rgba(37,99,235,0.48),0_6px_16px_-6px_rgba(14,165,233,0.34)]',
    inner: 'bg-gradient-to-r from-cyan-50/95 via-sky-50/95 to-blue-50/95',
  },
  brown: {
    outer:
      'bg-gradient-to-r from-amber-400 via-orange-500 to-amber-800 shadow-[0_14px_34px_-10px_rgba(180,83,9,0.48),0_6px_16px_-6px_rgba(245,158,11,0.34)]',
    inner: 'bg-gradient-to-r from-amber-50/95 via-orange-50/95 to-yellow-50/95',
  },
};

export function ViewSwitcherTabs<T extends string>({
  ariaLabel,
  activeKey,
  onChange,
  tabs,
  className = '',
  theme = 'default',
}: ViewSwitcherTabsProps<T>) {
  const palette =
    theme === 'blue' ? BLUE_TAB_TONES : theme === 'brown' ? BROWN_TAB_TONES : DEFAULT_TAB_TONES;
  const wrapper = WRAPPER_THEMES[theme];

  return (
    <div
      className={`p-[2.5px] rounded-[22px] transition-all duration-300 ${wrapper.outer} ${className}`}
    >
      <div
        role="tablist"
        aria-label={ariaLabel}
        className={`p-1.5 sm:p-2 rounded-[19.5px] backdrop-blur-xl grid grid-cols-3 gap-1.5 sm:gap-2.5 ${wrapper.inner}`}
      >
        {tabs.map((tab, idx) => {
          const isActive = activeKey === tab.key;
          const tone = palette[idx % palette.length];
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
