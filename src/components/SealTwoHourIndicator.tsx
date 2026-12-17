import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  CalendarDays,
  Check,
  Clock,
  Cpu,
  X,
} from 'lucide-react';
import { InspectionRecord } from '../types';
import { MACHINES, MachineOption, getMachineShortLabel, isSameMachineName, pad, recordOk } from '../constants/packing';

export interface TwoHourSlotInfo {
  slotIndex: number; // 0..11
  startHour: number; // 0, 2, 4, ..., 22
  endHour: number; // 2, 4, 6, ..., 24
  shortLabel: string; // e.g. "08:00-10:00"
  compactLabel: string; // e.g. "08-10"
  isInActiveShift: boolean;
  status: 'checked' | 'due' | 'missed' | 'upcoming';
  records: InspectionRecord[];
  latestTime: string | null;
  hasFail: boolean;
  checkedMachinesCount: number;
}

export interface TwoHourScheduleSummary {
  targetDate: string;
  currentSlotIndex: number;
  currentSlot: TwoHourSlotInfo;
  remainingMinutesInCurrentSlot: number;
  slots: TwoHourSlotInfo[];
  checkedCount: number;
  missedCount: number;
}

export const getLocalTodayYMD = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const parseRecordLocalDate = (rec: InspectionRecord): Date | null => {
  if (rec.datetime) {
    const d = new Date(rec.datetime);
    if (!isNaN(d.getTime())) return d;
  }
  return null;
};

const isHourInShift = (startHour: number, shift: string, shiftType: '8h' | '12h'): boolean => {
  if (shiftType === '12h') {
    if (shift === 'A') return startHour >= 8 && startHour < 20;
    return startHour >= 20 || startHour < 8;
  }
  if (shift === 'A') return startHour >= 8 && startHour < 16;
  if (shift === 'B') return startHour >= 16 && startHour < 24;
  return startHour >= 0 && startHour < 8;
};

export const computeTwoHourSchedule = (params: {
  records: InspectionRecord[];
  machineName: string;
  scope: 'machine' | 'all';
  targetDate: string;
  shift: string;
  shiftType: '8h' | '12h';
  now: Date;
}): TwoHourScheduleSummary => {
  const { records, machineName, scope, targetDate, shift, shiftType, now } = params;
  const todayYMD = getLocalTodayYMD(now);
  const isToday = targetDate === todayYMD;
  const isPastDate = targetDate < todayYMD;
  const currentSlotIndex = Math.floor(now.getHours() / 2);
  const slotEndMinutes = (currentSlotIndex + 1) * 120;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();
  const remainingMinutesInCurrentSlot = Math.max(0, slotEndMinutes - currentMinutes);

  const buckets: InspectionRecord[][] = Array.from({ length: 12 }, () => []);

  for (let i = 0; i < records.length; i++) {
    const r = records[i];
    if (!r) continue;
    if (scope === 'machine' && !isSameMachineName(r.machine, machineName)) continue;

    const dt = parseRecordLocalDate(r);
    if (!dt) continue;
    const recYMD = getLocalTodayYMD(dt);
    if (recYMD !== targetDate) continue;

    const slotIdx = Math.min(11, Math.max(0, Math.floor(dt.getHours() / 2)));
    buckets[slotIdx].push(r);
  }

  let checkedCount = 0;
  let missedCount = 0;

  const slots: TwoHourSlotInfo[] = buckets.map((slotRecords, idx) => {
    const startHour = idx * 2;
    const endHour = startHour + 2;
    const shortLabel = `${pad(startHour)}:00-${pad(endHour)}:00`;
    const compactLabel = `${pad(startHour)}-${pad(endHour)}`;
    const isInActiveShift = isHourInShift(startHour, shift, shiftType);

    const sorted = [...slotRecords].sort((a, b) => {
      const ta = parseRecordLocalDate(a)?.getTime() || 0;
      const tb = parseRecordLocalDate(b)?.getTime() || 0;
      return tb - ta;
    });

    const latestDt = sorted[0] ? parseRecordLocalDate(sorted[0]) : null;
    const latestTime = latestDt ? `${pad(latestDt.getHours())}:${pad(latestDt.getMinutes())}` : null;
    const hasFail = sorted.some((rec) => !recordOk(rec));
    const checkedMachinesCount = new Set(sorted.map((rec) => rec.machine)).size;

    let status: TwoHourSlotInfo['status'];
    if (sorted.length > 0) {
      status = 'checked';
      checkedCount++;
    } else if (isPastDate || (isToday && idx < currentSlotIndex)) {
      status = 'missed';
      missedCount++;
    } else if (isToday && idx === currentSlotIndex) {
      status = 'due';
    } else {
      status = 'upcoming';
    }

    return {
      slotIndex: idx,
      startHour,
      endHour,
      shortLabel,
      compactLabel,
      isInActiveShift,
      status,
      records: sorted,
      latestTime,
      hasFail,
      checkedMachinesCount,
    };
  });

  return {
    targetDate,
    currentSlotIndex,
    currentSlot: slots[currentSlotIndex],
    remainingMinutesInCurrentSlot,
    slots,
    checkedCount,
    missedCount,
  };
};

