import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ClipboardEdit,
  Clock,
  CloudUpload,
  Factory,
  FileSpreadsheet,
  History,
  Inbox,
  ListCheck,
  MessageSquare,
  RotateCcw,
  RotateCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  Wrench
} from 'lucide-react';
import { DailyEventRecord } from '../types';
import { DatabaseService } from '../services/database';
import {
  Modern24HTimeInput,
  addMinutesTo24H,
  isValid24HTime,
  normalize24HOnBlur
} from './Modern24HTimeInput';
import DeletePinModal from './DeletePinModal';
import ViewSwitcherTabs, { ViewSwitcherTheme } from './ViewSwitcherTabs';
import { isSameMachineName } from '../constants/packing';

export interface EventMachineOption {
  id: number;
  name: string;
  shortName: string;
  color: string;
}

export const EVENT_MACHINES: EventMachineOption[] = [
  { id: 1, name: 'เครื่องบรรจุ 1 Kg 1', shortName: 'เครื่องบรรจุ 1 Kg 1', color: '#ef4444' },
  { id: 2, name: 'เครื่องบรรจุ 1 Kg 2', shortName: 'เครื่องบรรจุ 1 Kg 2', color: '#f59e0b' },
  { id: 3, name: 'เครื่องบรรจุ 1 Kg 3', shortName: 'เครื่องบรรจุ 1 Kg 3', color: '#eab308' },
  { id: 4, name: 'เครื่องบรรจุ 1 Kg 4', shortName: 'เครื่องบรรจุ 1 Kg 4', color: '#10b981' },
  { id: 5, name: 'เครื่องบรรจุ 1 Kg 5', shortName: 'เครื่องบรรจุ 1 Kg 5', color: '#3b82f6' },
  { id: 6, name: 'เครื่องบรรจุ 1 Kg 6', shortName: 'เครื่องบรรจุ 1 Kg 6', color: '#8b5cf6' },
  { id: 7, name: 'เครื่องบรรจุ 1 Kg 7', shortName: 'เครื่องบรรจุ 1 Kg 7', color: '#ec4899' },
  { id: 8, name: 'BIB 1', shortName: 'BIB 1', color: '#06b6d4' },
  { id: 9, name: 'BIB 2', shortName: 'BIB 2', color: '#0ea5e9' },
  { id: 10, name: 'BIB 3', shortName: 'BIB 3', color: '#6366f1' },
  { id: 11, name: 'ระบบลำเลียง', shortName: 'ระบบลำเลียง', color: '#14b8a6' },
  { id: 12, name: 'Robot', shortName: 'Robot', color: '#7c3aed' },
  { id: 13, name: 'รอน้ำตาล', shortName: 'รอน้ำตาล', color: '#f97316' },
  { id: 14, name: 'อื่นๆ', shortName: 'อื่นๆ', color: '#64748b' }
];

export const DEMER_EVENT_MACHINES: EventMachineOption[] = [
  { id: 3, name: 'เครื่องบรรจุ 1Kg Demer', shortName: 'เครื่องบรรจุ 1Kg Demer', color: '#eab308' }
];

const BASE_FILTER_YEARS = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033, 2034, 2035, 2036];

const QUICK_DOWNTIME_REASONS = [
  'ฟิล์มติด / เปลี่ยนม้วนฟิล์ม',
  'ซีลไม่ติด / ปรับอุณหภูมิ',
  'น้ำหนักเกิน/ขาด (Checkweigher)',
  'เซ็นเซอร์ขัดข้อง',
  'รอน้ำตาลจากไซโล',
  'เปลี่ยนขนาด/ล้างเครื่อง'
];

const QUICK_SOLUTIONS = [
  'ปรับตั้งค่า / รีเซ็ตเครื่อง',
  'เปลี่ยนม้วนฟิล์ม / จัดแนวฟิล์มใหม่',
  'ทำความสะอาดเซ็นเซอร์ / หัวซีล',
  'แจ้งช่างซ่อมบำรุง (MT)',
  'ปรับอุณหภูมิ / ความเร็วเครื่อง',
  'ตรวจสอบน้ำหนัก / คัดแยกสินค้า'
];

interface InspectorOption {
  name: string;
  emoji: string;
  color: string;
  badge: string;
}

interface DailyEventViewProps {
  events: DailyEventRecord[];
  setEvents: React.Dispatch<React.SetStateAction<DailyEventRecord[]>>;
  inspectors: InspectorOption[];
  cardBg: string;
  inputBg: string;
  showToast: (msg: string) => void;
  onSavedSuccess?: (msg: string) => void;
  getDefaultShiftTypeByDate: (date?: Date | string) => '8h' | '12h';
  defaultOperator?: string;
  eventMachines?: EventMachineOption[];
  onRefreshFromSheet?: () => Promise<void> | void;
  onBackupToSheet?: () => Promise<void> | void;
  isSyncingSheet?: boolean;
  isBackingUpSheet?: boolean;
  targetSheetName?: string;
  sheetSubtitle?: string;
  themeTone?: ViewSwitcherTheme;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

const getCurrentHHmm = (): string => {
  const now = new Date();
  return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
};

const getTodayYMD = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const formatDateDMY = (ymd: string): string => {
  if (!ymd || !/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd || '-';
  const [y, m, d] = ymd.split('-');
  return `${d}/${m}/${y}`;
};

export const calculateDowntimeMinutes = (startTime: string, endTime: string): number => {
  if (!startTime || !endTime || !startTime.includes(':') || !endTime.includes(':')) return 0;
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if ([sh, sm, eh, em].some(v => Number.isNaN(v))) return 0;
  const startTotal = sh * 60 + sm;
  let endTotal = eh * 60 + em;
  if (endTotal < startTotal) {
    endTotal += 24 * 60;
  }
  return Math.max(0, endTotal - startTotal);
};

export const DailyEventView: React.FC<DailyEventViewProps> = ({
  events,
  setEvents,
  inspectors,
  cardBg,
  inputBg,
  showToast,
  onSavedSuccess,
  getDefaultShiftTypeByDate,
  defaultOperator = '',
  eventMachines = EVENT_MACHINES,
  onRefreshFromSheet,
  onBackupToSheet,
  isSyncingSheet = false,
  isBackingUpSheet = false,
  targetSheetName,
  sheetSubtitle,
  themeTone = 'default',
}) => {
  const [eventMachine, setEventMachine] = useState<string>(eventMachines[0].name);
  const [otherMachineText, setOtherMachineText] = useState<string>('');
  const [eventDate, setEventDate] = useState<string>(() => getTodayYMD());
  const [eventShift, setEventShift] = useState<'A' | 'B' | 'C'>('A');
  const [eventShiftType, setEventShiftType] = useState<'8h' | '12h'>(() => getDefaultShiftTypeByDate());
  const [eventOperator, setEventOperator] = useState<string>(defaultOperator);
  const [startTime, setStartTime] = useState<string>('');
  const [endTime, setEndTime] = useState<string>('');
  const [detail, setDetail] = useState<string>('');
  const [solution, setSolution] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isSyncingFirebase, setIsSyncingFirebase] = useState<boolean>(false);
  const [pendingDeleteEvent, setPendingDeleteEvent] = useState<DailyEventRecord | null>(null);

  const [eventSubTab, setEventSubTab] = useState<'form' | 'history' | 'dashboard'>('form');

  // Filters & actions for recorded table (Matches all 3 forms)
  const [filterYear, setFilterYear] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterMachine, setFilterMachine] = useState<string>('all');
  const [filterShift, setFilterShift] = useState<string>('all');
  const [filterOperator, setFilterOperator] = useState<string>('all');

