import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  CalendarDays,
  CheckCircle2,
  Clock,
  Cpu,
  XCircle,
} from 'lucide-react';
import { InspectionRecord } from '../types';
import { MACHINES, MachineOption, getMachineShortLabel, isSameMachineName, pad } from '../constants/packing';

export type OeeDurationFilter = '8h' | '12h' | 'all';

export interface OeeShiftSlotInfo {
  shiftKey: 'A' | 'B' | 'C';
  shiftLabel: string;
  timeWindowLabel: string;
  durationBadge: string;
  colorGradient: string;
  status: 'recorded' | 'due' | 'missed' | 'upcoming';
  records: InspectionRecord[];
  latestRecord: InspectionRecord | null;
  avgOeePct: number | null;
  totalGoodKg: number;
  recordedMachineIds: Set<number>;
}

export interface OeeShiftScheduleSummary {
  targetDate: string;
  durationMode: OeeDurationFilter;
  slots: OeeShiftSlotInfo[];
  recordedCount: number;
  missedOrPendingCount: number;
}

export const getOeeTodayYMD = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const formatYMDToDMY = (ymd: string): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, day] = ymd.split('-');
  return `${day}/${m}/${y}`;
};

const normalizeRecordYMD = (rawVal?: string, fallbackDt?: string): string => {
  const tryParse = (val?: string): string => {
    if (!val) return '';
    const s = String(val).trim();
    const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (iso) {
      let y = parseInt(iso[1], 10);
      if (y > 2400) y -= 543;
      return `${y}-${pad(parseInt(iso[2], 10))}-${pad(parseInt(iso[3], 10))}`;
    }
    const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (dmy) {
      let y = parseInt(dmy[3], 10);
      if (y > 2400) y -= 543;
      return `${y}-${pad(parseInt(dmy[2], 10))}-${pad(parseInt(dmy[1], 10))}`;
    }
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return getOeeTodayYMD(d);
    }
    return '';
  };
  return tryParse(rawVal) || tryParse(fallbackDt);
};

const computeOeeMetrics = (raw: any): { oeePct: number; goodKg: number } => {
  const shiftTypeVal = raw.shiftType ?? raw['shift duration type'] ?? '8h';
  const planTimeVal = Number(raw.planTime ?? (String(shiftTypeVal).includes('12') ? 720 : 480));
  const bdVal = Number(raw.breakdownMin ?? raw.bd ?? 0);
  const runTimeVal = Number(raw.runTime ?? Math.max(0, planTimeVal - bdVal));
  const speedSetVal = Number(raw.speedSet ?? 45);
  const speedActVal = Number(raw.speed ?? raw.speedActual ?? 0);
  const goodVal = Number(raw.goodKg ?? raw.good ?? 0);
  const rejectVal = Number(raw.rejectKg ?? raw.reject ?? 0);
  const actualVal = Number(raw.actualKg ?? raw.actual ?? goodVal + rejectVal);

  const mePct = Number(raw['%ME'] ?? (planTimeVal > 0 ? (runTimeVal / planTimeVal) * 100 : 100));
  const perfPct = Number(raw['%Perf'] ?? (speedSetVal > 0 ? (speedActVal / speedSetVal) * 100 : 100));
  const qualPct = Number(raw['%Quality'] ?? (actualVal > 0 ? (goodVal / actualVal) * 100 : 100));
  const oeePct = Number(raw['%OEE'] ?? (mePct * perfPct * qualPct) / 10000);

  return { oeePct: Number.isFinite(oeePct) ? oeePct : 0, goodKg: Number.isFinite(goodVal) ? goodVal : 0 };
};

const getShiftWindowStatus = (
  shiftKey: 'A' | 'B' | 'C',
  mode: OeeDurationFilter,
  targetDate: string,
  now: Date
): 'due' | 'missed' | 'upcoming' => {
  const todayYMD = getOeeTodayYMD(now);
  if (targetDate < todayYMD) return 'missed';
  if (targetDate > todayYMD) return 'upcoming';

  const hour = now.getHours();
  if (mode === '12h') {
    if (shiftKey === 'A') {
      if (hour >= 8 && hour < 20) return 'due';
      if (hour >= 20) return 'missed';
      return 'upcoming';
    }
    // Night 12h shift (20:00 - 08:00)
    if (hour >= 20 || hour < 8) return 'due';
    return 'upcoming';
  }

  // 8h (and default for 'all')
  if (shiftKey === 'A') {
    if (hour >= 8 && hour < 16) return 'due';
    if (hour >= 16) return 'missed';
    return 'upcoming';
  }
  if (shiftKey === 'B') {
    if (hour >= 16) return 'due';
    return 'upcoming';
  }
  // Shift C (00:00 - 08:00)
  if (hour < 8) return 'due';
  return 'missed';
};

