import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Factory,
  FileSpreadsheet,
  GaugeCircle,
  RotateCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Thermometer,
} from 'lucide-react';
import type Chart from 'chart.js/auto';
import type * as XLSXType from 'xlsx-js-style';
import { InspectionRecord } from '../types';
import {
  MACHINES,
  MachineOption,
  isSameMachineName,
  MACHINE_SPEED_SPECS,
  INSPECTORS,
  InspectorOption,
  FILTER_YEARS,
  pad,
  matchesDateFilter,
  formatDDMMYYYY,
  recordOk,
  renderPctBadge,
} from '../constants/packing';
import { getSealQuarterInfoForDate } from '../services/localCache';
import {
  AiInsightResult,
  analyzeStatsLocally,
  analyzeOeeLocally,
  analyzeMachineLocally,
} from '../services/localAiAnalyzer';

const getMaintenanceInsights = (machineName: string, recs: InspectionRecord[]) => {
  const mRecs = recs.filter((r) => isSameMachineName(r.machine, machineName));
  if (mRecs.length === 0) {
    return {
      level: 'optimal',
      title: 'สถานะเครื่องจักร: ปกติ (ยังไม่มีข้อมูลประวัติเพียงพอ)',
      advice: 'เริ่มบันทึกข้อมูลการตรวจสอบสม่ำเสมอเพื่อเปิดใช้งานระบบวิเคราะห์แนวโน้มอัจฉริยะ',
    };
  }

  const recent = mRecs.slice(0, 5);
  const failCount = recent.filter((r) => !recordOk(r)).length;

  if (failCount >= 2) {
    return {
      level: 'critical',
      title: '🚨 คำเตือนด่วน: ตรวจพบความผิดพลาดบ่อยครั้งในรอบล่าสุด',
      advice: 'แนะนำให้หยุดเครื่องชั่วคราวเพื่อตรวจสอบชุดซีลความร้อน (Thermal Seal) และฮีตเตอร์ทันที',
    };
  } else if (failCount === 1) {
    return {
      level: 'warning',
      title: '⚠️ เฝ้าระวัง: พบค่าหลุดสเปค 1 รายการในรอบล่าสุด',
      advice: 'ควรตรวจสอบอุณหภูมิฮีตเตอร์และสภาพเทปล่อนกันติดบริเวณก้านซีล',
    };
  } else {
    return {
      level: 'optimal',
      title: '✨ สภาพเครื่องจักรยอดเยี่ยม (Optimal Condition)',
      advice: 'ค่าอุณหภูมิและความเร็วอยู่ในเกณฑ์มาตรฐานสเปคต่อเนื่อง ไม่มีแนวโน้มความผิดปกติ',
    };
  }
};

const getMachineSpec = (mName: string, machines: MachineOption[] = MACHINES) => {
  const found = machines.find((m) => isSameMachineName(m.name, mName));
  const id = found ? found.id : machines[0]?.id ?? 1;
  return MACHINE_SPEED_SPECS[id] || { std: 34.67, set: 45.00 };
};

const computeOperatorData = (
  opName: string,
  records: InspectionRecord[],
  dashFilterMachine: string,
  dashFilterDate: string,
  dashFilterShift: string,
  machines: MachineOption[] = MACHINES
) => {
  const insRecs = records.filter((r) => {
    if (r.operator !== opName) return false;
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterMachine !== 'all' && !isSameMachineName(r.machine, dashFilterMachine)) return false;
    return true;
  });

  const activeRecs = insRecs;
  const fallbackName = machines[0]?.name || 'เครื่องบรรจุ 1Kg No.1';

  let machineNames = Array.from(new Set(activeRecs.map((r) => r.machine || fallbackName)));
  if (dashFilterMachine !== 'all') {
    machineNames = machineNames.filter((mName) => isSameMachineName(mName, dashFilterMachine));
  }

  const machineRows = machineNames.map((mName) => {
    const subRecs = activeRecs.filter((r) => isSameMachineName(r.machine, mName));
    const subPlan = subRecs.reduce((acc, r) => acc + (r.shiftType === '12h' ? 720 : 480), 0);
    const subBd = subRecs.reduce((acc, r) => acc + (r.breakdownMin ?? 0), 0);
    const subRun = Math.max(0, subPlan - subBd);
    const spec = getMachineSpec(mName);
    const subSpeedStd =
      subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedStd) || spec.std), 0) / subRecs.length : 0;
    const subSpeedSet =
      subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedSet) || spec.set), 0) / subRecs.length : 0;
    const subSpeedAct =
      subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (r.speed || subSpeedSet), 0) / subRecs.length : 0;
    const subGood = subRecs.reduce((acc, r) => acc + (r.goodKg ?? 0), 0);
    const subReject = subRecs.reduce((acc, r) => acc + (r.rejectKg ?? 0), 0);
    const subAction = subRecs.reduce((acc, r) => acc + (r.actualKg ?? (r.goodKg || 0) + (r.rejectKg || 0)), 0);
    const subTarget = subRecs.reduce((acc, r) => acc + (r.targetKg ?? subSpeedStd * subRun), 0);
    const subMe = subPlan > 0 ? (subRun / subPlan) * 100 : 0;
    const subPerf = subSpeedSet > 0 ? (subSpeedAct / subSpeedSet) * 100 : 0;
    const subQual = subAction > 0 ? (subGood / subAction) * 100 : 0;
    const subOee = (subMe * subPerf * subQual) / 10000;

    return {
      name: mName,
      planTime: subPlan,
      bd: subBd,
      runTime: subRun,
      speedStd: subSpeedStd,
      speedSet: subSpeedSet,
      speedAct: subSpeedAct,
      target: subTarget,
      actual: subAction,
      good: subGood,
      reject: subReject,
      me: subMe,
      perf: subPerf,
      quality: subQual,
      oee: subOee,
    };
  });

  const planTime = machineRows.reduce((acc, m) => acc + m.planTime, 0);
  const bd = machineRows.reduce((acc, m) => acc + m.bd, 0);
  const runTime = machineRows.reduce((acc, m) => acc + m.runTime, 0);
  const target = machineRows.reduce((acc, m) => acc + m.target, 0);
  const actual = machineRows.reduce((acc, m) => acc + m.actual, 0);
  const good = machineRows.reduce((acc, m) => acc + m.good, 0);
  const reject = machineRows.reduce((acc, m) => acc + m.reject, 0);

  const speedStd = machineRows.length > 0 ? machineRows.reduce((acc, m) => acc + m.speedStd, 0) / machineRows.length : 0;
  const speedSet = machineRows.length > 0 ? machineRows.reduce((acc, m) => acc + m.speedSet, 0) / machineRows.length : 0;
  const speedAct = machineRows.length > 0 ? machineRows.reduce((acc, m) => acc + m.speedAct, 0) / machineRows.length : 0;

  const me = planTime > 0 ? (runTime / planTime) * 100 : 0;
  const perf = speedSet > 0 ? (speedAct / speedSet) * 100 : 0;
  const quality = actual > 0 ? (good / actual) * 100 : 0;
  const oee = (me * perf * quality) / 10000;

  return {
    operatorName: opName,
    planTime,
    bd,
    runTime,
    target,
    actual,
    good,
    reject,
    speedStd,
    speedSet,
    speedAct,
    me,
    perf,
    quality,
    oee,
    machineRows,
  };
};

const getMachineOnlyList = (
  records: InspectionRecord[],
  dashFilterDate: string,
  dashFilterShift: string,
  dashFilterOperator: string,
  dashFilterMachine: string,
  machines: MachineOption[] = MACHINES
) => {
  const filtered = records.filter((r) => {
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterOperator !== 'all' && r.operator !== dashFilterOperator) return false;
    if (dashFilterMachine !== 'all' && !isSameMachineName(r.machine, dashFilterMachine)) return false;
    return true;
  });

  let machineNames = machines.map((m) => m.name);
  if (dashFilterMachine !== 'all') {
    machineNames = [dashFilterMachine];
  }

  return machineNames
    .map((mName) => {
      const subRecs = filtered.filter((r) => isSameMachineName(r.machine, mName));
      const subPlan = subRecs.reduce((acc, r) => acc + (r.shiftType === '12h' ? 720 : 480), 0);
      const subBd = subRecs.reduce((acc, r) => acc + (r.breakdownMin ?? 0), 0);
      const subRun = Math.max(0, subPlan - subBd);
      const spec = getMachineSpec(mName, machines);
      const subSpeedStd =
        subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedStd) || spec.std), 0) / subRecs.length : 0;
      const subSpeedSet =
        subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedSet) || spec.set), 0) / subRecs.length : 0;
      const subSpeedAct =
        subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (r.speed || subSpeedSet), 0) / subRecs.length : 0;
      const subGood = subRecs.reduce((acc, r) => acc + (r.goodKg ?? 0), 0);
      const subReject = subRecs.reduce((acc, r) => acc + (r.rejectKg ?? 0), 0);
      const subAction = subRecs.reduce((acc, r) => acc + (r.actualKg ?? (r.goodKg || 0) + (r.rejectKg || 0)), 0);
      const subTarget = subRecs.reduce((acc, r) => acc + (r.targetKg ?? subSpeedStd * subRun), 0);
      const subMe = subPlan > 0 ? (subRun / subPlan) * 100 : 0;
      const subPerf = subSpeedSet > 0 ? (subSpeedAct / subSpeedSet) * 100 : 0;
      const subQual = subAction > 0 ? (subGood / subAction) * 100 : 0;
      const subOee = (subMe * subPerf * subQual) / 10000;

      return {
        name: mName,
        planTime: subPlan,
        bd: subBd,
        runTime: subRun,
        speedStd: subSpeedStd,
        speedSet: subSpeedSet,
        speedAct: subSpeedAct,
        target: subTarget,
        actual: subAction,
        good: subGood,
        reject: subReject,
        me: subMe,
        perf: subPerf,
        quality: subQual,
        oee: subOee,
        hasRecords: subRecs.length > 0,
      };
    })
    .filter((m) => m.hasRecords);
};

