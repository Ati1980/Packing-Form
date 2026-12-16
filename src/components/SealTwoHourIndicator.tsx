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

      {/* Compact 12 x 2-Hour Indicator Strip (6 cols x 2 rows) */}
      <div className="grid grid-cols-6 gap-1 sm:gap-1.5">
        {summary.slots.map((slot) => {
          const isChecked = slot.status === 'checked';
          const isDue = slot.status === 'due';
          const isMissed = slot.status === 'missed';

          const cardStyle = isChecked
            ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
            : isDue
            ? 'bg-amber-50 border-amber-400 text-amber-950 ring-1 ring-amber-400/50'
            : isMissed
            ? 'bg-rose-50/90 border-rose-300 text-rose-950'
            : 'bg-slate-50/80 border-slate-200/90 text-slate-500';

          const shiftBorder = slot.isInActiveShift && !isDue ? 'ring-1 ring-blue-400/45' : '';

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
              className={`min-w-0 rounded-lg sm:rounded-xl border px-1 py-1 sm:px-2 sm:py-1 transition-all flex flex-col gap-0.5 ${cardStyle} ${shiftBorder}`}
            >
              {/* Top line: compact time + status icon */}
              <div className="flex items-center justify-between gap-0.5 min-w-0">
                <span className="font-mono text-[8.5px] sm:text-[10px] font-black tracking-tighter sm:tracking-tight whitespace-nowrap">
                  {slot.compactLabel}
                </span>
                {isChecked && <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-600 shrink-0" />}
                {isDue && (
                  <span className="relative flex h-1.5 w-1.5 sm:h-2 sm:w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-500 opacity-75" />
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 sm:h-2 sm:w-2 bg-amber-600" />
                  </span>
                )}
                {isMissed && <XCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-rose-600 shrink-0" />}
                {slot.status === 'upcoming' && <Clock className="w-2.5 h-2.5 text-slate-400 shrink-0" />}
              </div>

              {/* Bottom line: ultra-concise status */}
              <div className="flex items-center justify-between gap-0.5 text-[7.5px] sm:text-[9px] font-bold leading-tight min-w-0">
                {isChecked ? (
                  <span className="font-mono text-emerald-700 truncate">
                    {scope === 'all' ? (
                      <>
                        {slot.checkedMachinesCount}/{totalMachines}
                        <span className="hidden sm:inline"> เครื่อง</span>
                      </>
                    ) : (
                      <>
                        <span className="hidden sm:inline">✔ </span>
                        {slot.latestTime || '-'}
                      </>
                    )}
                  </span>
                ) : isDue ? (
                  <span className="text-amber-800 truncate">รอตรวจ</span>
                ) : isMissed ? (
                  <span className="text-rose-700 truncate">ไม่ตรวจ</span>
                ) : (
                  <span className="text-slate-400 truncate">รอเวลา</span>
                )}
                {slot.hasFail ? (
                  <span className="w-1 h-1 sm:w-1.5 sm:h-1.5 rounded-full bg-rose-500 shrink-0" title="พบค่าหลุดสเปค" />
                ) : slot.isInActiveShift ? (
                  <span className="text-[7px] sm:text-[8px] font-black text-blue-600 shrink-0">{shift}</span>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default SealTwoHourIndicatorCard;