export const computeOeeShiftSchedule = (params: {
  records: InspectionRecord[];
  machineName: string;
  scope: 'machine' | 'all';
  targetDate: string;
  durationMode: OeeDurationFilter;
  now: Date;
  machines?: MachineOption[];
}): OeeShiftScheduleSummary => {
  const { records, machineName, scope, targetDate, durationMode, now, machines = MACHINES } = params;

  const shiftMeta: Array<{
    key: 'A' | 'B' | 'C';
    label: string;
    colorGradient: string;
    time8h: string;
    time12h: string;
    timeAll: string;
  }> = [
    {
      key: 'A',
      label: 'กะ A',
      colorGradient: 'from-cyan-400 via-sky-500 to-blue-600',
      time8h: '08:00 - 16:00 น.',
      time12h: '08:00 - 20:00 น. (กลางวัน)',
      timeAll: 'กะ A (8 ชม. / 12 ชม.)',
    },
    {
      key: 'B',
      label: 'กะ B',
      colorGradient: 'from-amber-400 via-orange-500 to-pink-500',
      time8h: '16:00 - 00:00 น.',
      time12h: '20:00 - 08:00 น. (กลางคืน)',
      timeAll: 'กะ B (8 ชม. / 12 ชม.)',
    },
    {
      key: 'C',
      label: 'กะ C',
      colorGradient: 'from-violet-500 via-purple-500 to-fuchsia-500',
      time8h: '00:00 - 08:00 น.',
      time12h: '20:00 - 08:00 น. (รอบดึก 12 ชม.)',
      timeAll: 'กะ C (8 ชม. / 12 ชม.)',
    },
  ];

  let recordedCount = 0;
  let missedOrPendingCount = 0;

  const slots: OeeShiftSlotInfo[] = shiftMeta.map((meta) => {
    const matched = records.filter((item) => {
      const r = item as any;
      const recMachine = r.machine ?? r['เครื่องจักร'] ?? '';
      if (scope === 'machine' && !isSameMachineName(recMachine, machineName)) return false;

      const recShift = String(r.shift ?? 'A').trim().toUpperCase();
      if (recShift !== meta.key) return false;

      const recShiftTypeRaw = String(r.shiftType ?? r['shift duration type'] ?? '8h');
      const recDuration: '8h' | '12h' = recShiftTypeRaw.includes('12') ? '12h' : '8h';
      if (durationMode !== 'all' && recDuration !== durationMode) return false;

      const recYmd = normalizeRecordYMD(
        r.reportDate ?? r['ข้อมูลวันที่'] ?? r['รายงานวันที่'],
        r.datetime
      );
      return recYmd === targetDate;
    });

    const sorted = [...matched].sort((a, b) => {
      const ta = new Date(a.datetime || 0).getTime() || 0;
      const tb = new Date(b.datetime || 0).getTime() || 0;
      return tb - ta;
    });

    const recordedMachineIds = new Set<number>();
    let sumOee = 0;
    let totalGoodKg = 0;
    sorted.forEach((rec) => {
      const mObj = machines.find((m) => isSameMachineName(m.name, rec.machine));
      if (mObj) recordedMachineIds.add(mObj.id);
      const metrics = computeOeeMetrics(rec);
      sumOee += metrics.oeePct;
      totalGoodKg += metrics.goodKg;
    });

    const isRecorded = sorted.length > 0;
    const status: OeeShiftSlotInfo['status'] = isRecorded
      ? 'recorded'
      : getShiftWindowStatus(meta.key, durationMode, targetDate, now);

    if (isRecorded) {
      recordedCount++;
    } else if (status === 'missed' || status === 'due') {
      missedOrPendingCount++;
    }

    return {
      shiftKey: meta.key,
      shiftLabel: meta.label,
      timeWindowLabel:
        durationMode === '12h' ? meta.time12h : durationMode === '8h' ? meta.time8h : meta.timeAll,
      durationBadge: durationMode === '12h' ? '12 ชม. (720 น.)' : durationMode === '8h' ? '8 ชม. (480 น.)' : '8 & 12 ชม.',
      colorGradient: meta.colorGradient,
      status,
      records: sorted,
      latestRecord: sorted[0] || null,
      avgOeePct: sorted.length > 0 ? sumOee / sorted.length : null,
      totalGoodKg,
      recordedMachineIds,
    };
  });

  return {
    targetDate,
    durationMode,
    slots,
    recordedCount,
    missedOrPendingCount,
  };
};