  const durationMin = useMemo(
    () => (isValid24HTime(startTime) && isValid24HTime(endTime) ? calculateDowntimeMinutes(startTime, endTime) : 0),
    [startTime, endTime]
  );

  const namedMachineSet = useMemo(
    () => new Set(eventMachines.filter(m => m.name !== 'อื่นๆ').map(m => m.name)),
    [eventMachines]
  );

  const availableYears = useMemo(() => {
    const yrs = new Set<number>(BASE_FILTER_YEARS);
    events.forEach(ev => {
      const y = Number((ev.eventDate || ev.datetime || '').slice(0, 4));
      if (!Number.isNaN(y) && y >= 2020 && y <= 2100) yrs.add(y);
    });
    return Array.from(yrs).sort((a, b) => a - b);
  }, [events]);

  const operatorOptions = useMemo(() => {
    const names = new Set(inspectors.map(i => i.name));
    events.forEach(ev => {
      if (ev.operator && ev.operator.trim()) names.add(ev.operator.trim());
    });
    return Array.from(names);
  }, [inspectors, events]);

  const filteredEvents = useMemo(() => {
    return events.filter(ev => {
      if (filterYear !== 'all') {
        const y = (ev.eventDate || ev.datetime || '').slice(0, 4);
        if (y !== filterYear) return false;
      }
      if (filterDate && ev.eventDate !== filterDate) return false;
      if (filterMachine === '__other__') {
        if (namedMachineSet.has(ev.machine)) return false;
      } else if (filterMachine !== 'all' && !isSameMachineName(ev.machine, filterMachine)) {
        return false;
      }
      if (filterShift !== 'all' && ev.shift !== filterShift) return false;
      if (filterOperator !== 'all' && ev.operator !== filterOperator) return false;
      return true;
    });
  }, [events, filterYear, filterDate, filterMachine, filterShift, filterOperator, namedMachineSet]);

  const hasActiveFilters =
    filterYear !== 'all' ||
    Boolean(filterDate) ||
    filterMachine !== 'all' ||
    filterShift !== 'all' ||
    filterOperator !== 'all';

  const totalDowntimeMinutes = useMemo(
    () => filteredEvents.reduce((sum, ev) => sum + (Number(ev.durationMin) || 0), 0),
    [filteredEvents]
  );

  const selectedMachineMeta =
    eventMachines.find(m => m.name === eventMachine) || eventMachines[0];

  const handleAppendReason = (reason: string) => {
    setDetail(prev => {
      const trimmed = prev.trim();
      if (!trimmed) return reason;
      if (trimmed.includes(reason)) return prev;
      return `${trimmed}, ${reason}`;
    });
  };

  const handleAppendSolution = (sol: string) => {
    setSolution(prev => {
      const trimmed = prev.trim();
      if (!trimmed) return sol;
      if (trimmed.includes(sol)) return prev;
      return `${trimmed}, ${sol}`;
    });
  };

  const handleResetForm = () => {
    setStartTime('');
    setEndTime('');
    setDetail('');
    setSolution('');
    setOtherMachineText('');
  };

  const handleSubmitEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (!eventOperator.trim()) {
      showToast('กรุณาเลือกชื่อผู้บันทึก');
      return;
    }
    if (eventMachine === 'อื่นๆ' && !otherMachineText.trim()) {
      showToast('กรุณาระบุชื่อเครื่องจักร / รายการอื่นๆ');
      return;
    }
    const normStart = isValid24HTime(startTime) ? startTime : normalize24HOnBlur(startTime);
    const normEnd = isValid24HTime(endTime) ? endTime : normalize24HOnBlur(endTime);
    if (!isValid24HTime(normStart) || !isValid24HTime(normEnd)) {
      showToast('กรุณาระบุเวลาเริ่มต้นและเวลาสิ้นสุดรูปแบบ 24 ชั่วโมง (เช่น 08:30 - 14:45)');
      return;
    }
    if (!detail.trim()) {
      showToast('กรุณากรอกรายละเอียดว่าเป็นอะไร / สาเหตุการหยุด');
      return;
    }

    const finalMachineName =
      eventMachine === 'อื่นๆ'
        ? `อื่นๆ: ${otherMachineText.trim()}`.slice(0, 100)
        : eventMachine;
    const computedDuration = calculateDowntimeMinutes(normStart, normEnd);