const runLocalAiAnalysis = (
  computeFn: () => AiInsightResult,
  setLoading: React.Dispatch<React.SetStateAction<boolean>>,
  setError: React.Dispatch<React.SetStateAction<string | null>>,
  setInsight: React.Dispatch<React.SetStateAction<AiInsightResult | null>>
) => {
  setLoading(true);
  setError(null);
  window.setTimeout(() => {
    try {
      const result = computeFn();
      setInsight(result);
    } catch (err: any) {
      setError(err?.message || 'เกิดข้อผิดพลาดในการประมวลผลข้อมูลบนเครื่อง');
    } finally {
      setLoading(false);
    }
  }, 80);
};

const AiInsightPanel: React.FC<{
  title: string;
  subtitle: string;
  loading: boolean;
  error: string | null;
  insight: AiInsightResult | null;
  onRefresh: () => void;
  onClose: () => void;
  accent?: 'violet' | 'blue' | 'cyan';
  cardBg: string;
}> = ({ title, subtitle, loading, error, insight, onRefresh, onClose, accent = 'violet', cardBg }) => {
  const subCardBg = 'bg-white/76 border-white/80 text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]';
  const headerGrad =
    accent === 'blue'
      ? 'from-blue-600 via-indigo-600 to-cyan-600'
      : accent === 'cyan'
        ? 'from-indigo-600 via-cyan-600 to-teal-600'
        : 'from-violet-600 via-indigo-600 to-blue-600';

  const levelStyles =
    insight?.level === 'critical'
      ? { badge: 'bg-rose-600 text-white', border: 'border-rose-300', bg: 'bg-rose-50/75', label: 'CRITICAL' }
      : insight?.level === 'warning'
        ? { badge: 'bg-amber-500 text-white', border: 'border-amber-300', bg: 'bg-amber-50/75', label: 'WARNING' }
        : { badge: 'bg-emerald-600 text-white', border: 'border-emerald-300', bg: 'bg-emerald-50/75', label: 'OPTIMAL' };

  return (
    <div className={`animate-subtab-enter rounded-2xl border border-indigo-200/90 backdrop-blur-2xl shadow-glass overflow-hidden glass-sheen ${cardBg}`}>
      <div className={`px-4 py-3 bg-gradient-to-r ${headerGrad} text-white flex flex-col sm:flex-row sm:items-center justify-between gap-2`}>
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-white/20 border border-white/30 flex items-center justify-center shrink-0">
            <Sparkles className={`w-4 h-4 text-white ${loading ? 'animate-spin' : ''}`} />
          </div>
          <div>
            <h4 className="text-xs sm:text-sm font-black font-display flex items-center gap-2">
              <span>{title}</span>
              {insight && !loading && (
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-black ${levelStyles.badge}`}>
                  {levelStyles.label}
                </span>
              )}
            </h4>
            <p className="text-[10px] text-white/85 font-semibold">{subtitle}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-white/20 hover:bg-white/30 border border-white/30 text-white text-[11px] font-black flex items-center gap-1.5 transition disabled:opacity-60"
          >
            <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'กำลังวิเคราะห์...' : 'วิเคราะห์ใหม่'}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-2.5 py-1.5 rounded-xl bg-black/15 hover:bg-black/25 text-white text-[11px] font-bold transition"
          >
            ปิด ✕
          </button>
        </div>
      </div>

      <div className="p-4 space-y-3">
        {loading && (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-4 bg-indigo-100/80 rounded-lg w-2/3" />
            <div className="h-3 bg-slate-200/70 rounded-lg w-full" />
            <div className="h-3 bg-slate-200/70 rounded-lg w-5/6" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
              <div className="h-24 bg-white/70 rounded-xl border border-slate-200/70" />
              <div className="h-24 bg-white/70 rounded-xl border border-slate-200/70" />
            </div>
          </div>
        )}

        {!loading && error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50/85 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-start gap-2.5 text-rose-800">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="text-xs font-semibold">
                <p className="font-black">ไม่สามารถเรียกใช้ AI Mode ได้</p>
                <p className="text-[11px] text-rose-700 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black shrink-0 transition"
            >
              ลองใหม่อีกครั้ง
            </button>
          </div>
        )}

        {!loading && !error && insight && (
          <>
            <div className={`rounded-xl border p-3.5 ${levelStyles.border} ${levelStyles.bg}`}>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-black text-slate-900 font-display">{insight.headline}</p>
                {insight.focusTarget && (
                  <span className="px-2.5 py-1 rounded-lg bg-white/90 border border-indigo-200 text-[11px] font-bold text-indigo-800 shrink-0">
                    🎯 โฟกัส: {insight.focusTarget}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-700 font-medium mt-1.5 leading-relaxed">{insight.summary}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className={`rounded-xl border p-3.5 space-y-2 ${subCardBg}`}>
                <div className="text-[11px] font-black text-indigo-700 flex items-center gap-1.5 font-display">
                  <Activity className="w-3.5 h-3.5" /> ประเด็นสำคัญที่ตรวจพบ
                </div>
                <ul className="space-y-1.5">
                  {(insight.findings || []).map((item, i) => (
                    <li key={i} className="text-xs text-slate-700 font-medium flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-indigo-100 text-indigo-700 font-mono font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`rounded-xl border p-3.5 space-y-2 ${subCardBg}`}>
                <div className="text-[11px] font-black text-emerald-700 flex items-center gap-1.5 font-display">
                  <CheckCircle2 className="w-3.5 h-3.5" /> ข้อเสนอแนะเชิงปฏิบัติ
                </div>
                <ul className="space-y-1.5">
                  {(insight.recommendations || []).map((item, i) => (
                    <li key={i} className="text-xs text-slate-700 font-medium flex items-start gap-2">
                      <span className="w-4 h-4 rounded-full bg-emerald-100 text-emerald-700 font-black text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                        ✓
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export interface MachineTrendPanelProps {
  records: InspectionRecord[];
  sealTempRecords: InspectionRecord[];
  selectedMachine: number;
  setSelectedMachine: React.Dispatch<React.SetStateAction<number>>;
  customSpeedSpecs: Record<number, { std: number; set: number }>;
  cardBg: string;
  inputBg: string;
  textMuted: string;
  machines?: MachineOption[];
}

export const MachineTrendPanel: React.FC<MachineTrendPanelProps> = ({
  records,
  sealTempRecords,
  selectedMachine,
  setSelectedMachine,
  customSpeedSpecs,
  cardBg,
  inputBg,
  textMuted,
  machines = MACHINES,
}) => {
  const [aiModeMachine, setAiModeMachine] = useState(false);
  const [aiMachineLoading, setAiMachineLoading] = useState(false);
  const [aiMachineError, setAiMachineError] = useState<string | null>(null);
  const [aiMachineInsight, setAiMachineInsight] = useState<AiInsightResult | null>(null);

  const speedChartRef = useRef<HTMLCanvasElement | null>(null);
  const tempChartRef = useRef<HTMLCanvasElement | null>(null);
  const speedChartInstance = useRef<Chart | null>(null);
  const tempChartInstance = useRef<Chart | null>(null);

  const activeMachineObj = machines.find((m) => m.id === selectedMachine) || machines[0];
  const sealTrendSourceRecords = sealTempRecords.length > 0 ? sealTempRecords : records;
  const dashMachineRecords = sealTrendSourceRecords.filter((r) => isSameMachineName(r.machine, activeMachineObj.name));
  const dashLatestRecord = dashMachineRecords.length > 0 ? dashMachineRecords[0] : null;
  const dashMachineHealth = !dashLatestRecord ? 'unknown' : recordOk(dashLatestRecord) ? 'good' : 'bad';

  useEffect(() => {
    if (!aiModeMachine) return;
    const machineRecs = sealTrendSourceRecords.filter((r) => isSameMachineName(r.machine, activeMachineObj.name)).slice(0, 25);
    const machineSpeedSpec = customSpeedSpecs[activeMachineObj.id] || MACHINE_SPEED_SPECS[activeMachineObj.id];
    setAiMachineError(null);
    setAiMachineInsight(analyzeMachineLocally(activeMachineObj.name, machineRecs, machineSpeedSpec));
  }, [aiModeMachine, activeMachineObj.id, activeMachineObj.name, sealTrendSourceRecords, customSpeedSpecs]);

  useEffect(() => {
    const recs = sealTrendSourceRecords
      .filter((r) => isSameMachineName(r.machine, activeMachineObj.name))
      .slice()
      .sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime())
      .slice(-30);

    if (recs.length === 0) return;

    let cancelled = false;
    import('chart.js/auto').then(({ default: ChartCtor }) => {
      if (cancelled) return;
      const labels = recs.map((r) => {
        const d = new Date(r.datetime);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      });
      const speeds = recs.map((r) => r.speed);
      const gridColor = '#e2e8f0';
      const textColor = '#334155';
      ChartCtor.defaults.font.family = "'Roboto', 'Noto Sans Thai', sans-serif";

      if (speedChartInstance.current) speedChartInstance.current.destroy();
      if (tempChartInstance.current) tempChartInstance.current.destroy();

      if (speedChartRef.current) {
        speedChartInstance.current = new ChartCtor(speedChartRef.current, {
          type: 'line',
          data: {
            labels,
            datasets: [
              {
                label: 'Speed (bag/min)',
                data: speeds,
                borderColor: '#2563eb',
                backgroundColor: 'rgba(37, 99, 235, 0.12)',
                tension: 0.35,
                fill: true,
                pointRadius: 4,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { display: false } },
              y: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { color: gridColor } },
            },
          },
        });
      }

      if (tempChartRef.current) {
        tempChartInstance.current = new ChartCtor(tempChartRef.current, {
          type: 'line',
          data: {
            labels,
            datasets: [
              { label: 'ซีลหน้า/บน', data: recs.map((r) => r.tempFront), borderColor: '#ef4444', tension: 0.25 },
              { label: 'ซีลหลัง/ล่าง', data: recs.map((r) => r.tempBack), borderColor: '#3b82f6', tension: 0.25 },
              { label: 'ซีลกลาง', data: recs.map((r) => r.tempMid), borderColor: '#10b981', tension: 0.25 },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { display: false } },
              y: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { color: gridColor } },
            },
          },
        });
      }
    });

    return () => {
      cancelled = true;
      if (speedChartInstance.current) speedChartInstance.current.destroy();
      if (tempChartInstance.current) tempChartInstance.current.destroy();
    };
  }, [activeMachineObj.name, sealTrendSourceRecords]);

  const insight = getMaintenanceInsights(activeMachineObj.name, sealTrendSourceRecords);
  const triggerMachineAi = () => {
    const machineRecs = sealTrendSourceRecords.filter((r) => isSameMachineName(r.machine, activeMachineObj.name)).slice(0, 25);
    const machineSpeedSpec = customSpeedSpecs[activeMachineObj.id] || MACHINE_SPEED_SPECS[activeMachineObj.id];
    runLocalAiAnalysis(
      () => analyzeMachineLocally(activeMachineObj.name, machineRecs, machineSpeedSpec),
      setAiMachineLoading,
      setAiMachineError,
      setAiMachineInsight
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        {machines.length === 1 ? (
          <div className="w-full max-w-sm">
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
                    className={`relative overflow-hidden py-2.5 px-4 rounded-2xl font-black text-xs md:text-sm transition-all duration-200 flex items-center justify-center gap-2 border active:scale-95 ${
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
          </div>
        ) : (
          <div className="relative w-full max-w-sm">
            <Factory className="absolute left-3.5 top-3.5 w-4 h-4 text-blue-600 pointer-events-none" />
            <select
              value={selectedMachine}
              onChange={(e) => setSelectedMachine(Number(e.target.value))}
              className={`w-full border rounded-xl py-2.5 pl-10 pr-4 text-xs md:text-sm font-black focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm ${inputBg}`}
            >
              {machines.map((m) => {
                const emojis = ['🤖', '⚙️', '⚡', '🚀', '🔮', '📦', '🌟'];
                const emoji = emojis[(m.id - 1) % emojis.length];
                return (
                  <option key={m.id} value={m.id}>
                    {emoji} {m.name}
                  </option>
                );
              })}
            </select>
          </div>
        )}
      </div>

      {/* Machine Health Indicator */}
      <div className={`backdrop-blur-2xl border rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover flex flex-col sm:flex-row items-center justify-between gap-4 ${cardBg}`}>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 ${
              dashMachineHealth === 'good'
                ? 'bg-emerald-500 shadow-emerald-500/30'
                : dashMachineHealth === 'bad'
                  ? 'bg-rose-500 shadow-rose-500/30'
                  : 'bg-amber-500 shadow-amber-500/30'
            }`}
          >
            <ShieldCheck className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black font-display text-slate-900">Machine Health Status: {activeMachineObj.name}</h3>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono uppercase shadow-sm ${
                  dashMachineHealth === 'good'
                    ? 'bg-emerald-500/20 text-emerald-800 border border-emerald-500/40'
                    : dashMachineHealth === 'bad'
                      ? 'bg-rose-500/20 text-rose-800 border border-rose-500/40'
                      : 'bg-amber-500/25 text-amber-800 border border-amber-500/40'
                }`}
              >
                {dashMachineHealth === 'good'
                  ? '● GREEN (Healthy)'
                  : dashMachineHealth === 'bad'
                    ? '● RED (Attention Required)'
                    : '● YELLOW (No Data)'}
              </span>
            </div>
            <p className={`text-xs font-semibold mt-0.5 ${textMuted}`}>
              {dashLatestRecord
                ? `ตรวจสอบล่าสุด: ${formatDDMMYYYY(dashLatestRecord.datetime)} | กะ ${dashLatestRecord.shift} (${dashLatestRecord.operator})`
                : 'ยังไม่มีประวัติการตรวจเช็คในระบบสำหรับเครื่องนี้'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-center justify-end shrink-0">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 shadow-inner ${
              dashMachineHealth === 'good'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : dashMachineHealth === 'bad'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : 'bg-amber-50 text-amber-700 border-amber-200'
            }`}
          >
            {dashMachineHealth === 'good'
              ? '✔ เครื่องจักรพร้อมปฏิบัติงาน 100%'
              : dashMachineHealth === 'bad'
                ? '✘ ตรวจพบความผิดปกติในรอบล่าสุด'
                : '⚠️ รอการตรวจสอบครั้งแรก'}
          </div>
        </div>
      </div>

      {/* Maintenance & Predictive Alert Section */}
      <div className="space-y-3">
        <div
          className={`backdrop-blur-2xl border rounded-2xl p-4 shadow-glass glass-panel ${cardBg} border-l-4 ${
            insight.level === 'critical'
              ? 'border-l-rose-600 bg-rose-50/60'
              : insight.level === 'warning'
                ? 'border-l-amber-500 bg-amber-50/60'
                : 'border-l-emerald-500 bg-emerald-50/60'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md ${
                  insight.level === 'critical' ? 'bg-rose-600' : insight.level === 'warning' ? 'bg-amber-500' : 'bg-emerald-600'
                }`}
              >
                {insight.level === 'critical' ? (
                  <ShieldAlert className="w-5 h-5 animate-bounce" />
                ) : insight.level === 'warning' ? (
                  <ShieldAlert className="w-5 h-5" />
                ) : (
                  <ShieldCheck className="w-5 h-5" />
                )}
              </div>
              <div>
                <h4 className="text-xs md:text-sm font-black text-slate-900 font-display flex items-center gap-2 flex-wrap">
                  <span>Maintenance & Predictive Alert: {activeMachineObj.name}</span>
                  <span
                    className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-black ${
                      insight.level === 'critical'
                        ? 'bg-rose-600 text-white'
                        : insight.level === 'warning'
                          ? 'bg-amber-500 text-white'
                          : 'bg-emerald-600 text-white'
                    }`}
                  >
                    {insight.level.toUpperCase()}
                  </span>
                </h4>
                <p className="text-xs font-bold text-slate-800 mt-1">{insight.title}</p>
                <p className="text-xs font-semibold text-slate-600 mt-0.5">{insight.advice}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const next = !aiModeMachine;
                setAiModeMachine(next);
                if (next) triggerMachineAi();
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shrink-0 shadow-sm active:scale-95 ${
                aiModeMachine
                  ? 'bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 text-white shadow-indigo-500/30'
                  : 'bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-800 border border-indigo-300'
              }`}
            >
              <Sparkles className={`w-3.5 h-3.5 ${aiMachineLoading ? 'animate-spin' : ''}`} />
              <span>{aiModeMachine ? 'AI Mode: ON' : 'AI Mode'}</span>
            </button>
          </div>
        </div>

        {aiModeMachine && (
          <AiInsightPanel
            title={`AI Predictive Maintenance: ${activeMachineObj.name}`}
            subtitle="วิเคราะห์แนวโน้มความร้อน Seal, Speed และความเสี่ยงชิ้นส่วนสึกหรอบนอุปกรณ์ทันที (Offline AI Mode)"
            loading={aiMachineLoading}
            error={aiMachineError}
            insight={aiMachineInsight}
            onRefresh={triggerMachineAi}
            onClose={() => setAiModeMachine(false)}
            accent="cyan"
            cardBg={cardBg}
          />
        )}
      </div>

      {/* Trend Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className={`backdrop-blur-xl border rounded-2xl p-4 shadow-lg ${cardBg}`}>
          <h3 className="text-xs md:text-sm font-black flex items-center gap-2 mb-3 font-display text-slate-900">
            <GaugeCircle className="w-4 h-4 text-blue-600" /> แนวโน้มความเร็วบรรจุ Speed (bag/min)
          </h3>
          <div className="h-60 relative">
            <canvas ref={speedChartRef}></canvas>
          </div>
        </div>

        <div className={`backdrop-blur-xl border rounded-2xl p-4 shadow-lg ${cardBg}`}>
          <h3 className="text-xs md:text-sm font-black flex items-center gap-2 mb-3 font-display text-slate-900">
            <Thermometer className="w-4 h-4 text-amber-500" /> แนวโน้มค่าอุณหภูมิความร้อน (°C)
          </h3>
          <div className="h-60 relative">
            <canvas ref={tempChartRef}></canvas>
          </div>
        </div>
      </div>
    </div>
  );
};

export interface OeeReportPanelProps {
  records: InspectionRecord[];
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
  cardBg: string;
  machines?: MachineOption[];
  inspectors?: InspectorOption[];
}

export const OeeReportPanel: React.FC<OeeReportPanelProps> = ({
  records,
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
  cardBg,
  machines = MACHINES,
  inspectors = INSPECTORS,
}) => {
  const [aiModeOee, setAiModeOee] = useState(false);
  const [aiOeeLoading, setAiOeeLoading] = useState(false);
  const [aiOeeError, setAiOeeError] = useState<string | null>(null);
  const [aiOeeInsight, setAiOeeInsight] = useState<AiInsightResult | null>(null);

  const filteredDashRecords = records.filter((r) => {
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterOperator !== 'all' && r.operator !== dashFilterOperator) return false;
    if (dashFilterMachine !== 'all' && !isSameMachineName(r.machine, dashFilterMachine)) return false;
    return true;
  });

  const recordOperators = Array.from(new Set(filteredDashRecords.map((r) => r.operator).filter(Boolean)));
  const activeOperators = recordOperators.length > 0 ? recordOperators : inspectors.map((i) => i.name);
  const displayOperators = activeOperators.filter((opName) => {
    if (dashFilterOperator !== 'all' && opName !== dashFilterOperator) return false;
    return true;
  });

  const handleExportDashboardExcel = async () => {
    const XLSX = await import('xlsx-js-style');
    type ExportRowItem = {
      kind: 'operator' | 'machine' | 'machineOnly' | 'total';
      label: string;
      oee: number;
      perf: number;
      speedStd: number;
      speedSet: number;
      speedAct: number;
      target: number;
      actual: number;
      good: number;
      reject: number;
      me: number;
      quality: number;
      planTime: number;
      runTime: number;
      bd: number;
    };

    const rowsToExport: ExportRowItem[] = [];

    if (dashViewMode === 'machineOnly') {
      const machineList = getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine, machines);
      machineList.forEach((mRow) => {
        rowsToExport.push({
          kind: 'machineOnly',
          label: mRow.name,
          oee: mRow.oee,
          perf: mRow.perf,
          speedStd: mRow.speedStd,
          speedSet: mRow.speedSet,
          speedAct: mRow.speedAct,
          target: mRow.target,
          actual: mRow.actual,
          good: mRow.good,
          reject: mRow.reject,
          me: mRow.me,
          quality: mRow.quality,
          planTime: mRow.planTime,
          runTime: mRow.runTime,
          bd: mRow.bd,
        });
      });

      const totPlan = machineList.reduce((acc, d) => acc + d.planTime, 0);
      const totRun = machineList.reduce((acc, d) => acc + d.runTime, 0);
      const totBd = machineList.reduce((acc, d) => acc + d.bd, 0);
      const totTarget = machineList.reduce((acc, d) => acc + d.target, 0);
      const totAction = machineList.reduce((acc, d) => acc + d.actual, 0);
      const totGood = machineList.reduce((acc, d) => acc + d.good, 0);
      const totReject = machineList.reduce((acc, d) => acc + d.reject, 0);
      const avgStd = machineList.length > 0 ? machineList.reduce((acc, d) => acc + d.speedStd, 0) / machineList.length : 0;
      const avgSet = machineList.length > 0 ? machineList.reduce((acc, d) => acc + d.speedSet, 0) / machineList.length : 0;
      const avgAct = machineList.length > 0 ? machineList.reduce((acc, d) => acc + d.speedAct, 0) / machineList.length : 0;
      const avgMe = totPlan > 0 ? (totRun / totPlan) * 100 : 0;
      const avgPerf = avgSet > 0 ? (avgAct / avgSet) * 100 : 0;
      const avgQual = totAction > 0 ? (totGood / totAction) * 100 : 0;
      const avgOee = machineList.length > 0 ? (avgMe * avgPerf * avgQual) / 10000 : 0;

      rowsToExport.push({
        kind: 'total',
        label: 'Total / Average',
        oee: avgOee,
        perf: avgPerf,
        speedStd: avgStd,
        speedSet: avgSet,
        speedAct: avgAct,
        target: totTarget,
        actual: totAction,
        good: totGood,
        reject: totReject,
        me: avgMe,
        quality: avgQual,
        planTime: totPlan,
        runTime: totRun,
        bd: totBd,
      });
    } else {
      const operatorDataList = displayOperators
        .map((opName) => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, machines))
        .filter((d) => d.machineRows.length > 0);

      operatorDataList.forEach((opData) => {
        rowsToExport.push({
          kind: 'operator',
          label: opData.operatorName,
          oee: opData.oee,
          perf: opData.perf,
          speedStd: opData.speedStd,
          speedSet: opData.speedSet,
          speedAct: opData.speedAct,
          target: opData.target,
          actual: opData.actual,
          good: opData.good,
          reject: opData.reject,
          me: opData.me,
          quality: opData.quality,
          planTime: opData.planTime,
          runTime: opData.runTime,
          bd: opData.bd,
        });

        if (dashViewMode !== 'operatorOnly') {
          opData.machineRows.forEach((mRow) => {
            rowsToExport.push({
              kind: 'machine',
              label: `  - ${mRow.name}`,
              oee: mRow.oee,
              perf: mRow.perf,
              speedStd: mRow.speedStd,
              speedSet: mRow.speedSet,
              speedAct: mRow.speedAct,
              target: mRow.target,
              actual: mRow.actual,
              good: mRow.good,
              reject: mRow.reject,
              me: mRow.me,
              quality: mRow.quality,
              planTime: mRow.planTime,
              runTime: mRow.runTime,
              bd: mRow.bd,
            });
          });
        }
      });

      const totPlan = operatorDataList.reduce((acc, d) => acc + d.planTime, 0);
      const totRun = operatorDataList.reduce((acc, d) => acc + d.runTime, 0);
      const totBd = operatorDataList.reduce((acc, d) => acc + d.bd, 0);
      const totTarget = operatorDataList.reduce((acc, d) => acc + d.target, 0);
      const totAction = operatorDataList.reduce((acc, d) => acc + d.actual, 0);
      const totGood = operatorDataList.reduce((acc, d) => acc + d.good, 0);
      const totReject = operatorDataList.reduce((acc, d) => acc + d.reject, 0);
      const avgStd = operatorDataList.length > 0 ? operatorDataList.reduce((acc, d) => acc + d.speedStd, 0) / operatorDataList.length : 0;
      const avgSet = operatorDataList.length > 0 ? operatorDataList.reduce((acc, d) => acc + d.speedSet, 0) / operatorDataList.length : 0;
      const avgAct = operatorDataList.length > 0 ? operatorDataList.reduce((acc, d) => acc + d.speedAct, 0) / operatorDataList.length : 0;
      const avgMe = totPlan > 0 ? (totRun / totPlan) * 100 : 0;
      const avgPerf = avgSet > 0 ? (avgAct / avgSet) * 100 : 0;
      const avgQual = totAction > 0 ? (totGood / totAction) * 100 : 0;
      const avgOee = operatorDataList.length > 0 ? (avgMe * avgPerf * avgQual) / 10000 : 0;

      rowsToExport.push({
        kind: 'total',
        label: 'Total / Average',
        oee: avgOee,
        perf: avgPerf,
        speedStd: avgStd,
        speedSet: avgSet,
        speedAct: avgAct,
        target: totTarget,
        actual: totAction,
        good: totGood,
        reject: totReject,
        me: avgMe,
        quality: avgQual,
        planTime: totPlan,
        runTime: totRun,
        bd: totBd,
      });
    }

    const headers = [
      'Operator / Machine',
      'OEE %',
      'Perf %',
      'Speed Std.',
      'Speed Set',
      'Speed Act.',
      'Target (kg)',
      'Actual (kg)',
      'Good (kg)',
      'Reject (kg)',
      'ME %',
      'Quality %',
      'Plan Time',
      'Run Time',
      'BD (Min)',
    ];

    const headerGroupColors = [
      '2563EB', '2563EB', '2563EB',
      '9333EA', '9333EA', '9333EA',
      '059669', '059669', '059669', '059669',
      '4F46E5', '4F46E5',
      'D97706', 'D97706', 'D97706',
    ];

    const thinSlateBorder = {
      top: { style: 'thin', color: { rgb: 'CBD5E1' } },
      bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
      left: { style: 'thin', color: { rgb: 'CBD5E1' } },
      right: { style: 'thin', color: { rgb: 'CBD5E1' } },
    };

    const operatorRowBorder = {
      top: { style: 'medium', color: { rgb: '93C5FD' } },
      bottom: { style: 'thin', color: { rgb: 'BFDBFE' } },
      left: { style: 'thin', color: { rgb: 'BFDBFE' } },
      right: { style: 'thin', color: { rgb: 'BFDBFE' } },
    };

    const totalRowBorder = {
      top: { style: 'medium', color: { rgb: '1E3A8A' } },
      bottom: { style: 'medium', color: { rgb: '1E3A8A' } },
      left: { style: 'thin', color: { rgb: '3B82F6' } },
      right: { style: 'thin', color: { rgb: '3B82F6' } },
    };

    const getPctConditionCellStyle = (pct: number, baseBorder: any) => {
      let fillRgb = 'DCFCE7';
      let textRgb = '047857';
      let condBorderRgb = '86EFAC';
      if (pct < 60) {
        fillRgb = 'FFE4E6';
        textRgb = 'BE123C';
        condBorderRgb = 'FDA4AF';
      } else if (pct < 85) {
        fillRgb = 'FEF3C7';
        textRgb = 'B45309';
        condBorderRgb = 'FCD34D';
      }
      return {
        fill: { fgColor: { rgb: fillRgb } },
        font: { name: 'Tahoma', sz: 10, bold: true, color: { rgb: textRgb } },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: {
          top: baseBorder.top,
          bottom: baseBorder.bottom,
          left: { style: 'thin', color: { rgb: condBorderRgb } },
          right: { style: 'thin', color: { rgb: condBorderRgb } },
        },
      };
    };

    const ws: XLSXType.WorkSheet = {};
    const setCell = (r: number, c: number, cell: any) => {
      ws[XLSX.utils.encode_cell({ r, c })] = cell;
    };

    const viewModeLabel =
      dashViewMode === 'machineOnly' ? 'เฉพาะเครื่องจักร' : dashViewMode === 'operatorOnly' ? 'เฉพาะพนักงาน' : 'พนักงาน + เครื่อง';
    const filterSummary = `วันที่: ${dashFilterDate || 'ทั้งหมด'}  |  กะ: ${dashFilterShift === 'all' ? 'ทั้งหมด' : dashFilterShift}  |  ผู้ปฏิบัติงาน: ${dashFilterOperator === 'all' ? 'ทั้งหมด' : dashFilterOperator}  |  เครื่อง: ${dashFilterMachine === 'all' ? 'ทั้งหมด' : dashFilterMachine}  |  มุมมอง: ${viewModeLabel}`;

    for (let c = 0; c < headers.length; c++) {
      setCell(0, c, {
        t: 's',
        v: c === 0 ? 'Dashboard - Operator & Machine Performance (Smart Packing PRO)' : '',
        s: {
          fill: { fgColor: { rgb: '1D4ED8' } },
          font: { name: 'Tahoma', sz: 13, bold: true, color: { rgb: 'FFFFFF' } },
          alignment: { horizontal: 'left', vertical: 'center' },
          border: {
            top: { style: 'thin', color: { rgb: '1E40AF' } },
            bottom: { style: 'thin', color: { rgb: '1E40AF' } },
            left: c === 0 ? { style: 'thin', color: { rgb: '1E40AF' } } : undefined,
            right: c === headers.length - 1 ? { style: 'thin', color: { rgb: '1E40AF' } } : undefined,
          },
        },
      });
    }

    for (let c = 0; c < headers.length; c++) {
      setCell(1, c, {
        t: 's',
        v: c === 0 ? filterSummary : '',
        s: {
          fill: { fgColor: { rgb: 'EFF6FF' } },
          font: { name: 'Tahoma', sz: 10, bold: true, color: { rgb: '1E40AF' } },
          alignment: { horizontal: 'left', vertical: 'center' },
          border: {
            bottom: { style: 'medium', color: { rgb: '93C5FD' } },
            left: c === 0 ? { style: 'thin', color: { rgb: 'CBD5E1' } } : undefined,
            right: c === headers.length - 1 ? { style: 'thin', color: { rgb: 'CBD5E1' } } : undefined,
          },
        },
      });
    }

    headers.forEach((h, c) => {
      setCell(2, c, {
        t: 's',
        v: h,
        s: {
          fill: { fgColor: { rgb: headerGroupColors[c] } },
          font: { name: 'Tahoma', sz: 10, bold: true, color: { rgb: 'FFFFFF' } },
          alignment: { horizontal: c === 0 ? 'left' : 'right', vertical: 'center', wrapText: true },
          border: {
            top: { style: 'thin', color: { rgb: '1E293B' } },
            bottom: { style: 'medium', color: { rgb: '1E293B' } },
            left: { style: 'thin', color: { rgb: c === 0 ? '1E293B' : 'E2E8F0' } },
            right: { style: 'thin', color: { rgb: c === headers.length - 1 ? '1E293B' : 'E2E8F0' } },
          },
        },
      });
    });

    const rowHeights: XLSXType.RowInfo[] = [{ hpt: 28 }, { hpt: 22 }, { hpt: 26 }];
    let zebraIdx = 0;
    rowsToExport.forEach((item, idx) => {
      const r = 3 + idx;
      const isOperator = item.kind === 'operator';
      const isTotal = item.kind === 'total';
      const isMachineOnly = item.kind === 'machineOnly';

      if (isOperator) zebraIdx = 0;
      else zebraIdx++;

      const rowBg = isTotal ? '1D4ED8' : isOperator ? 'EFF6FF' : zebraIdx % 2 === 1 ? 'FFFFFF' : 'F8FAFC';
      const textColor = isTotal ? 'FFFFFF' : isOperator ? '1E3A8A' : '334155';
      const isBold = isTotal || isOperator || isMachineOnly;
      const rowBorder = isTotal ? totalRowBorder : isOperator ? operatorRowBorder : thinSlateBorder;

      const baseTextStyle = {
        fill: { fgColor: { rgb: rowBg } },
        font: { name: 'Tahoma', sz: 10, bold: isBold, color: { rgb: textColor } },
        alignment: { horizontal: 'left', vertical: 'center' },
        border: rowBorder,
      };
      const baseNumStyle = {
        fill: { fgColor: { rgb: rowBg } },
        font: { name: 'Tahoma', sz: 10, bold: isBold, color: { rgb: textColor } },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: rowBorder,
      };

      setCell(r, 0, { t: 's', v: item.label, s: baseTextStyle });
      setCell(r, 1, { t: 'n', v: item.oee / 100, z: '0.00%', s: getPctConditionCellStyle(item.oee, rowBorder) });
      setCell(r, 2, { t: 'n', v: item.perf / 100, z: '0.00%', s: getPctConditionCellStyle(item.perf, rowBorder) });
      setCell(r, 3, { t: 'n', v: Number(item.speedStd.toFixed(2)), z: '0.00', s: baseNumStyle });
      setCell(r, 4, { t: 'n', v: Number(item.speedSet.toFixed(2)), z: '0.00', s: baseNumStyle });
      setCell(r, 5, { t: 'n', v: Number(item.speedAct.toFixed(2)), z: '0.00', s: baseNumStyle });
      setCell(r, 6, { t: 'n', v: Math.round(item.target), z: '#,##0', s: baseNumStyle });
      setCell(r, 7, { t: 'n', v: Math.round(item.actual), z: '#,##0', s: baseNumStyle });
      setCell(r, 8, { t: 'n', v: Math.round(item.good), z: '#,##0', s: baseNumStyle });
      setCell(r, 9, { t: 'n', v: Math.round(item.reject), z: '#,##0', s: baseNumStyle });
      setCell(r, 10, { t: 'n', v: item.me / 100, z: '0.00%', s: getPctConditionCellStyle(item.me, rowBorder) });
      setCell(r, 11, { t: 'n', v: item.quality / 100, z: '0.00%', s: getPctConditionCellStyle(item.quality, rowBorder) });
      setCell(r, 12, { t: 'n', v: Math.round(item.planTime), z: '#,##0', s: baseNumStyle });
      setCell(r, 13, { t: 'n', v: Math.round(item.runTime), z: '#,##0', s: baseNumStyle });
      setCell(r, 14, { t: 'n', v: Math.round(item.bd), z: '#,##0', s: baseNumStyle });

      rowHeights.push({ hpt: isTotal ? 24 : isOperator ? 22 : 20 });
    });

    const lastRowIdx = 2 + rowsToExport.length;
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: lastRowIdx, c: headers.length - 1 } });
    ws['!merges'] = [
      { s: { r: 0, c: 0 }, e: { r: 0, c: headers.length - 1 } },
      { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } },
    ];
    ws['!cols'] = [
      { wch: 30 }, { wch: 11 }, { wch: 11 }, { wch: 12 }, { wch: 12 },
      { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 13 }, { wch: 12 },
      { wch: 11 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 11 },
    ];
    ws['!rows'] = rowHeights;

    if (rowsToExport.length > 1) {
      ws['!autofilter'] = {
        ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: lastRowIdx - 1, c: headers.length - 1 } }),
      };
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'DashboardPerformance');
    XLSX.writeFile(wb, `OEE_Dashboard_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('ส่งออก Excel แดชบอร์ดสำเร็จ ✔');
  };

  const triggerOeeAi = () => {
    const oeeRowsForAi = (
      dashViewMode === 'machineOnly'
        ? getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine, machines)
        : displayOperators
            .map((opName) => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, machines))
            .filter((d) => d.machineRows.length > 0)
    ).map((row: any) => ({
      name: row.name,
      oeePct: Number(row.oee?.toFixed(2) ?? 0),
      perfPct: Number(row.perf?.toFixed(2) ?? 0),
      mePct: Number(row.me?.toFixed(2) ?? 0),
      qualityPct: Number(row.quality?.toFixed(2) ?? 0),
      speedAct: Number(row.speedAct?.toFixed(2) ?? 0),
      targetKg: Math.round(row.target ?? 0),
      actualKg: Math.round(row.actual ?? 0),
      goodKg: Math.round(row.good ?? 0),
      rejectKg: Math.round(row.reject ?? 0),
      bdMin: row.bd ?? 0,
      machines: (row.machineRows || []).map((mr: any) => ({
        machine: mr.name,
        oeePct: Number(mr.oee?.toFixed(2) ?? 0),
        rejectKg: Math.round(mr.reject ?? 0),
        bdMin: mr.bd ?? 0,
      })),
    }));
    runLocalAiAnalysis(
      () =>
        analyzeOeeLocally({
          filters: {
            date: dashFilterDate || 'All',
            shift: dashFilterShift,
            operator: dashFilterOperator,
            machine: dashFilterMachine,
            viewMode: dashViewMode,
          },
          matchedRecords: filteredDashRecords.length,
          rows: oeeRowsForAi,
        }),
      setAiOeeLoading,
      setAiOeeError,
      setAiOeeInsight
    );
  };

  return (
    <div className="space-y-4 w-full lg:w-[min(calc(100vw-2.5rem),1520px)] lg:relative lg:left-1/2 lg:-translate-x-1/2">
      <div className="pt-1 pb-1">
        <div className="relative flex items-center justify-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t-2 border-blue-300"></div>
          </div>
          <div className="relative bg-white px-4 py-1.5 rounded-full border border-blue-300 shadow-sm text-xs font-black text-blue-900 flex items-center gap-2">
            <Activity className="w-4 h-4 text-blue-600" />
            <span>รายงานภาพรวมวัดประสิทธิผลโดยรวมของเครื่องบรรจุ (Operator & Machine Overall Performance)</span>
          </div>
        </div>
      </div>

      <div className={`backdrop-blur-xl border rounded-2xl shadow-xl overflow-hidden ${cardBg}`}>
        <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-indigo-700 text-white p-4 shadow-md space-y-3">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm md:text-base font-black font-display flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-blue-200" /> Dashboard - Operator & Machine Performance
              </h3>
              <p className="text-[11px] text-blue-100 font-semibold mt-0.5">รายงานวิเคราะห์ประสิทธิภาพเครื่องบรรจุและผู้ปฏิบัติงานจาก Google Sheet (OEE_logs)</p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              <button
                type="button"
                onClick={() => {
                  const next = !aiModeOee;
                  setAiModeOee(next);
                  if (next) triggerOeeAi();
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black flex items-center gap-1.5 transition-all shadow-sm border active:scale-95 ${
                  aiModeOee
                    ? 'bg-gradient-to-r from-violet-500 to-cyan-500 text-white border-white/60 shadow-cyan-500/30'
                    : 'bg-white/20 hover:bg-white/30 text-white border-white/35'
                }`}
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiOeeLoading ? 'animate-spin' : ''}`} />
                {aiModeOee ? 'AI Mode: ON' : 'AI Mode'}
              </button>
              <button
                type="button"
                onClick={handleExportDashboardExcel}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-600 text-white text-[11px] font-black flex items-center gap-1.5 transition shadow-sm"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" /> ส่งออก Excel
              </button>
              <span className="text-[10px] font-mono bg-white/20 px-2.5 py-1.5 rounded-lg font-bold">
                Matched Records: {filteredDashRecords.length} / {records.length}
              </span>
              {(dashFilterDate || dashFilterShift !== 'all' || dashFilterOperator !== 'all' || dashFilterMachine !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setDashFilterDate('');
                    setDashFilterShift('all');
                    setDashFilterOperator('all');
                    setDashFilterMachine('all');
                  }}
                  className="text-[10px] bg-rose-500 hover:bg-rose-600 text-white font-bold px-2.5 py-1.5 rounded-lg transition"
                >
                  ล้างตัวกรอง ✕
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-slate-800 pt-0.5">
            <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5">
              <div className="flex items-center justify-between">
                <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                  <span>📅 DayStart (วันที่)</span>
                </label>
                <button
                  type="button"
                  onClick={() => setDashFilterDate(dashFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                    !dashFilterDate ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                  }`}
                >
                  {!dashFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                </button>
              </div>
              <input
                type="date"
                value={dashFilterDate}
                onChange={(e) => setDashFilterDate(e.target.value)}
                className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
              />
            </div>

            <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5">
              <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                <span>⏰ Shift (กะการทำงาน)</span>
              </label>
              <select
                value={dashFilterShift}
                onChange={(e) => setDashFilterShift(e.target.value)}
                className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="all">All (ทุกกะ)</option>
                <option value="A">Shift A (กะ A)</option>
                <option value="B">Shift B (กะ B)</option>
                <option value="C">Shift C (กะ C)</option>
              </select>
            </div>

            <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5">
              <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                <span>👤 Operator (ผู้ปฏิบัติงาน)</span>
              </label>
              <select
                value={dashFilterOperator}
                onChange={(e) => setDashFilterOperator(e.target.value)}
                className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="all">All (ทั้งหมด)</option>
                {inspectors.map((ins) => (
                  <option key={ins.name} value={ins.name}>
                    {ins.emoji} {ins.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5">
              <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                <span>⚙️ MachineName (เครื่องบรรจุ)</span>
              </label>
              <select
                value={dashFilterMachine}
                onChange={(e) => setDashFilterMachine(e.target.value)}
                className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="all">All (ทุกเครื่อง)</option>
                {machines.map((m) => (
                  <option key={m.id} value={m.name}>
                    ⚙️ {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5 col-span-2 sm:col-span-1">
              <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                <span>📊 View Mode (มุมมองรายงาน)</span>
              </label>
              <select
                value={dashViewMode}
                onChange={(e) => setDashViewMode(e.target.value as any)}
                className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="operator">👤 พนักงาน + เครื่อง</option>
                <option value="machineOnly">🏭 เฉพาะเครื่องจักร</option>
                <option value="operatorOnly">👨‍💼 เฉพาะพนักงาน</option>
              </select>
            </div>
          </div>
        </div>

        {aiModeOee && (
          <div className="p-3 sm:p-4 border-b border-blue-200/70 bg-blue-50/35">
            <AiInsightPanel
              title="AI OEE & Production Analyst"
              subtitle="วิเคราะห์ปัญหาคอขวด OEE, ความเร็ว, ของเสีย (Reject) และเวลาหยุดเครื่องบนอุปกรณ์ทันที (Offline AI Mode)"
              loading={aiOeeLoading}
              error={aiOeeError}
              insight={aiOeeInsight}
              onRefresh={triggerOeeAi}
              onClose={() => setAiModeOee(false)}
              accent="blue"
              cardBg={cardBg}
            />
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[11px] font-sans">
            <thead>
              <tr className="text-white font-black uppercase text-[10px] tracking-wide leading-tight shadow">
                <th className="px-2.5 py-2.5 bg-blue-600 border-r border-blue-500 whitespace-nowrap">👤 Operator / Machine</th>
                <th className="px-1.5 py-2.5 text-right bg-blue-600 border-r border-blue-500">📈 OEE %</th>
                <th className="px-1.5 py-2.5 text-right bg-blue-600 border-r border-blue-500">⚡ Perf %</th>
                <th className="px-1.5 py-2.5 text-right bg-purple-600 border-r border-purple-500">⏱️ Speed Std.</th>
                <th className="px-1.5 py-2.5 text-right bg-purple-600 border-r border-purple-500">⚙️ Speed Set</th>
                <th className="px-1.5 py-2.5 text-right bg-purple-600 border-r border-purple-500">🚀 Speed Act.</th>
                <th className="px-1.5 py-2.5 text-right bg-emerald-600 border-r border-emerald-500">🎯 Target (kg)</th>
                <th className="px-1.5 py-2.5 text-right bg-emerald-600 border-r border-emerald-500">📦 Actual (kg)</th>
                <th className="px-1.5 py-2.5 text-right bg-emerald-600 border-r border-emerald-500">✨ Good (kg)</th>
                <th className="px-1.5 py-2.5 text-right bg-emerald-600 border-r border-emerald-500">⚠️ Reject (kg)</th>
                <th className="px-1.5 py-2.5 text-right bg-indigo-600 border-r border-indigo-500">📊 ME %</th>
                <th className="px-1.5 py-2.5 text-right bg-indigo-600 border-r border-indigo-500">⭐ Quality %</th>
                <th className="px-1.5 py-2.5 text-right bg-amber-600 border-r border-amber-500">📅 Plan Time</th>
                <th className="px-1.5 py-2.5 text-right bg-amber-600 border-r border-amber-500">⏳ Run Time</th>
                <th className="px-1.5 py-2.5 text-right bg-amber-600">🔧 BD (Min)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
              {(() => {
                if (dashViewMode === 'machineOnly') {
                  const machineList = getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine, machines);
                  if (machineList.length === 0) {
                    return (
                      <tr>
                        <td colSpan={15} className="p-8 text-center text-slate-500 font-semibold bg-slate-50">
                          ⚠️ ไม่พบข้อมูลเครื่องจักรตามเงื่อนไขการกรองที่เลือก
                        </td>
                      </tr>
                    );
                  }
                  return machineList.map((mRow) => (
                    <tr key={mRow.name} className="hover:bg-slate-50 transition text-slate-700 font-bold bg-white">
                      <td className="px-2.5 py-2.5 border-r border-slate-200 font-semibold flex items-center gap-1.5 font-display whitespace-nowrap">
                        <span className="w-2.5 h-2.5 rounded-full bg-blue-600 shrink-0"></span> ⚙️ {mRow.name}
                      </td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.oee)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.perf)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedStd.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedSet.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedAct.toFixed(2)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.target).toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.actual).toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.good).toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.reject).toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.me)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.quality)}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.planTime.toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.runTime.toLocaleString()}</td>
                      <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{mRow.bd.toLocaleString()}</td>
                    </tr>
                  ));
                }

                const operatorDataList = displayOperators
                  .map((opName) => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, machines))
                  .filter((d) => d.machineRows.length > 0);

                if (operatorDataList.length === 0) {
                  return (
                    <tr>
                      <td colSpan={15} className="p-8 text-center text-slate-500 font-semibold bg-slate-50">
                        ⚠️ ไม่พบข้อมูลตามเงื่อนไขการกรองที่เลือก (วันที่: {dashFilterDate || 'ทั้งหมด'}, กะ: {dashFilterShift}, ผู้ปฏิบัติงาน: {dashFilterOperator}, เครื่อง: {dashFilterMachine})
                      </td>
                    </tr>
                  );
                }

                return operatorDataList.map((opData) => {
                  const insObj = inspectors.find((i) => i.name === opData.operatorName) || { emoji: '👤' };
                  return (
                    <React.Fragment key={opData.operatorName}>
                      <tr className="bg-blue-50 font-black text-blue-900 border-t-2 border-blue-200">
                        <td className="px-2.5 py-2.5 flex items-center gap-1.5 font-display whitespace-nowrap">
                          <span className="text-sm">{insObj.emoji}</span> {opData.operatorName}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono font-black whitespace-nowrap">{renderPctBadge(opData.oee)}</td>
                        <td className="px-2 py-2.5 text-right font-mono font-black whitespace-nowrap">{renderPctBadge(opData.perf)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.speedStd.toFixed(2)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.speedSet.toFixed(2)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.speedAct.toFixed(2)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{Math.round(opData.target).toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{Math.round(opData.actual).toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{Math.round(opData.good).toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{Math.round(opData.reject).toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{renderPctBadge(opData.me)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{renderPctBadge(opData.quality)}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.planTime.toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.runTime.toLocaleString()}</td>
                        <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{opData.bd.toLocaleString()}</td>
                      </tr>

                      {dashViewMode !== 'operatorOnly' &&
                        opData.machineRows.map((mRow) => (
                          <tr key={mRow.name} className="hover:bg-slate-50 transition text-slate-700">
                            <td className="px-2.5 py-2.5 pl-7 border-r border-slate-200 font-semibold flex items-center gap-1.5 whitespace-nowrap">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0"></span> {mRow.name}
                            </td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.oee)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.perf)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedStd.toFixed(2)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedSet.toFixed(2)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.speedAct.toFixed(2)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.target).toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.actual).toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.good).toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{Math.round(mRow.reject).toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.me)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{renderPctBadge(mRow.quality)}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.planTime.toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono border-r border-slate-200 whitespace-nowrap">{mRow.runTime.toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-right font-mono whitespace-nowrap">{mRow.bd.toLocaleString()}</td>
                          </tr>
                        ))}
                    </React.Fragment>
                  );
                });
              })()}
            </tbody>
            <tfoot>
              {(() => {
                const listForFooter =
                  dashViewMode === 'machineOnly'
                    ? getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine, machines)
                    : displayOperators
                        .map((opName) => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, machines))
                        .filter((d) => d.machineRows.length > 0);

                const totPlan = listForFooter.reduce((acc, d) => acc + d.planTime, 0);
                const totRun = listForFooter.reduce((acc, d) => acc + d.runTime, 0);
                const totBd = listForFooter.reduce((acc, d) => acc + d.bd, 0);
                const totTarget = listForFooter.reduce((acc, d) => acc + d.target, 0);
                const totAction = listForFooter.reduce((acc, d) => acc + d.actual, 0);
                const totGood = listForFooter.reduce((acc, d) => acc + d.good, 0);
                const totReject = listForFooter.reduce((acc, d) => acc + d.reject, 0);

                const avgStd = listForFooter.length > 0 ? listForFooter.reduce((acc, d) => acc + d.speedStd, 0) / listForFooter.length : 0;
                const avgSet = listForFooter.length > 0 ? listForFooter.reduce((acc, d) => acc + d.speedSet, 0) / listForFooter.length : 0;
                const avgAct = listForFooter.length > 0 ? listForFooter.reduce((acc, d) => acc + d.speedAct, 0) / listForFooter.length : 0;
                const avgMe = totPlan > 0 ? (totRun / totPlan) * 100 : 0;
                const avgPerf = avgSet > 0 ? (avgAct / avgSet) * 100 : 0;
                const avgQual = totAction > 0 ? (totGood / totAction) * 100 : 0;
                const avgOee = listForFooter.length > 0 ? (avgMe * avgPerf * avgQual) / 10000 : 0;

                return (
                  <tr className="bg-blue-700 text-white font-black shadow">
                    <td className="px-2.5 py-3 border-r border-blue-600 font-display whitespace-nowrap">📊 Total / Average</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{renderPctBadge(avgOee)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{renderPctBadge(avgPerf)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{avgStd.toFixed(2)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{avgSet.toFixed(2)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{avgAct.toFixed(2)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{Math.round(totTarget).toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{Math.round(totAction).toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{Math.round(totGood).toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{Math.round(totReject).toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{renderPctBadge(avgMe)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{renderPctBadge(avgQual)}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{totPlan.toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{totRun.toLocaleString()}</td>
                    <td className="px-2 py-3 text-right font-mono whitespace-nowrap">{totBd.toLocaleString()}</td>
                  </tr>
                );
              })()}
            </tfoot>
          </table>
        </div>
      </div>
    </div>
  );
};

interface DashboardViewProps {
  dashSubTab: 'stats' | 'machine' | 'overall';
  setDashSubTab: React.Dispatch<React.SetStateAction<'stats' | 'machine' | 'overall'>>;
  records: InspectionRecord[];
  sealTempRecords: InspectionRecord[];
  filmRecords: any[];
  selectedMachine: number;
  setSelectedMachine: React.Dispatch<React.SetStateAction<number>>;
  customSpeedSpecs: Record<number, { std: number; set: number }>;
  statsFilterYear: string;
  setStatsFilterYear: React.Dispatch<React.SetStateAction<string>>;
  statsFilterDate: string;
  setStatsFilterDate: React.Dispatch<React.SetStateAction<string>>;
  statsFilterMachine: string;
  setStatsFilterMachine: React.Dispatch<React.SetStateAction<string>>;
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
  cardBg: string;
  inputBg: string;
  textMuted: string;
  machines?: MachineOption[];
  inspectors?: InspectorOption[];
}

const DashboardView: React.FC<DashboardViewProps> = ({
  dashSubTab,
  setDashSubTab,
  records,
  sealTempRecords,
  filmRecords,
  selectedMachine,
  setSelectedMachine,
  customSpeedSpecs,
  statsFilterYear,
  setStatsFilterYear,
  statsFilterDate,
  setStatsFilterDate,
  statsFilterMachine,
  setStatsFilterMachine,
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
  cardBg,
  inputBg,
  textMuted,
  machines = MACHINES,
  inspectors = INSPECTORS,
}) => {
  const [aiModeStats, setAiModeStats] = useState(false);
  const [aiStatsLoading, setAiStatsLoading] = useState(false);
  const [aiStatsError, setAiStatsError] = useState<string | null>(null);
  const [aiStatsInsight, setAiStatsInsight] = useState<AiInsightResult | null>(null);

  const renderDataEntryStatsDashboard = () => {
    const sealPool =
      sealTempRecords.length > 0 ? sealTempRecords : records.filter((r) => r.recordType === 'sealTemp' || (!r.recordType && r.tempFront != null));
    const oeePool = records.filter((item) => {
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
    const filmPool = filmRecords;

    const filterItemByStats = (dateStr: string, machineStr: string) => {
      if (statsFilterYear !== 'all') {
        const y = getSealQuarterInfoForDate(dateStr).year;
        if (String(y) !== statsFilterYear) return false;
      }
      if (statsFilterDate && !matchesDateFilter(dateStr, statsFilterDate)) return false;
      if (statsFilterMachine !== 'all' && !isSameMachineName(machineStr, statsFilterMachine)) return false;
      return true;
    };

    const filteredSealStats = sealPool.filter((r) => filterItemByStats(r.reportDate || r.datetime || '', r.machine || ''));
    const filteredOeeStats = oeePool.filter((r: any) =>
      filterItemByStats(r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '', r.machine ?? r['เครื่องจักร'] ?? '')
    );
    const filteredFilmStats = filmPool.filter((fr) => filterItemByStats(fr.filmDate || fr.datetime || '', fr.machine || ''));

    const todayYmd = new Date().toISOString().slice(0, 10);
    const countToday = (arr: any[], getter: (x: any) => string) => arr.filter((x) => matchesDateFilter(getter(x), todayYmd)).length;

    const sealPassCount = filteredSealStats.filter(recordOk).length;
    const sealPassRate = filteredSealStats.length > 0 ? Math.round((sealPassCount / filteredSealStats.length) * 100) : 100;
    const filmPhotoCount = filteredFilmStats.filter((fr) => Boolean(fr.tagPhoto)).length;
    const filmPhotoPct = filteredFilmStats.length > 0 ? Math.round((filmPhotoCount / filteredFilmStats.length) * 100) : 100;

    const totalAllModules = filteredSealStats.length + filteredOeeStats.length + filteredFilmStats.length;
    const todayAllModules =
      countToday(filteredSealStats, (r) => r.reportDate || r.datetime || '') +
      countToday(filteredOeeStats, (r) => r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '') +
      countToday(filteredFilmStats, (fr) => fr?.filmDate || fr?.datetime || '');

    const extractYmd = (raw: string): string => {
      if (!raw) return '';
      const iso = String(raw).trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
      if (iso) {
        let y = parseInt(iso[1], 10);
        if (y > 2400) y -= 543;
        return `${y}-${iso[2]}-${iso[3]}`;
      }
      const dmy = String(raw).trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (dmy) {
        let y = parseInt(dmy[3], 10);
        if (y > 2400) y -= 543;
        return `${y}-${pad(parseInt(dmy[2], 10))}-${pad(parseInt(dmy[1], 10))}`;
      }
      const d = new Date(raw);
      if (!isNaN(d.getTime())) {
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      }
      return '';
    };

    const dailyMap: Record<string, { seal: number; oee: number; film: number }> = {};
    filteredSealStats.forEach((r) => {
      const k = extractYmd(r.reportDate || r.datetime || '');
      if (!k) return;
      if (!dailyMap[k]) dailyMap[k] = { seal: 0, oee: 0, film: 0 };
      dailyMap[k].seal += 1;
    });
    filteredOeeStats.forEach((r: any) => {
      const k = extractYmd(r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '');
      if (!k) return;
      if (!dailyMap[k]) dailyMap[k] = { seal: 0, oee: 0, film: 0 };
      dailyMap[k].oee += 1;
    });
    filteredFilmStats.forEach((fr) => {
      const k = extractYmd(fr.filmDate || fr.datetime || '');
      if (!k) return;
      if (!dailyMap[k]) dailyMap[k] = { seal: 0, oee: 0, film: 0 };
      dailyMap[k].film += 1;
    });
    const dailyRows = Object.entries(dailyMap)
      .sort((a, b) => b[0].localeCompare(a[0]))
      .slice(0, 14);
    const maxDailyTotal = Math.max(1, ...dailyRows.map(([, v]) => v.seal + v.oee + v.film));

    const pendingSheetCount = [...records, ...sealTempRecords, ...filmRecords].filter(
      (r: any) => r && r._docId && r.backedUpToSheet !== true
    ).length;

    const allOperatorNames = Array.from(
      new Set([
        ...inspectors.map((i) => i.name),
        ...filteredSealStats.map((r) => r.operator).filter(Boolean),
        ...filteredOeeStats.map((r: any) => r.operator ?? r['ชื่อผู้บันทึก']).filter(Boolean),
        ...filteredFilmStats.map((fr) => fr.operator).filter(Boolean),
      ])
    );

    const buildStatsPayload = () => ({
      filters: { year: statsFilterYear, date: statsFilterDate || 'All', machine: statsFilterMachine },
      totalAllModules,
      todayAllModules,
      sealCount: filteredSealStats.length,
      sealPassRate,
      oeeCount: filteredOeeStats.length,
      filmCount: filteredFilmStats.length,
      filmPhotoPct,
      pendingSheetCount,
      operators: allOperatorNames.map((opName) => ({
        name: opName,
        seal: filteredSealStats.filter((r) => r.operator === opName).length,
        oee: filteredOeeStats.filter((r: any) => (r.operator ?? r['ชื่อผู้บันทึก']) === opName).length,
        film: filteredFilmStats.filter((fr) => fr.operator === opName).length,
      })),
      machines: machines.map((m) => ({
        name: m.name,
        seal: filteredSealStats.filter((r) => isSameMachineName(r.machine, m.name)).length,
        oee: filteredOeeStats.filter((r: any) => isSameMachineName(r.machine ?? r['เครื่องจักร'], m.name)).length,
        film: filteredFilmStats.filter((fr) => isSameMachineName(fr.machine, m.name)).length,
      })),
      recentDaily: dailyRows.map(([date, counts]) => ({ date, ...counts })),
    });

    return (
      <div className="space-y-4">
        <div className={`backdrop-blur-xl border rounded-2xl p-4 shadow-glass space-y-3 ${cardBg}`}>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-black text-slate-900 flex items-center gap-2 font-display">
                <ClipboardList className="w-5 h-5 text-blue-600" />
                <span>สถิติการบันทึกข้อมูลรวมทุกแผนก (Data Entry Statistics)</span>
              </h3>
              <p className="text-xs text-slate-500 font-semibold">
                ติดตามจำนวนการบันทึกข้อมูลทั้งหมดจากทั้ง 3 ระบบ: Seal Temp, OEE และการเปลี่ยนม้วนฟิล์ม
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${
                  pendingSheetCount === 0
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {pendingSheetCount === 0 ? '✔ ซิงค์ครบทุก Sheet แล้ว' : `⏳ รอส่ง Sheet: ${pendingSheetCount} รายการ`}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !aiModeStats;
                  setAiModeStats(next);
                  if (next) {
                    const payload = buildStatsPayload();
                    runLocalAiAnalysis(() => analyzeStatsLocally(payload), setAiStatsLoading, setAiStatsError, setAiStatsInsight);
                  }
                }}
                className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 transition-all shadow-sm active:scale-95 ${
                  aiModeStats
                    ? 'bg-gradient-to-r from-violet-600 via-indigo-600 to-cyan-600 text-white shadow-indigo-500/30'
                    : 'bg-indigo-600/10 hover:bg-indigo-600/20 text-indigo-800 border border-indigo-300'
                }`}
              >
                <Sparkles className={`w-3.5 h-3.5 ${aiStatsLoading ? 'animate-spin' : ''}`} />
                <span>{aiModeStats ? 'AI Mode: ON' : 'AI Mode'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
            <div>
              <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
              <select
                value={statsFilterYear}
                onChange={(e) => setStatsFilterYear(e.target.value)}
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
                  onClick={() => setStatsFilterDate(statsFilterDate ? '' : todayYmd)}
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                    !statsFilterDate ? 'bg-blue-600 text-white border-blue-700' : 'bg-slate-100 text-slate-700 border-slate-300'
                  }`}
                >
                  {!statsFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                </button>
              </div>
              <input
                type="date"
                value={statsFilterDate}
                onChange={(e) => setStatsFilterDate(e.target.value)}
                className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
              <select
                value={statsFilterMachine}
                onChange={(e) => setStatsFilterMachine(e.target.value)}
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
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setStatsFilterYear('all');
                  setStatsFilterDate('');
                  setStatsFilterMachine('all');
                }}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-black transition"
              >
                ล้างตัวกรองทั้งหมด
              </button>
            </div>
          </div>
        </div>

        {aiModeStats && (
          <AiInsightPanel
            title="AI Data Entry Intelligence"
            subtitle="วิเคราะห์ความครอบคลุมการบันทึกข้อมูลทั้ง 3 ระบบ ความสม่ำเสมอของพนักงาน และสถานะซิงค์บนอุปกรณ์ทันที (Offline AI Mode)"
            loading={aiStatsLoading}
            error={aiStatsError}
            insight={aiStatsInsight}
            onRefresh={() => {
              const payload = buildStatsPayload();
              runLocalAiAnalysis(() => analyzeStatsLocally(payload), setAiStatsLoading, setAiStatsError, setAiStatsInsight);
            }}
            onClose={() => setAiModeStats(false)}
            accent="violet"
            cardBg={cardBg}
          />
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl p-4 bg-gradient-to-br from-blue-600/95 to-indigo-700/95 backdrop-blur-xl border border-white/35 text-white shadow-glass glass-sheen glass-panel-hover">
            <div className="text-[11px] font-bold text-blue-100">📊 ยอดบันทึกรวมทั้ง 3 ระบบ</div>
            <div className="text-3xl font-black font-mono mt-1">{totalAllModules.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-blue-100 mt-1">วันนี้บันทึกแล้ว {todayAllModules} รายการ</div>
          </div>

          <div className={`backdrop-blur-2xl border border-blue-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>🌡️ บันทึก Seal Temp</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">ผ่าน {sealPassRate}%</span>
            </div>
            <div className="text-2xl font-black font-mono text-blue-700 mt-1">{filteredSealStats.length.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              วันนี้: {countToday(filteredSealStats, (r) => r.reportDate || r.datetime || '')} รายการ
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-emerald-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>📈 บันทึก OEE</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">OEE_logs</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-1">{filteredOeeStats.length.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              วันนี้: {countToday(filteredOeeStats, (r) => r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '')} รายการ
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-purple-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>🎞️ บันทึกม้วนฟิล์ม</span>
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 font-mono">รูป {filmPhotoPct}%</span>
            </div>
            <div className="text-2xl font-black font-mono text-purple-700 mt-1">{filteredFilmStats.length.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              วันนี้: {countToday(filteredFilmStats, (fr) => fr?.filmDate || fr?.datetime || '')} รายการ
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
            <div className="px-4 py-3 bg-gradient-to-r from-blue-700 to-indigo-700 text-white flex items-center justify-between">
              <h4 className="text-xs sm:text-sm font-black font-display">👤 สถิติการบันทึกข้อมูลแยกตามผู้ปฏิบัติงาน</h4>
              <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded-md font-bold">{allOperatorNames.length} คน</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[10px] font-black border-b border-slate-300">
                    <th className="py-2 px-3 border-r border-slate-200">ผู้บันทึก</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-blue-700">Seal Temp</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-emerald-700">OEE</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-purple-700">ม้วนฟิล์ม</th>
                    <th className="py-2 px-3 border-r border-slate-200 text-right">รวม</th>
                    <th className="py-2 px-3">สัดส่วน</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                  {allOperatorNames.map((opName) => {
                    const ins = inspectors.find((i) => i.name === opName);
                    const sCnt = filteredSealStats.filter((r) => r.operator === opName).length;
                    const oCnt = filteredOeeStats.filter((r: any) => (r.operator ?? r['ชื่อผู้บันทึก']) === opName).length;
                    const fCnt = filteredFilmStats.filter((fr) => fr.operator === opName).length;
                    const tot = sCnt + oCnt + fCnt;
                    const pct = totalAllModules > 0 ? Math.round((tot / totalAllModules) * 100) : 0;
                    return (
                      <tr key={opName} className="hover:bg-blue-50/40 even:bg-slate-50/60">
                        <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                          {ins?.emoji || '👤'} {opName}
                        </td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-blue-700">{sCnt}</td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">{oCnt}</td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-purple-700">{fCnt}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-slate-900">{tot}</td>
                        <td className="py-2 px-3 min-w-[90px]">
                          <div className="flex items-center gap-1.5">
                            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
                            </div>
                            <span className="text-[10px] font-mono font-bold text-slate-600 w-8 text-right">{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
            <div className="px-4 py-3 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between">
              <h4 className="text-xs sm:text-sm font-black font-display">⚙️ สถิติการบันทึกข้อมูลแยกตามเครื่องจักร</h4>
              <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded-md font-bold">{machines.length} เครื่อง</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[10px] font-black border-b border-slate-300">
                    <th className="py-2 px-3 border-r border-slate-200">เครื่องจักร</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-blue-700">Seal Temp</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-emerald-700">OEE</th>
                    <th className="py-2 px-2.5 border-r border-slate-200 text-right text-purple-700">ม้วนฟิล์ม</th>
                    <th className="py-2 px-3 border-r border-slate-200 text-right">รวม</th>
                    <th className="py-2 px-3 text-center">ตรวจ Seal ล่าสุด</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                  {machines.map((m) => {
                    const mSeal = filteredSealStats.filter((r) => isSameMachineName(r.machine, m.name));
                    const mOee = filteredOeeStats.filter((r: any) => isSameMachineName(r.machine ?? r['เครื่องจักร'], m.name));
                    const mFilm = filteredFilmStats.filter((fr) => isSameMachineName(fr.machine, m.name));
                    const tot = mSeal.length + mOee.length + mFilm.length;
                    const latestSeal = mSeal[0];
                    return (
                      <tr key={m.id} className="hover:bg-emerald-50/40 even:bg-slate-50/60">
                        <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5">
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }}></span>
                            {m.name}
                          </span>
                        </td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-blue-700">{mSeal.length}</td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">{mOee.length}</td>
                        <td className="py-2 px-2.5 border-r border-slate-200 text-right font-mono font-bold text-purple-700">{mFilm.length}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-slate-900">{tot}</td>
                        <td className="py-2 px-3 text-center font-mono text-[10px] text-slate-600 whitespace-nowrap">
                          {latestSeal ? formatDDMMYYYY(latestSeal.datetime) : '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-slate-800 to-slate-700 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">📅 สถิติการบันทึกรายวัน (14 วันล่าสุดที่มีข้อมูล)</h4>
            <span className="text-[10px] font-mono bg-white/15 px-2 py-0.5 rounded-md">Seal Temp / OEE / ม้วนฟิล์ม</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[10px] font-black border-b border-slate-300">
                  <th className="py-2 px-3 border-r border-slate-200">วันที่</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right text-blue-700">Seal Temp</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right text-emerald-700">OEE</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right text-purple-700">ม้วนฟิล์ม</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">รวมทั้งหมด</th>
                  <th className="py-2 px-3 w-1/3">กราฟสัดส่วนรายวัน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {dailyRows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-400 font-semibold">
                      ไม่พบข้อมูลการบันทึกตามเงื่อนไขที่เลือก
                    </td>
                  </tr>
                ) : (
                  dailyRows.map(([day, counts]) => {
                    const tot = counts.seal + counts.oee + counts.film;
                    return (
                      <tr key={day} className="hover:bg-slate-50 even:bg-slate-50/50">
                        <td className="py-2 px-3 border-r border-slate-200 font-mono font-bold text-slate-800 whitespace-nowrap">{day}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-blue-700">{counts.seal}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-emerald-700">{counts.oee}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-purple-700">{counts.film}</td>
                        <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-slate-900">{tot}</td>
                        <td className="py-2 px-3">
                          <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden flex">
                            <div className="bg-blue-500 h-full" title={`Seal Temp: ${counts.seal}`} style={{ width: `${(counts.seal / maxDailyTotal) * 100}%` }} />
                            <div className="bg-emerald-500 h-full" title={`OEE: ${counts.oee}`} style={{ width: `${(counts.oee / maxDailyTotal) * 100}%` }} />
                            <div className="bg-purple-500 h-full" title={`ม้วนฟิล์ม: ${counts.film}`} style={{ width: `${(counts.film / maxDailyTotal) * 100}%` }} />
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="มุมมองแดชบอร์ด"
        className={`p-1.5 rounded-2xl backdrop-blur-2xl border shadow-glass glass-sheen grid grid-cols-3 gap-1.5 max-w-5xl mx-auto ${cardBg}`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={dashSubTab === 'stats'}
          onClick={() => setDashSubTab('stats')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            dashSubTab === 'stats' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25' : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <ClipboardList className="w-4 h-4 shrink-0" />
          <span className="truncate">สถิติการบันทึกข้อมูล</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dashSubTab === 'machine'}
          onClick={() => setDashSubTab('machine')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            dashSubTab === 'machine' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25' : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <GaugeCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">สถานะเครื่องจักร & แนวโน้ม</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={dashSubTab === 'overall'}
          onClick={() => setDashSubTab('overall')}
          className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
            dashSubTab === 'overall' ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25' : 'text-slate-600 hover:bg-white/60'
          }`}
        >
          <Activity className="w-4 h-4 shrink-0" />
          <span className="truncate">รายงาน OEE</span>
        </button>
      </div>

      <div key={`dash-sub-${dashSubTab}`} className="animate-subtab-enter">
        {dashSubTab === 'stats' && renderDataEntryStatsDashboard()}
        {dashSubTab === 'machine' && (
          <MachineTrendPanel
            records={records}
            sealTempRecords={sealTempRecords}
            selectedMachine={selectedMachine}
            setSelectedMachine={setSelectedMachine}
            customSpeedSpecs={customSpeedSpecs}
            cardBg={cardBg}
            inputBg={inputBg}
            textMuted={textMuted}
            machines={machines}
          />
        )}
        {dashSubTab === 'overall' && (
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
        )}
      </div>
    </div>
  );
};

export default DashboardView;