export interface OeeShiftIndicatorCardProps {
  records: InspectionRecord[];
  selectedMachine: number;
  shift: string;
  shiftType: '8h' | '12h';
  reportDate: string;
  onSelectShiftSlot?: (nextShift: 'A' | 'B' | 'C', nextDuration?: '8h' | '12h') => void;
  cardBg: string;
  machines?: MachineOption[];
}

export const OeeShiftIndicatorCard: React.FC<OeeShiftIndicatorCardProps> = ({
  records,
  selectedMachine,
  shift,
  shiftType,
  reportDate,
  onSelectShiftSlot,
  cardBg,
  machines = MACHINES,
}) => {
  const [now, setNow] = useState<Date>(() => new Date());
  const todayYMD = getOeeTodayYMD(now);
  const [viewDate, setViewDate] = useState<string>(reportDate || todayYMD);
  const [durationFilter, setDurationFilter] = useState<OeeDurationFilter>(shiftType);
  const [scope, setScope] = useState<'machine' | 'all'>('machine');

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (reportDate) setViewDate(reportDate);
  }, [reportDate]);

  useEffect(() => {
    setDurationFilter(shiftType);
  }, [shiftType]);

  const activeMachineObj = machines.find((m) => m.id === selectedMachine) || machines[0];

  const summary = useMemo(
    () =>
      computeOeeShiftSchedule({
        records,
        machineName: activeMachineObj.name,
        scope,
        targetDate: viewDate || todayYMD,
        durationMode: durationFilter,
        now,
        machines,
      }),
    [records, activeMachineObj.name, scope, viewDate, todayYMD, durationFilter, now, machines]
  );

  const isTodaySelected = (viewDate || todayYMD) === todayYMD;

  return (
    <div
      className={`rounded-2xl backdrop-blur-2xl border px-2.5 py-2 sm:px-3 sm:py-2.5 glass-sheen transition-all duration-300 space-y-1.5 sm:space-y-2 ${cardBg}`}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
            <AlarmClock className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </div>
          <h3 className="text-[11px] sm:text-xs font-black text-slate-900 font-display">
            บันทึก OEE ทุกกะ
          </h3>
          <span
            className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold text-white"
            style={{ backgroundColor: scope === 'machine' ? activeMachineObj.color : '#475569' }}
          >
            {scope === 'machine' ? getMachineShortLabel(activeMachineObj) : `ทุกเครื่อง (${machines.length})`}
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9px] sm:text-[10px] font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            ลงแล้ว {summary.recordedCount}/3
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[9px] sm:text-[10px] font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            ยังไม่ลง {summary.missedOrPendingCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          {/* Compact 8h / 12h / All Switch */}
          <div className="p-0.5 rounded-lg bg-slate-100 border border-slate-200 flex items-center gap-0.5">
            {[
              { key: '8h' as const, label: '8 ชม.' },
              { key: '12h' as const, label: '12 ชม.' },
              { key: 'all' as const, label: '8+12' },
            ].map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setDurationFilter(opt.key)}
                className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold transition whitespace-nowrap ${
                  durationFilter === opt.key
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Compact Machine Scope Switch */}
          <div className="p-0.5 rounded-lg bg-slate-100 border border-slate-200 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setScope('machine')}
              className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold transition flex items-center gap-1 ${
                scope === 'machine'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Cpu className="w-2.5 h-2.5" />
              <span>{getMachineShortLabel(activeMachineObj)}</span>
            </button>
            <button
              type="button"
              onClick={() => setScope('all')}
              className={`px-1.5 sm:px-2 py-0.5 rounded-md text-[9px] sm:text-[10px] font-bold transition ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทุกเครื่อง
            </button>
          </div>

          {/* Compact Date Selector */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-1.5 sm:px-2 py-0.5">
            <CalendarDays className="w-3 h-3 text-blue-600 shrink-0" />
            <input
              type="date"
              aria-label="เลือกวันที่ตรวจสอบสถานะ OEE รายกะ"
              value={viewDate || todayYMD}
              onChange={(e) => setViewDate(e.target.value || todayYMD)}
              className="text-[9px] sm:text-[10px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
            />
            {!isTodaySelected && (
              <button
                type="button"
                onClick={() => setViewDate(todayYMD)}
                className="text-[9px] font-black px-1 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              >
                วันนี้
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Vibrant Youthful 3 Shift Cards (A, B, C) - Always 3 cols 1 row */}
      <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5 pt-0.5">
        {summary.slots.map((slot) => {
          const isRecorded = slot.status === 'recorded';
          const isDue = slot.status === 'due';
          const isMissed = slot.status === 'missed';
          const isSelectedShift = shift === slot.shiftKey;

          const windowLabel =
            durationFilter === '12h'
              ? slot.shiftKey === 'A'
                ? '08-20 (12ช.)'
                : '20-08 (12ช.)'
              : durationFilter === '8h'
              ? slot.shiftKey === 'A'
                ? '08-16 (8ช.)'
                : slot.shiftKey === 'B'
                ? '16-00 (8ช.)'
                : '00-08 (8ช.)'
              : '8/12 ชม.';

          const cardTone = isRecorded
            ? 'bg-gradient-to-br from-emerald-50 via-teal-50/90 to-cyan-50/95 border-2 border-emerald-300/90 text-emerald-950 shadow-[0_8px_20px_-8px_rgba(16,185,129,0.38)] hover:shadow-[0_12px_26px_-6px_rgba(16,185,129,0.48)]'
            : isDue
            ? 'bg-gradient-to-br from-amber-50 via-orange-50/95 to-pink-50/90 border-2 border-orange-400/90 text-amber-950 shadow-[0_8px_22px_-6px_rgba(249,115,22,0.42)] hover:shadow-[0_12px_28px_-6px_rgba(249,115,22,0.52)]'
            : isMissed
            ? 'bg-gradient-to-br from-rose-50 via-pink-50/95 to-fuchsia-50/90 border-2 border-rose-300/90 text-rose-950 shadow-[0_8px_20px_-8px_rgba(244,63,94,0.35)] hover:shadow-[0_12px_26px_-6px_rgba(244,63,94,0.45)]'
            : 'bg-gradient-to-br from-white via-sky-50/85 to-indigo-50/85 border-2 border-dashed border-sky-300/85 text-slate-600 shadow-xs hover:border-indigo-300';

          const cornerGlow = isRecorded
            ? 'bg-emerald-300/35'
            : isDue
            ? 'bg-orange-300/40'
            : isMissed
            ? 'bg-pink-300/35'
            : 'bg-sky-200/40';

          const orbShadow =
            slot.shiftKey === 'A'
              ? 'shadow-[0_6px_14px_-3px_rgba(14,165,233,0.55)]'
              : slot.shiftKey === 'B'
              ? 'shadow-[0_6px_14px_-3px_rgba(249,115,22,0.55)]'
              : 'shadow-[0_6px_14px_-3px_rgba(168,85,247,0.55)]';

          return (
            <button
              key={slot.shiftKey}
              type="button"
              title={`${slot.shiftLabel} (${slot.timeWindowLabel}) • ${slot.durationBadge}`}
              onClick={() =>
                onSelectShiftSlot?.(
                  slot.shiftKey,
                  durationFilter === '8h' || durationFilter === '12h' ? durationFilter : undefined
                )
              }
              className={`group relative overflow-hidden min-w-0 text-left rounded-2xl px-2 py-2 sm:px-3 sm:py-2.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98] cursor-pointer flex flex-col justify-between gap-1.5 sm:gap-2 ${cardTone} ${
                isSelectedShift ? 'ring-[2.5px] ring-indigo-500/85 ring-offset-1 ring-offset-white' : ''
              }`}
            >
              {/* Soft decorative youth aura glow */}
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -top-6 -right-6 w-20 h-20 rounded-full blur-xl transition-transform duration-300 group-hover:scale-125 ${cornerGlow}`}
              />

              {/* Top Row: Glossy Shift Orb + Shift Title/Time + Vibrant Status Pill */}
              <div className="relative z-10 flex items-center justify-between gap-1.5 w-full min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                  {/* Glossy Circular Shift Badge */}
                  <div
                    className={`relative w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-gradient-to-br ${slot.colorGradient} text-white flex items-center justify-center shrink-0 ring-2 ring-white transition-transform duration-200 group-hover:scale-110 ${orbShadow}`}
                  >
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-1.5 top-0.5 h-1.5 rounded-full bg-white/40 blur-[0.5px]"
                    />
                    <span className="text-xs sm:text-sm font-black font-display leading-none drop-shadow-xs">
                      {slot.shiftKey}
                    </span>
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      <span className="text-[11px] sm:text-xs font-black font-display text-slate-900 leading-tight truncate">
                        {slot.shiftLabel}
                      </span>
                      {isSelectedShift && (
                        <span className="hidden md:inline-flex items-center px-1.5 py-px rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 text-white text-[8px] font-black leading-tight shadow-xs">
                          เลือกอยู่
                        </span>
                      )}
                    </div>
                    <span className="hidden sm:block text-[10px] font-bold text-slate-600 truncate leading-tight mt-0.5">
                      {windowLabel}
                    </span>
                  </div>
                </div>

                {/* Vibrant Status Pill */}
                <div className="shrink-0">
                  {isRecorded && (
                    <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 text-white text-[8.5px] sm:text-[10px] font-black shadow-sm shadow-emerald-500/35 whitespace-nowrap">
                      <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                      <span className="sm:hidden">ลงแล้ว</span>
                      <span className="hidden sm:inline">บันทึกแล้ว</span>
                    </span>
                  )}
                  {isDue && (
                    <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white text-[8.5px] sm:text-[10px] font-black shadow-sm shadow-orange-500/40 whitespace-nowrap">
                      <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-85" />
                        <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-white" />
                      </span>
                      <span>รอบันทึก</span>
                    </span>
                  )}
                  {isMissed && (
                    <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-gradient-to-r from-rose-500 to-pink-600 text-white text-[8.5px] sm:text-[10px] font-black shadow-sm shadow-rose-500/35 whitespace-nowrap">
                      <XCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0" />
                      <span>ยังไม่ลง</span>
                    </span>
                  )}
                  {slot.status === 'upcoming' && (
                    <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-full bg-sky-100/90 text-sky-700 border border-sky-200/90 text-[8.5px] sm:text-[10px] font-extrabold whitespace-nowrap">
                      <Clock className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-sky-500 shrink-0" />
                      <span>รอเวลา</span>
                    </span>
                  )}
                </div>
              </div>

              {/* Mobile-only compact time window */}
              <div className="relative z-10 sm:hidden text-[8.5px] font-bold text-slate-600 truncate leading-tight">
                {windowLabel}
              </div>

              {/* Bottom Row: Compact OEE Summary or Machine Chips */}
              {scope === 'all' ? (
                <div className="relative z-10 flex items-center justify-between gap-1 pt-1 border-t border-black/5 min-w-0">
                  <div className="flex flex-wrap gap-0.5 sm:gap-1 min-w-0">
                    {machines.map((m) => {
                      const done = slot.recordedMachineIds.has(m.id);
                      return (
                        <span
                          key={m.id}
                          className={`px-1 sm:px-1.5 py-0.5 rounded-full text-[7.5px] sm:text-[8.5px] font-mono font-black leading-none transition-transform ${
                            done
                              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-2xs'
                              : 'bg-white/85 text-slate-400 border border-slate-200/90'
                          }`}
                        >
                          {m.shortName || m.id}
                        </span>
                      );
                    })}
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full bg-white/85 border border-slate-200/80 text-[8.5px] sm:text-[9.5px] font-mono font-black text-slate-700 shrink-0">
                    {slot.recordedMachineIds.size}/{machines.length}
                  </span>
                </div>
              ) : (
                <div className="relative z-10 flex items-center justify-between gap-1.5 pt-1 border-t border-black/5 text-[8.5px] sm:text-[10px] font-bold min-w-0">
                  {isRecorded && slot.latestRecord ? (
                    <>
                      <span className="hidden sm:inline truncate text-emerald-800/90 font-semibold">
                        {slot.latestRecord.operator || '-'}
                      </span>
                      <span className="inline-flex items-center gap-1 px-1.5 sm:px-2 py-0.5 rounded-full bg-white/90 border border-emerald-200/90 font-mono font-black text-emerald-700 truncate sm:shrink-0 shadow-2xs">
                        OEE {slot.avgOeePct?.toFixed(1)}%
                        <span className="hidden sm:inline text-teal-600">
                          • {Math.round(slot.totalGoodKg).toLocaleString()} kg
                        </span>
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="hidden sm:inline text-slate-600 truncate font-semibold">
                        {isDue
                          ? 'กำลังทำงานในกะนี้'
                          : isMissed
                          ? `ไม่มีข้อมูล ${formatYMDToDMY(viewDate || todayYMD)}`
                          : 'รอเข้ากะ'}
                      </span>
                      <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-white/90 border border-indigo-200/90 text-[8.5px] sm:text-[9.5px] font-black text-indigo-600 group-hover:bg-gradient-to-r group-hover:from-indigo-500 group-hover:to-fuchsia-500 group-hover:text-white group-hover:border-transparent transition-all truncate sm:shrink-0 shadow-2xs">
                        เลือก {slot.shiftKey} →
                      </span>
                    </>
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default OeeShiftIndicatorCard;