    setIsSubmitting(true);
    try {
      const isoDt = `${eventDate}T${normStart}:00`;
      const newRecord: DailyEventRecord = {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        machine: finalMachineName,
        eventDate,
        datetime: new Date(isoDt).toString() === 'Invalid Date' ? new Date().toISOString() : isoDt,
        shift: eventShift,
        shiftType: eventShiftType,
        operator: eventOperator.trim(),
        startTime: normStart,
        endTime: normEnd,
        durationMin: computedDuration,
        detail: detail.trim().slice(0, 1000),
        solution: solution.trim().slice(0, 1000)
      };

      const res = await DatabaseService.submitDailyEvent(newRecord);
      setEvents(prev => [res.saved, ...prev.filter(item => item.id !== res.saved.id)]);
      handleResetForm();
      const sheetLabel = res.targetSheet || targetSheetName || 'Downtime_log_1KG';
      if (res.synced && res.syncedToSheet) {
        onSavedSuccess?.(
          `บันทึกเหตุการณ์ & เวลาหยุดของ ${finalMachineName} (${computedDuration} นาที) ลง Firebase และชีต ${sheetLabel} เรียบร้อยแล้ว`
        );
        showToast(`บันทึกรายการเวลาหยุด (${computedDuration} นาที) ลง Firebase & ${sheetLabel} สำเร็จ ✔`);
      } else if (res.syncedToSheet) {
        onSavedSuccess?.(
          `บันทึกเหตุการณ์ & เวลาหยุดของ ${finalMachineName} (${computedDuration} นาที) ลงชีต ${sheetLabel} เรียบร้อยแล้ว`
        );
        showToast(`บันทึกรายการเวลาหยุด (${computedDuration} นาที) ลงชีต ${sheetLabel} สำเร็จ ✔`);
      } else if (res.synced) {
        onSavedSuccess?.(
          `บันทึกเหตุการณ์ & เวลาหยุดของ ${finalMachineName} (${computedDuration} นาที) ลง Firebase เรียบร้อยแล้ว`
        );
        showToast(`บันทึกรายการเวลาหยุด (${computedDuration} นาที) ลง Firebase สำเร็จ ✔`);
      } else {
        showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์เมื่อออนไลน์)');
      }
    } catch {
      showToast('ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSyncFirebase = async () => {
    if (isSyncingFirebase) return;
    setIsSyncingFirebase(true);
    try {
      const latest = await DatabaseService.fetchDailyEvents();
      setEvents(latest);
      showToast(`ซิงค์ข้อมูลเหตุการณ์รายวันจาก Firebase สำเร็จ (${latest.length} รายการ) ✔`);
    } catch {
      showToast('ไม่สามารถเชื่อมต่อ Firebase เพื่อซิงค์ข้อมูลได้');
    } finally {
      setIsSyncingFirebase(false);
    }
  };

  const handleDeleteOne = async (ev: DailyEventRecord) => {
    setEvents(prev => prev.filter(item => item.id !== ev.id));
    await DatabaseService.deleteDailyEvent(ev);
    showToast('ลบรายการเหตุการณ์แล้ว');
  };

  const handleExportCsv = () => {
    if (filteredEvents.length === 0) {
      showToast('ยังไม่มีรายการสำหรับส่งออก CSV');
      return;
    }
    const headers = [
      '#',
      'วันที่',
      'กะ',
      'ระยะเวลากะ',
      'ผู้บันทึก',
      'รายการ (13 รายการ)',
      'เริ่มต้น',
      'สิ้นสุด',
      'รวม (นาที)',
      'รายละเอียดว่าเป็นอะไร',
      'แนวทางแก้ไข'
    ];
    const escapeCsv = (val: string | number) => {
      const s = String(val ?? '').replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filteredEvents.map((ev, idx) =>
      [
        idx + 1,
        formatDateDMY(ev.eventDate),
        `กะ ${ev.shift}`,
        ev.shiftType === '12h' ? '12 ชม.' : '8 ชม.',
        ev.operator,
        ev.machine,
        ev.startTime,
        ev.endTime,
        ev.durationMin,
        ev.detail,
        ev.solution || ''
      ]
        .map(escapeCsv)
        .join(',')
    );
    const csvContent = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Daily_Downtime_Events_${getTodayYMD()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('ส่งออก Excel (CSV) สำเร็จ ✔');
  };

  const renderFilterBar = () => (
    <>
      <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5`}>
        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
          <select
            value={filterYear}
            onChange={e => {
              const val = e.target.value;
              setFilterYear(val);
              if (val !== 'all' && filterDate && !filterDate.startsWith(val)) {
                setFilterDate('');
              }
            }}
            className="w-full text-xs font-bold border border-slate-200 rounded-xl p-2 bg-white text-slate-900"
          >
            <option value="all">All (ทุกปี)</option>
            {availableYears.map(y => (
              <option key={y} value={String(y)}>{y}</option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
            <button
              type="button"
              onClick={() => setFilterDate(filterDate ? '' : getTodayYMD())}
              className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                !filterDate
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
            >
              {!filterDate ? '✓ All (ทั้งหมด)' : 'All'}
            </button>
          </div>
          <input
            type="date"
            value={filterDate}
            onChange={e => setFilterDate(e.target.value)}
            className="w-full text-xs font-mono font-bold border border-slate-200 rounded-xl p-2 bg-white text-slate-900"
          />
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร / รายการ</label>
          <select
            value={filterMachine}
            onChange={e => setFilterMachine(e.target.value)}
            className="w-full text-xs font-bold border border-slate-200 rounded-xl p-2 bg-white text-slate-900"
          >
            <option value="all">{eventMachines.length === 1 ? 'All (ทั้งหมด)' : 'All (ทุกเครื่อง / 13 รายการ)'}</option>
            {eventMachines.map(m => (
              <option key={m.id} value={m.name === 'อื่นๆ' ? '__other__' : m.name}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
          <select
            value={filterShift}
            onChange={e => setFilterShift(e.target.value)}
            className="w-full text-xs font-bold border border-slate-200 rounded-xl p-2 bg-white text-slate-900"
          >
            <option value="all">All (ทุกกะ)</option>
            <option value="A">กะ A</option>
            <option value="B">กะ B</option>
            <option value="C">กะ C</option>
          </select>
        </div>

        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">👤 ผู้บันทึก (Operator)</label>
          <select
            value={filterOperator}
            onChange={e => setFilterOperator(e.target.value)}
            className="w-full text-xs font-bold border border-slate-200 rounded-xl p-2 bg-white text-slate-900"
          >
            <option value="all">All (ทุกคน)</option>
            {operatorOptions.map(op => {
              const ins = inspectors.find(i => i.name === op);
              return (
                <option key={op} value={op}>
                  {ins ? `${ins.emoji} ${ins.name}` : op}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-xs text-blue-800 font-bold">
          <span>กำลังกรองข้อมูล (Matched: {filteredEvents.length})</span>
          <button
            type="button"
            onClick={() => {
              setFilterYear('all');
              setFilterDate('');
              setFilterMachine('all');
              setFilterShift('all');
              setFilterOperator('all');
            }}
            className="text-rose-600 hover:underline font-black"
          >
            ล้างตัวกรอง ✕
          </button>
        </div>
      )}
    </>
  );

  const renderEventDashboard = () => {
    const totalCount = filteredEvents.length;
    const avgDuration = totalCount > 0 ? Math.round(totalDowntimeMinutes / totalCount) : 0;
    const shiftARows = filteredEvents.filter(ev => ev.shift === 'A');
    const shiftBRows = filteredEvents.filter(ev => ev.shift === 'B');
    const shiftCRows = filteredEvents.filter(ev => ev.shift === 'C');
    const withSolutionCount = filteredEvents.filter(ev => Boolean(ev.solution && ev.solution.trim())).length;
    const solutionPct = totalCount > 0 ? Math.round((withSolutionCount / totalCount) * 100) : 0;

    const machineSummaryRows = eventMachines.map(m => {
      const mRows =
        m.name === 'อื่นๆ'
          ? filteredEvents.filter(ev => !namedMachineSet.has(ev.machine))
          : filteredEvents.filter(ev => isSameMachineName(ev.machine, m.name));
      const totalMin = mRows.reduce((s, ev) => s + (Number(ev.durationMin) || 0), 0);
      const latest = mRows[0];
      return {
        id: m.id,
        name: m.name,
        color: m.color,
        count: mRows.length,
        totalMin,
        avgMin: mRows.length > 0 ? Math.round(totalMin / mRows.length) : 0,
        shiftA: mRows.filter(ev => ev.shift === 'A').length,
        shiftB: mRows.filter(ev => ev.shift === 'B').length,
        shiftC: mRows.filter(ev => ev.shift === 'C').length,
        pct: totalDowntimeMinutes > 0 ? Math.round((totalMin / totalDowntimeMinutes) * 100) : 0,
        latestLabel: latest ? `${formatDateDMY(latest.eventDate)} ${latest.startTime || ''}` : '-',
        latestOperator: latest?.operator || '-',
      };
    });

    const operatorSummaryRows = operatorOptions.map(opName => {
      const ins = inspectors.find(i => i.name === opName);
      const opRows = filteredEvents.filter(ev => ev.operator === opName);
      const totalMin = opRows.reduce((s, ev) => s + (Number(ev.durationMin) || 0), 0);
      const solved = opRows.filter(ev => Boolean(ev.solution && ev.solution.trim())).length;
      const latest = opRows[0];
      return {
        name: opName,
        emoji: ins?.emoji || '👤',
        count: opRows.length,
        totalMin,
        shiftA: opRows.filter(ev => ev.shift === 'A').length,
        shiftB: opRows.filter(ev => ev.shift === 'B').length,
        shiftC: opRows.filter(ev => ev.shift === 'C').length,
        solved,
        latestLabel: latest ? `${formatDateDMY(latest.eventDate)} ${latest.startTime || ''}` : '-',
      };
    });

    const top10LongestEvents = [...filteredEvents]
      .sort((a, b) => {
        const diff = (Number(b.durationMin) || 0) - (Number(a.durationMin) || 0);
        if (diff !== 0) return diff;
        return String(b.eventDate || '').localeCompare(String(a.eventDate || ''));
      })
      .slice(0, 10);
    const maxTopDuration = Math.max(1, Number(top10LongestEvents[0]?.durationMin) || 1);
    const top10TotalMin = top10LongestEvents.reduce((s, ev) => s + (Number(ev.durationMin) || 0), 0);

    return (
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
              <TrendingUp className="w-5 h-5 text-amber-600" />
              <span>แดชบอร์ดสรุปเหตุการณ์ & เวลาหยุดเครื่อง (Downtime Analytics)</span>
            </h3>
            <p className="text-xs text-slate-500">
              วิเคราะห์จำนวนเหตุการณ์ ระยะเวลาหยุดเครื่องแยกตามเครื่องจักร กะการทำงาน และผู้บันทึก
            </p>
          </div>
        </div>

        {renderFilterBar()}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`backdrop-blur-2xl border border-amber-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="text-[11px] font-bold text-slate-500">⚠️ จำนวนเหตุการณ์ทั้งหมด</div>
            <div className="text-2xl font-black font-mono text-amber-700 mt-1">
              {totalCount.toLocaleString()} <span className="text-xs font-sans font-bold text-slate-500">ครั้ง</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">จากข้อมูลทั้งหมดในระบบ {events.length} รายการ</div>
          </div>

          <div className={`backdrop-blur-2xl border border-rose-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>⏱️ เวลาหยุดรวมทั้งหมด</span>
              <span className="font-mono text-rose-700">เฉลี่ย {avgDuration} น./ครั้ง</span>
            </div>
            <div className="text-2xl font-black font-mono text-rose-700 mt-1">
              {totalDowntimeMinutes.toLocaleString()} <span className="text-xs font-sans font-bold text-slate-500">นาที</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              ({Math.floor(totalDowntimeMinutes / 60)} ชม. {totalDowntimeMinutes % 60} นาที)
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-blue-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="text-[11px] font-bold text-slate-500">⏰ แยกตามกะการทำงาน</div>
            <div className="grid grid-cols-3 gap-1.5 mt-1.5 text-center font-mono">
              <div className="bg-blue-50/85 border border-blue-200/80 rounded-lg py-1">
                <div className="text-[9px] text-blue-700 font-bold">กะ A</div>
                <div className="text-sm font-black text-blue-900">{shiftARows.length}</div>
              </div>
              <div className="bg-amber-50/85 border border-amber-200/80 rounded-lg py-1">
                <div className="text-[9px] text-amber-700 font-bold">กะ B</div>
                <div className="text-sm font-black text-amber-900">{shiftBRows.length}</div>
              </div>
              <div className="bg-emerald-50/85 border border-emerald-200/80 rounded-lg py-1">
                <div className="text-[9px] text-emerald-700 font-bold">กะ C</div>
                <div className="text-sm font-black text-emerald-900">{shiftCRows.length}</div>
              </div>
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-emerald-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>🛠️ ระบุแนวทางแก้ไขแล้ว</span>
              <span className="font-mono text-emerald-700">{solutionPct}%</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
              {withSolutionCount} <span className="text-xs font-sans font-bold text-slate-500">/ {totalCount} รายการ</span>
            </div>
            <div className="w-full h-2 bg-slate-100/80 rounded-full overflow-hidden mt-2">
              <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${solutionPct}%` }} />
            </div>
          </div>
        </div>

        {/* Top 10 Longest Downtime Events Ranking Card */}
        <div className={`backdrop-blur-xl border border-rose-200/90 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-rose-600 via-red-600 to-orange-600 text-white flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs sm:text-sm font-black font-display flex items-center gap-2">
              <span>🏆 10 อันดับเหตุการณ์ที่หยุดซ่อมนานที่สุด</span>
            </h4>
            <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold">
              <span className="bg-white/20 px-2.5 py-0.5 rounded-lg">Top {top10LongestEvents.length}</span>
              {top10LongestEvents.length > 0 && (
                <span className="bg-black/20 px-2.5 py-0.5 rounded-lg">
                  รวม {top10TotalMin.toLocaleString()} นาที
                </span>
              )}
            </div>
          </div>

          {top10LongestEvents.length === 0 ? (
            <div className="py-10 px-4 text-center text-slate-500 bg-white/80">
              <Inbox className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
              <p className="text-xs font-bold text-slate-600">ยังไม่มีข้อมูลเหตุการณ์ตามเงื่อนไขที่เลือก</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200/75 bg-white/85 backdrop-blur-md">
              {top10LongestEvents.map((ev, index) => {
                const dur = Number(ev.durationMin) || 0;
                const pctOfMax = Math.max(4, Math.round((dur / maxTopDuration) * 100));
                const m =
                  eventMachines.find(item => isSameMachineName(item.name, ev.machine)) ||
                  (eventMachines.length === 1 ? eventMachines[0] : undefined);
                const rank = index + 1;
                const rankBadgeClass =
                  rank === 1
                    ? 'bg-gradient-to-br from-rose-600 to-red-600 text-white shadow-sm shadow-rose-500/35 ring-2 ring-rose-200'
                    : rank === 2
                      ? 'bg-gradient-to-br from-orange-500 to-amber-600 text-white shadow-sm shadow-orange-500/30'
                      : rank === 3
                        ? 'bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-sm shadow-amber-500/30'
                        : 'bg-slate-100 text-slate-700 border border-slate-200';

                return (
                  <div
                    key={ev.id || `top-${index}`}
                    className="p-3 sm:px-4 hover:bg-rose-50/40 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div
                        className={`w-8 h-8 rounded-xl flex items-center justify-center font-mono text-xs font-black shrink-0 mt-0.5 ${rankBadgeClass}`}
                      >
                        #{rank}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg text-[11px] font-bold text-white shadow-2xs whitespace-nowrap"
                            style={{ backgroundColor: m?.color || '#64748b' }}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                            {ev.machine}
                          </span>
                          <span className="text-[11px] font-mono font-bold text-slate-700">
                            {formatDateDMY(ev.eventDate)}
                          </span>
                          <span className="text-[11px] font-mono font-semibold text-slate-500">
                            ({ev.startTime || '--:--'} – {ev.endTime || '--:--'})
                          </span>
                          <span className="px-1.5 py-0.5 rounded-md bg-blue-50 border border-blue-200/80 text-blue-800 text-[10px] font-bold">
                            กะ {ev.shift}
                          </span>
                          {ev.operator && (
                            <span className="text-[11px] font-semibold text-slate-500 truncate">
                              • {ev.operator}
                            </span>
                          )}
                        </div>

                        <p className="text-xs font-bold text-slate-800 break-words leading-snug">
                          {ev.detail || '-'}
                        </p>

                        {ev.solution && ev.solution.trim() && (
                          <p className="text-[11px] font-semibold text-emerald-700 break-words">
                            <span className="font-bold">แนวทางแก้ไข:</span> {ev.solution}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="sm:w-44 shrink-0 flex flex-row sm:flex-col items-center sm:items-end justify-between gap-1.5 pl-11 sm:pl-0">
                      <div className="flex items-baseline gap-1.5">
                        <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-mono text-xs sm:text-sm font-black whitespace-nowrap">
                          {dur.toLocaleString()} นาที
                        </span>
                        {dur >= 60 && (
                          <span className="text-[10px] font-mono font-bold text-slate-500 whitespace-nowrap">
                            ({Math.floor(dur / 60)} ชม. {dur % 60} น.)
                          </span>
                        )}
                      </div>
                      <div className="w-28 sm:w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            rank === 1
                              ? 'bg-gradient-to-r from-rose-600 to-red-500'
                              : rank <= 3
                                ? 'bg-gradient-to-r from-orange-500 to-amber-500'
                                : 'bg-rose-400'
                          }`}
                          style={{ width: `${pctOfMax}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-amber-600 via-orange-600 to-rose-600 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">⚙️ สรุปเวลาหยุดแยกตามเครื่องจักร / รายการ</h4>
            <span className="text-[11px] font-mono bg-white/20 px-2.5 py-0.5 rounded-lg font-bold">{eventMachines.length} รายการ</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-black border-b border-slate-300">
                  <th className="py-2.5 px-3 border-r border-slate-200">เครื่องจักร / รายการ</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">จำนวน (ครั้ง)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">หยุดรวม (นาที)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">เฉลี่ย (น.)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ A</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ B</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ C</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 min-w-[110px]">สัดส่วนเวลาหยุด</th>
                  <th className="py-2.5 px-3 text-center">เหตุการณ์ล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {machineSummaryRows.map(row => (
                  <tr key={row.id} className="hover:bg-amber-50/40 even:bg-slate-50/60">
                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: row.color }} />
                        {row.name}
                      </span>
                    </td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-amber-700">{row.count}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-rose-700">{row.totalMin.toLocaleString()}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-slate-600">{row.avgMin}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{row.shiftA}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{row.shiftB}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{row.shiftC}</td>
                    <td className="py-2 px-3 border-r border-slate-200">
                      <div className="flex items-center gap-1.5">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-rose-500 rounded-full" style={{ width: `${row.pct}%` }} />
                        </div>
                        <span className="text-[10px] font-mono font-bold text-slate-600 w-8 text-right">{row.pct}%</span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">{row.latestLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-700 to-blue-700 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">👤 สรุปการบันทึกเหตุการณ์แยกตามผู้ปฏิบัติงาน</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-black border-b border-slate-300">
                  <th className="py-2 px-3 border-r border-slate-200">ผู้บันทึก</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">จำนวน (ครั้ง)</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">หยุดรวม (นาที)</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">กะ A</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">กะ B</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">กะ C</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">ระบุวิธีแก้ไข</th>
                  <th className="py-2 px-3 text-center">บันทึกล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {operatorSummaryRows.map(op => (
                  <tr key={op.name} className="hover:bg-blue-50/40 even:bg-slate-50/60">
                    <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                      {op.emoji} {op.name}
                    </td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-amber-700">{op.count}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-rose-700">{op.totalMin.toLocaleString()}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{op.shiftA}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{op.shiftB}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{op.shiftC}</td>
                    <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-emerald-700 font-bold">{op.solved}</td>
                    <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">{op.latestLabel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  };

  return (
    <div className="w-full space-y-5">
      {/* Header Banner */}
      <section className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen ${cardBg}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-rose-600 text-white flex items-center justify-center shadow-lg shadow-amber-500/25 shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-black text-slate-900 font-display leading-tight">
                บันทึกเหตุการณ์ในวัน & เวลาหยุดเครื่อง
              </h2>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                {sheetSubtitle || 'เน้นบันทึกเหตุการณ์ประจำวัน เวลาหยุดเครื่อง (Start – End) สาเหตุ และการแก้ไขเบื้องต้น'}
              </p>
            </div>
          </div>

          <div
            className="flex items-center justify-center gap-2.5 px-4 py-2 rounded-2xl text-white self-start md:self-auto"
            style={{
              backgroundColor: selectedMachineMeta.color,
              boxShadow: `0 10px 24px -6px ${selectedMachineMeta.color}70`
            }}
          >
            <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
            <span className="text-xs sm:text-sm font-bold font-display truncate max-w-[210px]">
              {selectedMachineMeta.shortName}
            </span>
            <span className="h-4 w-px bg-white/35" />
            <span className="text-xs font-semibold bg-black/15 px-2 py-0.5 rounded-lg whitespace-nowrap">
              กะ {eventShift} • {eventShiftType === '12h' ? '12 ชม.' : '8 ชม.'}
            </span>
          </div>
        </div>
      </section>

      {/* View Switcher Tabs */}
      <ViewSwitcherTabs
        ariaLabel="มุมมองบันทึกเหตุการณ์รายวัน"
        activeKey={eventSubTab}
        onChange={setEventSubTab}
        theme={themeTone}
        tabs={[
          {
            key: 'form',
            label: 'หน้ากรอกข้อมูล',
            icon: <ClipboardEdit className="w-3.5 h-3.5 sm:w-4 sm:h-4" />,
          },
          {
            key: 'history',
            label: 'ประวัติล่าสุด',
            icon: <History className="w-3.5 h-3.5 sm:w-4 sm:h-4" />,
            badge: events.length,
          },
          {
            key: 'dashboard',
            label: 'แดชบอร์ดเหตุการณ์',
            icon: <TrendingUp className="w-3.5 h-3.5 sm:w-4 sm:h-4" />,
          },
        ]}
      />

      <div key={`event-sub-${eventSubTab}`} className="animate-subtab-enter">
        {eventSubTab === 'dashboard' && renderEventDashboard()}

        {/* Main Entry Form */}
        {eventSubTab === 'form' && (
          <form onSubmit={handleSubmitEvent} className={`rounded-3xl backdrop-blur-xl border p-4 sm:p-6 space-y-5 ${cardBg}`}>
        {/* 1. Common Info: Date, Operator, Shift, Duration (Same as 3 forms) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Date */}
          <div>
            <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <CalendarDays className="w-4 h-4 text-blue-600" />
              <span>วันที่ (Date)</span>
              <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={eventDate}
              onChange={e => {
                const val = e.target.value;
                setEventDate(val);
                if (val) setEventShiftType(getDefaultShiftTypeByDate(val));
              }}
              required
              className={`w-full border rounded-2xl py-2.5 px-3 text-xs sm:text-sm font-bold font-mono focus:outline-none ${inputBg}`}
            />
          </div>

          {/* Operator */}
          <div>
            <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <UserCheck className="w-4 h-4 text-emerald-600" />
              <span>ชื่อผู้บันทึก (Operator)</span>
              <span className="text-rose-500">*</span>
            </label>
            <select
              value={eventOperator}
              onChange={e => setEventOperator(e.target.value)}
              required
              className={`w-full border rounded-2xl py-2.5 px-3 text-xs sm:text-sm font-bold focus:outline-none ${inputBg}`}
            >
              <option value="">-- เลือกผู้บันทึก --</option>
              {inspectors.map(ins => (
                <option key={ins.name} value={ins.name}>
                  {ins.emoji} {ins.name}
                </option>
              ))}
            </select>
          </div>

          {/* Shift */}
          <div>
            <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-amber-500" />
              <span>กะการทำงาน (Shift)</span>
            </label>
            <div className="p-1 rounded-2xl bg-slate-100/90 border border-slate-200/80 grid grid-cols-3 gap-1">
              {[
                { key: 'A' as const, label: 'กะ A', gradient: 'from-blue-600 to-indigo-600 shadow-blue-500/25' },
                { key: 'B' as const, label: 'กะ B', gradient: 'from-amber-500 to-orange-600 shadow-amber-500/25' },
                { key: 'C' as const, label: 'กะ C', gradient: 'from-emerald-600 to-teal-600 shadow-emerald-500/25' }
              ].map(sh => (
                <button
                  key={sh.key}
                  type="button"
                  onClick={() => setEventShift(sh.key)}
                  className={`py-2 rounded-xl text-xs font-bold font-display transition-all ${
                    eventShift === sh.key
                      ? `bg-gradient-to-r ${sh.gradient} text-white shadow-md`
                      : 'text-slate-600 hover:bg-white/80'
                  }`}
                >
                  {sh.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shift Duration */}
          <div>
            <label className="text-xs font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <CalendarClock className="w-4 h-4 text-purple-600" />
              <span>ระยะเวลากะ (Duration)</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setEventShiftType('8h')}
                className={`flex items-center justify-center gap-1 py-2.5 px-2 rounded-2xl text-[11px] sm:text-xs font-semibold border transition-all font-display ${
                  eventShiftType === '8h'
                    ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-transparent shadow-md shadow-blue-500/25'
                    : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>กะ 8 ชม.</span>
              </button>
              <button
                type="button"
                onClick={() => setEventShiftType('12h')}
                className={`flex items-center justify-center gap-1 py-2.5 px-2 rounded-2xl text-[11px] sm:text-xs font-semibold border transition-all font-display ${
                  eventShiftType === '12h'
                    ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white border-transparent shadow-md shadow-purple-500/25'
                    : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                <span>กะ 12 ชม.</span>
              </button>
            </div>
          </div>
        </div>

        {/* 2. Machine / Station Selector */}
        <div className="space-y-2.5 pt-1 border-t border-slate-200/70">
          <label className="text-xs sm:text-sm font-bold text-slate-800 flex items-center gap-1.5">
            <Factory className="w-4 h-4 text-blue-600" />
            <span>{eventMachines.length === 1 ? 'เครื่องจักรที่เกิดเหตุการณ์' : 'เลือกรายการ / เครื่องจักรที่เกิดเหตุการณ์'}</span>
            <span className="text-rose-500">*</span>
          </label>
          {eventMachines.length === 1 ? (
            <div className="grid grid-cols-1 gap-2">
              {eventMachines.map((m) => {
                const isSelected = eventMachine === m.name;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setEventMachine(m.name)}
                    style={
                      isSelected
                        ? {
                            borderColor: m.color,
                            color: m.color,
                            backgroundColor: `${m.color}18`,
                            boxShadow: `0 0 0 2px ${m.color}38, 0 6px 14px -4px ${m.color}55`,
                          }
                        : undefined
                    }
                    className={`relative overflow-hidden py-3 px-4 rounded-2xl font-bold text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 border active:scale-95 ${
                      isSelected
                        ? 'scale-[1.01]'
                        : 'bg-slate-50/90 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300'
                    }`}
                  >
                    <span
                      className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full transition-all"
                      style={{ backgroundColor: m.color }}
                    ></span>
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }}></span>
                    <span className="font-display">{m.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <>
              <div className="relative">
                <span
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full ring-2 ring-white shadow-xs"
                  style={{ backgroundColor: selectedMachineMeta.color }}
                />
                <select
                  aria-label="เลือกรายการ / เครื่องจักรที่เกิดเหตุการณ์"
                  value={eventMachine}
                  onChange={e => setEventMachine(e.target.value)}
                  required
                  className={`w-full appearance-none border rounded-2xl py-3 pl-9 pr-10 text-xs sm:text-sm font-bold font-display cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all ${inputBg}`}
                >
                  {eventMachines.map((m, idx) => (
                    <option key={m.id} value={m.name}>
                      {m.name !== 'อื่นๆ' ? `${idx + 1}. ${m.name}` : `อื่นๆ (พิมพ์ระบุเอง)`}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
              </div>

              {eventMachine === 'อื่นๆ' && (
                <div className="pt-1">
                  <input
                    type="text"
                    value={otherMachineText}
                    onChange={e => setOtherMachineText(e.target.value)}
                    maxLength={85}
                    required
                    placeholder="พิมพ์ระบุเครื่องจักร / จุดงานอื่นๆ..."
                    className={`w-full border rounded-2xl py-2.5 px-3.5 text-xs sm:text-sm font-semibold focus:outline-none ${inputBg}`}
                  />
                </div>
              )}
            </>
          )}
        </div>

        {/* 3. Downtime Start - End & Auto Duration (Modern 24H Segmented Input) */}
        <div className="rounded-2xl border border-amber-200/90 bg-amber-50/55 p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5 font-display">
              <Clock className="w-4 h-4 text-amber-600" />
              <span>ระบุเวลาหยุดเครื่อง (เริ่มต้น – สิ้นสุด รูปแบบ 24H)</span>
              <span className="text-rose-500">*</span>
            </label>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-300 shadow-xs">
              <span className="text-[11px] font-bold text-slate-600">ระยะเวลาหยุดรวม</span>
              <span className="text-sm sm:text-base font-black font-mono text-rose-600">
                {durationMin} นาที
              </span>
              {durationMin >= 60 && (
                <span className="text-[11px] font-semibold text-slate-500">
                  ({Math.floor(durationMin / 60)} ชม. {durationMin % 60} น.)
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Start Time 24H */}
            <div className="bg-white/95 border border-slate-200/90 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-blue-500" />
                  เวลาเริ่มต้น (Start)
                </span>
                <button
                  type="button"
                  onClick={() => setStartTime(getCurrentHHmm())}
                  className="px-2.5 py-1 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] font-bold transition active:scale-95"
                >
                  ใช้เวลาปัจจุบัน
                </button>
              </div>
              <Modern24HTimeInput
                value={startTime}
                onChange={setStartTime}
                accent="blue"
                ariaLabelPrefix="เวลาเริ่มต้น"
              />
              <p className="text-[10px] font-medium text-slate-400 text-center">
                พิมพ์ตัวเลข 24 ชม. (เช่น 08 30 หรือ 14 45) ระบบเลื่อนช่องให้อัตโนมัติ
              </p>
            </div>

            {/* End Time 24H */}
            <div className="bg-white/95 border border-slate-200/90 rounded-2xl p-3.5 space-y-2.5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  เวลาสิ้นสุด (End)
                </span>
                <button
                  type="button"
                  onClick={() => setEndTime(getCurrentHHmm())}
                  className="px-2.5 py-1 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold transition active:scale-95"
                >
                  ใช้เวลาปัจจุบัน
                </button>
              </div>
              <Modern24HTimeInput
                value={endTime}
                onChange={setEndTime}
                accent="emerald"
                ariaLabelPrefix="เวลาสิ้นสุด"
              />
              <div className="flex flex-wrap items-center justify-center gap-1">
                {[5, 10, 15, 30, 60].map(mins => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      if (isValid24HTime(startTime)) {
                        setEndTime(addMinutesTo24H(startTime, mins));
                      } else {
                        const nowStr = getCurrentHHmm();
                        setStartTime(addMinutesTo24H(nowStr, -mins));
                        setEndTime(nowStr);
                      }
                    }}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 text-[10px] font-bold font-mono transition active:scale-95"
                  >
                    +{mins === 60 ? '1 ชม.' : `${mins} น.`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* 4. Event Detail / Cause + Quick Preset Chips */}
        <div className="space-y-2.5">
          <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5 font-display">
            <MessageSquare className="w-4 h-4 text-indigo-600" />
            <span>รายละเอียดว่าเป็นอะไร / สาเหตุการหยุด</span>
            <span className="text-rose-500">*</span>
          </label>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_DOWNTIME_REASONS.map(reason => (
              <button
                key={reason}
                type="button"
                onClick={() => handleAppendReason(reason)}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-indigo-50 border border-slate-200 hover:border-indigo-300 text-slate-700 hover:text-indigo-700 text-[11px] sm:text-xs font-semibold transition active:scale-95 shadow-xs"
              >
                + {reason}
              </button>
            ))}
          </div>

          <textarea
            value={detail}
            onChange={e => setDetail(e.target.value)}
            maxLength={1000}
            rows={3}
            required
            placeholder="พิมพ์รายละเอียดอาการเสียหรือสาเหตุการหยุด..."
            className={`w-full border rounded-2xl p-3 text-xs sm:text-sm font-medium focus:outline-none resize-y ${inputBg}`}
          />
        </div>

        {/* 5. Solution / Action Taken (Before Save) */}
        <div className="space-y-2.5 pt-1 border-t border-slate-200/70">
          <label className="text-xs sm:text-sm font-black text-slate-800 flex items-center gap-1.5 font-display">
            <Wrench className="w-4 h-4 text-emerald-600" />
            <span>แนวทางแก้ไข / การดำเนินการแก้ไขเบื้องต้น</span>
          </label>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_SOLUTIONS.map(sol => (
              <button
                key={sol}
                type="button"
                onClick={() => handleAppendSolution(sol)}
                className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 text-[11px] sm:text-xs font-semibold transition active:scale-95 shadow-xs"
              >
                + {sol}
              </button>
            ))}
          </div>

          <textarea
            value={solution}
            onChange={e => setSolution(e.target.value)}
            maxLength={1000}
            rows={2}
            placeholder="พิมพ์แนวทางแก้ไข วิธีแก้ปัญหา หรือผลการดำเนินการ..."
            className={`w-full border rounded-2xl p-3 text-xs sm:text-sm font-medium focus:outline-none resize-y ${inputBg}`}
          />
        </div>

        {/* Submit & Clear Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 min-w-[200px] py-3 px-5 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:brightness-110 text-white text-sm font-black shadow-lg shadow-blue-500/25 flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60 font-display"
          >
            <Save className="w-4 h-4" />
            <span>{isSubmitting ? 'กำลังบันทึก...' : 'บันทึกรายการเวลาหยุด'}</span>
          </button>

          <button
            type="button"
            onClick={handleResetForm}
            className="py-3 px-5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-sm font-bold flex items-center justify-center gap-2 transition active:scale-[0.98]"
          >
            <RotateCcw className="w-4 h-4" />
            <span>ล้างค่าฟอร์ม</span>
          </button>
        </div>
        </form>
        )}

        {/* Saved Events Section */}
        {eventSubTab === 'history' && (
          <section className={`rounded-3xl backdrop-blur-xl border p-4 sm:p-6 space-y-4 ${cardBg}`}>
        {/* Summary & Actions Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-base font-black text-slate-900 flex items-center gap-2 font-display">
              <ListCheck className="w-5 h-5 text-blue-600" />
              <span>รายการที่บันทึกแล้ว</span>
            </h3>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-xs font-black font-mono">
              {filteredEvents.length} รายการ
            </span>
            <span className="px-3 py-1 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-black font-mono">
              เวลาหยุดรวมทั้งหมด: {totalDowntimeMinutes} นาที
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRefreshFromSheet ? (
              <button
                type="button"
                onClick={() => void onRefreshFromSheet()}
                disabled={isSyncingSheet}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center gap-1.5 transition shadow-xs disabled:opacity-60"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                <span>{isSyncingSheet ? 'กำลังดึงจาก Sheet...' : 'ดึงประวัติจาก Sheet'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSyncFirebase}
                disabled={isSyncingFirebase}
                className="px-3.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-800 text-xs font-black flex items-center gap-1.5 transition shadow-xs disabled:opacity-60"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingFirebase ? 'animate-spin' : ''}`} />
                <span>{isSyncingFirebase ? 'กำลังซิงค์...' : 'Refresh'}</span>
              </button>
            )}
            {onBackupToSheet && (
              <button
                type="button"
                onClick={() => void onBackupToSheet()}
                disabled={isBackingUpSheet}
                title={`ส่งข้อมูลเหตุการณ์รายวันทั้งหมดสำรองลงชีต ${targetSheetName || ''}`}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 transition shadow-xs disabled:opacity-60"
              >
                <CloudUpload className={`w-3.5 h-3.5 ${isBackingUpSheet ? 'animate-pulse' : ''}`} />
                <span>{isBackingUpSheet ? 'กำลังสำรองลง Sheet...' : 'สำรองลง Sheet'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3.5 py-2 rounded-xl bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/35 text-blue-800 text-xs font-black flex items-center gap-1.5 transition shadow-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>ส่งออก Excel (CSV)</span>
            </button>
          </div>
        </div>

        {/* Filter Bar (Matches all 3 forms: Year, Date, Machine, Shift, Operator) */}
        {renderFilterBar()}

        {/* Table */}
        <div className="overflow-x-auto rounded-2xl border border-slate-200/90 bg-white">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="bg-slate-100/90 border-b border-slate-200 text-[11px] font-black text-slate-700 uppercase">
                <th className="py-2.5 px-3 text-center w-12">#</th>
                <th className="py-2.5 px-3">วันที่ / กะ</th>
                <th className="py-2.5 px-3">{eventMachines.length === 1 ? 'เครื่องจักร' : 'รายการ (13 รายการ)'}</th>
                <th className="py-2.5 px-3 text-center">เริ่มต้น – สิ้นสุด</th>
                <th className="py-2.5 px-3 text-right">รวม (นาที)</th>
                <th className="py-2.5 px-3">รายละเอียดว่าเป็นอะไร</th>
                <th className="py-2.5 px-3">แนวทางแก้ไข</th>
                <th className="py-2.5 px-3 text-center w-20">จัดการ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 text-xs">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-2">
                      <Inbox className="w-8 h-8 text-slate-300" />
                      <span className="font-bold text-slate-600">ยังไม่มีรายการบันทึกเหตุการณ์ในวัน</span>
                      <span className="text-[11px]">เลือกเครื่องจักร ระบุเวลาหยุดเริ่มต้น–สิ้นสุด กรอกสาเหตุ และแนวทางแก้ไขด้านบน</span>
                    </div>
                  </td>
                </tr>
              ) : (
                filteredEvents.map((ev, idx) => {
                  const m = eventMachines.find(item => isSameMachineName(item.name, ev.machine)) || (eventMachines.length === 1 ? eventMachines[0] : undefined);
                  return (
                    <tr key={ev.id} className="hover:bg-blue-50/40 transition-colors">
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-800 flex items-center gap-1.5">
                          <span>{formatDateDMY(ev.eventDate)}</span>
                          {ev._pendingFirestore && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[9px] font-black">
                              รอซิงค์ Firebase
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 font-semibold">
                          กะ {ev.shift} ({ev.shiftType === '12h' ? '12 ชม.' : '8 ชม.'}) • {ev.operator}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold text-white shadow-xs whitespace-nowrap"
                          style={{ backgroundColor: m?.color || '#64748b' }}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          {ev.machine}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                        {ev.startTime} – {ev.endTime}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-mono font-black">
                          {ev.durationMin} นาที
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium max-w-xs break-words">
                        {ev.detail}
                      </td>
                      <td className="py-2.5 px-3 text-emerald-800 font-medium max-w-xs break-words">
                        {ev.solution?.trim() ? (
                          <span className="inline-block px-2 py-1 rounded-lg bg-emerald-50/80 border border-emerald-200/80 text-emerald-800 text-[11px] font-semibold">
                            {ev.solution}
                          </span>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setPendingDeleteEvent(ev)}
                          title="ลบรายการนี้"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
          </section>
        )}
      </div>

      <DeletePinModal
        isOpen={Boolean(pendingDeleteEvent)}
        itemLabel={
          pendingDeleteEvent
            ? `${pendingDeleteEvent.machine} • ${formatDateDMY(pendingDeleteEvent.eventDate)} (${pendingDeleteEvent.startTime}-${pendingDeleteEvent.endTime})`
            : undefined
        }
        onClose={() => setPendingDeleteEvent(null)}
        onConfirmDelete={async () => {
          if (pendingDeleteEvent) {
            await handleDeleteOne(pendingDeleteEvent);
          }
        }}
      />
    </div>
  );
};

export default DailyEventView;
