import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

export const isValid24HTime = (val: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(val.trim());

export const normalize24HOnBlur = (val: string): string => {
  const digits = val.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length <= 2) {
    const h = Math.min(23, Math.max(0, parseInt(digits, 10) || 0));
    return `${String(h).padStart(2, '0')}:00`;
  }
  const padded = digits.padEnd(4, '0').slice(0, 4);
  const h = Math.min(23, Math.max(0, parseInt(padded.slice(0, 2), 10) || 0));
  const m = Math.min(59, Math.max(0, parseInt(padded.slice(2, 4), 10) || 0));
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const addMinutesTo24H = (hhmm: string, deltaMinutes: number): string => {
  if (!isValid24HTime(hhmm)) return '';
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

const clampHour24 = (raw: string): string => {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return '00';
  return String(Math.min(23, Math.max(0, n))).padStart(2, '0');
};

const clampMin60 = (raw: string): string => {
  const n = parseInt(raw, 10);
  if (Number.isNaN(n)) return '00';
  return String(Math.min(59, Math.max(0, n))).padStart(2, '0');
};

const getNowHHmm = (): string => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};

const HOURS_24_LIST = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_60_LIST = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export interface Modern24HTimeInputProps {
  value: string;
  onChange: (next: string) => void;
  accent?: 'blue' | 'emerald' | 'rose';
  ariaLabelPrefix: string;
}

export const Modern24HTimeInput: React.FC<Modern24HTimeInputProps> = ({
  value,
  onChange,
  accent = 'blue',
  ariaLabelPrefix
}) => {
  const [hourVal, setHourVal] = useState<string>(() => (value.includes(':') ? value.split(':')[0] : ''));
  const [minVal, setMinVal] = useState<string>(() => (value.includes(':') ? value.split(':')[1] : ''));
  const [pickerOpen, setPickerOpen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLInputElement>(null);
  const minRef = useRef<HTMLInputElement>(null);
  const hourScrollRef = useRef<HTMLDivElement>(null);
  const minScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!value) {
      setHourVal('');
      setMinVal('');
      return;
    }
    if (value.includes(':')) {
      const [h = '', m = ''] = value.split(':');
      setHourVal(h);
      setMinVal(m);
    }
  }, [value]);

  useEffect(() => {
    if (!pickerOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [pickerOpen]);

  useEffect(() => {
    if (!pickerOpen) return;
    const now = new Date();
    const targetH = hourVal ? clampHour24(hourVal) : String(now.getHours()).padStart(2, '0');
    const targetM = minVal ? clampMin60(minVal) : String(now.getMinutes()).padStart(2, '0');
    requestAnimationFrame(() => {
      const hBtn = hourScrollRef.current?.querySelector(`[data-hour="${targetH}"]`) as HTMLElement | null;
      const mBtn = minScrollRef.current?.querySelector(`[data-min="${targetM}"]`) as HTMLElement | null;
      if (hBtn && hourScrollRef.current) {
        hourScrollRef.current.scrollTop = Math.max(0, hBtn.offsetTop - 56);
      }
      if (mBtn && minScrollRef.current) {
        minScrollRef.current.scrollTop = Math.max(0, mBtn.offsetTop - 56);
      }
    });
  }, [pickerOpen]);

  const commitIfBoth = (h: string, m: string) => {
    if (h.length === 2 && m.length === 2) {
      onChange(`${clampHour24(h)}:${clampMin60(m)}`);
    } else if (!h && !m) {
      onChange('');
    }
  };

  const stepHour = (delta: number) => {
    const cur = hourVal ? parseInt(clampHour24(hourVal), 10) : new Date().getHours();
    const nextH = String((((cur + delta) % 24) + 24) % 24).padStart(2, '0');
    const nextM = minVal ? clampMin60(minVal) : '00';
    setHourVal(nextH);
    setMinVal(nextM);
    onChange(`${nextH}:${nextM}`);
  };

  const stepMinute = (delta: number) => {
    const curH = hourVal ? parseInt(clampHour24(hourVal), 10) : new Date().getHours();
    const curM = minVal ? parseInt(clampMin60(minVal), 10) : 0;
    const nextTotal = (((curH * 60 + curM + delta) % 1440) + 1440) % 1440;
    const nextH = String(Math.floor(nextTotal / 60)).padStart(2, '0');
    const nextM = String(nextTotal % 60).padStart(2, '0');
    setHourVal(nextH);
    setMinVal(nextM);
    onChange(`${nextH}:${nextM}`);
  };

  const handleHourChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '');
    if (digits.length >= 3) {
      const h = clampHour24(digits.slice(0, 2));
      const m = clampMin60(digits.slice(2, 4).padEnd(2, '0'));
      setHourVal(h);
      setMinVal(m);
      onChange(`${h}:${m}`);
      minRef.current?.focus();
      minRef.current?.select();
      return;
    }
    if (digits.length === 0) {
      setHourVal('');
      if (!minVal) onChange('');
      return;
    }
    if (digits.length === 1) {
      const d = parseInt(digits, 10);
      if (d >= 3) {
        const paddedH = `0${d}`;
        const nextM = minVal || '00';
        setHourVal(paddedH);
        if (!minVal) setMinVal(nextM);
        onChange(`${paddedH}:${clampMin60(nextM)}`);
        minRef.current?.focus();
        minRef.current?.select();
        return;
      }
      setHourVal(digits);
      return;
    }
    const clampedH = clampHour24(digits.slice(0, 2));
    setHourVal(clampedH);
    const nextM = minVal.length === 2 ? minVal : minVal ? clampMin60(minVal) : '00';
    if (!minVal) setMinVal(nextM);
    onChange(`${clampedH}:${nextM}`);
    minRef.current?.focus();
    minRef.current?.select();
  };

  const handleMinChange = (raw: string) => {
    const digits = raw.replace(/\D/g, '').slice(0, 2);
    if (digits.length === 0) {
      setMinVal('');
      if (!hourVal) onChange('');
      return;
    }
    if (digits.length === 1) {
      const d = parseInt(digits, 10);
      if (d >= 6) {
        const paddedM = `0${d}`;
        const nextH = hourVal ? clampHour24(hourVal) : String(new Date().getHours()).padStart(2, '0');
        setHourVal(nextH);
        setMinVal(paddedM);
        onChange(`${nextH}:${paddedM}`);
        return;
      }
      setMinVal(digits);
      return;
    }
    const clampedM = clampMin60(digits);
    const nextH = hourVal ? clampHour24(hourVal) : String(new Date().getHours()).padStart(2, '0');
    setHourVal(nextH);
    setMinVal(clampedM);
    onChange(`${nextH}:${clampedM}`);
  };

  const handleHourBlur = () => {
    if (!hourVal && !minVal) {
      onChange('');
      return;
    }
    const h = hourVal ? clampHour24(hourVal) : String(new Date().getHours()).padStart(2, '0');
    const m = minVal ? clampMin60(minVal) : '00';
    setHourVal(h);
    setMinVal(m);
    onChange(`${h}:${m}`);
  };

  const handleMinBlur = () => {
    if (!hourVal && !minVal) {
      onChange('');
      return;
    }
    const h = hourVal ? clampHour24(hourVal) : String(new Date().getHours()).padStart(2, '0');
    const m = minVal ? clampMin60(minVal) : '00';
    setHourVal(h);
    setMinVal(m);
    commitIfBoth(h, m);
  };

  const selectHourFromDrum = (hh: string) => {
    const nextM = minVal ? clampMin60(minVal) : '00';
    setHourVal(hh);
    setMinVal(nextM);
    onChange(`${hh}:${nextM}`);
  };

  const selectMinFromDrum = (mm: string) => {
    const nextH = hourVal ? clampHour24(hourVal) : String(new Date().getHours()).padStart(2, '0');
    setHourVal(nextH);
    setMinVal(mm);
    onChange(`${nextH}:${mm}`);
  };

  const ringClass =
    accent === 'blue'
      ? 'focus-within:border-blue-500 focus-within:ring-blue-500/20'
      : accent === 'rose'
        ? 'focus-within:border-rose-500 focus-within:ring-rose-500/20'
        : 'focus-within:border-emerald-500 focus-within:ring-emerald-500/20';
  const segFocusClass =
    accent === 'blue'
      ? 'focus:bg-blue-50 focus:text-blue-700'
      : accent === 'rose'
        ? 'focus:bg-rose-50 focus:text-rose-700'
        : 'focus:bg-emerald-50 focus:text-emerald-700';
  const activeDrumClass =
    accent === 'blue'
      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/30'
      : accent === 'rose'
        ? 'bg-rose-600 text-white shadow-sm shadow-rose-500/30'
        : 'bg-emerald-600 text-white shadow-sm shadow-emerald-500/30';
  const toggleBtnActive =
    accent === 'blue'
      ? 'bg-blue-600 text-white border-blue-600'
      : accent === 'rose'
        ? 'bg-rose-600 text-white border-rose-600'
        : 'bg-emerald-600 text-white border-emerald-600';

  const activeHour = hourVal.length === 2 ? clampHour24(hourVal) : '';
  const activeMin = minVal.length === 2 ? clampMin60(minVal) : '';

  return (
    <div ref={containerRef} className="relative space-y-2">
      <div
        className={`flex items-center justify-between gap-2 rounded-2xl border border-slate-200/90 bg-slate-50/90 px-3 py-2 transition-all focus-within:bg-white focus-within:ring-4 ${ringClass}`}
      >
        <div className="flex items-center gap-1 flex-1 justify-center">
          <input
            ref={hourRef}
            type="text"
            inputMode="numeric"
            aria-label={`${ariaLabelPrefix} ชั่วโมง`}
            maxLength={4}
            value={hourVal}
            placeholder="00"
            onFocus={e => e.target.select()}
            onChange={e => handleHourChange(e.target.value)}
            onBlur={handleHourBlur}
            onWheel={e => {
              if (document.activeElement === e.currentTarget) {
                e.preventDefault();
                stepHour(e.deltaY < 0 ? 1 : -1);
              }
            }}
            onKeyDown={e => {
              if (e.key === ':' || e.key === 'ArrowRight') {
                e.preventDefault();
                minRef.current?.focus();
                minRef.current?.select();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                stepHour(1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                stepHour(-1);
              }
            }}
            className={`w-14 sm:w-16 rounded-xl py-1.5 text-center text-2xl sm:text-[26px] font-black font-mono tabular-nums text-slate-900 bg-white border border-slate-200/80 shadow-2xs focus:outline-none transition-colors ${segFocusClass}`}
          />
          <span className="text-xl sm:text-2xl font-black text-slate-400 px-0.5 select-none">:</span>
          <input
            ref={minRef}
            type="text"
            inputMode="numeric"
            aria-label={`${ariaLabelPrefix} นาที`}
            maxLength={2}
            value={minVal}
            placeholder="00"
            onFocus={e => e.target.select()}
            onChange={e => handleMinChange(e.target.value)}
            onBlur={handleMinBlur}
            onWheel={e => {
              if (document.activeElement === e.currentTarget) {
                e.preventDefault();
                stepMinute(e.deltaY < 0 ? 1 : -1);
              }
            }}
            onKeyDown={e => {
              if ((e.key === 'Backspace' && !minVal) || e.key === 'ArrowLeft') {
                if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart !== 0) return;
                e.preventDefault();
                hourRef.current?.focus();
                hourRef.current?.select();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                stepMinute(1);
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                stepMinute(-1);
              }
            }}
            className={`w-14 sm:w-16 rounded-xl py-1.5 text-center text-2xl sm:text-[26px] font-black font-mono tabular-nums text-slate-900 bg-white border border-slate-200/80 shadow-2xs focus:outline-none transition-colors ${segFocusClass}`}
          />
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setPickerOpen(prev => !prev)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 transition active:scale-95 ${
              pickerOpen
                ? toggleBtnActive
                : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-200 shadow-2xs'
            }`}
          >
            <span>เลื่อนเลือก</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${pickerOpen ? 'rotate-180' : ''}`} />
          </button>
          {(hourVal || minVal) && (
            <button
              type="button"
              title="ล้างเวลา"
              onClick={() => {
                setHourVal('');
                setMinVal('');
                onChange('');
                hourRef.current?.focus();
              }}
              className="w-7 h-7 rounded-xl bg-slate-200/70 hover:bg-rose-100 text-slate-500 hover:text-rose-600 flex items-center justify-center transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable 24H Number Wheel Picker */}
      {pickerOpen && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-xl p-2.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {/* Hour Wheel (00-23) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-1.5">
              <div className="text-[10px] font-black text-slate-500 text-center pb-1 border-b border-slate-200/70 mb-1">
                ชั่วโมง (00–23)
              </div>
              <div
                ref={hourScrollRef}
                className="h-44 overflow-y-auto overscroll-contain snap-y space-y-0.5 pr-0.5"
              >
                {HOURS_24_LIST.map(hh => {
                  const isActive = activeHour === hh;
                  return (
                    <button
                      key={hh}
                      type="button"
                      data-hour={hh}
                      onClick={() => selectHourFromDrum(hh)}
                      className={`w-full py-2 rounded-lg text-sm font-mono font-black snap-center transition flex items-center justify-center gap-1 ${
                        isActive
                          ? activeDrumClass
                          : 'text-slate-700 hover:bg-white hover:shadow-2xs'
                      }`}
                    >
                      <span>{hh}</span>
                      <span className={`text-[10px] font-sans font-semibold ${isActive ? 'text-white/85' : 'text-slate-400'}`}>
                        น.
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minute Wheel (00-59) */}
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-1.5">
              <div className="text-[10px] font-black text-slate-500 text-center pb-1 border-b border-slate-200/70 mb-1">
                นาที (00–59)
              </div>
              <div
                ref={minScrollRef}
                className="h-44 overflow-y-auto overscroll-contain snap-y space-y-0.5 pr-0.5"
              >
                {MINUTES_60_LIST.map(mm => {
                  const isActive = activeMin === mm;
                  const isStep5 = Number(mm) % 5 === 0;
                  return (
                    <button
                      key={mm}
                      type="button"
                      data-min={mm}
                      onClick={() => selectMinFromDrum(mm)}
                      className={`w-full py-2 rounded-lg text-sm font-mono snap-center transition flex items-center justify-center gap-1 ${
                        isActive
                          ? `${activeDrumClass} font-black`
                          : isStep5
                            ? 'text-slate-900 font-black bg-white/80 hover:bg-white'
                            : 'text-slate-600 font-semibold hover:bg-white'
                      }`}
                    >
                      <span>{mm}</span>
                      <span className={`text-[10px] font-sans font-semibold ${isActive ? 'text-white/85' : 'text-slate-400'}`}>
                        น.
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
            <button
              type="button"
              onClick={() => {
                const nowStr = getNowHHmm();
                const [nh, nm] = nowStr.split(':');
                setHourVal(nh);
                setMinVal(nm);
                onChange(nowStr);
              }}
              className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold transition"
            >
              เวลาปัจจุบัน ({getNowHHmm()})
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className={`px-3 py-1 rounded-lg text-[11px] font-black transition ${activeDrumClass}`}
            >
              ตกลง ✔
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
