import React, { useEffect, useRef, useState } from 'react';
import { ParticleCanvas, ParticleCanvasHandle, ParticleTheme } from './ParticleCanvas';
import {
  DEFAULT_PORTAL_CONFIG,
  MACHINE_LABELS,
  MachineConfigs,
  MachineId,
  PortalConfig,
} from './SettingsModal';

const STORAGE_KEY = 'packing_1kg_portal_config_v2';
const LEGACY_STORAGE_KEY = 'packing_1kg_portal_config_v1';
const PREVIOUS_DEFAULT_TITLES_1 = [
  'บันทึกตรวจเช็คเครื่องจักร (AM)',
  'Demer',
];
const PREVIOUS_DEFAULT_TITLES_2 = [
  'บันทึกเหตุขัดข้อง (Downtime)',
  'ไลน์ 1 Kg (No.1-No.7)',
  'ไลน์ 1 Kg (No.1-7)',
];

function normalizeLoadedMachine(raw?: Partial<PortalConfig>): PortalConfig {
  const merged = { ...DEFAULT_PORTAL_CONFIG, ...(raw || {}) };
  if (PREVIOUS_DEFAULT_TITLES_1.includes(merged.FORM_1_TITLE)) {
    merged.FORM_1_TITLE = DEFAULT_PORTAL_CONFIG.FORM_1_TITLE;
  }
  if (PREVIOUS_DEFAULT_TITLES_2.includes(merged.FORM_2_TITLE)) {
    merged.FORM_2_TITLE = DEFAULT_PORTAL_CONFIG.FORM_2_TITLE;
  }
  if (!merged.FORM_1_URL.trim() || merged.FORM_1_URL.includes('packing-form-demer.vercel.app')) {
    merged.FORM_1_URL = DEFAULT_PORTAL_CONFIG.FORM_1_URL;
  }
  if (!merged.FORM_2_URL.trim() || merged.FORM_2_URL.includes('packing-form.vercel.app')) {
    merged.FORM_2_URL = DEFAULT_PORTAL_CONFIG.FORM_2_URL;
  }
  return merged;
}

function loadConfigs(): MachineConfigs {
  try {
    const savedV2 = window.localStorage.getItem(STORAGE_KEY);
    if (savedV2) {
      const parsed = JSON.parse(savedV2) as Partial<MachineConfigs>;
      return {
        rovema: normalizeLoadedMachine(parsed.rovema),
        hayssen: normalizeLoadedMachine(parsed.hayssen),
      };
    }
    const savedV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (savedV1) {
      const parsedV1 = JSON.parse(savedV1) as Partial<PortalConfig>;
      return {
        rovema: normalizeLoadedMachine(parsedV1),
        hayssen: { ...DEFAULT_PORTAL_CONFIG },
      };
    }
  } catch {
    // Ignore storage read error
  }
  return {
    rovema: { ...DEFAULT_PORTAL_CONFIG },
    hayssen: { ...DEFAULT_PORTAL_CONFIG },
  };
}

function splitFormTitle(title: string): { main: string; sub: string | null } {
  const parenMatch = title.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1].trim()) {
    return { main: parenMatch[1].trim(), sub: parenMatch[2].trim() };
  }
  const noMatch = title.match(/^(.*?)\s+(No\.\s*\d+\s*-\s*\d+)\s*$/i);
  if (noMatch && noMatch[1].trim()) {
    return { main: noMatch[1].trim(), sub: noMatch[2].trim() };
  }
  return { main: title, sub: null };
}

export interface MainPortalPageProps {
  onOpenDemer: () => void;
  onOpen1Kg: () => void;
}

