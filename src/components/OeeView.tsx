import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  Activity,
  AlarmClock,
  BellRing,
  Box,
  CalendarDays,
  CheckCircle2,
  ClipboardEdit,
  Clock,
  Factory,
  FileSpreadsheet,
  Gauge,
  History,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UploadCloud,
  UserCheck,
} from 'lucide-react';
import { DailyEventRecord, InspectionRecord } from '../types';
import DeletePinModal from './DeletePinModal';
import {
  OeeShiftIndicatorCard,
  computeOeeShiftSchedule,
  formatYMDToDMY,
  getOeeTodayYMD,
} from './OeeShiftIndicator';
import {
  MACHINES,
  MachineOption,
  getMachineShortLabel,
  isDemerMachineName,
  isSameMachineName,
  INSPECTORS,
  InspectorOption,
  FILTER_YEARS,
  parseFormattedNumber,
  formatNumberInput,
  formatNumValue,
  getDefaultShiftTypeByDate,
  matchesDateFilter,
  formatDDMMYYYY,
  renderPctBadge,
} from '../constants/packing';
import { LocalCache, getSealQuarterInfoForDate, loadDatabaseService } from '../services/localCache';

const OeeReportPanel = lazy(() =>
  import('./DashboardTabs').then((m) => ({ default: m.OeeReportPanel }))
);