export interface SealTwoHourIndicatorProps {
  records: InspectionRecord[];
  selectedMachine: number;
  shift: string;
  shiftType: '8h' | '12h';
  now: Date;
  cardBg: string;
  machines?: MachineOption[];
}

export const SealTwoHourIndicatorCard: React.FC<SealTwoHourIndicatorProps> = ({
  records,
  selectedMachine,
  shift,
  shiftType,
  now,
  cardBg,
  machines = MACHINES,
}) => {
  const todayYMD = getLocalTodayYMD(now);
  const [selectedDate, setSelectedDate] = useState<string>(todayYMD);
  const [scope, setScope] = useState<'machine' | 'all'>('machine');

  useEffect(() => {
    setSelectedDate((prev) => (prev === '' ? todayYMD : prev));
  }, [todayYMD]);

  const activeMachineObj = machines.find((m) => m.id === selectedMachine) || machines[0];

  const summary = useMemo(
    () =>
      computeTwoHourSchedule({
        records,
        machineName: activeMachineObj.name,
        scope,
        targetDate: selectedDate || todayYMD,
        shift,
        shiftType,
        now,
      }),
    [records, activeMachineObj.name, scope, selectedDate, todayYMD, shift, shiftType, now]
  );

  const isTodaySelected = (selectedDate || todayYMD) === todayYMD;
  const totalMachines = machines.length;

  return (
    <div
      className={`rounded-2xl backdrop-blur-2xl border px-3 py-2.5 glass-sheen transition-all duration-300 space-y-2 ${cardBg}`}
    >
      {/* Compact Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-amber-500 to-orange-600 text-white flex items-center justify-center shrink-0">
            <AlarmClock className="w-3.5 h-3.5" />
          </div>
          <h3 className="text-xs font-black text-slate-900 font-display">
            เวลาตรวจทุก 2 ชม.
          </h3>
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold text-white"
            style={{ backgroundColor: scope === 'machine' ? activeMachineObj.color : '#475569' }}
          >
            {scope === 'machine' ? getMachineShortLabel(activeMachineObj) : `ทุกเครื่อง (${totalMachines})`}
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            ตรวจ {summary.checkedCount}
          </span>
          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-black">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
            ไม่ตรวจ {summary.missedCount}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Compact Scope Toggle */}
          <div className="p-0.5 rounded-lg bg-slate-100 border border-slate-200 flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => setScope('machine')}
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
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
              className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition ${
                scope === 'all'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              ทุกเครื่อง
            </button>
          </div>

          {/* Compact Date Selector */}
          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-0.5">
            <CalendarDays className="w-3 h-3 text-blue-600 shrink-0" />
            <input
              type="date"
              aria-label="เลือกวันที่ตรวจสอบสถานะทุก 2 ชม."
              value={selectedDate || todayYMD}
              onChange={(e) => setSelectedDate(e.target.value || todayYMD)}
              className="text-[10px] font-mono font-bold text-slate-800 bg-transparent focus:outline-none"
            />
            {!isTodaySelected && (
              <button
                type="button"
                onClick={() => setSelectedDate(todayYMD)}
                className="text-[9px] font-black px-1 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200"
              >
                วันนี้
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 12 x 2-Hour Vibrant Colored Circles Timeline (2 rows of 6 on mobile, 1 row of 12 on md+) */}
      <div className="pt-1 pb-0.5">
        <div className="relative grid grid-cols-6 md:grid-cols-12 gap-x-1 gap-y-2.5 sm:gap-x-2 sm:gap-y-3 md:gap-1.5 lg:gap-2 pt-1.5 pb-0.5">
          {/* Colorful Connecting Rail (single-row desktop/tablet) */}
          <div
            aria-hidden="true"
            className="hidden md:block pointer-events-none absolute left-5 right-5 md:top-[24.5px] lg:top-[28.5px] h-[3.5px] rounded-full bg-gradient-to-r from-cyan-300/80 via-fuchsia-300/80 to-amber-300/80"
          />

          {summary.slots.map((slot) => {
            const isChecked = slot.status === 'checked';
            const isDue = slot.status === 'due';
            const isMissed = slot.status === 'missed';

            const circleStyle = isChecked
              ? 'bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-500 text-white shadow-[0_6px_16px_-3px_rgba(16,185,129,0.58)] ring-2 ring-white'
              : isDue
              ? 'bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-white shadow-[0_8px_20px_-3px_rgba(249,115,22,0.65)] ring-[3px] ring-amber-200 scale-105'
              : isMissed
              ? 'bg-gradient-to-br from-rose-400 via-pink-500 to-fuchsia-600 text-white shadow-[0_6px_16px_-3px_rgba(244,63,94,0.52)] ring-2 ring-white'
              : 'bg-gradient-to-br from-white via-sky-50 to-indigo-100/90 text-sky-400 border-2 border-dashed border-sky-300/90 shadow-xs';

            const activeShiftRing =
              slot.isInActiveShift && !isDue
                ? 'ring-[2.5px] ring-indigo-400/80 ring-offset-1 ring-offset-white'
                : '';

            const timePillStyle = isChecked
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200/90'
              : isDue
              ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white border-transparent shadow-xs shadow-orange-400/40'
              : isMissed
              ? 'bg-rose-50 text-rose-700 border-rose-200/90'
              : 'bg-white/85 text-slate-500 border-slate-200/90';

            const titleDetail = isChecked
              ? `${slot.shortLabel} น. • มีการตรวจ\n` +
                slot.records
                  .slice(0, 4)
                  .map((rec) => `${rec.machine} • ${rec.operator || '-'}`)
                  .join('\n')
              : isDue
              ? `รอบตรวจปัจจุบัน (${slot.shortLabel} น.) รอตรวจ • เหลือ ${summary.remainingMinutesInCurrentSlot} นาที`
              : isMissed
              ? `${slot.shortLabel} น. • ไม่ตรวจ (ไม่มีข้อมูล)`
              : `${slot.shortLabel} น. • ยังไม่ถึงเวลา`;

            return (
              <div
                key={slot.slotIndex}
                title={titleDetail}
                className="group relative z-10 flex flex-col items-center gap-1 min-w-0 select-none"
              >
                {/* Glossy Colored Circle Orb */}
                <div className="relative flex items-center justify-center">
                  {isDue && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute -inset-1 rounded-full bg-amber-400/45 animate-ping"
                    />
                  )}
                  <div
                    className={`relative w-9 h-9 sm:w-11 sm:h-11 md:w-10 md:h-10 lg:w-12 lg:h-12 rounded-full flex items-center justify-center transition-all duration-200 group-hover:scale-110 group-hover:-translate-y-0.5 ${circleStyle} ${activeShiftRing}`}
                  >
                    {/* Top glossy sheen highlight */}
                    {slot.status !== 'upcoming' && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-2 top-1 h-1.5 sm:h-2 rounded-full bg-white/35 blur-[0.5px]"
                      />
                    )}

                    {isChecked && <Check className="w-4 h-4 sm:w-5 sm:h-5 lg:w-5.5 lg:h-5.5 stroke-[3] drop-shadow-xs" />}
                    {isDue && <AlarmClock className="w-4 h-4 sm:w-5 sm:h-5 lg:w-5.5 lg:h-5.5 stroke-[2.4] animate-pulse drop-shadow-xs" />}
                    {isMissed && <X className="w-4 h-4 sm:w-5 sm:h-5 lg:w-5.5 lg:h-5.5 stroke-[3] drop-shadow-xs" />}
                    {slot.status === 'upcoming' && <Clock className="w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-4.5 lg:h-4.5 stroke-[2.2]" />}

                    {/* Out-of-spec alert dot */}
                    {slot.hasFail && (
                      <span
                        title="พบค่าหลุดสเปค"
                        className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 sm:w-3 sm:h-3 rounded-full bg-rose-500 ring-2 ring-white animate-pulse shadow-sm"
                      />
                    )}

                    {/* Active shift badge */}
                    {slot.isInActiveShift && (
                      <span
                        title={`กะ ${shift}`}
                        className="absolute -bottom-1 -right-1 w-3.5 h-3.5 sm:w-4 sm:h-4 lg:w-[18px] lg:h-[18px] rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 text-white text-[7.5px] sm:text-[8.5px] lg:text-[9px] font-black flex items-center justify-center ring-2 ring-white shadow-sm"
                      >
                        {shift}
                      </span>
                    )}
                  </div>
                </div>

                {/* Time Pill */}
                <span
                  className={`px-1 sm:px-1.5 py-0.5 rounded-full border font-mono text-[8px] sm:text-[9.5px] font-black tracking-tight leading-none whitespace-nowrap transition-transform duration-200 group-hover:scale-105 ${timePillStyle}`}
                >
                  {slot.compactLabel}
                </span>

                {/* Ultra-concise Status Caption */}
                <span className="text-[7.5px] sm:text-[9px] font-extrabold leading-none whitespace-nowrap truncate max-w-full">
                  {isChecked ? (
                    <span className="font-mono text-emerald-700">
                      {scope === 'all' ? `${slot.checkedMachinesCount}/${totalMachines}` : slot.latestTime || 'ตรวจแล้ว'}
                    </span>
                  ) : isDue ? (
                    <span className="text-orange-600">รอตรวจ</span>
                  ) : isMissed ? (
                    <span className="text-rose-600">ไม่ตรวจ</span>
                  ) : (
                    <span className="text-slate-400 font-semibold">รอเวลา</span>
                  )}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default SealTwoHourIndicatorCard;