export default function MainPortalPage({ onOpenDemer, onOpen1Kg }: MainPortalPageProps) {
  const [configs] = useState<MachineConfigs>(loadConfigs);
  const [activeMachine, setActiveMachine] = useState<MachineId>('hayssen');
  const [isDark, setIsDark] = useState(false);
  const [toastState, setToastState] = useState<{
    visible: boolean;
    message: string;
    theme: ParticleTheme | 'neutral';
  }>({
    visible: false,
    message: '',
    theme: 'cyan',
  });

  const particleRef = useRef<ParticleCanvasHandle>(null);
  const tiltCardRef = useRef<HTMLElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const navTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    return () => {
      root.classList.remove('dark');
    };
  }, [isDark]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (navTimerRef.current !== null) {
        window.clearTimeout(navTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, theme: ParticleTheme | 'neutral') => {
    setToastState({ visible: true, message, theme });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }));
    }, 3200);
  };

  const createRipple = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const diameter = Math.max(rect.width, rect.height);
    const radius = diameter / 2;
    const x = clientX || rect.left + rect.width / 2;
    const y = clientY || rect.top + rect.height / 2;

    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = `${diameter}px`;
    ripple.style.height = `${diameter}px`;
    ripple.style.left = `${x - rect.left - radius}px`;
    ripple.style.top = `${y - rect.top - radius}px`;
    el.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });

    return { x, y };
  };

  const handleNavigateHero = (
    event: React.MouseEvent<HTMLElement>,
    title: string,
    theme: ParticleTheme,
    navigateFn: () => void
  ) => {
    event.preventDefault();
    const coords = createRipple(event.currentTarget, event.clientX, event.clientY);
    particleRef.current?.spawnParticles(coords.x, coords.y, theme);
    showToast(`กำลังเปิด "${title}"...`, theme);

    if (navTimerRef.current !== null) {
      window.clearTimeout(navTimerRef.current);
    }
    navTimerRef.current = window.setTimeout(() => {
      navigateFn();
    }, 160);
  };

  const handleCardMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const card = tiltCardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateX = ((y - centerY) / centerY) * -5;
    const rotateY = ((x - centerX) / centerX) * 5;
    card.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  };

  const handleCardMouseLeave = () => {
    const card = tiltCardRef.current;
    if (!card) return;
    card.style.transform = 'rotateX(0deg) rotateY(0deg)';
  };

  const handleSelectMachine = (machine: MachineId) => {
    setActiveMachine(machine);
    showToast(`เลือกเครื่องจักร ${MACHINE_LABELS[machine]} (1 Kg)`, machine === 'hayssen' ? 'cyan' : 'brown');
  };

  const config = configs[activeMachine];
  const form2Parts = splitFormTitle(config.FORM_2_TITLE);

  const toastDotClass =
    toastState.theme === 'blue' || toastState.theme === 'cyan'
      ? 'w-3 h-3 rounded-full shrink-0 bg-gradient-to-r from-cyan-400 to-blue-600 shadow-sm'
      : toastState.theme === 'brown'
        ? 'w-3 h-3 rounded-full shrink-0 bg-gradient-to-r from-amber-400 via-orange-500 to-amber-800 shadow-sm'
        : toastState.theme === 'pink'
          ? 'w-3 h-3 rounded-full shrink-0 bg-gradient-to-r from-pink-400 to-purple-500 shadow-sm'
          : 'w-3 h-3 rounded-full shrink-0 bg-slate-400 shadow-sm';

  return (
    <div
      className={`portal-root relative flex min-h-screen flex-col items-center justify-center p-4 sm:p-6 ${
        isDark ? 'portal-bg-dark' : 'portal-bg-light'
      }`}
    >
      <div className="orb orb-1" aria-hidden="true" />
      <div className="orb orb-2" aria-hidden="true" />
      <div className="orb orb-3" aria-hidden="true" />

      <ParticleCanvas ref={particleRef} />

      <header className="fixed top-4 right-4 z-40 flex items-center gap-2.5 sm:top-6 sm:right-6">
        <button
          type="button"
          onClick={() => setIsDark((prev) => !prev)}
          aria-label="สลับโหมดสีสว่างและสีมืด"
          className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/60 dark:text-slate-100"
        >
          {!isDark ? (
            <span className="flex items-center justify-center text-amber-500">
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" />
                <path
                  strokeLinecap="round"
                  d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
                />
              </svg>
            </span>
          ) : (
            <span className="flex items-center justify-center text-indigo-300">
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            </span>
          )}
          <span className="hidden tracking-wide sm:inline">
            {isDark ? 'โหมดมืด' : 'โหมดสว่าง'}
          </span>
        </button>
      </header>

      <main className="glass-card-wrapper z-20 my-auto w-full max-w-2xl pt-14 pb-6 sm:pt-8">
        <section
          ref={tiltCardRef}
          onMouseMove={handleCardMouseMove}
          onMouseLeave={handleCardMouseLeave}
          className="glass-card relative rounded-[2rem] p-6 text-center sm:p-10"
        >
          <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-3xl border border-white/70 bg-gradient-to-br from-sky-400/30 via-amber-200/25 to-amber-500/35 shadow-lg backdrop-blur-md sm:h-22 sm:w-22 dark:border-white/25">
            <svg
              className="h-14 w-14 text-sky-800 sm:h-16 sm:w-16 dark:text-amber-300"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="โลโก้เครื่องบรรจุ 1 Kg"
            >
              <defs>
                <linearGradient id="machBodyGrad" x1="10" y1="14" x2="54" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.28" />
                  <stop offset="52%" stopColor="#fbbf24" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#b45309" stopOpacity="0.28" />
                </linearGradient>
                <linearGradient id="machAccentGrad" x1="14" y1="8" x2="50" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#0284c7" />
                  <stop offset="55%" stopColor="#d97706" />
                  <stop offset="100%" stopColor="#92400e" />
                </linearGradient>
                <linearGradient id="pouchFillGrad" x1="20" y1="35" x2="38" y2="53" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#fef3c7" stopOpacity="0.72" />
                </linearGradient>
              </defs>

              {/* Top weighing hopper */}
              <path
                d="M17 6H39L34 15H22L17 6Z"
                fill="url(#machBodyGrad)"
                stroke="url(#machAccentGrad)"
                strokeWidth="2.1"
                strokeLinejoin="round"
              />
              <path d="M15 6H41" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />

              {/* Machine side tower & HMI screen */}
              <rect
                x="41"
                y="18"
                width="13"
                height="34"
                rx="3"
                fill="url(#machBodyGrad)"
                stroke="currentColor"
                strokeWidth="2"
              />
              <rect
                x="44"
                y="22"
                width="7"
                height="5.5"
                rx="1"
                fill="#38bdf8"
                fillOpacity="0.45"
                stroke="currentColor"
                strokeWidth="1.5"
              />
              <circle cx="45.8" cy="31.5" r="1.1" fill="#10b981" />
              <circle cx="49.2" cy="31.5" r="1.1" fill="#f59e0b" />

              {/* Rear film roll & web path */}
              <circle
                cx="12"
                cy="21"
                r="4.5"
                fill="#f59e0b"
                fillOpacity="0.28"
                stroke="currentColor"
                strokeWidth="2"
              />
              <circle cx="12" cy="21" r="1.3" fill="currentColor" />
              <path
                d="M12 16.5H20L24 21"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {/* Forming collar & vertical tube */}
              <path
                d="M21 15H35L32.5 22H23.5L21 15Z"
                fill="currentColor"
                fillOpacity="0.14"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinejoin="round"
              />
              <rect
                x="24.5"
                y="22"
                width="7"
                height="10"
                fill="currentColor"
                fillOpacity="0.12"
                stroke="currentColor"
                strokeWidth="1.9"
              />

              {/* Heat seal jaws */}
              <rect
                x="13.5"
                y="31"
                width="7.5"
                height="4.5"
                rx="1.2"
                fill="url(#machAccentGrad)"
              />
              <rect
                x="35"
                y="31"
                width="7.5"
                height="4.5"
                rx="1.2"
                fill="url(#machAccentGrad)"
              />

              {/* 1Kg Sugar Pouch */}
              <rect
                x="19.5"
                y="35.5"
                width="17"
                height="16.5"
                rx="3"
                fill="url(#pouchFillGrad)"
                stroke="url(#machAccentGrad)"
                strokeWidth="2.1"
              />
              <path
                d="M20.5 39H35.5"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeDasharray="1.8 1.6"
              />
              <text
                x="28"
                y="48"
                textAnchor="middle"
                fill="currentColor"
                fontSize="7.8"
                fontWeight="800"
                fontFamily="Prompt, sans-serif"
              >
                1Kg
              </text>

              {/* Base conveyor line */}
              <path
                d="M9 56H55"
                stroke="url(#machAccentGrad)"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="15" cy="56" r="1.4" fill="currentColor" />
              <circle cx="28" cy="56" r="1.4" fill="currentColor" />
              <circle cx="48" cy="56" r="1.4" fill="currentColor" />
            </svg>
          </div>

          <h1 className="mb-2 bg-gradient-to-r from-sky-600 via-amber-600 to-amber-800 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-4xl dark:from-sky-300 dark:via-amber-300 dark:to-orange-400">
            ระบบบันทึกแบบฟอร์ม
          </h1>
          <div className="mb-3.5 inline-flex items-center rounded-full bg-gradient-to-r from-sky-400 via-amber-400 to-amber-600 p-[1.5px] shadow-[0_8px_24px_-4px_rgba(217,119,6,0.25)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-4px_rgba(217,119,6,0.34)]">
            <div className="inline-flex items-center gap-2.5 rounded-full bg-white/85 px-4 py-1.5 backdrop-blur-xl dark:bg-slate-900/80">
              <span className="bg-gradient-to-r from-sky-700 via-amber-700 to-amber-900 bg-clip-text text-sm font-bold tracking-wide text-transparent sm:text-base dark:from-sky-300 dark:via-amber-200 dark:to-orange-300">
                เครื่องบรรจุ
              </span>
              <span className="rounded-full bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600 px-2.5 py-0.5 text-xs font-bold tracking-wide text-white shadow-sm">
                1 Kg
              </span>
            </div>
          </div>

          <div className="mb-7 flex flex-wrap items-center justify-center gap-3 sm:mb-9">
            {(['hayssen', 'rovema'] as MachineId[]).map((machine) => {
              const isSelected = activeMachine === machine;
              const isHayssen = machine === 'hayssen';
              const borderGrad = isHayssen
                ? 'from-cyan-400 via-sky-500 to-indigo-500'
                : 'from-amber-400 via-amber-600 to-amber-800';
              const activeFillGrad = isHayssen
                ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600'
                : 'bg-gradient-to-r from-amber-500 via-amber-600 to-amber-800';
              const activeGlow = isHayssen
                ? 'shadow-[0_10px_26px_-4px_rgba(14,165,233,0.48)]'
                : 'shadow-[0_10px_26px_-4px_rgba(217,119,6,0.48)]';

              return (
                <button
                  key={machine}
                  type="button"
                  onClick={() => handleSelectMachine(machine)}
                  aria-pressed={isSelected}
                  className={`inline-flex cursor-pointer items-center rounded-full bg-gradient-to-r ${borderGrad} p-[1.5px] transition-all duration-300 hover:-translate-y-0.5 active:scale-95 ${
                    isSelected
                      ? activeGlow
                      : 'opacity-85 shadow-[0_6px_18px_-4px_rgba(99,102,241,0.18)] hover:opacity-100'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-1.5 text-sm font-bold tracking-wide transition-all duration-300 sm:text-base ${
                      isSelected
                        ? `${activeFillGrad} text-white`
                        : 'bg-white/85 text-slate-700 backdrop-blur-xl dark:bg-slate-900/80 dark:text-slate-100'
                    }`}
                  >
                    <span
                      className={
                        isSelected
                          ? 'text-white'
                          : `bg-gradient-to-r ${borderGrad} bg-clip-text text-transparent dark:brightness-125`
                      }
                    >
                      {MACHINE_LABELS[machine]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
            <a
              href="/1kg"
              onClick={(e) => handleNavigateHero(e, config.FORM_2_TITLE, 'blue', onOpen1Kg)}
              className="hero-btn btn-theme-1 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-sky-300/60"
            >
              <img
                src="./assets/aistudio/hex-blue-bg.webp"
                alt=""
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-55 transition-transform duration-500 group-hover:scale-110 select-none"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-sky-500/72 via-blue-600/66 to-indigo-700/78"
              />
              <div className="relative z-10 mb-5 flex w-full items-start justify-between">
                <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12">
                  <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.486-6.336l-3.276 3.277a3.004 3.004 0 01-2.25-2.25l3.276-3.276a4.5 4.5 0 00-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437l1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008z"
                    />
                  </svg>
                </div>
                <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                  Rovema &amp; Hayssen
                </span>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-3">
                  <span className="leading-tight">
                    <span className="block bg-gradient-to-r from-white via-sky-100 to-cyan-100 bg-clip-text text-2xl font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                      {form2Parts.main}
                    </span>
                    {form2Parts.sub && (
                      <span className="mt-0.5 block text-sm font-semibold tracking-wide text-sky-50/90 sm:text-base">
                        {form2Parts.sub}
                      </span>
                    )}
                  </span>
                  <svg
                    className="h-6 w-6 shrink-0 text-cyan-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </div>
              </div>
            </a>

            <a
              href="/demer"
              onClick={(e) => handleNavigateHero(e, config.FORM_1_TITLE, 'brown', onOpenDemer)}
              className="hero-btn btn-theme-2 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-amber-300/60"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -right-10 h-40 w-40 rounded-full bg-yellow-300/35 blur-2xl transition-transform duration-500 group-hover:scale-125"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-10 -left-10 h-36 w-36 rounded-full bg-orange-400/30 blur-2xl transition-transform duration-500 group-hover:scale-125"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-br from-amber-500/78 via-amber-700/72 to-amber-950/86"
              />
              <div className="relative z-10 mb-5 flex w-full items-start justify-between">
                <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                  <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0118 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3l1.5 1.5 3-3.75"
                    />
                  </svg>
                </div>
                <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                  Hayssen
                </span>
              </div>
              <div className="relative z-10">
                <div className="flex items-center justify-between gap-3">
                  <span className="bg-gradient-to-r from-white via-amber-100 to-orange-100 bg-clip-text text-2xl leading-tight font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                    {config.FORM_1_TITLE}
                  </span>
                  <svg
                    className="h-6 w-6 shrink-0 text-amber-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                  </svg>
                </div>
              </div>
            </a>
          </div>
        </section>
      </main>

      <div
        role="status"
        aria-live="polite"
        className={`glass-toast fixed bottom-6 left-1/2 z-50 flex min-w-[260px] max-w-[92vw] items-center gap-3 rounded-2xl px-5 py-3 ${
          toastState.visible ? 'toast-visible' : 'toast-hidden'
        }`}
      >
        <span className={toastDotClass} />
        <p className="text-xs font-medium text-slate-800 sm:text-sm dark:text-slate-100">
          {toastState.message}
        </p>
      </div>
    </div>
  );
}