const toYMD = (val?: string): string => {
  if (!val) return '';
  const s = String(val).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) {
    let y = parseInt(iso[1], 10);
    if (y > 2400) y -= 543;
    return `${y}-${iso[2]}-${iso[3]}`;
  }
  const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    let y = parseInt(dmy[3], 10);
    if (y > 2400) y -= 543;
    return `${y}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return '';
};

const extractPacking1KgMachineNo = (machineName?: string): number | null => {
  if (!machineName) return null;
  if (isDemerMachineName(machineName)) return null;
  const m = String(machineName).match(/เครื่องบรรจุ\s*1\s*kg\s*(?:no\.?\s*)?(\d+)/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) ? n : null;
};

const formatDailyEventsForOeeNotes = (events: DailyEventRecord[]): string => {
  if (events.length === 0) return '';
  return events
    .map((ev) => {
      const timeSpan = `${ev.startTime || '--:--'}-${ev.endTime || '--:--'}`;
      const dur = Number(ev.durationMin || 0);
      const detail = String(ev.detail || '').trim();
      const solution = String(ev.solution || '').trim();
      const header = `[${timeSpan} (${dur} น.) ${ev.machine}] เหตุการณ์/สาเหตุ: ${detail}`;
      return solution ? `${header} | การแก้ไข: ${solution}` : header;
    })
    .join('\n');
};

export interface OeeViewProps {
  oeeSubTab: 'form' | 'history' | 'dashboard';
  setOeeSubTab: React.Dispatch<React.SetStateAction<'form' | 'history' | 'dashboard'>>;
  records: InspectionRecord[];
  setRecords: React.Dispatch<React.SetStateAction<InspectionRecord[]>>;
  dailyEvents?: DailyEventRecord[];
  selectedMachine: number;
  setSelectedMachine: React.Dispatch<React.SetStateAction<number>>;
  shift: string;
  setShift: React.Dispatch<React.SetStateAction<string>>;
  shiftType: '8h' | '12h';
  setShiftType: React.Dispatch<React.SetStateAction<'8h' | '12h'>>;
  operator: string;
  setOperator: React.Dispatch<React.SetStateAction<string>>;
  reportDate: string;
  setReportDate: React.Dispatch<React.SetStateAction<string>>;
  customSpeedSpecs: Record<number, { std: number; set: number }>;
  dashFilterDate: string;
  setDashFilterDate: React.Dispatch<React.SetStateAction<string>>;
  dashFilterShift: string;
  setDashFilterShift: React.Dispatch<React.SetStateAction<string>>;
  dashFilterOperator: string;
  setDashFilterOperator: React.Dispatch<React.SetStateAction<string>>;
  dashFilterMachine: string;
  setDashFilterMachine: React.Dispatch<React.SetStateAction<string>>;
  dashViewMode: 'operator' | 'machineOnly' | 'operatorOnly';
  setDashViewMode: React.Dispatch<React.SetStateAction<'operator' | 'machineOnly' | 'operatorOnly'>>;
  showToast: (msg: string) => void;
  onSavedSuccess: (msg: string) => void;
  onRefreshFromSheet?: () => Promise<void> | void;
  onBackupToSheet?: () => Promise<void> | void;
  isSyncingSheet?: boolean;
  isBackingUpSheet?: boolean;
  sheetSubtitle?: string;
  targetSheetName?: string;
  cardBg: string;
  inputBg: string;
  machines?: MachineOption[];
  inspectors?: InspectorOption[];
}

const OeeView: React.FC<OeeViewProps> = ({
  oeeSubTab,
  setOeeSubTab,
  records,
  setRecords,
  dailyEvents = [],
  selectedMachine,
  setSelectedMachine,
  shift,
  setShift,
  shiftType,
  setShiftType,
  operator,
  setOperator,
  reportDate,
  setReportDate,
  customSpeedSpecs,
  dashFilterDate,
  setDashFilterDate,
  dashFilterShift,
  setDashFilterShift,
  dashFilterOperator,
  setDashFilterOperator,
  dashFilterMachine,
  setDashFilterMachine,
  dashViewMode,
  setDashViewMode,
  showToast,
  onSavedSuccess,
  onRefreshFromSheet,
  onBackupToSheet,
  isSyncingSheet = false,
  isBackingUpSheet = false,
  sheetSubtitle,
  targetSheetName,
  cardBg,
  inputBg,
  machines = MACHINES,
  inspectors = INSPECTORS,
}) => {
  const [speed, setSpeed] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [pendingDeleteOee, setPendingDeleteOee] = useState<InspectionRecord | null>(null);
  const [localConsumedEventIds, setLocalConsumedEventIds] = useState<string[]>(() =>
    LocalCache.getConsumedOeeEventIds()
  );
  const userEditedNotesRef = useRef<boolean>(false);
  const lastAutoNotesRef = useRef<string>('');
  const displayedEventIdsRef = useRef<string[]>([]);
  const lastContextKeyRef = useRef<string>(`${reportDate}|${shift}|${selectedMachine}`);

  const [targetKg, setTargetKg] = useState<string>('');
  const [actualKg, setActualKg] = useState<string>('');
  const [goodKg, setGoodKg] = useState<string>('');
  const [rejectKg, setRejectKg] = useState<string>('0');
  const outputAnchorRef = useRef<'actual' | 'good'>('actual');

  const [breakdownMin, setBreakdownMin] = useState<string>('0');
  const [planTime, setPlanTime] = useState<string>(() => (shiftType === '12h' ? '720' : '480'));
  const [runTime, setRunTime] = useState<string>(() => (shiftType === '12h' ? '720' : '480'));
  const [speedStd, setSpeedStd] = useState<string>(() => String(customSpeedSpecs[selectedMachine]?.std ?? 34.67));
  const [speedSet, setSpeedSet] = useState<string>(() => String(customSpeedSpecs[selectedMachine]?.set ?? 45.00));
  const [userModifiedTarget, setUserModifiedTarget] = useState<boolean>(false);

  const [oeeFilterYear, setOeeFilterYear] = useState<string>('all');
  const [oeeFilterDate, setOeeFilterDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [oeeFilterMachine, setOeeFilterMachine] = useState<string>('all');
  const [oeeFilterShift, setOeeFilterShift] = useState<string>('all');
  const [oeeFilterOperator, setOeeFilterOperator] = useState<string>('all');
  const [oeeVisibleCount, setOeeVisibleCount] = useState<number>(24);

  const consumedEventIdSet = useMemo(() => {
    const set = new Set<string>(localConsumedEventIds.map(String));
    for (let i = 0; i < records.length; i++) {
      const r: any = records[i];
      if (Array.isArray(r?.linkedEventIds)) {
        for (const id of r.linkedEventIds) {
          if (id) set.add(String(id));
        }
      }
    }
    return set;
  }, [localConsumedEventIds, records]);

  const activeMachineObjForEvents = machines.find((m) => m.id === selectedMachine);
  const activeMachineNameForEvents = activeMachineObjForEvents?.name || '';

  const matchingUnconsumedEvents = useMemo(() => {
    const targetDateYmd = toYMD(reportDate);
    const targetShift = String(shift || 'A').trim();
    if (!targetDateYmd || dailyEvents.length === 0) return [];

    const sameShiftSavedNotes = records
      .filter((r: any) => {
        const isOee = r.recordType === 'oee' || r.targetKg !== undefined || r.actualKg !== undefined;
        if (!isOee) return false;
        const rDate = toYMD(r.reportDate || r.datetime);
        const rShift = String(r.shift || 'A').trim();
        return rDate === targetDateYmd && rShift === targetShift && String(r.notes || '').trim() !== '';
      })
      .map((r) => String(r.notes || ''));

    return [...dailyEvents]
      .filter((ev) => {
        if (!ev) return false;
        const evId = String(ev.id || '');
        const evDocId = String(ev._docId || '');
        if ((evId && consumedEventIdSet.has(evId)) || (evDocId && consumedEventIdSet.has(evDocId))) {
          return false;
        }
        const evDate = toYMD(ev.eventDate || ev.datetime);
        if (evDate !== targetDateYmd) return false;
        if (String(ev.shift || 'A').trim() !== targetShift) return false;

        if (isDemerMachineName(activeMachineNameForEvents)) {
          if (!isDemerMachineName(ev.machine)) return false;
        } else {
          if (isDemerMachineName(ev.machine)) return false;
          const evMachineNo = extractPacking1KgMachineNo(ev.machine);
          if (evMachineNo !== null && evMachineNo !== selectedMachine) return false;
        }

        const detailTrim = String(ev.detail || '').trim();
        const timeSpan = `${ev.startTime || '--:--'}-${ev.endTime || '--:--'}`;
        if (
          detailTrim.length >= 4 &&
          sameShiftSavedNotes.some((n) => n.includes(detailTrim) && n.includes(timeSpan))
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => String(a.startTime || '').localeCompare(String(b.startTime || '')));
  }, [dailyEvents, consumedEventIdSet, records, reportDate, shift, selectedMachine, activeMachineNameForEvents]);

  const autoEventsNotesText = useMemo(
    () => formatDailyEventsForOeeNotes(matchingUnconsumedEvents),
    [matchingUnconsumedEvents]
  );

  const matchingEventIdsKey = useMemo(
    () => matchingUnconsumedEvents.map((e) => String(e.id || e._docId || '')).join('|'),
    [matchingUnconsumedEvents]
  );

  useEffect(() => {
    const contextKey = `${reportDate}|${shift}|${selectedMachine}`;
    const contextChanged = contextKey !== lastContextKeyRef.current;
    if (contextChanged) {
      lastContextKeyRef.current = contextKey;
      if (notes.trim() === '' || notes === lastAutoNotesRef.current) {
        userEditedNotesRef.current = false;
      }
    }

    if (!userEditedNotesRef.current || notes === lastAutoNotesRef.current) {
      setNotes(autoEventsNotesText);
      lastAutoNotesRef.current = autoEventsNotesText;
      displayedEventIdsRef.current = matchingUnconsumedEvents
        .flatMap((e) => [String(e.id || ''), String(e._docId || '')])
        .filter(Boolean);
      userEditedNotesRef.current = false;
    }
  }, [reportDate, shift, selectedMachine, autoEventsNotesText, matchingEventIdsKey]);

  const autoEventsBdMin = useMemo(
    () =>
      matchingUnconsumedEvents.reduce((sum, ev) => {
        const dur = Number(ev.durationMin);
        return sum + (Number.isFinite(dur) && dur > 0 ? dur : 0);
      }, 0),
    [matchingUnconsumedEvents]
  );

  const userEditedAvailabilityRef = useRef<boolean>(false);
  const lastAvailContextKeyRef = useRef<string>(`${reportDate}|${shift}|${selectedMachine}`);
  const breakdownMinRef = useRef<string>(breakdownMin);
  breakdownMinRef.current = breakdownMin;
  const planTimeRef = useRef<string>(planTime);
  planTimeRef.current = planTime;

  useEffect(() => {
    if (!userModifiedTarget) {
      const rt = parseFormattedNumber(runTime) || 0;
      const ss = parseFormattedNumber(speedSet) || 0;
      setTargetKg(formatNumValue(Math.round(rt * ss), 2));
    }
  }, [runTime, speedSet, userModifiedTarget]);

  useEffect(() => {
    const ptStr = shiftType === '12h' ? '720' : '480';
    setPlanTime(ptStr);
    const ptNumVal = Number(ptStr);
    const bdVal = userEditedAvailabilityRef.current
      ? (parseFormattedNumber(breakdownMinRef.current) || 0)
      : autoEventsBdMin;
    if (!userEditedAvailabilityRef.current) {
      setBreakdownMin(formatNumValue(bdVal, 2));
    }
    setRunTime(formatNumValue(Math.max(0, ptNumVal - bdVal), 2));
  }, [shiftType]);

  useEffect(() => {
    const contextKey = `${reportDate}|${shift}|${selectedMachine}`;
    if (contextKey !== lastAvailContextKeyRef.current) {
      lastAvailContextKeyRef.current = contextKey;
      userEditedAvailabilityRef.current = false;
    }

    if (!userEditedAvailabilityRef.current) {
      const ptVal = parseFormattedNumber(planTimeRef.current) || (shiftType === '12h' ? 720 : 480);
      setBreakdownMin(formatNumValue(autoEventsBdMin, 2));
      setRunTime(formatNumValue(Math.max(0, ptVal - autoEventsBdMin), 2));
    }
  }, [reportDate, shift, selectedMachine, autoEventsBdMin, matchingEventIdsKey]);

  useEffect(() => {
    const spec = customSpeedSpecs[selectedMachine] || { std: 34.67, set: 45.00 };
    setSpeedStd(String(spec.std));
    setSpeedSet(String(spec.set));
  }, [selectedMachine, customSpeedSpecs]);

  const handlePlanTimeChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    setPlanTime(formatted);
    const pt = formatted.trim() === '' ? 0 : (parseFormattedNumber(formatted) || 0);
    const bd = breakdownMin.trim() === '' ? 0 : (parseFormattedNumber(breakdownMin) || 0);
    setRunTime(formatNumValue(Math.max(0, pt - bd), 2));
  };

  const handleRunTimeChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    userEditedAvailabilityRef.current = true;
    setRunTime(formatted);
    const pt = parseFormattedNumber(planTime) || 0;
    if (formatted.trim() === '') {
      setBreakdownMin(formatNumValue(pt, 2));
      return;
    }
    const rt = parseFormattedNumber(formatted);
    if (!isNaN(rt)) {
      setBreakdownMin(formatNumValue(Math.max(0, pt - rt), 2));
    }
  };

  const handleBreakdownMinChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    userEditedAvailabilityRef.current = true;
    setBreakdownMin(formatted);
    const pt = parseFormattedNumber(planTime) || 0;
    if (formatted.trim() === '') {
      setRunTime(formatNumValue(pt, 2));
      return;
    }
    const bd = parseFormattedNumber(formatted);
    if (!isNaN(bd)) {
      setRunTime(formatNumValue(Math.max(0, pt - bd), 2));
    }
  };

  const handleActualKgChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    outputAnchorRef.current = 'actual';
    setActualKg(formatted);
    if (!formatted) {
      setGoodKg('');
      return;
    }
    const actVal = parseFormattedNumber(formatted) || 0;
    const rejVal = parseFormattedNumber(rejectKg);
    const safeRej = isNaN(rejVal) ? 0 : rejVal;
    if (rejectKg.trim() === '') setRejectKg('0');
    setGoodKg(formatNumValue(Math.max(0, actVal - safeRej), 2));
  };

  const handleGoodKgChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    setGoodKg(formatted);
    if (!formatted) {
      if (outputAnchorRef.current === 'good') {
        setActualKg('');
      } else {
        const actVal = parseFormattedNumber(actualKg);
        if (!isNaN(actVal)) {
          setRejectKg(formatNumValue(actVal, 2));
        }
      }
      return;
    }
    const gVal = parseFormattedNumber(formatted) || 0;
    const existingAct = parseFormattedNumber(actualKg);
    if (outputAnchorRef.current === 'actual' && actualKg.trim() !== '' && !isNaN(existingAct) && gVal <= existingAct) {
      setRejectKg(formatNumValue(Math.max(0, existingAct - gVal), 2));
    } else {
      outputAnchorRef.current = 'good';
      const rejVal = parseFormattedNumber(rejectKg);
      const safeRej = isNaN(rejVal) ? 0 : rejVal;
      if (rejectKg.trim() === '') setRejectKg('0');
      setActualKg(formatNumValue(gVal + safeRej, 2));
    }
  };

  const handleRejectKgChange = (raw: string) => {
    const formatted = formatNumberInput(raw);
    setRejectKg(formatted);
    const rejVal = parseFormattedNumber(formatted);
    const safeRej = isNaN(rejVal) ? 0 : rejVal;

    if (outputAnchorRef.current === 'actual' && actualKg.trim() !== '') {
      const actVal = parseFormattedNumber(actualKg) || 0;
      setGoodKg(formatNumValue(Math.max(0, actVal - safeRej), 2));
    } else if (goodKg.trim() !== '') {
      const gVal = parseFormattedNumber(goodKg) || 0;
      setActualKg(formatNumValue(gVal + safeRej, 2));
    }
  };

  const handleOeeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetVal = parseFormattedNumber(targetKg);
    const actualVal = parseFormattedNumber(actualKg);
    const goodVal = parseFormattedNumber(goodKg);
    const rejectVal = rejectKg.trim() === '' ? 0 : parseFormattedNumber(rejectKg);

    if (
      !operator.trim() ||
      !reportDate ||
      !planTime.trim() ||
      !runTime.trim() ||
      breakdownMin.trim() === '' ||
      !speedStd.trim() ||
      !speedSet.trim() ||
      !speed.trim() ||
      isNaN(targetVal) ||
      isNaN(actualVal) ||
      isNaN(goodVal) ||
      isNaN(rejectVal)
    ) {
      showToast('กรุณากรอกข้อมูล OEE ให้ครบทุกหัวข้อ (ยกเว้นหมายเหตุ)');
      return;
    }
    const m = machines.find((item) => item.id === selectedMachine) || machines[0];
    const usedEventIds =
      notes.trim().length > 0
        ? Array.from(
            new Set(
              [
                ...displayedEventIdsRef.current,
                ...matchingUnconsumedEvents.flatMap((ev) => [String(ev.id || ''), String(ev._docId || '')]),
              ].filter(Boolean)
            )
          )
        : [];

    const newRec: InspectionRecord = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      recordType: 'oee',
      machine: m.name,
      datetime: new Date().toISOString(),
      shift,
      shiftType,
      operator,
      reportDate,
      speed: parseFormattedNumber(speed) || 0,
      speedStd: !isNaN(parseFormattedNumber(speedStd)) ? parseFormattedNumber(speedStd) : 0,
      speedSet: !isNaN(parseFormattedNumber(speedSet)) ? parseFormattedNumber(speedSet) : 0,
      tempFront: null,
      tempFrontMin: null,
      tempFrontMax: null,
      tfStatus: 'pass',
      tempBack: null,
      tempBackMin: null,
      tempBackMax: null,
      tbStatus: 'pass',
      tempMid: null,
      tempMidMin: null,
      tempMidMax: null,
      tmStatus: 'pass',
      timeFrontBack: null,
      timeFrontBackMin: null,
      timeFrontBackMax: null,
      timeFbStatus: 'pass',
      timeMid: null,
      timeMidMin: null,
      timeMidMax: null,
      timeMStatus: 'pass',
      lot: 'pass',
      teflon: 'pass',
      packSealTop: 'pass',
      packSealMid: 'pass',
      packSealBot: 'pass',
      hole: 'pass',
      targetKg: !isNaN(targetVal) ? targetVal : null,
      actualKg: !isNaN(actualVal) ? actualVal : null,
      goodKg: !isNaN(goodVal) ? goodVal : null,
      rejectKg: !isNaN(rejectVal) ? rejectVal : 0,
      breakdownMin: parseFormattedNumber(breakdownMin) || 0,
      notes,
      linkedEventIds: usedEventIds,
    };

    setRecords((prev) => [newRec, ...prev]);
    LocalCache.setLocalRecords([
      newRec,
      ...LocalCache.getLocalRecords().filter((r) => String(r.id) !== String(newRec.id)),
    ]);
    if (usedEventIds.length > 0) {
      const nextConsumed = LocalCache.addConsumedOeeEventIds(usedEventIds);
      setLocalConsumedEventIds(nextConsumed);
    }

    const resolvedTargetSheet = targetSheetName || (isDemerMachineName(m.name) ? 'OEE_logs_demer' : 'OEE_logs_1KG');
    onSavedSuccess(
      `บันทึกข้อมูล OEE ของ ${m.name} เรียบร้อยแล้ว และกำลังส่งเข้า Google Sheet ชีต "${resolvedTargetSheet}" อัตโนมัติ`
    );

    setTargetKg('');
    setActualKg('');
    setGoodKg('');
    setRejectKg('0');
    outputAnchorRef.current = 'actual';
    setUserModifiedTarget(false);
    userEditedAvailabilityRef.current = false;
    setBreakdownMin('0');
    setRunTime(shiftType === '12h' ? '720' : '480');
    userEditedNotesRef.current = false;
    lastAutoNotesRef.current = '';
    displayedEventIdsRef.current = [];
    setNotes('');

    try {
      const db = await loadDatabaseService();
      const saveRes = await db.submitRecord(newRec);
      if (saveRes.primary === 'sheet') {
        showToast(`ส่งข้อมูล OEE เข้า Google Sheet ชีต ${saveRes.targetSheet} แล้ว ✔`);
      } else {
        showToast(`บันทึกข้อมูล OEE สำเร็จ (ซิงค์เข้าชีต ${saveRes.targetSheet} อัตโนมัติ) ✔`);
      }
    } catch {
      showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์เมื่อออนไลน์)');
    }
  };

  const handleExportExcel = async () => {
    const XLSX = await import('xlsx-js-style');
    const ws = XLSX.utils.json_to_sheet(
      records.map((r) => ({
        Machine: r.machine,
        Datetime: formatDDMMYYYY(r.datetime),
        Shift: r.shift,
        Inspector: r.operator,
        'Speed (bag/min)': r.speed,
        'Target (kg)': r.targetKg ?? '',
        'Actual (kg)': r.actualKg ?? '',
        'Good (kg)': r.goodKg ?? '',
        'Reject (kg)': r.rejectKg ?? '',
        'Breakdown (min)': r.breakdownMin ?? 0,
        Notes: r.notes,
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'OEERecords');
    XLSX.writeFile(wb, `SmartPackingPRO_OEE_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('ส่งออกไฟล์ Excel สำเร็จ ✔');
  };

  const allOeeRecords = records.filter((item) => {
    const r = item as any;
    return (
      r.recordType === 'oee' ||
      r.targetKg !== undefined ||
      r.target !== undefined ||
      r.goodKg !== undefined ||
      r.good !== undefined ||
      r.actualKg !== undefined ||
      r.actual !== undefined ||
      r.speed !== undefined ||
      r.speedActual !== undefined ||
      r['Target'] !== undefined ||
      r['Good'] !== undefined ||
      r.tempFront === undefined ||
      r.tempFront === null
    );
  });

  const defaultFallbackMachine = machines[0]?.name || 'เครื่องบรรจุ 1Kg No.1';
  const oeeList = allOeeRecords.filter((item) => {
    const r = item as any;
    const machineName = r.machine ?? r['เครื่องจักร'] ?? defaultFallbackMachine;
    const shiftVal = r.shift ?? 'A';
    const operatorVal = r.operator ?? r['ชื่อผู้บันทึก'] ?? '-';
    const reportDateVal = r.reportDate ?? r['ข้อมูลวันที่'] ?? r.datetime ?? '';

    if (oeeFilterYear !== 'all') {
      const y = getSealQuarterInfoForDate(reportDateVal || r.datetime).year;
      if (String(y) !== oeeFilterYear) return false;
    }
    if (oeeFilterDate && !matchesDateFilter(reportDateVal, oeeFilterDate)) return false;
    if (oeeFilterMachine !== 'all' && !isSameMachineName(machineName, oeeFilterMachine)) return false;
    if (oeeFilterShift !== 'all' && shiftVal !== oeeFilterShift) return false;
    if (oeeFilterOperator !== 'all' && operatorVal !== oeeFilterOperator) return false;
    return true;
  });

  const ptNum = parseFormattedNumber(planTime) || 0;
  const rtNum = parseFormattedNumber(runTime) || 0;
  const meLive = ptNum > 0 ? Math.min(100, Math.max(0, (rtNum / ptNum) * 100)) : 0;

  const setNum = parseFormattedNumber(speedSet) || 0;
  const actSpeedNum = parseFormattedNumber(speed) || 0;
  const perfLive = setNum > 0 && speed.trim() !== '' ? Math.max(0, (actSpeedNum / setNum) * 100) : 0;

  const actKgNum = parseFormattedNumber(actualKg) || 0;
  const goodKgNum = parseFormattedNumber(goodKg) || 0;
  const qualLive = actKgNum > 0 ? Math.min(100, Math.max(0, (goodKgNum / actKgNum) * 100)) : 0;

  const activeMachineObj = machines.find((m) => m.id === selectedMachine) || machines[0];
  const [shiftClockNow, setShiftClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setShiftClockNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);

  const activeDateYMD = reportDate || getOeeTodayYMD(shiftClockNow);
  const oeeShiftSummary = useMemo(
    () =>
      computeOeeShiftSchedule({
        records: allOeeRecords,
        machineName: activeMachineObj.name,
        scope: 'machine',
        targetDate: activeDateYMD,
        durationMode: shiftType,
        now: shiftClockNow,
        machines,
      }),
    [allOeeRecords, activeMachineObj.name, activeDateYMD, shiftType, shiftClockNow, machines]
  );

  const activeShiftSlot =
    oeeShiftSummary.slots.find((s) => s.shiftKey === shift) || oeeShiftSummary.slots[0];
  const isActiveShiftRecorded = activeShiftSlot?.status === 'recorded';

  return (
    <div className="w-full space-y-5">
      <div className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen space-y-3.5 ${cardBg}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg md:text-xl font-black font-display text-slate-900">
                  บันทึกข้อมูล OEE และการผลิต (OEE Production Records)
                </h2>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/30">
                  <BellRing className="w-3.5 h-3.5 animate-pulse" />
                  <span>บันทึก OEE ทุกกะ (8 ชม. / 12 ชม.)</span>
                </span>
              </div>
              <p className="text-xs text-slate-500 font-semibold mt-0.5">
                บันทึกค่า Target, Actual, Good, Reject และ Breakdown Time แยกตามกะ A, B, C (8 ชม. และ 12 ชม.)
              </p>
            </div>
          </div>

          <div
            className="flex items-center justify-center gap-3 px-4 py-2 rounded-2xl text-white transition-all duration-300 self-start md:self-auto"
            style={{
              backgroundColor: activeMachineObj.color,
              boxShadow: `0 10px 24px -6px ${activeMachineObj.color}75`,
            }}
          >
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>
              <span className="font-bold text-xs sm:text-sm tracking-wide font-display">
                เครื่องบรรจุ 1Kg • {getMachineShortLabel(activeMachineObj)}
              </span>
            </div>
            <span className="h-4 w-px bg-white/35"></span>
            <span className="text-xs font-semibold bg-black/15 px-2.5 py-0.5 rounded-xl whitespace-nowrap">
              กะ {shift} • {shiftType === '12h' ? '12 ชม.' : '8 ชม.'}
            </span>
          </div>
        </div>

        {/* Compact Shift Recording Alert Bar */}
        <div
          className={`rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 transition-all ${
            isActiveShiftRecorded
              ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
              : 'bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border-amber-400 text-amber-950 shadow-2xs'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <div
              className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                isActiveShiftRecorded
                  ? 'bg-emerald-500 text-white'
                  : 'bg-amber-500 text-white'
              }`}
            >
              {isActiveShiftRecorded ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlarmClock className="w-3.5 h-3.5 animate-pulse" />
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-black font-display truncate">
              {isActiveShiftRecorded && activeShiftSlot?.latestRecord
                ? `กะ ${shift} (${shiftType === '12h' ? '12 ชม.' : '8 ชม.'}) ${getMachineShortLabel(activeMachineObj)} บันทึกแล้ว • OEE ${activeShiftSlot.avgOeePct?.toFixed(1)}% (${activeShiftSlot.latestRecord.operator || '-'})`
                : `เตือนบันทึก OEE • กะ ${shift} (${shiftType === '12h' ? '12 ชม.' : '8 ชม.'}) ${getMachineShortLabel(activeMachineObj)} (${formatYMDToDMY(activeDateYMD)}) ยังไม่บันทึก!`}
            </span>
          </div>

          <span
            className={`px-2 py-0.5 rounded-lg text-[10px] font-black font-mono border shrink-0 ${
              isActiveShiftRecorded
                ? 'bg-white text-emerald-700 border-emerald-300'
                : 'bg-rose-600 text-white border-rose-700'
            }`}
          >
            {isActiveShiftRecorded
              ? `✔ บันทึกแล้ว (${oeeShiftSummary.recordedCount}/3 กะ)`
              : `⏰ รอบันทึก กะ ${shift}`}
          </span>
        </div>
      </div>

      {/* 8h / 12h Shift Indicator Card */}
      <OeeShiftIndicatorCard
        records={allOeeRecords}
        selectedMachine={selectedMachine}
        shift={shift}
        shiftType={shiftType}
        reportDate={reportDate}
        onSelectShiftSlot={(nextShift, nextDuration) => {
          setShift(nextShift);
          if (nextDuration) setShiftType(nextDuration);
          if (oeeSubTab !== 'form') setOeeSubTab('form');
        }}
        cardBg={cardBg}
        machines={machines}
      />

      {/* View Switcher Tabs */}
      <div
        role="tablist"
        aria-label="มุมมองบันทึก OEE"
        className={`p-1.5 rounded-2xl backdrop-blur-2xl border shadow-glass glass-sheen grid grid-cols-3 gap-1.5 ${cardBg}`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={oeeSubTab === 'form'}
          onClick={() => setOeeSubTab('form')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            oeeSubTab === 'form'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
              : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <ClipboardEdit className="w-4 h-4 shrink-0" />
          <span className="truncate">หน้ากรอกข้อมูล</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={oeeSubTab === 'history'}
          onClick={() => setOeeSubTab('history')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            oeeSubTab === 'history'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
              : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <History className="w-4 h-4 shrink-0" />
          <span className="truncate">ประวัติล่าสุด</span>
          <span
            className={`px-2 py-0.5 text-xs font-mono font-bold rounded-full transition-colors ${
              oeeSubTab === 'history' ? 'bg-white/25 text-white' : 'bg-slate-200/90 text-slate-700'
            }`}
          >
            {allOeeRecords.length}
          </span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={oeeSubTab === 'dashboard'}
          onClick={() => setOeeSubTab('dashboard')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            oeeSubTab === 'dashboard'
              ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
              : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span className="truncate">รายงาน OEE</span>
        </button>
      </div>

      <div key={`oee-sub-${oeeSubTab}`} className="animate-subtab-enter">
        {oeeSubTab === 'dashboard' && (
          <Suspense
            fallback={
              <div className={`rounded-3xl border p-8 text-center text-xs font-bold text-slate-500 ${cardBg}`}>
                กำลังโหลดรายงาน OEE...
              </div>
            }
          >
            <OeeReportPanel
              records={records}
              dashFilterDate={dashFilterDate}
              setDashFilterDate={setDashFilterDate}
              dashFilterShift={dashFilterShift}
              setDashFilterShift={setDashFilterShift}
              dashFilterOperator={dashFilterOperator}
              setDashFilterOperator={setDashFilterOperator}
              dashFilterMachine={dashFilterMachine}
              setDashFilterMachine={setDashFilterMachine}
              dashViewMode={dashViewMode}
              setDashViewMode={setDashViewMode}
              showToast={showToast}
              cardBg={cardBg}
              machines={machines}
              inspectors={inspectors}
            />
          </Suspense>
        )}

        {oeeSubTab === 'form' && (
          <form onSubmit={handleOeeSubmit} className={`backdrop-blur-xl border rounded-3xl p-6 shadow-2xl space-y-6 ${cardBg}`}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Factory className="w-4 h-4 text-blue-600" /> เลือกเครื่องจักร (Machine)
                </label>
                {machines.length === 1 ? (
                  <div className="grid grid-cols-1 gap-2">
                    {machines.map((m) => {
                      const isSelected = selectedMachine === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMachine(m.id)}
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
                          className={`relative overflow-hidden py-3 px-4 rounded-2xl font-black text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 border active:scale-95 ${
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
                  <select
                    value={selectedMachine}
                    onChange={(e) => setSelectedMachine(Number(e.target.value))}
                    className={`w-full border rounded-xl py-3 px-3 text-sm font-black ${inputBg}`}
                  >
                    {machines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <div>
                <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-500" /> กะการทำงาน (Shift)
                </label>
                <div className="grid grid-cols-3 gap-1.5 p-1 border rounded-xl bg-slate-100 border-slate-300">
                  {[
                    { key: 'A', label: 'กะ A', color: 'from-blue-600 to-indigo-600' },
                    { key: 'B', label: 'กะ B', color: 'from-amber-500 to-orange-600' },
                    { key: 'C', label: 'กะ C', color: 'from-emerald-600 to-teal-600' },
                  ].map((sh) => (
                    <button
                      key={sh.key}
                      type="button"
                      onClick={() => setShift(sh.key)}
                      className={`py-2 rounded-lg text-xs md:text-sm font-black font-display transition-all shadow-sm ${
                        shift === sh.key
                          ? `bg-gradient-to-r ${sh.color} text-white ring-2 ring-offset-1 ring-blue-400 scale-105`
                          : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'
                      }`}
                    >
                      {sh.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-black text-slate-700 block flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-purple-600" /> ประเภทกะการทำงาน (Shift Duration Type)
              </label>
              <div className="grid grid-cols-2 gap-2 max-w-sm">
                <button
                  type="button"
                  onClick={() => setShiftType('8h')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-2xl text-xs font-semibold border transition-all duration-200 active:scale-[0.98] font-display ${
                    shiftType === '8h'
                      ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-transparent shadow-md shadow-blue-500/25'
                      : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>กะ 8 ชม. (จ-พฤ)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShiftType('12h')}
                  className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-2xl text-xs font-semibold border transition-all duration-200 active:scale-[0.98] font-display ${
                    shiftType === '12h'
                      ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white border-transparent shadow-md shadow-purple-500/25'
                      : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>กะ 12 ชม. (ศ-อา)</span>
                </button>
              </div>
            </div>

            <div>
              <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-emerald-600" /> ผู้บันทึก (Operator) <span className="text-rose-600">*</span>
              </label>
              <select
                value={operator}
                onChange={(e) => setOperator(e.target.value)}
                required
                className={`w-full border rounded-xl py-3 px-3 text-sm font-black ${inputBg}`}
              >
                <option value="">-- เลือกผู้บันทึก --</option>
                {inspectors.map((ins) => (
                  <option key={ins.name} value={ins.name}>
                    {ins.emoji} {ins.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-blue-600" /> รายงานประจำ วันที่ (Report Date) <span className="text-rose-600">*</span>
              </label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setReportDate(val);
                  if (val) setShiftType(getDefaultShiftTypeByDate(val));
                }}
                required
                className={`w-full border rounded-xl py-3 px-3 text-sm font-black font-mono ${inputBg}`}
              />
            </div>

            {/* 3 Cards Layout for Availability, Performance, Quality */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
              {/* 1. Availability */}
              <div className={`backdrop-blur-xl border rounded-3xl shadow-xl overflow-hidden flex flex-col ${cardBg}`}>
                <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-500" />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-blue-950 font-display flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-center">
                          <Clock className="w-4 h-4 text-blue-600" />
                        </span>
                        <span>Availability</span>
                      </h3>
                      <span className="text-[11px] font-mono bg-blue-50 text-blue-700 border border-blue-200/80 px-2.5 py-0.5 rounded-full font-bold">
                        {shiftType === '12h' ? 'กะ 12 ชม.' : 'กะ 8 ชม.'}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center gap-1.5">
                          <span>
                            📅 Plan Time <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={planTime}
                            onChange={(e) => handlePlanTimeChange(e.target.value)}
                            placeholder="480"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">
                            min
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center justify-between gap-1.5">
                          <span>
                            ⏳ Run Time <span className="text-rose-500">*</span>
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-700/80">
                            = Plan - BD
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={runTime}
                            onChange={(e) => handleRunTimeChange(e.target.value)}
                            onBlur={() => {
                              if (runTime.trim() === '') {
                                const pt = parseFormattedNumber(planTime) || 0;
                                const bd = breakdownMin.trim() === '' ? 0 : (parseFormattedNumber(breakdownMin) || 0);
                                setRunTime(formatNumValue(Math.max(0, pt - bd), 2));
                              }
                            }}
                            placeholder="480"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-emerald-700 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">
                            min
                          </span>
                        </div>
                      </div>

                      <div className="bg-amber-50/75 border border-amber-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-amber-900 block mb-1.5 flex items-center justify-between gap-1.5">
                          <span>
                            🔧 BD (Min) <span className="text-rose-500">*</span>
                          </span>
                          <span className="text-[10px] font-semibold text-amber-700">
                            {autoEventsBdMin > 0 ? `จากเหตุการณ์ ${autoEventsBdMin} น.` : '= Plan - Run'}
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={breakdownMin}
                            onChange={(e) => handleBreakdownMinChange(e.target.value)}
                            onBlur={() => {
                              if (breakdownMin.trim() === '') {
                                setBreakdownMin('0');
                                const pt = parseFormattedNumber(planTime) || 0;
                                setRunTime(formatNumValue(pt, 2));
                              }
                            }}
                            placeholder="0"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-amber-800 bg-white border border-amber-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-amber-500">
                            min
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">ME (Availability)</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 font-mono font-black text-blue-700">
                      {meLive.toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Performance */}
              <div className={`backdrop-blur-xl border rounded-3xl shadow-xl overflow-hidden flex flex-col ${cardBg}`}>
                <div className="h-1.5 w-full bg-gradient-to-r from-purple-600 via-violet-500 to-fuchsia-500" />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-purple-950 font-display flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-center">
                          <Gauge className="w-4 h-4 text-purple-600" />
                        </span>
                        <span>Performance</span>
                      </h3>
                      <span className="text-[11px] font-mono bg-purple-50 text-purple-700 border border-purple-200/80 px-2.5 py-0.5 rounded-full font-bold">
                        Speed
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center gap-1.5">
                          <span>
                            ⚙️ Speed Std. <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            value={speedStd}
                            onChange={(e) => setSpeedStd(e.target.value)}
                            placeholder="34.67"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-purple-500/35 focus:border-purple-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">
                            bag/min
                          </span>
                        </div>
                      </div>

                      <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center gap-1.5">
                          <span>
                            🚀 Speed Set <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            value={speedSet}
                            onChange={(e) => setSpeedSet(e.target.value)}
                            placeholder="45.00"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-indigo-700 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-indigo-500/35 focus:border-indigo-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">
                            bag/min
                          </span>
                        </div>
                      </div>

                      <div className="bg-blue-50/75 border border-blue-200/90 rounded-2xl p-3 shadow-2xs">
                        <label className="text-[11px] font-bold text-blue-900 block mb-1.5 flex items-center gap-1.5">
                          <span>
                            ⚡ Speed Act. <span className="text-rose-500">*</span>
                          </span>
                        </label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            value={speed}
                            onChange={(e) => setSpeed(e.target.value)}
                            placeholder="0.0"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-blue-800 bg-white border border-blue-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-blue-400">
                            bag/min
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">Performance</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-purple-50 border border-purple-200 font-mono font-black text-purple-700">
                      {speed.trim() !== '' ? `${perfLive.toFixed(1)}%` : '-'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Quality */}
              <div className={`backdrop-blur-xl border rounded-3xl shadow-xl overflow-hidden flex flex-col ${cardBg}`}>
                <div className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500" />
                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-3.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-black text-emerald-950 font-display flex items-center gap-2">
                        <span className="w-7 h-7 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center">
                          <ShieldCheck className="w-4 h-4 text-emerald-600" />
                        </span>
                        <span>Quality</span>
                      </h3>
                      <span className="text-[11px] font-mono bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2.5 py-0.5 rounded-full font-bold">
                        Output (kg)
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                            <span>
                              🎯 Target (kg) <span className="text-rose-500">*</span>
                            </span>
                          </label>
                          {userModifiedTarget && (
                            <button
                              type="button"
                              onClick={() => setUserModifiedTarget(false)}
                              className="text-[10px] font-bold text-blue-600 hover:text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 transition"
                            >
                              คำนวณอัตโนมัติ
                            </button>
                          )}
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={targetKg}
                            onChange={(e) => {
                              setUserModifiedTarget(true);
                              setTargetKg(formatNumberInput(e.target.value));
                            }}
                            placeholder="0"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">
                            kg
                          </span>
                        </div>
                      </div>

                      <div className="bg-blue-50/55 border border-blue-200/90 rounded-2xl p-3 shadow-2xs">
                        <div className="flex items-center justify-between mb-1.5 gap-2">
                          <label className="text-[11px] font-bold text-blue-950 flex items-center gap-1">
                            <span>
                              📦 Actual (kg) <span className="text-rose-500">*</span>
                            </span>
                          </label>
                        </div>
                        <div className="relative">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={actualKg}
                            onChange={(e) => handleActualKgChange(e.target.value)}
                            placeholder="0"
                            required
                            className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-blue-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-blue-400">
                            kg
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5">
                        <div className="bg-emerald-50/85 border border-emerald-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-emerald-900 block mb-1.5">
                            ✨ Good (kg) <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={goodKg}
                              onChange={(e) => handleGoodKgChange(e.target.value)}
                              placeholder="0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-emerald-700 bg-white border border-emerald-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-emerald-500">
                              kg
                            </span>
                          </div>
                        </div>

                        <div className="bg-rose-50/85 border border-rose-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-rose-900 block mb-1.5">
                            ⚠️ Reject (kg) <span className="text-rose-500">*</span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={rejectKg}
                              onChange={(e) => handleRejectKgChange(e.target.value)}
                              onBlur={() => {
                                if (rejectKg.trim() === '') setRejectKg('0');
                              }}
                              placeholder="0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-rose-700 bg-white border border-rose-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-rose-500/35 focus:border-rose-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-rose-400">
                              kg
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-500">Quality Rate</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-mono font-black text-emerald-700">
                      {actKgNum > 0 ? `${qualLive.toFixed(1)}%` : '-'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <label className="text-xs font-black text-slate-700 flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span>📝 หมายเหตุการผลิต / ปัญหาที่พบ</span>
                {matchingUnconsumedEvents.length > 0 && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
                    <span>พบเหตุการณ์ในกะ {shift} ({matchingUnconsumedEvents.length} รายการ)</span>
                    {userEditedNotesRef.current && autoEventsNotesText && !notes.includes(autoEventsNotesText) && (
                      <button
                        type="button"
                        onClick={() => {
                          const merged = notes.trim() ? `${notes.trim()}\n${autoEventsNotesText}` : autoEventsNotesText;
                          setNotes(merged);
                          displayedEventIdsRef.current = matchingUnconsumedEvents
                            .flatMap((ev) => [String(ev.id || ''), String(ev._docId || '')])
                            .filter(Boolean);
                        }}
                        className="ml-1 px-1.5 py-0.5 rounded bg-amber-600 text-white text-[10px] font-black hover:bg-amber-700 transition"
                      >
                        + ดึงเหตุการณ์
                      </button>
                    )}
                  </span>
                )}
              </label>
              <textarea
                rows={Math.min(7, Math.max(3, notes ? notes.split('\n').length + 1 : 3))}
                value={notes}
                onChange={(e) => {
                  const val = e.target.value;
                  setNotes(val);
                  userEditedNotesRef.current = val !== lastAutoNotesRef.current;
                }}
                placeholder="ระบุสาเหตุการหยุดทำงานหรือหมายเหตุ OEE..."
                className={`w-full border rounded-xl p-3 text-xs font-semibold ${inputBg}`}
              ></textarea>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                className="w-full py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-sm shadow-xl shadow-emerald-500/25 flex items-center justify-center gap-2 transition-all ring-2 ring-emerald-400/50"
              >
                <Save className="w-4 h-4" /> บันทึกข้อมูล
              </button>
            </div>
          </form>
        )}

        {oeeSubTab === 'history' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
                  <TrendingUp className="w-5 h-5 text-emerald-600" />
                  <span>ประวัติบันทึก OEE (Production & Performance Records)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {sheetSubtitle || 'รายการประวัติการบันทึก OEE เป้าหมาย ผลผลิต ของดี ของเสีย และเวลาหยุดเครื่อง'}
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                {onRefreshFromSheet && (
                  <button
                    type="button"
                    disabled={isSyncingSheet}
                    onClick={() => void onRefreshFromSheet()}
                    className="px-3.5 py-2 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-800 text-xs font-black flex items-center gap-2 hover:bg-blue-500/25 disabled:opacity-60 transition shadow-sm"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                    <span>{isSyncingSheet ? 'กำลังดึงจาก Sheet...' : 'ดึงประวัติจาก Sheet'}</span>
                  </button>
                )}
                {onBackupToSheet && (
                  <button
                    type="button"
                    disabled={isBackingUpSheet}
                    onClick={() => void onBackupToSheet()}
                    className="px-3.5 py-2 rounded-xl bg-indigo-500/15 border border-indigo-500/35 text-indigo-800 text-xs font-black flex items-center gap-2 hover:bg-indigo-500/25 disabled:opacity-60 transition shadow-sm"
                  >
                    <UploadCloud className={`w-3.5 h-3.5 ${isBackingUpSheet ? 'animate-bounce' : ''}`} />
                    <span>{isBackingUpSheet ? 'กำลังสำรองลง Sheet...' : 'สำรองลง Sheet'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportExcel}
                  className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 text-xs font-black flex items-center gap-2 hover:bg-emerald-500/30 transition shadow-sm"
                >
                  <FileSpreadsheet className="w-4 h-4" /> ส่งออก Excel
                </button>
              </div>
            </div>

            <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5`}>
              <div>
                <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
                <select
                  value={oeeFilterYear}
                  onChange={(e) => {
                    const val = e.target.value;
                    setOeeFilterYear(val);
                    setOeeVisibleCount(24);
                    if (val !== 'all' && oeeFilterDate && !oeeFilterDate.startsWith(val)) {
                      setOeeFilterDate('');
                    }
                  }}
                  className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                >
                  <option value="all">All (ทุกปี)</option>
                  {FILTER_YEARS.map((y) => (
                    <option key={y} value={String(y)}>
                      {y}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
                  <button
                    type="button"
                    onClick={() => setOeeFilterDate(oeeFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                      !oeeFilterDate
                        ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                        : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {!oeeFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                  </button>
                </div>
                <input
                  type="date"
                  value={oeeFilterDate}
                  onChange={(e) => setOeeFilterDate(e.target.value)}
                  className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
                <select
                  value={oeeFilterMachine}
                  onChange={(e) => setOeeFilterMachine(e.target.value)}
                  className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                >
                  <option value="all">All (ทุกเครื่อง)</option>
                  {machines.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
                <select
                  value={oeeFilterShift}
                  onChange={(e) => setOeeFilterShift(e.target.value)}
                  className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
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
                  value={oeeFilterOperator}
                  onChange={(e) => setOeeFilterOperator(e.target.value)}
                  className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                >
                  <option value="all">All (ทุกคน)</option>
                  {inspectors.map((ins) => (
                    <option key={ins.name} value={ins.name}>
                      {ins.emoji} {ins.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {(oeeFilterYear !== 'all' ||
              oeeFilterDate ||
              oeeFilterMachine !== 'all' ||
              oeeFilterShift !== 'all' ||
              oeeFilterOperator !== 'all') && (
              <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-xs text-blue-800 font-bold">
                <span>กำลังกรองข้อมูล (Matched: {oeeList.length})</span>
                <button
                  type="button"
                  onClick={() => {
                    setOeeFilterYear('all');
                    setOeeFilterDate('');
                    setOeeFilterMachine('all');
                    setOeeFilterShift('all');
                    setOeeFilterOperator('all');
                  }}
                  className="text-rose-600 hover:underline font-black"
                >
                  ล้างตัวกรอง ✕
                </button>
              </div>
            )}

            {oeeList.length === 0 ? (
              <div className={`rounded-3xl backdrop-blur-xl border p-12 text-center space-y-3 ${cardBg}`}>
                <Box className="w-12 h-12 mx-auto text-slate-400 opacity-50" />
                <h3 className="text-base font-black text-slate-900 font-display">ไม่พบประวัติ OEE ตามเงื่อนไขที่เลือก</h3>
              </div>
            ) : (
              <div className="space-y-4">
                <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
                  <div className="overflow-x-auto max-h-[600px]">
                    <table className="w-full text-left border-collapse text-[11px] font-sans">
                      <thead>
                        <tr className="text-white font-black uppercase text-[10px] tracking-wider sticky top-0 z-10 shadow">
                          <th className="p-2 bg-blue-600 border-r border-blue-500 whitespace-nowrap">📅 วันที่</th>
                          <th className="p-2 bg-blue-600 border-r border-blue-500 whitespace-nowrap">⚙️ เครื่องจักร</th>
                          <th className="p-2 bg-blue-600 border-r border-blue-500 text-center whitespace-nowrap">⏰ กะ</th>
                          <th className="p-2 bg-blue-600 border-r border-blue-500 whitespace-nowrap">👤 ผู้บันทึก</th>
                          <th className="p-2 bg-blue-600 border-r border-blue-500 text-right whitespace-nowrap">📈 OEE %</th>
                          <th className="p-2 bg-blue-600 border-r border-blue-500 text-right whitespace-nowrap">⚡ Perf %</th>
                          <th className="p-2 bg-purple-600 border-r border-purple-500 text-right whitespace-nowrap">Std</th>
                          <th className="p-2 bg-purple-600 border-r border-purple-500 text-right whitespace-nowrap">Set</th>
                          <th className="p-2 bg-purple-600 border-r border-purple-500 text-right whitespace-nowrap">Act</th>
                          <th className="p-2 bg-emerald-600 border-r border-emerald-500 text-right whitespace-nowrap">Target (kg)</th>
                          <th className="p-2 bg-emerald-600 border-r border-emerald-500 text-right whitespace-nowrap">Actual (kg)</th>
                          <th className="p-2 bg-emerald-600 border-r border-emerald-500 text-right whitespace-nowrap">Good (kg)</th>
                          <th className="p-2 bg-emerald-600 border-r border-emerald-500 text-right whitespace-nowrap">Reject (kg)</th>
                          <th className="p-2 bg-indigo-600 border-r border-indigo-500 text-right whitespace-nowrap">📊 ME %</th>
                          <th className="p-2 bg-indigo-600 border-r border-indigo-500 text-right whitespace-nowrap">⭐ Quality %</th>
                          <th className="p-2 bg-amber-600 border-r border-amber-500 text-right whitespace-nowrap">Plan</th>
                          <th className="p-2 bg-amber-600 border-r border-amber-500 text-right whitespace-nowrap">Run</th>
                          <th className="p-2 bg-amber-600 border-r border-amber-500 text-right whitespace-nowrap">BD</th>
                          <th className="p-2 bg-slate-700 border-r border-slate-600 whitespace-nowrap">💬 หมายเหตุ</th>
                          <th className="p-2 bg-slate-700 text-center whitespace-nowrap">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                        {oeeList.slice(0, oeeVisibleCount).map((item, idx) => {
                          const r = item as any;
                          const machineName = r.machine ?? r['เครื่องจักร'] ?? defaultFallbackMachine;
                          const m = machines.find((it) => isSameMachineName(it.name, machineName)) || { color: machines[0]?.color || '#3b82f6', name: machineName };
                          const shiftVal = r.shift ?? 'A';
                          const shiftTypeVal = r.shiftType ?? r['shift duration type'] ?? '8h';
                          const operatorVal = r.operator ?? r['ชื่อผู้บันทึก'] ?? '-';
                          const reportDateVal = r.reportDate ?? r['ข้อมูลวันที่'] ?? (r.datetime ? formatDDMMYYYY(r.datetime) : '-');

                          const planTimeVal = Number(r.planTime ?? (shiftTypeVal === '12h' ? 720 : 480));
                          const bdVal = Number(r.breakdownMin ?? r.bd ?? 0);
                          const runTimeVal = Number(r.runTime ?? Math.max(0, planTimeVal - bdVal));
                          const speedStdVal = Number(r.speedStd ?? 34.67);
                          const speedSetVal = Number(r.speedSet ?? 45.00);
                          const speedActVal = Number(r.speed ?? r.speedActual ?? 42.00);
                          const goodVal = Number(r.goodKg ?? r.good ?? 12500);
                          const rejectVal = Number(r.rejectKg ?? r.reject ?? 0);
                          const actualVal = Number(r.actualKg ?? r.actual ?? goodVal + rejectVal);
                          const targetVal = Number(r.targetKg ?? r.target ?? 15000);

                          const mePct = Number(r['%ME'] ?? (planTimeVal > 0 ? (runTimeVal / planTimeVal) * 100 : 100));
                          const perfPct = Number(r['%Perf'] ?? (speedSetVal > 0 ? (speedActVal / speedSetVal) * 100 : 100));
                          const qualPct = Number(r['%Quality'] ?? (actualVal > 0 ? (goodVal / actualVal) * 100 : 100));
                          const oeePct = Number(r['%OEE'] ?? (mePct * perfPct * qualPct) / 10000);

                          return (
                            <tr key={r.id || `oee-${idx}`} className="hover:bg-blue-50/40 even:bg-slate-50/60 transition-colors text-slate-700">
                              <td className="p-2 border-r border-slate-200 font-mono font-bold text-slate-800 whitespace-nowrap">{reportDateVal}</td>
                              <td className="p-2 border-r border-slate-200 whitespace-nowrap">
                                <span className="inline-flex items-center gap-1.5 font-bold text-slate-900 font-display">
                                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: m.color }}></span>
                                  {machineName}
                                </span>
                              </td>
                              <td className="p-2 border-r border-slate-200 text-center whitespace-nowrap">
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-blue-50 text-blue-800 border border-blue-200/80">
                                  {shiftVal} ({shiftTypeVal})
                                </span>
                              </td>
                              <td className="p-2 border-r border-slate-200 font-semibold text-slate-800 whitespace-nowrap">{operatorVal}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{renderPctBadge(oeePct)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{renderPctBadge(perfPct)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{speedStdVal.toFixed(1)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{speedSetVal.toFixed(1)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-blue-700 whitespace-nowrap">{speedActVal.toFixed(1)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-semibold whitespace-nowrap">{Math.round(targetVal).toLocaleString()}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-semibold whitespace-nowrap">{Math.round(actualVal).toLocaleString()}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-emerald-700 whitespace-nowrap">{Math.round(goodVal).toLocaleString()}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-rose-700 whitespace-nowrap">{Math.round(rejectVal).toLocaleString()}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{renderPctBadge(mePct)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{renderPctBadge(qualPct)}</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{planTimeVal}m</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono whitespace-nowrap">{runTimeVal}m</td>
                              <td className="p-2 border-r border-slate-200 text-right font-mono font-bold text-amber-700 whitespace-nowrap">{bdVal}m</td>
                              <td className="p-2 border-r border-slate-200 text-slate-600 max-w-[180px] truncate" title={r.notes || ''}>
                                {r.notes || '-'}
                              </td>
                              <td className="p-2 text-center whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setPendingDeleteOee(item)}
                                  title="ลบรายการนี้"
                                  className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                {oeeList.length > oeeVisibleCount && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setOeeVisibleCount((c) => c + 30)}
                      className="px-5 py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black shadow-md transition"
                    >
                      แสดงเพิ่มอีก 30 รายการ (แสดง {Math.min(oeeVisibleCount, oeeList.length)} / {oeeList.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setOeeVisibleCount(oeeList.length)}
                      className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-black shadow-xs transition"
                    >
                      แสดงทั้งหมด ({oeeList.length})
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>

      <DeletePinModal
        isOpen={Boolean(pendingDeleteOee)}
        itemLabel={
          pendingDeleteOee
            ? `${pendingDeleteOee.machine || 'เครื่องบรรจุ'} • ${pendingDeleteOee.reportDate || formatDDMMYYYY(pendingDeleteOee.datetime)} (กะ ${pendingDeleteOee.shift || '-'})`
            : undefined
        }
        onClose={() => setPendingDeleteOee(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteOee) return;
          const target = pendingDeleteOee;
          const targetDocId = String(target._docId || target.id);
          setRecords((prev) =>
            prev.filter(
              (rec) => String(rec.id) !== String(target.id) && String(rec._docId || rec.id) !== targetDocId
            )
          );
          LocalCache.setLocalRecords(
            LocalCache.getLocalRecords().filter(
              (rec) => String(rec.id) !== String(target.id) && String(rec._docId || rec.id) !== targetDocId
            )
          );
          const db = await loadDatabaseService();
          await db.deleteOeeRecord(target);
          showToast('ลบรายการ OEE แล้ว ✔');
        }}
      />
    </div>
  );
};

export default OeeView;
