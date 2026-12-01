/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Boxes, ClipboardEdit, Clock, TrendingUp,
  UserCheck, Factory, ShieldCheck, Gauge,
  ListCheck, RotateCcw, Save, RotateCw, FileSpreadsheet,
  CalendarDays, CheckCircle2, Box, Check,
  ChevronDown, ChevronUp, Thermometer, Sparkles, GaugeCircle,
  Cpu, Layers, Zap, Activity, Wrench, Shield, CheckSquare,
  ClipboardList, ShieldAlert, Award, Camera, ImagePlus,
  SlidersHorizontal, Minus, Plus, CalendarClock, Flame,
  History, Inbox, AlertTriangle, MessageSquare, Copy
} from 'lucide-react';
import type Chart from 'chart.js/auto';
import type * as XLSXType from 'xlsx-js-style';
import { Machine, InspectionRecord } from './types';
import {
  DatabaseService,
  normalizeDriveImageUrl,
  extractGoogleDriveFileId,
  SEAL_QUARTERS,
  SealQuarter,
  getSealQuarterInfoForDate,
  getSealQuarterSheetName
} from './services/database';
import {
  AiInsightResult,
  analyzeStatsLocally,
  analyzeOeeLocally,
  analyzeMachineLocally
} from './services/localAiAnalyzer';

const MACHINES: (Machine & { icon: any; badgeColor: string })[] = [
  { id: 1, name: 'เครื่องบรรจุ 1Kg No.1', color: '#ef4444', icon: Cpu, badgeColor: 'bg-red-50 text-red-600 border-red-200' },
  { id: 2, name: 'เครื่องบรรจุ 1Kg No.2', color: '#f59e0b', icon: Layers, badgeColor: 'bg-amber-50 text-amber-600 border-amber-200' },
  { id: 3, name: 'เครื่องบรรจุ 1Kg No.3', color: '#eab308', icon: Zap, badgeColor: 'bg-yellow-50 text-yellow-600 border-yellow-200' },
  { id: 4, name: 'เครื่องบรรจุ 1Kg No.4', color: '#10b981', icon: Activity, badgeColor: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
  { id: 5, name: 'เครื่องบรรจุ 1Kg No.5', color: '#3b82f6', icon: GaugeCircle, badgeColor: 'bg-blue-50 text-blue-600 border-blue-200' },
  { id: 6, name: 'เครื่องบรรจุ 1Kg No.6', color: '#8b5cf6', icon: Box, badgeColor: 'bg-purple-50 text-purple-600 border-purple-200' },
  { id: 7, name: 'เครื่องบรรจุ 1Kg No.7', color: '#ec4899', icon: Sparkles, badgeColor: 'bg-pink-50 text-pink-600 border-pink-200' }
];

const MACHINE_DEFAULTS: Record<number, any> = {
  1: {
    group1: { tempFront: [175, 210], tempBack: [175, 210], tempMid: [175, 210], timeFrontBack: null, timeMid: null },
    group2: { tempFront: [170, 190], tempBack: [170, 190], tempMid: [170, 185], timeFrontBack: null, timeMid: null }
  },
  2: { tempFront: [175, 210], tempBack: [175, 210], tempMid: [175, 210], timeFrontBack: null, timeMid: null },
  3: { tempFront: [175, 190], tempBack: [175, 190], tempMid: [165, 185], timeFrontBack: [80, 350], timeMid: [120, 320] },
  4: { tempFront: [170, 185], tempBack: [170, 185], tempMid: [170, 185], timeFrontBack: [150, 1300], timeMid: [150, 900] },
  5: { tempFront: [160, 180], tempBack: [160, 180], tempMid: [165, 175], timeFrontBack: [150, 1300], timeMid: [150, 900] },
  6: { tempFront: [160, 180], tempBack: [160, 180], tempMid: [165, 175], timeFrontBack: [110, 350], timeMid: [120, 320] },
  7: { tempFront: [145, 170], tempBack: [145, 170], tempMid: [150, 175], timeFrontBack: [110, 350], timeMid: [120, 320] }
};

const MACHINE_SPEED_SPECS: Record<number, { std: number; set: number }> = {
  1: { std: 50.00, set: 50.00 },
  2: { std: 50.00, set: 50.00 },
  3: { std: 30.00, set: 25.00 },
  4: { std: 30.00, set: 25.00 },
  5: { std: 30.00, set: 25.00 },
  6: { std: 30.00, set: 25.00 },
  7: { std: 30.00, set: 25.00 }
};

const INSPECTORS = [
  { name: "นายอนิวัฒน์ ทองลาด", emoji: "👨‍💻", color: "#ef4444", badge: "bg-red-50 text-red-700 border-red-200" },
  { name: "นายประจักร์ น้อยมูล", emoji: "🦸‍♂️", color: "#f59e0b", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  { name: "นายภานุพงค์ นามวิเศษ", emoji: "🧙‍♂️", color: "#10b981", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  { name: "นายวัชรากร ขวัญเฉลิม", emoji: "🥷", color: "#8b5cf6", badge: "bg-purple-50 text-purple-700 border-purple-200" },
  { name: "นายกิตติภัส สีสังชุม", emoji: "🤖", color: "#3b82f6", badge: "bg-blue-50 text-blue-700 border-blue-200" },
  { name: "นายมงคล ติวสร้อย", emoji: "🐯", color: "#ec4899", badge: "bg-pink-50 text-pink-700 border-pink-200" },
  { name: "นายอำนาจ ทิพย์โพธิ์ศรี", emoji: "🦊", color: "#f97316", badge: "bg-orange-50 text-orange-700 border-orange-200" },
  { name: "นายอดิศักดิ์ มณีจันทร์", emoji: "🦁", color: "#eab308", badge: "bg-yellow-50 text-yellow-800 border-yellow-200" },
  { name: "นายปริวัฒน์ ทองมูล", emoji: "🚀", color: "#6366f1", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" }
];

const pad = (n: number) => String(n).padStart(2, '0');
const FILTER_YEARS = Array.from({ length: 11 }, (_, i) => 2026 + i);
const stripCommas = (val: string) => val.replace(/,/g, '');
const parseFormattedNumber = (val: string): number => {
  const clean = stripCommas(val).trim();
  if (!clean) return NaN;
  return parseFloat(clean);
};
const formatNumberInput = (raw: string): string => {
  const clean = stripCommas(raw).replace(/[^\d.]/g, '');
  if (!clean) return '';
  const dotIdx = clean.indexOf('.');
  let intPart = dotIdx >= 0 ? clean.slice(0, dotIdx) : clean;
  const decPart = dotIdx >= 0 ? '.' + clean.slice(dotIdx + 1).replace(/\./g, '') : '';
  if (intPart.length > 1) {
    intPart = intPart.replace(/^0+/, '') || '0';
  }
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${formattedInt}${decPart}`;
};
const formatNumValue = (num: number, maxDecimals = 2): string => {
  if (!isFinite(num)) return '';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(num * factor) / factor;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
};
const getDefaultShiftTypeByDate = (date?: Date | string): '8h' | '12h' => {
  let d: Date;
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
    const [y, m, dayNum] = date.split('-').map(Number);
    d = new Date(y, m - 1, dayNum);
  } else if (date instanceof Date) {
    d = date;
  } else {
    d = new Date();
  }
  const day = isNaN(d.getTime()) ? new Date().getDay() : d.getDay();
  // Monday (1) - Thursday (4) => '8h' (ปุ่มที่ 1), Friday (5) - Sunday (0, 6) => '12h' (ปุ่มที่ 2)
  return day >= 1 && day <= 4 ? '8h' : '12h';
};
const isToday = (dt?: string) => {
  if (!dt) return false;
  const d = new Date(dt);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
};

const matchesDateFilter = (recDateStr: string, filterDateStr: string) => {
  if (!filterDateStr) return true;
  if (!recDateStr) return false;
  const [fY, fM, fD] = filterDateStr.split('-');
  const cleanRec = recDateStr.replace(/\//g, '-');
  if (cleanRec.includes(filterDateStr)) return true;
  if (fY && fM && fD) {
    if (cleanRec.includes(`${fD}-${fM}-${fY}`) || cleanRec.includes(`${parseInt(fD)}/${parseInt(fM)}/${fY}`)) return true;
  }
  return false;
};

const formatDDMMYYYY = (dtStr?: string) => {
  if (!dtStr) return '-';
  const d = new Date(dtStr);
  if (isNaN(d.getTime())) return dtStr;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const compressImageDataUrl = (dataUrl: string, maxDim = 1024, maxBytes = 750000): Promise<string> => {
  return new Promise((resolve) => {
    if (!dataUrl || !dataUrl.startsWith('data:image/') || dataUrl.length <= maxBytes) {
      resolve(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      let width = img.width || maxDim;
      let height = img.height || maxDim;
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl.slice(0, maxBytes));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      let quality = 0.82;
      let out = canvas.toDataURL('image/jpeg', quality);
      while (out.length > maxBytes && quality > 0.35) {
        quality -= 0.12;
        out = canvas.toDataURL('image/jpeg', quality);
      }
      resolve(out);
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
};

const SpeedometerGauge = ({ value, label, color, subLabel, cardBg }: { value: number; label: string; color: string; subLabel: string; cardBg: string }) => {
  const radius = 55;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className={`backdrop-blur-xl border rounded-2xl p-4 shadow-lg flex flex-col items-center justify-between ${cardBg}`}>
      <div className="w-full flex items-center justify-between mb-2">
        <span className="text-xs font-black text-slate-900 font-display flex items-center gap-1.5"><Award className="w-4 h-4 text-blue-600" /> {label}</span>
        <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-black ${value >= 80 ? 'bg-emerald-500/20 text-emerald-800' : value >= 60 ? 'bg-amber-500/20 text-amber-800' : 'bg-rose-500/20 text-rose-800'}`}>
          {value >= 80 ? 'Optimal' : value >= 60 ? 'Warning' : 'Critical'}
        </span>
      </div>
      <div className="relative w-32 h-32 flex items-center justify-center my-1">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 140 140">
          <circle
            cx="70"
            cy="70"
            r={radius}
            strokeWidth="14"
            className="stroke-slate-200 fill-none"
          />
          <motion.circle
            cx="70"
            cy="70"
            r={radius}
            strokeWidth="14"
            stroke={color}
            strokeDasharray={circumference}
            initial={{ strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: circumference - (Math.min(100, Math.max(0, value)) / 100) * circumference }}
            transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }}
            strokeLinecap="round"
            className="fill-none"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <motion.span
            key={value}
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5 }}
            className="text-xl font-black font-mono tracking-tighter text-slate-900"
          >
            {value}%
          </motion.span>
          <span className="text-[10px] font-bold text-slate-500">{subLabel}</span>
        </div>
      </div>
      <div className="w-full text-center text-[11px] font-semibold text-slate-500 mt-1">
        Target: ≥ 85%
      </div>
    </div>
  );
};

const recordOk = (r: InspectionRecord) => {
  return r.tfStatus !== 'fail' && r.tbStatus !== 'fail' && r.tmStatus !== 'fail' &&
         r.timeFbStatus !== 'fail' && r.timeMStatus !== 'fail' &&
         (r.lot === 'pass' || r.lot === 'ผ่าน') &&
         r.teflon === 'pass' && r.packSealTop === 'pass' && r.packSealMid === 'pass' &&
         r.packSealBot === 'pass' && r.hole === 'pass';
};

const getMaintenanceInsights = (machineName: string, recs: InspectionRecord[]) => {
  const mRecs = recs.filter(r => r.machine === machineName);
  if (mRecs.length === 0) {
    return {
      level: 'optimal',
      title: 'สถานะเครื่องจักร: ปกติ (ยังไม่มีข้อมูลประวัติเพียงพอ)',
      advice: 'เริ่มบันทึกข้อมูลการตรวจสอบสม่ำเสมอเพื่อเปิดใช้งานระบบวิเคราะห์แนวโน้มอัจฉริยะ'
    };
  }

  const recent = mRecs.slice(0, 5);
  const failCount = recent.filter(r => !recordOk(r)).length;

  if (failCount >= 2) {
    return {
      level: 'critical',
      title: '🚨 คำเตือนด่วน: ตรวจพบความผิดพลาดบ่อยครั้งในรอบล่าสุด',
      advice: 'แนะนำให้หยุดเครื่องชั่วคราวเพื่อตรวจสอบชุดซีลความร้อน (Thermal Seal) และฮีตเตอร์ทันที'
    };
  } else if (failCount === 1) {
    return {
      level: 'warning',
      title: '⚠️ เฝ้าระวัง: พบค่าหลุดสเปค 1 รายการในรอบล่าสุด',
      advice: 'ควรตรวจสอบอุณหภูมิฮีตเตอร์และสภาพเทปล่อนกันติดบริเวณก้านซีล'
    };
  } else {
    return {
      level: 'optimal',
      title: '✨ สภาพเครื่องจักรยอดเยี่ยม (Optimal Condition)',
      advice: 'ค่าอุณหภูมิและความเร็วอยู่ในเกณฑ์มาตรฐานสเปคต่อเนื่อง ไม่มีแนวโน้มความผิดปกติ'
    };
  }
};

const getMachineSpec = (mName: string) => {
  const found = MACHINES.find(m => m.name === mName);
  const id = found ? found.id : 1;
  return MACHINE_SPEED_SPECS[id] || { std: 34.67, set: 45.00 };
};

const computeOperatorData = (opName: string, records: InspectionRecord[], dashFilterMachine: string, dashFilterDate: string, dashFilterShift: string, dashFilterOperator: string) => {
  const insRecs = records.filter(r => {
    if (r.operator !== opName) return false;
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterMachine !== 'all' && r.machine !== dashFilterMachine) return false;
    return true;
  });

  const activeRecs = insRecs;

  let machineNames = Array.from(new Set(activeRecs.map(r => r.machine || 'เครื่องบรรจุ 1Kg No.1')));
  if (dashFilterMachine !== 'all') {
    machineNames = machineNames.filter(mName => mName === dashFilterMachine);
  }

  const machineRows = machineNames.map(mName => {
    const subRecs = activeRecs.filter(r => r.machine === mName);
    const subPlan = subRecs.reduce((acc, r) => acc + (r.shiftType === '12h' ? 720 : 480), 0);
    const subBd = subRecs.reduce((acc, r) => acc + (r.breakdownMin ?? 0), 0);
    const subRun = Math.max(0, subPlan - subBd);
    const spec = getMachineSpec(mName);
    const subSpeedStd = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedStd) || spec.std), 0) / subRecs.length : 0;
    const subSpeedSet = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedSet) || spec.set), 0) / subRecs.length : 0;
    const subSpeedAct = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (r.speed || subSpeedSet), 0) / subRecs.length : 0;
    const subGood = subRecs.reduce((acc, r) => acc + (r.goodKg ?? 0), 0);
    const subReject = subRecs.reduce((acc, r) => acc + (r.rejectKg ?? 0), 0);
    const subAction = subRecs.reduce((acc, r) => acc + (r.actualKg ?? (r.goodKg || 0) + (r.rejectKg || 0)), 0);
    const subTarget = subRecs.reduce((acc, r) => acc + (r.targetKg ?? (subSpeedStd * subRun)), 0);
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
      oee: subOee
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
    machineRows
  };
};

const getMachineOnlyList = (records: InspectionRecord[], dashFilterDate: string, dashFilterShift: string, dashFilterOperator: string, dashFilterMachine: string) => {
  const filtered = records.filter(r => {
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterOperator !== 'all' && r.operator !== dashFilterOperator) return false;
    if (dashFilterMachine !== 'all' && r.machine !== dashFilterMachine) return false;
    return true;
  });

  let machineNames = MACHINES.map(m => m.name);
  if (dashFilterMachine !== 'all') {
    machineNames = [dashFilterMachine];
  }

  return machineNames.map(mName => {
    const subRecs = filtered.filter(r => r.machine === mName);
    const subPlan = subRecs.reduce((acc, r) => acc + (r.shiftType === '12h' ? 720 : 480), 0);
    const subBd = subRecs.reduce((acc, r) => acc + (r.breakdownMin ?? 0), 0);
    const subRun = Math.max(0, subPlan - subBd);
    const spec = getMachineSpec(mName);
    const subSpeedStd = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedStd) || spec.std), 0) / subRecs.length : 0;
    const subSpeedSet = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (Number(r.speedSet) || spec.set), 0) / subRecs.length : 0;
    const subSpeedAct = subRecs.length > 0 ? subRecs.reduce((acc, r) => acc + (r.speed || subSpeedSet), 0) / subRecs.length : 0;
    const subGood = subRecs.reduce((acc, r) => acc + (r.goodKg ?? 0), 0);
    const subReject = subRecs.reduce((acc, r) => acc + (r.rejectKg ?? 0), 0);
    const subAction = subRecs.reduce((acc, r) => acc + (r.actualKg ?? (r.goodKg || 0) + (r.rejectKg || 0)), 0);
    const subTarget = subRecs.reduce((acc, r) => acc + (r.targetKg ?? (subSpeedStd * subRun)), 0);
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
      hasRecords: subRecs.length > 0
    };
  }).filter(m => m.hasRecords);
};

const renderPctBadge = (pct: number) => {
  let badgeStyle = 'bg-emerald-50 text-emerald-700 border-emerald-200';
  let barColor = 'bg-emerald-500/25';
  if (pct < 60) {
    badgeStyle = 'bg-rose-50 text-rose-700 border-rose-200';
    barColor = 'bg-rose-500/25';
  } else if (pct < 85) {
    badgeStyle = 'bg-amber-50 text-amber-700 border-amber-200';
    barColor = 'bg-amber-500/25';
  }
  const clamped = Math.min(100, Math.max(0, pct));
  return (
    <div className={`relative overflow-hidden inline-flex items-center justify-center px-2.5 py-0.5 rounded-lg border font-mono font-black text-xs shadow-2xs ${badgeStyle}`}>
      <div className={`absolute left-0 top-0 bottom-0 ${barColor} transition-all duration-500`} style={{ width: `${clamped}%`, zIndex: 0 }}></div>
      <span className="relative z-10">{pct.toFixed(2)}%</span>
    </div>
  );
};

const LiveClock = () => {
  const [text, setText] = useState<string>(() => {
    const d = new Date();
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setText(`${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`);
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{text}</>;
};

export default function App() {
  const [currentView, setCurrentView] = useState<'form' | 'oee' | 'film' | 'dashboard'>('form');
  const [formSubTab, setFormSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [oeeSubTab, setOeeSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [filmSubTab, setFilmSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [dashSubTab, setDashSubTab] = useState<'stats' | 'machine' | 'overall'>('stats');
  const [statsFilterYear, setStatsFilterYear] = useState<string>('all');
  const [statsFilterDate, setStatsFilterDate] = useState<string>('');
  const [statsFilterMachine, setStatsFilterMachine] = useState<string>('all');
  const [selectedMachine, setSelectedMachine] = useState<number>(1);
  const [records, setRecords] = useState<InspectionRecord[]>(() => DatabaseService.getLocalRecords());
  const [sealTempRecords, setSealTempRecords] = useState<InspectionRecord[]>(() => DatabaseService.getLocalSealTempRecords());
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);
  const [previewFilmPhoto, setPreviewFilmPhoto] = useState<{ url: string; title: string } | null>(null);
  const [sealVisibleCount, setSealVisibleCount] = useState<number>(24);
  const [oeeVisibleCount, setOeeVisibleCount] = useState<number>(24);
  const [filmVisibleCount, setFilmVisibleCount] = useState<number>(24);
  const [backupState, setBackupState] = useState<{ lastBackupDate: string; lastBackupAt: string; backedUpCount?: number } | null>(null);
  const [isBackingUpToSheet, setIsBackingUpToSheet] = useState<boolean>(false);

  // Film Roll States
  const [filmMachine, setFilmMachine] = useState<number>(1);
  const [filmOperator, setFilmOperator] = useState<string>('');
  const [filmShift, setFilmShift] = useState<string>('A');
  const [filmShiftType, setFilmShiftType] = useState<'8h' | '12h'>(() => getDefaultShiftTypeByDate());
  const [filmSupplier, setFilmSupplier] = useState<string>('TG');
  const [filmDate, setFilmDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [filmChangeTime, setFilmChangeTime] = useState<string>(new Date().toTimeString().slice(0, 5));
  const [filmTagPhoto, setFilmTagPhoto] = useState<string | null>(null);
  const [filmLot, setFilmLot] = useState<string>('');
  const [filmThickness, setFilmThickness] = useState<string>('');
  const [filmWidth, setFilmWidth] = useState<string>('');
  const [filmStatus, setFilmStatus] = useState<string>('pass');
  const [filmRecords, setFilmRecords] = useState<any[]>(() => DatabaseService.getLocalFilmRollRecords());
  const filmCameraInputRef = useRef<HTMLInputElement | null>(null);
  const filmGalleryInputRef = useRef<HTMLInputElement | null>(null);

  const [showCameraModal, setShowCameraModal] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const startCamera = async () => {
    setShowCameraModal(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      mediaStreamRef.current = stream;
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 100);
    } catch (err) {
      console.warn("getUserMedia failed, falling back to file input capture:", err);
      setShowCameraModal(false);
      filmCameraInputRef.current?.click();
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach(track => track.stop());
      mediaStreamRef.current = null;
    }
    setShowCameraModal(false);
  };

  const captureSnapshot = async () => {
    if (videoRef.current) {
      const video = videoRef.current;
      const srcW = video.videoWidth || 1280;
      const srcH = video.videoHeight || 720;
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(srcW * scale));
      canvas.height = Math.max(1, Math.round(srcH * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const rawUrl = canvas.toDataURL('image/jpeg', 0.82);
        const dataUrl = await compressImageDataUrl(rawUrl, 1024, 750000);
        setFilmTagPhoto(dataUrl);
        showToast('ถ่ายภาพป้าย Tag สำเร็จ ✔');
      }
    }
    stopCamera();
  };

  const handleFilmPhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        showToast('กรุณาเลือกไฟล์รูปภาพเท่านั้น');
        e.target.value = '';
        return;
      }
      const reader = new FileReader();
      reader.onloadend = async () => {
        const compressed = await compressImageDataUrl(reader.result as string, 1024, 750000);
        setFilmTagPhoto(compressed);
        showToast('แนบรูปป้าย tag ม้วนฟิล์มเรียบร้อย ✔');
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  // Form State
  const [shift, setShift] = useState<string>('A');
  const [shiftType, setShiftType] = useState<'8h' | '12h'>(() => getDefaultShiftTypeByDate());
  const [operator, setOperator] = useState<string>('');
  const [reportDate, setReportDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });
  const [speed, setSpeed] = useState<string>('');
  const [no1Group, setNo1Group] = useState<'group1' | 'group2'>('group1');

  const [tempFront, setTempFront] = useState<string>('');
  const [tempBack, setTempBack] = useState<string>('');
  const [tempMid, setTempMid] = useState<string>('');
  const [timeFrontBack, setTimeFrontBack] = useState<string>('');
  const [timeMid, setTimeMid] = useState<string>('');

  const [limits, setLimits] = useState({
    tempFront: [175, 210],
    tempBack: [175, 210],
    tempMid: [175, 210],
    timeFrontBack: null as number[] | null,
    timeMid: null as number[] | null
  });

  const [qc, setQc] = useState({
    lot: null as string | null,
    teflon: null as string | null,
    packSealTop: null as string | null,
    packSealMid: null as string | null,
    packSealBot: null as string | null,
    hole: null as string | null
  });

  const [notes, setNotes] = useState<string>('');
  const [targetKg, setTargetKg] = useState<string>('');
  const [actualKg, setActualKg] = useState<string>('');
  const [goodKg, setGoodKg] = useState<string>('');
  const [rejectKg, setRejectKg] = useState<string>('0');
  const outputAnchorRef = useRef<'actual' | 'good'>('actual');
  const [showSpecsModal, setShowSpecsModal] = useState<boolean>(false);
  const [customSpeedSpecs, setCustomSpeedSpecs] = useState<Record<number, { std: number; set: number }>>(MACHINE_SPEED_SPECS);
  const [showLimitEditor, setShowLimitEditor] = useState<boolean>(false);
  const [isOperatorDropdownOpen, setIsOperatorDropdownOpen] = useState<boolean>(false);

  const [breakdownMin, setBreakdownMin] = useState<string>('0');
  const [planTime, setPlanTime] = useState<string>(() => (getDefaultShiftTypeByDate() === '12h' ? '720' : '480'));
  const [runTime, setRunTime] = useState<string>(() => (getDefaultShiftTypeByDate() === '12h' ? '720' : '480'));
  const [speedStd, setSpeedStd] = useState<string>('34.67');
  const [speedSet, setSpeedSet] = useState<string>('45.00');
  const [userModifiedTarget, setUserModifiedTarget] = useState<boolean>(false);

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

  useEffect(() => {
    if (!userModifiedTarget) {
      const rt = parseFormattedNumber(runTime) || 0;
      const ss = parseFormattedNumber(speedSet) || 0;
      setTargetKg(formatNumValue(Math.round(rt * ss), 2));
    }
  }, [runTime, speedSet, userModifiedTarget]);

  useEffect(() => {
    const pt = shiftType === '12h' ? '720' : '480';
    setPlanTime(pt);
  }, [shiftType]);

  useEffect(() => {
    const pt = parseFormattedNumber(planTime) || 0;
    const bd = parseFormattedNumber(breakdownMin) || 0;
    const rt = Math.max(0, pt - bd);
    setRunTime(formatNumValue(rt, 2));
  }, [planTime, breakdownMin]);

  useEffect(() => {
    const spec = customSpeedSpecs[selectedMachine] || { std: 34.67, set: 45.00 };
    setSpeedStd(String(spec.std));
    setSpeedSet(String(spec.set));
  }, [selectedMachine, customSpeedSpecs]);

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalDesc, setModalDesc] = useState<string>('');

  // History filters
  const [filterDate, setFilterDate] = useState<string>('');
  const [filterResult, setFilterResult] = useState<string>('all');
  const [filterMachine, setFilterMachine] = useState<string>('all');

  // Seal Temp History Filters
  const [sealFilterYear, setSealFilterYear] = useState<string>('all');
  const [sealFilterQuarter, setSealFilterQuarter] = useState<string>('all');
  const [sealFilterDate, setSealFilterDate] = useState<string>('');
  const [sealFilterMachine, setSealFilterMachine] = useState<string>('all');
  const [sealFilterShift, setSealFilterShift] = useState<string>('all');
  const [sealFilterOperator, setSealFilterOperator] = useState<string>('all');
  const [showSealQuarterModal, setShowSealQuarterModal] = useState<boolean>(false);
  const [sealQuarterModalYear, setSealQuarterModalYear] = useState<number>(() => new Date().getFullYear());
  const [copiedSealScript, setCopiedSealScript] = useState<boolean>(false);
  const [sealAppsScriptCode, setSealAppsScriptCode] = useState<string>('');
  const [isArchivingSealSheets, setIsArchivingSealSheets] = useState<boolean>(false);

  useEffect(() => {
    if (!showSealQuarterModal || sealAppsScriptCode) return;
    let cancelled = false;
    import('./services/sealAppsScript').then(({ TPM_QUARTERLY_APPS_SCRIPT }) => {
      if (!cancelled) setSealAppsScriptCode(TPM_QUARTERLY_APPS_SCRIPT);
    });
    return () => {
      cancelled = true;
    };
  }, [showSealQuarterModal, sealAppsScriptCode]);

  // OEE History Filters
  const [oeeFilterYear, setOeeFilterYear] = useState<string>('all');
  const [oeeFilterDate, setOeeFilterDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [oeeFilterMachine, setOeeFilterMachine] = useState<string>('all');
  const [oeeFilterShift, setOeeFilterShift] = useState<string>('all');
  const [oeeFilterOperator, setOeeFilterOperator] = useState<string>('all');

  // Film Roll History Filters
  const [filmHistFilterYear, setFilmHistFilterYear] = useState<string>('all');
  const [filmHistFilterDate, setFilmHistFilterDate] = useState<string>('');
  const [filmHistFilterMachine, setFilmHistFilterMachine] = useState<string>('all');
  const [filmHistFilterShift, setFilmHistFilterShift] = useState<string>('all');
  const [filmHistFilterOperator, setFilmHistFilterOperator] = useState<string>('all');
  const [filmHistFilterSupplier, setFilmHistFilterSupplier] = useState<string>('all');

  // Dashboard Table Filters
  const [dashFilterDate, setDashFilterDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [dashFilterShift, setDashFilterShift] = useState<string>('all');
  const [dashFilterOperator, setDashFilterOperator] = useState<string>('all');
  const [dashFilterMachine, setDashFilterMachine] = useState<string>('all');
  const [dashViewMode, setDashViewMode] = useState<'operator' | 'machineOnly' | 'operatorOnly'>('operator');
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});

  // AI Mode States (Stats, OEE Report, Machine Predictive Alert — On-Device Offline Engine)
  const [aiModeStats, setAiModeStats] = useState(false);
  const [aiStatsLoading, setAiStatsLoading] = useState(false);
  const [aiStatsError, setAiStatsError] = useState<string | null>(null);
  const [aiStatsInsight, setAiStatsInsight] = useState<AiInsightResult | null>(null);

  const [aiModeOee, setAiModeOee] = useState(false);
  const [aiOeeLoading, setAiOeeLoading] = useState(false);
  const [aiOeeError, setAiOeeError] = useState<string | null>(null);
  const [aiOeeInsight, setAiOeeInsight] = useState<AiInsightResult | null>(null);

  const [aiModeMachine, setAiModeMachine] = useState(false);
  const [aiMachineLoading, setAiMachineLoading] = useState(false);
  const [aiMachineError, setAiMachineError] = useState<string | null>(null);
  const [aiMachineInsight, setAiMachineInsight] = useState<AiInsightResult | null>(null);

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
    }, 120);
  };

  const renderAiInsightPanel = (opts: {
    title: string;
    subtitle: string;
    loading: boolean;
    error: string | null;
    insight: AiInsightResult | null;
    onRefresh: () => void;
    onClose: () => void;
    accent?: 'violet' | 'blue' | 'cyan';
  }) => {
    const { title, subtitle, loading, error, insight, onRefresh, onClose, accent = 'violet' } = opts;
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
      <motion.div
        initial={{ opacity: 0, y: -8, scale: 0.99 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        className={`rounded-2xl border border-indigo-200/90 backdrop-blur-2xl shadow-glass overflow-hidden glass-sheen ${cardBg}`}
      >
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
      </motion.div>
    );
  };

  const filteredDashRecords = records.filter(r => {
    if (dashFilterDate) {
      const matchDatetime = r.datetime && r.datetime.startsWith(dashFilterDate);
      const matchReportDate = r.reportDate && r.reportDate === dashFilterDate;
      if (!matchDatetime && !matchReportDate) return false;
    }
    if (dashFilterShift !== 'all' && r.shift !== dashFilterShift) return false;
    if (dashFilterOperator !== 'all' && r.operator !== dashFilterOperator) return false;
    if (dashFilterMachine !== 'all' && r.machine !== dashFilterMachine) return false;
    return true;
  });

  // Charts refs
  const speedChartRef = useRef<HTMLCanvasElement | null>(null);
  const tempChartRef = useRef<HTMLCanvasElement | null>(null);
  const speedChartInstance = useRef<Chart | null>(null);
  const tempChartInstance = useRef<Chart | null>(null);

  // Sliding Nav Indicator (Desktop & Mobile)
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const navBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [navIndicatorStyle, setNavIndicatorStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 4,
    width: 0,
    opacity: 0
  });

  const [mobileHoveredNav, setMobileHoveredNav] = useState<string | null>(null);
  const mobileNavBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [mobileNavIndicatorStyle, setMobileNavIndicatorStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 8,
    width: 0,
    opacity: 0
  });

  const activeNavKey = currentView;
  const targetNavKey = hoveredNav || activeNavKey;
  const mobileTargetNavKey = mobileHoveredNav || activeNavKey;

  useEffect(() => {
    const updateIndicator = () => {
      const btn = navBtnRefs.current[targetNavKey];
      if (btn && btn.offsetWidth > 0) {
        setNavIndicatorStyle({
          left: btn.offsetLeft,
          width: btn.offsetWidth,
          opacity: 1
        });
      }
      const mBtn = mobileNavBtnRefs.current[mobileTargetNavKey];
      if (mBtn && mBtn.offsetWidth > 0) {
        setMobileNavIndicatorStyle({
          left: mBtn.offsetLeft,
          width: mBtn.offsetWidth,
          opacity: 1
        });
      }
    };
    updateIndicator();
    const raf = requestAnimationFrame(updateIndicator);
    window.addEventListener('resize', updateIndicator);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', updateIndicator);
    };
  }, [targetNavKey, mobileTargetNavKey]);

  // Real-time Firebase listeners + initial Sheet history hydration + daily 00:00 Google Sheet backup scheduler
  useEffect(() => {
    let active = true;

    const unsubOee = DatabaseService.subscribeOeeRecords((fsRecs) => {
      if (!active) return;
      setRecords(prev => DatabaseService.mergeOeeRecords(prev, fsRecs));
    });
    const unsubSeal = DatabaseService.subscribeSealTempRecords((fsRecs) => {
      if (!active) return;
      setSealTempRecords(prev => DatabaseService.mergeSealTempRecords(prev, fsRecs));
    });
    const unsubFilm = DatabaseService.subscribeFilmRollRecords((fsRecs) => {
      if (!active) return;
      setFilmRecords(prev => DatabaseService.mergeFilmRollRecords(prev, fsRecs));
    });
    const unsubBackupState = DatabaseService.subscribeBackupState((state) => {
      if (!active) return;
      setBackupState(state);
    });
    const stopScheduler = DatabaseService.startMidnightBackupScheduler((res) => {
      if (!active) return;
      if (res.backedUpCount > 0) {
        showToast(`สำรองข้อมูลลง Google Sheet เที่ยงคืนสำเร็จ (${res.backedUpCount} รายการ)`);
      }
    });

    const runInitialSheetSync = () => {
      if (!active) return;
      Promise.allSettled([
        DatabaseService.fetchRecords(),
        DatabaseService.fetchSealTempRecords(),
        DatabaseService.fetchFilmRollRecords()
      ]).then(([oeeRes, sealRes, filmRes]) => {
        if (!active) return;
        if (oeeRes.status === 'fulfilled' && oeeRes.value?.data) {
          setRecords(oeeRes.value.data);
        }
        if (sealRes.status === 'fulfilled' && Array.isArray(sealRes.value)) {
          setSealTempRecords(sealRes.value);
        }
        if (filmRes.status === 'fulfilled' && Array.isArray(filmRes.value)) {
          setFilmRecords(filmRes.value);
        }
      });
    };

    const winWithIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    let idleId: number | null = null;
    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    if (typeof winWithIdle.requestIdleCallback === 'function') {
      idleId = winWithIdle.requestIdleCallback(runInitialSheetSync, { timeout: 600 });
    } else {
      syncTimer = setTimeout(runInitialSheetSync, 350);
    }

    return () => {
      active = false;
      if (idleId !== null && typeof winWithIdle.cancelIdleCallback === 'function') {
        winWithIdle.cancelIdleCallback(idleId);
      }
      if (syncTimer !== null) clearTimeout(syncTimer);
      unsubOee();
      unsubSeal();
      unsubFilm();
      unsubBackupState();
      stopScheduler();
    };
  }, []);

  // Apply machine defaults when selectedMachine or no1Group changes
  useEffect(() => {
    const isNo12 = selectedMachine === 1 || selectedMachine === 2;
    let defs = selectedMachine === 1 ? MACHINE_DEFAULTS[1][no1Group] : MACHINE_DEFAULTS[selectedMachine];

    if (defs) {
      setLimits({
        tempFront: defs.tempFront || [0, 0],
        tempBack: defs.tempBack || [0, 0],
        tempMid: defs.tempMid || [0, 0],
        timeFrontBack: isNo12 ? null : defs.timeFrontBack,
        timeMid: isNo12 ? null : defs.timeMid
      });
    }
  }, [selectedMachine, no1Group]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2500);
  };

  const handleSyncFromGoogleSheets = async () => {
    if (isSyncingSheets) return;
    setIsSyncingSheets(true);
    try {
      const [oeeRes, sealTemp, filmRoll] = await Promise.all([
        DatabaseService.fetchRecords(true, { reconcileWithSheet: true }),
        DatabaseService.fetchSealTempRecords({
          year: sealFilterYear === 'all' ? 'all' : Number(sealFilterYear),
          quarter: sealFilterQuarter as SealQuarter | 'all',
          reconcileWithSheet: true
        }),
        DatabaseService.fetchFilmRollRecords({ reconcileWithSheet: true })
      ]);
      setRecords(oeeRes.data);
      setSealTempRecords(sealTemp);
      setFilmRecords(filmRoll);
      showToast(`ดึงข้อมูลจาก Google Sheet แล้ว (OEE ${oeeRes.data.length} / ตรวจเช็ค ${sealTemp.length} / ฟิล์ม ${filmRoll.length})`);
    } catch (err) {
      console.warn('Sync from Google Sheets failed:', err);
      showToast('ไม่สามารถดึงข้อมูลจาก Google Sheet ได้');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleSealQuarterFilterChange = async (nextYear: string, nextQuarter: string) => {
    setSealFilterYear(nextYear);
    setSealFilterQuarter(nextQuarter);
    setSealVisibleCount(24);
    if (nextYear === 'all' && nextQuarter === 'all') return;
    setIsSyncingSheets(true);
    try {
      const updated = await DatabaseService.fetchSealTempRecords({
        year: nextYear === 'all' ? 'all' : Number(nextYear),
        quarter: nextQuarter as SealQuarter | 'all'
      });
      if (updated && updated.length > 0) {
        setSealTempRecords(updated);
      }
    } catch (err) {
      console.warn('Quarter sheet fetch error:', err);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleRunSealQuarterlyArchive = async () => {
    if (isArchivingSealSheets) return;
    setIsArchivingSealSheets(true);
    try {
      const res = await DatabaseService.archiveSealTempQuarterly(false);
      if (res.requested) {
        showToast('ส่งคำสั่งสร้างชีตและ Archive 4 ไตรมาสไปยัง Google Sheet แล้ว');
        setTimeout(() => {
          handleSyncFromGoogleSheets();
        }, 2000);
      } else {
        showToast('ไม่สามารถส่งคำสั่งได้ กรุณาตรวจสอบ Apps Script');
      }
    } finally {
      setIsArchivingSealSheets(false);
    }
  };

  const handleCopySealAppsScript = async () => {
    try {
      let code = sealAppsScriptCode;
      if (!code) {
        const mod = await import('./services/sealAppsScript');
        code = mod.TPM_QUARTERLY_APPS_SCRIPT;
        setSealAppsScriptCode(code);
      }
      await navigator.clipboard.writeText(code);
      setCopiedSealScript(true);
      showToast('คัดลอกโค้ด Google Apps Script (แยก 4 ไตรมาส/ปี) แล้ว');
      setTimeout(() => setCopiedSealScript(false), 3000);
    } catch {
      showToast('ไม่สามารถคัดลอกอัตโนมัติได้ กรุณาคัดลอกในช่องโค้ด');
    }
  };

  const handleManualBackupToSheets = async () => {
    if (isBackingUpToSheet) return;
    setIsBackingUpToSheet(true);
    try {
      const res = await DatabaseService.backupPendingToSheets({ onlyIfNewDay: false, includeToday: true });
      if (res.backedUpCount > 0) {
        showToast(`สำรองข้อมูลลง Google Sheet สำเร็จ ${res.backedUpCount} รายการ ✔`);
      } else {
        showToast('ไม่มีรายการค้างรอสำรองลง Google Sheet แล้ว');
      }
    } catch (err) {
      console.warn('Manual backup to sheet failed:', err);
      showToast('เกิดข้อผิดพลาดในการสำรองข้อมูลลง Google Sheet');
    } finally {
      setIsBackingUpToSheet(false);
    }
  };

  const checkRange = (valStr: string, min: number, max: number) => {
    if (!valStr.trim()) return 'unknown';
    if (valStr.includes('-')) {
      const parts = valStr.split('-').map(s => parseFloat(s.trim()));
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        return (parts[0] >= min && parts[1] <= max) ? 'pass' : 'fail';
      }
    } else {
      const v = parseFloat(valStr);
      if (!isNaN(v)) {
        return (v >= min && v <= max) ? 'pass' : 'fail';
      }
    }
    return 'unknown';
  };

  const tfStatus = checkRange(tempFront, limits.tempFront[0], limits.tempFront[1]);
  const tbStatus = checkRange(tempBack, limits.tempBack[0], limits.tempBack[1]);
  const tmStatus = checkRange(tempMid, limits.tempMid[0], limits.tempMid[1]);
  const timeFbStatus = limits.timeFrontBack ? checkRange(timeFrontBack, limits.timeFrontBack[0], limits.timeFrontBack[1]) : 'pass';
  const timeMStatus = limits.timeMid ? checkRange(timeMid, limits.timeMid[0], limits.timeMid[1]) : 'pass';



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
    const m = MACHINES.find(item => item.id === selectedMachine)!;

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
      notes
    };

    const updated = [newRec, ...records];
    setRecords(updated);
    DatabaseService.setLocalRecords(updated);

    setModalDesc(`บันทึกข้อมูล OEE ของ ${m.name} ลง Firebase (Real-time) เรียบร้อยแล้ว และกำลังส่งเข้า Google Sheet อัตโนมัติใน ~5–10 วินาที`);
    setShowModal(true);

    setTargetKg('');
    setActualKg('');
    setGoodKg('');
    setRejectKg('0');
    outputAnchorRef.current = 'actual';
    setUserModifiedTarget(false);
    setBreakdownMin('0');
    setNotes('');

    try {
      await DatabaseService.submitRecord(newRec);
      showToast('บันทึกข้อมูล OEE ลง Firebase สำเร็จ (ซิงค์เข้า Sheet ~5 วินาที) ✔');
    } catch {
      showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์ Firebase เมื่อออนไลน์)');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!operator.trim() || !speed.trim() || !tempFront.trim() || !tempBack.trim() || !tempMid.trim()) {
      showToast('กรุณากรอกข้อมูลผู้ตรวจสอบ ความเร็ว และอุณหภูมิให้ครบทุกช่อง');
      return;
    }
    if (selectedMachine > 2 && (!timeFrontBack.trim() || !timeMid.trim())) {
      showToast('กรุณากรอกค่าแช่จอหน้า-หลัง และแช่จอกลาง (ms)');
      return;
    }
    if (!qc.lot || !qc.teflon || !qc.packSealTop || !qc.packSealMid || !qc.packSealBot || !qc.hole) {
      showToast('กรุณาเลือกผลการตรวจสอบ QC ให้ครบทุกหัวข้อ');
      return;
    }
    const m = MACHINES.find(item => item.id === selectedMachine)!;

    const newRec: InspectionRecord = {
      id: Date.now() + '-' + Math.random().toString(36).slice(2, 7),
      recordType: 'sealTemp',
      machine: m.name,
      datetime: new Date().toISOString(),
      shift,
      shiftType,
      operator,
      reportDate,
      speed: parseFloat(speed) || 0,
      tempFront: parseFloat(tempFront) || null,
      tempFrontMin: limits.tempFront[0],
      tempFrontMax: limits.tempFront[1],
      tfStatus,
      tempBack: parseFloat(tempBack) || null,
      tempBackMin: limits.tempBack[0],
      tempBackMax: limits.tempBack[1],
      tbStatus,
      tempMid: parseFloat(tempMid) || null,
      tempMidMin: limits.tempMid[0],
      tempMidMax: limits.tempMid[1],
      tmStatus,
      timeFrontBack: (selectedMachine === 1 || selectedMachine === 2) ? null : timeFrontBack.trim() || null,
      timeFrontBackMin: limits.timeFrontBack?.[0] || null,
      timeFrontBackMax: limits.timeFrontBack?.[1] || null,
      timeFbStatus,
      timeMid: (selectedMachine === 1 || selectedMachine === 2) ? null : timeMid.trim() || null,
      timeMidMin: limits.timeMid?.[0] || null,
      timeMidMax: limits.timeMid?.[1] || null,
      timeMStatus,
      lot: qc.lot,
      teflon: qc.teflon,
      packSealTop: qc.packSealTop,
      packSealMid: qc.packSealMid,
      packSealBot: qc.packSealBot,
      hole: qc.hole,
      targetKg: parseFormattedNumber(targetKg) || null,
      actualKg: parseFormattedNumber(actualKg) || null,
      goodKg: parseFormattedNumber(goodKg) || null,
      rejectKg: parseFormattedNumber(rejectKg) || null,
      breakdownMin: parseFormattedNumber(breakdownMin) || 0,
      notes
    };

    const updated = [newRec, ...records];
    setRecords(updated);
    DatabaseService.setLocalRecords(updated);
    setSealTempRecords(prev => [newRec, ...prev]);

    setModalDesc(`บันทึกข้อมูล ${m.name} ลง Firebase (Real-time) เรียบร้อยแล้ว และกำลังส่งเข้า Google Sheet อัตโนมัติใน ~5–10 วินาที`);
    setShowModal(true);

    // Reset inputs
    setSpeed('');
    setTempFront('');
    setTempBack('');
    setTempMid('');
    setTimeFrontBack('');
    setTimeMid('');
    setQc({ lot: null, teflon: null, packSealTop: null, packSealMid: null, packSealBot: null, hole: null });
    setTargetKg('');
    setActualKg('');
    setGoodKg('');
    setRejectKg('0');
    setBreakdownMin('0');
    setNotes('');

    try {
      await DatabaseService.submitSealTempRecord(newRec);
      showToast('บันทึกข้อมูลลง Firebase สำเร็จ (ซิงค์เข้า Sheet ~5 วินาที) ✔');
    } catch {
      showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์ Firebase เมื่อออนไลน์)');
    }
  };

  const handleExportExcel = async () => {
    const XLSX = await import('xlsx-js-style');
    const ws = XLSX.utils.json_to_sheet(records.map(r => ({
      'Machine': r.machine,
      'Datetime': formatDDMMYYYY(r.datetime),
      'Shift': r.shift,
      'Inspector': r.operator,
      'Speed (bag/min)': r.speed,
      'Temp Front/Top': r.tempFront,
      'Temp Back/Bot': r.tempBack,
      'Temp Mid': r.tempMid,
      'Lot Check': r.lot,
      'Teflon Check': r.teflon,
      'PackSeal Top': r.packSealTop,
      'PackSeal Mid': r.packSealMid,
      'PackSeal Bot': r.packSealBot,
      'Hole Position': r.hole,
      'Breakdown (min)': r.breakdownMin ?? 0,
      'Notes': r.notes
    })));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "InspectionRecords");
    XLSX.writeFile(wb, `SmartPackingPRO_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('ส่งออกไฟล์ Excel สำเร็จ ✔');
  };

  const handleExportDashboardExcel = async () => {
    const XLSX = await import('xlsx-js-style');
    const recordOperators = Array.from(new Set(filteredDashRecords.map(r => r.operator).filter(Boolean)));
    const activeOperators = recordOperators.length > 0 ? recordOperators : INSPECTORS.map(i => i.name);
    const displayOperators = activeOperators.filter(opName => {
      if (dashFilterOperator !== 'all' && opName !== dashFilterOperator) return false;
      return true;
    });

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
      const machineList = getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine);
      machineList.forEach(mRow => {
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
          bd: mRow.bd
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
        bd: totBd
      });
    } else {
      const operatorDataList = displayOperators
        .map(opName => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, dashFilterOperator))
        .filter(d => d.machineRows.length > 0);

      operatorDataList.forEach(opData => {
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
          bd: opData.bd
        });

        if (dashViewMode !== 'operatorOnly') {
          opData.machineRows.forEach(mRow => {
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
              bd: mRow.bd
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
        bd: totBd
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
      'BD (Min)'
    ];

    // Grouped header colors matching Modern UI (blue-600, purple-600, emerald-600, indigo-600, amber-600)
    const headerGroupColors = [
      '2563EB', '2563EB', '2563EB',
      '9333EA', '9333EA', '9333EA',
      '059669', '059669', '059669', '059669',
      '4F46E5', '4F46E5',
      'D97706', 'D97706', 'D97706'
    ];

    const thinSlateBorder = {
      top: { style: 'thin', color: { rgb: 'CBD5E1' } },
      bottom: { style: 'thin', color: { rgb: 'CBD5E1' } },
      left: { style: 'thin', color: { rgb: 'CBD5E1' } },
      right: { style: 'thin', color: { rgb: 'CBD5E1' } }
    };

    const operatorRowBorder = {
      top: { style: 'medium', color: { rgb: '93C5FD' } },
      bottom: { style: 'thin', color: { rgb: 'BFDBFE' } },
      left: { style: 'thin', color: { rgb: 'BFDBFE' } },
      right: { style: 'thin', color: { rgb: 'BFDBFE' } }
    };

    const totalRowBorder = {
      top: { style: 'medium', color: { rgb: '1E3A8A' } },
      bottom: { style: 'medium', color: { rgb: '1E3A8A' } },
      left: { style: 'thin', color: { rgb: '3B82F6' } },
      right: { style: 'thin', color: { rgb: '3B82F6' } }
    };

    const getPctConditionCellStyle = (pct: number, baseBorder: any) => {
      // Matches renderPctBadge thresholds: <60 rose, <85 amber, >=85 emerald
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
          right: { style: 'thin', color: { rgb: condBorderRgb } }
        }
      };
    };

    const ws: XLSXType.WorkSheet = {};
    const setCell = (r: number, c: number, cell: any) => {
      ws[XLSX.utils.encode_cell({ r, c })] = cell;
    };

    const viewModeLabel =
      dashViewMode === 'machineOnly'
        ? 'เฉพาะเครื่องจักร'
        : dashViewMode === 'operatorOnly'
          ? 'เฉพาะพนักงาน'
          : 'พนักงาน + เครื่อง';
    const filterSummary = `วันที่: ${dashFilterDate || 'ทั้งหมด'}  |  กะ: ${dashFilterShift === 'all' ? 'ทั้งหมด' : dashFilterShift}  |  ผู้ปฏิบัติงาน: ${dashFilterOperator === 'all' ? 'ทั้งหมด' : dashFilterOperator}  |  เครื่อง: ${dashFilterMachine === 'all' ? 'ทั้งหมด' : dashFilterMachine}  |  มุมมอง: ${viewModeLabel}`;

    // Row 0: Modern UI Title Banner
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
            right: c === headers.length - 1 ? { style: 'thin', color: { rgb: '1E40AF' } } : undefined
          }
        }
      });
    }

    // Row 1: Filter Summary Bar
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
            right: c === headers.length - 1 ? { style: 'thin', color: { rgb: 'CBD5E1' } } : undefined
          }
        }
      });
    }

    // Row 2: Grouped Table Column Headers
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
            right: { style: 'thin', color: { rgb: c === headers.length - 1 ? '1E293B' : 'E2E8F0' } }
          }
        }
      });
    });

    // Data rows starting at Row 3
    const rowHeights: XLSXType.RowInfo[] = [
      { hpt: 28 },
      { hpt: 22 },
      { hpt: 26 }
    ];

    let zebraIdx = 0;
    rowsToExport.forEach((item, idx) => {
      const r = 3 + idx;
      const isOperator = item.kind === 'operator';
      const isTotal = item.kind === 'total';
      const isMachineOnly = item.kind === 'machineOnly';

      if (isOperator) zebraIdx = 0;
      else zebraIdx++;

      const rowBg = isTotal
        ? '1D4ED8'
        : isOperator
          ? 'EFF6FF'
          : zebraIdx % 2 === 1
            ? 'FFFFFF'
            : 'F8FAFC';

      const textColor = isTotal ? 'FFFFFF' : isOperator ? '1E3A8A' : '334155';
      const isBold = isTotal || isOperator || isMachineOnly;
      const rowBorder = isTotal ? totalRowBorder : isOperator ? operatorRowBorder : thinSlateBorder;

      const baseTextStyle = {
        fill: { fgColor: { rgb: rowBg } },
        font: { name: 'Tahoma', sz: 10, bold: isBold, color: { rgb: textColor } },
        alignment: { horizontal: 'left', vertical: 'center' },
        border: rowBorder
      };

      const baseNumStyle = {
        fill: { fgColor: { rgb: rowBg } },
        font: { name: 'Tahoma', sz: 10, bold: isBold, color: { rgb: textColor } },
        alignment: { horizontal: 'right', vertical: 'center' },
        border: rowBorder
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
      { s: { r: 1, c: 0 }, e: { r: 1, c: headers.length - 1 } }
    ];
    ws['!cols'] = [
      { wch: 30 },
      { wch: 11 },
      { wch: 11 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 13 },
      { wch: 13 },
      { wch: 13 },
      { wch: 12 },
      { wch: 11 },
      { wch: 12 },
      { wch: 12 },
      { wch: 12 },
      { wch: 11 }
    ];
    ws['!rows'] = rowHeights;

    if (rowsToExport.length > 1) {
      ws['!autofilter'] = {
        ref: XLSX.utils.encode_range({ s: { r: 2, c: 0 }, e: { r: lastRowIdx - 1, c: headers.length - 1 } })
      };
    }

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "DashboardPerformance");
    XLSX.writeFile(wb, `OEE_Dashboard_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('ส่งออก Excel แดชบอร์ดสำเร็จ ✔');
  };

  // Dashboard chart effect (active in Dashboard -> Machine Trend or Seal Temp -> Dashboard)
  useEffect(() => {
    const showMachineTrend =
      (currentView === 'dashboard' && dashSubTab === 'machine') ||
      (currentView === 'form' && formSubTab === 'dashboard');
    if (!showMachineTrend) return;
    const m = MACHINES.find(item => item.id === selectedMachine);
    if (!m) return;

    const sealSourceRecs = sealTempRecords.length > 0 ? sealTempRecords : records;
    const recs = sealSourceRecs
      .filter(r => r.machine === m.name)
      .slice()
      .sort((a, b) => new Date(a.datetime).getTime() - new Date(b.datetime).getTime())
      .slice(-30);

    if (recs.length === 0) return;

    let cancelled = false;
    import('chart.js/auto').then(({ default: ChartCtor }) => {
      if (cancelled) return;
      const labels = recs.map(r => {
        const d = new Date(r.datetime);
        return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
      });
      const speeds = recs.map(r => r.speed);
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
            datasets: [{
              label: 'Speed (bag/min)',
              data: speeds,
              borderColor: '#2563eb',
              backgroundColor: 'rgba(37, 99, 235, 0.12)',
              tension: 0.35,
              fill: true,
              pointRadius: 4
            }]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { display: false } },
              y: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { color: gridColor } }
            }
          }
        });
      }

      if (tempChartRef.current) {
        tempChartInstance.current = new ChartCtor(tempChartRef.current, {
          type: 'line',
          data: {
            labels,
            datasets: [
              { label: 'ซีลหน้า/บน', data: recs.map(r => r.tempFront), borderColor: '#ef4444', tension: 0.25 },
              { label: 'ซีลหลัง/ล่าง', data: recs.map(r => r.tempBack), borderColor: '#3b82f6', tension: 0.25 },
              { label: 'ซีลกลาง', data: recs.map(r => r.tempMid), borderColor: '#10b981', tension: 0.25 }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              x: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { display: false } },
              y: { ticks: { color: textColor, font: { weight: 'bold' } }, grid: { color: gridColor } }
            }
          }
        });
      }
    });

    return () => {
      cancelled = true;
      if (speedChartInstance.current) speedChartInstance.current.destroy();
      if (tempChartInstance.current) tempChartInstance.current.destroy();
    };
  }, [currentView, dashSubTab, formSubTab, selectedMachine, records, sealTempRecords]);

  const todayRecords = records.filter(r => isToday(r.datetime));
  const passToday = todayRecords.filter(recordOk).length;
  const failToday = todayRecords.length - passToday;
  const passRateToday = todayRecords.length ? Math.round((passToday / todayRecords.length) * 100) : 100;

  const filteredHistory = records.filter(r => {
    if (filterDate && (!r.datetime || !r.datetime.startsWith(filterDate))) return false;
    if (filterMachine !== 'all') {
      const m = MACHINES.find(item => item.id === Number(filterMachine));
      if (m && r.machine !== m.name) return false;
    }
    const ok = recordOk(r);
    if (filterResult === 'pass' && !ok) return false;
    if (filterResult === 'fail' && ok) return false;
    return true;
  });

  const activeMachineObj = MACHINES.find(m => m.id === selectedMachine) || MACHINES[0];
  const sealTrendSourceRecords = sealTempRecords.length > 0 ? sealTempRecords : records;
  const dashMachineRecords = sealTrendSourceRecords.filter(r => r.machine === activeMachineObj.name);

  useEffect(() => {
    if (!aiModeMachine) return;
    const machineRecs = sealTrendSourceRecords
      .filter(r => r.machine === activeMachineObj.name)
      .slice(0, 25);
    const machineSpeedSpec = customSpeedSpecs[activeMachineObj.id] || MACHINE_SPEED_SPECS[activeMachineObj.id];
    setAiMachineError(null);
    setAiMachineInsight(analyzeMachineLocally(activeMachineObj.name, machineRecs, machineSpeedSpec));
  }, [aiModeMachine, activeMachineObj.id, activeMachineObj.name, sealTrendSourceRecords, customSpeedSpecs]);

  const dashLatestRecord = dashMachineRecords.length > 0 ? dashMachineRecords[0] : null;
  const dashMachineHealth = !dashLatestRecord ? 'unknown' : recordOk(dashLatestRecord) ? 'good' : 'bad';
  const totalMachineRecs = dashMachineRecords.length;
  const passedMachineRecs = dashMachineRecords.filter(recordOk).length;
  const qualityRate = totalMachineRecs > 0 ? Math.round((passedMachineRecs / totalMachineRecs) * 100) : 95;
  const avgSpeed = totalMachineRecs > 0 ? Math.round(dashMachineRecords.reduce((acc, r) => acc + r.speed, 0) / totalMachineRecs) : 48;
  const performanceRate = Math.min(100, Math.round((avgSpeed / 50) * 100));
  const availabilityRate = 92;
  const oeeScore = Math.round((availabilityRate * performanceRate * qualityRate) / 10000);

  // Clean Glassmorphic Light Mode Palette
  const appBg = 'bg-pink-50 text-slate-800';
  const navbarBg = 'bg-white/78 border-white/85 shadow-glass glass-sheen';
  const cardBg = 'bg-white/84 border-white/85 shadow-glass glass-panel';
  const subCardBg = 'bg-white/76 border-white/80 text-slate-900 backdrop-blur-md shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]';
  const inputBg = 'bg-white/88 border-slate-200/80 text-slate-900 placeholder-slate-400 backdrop-blur-md focus:bg-white focus:ring-2 focus:ring-cyan-500/35 focus:border-cyan-500 shadow-inner';
  const textMuted = 'text-slate-500';
  const navDockBg = 'bg-white/72 border-white/80 backdrop-blur-xl';

  const renderMachineTrendDashboard = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="relative w-full max-w-sm">
          <Factory className="absolute left-3.5 top-3.5 w-4 h-4 text-blue-600 pointer-events-none" />
          <select
            value={selectedMachine}
            onChange={e => setSelectedMachine(Number(e.target.value))}
            className={`w-full border rounded-xl py-2.5 pl-10 pr-4 text-xs md:text-sm font-black focus:outline-none focus:ring-2 focus:ring-blue-500/20 shadow-sm ${inputBg}`}
          >
            {MACHINES.map(m => {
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
        <button
          type="button"
          onClick={handleSyncFromGoogleSheets}
          disabled={isSyncingSheets}
          className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-700 hover:via-indigo-700 hover:to-cyan-700 border border-white/40 text-white text-xs font-black flex items-center gap-1.5 transition-all shadow-lg shadow-blue-600/30 hover:shadow-blue-600/45 active:scale-95 disabled:opacity-60"
        >
          <RotateCw className={`w-4 h-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
          {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
        </button>
      </div>

      {/* Machine Health Indicator */}
      <div className={`backdrop-blur-2xl border rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover flex flex-col sm:flex-row items-center justify-between gap-4 ${cardBg}`}>
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-lg shrink-0 ${dashMachineHealth === 'good' ? 'bg-emerald-500 shadow-emerald-500/30' : dashMachineHealth === 'bad' ? 'bg-rose-500 shadow-rose-500/30' : 'bg-amber-500 shadow-amber-500/30'}`}>
            <ShieldCheck className="w-6 h-6 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black font-display text-slate-900">Machine Health Status: {activeMachineObj.name}</h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black font-mono uppercase shadow-sm ${dashMachineHealth === 'good' ? 'bg-emerald-500/20 text-emerald-800 border border-emerald-500/40' : dashMachineHealth === 'bad' ? 'bg-rose-500/20 text-rose-800 border border-rose-500/40' : 'bg-amber-500/25 text-amber-800 border border-amber-500/40'}`}>
                {dashMachineHealth === 'good' ? '● GREEN (Healthy)' : dashMachineHealth === 'bad' ? '● RED (Attention Required)' : '● YELLOW (No Data)'}
              </span>
            </div>
            <p className={`text-xs font-semibold mt-0.5 ${textMuted}`}>
              {dashLatestRecord ? `ตรวจสอบล่าสุด: ${formatDDMMYYYY(dashLatestRecord.datetime)} | กะ ${dashLatestRecord.shift} (${dashLatestRecord.operator})` : 'ยังไม่มีประวัติการตรวจเช็คในระบบสำหรับเครื่องนี้'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-stretch sm:self-center justify-end shrink-0">
          <div className={`px-3.5 py-2 rounded-xl border text-xs font-black flex items-center gap-1.5 shadow-inner ${dashMachineHealth === 'good' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : dashMachineHealth === 'bad' ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-amber-50 text-amber-700 border-amber-200'}`}>
            {dashMachineHealth === 'good' ? '✔ เครื่องจักรพร้อมปฏิบัติงาน 100%' : dashMachineHealth === 'bad' ? '✘ ตรวจพบความผิดปกติในรอบล่าสุด' : '⚠️ รอการตรวจสอบครั้งแรก'}
          </div>
        </div>
      </div>

      {/* Maintenance & Predictive Alert Section */}
      {(() => {
        const insight = getMaintenanceInsights(activeMachineObj.name, sealTrendSourceRecords);
        const triggerMachineAi = () => {
          const machineRecs = sealTrendSourceRecords
            .filter(r => r.machine === activeMachineObj.name)
            .slice(0, 25);
          const machineSpeedSpec = customSpeedSpecs[activeMachineObj.id] || MACHINE_SPEED_SPECS[activeMachineObj.id];
          runLocalAiAnalysis(
            () => analyzeMachineLocally(activeMachineObj.name, machineRecs, machineSpeedSpec),
            setAiMachineLoading,
            setAiMachineError,
            setAiMachineInsight
          );
        };
        return (
          <div className="space-y-3">
            <div className={`backdrop-blur-2xl border rounded-2xl p-4 shadow-glass glass-panel ${cardBg} border-l-4 ${insight.level === 'critical' ? 'border-l-rose-600 bg-rose-50/60' : insight.level === 'warning' ? 'border-l-amber-500 bg-amber-50/60' : 'border-l-emerald-500 bg-emerald-50/60'}`}>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-md ${insight.level === 'critical' ? 'bg-rose-600' : insight.level === 'warning' ? 'bg-amber-500' : 'bg-emerald-600'}`}>
                    {insight.level === 'critical' ? <ShieldAlert className="w-5 h-5 animate-bounce" /> : insight.level === 'warning' ? <ShieldAlert className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                  </div>
                  <div>
                    <h4 className="text-xs md:text-sm font-black text-slate-900 font-display flex items-center gap-2 flex-wrap">
                      <span>Maintenance & Predictive Alert: {activeMachineObj.name}</span>
                      <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-black ${insight.level === 'critical' ? 'bg-rose-600 text-white' : insight.level === 'warning' ? 'bg-amber-500 text-white' : 'bg-emerald-600 text-white'}`}>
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

            {aiModeMachine &&
              renderAiInsightPanel({
                title: `AI Predictive Maintenance: ${activeMachineObj.name}`,
                subtitle: 'วิเคราะห์แนวโน้มความร้อน Seal, Speed และความเสี่ยงชิ้นส่วนสึกหรอบนอุปกรณ์ทันที (Offline AI Mode)',
                loading: aiMachineLoading,
                error: aiMachineError,
                insight: aiMachineInsight,
                onRefresh: triggerMachineAi,
                onClose: () => setAiModeMachine(false),
                accent: 'cyan'
              })}
          </div>
        );
      })()}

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

  const renderOeeReportDashboard = () => {
    const recordOperators = Array.from(new Set(filteredDashRecords.map(r => r.operator).filter(Boolean)));
    const activeOperators = recordOperators.length > 0 ? recordOperators : INSPECTORS.map(i => i.name);
    const displayOperators = activeOperators.filter(opName => {
      if (dashFilterOperator !== 'all' && opName !== dashFilterOperator) return false;
      return true;
    });

    return (
      <div className="space-y-4">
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
                    if (next) {
                      const oeeRowsForAi = (
                        dashViewMode === 'machineOnly'
                          ? getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine)
                          : displayOperators
                              .map(opName => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, dashFilterOperator))
                              .filter(d => d.machineRows.length > 0)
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
                          bdMin: mr.bd ?? 0
                        }))
                      }));
                      runLocalAiAnalysis(
                        () =>
                          analyzeOeeLocally({
                            filters: {
                              date: dashFilterDate || 'All',
                              shift: dashFilterShift,
                              operator: dashFilterOperator,
                              machine: dashFilterMachine,
                              viewMode: dashViewMode
                            },
                            matchedRecords: filteredDashRecords.length,
                            rows: oeeRowsForAi
                          }),
                        setAiOeeLoading,
                        setAiOeeError,
                        setAiOeeInsight
                      );
                    }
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
                  onClick={handleSyncFromGoogleSheets}
                  disabled={isSyncingSheets}
                  className="px-3 py-1.5 rounded-lg bg-white/20 hover:bg-white/30 text-white text-[11px] font-black flex items-center gap-1.5 transition shadow-sm border border-white/25 disabled:opacity-60"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                  {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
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
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!dashFilterDate ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'}`}
                  >
                    {!dashFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                  </button>
                </div>
                <input
                  type="date"
                  value={dashFilterDate}
                  onChange={e => setDashFilterDate(e.target.value)}
                  className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                />
              </div>

              <div className="bg-white/95 rounded-lg p-1.5 border border-blue-200 shadow-sm flex flex-col gap-0.5">
                <label className="text-[9px] font-black text-blue-900 flex items-center gap-1 font-display">
                  <span>⏰ Shift (กะการทำงาน)</span>
                </label>
                <select
                  value={dashFilterShift}
                  onChange={e => setDashFilterShift(e.target.value)}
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
                  onChange={e => setDashFilterOperator(e.target.value)}
                  className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="all">All (ทั้งหมด)</option>
                  {INSPECTORS.map(ins => (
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
                  onChange={e => setDashFilterMachine(e.target.value)}
                  className="w-full text-[11px] font-bold text-slate-800 bg-white border border-slate-300 rounded-md py-1 px-1.5 focus:outline-none focus:ring-1 focus:ring-blue-500"
                >
                  <option value="all">All (ทุกเครื่อง)</option>
                  {MACHINES.map(m => (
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
                  onChange={e => setDashViewMode(e.target.value as any)}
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
              {renderAiInsightPanel({
                title: 'AI OEE & Production Analyst',
                subtitle: 'วิเคราะห์ปัญหาคอขวด OEE, ความเร็ว, ของเสีย (Reject) และเวลาหยุดเครื่องบนอุปกรณ์ทันที (Offline AI Mode)',
                loading: aiOeeLoading,
                error: aiOeeError,
                insight: aiOeeInsight,
                onRefresh: () => {
                  const oeeRowsForAi = (
                    dashViewMode === 'machineOnly'
                      ? getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine)
                      : displayOperators
                          .map(opName => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, dashFilterOperator))
                          .filter(d => d.machineRows.length > 0)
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
                      bdMin: mr.bd ?? 0
                    }))
                  }));
                  runLocalAiAnalysis(
                    () =>
                      analyzeOeeLocally({
                        filters: {
                          date: dashFilterDate || 'All',
                          shift: dashFilterShift,
                          operator: dashFilterOperator,
                          machine: dashFilterMachine,
                          viewMode: dashViewMode
                        },
                        matchedRecords: filteredDashRecords.length,
                        rows: oeeRowsForAi
                      }),
                    setAiOeeLoading,
                    setAiOeeError,
                    setAiOeeInsight
                  );
                },
                onClose: () => setAiModeOee(false),
                accent: 'blue'
              })}
            </div>
          )}

          <div className="overflow-x-auto max-h-[500px]">
            <table className="w-full text-left border-collapse text-[11px] font-sans">
              <thead>
                <tr className="text-white font-black uppercase text-[10px] tracking-wider sticky top-0 z-10 shadow">
                  <th className="p-2.5 bg-blue-600 border-r border-blue-500">👤 Operator / Machine</th>
                  <th className="p-2.5 text-right bg-blue-600 border-r border-blue-500">📈 OEE %</th>
                  <th className="p-2.5 text-right bg-blue-600 border-r border-blue-500">⚡ Perf %</th>
                  <th className="p-2.5 text-right bg-purple-600 border-r border-purple-500">⏱️ Speed Std.</th>
                  <th className="p-2.5 text-right bg-purple-600 border-r border-purple-500">⚙️ Speed Set</th>
                  <th className="p-2.5 text-right bg-purple-600 border-r border-purple-500">🚀 Speed Act.</th>
                  <th className="p-2.5 text-right bg-emerald-600 border-r border-emerald-500">🎯 Target (kg)</th>
                  <th className="p-2.5 text-right bg-emerald-600 border-r border-emerald-500">📦 Actual (kg)</th>
                  <th className="p-2.5 text-right bg-emerald-600 border-r border-emerald-500">✨ Good (kg)</th>
                  <th className="p-2.5 text-right bg-emerald-600 border-r border-emerald-500">⚠️ Reject (kg)</th>
                  <th className="p-2.5 text-right bg-indigo-600 border-r border-indigo-500">📊 ME %</th>
                  <th className="p-2.5 text-right bg-indigo-600 border-r border-indigo-500">⭐ Quality %</th>
                  <th className="p-2.5 text-right bg-amber-600 border-r border-amber-500">📅 Plan Time</th>
                  <th className="p-2.5 text-right bg-amber-600 border-r border-amber-500">⏳ Run Time</th>
                  <th className="p-2.5 text-right bg-amber-600">🔧 BD (Min)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {(() => {
                  if (dashViewMode === 'machineOnly') {
                    const machineList = getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine);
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
                        <td className="p-2.5 border-r border-slate-200 font-semibold flex items-center gap-1.5 font-display">
                          <span className="w-2.5 h-2.5 rounded-full bg-blue-600"></span> ⚙️ {mRow.name}
                        </td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.oee)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.perf)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedStd.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedSet.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedAct.toFixed(2)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.target).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.actual).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.good).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.reject).toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.me)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.quality)}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.planTime.toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.runTime.toLocaleString()}</td>
                        <td className="p-2.5 text-right font-mono">{mRow.bd.toLocaleString()}</td>
                      </tr>
                    ));
                  }

                  const operatorDataList = displayOperators
                    .map(opName => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, dashFilterOperator))
                    .filter(d => d.machineRows.length > 0);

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
                    const insObj = INSPECTORS.find(i => i.name === opData.operatorName) || { emoji: '👤' };
                    return (
                      <React.Fragment key={opData.operatorName}>
                        <tr className="bg-blue-50 font-black text-blue-900 border-t-2 border-blue-200">
                          <td className="p-2.5 flex items-center gap-1.5 font-display">
                            <span className="text-sm">{insObj.emoji}</span> {opData.operatorName}
                          </td>
                          <td className="p-2.5 text-right font-mono font-black">{renderPctBadge(opData.oee)}</td>
                          <td className="p-2.5 text-right font-mono font-black">{renderPctBadge(opData.perf)}</td>
                          <td className="p-2.5 text-right font-mono">{opData.speedStd.toFixed(2)}</td>
                          <td className="p-2.5 text-right font-mono">{opData.speedSet.toFixed(2)}</td>
                          <td className="p-2.5 text-right font-mono">{opData.speedAct.toFixed(2)}</td>
                          <td className="p-2.5 text-right font-mono">{Math.round(opData.target).toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{Math.round(opData.actual).toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{Math.round(opData.good).toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{Math.round(opData.reject).toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{renderPctBadge(opData.me)}</td>
                          <td className="p-2.5 text-right font-mono">{renderPctBadge(opData.quality)}</td>
                          <td className="p-2.5 text-right font-mono">{opData.planTime.toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{opData.runTime.toLocaleString()}</td>
                          <td className="p-2.5 text-right font-mono">{opData.bd.toLocaleString()}</td>
                        </tr>

                        {dashViewMode !== 'operatorOnly' && opData.machineRows.map((mRow) => (
                          <tr key={mRow.name} className="hover:bg-slate-50 transition text-slate-700">
                            <td className="p-2.5 pl-8 border-r border-slate-200 font-semibold flex items-center gap-1.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span> {mRow.name}
                            </td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.oee)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.perf)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedStd.toFixed(2)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedSet.toFixed(2)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.speedAct.toFixed(2)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.target).toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.actual).toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.good).toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{Math.round(mRow.reject).toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.me)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{renderPctBadge(mRow.quality)}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.planTime.toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono border-r border-slate-200">{mRow.runTime.toLocaleString()}</td>
                            <td className="p-2.5 text-right font-mono">{mRow.bd.toLocaleString()}</td>
                          </tr>
                        ))}
                      </React.Fragment>
                    );
                  });
                })()}
              </tbody>
              <tfoot>
                {(() => {
                  const listForFooter = dashViewMode === 'machineOnly'
                    ? getMachineOnlyList(records, dashFilterDate, dashFilterShift, dashFilterOperator, dashFilterMachine)
                    : displayOperators
                        .map(opName => computeOperatorData(opName, records, dashFilterMachine, dashFilterDate, dashFilterShift, dashFilterOperator))
                        .filter(d => d.machineRows.length > 0);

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
                    <tr className="bg-blue-700 text-white font-black sticky bottom-0 z-10 shadow">
                      <td className="p-3 border-r border-blue-600 font-display">📊 Total / Average</td>
                      <td className="p-3 text-right font-mono">{renderPctBadge(avgOee)}</td>
                      <td className="p-3 text-right font-mono">{renderPctBadge(avgPerf)}</td>
                      <td className="p-3 text-right font-mono">{avgStd.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono">{avgSet.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono">{avgAct.toFixed(2)}</td>
                      <td className="p-3 text-right font-mono">{Math.round(totTarget).toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{Math.round(totAction).toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{Math.round(totGood).toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{Math.round(totReject).toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{renderPctBadge(avgMe)}</td>
                      <td className="p-3 text-right font-mono">{renderPctBadge(avgQual)}</td>
                      <td className="p-3 text-right font-mono">{totPlan.toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{totRun.toLocaleString()}</td>
                      <td className="p-3 text-right font-mono">{totBd.toLocaleString()}</td>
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

  const renderFilmDashboard = () => {
    const filteredFilmDash = filmRecords.filter(fr => {
      if (filmHistFilterYear !== 'all') {
        const y = getSealQuarterInfoForDate(fr.filmDate || fr.datetime).year;
        if (String(y) !== filmHistFilterYear) return false;
      }
      if (filmHistFilterDate && fr.filmDate && !matchesDateFilter(fr.filmDate, filmHistFilterDate) && !fr.datetime?.startsWith(filmHistFilterDate)) return false;
      if (filmHistFilterMachine !== 'all' && fr.machine !== filmHistFilterMachine) return false;
      if (filmHistFilterShift !== 'all' && fr.shift !== filmHistFilterShift) return false;
      if (filmHistFilterSupplier !== 'all' && fr.supplier !== filmHistFilterSupplier) return false;
      if (filmHistFilterOperator !== 'all' && fr.operator !== filmHistFilterOperator) return false;
      return true;
    });

    const totalRolls = filteredFilmDash.length;
    const tgCount = filteredFilmDash.filter(fr => fr.supplier === 'TG').length;
    const ssCount = filteredFilmDash.filter(fr => fr.supplier === 'S&S').length;
    const shiftACount = filteredFilmDash.filter(fr => fr.shift === 'A').length;
    const shiftBCount = filteredFilmDash.filter(fr => fr.shift === 'B').length;
    const shiftCCount = filteredFilmDash.filter(fr => fr.shift === 'C').length;
    const withPhotoCount = filteredFilmDash.filter(fr => Boolean(fr.tagPhoto)).length;
    const tgPct = totalRolls > 0 ? Math.round((tgCount / totalRolls) * 100) : 0;
    const photoPct = totalRolls > 0 ? Math.round((withPhotoCount / totalRolls) * 100) : 0;

    return (
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
          <div>
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
              <TrendingUp className="w-5 h-5 text-purple-600" />
              <span>แดชบอร์ดสรุปการเปลี่ยนม้วนฟิล์ม (Film Roll Analytics)</span>
            </h3>
            <p className="text-xs text-slate-500">วิเคราะห์ปริมาณการเปลี่ยนม้วนฟิล์มแยกตาม Supplier (TG / S&S), กะการทำงาน, เครื่องจักร และผู้บันทึก</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleSyncFromGoogleSheets}
              disabled={isSyncingSheets}
              className="px-3.5 py-2 rounded-xl bg-purple-500/15 border border-purple-500/35 text-purple-800 text-xs font-black flex items-center gap-1.5 hover:bg-purple-500/25 transition shadow-sm disabled:opacity-60"
            >
              <RotateCw className={`w-4 h-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
              {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
            </button>
          </div>
        </div>

        {/* Filter Bar */}
        <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5`}>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
            <select
              value={filmHistFilterYear}
              onChange={e => setFilmHistFilterYear(e.target.value)}
              className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
            >
              <option value="all">All (ทุกปี)</option>
              {FILTER_YEARS.map(y => (
                <option key={y} value={String(y)}>{y}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
              <button
                type="button"
                onClick={() => setFilmHistFilterDate(filmHistFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!filmHistFilterDate ? 'bg-purple-600 text-white border-purple-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'}`}
              >
                {!filmHistFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
              </button>
            </div>
            <input
              type="date"
              value={filmHistFilterDate}
              onChange={e => setFilmHistFilterDate(e.target.value)}
              className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่อง (Machine)</label>
            <select
              value={filmHistFilterMachine}
              onChange={e => setFilmHistFilterMachine(e.target.value)}
              className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
            >
              <option value="all">All (ทุกเครื่อง)</option>
              {MACHINES.map(m => (
                <option key={m.id} value={m.name}>{m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
            <select
              value={filmHistFilterShift}
              onChange={e => setFilmHistFilterShift(e.target.value)}
              className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
            >
              <option value="all">All (ทุกกะ)</option>
              <option value="A">กะ A</option>
              <option value="B">กะ B</option>
              <option value="C">กะ C</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">🏭 Supplier</label>
            <select
              value={filmHistFilterSupplier}
              onChange={e => setFilmHistFilterSupplier(e.target.value)}
              className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
            >
              <option value="all">All (ทุก Supplier)</option>
              <option value="TG">TG</option>
              <option value="S&S">S&S</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">👤 ผู้ตรวจ (Operator)</label>
            <select
              value={filmHistFilterOperator}
              onChange={e => setFilmHistFilterOperator(e.target.value)}
              className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
            >
              <option value="all">All (ทุกคน)</option>
              {INSPECTORS.map(ins => (
                <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
              ))}
            </select>
          </div>
        </div>

        {/* 4 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`backdrop-blur-2xl border border-purple-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="text-[11px] font-bold text-slate-500">🔄 เปลี่ยนม้วนฟิล์มทั้งหมด</div>
            <div className="text-2xl font-black font-mono text-purple-700 mt-1">{totalRolls.toLocaleString()} <span className="text-xs font-sans font-bold text-slate-500">ม้วน</span></div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">จากข้อมูลทั้งหมดในระบบ {filmRecords.length} ม้วน</div>
          </div>

          <div className={`backdrop-blur-2xl border border-blue-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>🏭 สัดส่วน Supplier</span>
              <span className="font-mono text-blue-700">TG {tgPct}%</span>
            </div>
            <div className="flex items-baseline gap-3 mt-1 font-mono font-black">
              <span className="text-lg text-blue-700">TG: {tgCount}</span>
              <span className="text-slate-300">|</span>
              <span className="text-lg text-purple-700">S&S: {ssCount}</span>
            </div>
            <div className="w-full h-2 bg-purple-100/80 rounded-full overflow-hidden mt-2">
              <div className="h-full bg-blue-600 transition-all duration-300" style={{ width: `${tgPct}%` }} />
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-emerald-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="text-[11px] font-bold text-slate-500">⏰ แยกตามกะการทำงาน</div>
            <div className="grid grid-cols-3 gap-1.5 mt-1.5 text-center font-mono">
              <div className="bg-blue-50/85 border border-blue-200/80 rounded-lg py-1">
                <div className="text-[9px] text-blue-700 font-bold">กะ A</div>
                <div className="text-sm font-black text-blue-900">{shiftACount}</div>
              </div>
              <div className="bg-amber-50/85 border border-amber-200/80 rounded-lg py-1">
                <div className="text-[9px] text-amber-700 font-bold">กะ B</div>
                <div className="text-sm font-black text-amber-900">{shiftBCount}</div>
              </div>
              <div className="bg-indigo-50/85 border border-indigo-200/80 rounded-lg py-1">
                <div className="text-[9px] text-indigo-700 font-bold">กะ C</div>
                <div className="text-sm font-black text-indigo-900">{shiftCCount}</div>
              </div>
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-emerald-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>📷 ความครบถ้วนรูปป้าย Tag</span>
              <span className="font-mono text-emerald-700">{photoPct}%</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-1">
              {withPhotoCount} <span className="text-xs font-sans font-bold text-slate-500">/ {totalRolls} รายการ</span>
            </div>
            <div className="w-full h-2 bg-slate-100/80 rounded-full overflow-hidden mt-2">
              <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${photoPct}%` }} />
            </div>
          </div>
        </div>

        {/* Machine Summary Table */}
        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-700 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">⚙️ สรุปจำนวนเปลี่ยนม้วนฟิล์มแยกตามเครื่องจักร</h4>
            <span className="text-[11px] font-mono bg-white/20 px-2.5 py-0.5 rounded-lg font-bold">{MACHINES.length} เครื่อง</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-black border-b border-slate-300">
                  <th className="py-2.5 px-3 border-r border-slate-200">เครื่องจักร</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">รวม (ม้วน)</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">TG</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">S&S</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ A</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ B</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-right">กะ C</th>
                  <th className="py-2.5 px-3 border-r border-slate-200 text-center">เปลี่ยนล่าสุด</th>
                  <th className="py-2.5 px-3">ผู้บันทึกล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {MACHINES.map(m => {
                  const mRows = filteredFilmDash.filter(fr => fr.machine === m.name);
                  const latest = mRows[0];
                  return (
                    <tr key={m.id} className="hover:bg-purple-50/40 even:bg-slate-50/60">
                      <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: m.color }}></span>
                          {m.name}
                        </span>
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-purple-700">{mRows.length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-blue-700">{mRows.filter(fr => fr.supplier === 'TG').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-indigo-700">{mRows.filter(fr => fr.supplier === 'S&S').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{mRows.filter(fr => fr.shift === 'A').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{mRows.filter(fr => fr.shift === 'B').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">{mRows.filter(fr => fr.shift === 'C').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {latest ? `${latest.filmDate || '-'} ${latest.changeTime || ''}` : '-'}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">{latest?.operator || '-'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Operator Summary Table */}
        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-indigo-700 to-blue-700 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">👤 สรุปการบันทึกม้วนฟิล์มแยกตามผู้ปฏิบัติงาน</h4>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] font-black border-b border-slate-300">
                  <th className="py-2 px-3 border-r border-slate-200">ผู้บันทึก</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">รวม (ม้วน)</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">TG</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">S&S</th>
                  <th className="py-2 px-3 border-r border-slate-200 text-right">แนบรูป Tag</th>
                  <th className="py-2 px-3 text-center">บันทึกล่าสุด</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                {INSPECTORS.map(ins => {
                  const opRows = filteredFilmDash.filter(fr => fr.operator === ins.name);
                  const latest = opRows[0];
                  return (
                    <tr key={ins.name} className="hover:bg-blue-50/40 even:bg-slate-50/60">
                      <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">{ins.emoji} {ins.name}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-purple-700">{opRows.length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-blue-700 font-bold">{opRows.filter(r => r.supplier === 'TG').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-indigo-700 font-bold">{opRows.filter(r => r.supplier === 'S&S').length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-emerald-700 font-bold">{opRows.filter(r => Boolean(r.tagPhoto)).length}</td>
                      <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {latest ? `${latest.filmDate || '-'} ${latest.changeTime || ''}` : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    );
  };

  const renderDataEntryStatsDashboard = () => {
    const sealPool = sealTempRecords.length > 0
      ? sealTempRecords
      : records.filter(r => r.recordType === 'sealTemp' || (!r.recordType && r.tempFront != null));
    const oeePool = records.filter(item => {
      const r = item as any;
      return r.recordType === 'oee' ||
        r.targetKg !== undefined || r.target !== undefined ||
        r.goodKg !== undefined || r.good !== undefined ||
        r.actualKg !== undefined || r.actual !== undefined ||
        r.speed !== undefined || r.speedActual !== undefined ||
        r['Target'] !== undefined || r['Good'] !== undefined ||
        r.tempFront === undefined || r.tempFront === null;
    });
    const filmPool = filmRecords;

    const filterItemByStats = (dateStr: string, machineStr: string) => {
      if (statsFilterYear !== 'all') {
        const y = getSealQuarterInfoForDate(dateStr).year;
        if (String(y) !== statsFilterYear) return false;
      }
      if (statsFilterDate && !matchesDateFilter(dateStr, statsFilterDate)) return false;
      if (statsFilterMachine !== 'all' && machineStr !== statsFilterMachine) return false;
      return true;
    };

    const filteredSealStats = sealPool.filter(r => filterItemByStats(r.reportDate || r.datetime || '', r.machine || ''));
    const filteredOeeStats = oeePool.filter((r: any) => filterItemByStats(r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '', r.machine ?? r['เครื่องจักร'] ?? ''));
    const filteredFilmStats = filmPool.filter(fr => filterItemByStats(fr.filmDate || fr.datetime || '', fr.machine || ''));

    const todayYmd = new Date().toISOString().slice(0, 10);
    const countToday = (arr: any[], getter: (x: any) => string) => arr.filter(x => matchesDateFilter(getter(x), todayYmd)).length;

    const sealPassCount = filteredSealStats.filter(recordOk).length;
    const sealPassRate = filteredSealStats.length > 0 ? Math.round((sealPassCount / filteredSealStats.length) * 100) : 100;
    const filmPhotoCount = filteredFilmStats.filter(fr => Boolean(fr.tagPhoto)).length;
    const filmPhotoPct = filteredFilmStats.length > 0 ? Math.round((filmPhotoCount / filteredFilmStats.length) * 100) : 100;

    const totalAllModules = filteredSealStats.length + filteredOeeStats.length + filteredFilmStats.length;
    const todayAllModules =
      countToday(filteredSealStats, r => r.reportDate || r.datetime || '') +
      countToday(filteredOeeStats, r => r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '') +
      countToday(filteredFilmStats, r => frDateStr(r));

    function frDateStr(fr: any) {
      return fr?.filmDate || fr?.datetime || '';
    }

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
    filteredSealStats.forEach(r => {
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
    filteredFilmStats.forEach(fr => {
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
        ...INSPECTORS.map(i => i.name),
        ...filteredSealStats.map(r => r.operator).filter(Boolean),
        ...filteredOeeStats.map((r: any) => r.operator ?? r['ชื่อผู้บันทึก']).filter(Boolean),
        ...filteredFilmStats.map(fr => fr.operator).filter(Boolean)
      ])
    );

    return (
      <div className="space-y-4">
        {/* Header & Filter Bar */}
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
              <span className={`px-3 py-1.5 rounded-xl text-[11px] font-black border ${pendingSheetCount === 0 ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                {pendingSheetCount === 0 ? '✔ ซิงค์ครบทุก Sheet แล้ว' : `⏳ รอส่ง Sheet: ${pendingSheetCount} รายการ`}
              </span>
              <button
                type="button"
                onClick={() => {
                  const next = !aiModeStats;
                  setAiModeStats(next);
                  if (next) {
                    const statsPayload = {
                      filters: { year: statsFilterYear, date: statsFilterDate || 'All', machine: statsFilterMachine },
                      totalAllModules,
                      todayAllModules,
                      sealCount: filteredSealStats.length,
                      sealPassRate,
                      oeeCount: filteredOeeStats.length,
                      filmCount: filteredFilmStats.length,
                      filmPhotoPct,
                      pendingSheetCount,
                      operators: allOperatorNames.map(opName => ({
                        name: opName,
                        seal: filteredSealStats.filter(r => r.operator === opName).length,
                        oee: filteredOeeStats.filter((r: any) => (r.operator ?? r['ชื่อผู้บันทึก']) === opName).length,
                        film: filteredFilmStats.filter(fr => fr.operator === opName).length
                      })),
                      machines: MACHINES.map(m => ({
                        name: m.name,
                        seal: filteredSealStats.filter(r => r.machine === m.name).length,
                        oee: filteredOeeStats.filter((r: any) => (r.machine ?? r['เครื่องจักร']) === m.name).length,
                        film: filteredFilmStats.filter(fr => fr.machine === m.name).length
                      })),
                      recentDaily: dailyRows.map(([date, counts]) => ({ date, ...counts }))
                    };
                    runLocalAiAnalysis(
                      () => analyzeStatsLocally(statsPayload),
                      setAiStatsLoading,
                      setAiStatsError,
                      setAiStatsInsight
                    );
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
              <button
                type="button"
                onClick={handleSyncFromGoogleSheets}
                disabled={isSyncingSheets}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black flex items-center gap-1.5 transition shadow-sm disabled:opacity-60"
              >
                <RotateCw className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                {isSyncingSheets ? 'กำลังซิงค์...' : 'อัปเดตข้อมูลล่าสุด'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 pt-1">
            <div>
              <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
              <select
                value={statsFilterYear}
                onChange={e => setStatsFilterYear(e.target.value)}
                className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
              >
                <option value="all">All (ทุกปี)</option>
                {FILTER_YEARS.map(y => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
                <button
                  type="button"
                  onClick={() => setStatsFilterDate(statsFilterDate ? '' : todayYmd)}
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!statsFilterDate ? 'bg-blue-600 text-white border-blue-700' : 'bg-slate-100 text-slate-700 border-slate-300'}`}
                >
                  {!statsFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                </button>
              </div>
              <input
                type="date"
                value={statsFilterDate}
                onChange={e => setStatsFilterDate(e.target.value)}
                className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
              />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
              <select
                value={statsFilterMachine}
                onChange={e => setStatsFilterMachine(e.target.value)}
                className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
              >
                <option value="all">All (ทุกเครื่อง)</option>
                {MACHINES.map(m => (
                  <option key={m.id} value={m.name}>{m.name}</option>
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

        {/* AI Mode Panel for Data Entry Statistics */}
        {aiModeStats &&
          renderAiInsightPanel({
            title: 'AI Data Entry Intelligence',
            subtitle: 'วิเคราะห์ความครอบคลุมการบันทึกข้อมูลทั้ง 3 ระบบ ความสม่ำเสมอของพนักงาน และสถานะซิงค์บนอุปกรณ์ทันที (Offline AI Mode)',
            loading: aiStatsLoading,
            error: aiStatsError,
            insight: aiStatsInsight,
            onRefresh: () => {
              const statsPayload = {
                filters: { year: statsFilterYear, date: statsFilterDate || 'All', machine: statsFilterMachine },
                totalAllModules,
                todayAllModules,
                sealCount: filteredSealStats.length,
                sealPassRate,
                oeeCount: filteredOeeStats.length,
                filmCount: filteredFilmStats.length,
                filmPhotoPct,
                pendingSheetCount,
                operators: allOperatorNames.map(opName => ({
                  name: opName,
                  seal: filteredSealStats.filter(r => r.operator === opName).length,
                  oee: filteredOeeStats.filter((r: any) => (r.operator ?? r['ชื่อผู้บันทึก']) === opName).length,
                  film: filteredFilmStats.filter(fr => fr.operator === opName).length
                })),
                machines: MACHINES.map(m => ({
                  name: m.name,
                  seal: filteredSealStats.filter(r => r.machine === m.name).length,
                  oee: filteredOeeStats.filter((r: any) => (r.machine ?? r['เครื่องจักร']) === m.name).length,
                  film: filteredFilmStats.filter(fr => fr.machine === m.name).length
                })),
                recentDaily: dailyRows.map(([date, counts]) => ({ date, ...counts }))
              };
              runLocalAiAnalysis(
                () => analyzeStatsLocally(statsPayload),
                setAiStatsLoading,
                setAiStatsError,
                setAiStatsInsight
              );
            },
            onClose: () => setAiModeStats(false),
            accent: 'violet'
          })}

        {/* 4 Summary KPI Cards */}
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
              วันนี้: {countToday(filteredSealStats, r => r.reportDate || r.datetime || '')} รายการ
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-emerald-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>📈 บันทึก OEE</span>
              <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">OEE_logs</span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-700 mt-1">{filteredOeeStats.length.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              วันนี้: {countToday(filteredOeeStats, r => r.reportDate || r['ข้อมูลวันที่'] || r.datetime || '')} รายการ
            </div>
          </div>

          <div className={`backdrop-blur-2xl border border-purple-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
              <span>🎞️ บันทึกม้วนฟิล์ม</span>
              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-700 border border-purple-200 font-mono">รูป {filmPhotoPct}%</span>
            </div>
            <div className="text-2xl font-black font-mono text-purple-700 mt-1">{filteredFilmStats.length.toLocaleString()}</div>
            <div className="text-[11px] font-semibold text-slate-500 mt-1">
              วันนี้: {countToday(filteredFilmStats, r => frDateStr(r))} รายการ
            </div>
          </div>
        </div>

        {/* Operator Activity & Machine Activity Tables */}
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
                  {allOperatorNames.map(opName => {
                    const ins = INSPECTORS.find(i => i.name === opName);
                    const sCnt = filteredSealStats.filter(r => r.operator === opName).length;
                    const oCnt = filteredOeeStats.filter((r: any) => (r.operator ?? r['ชื่อผู้บันทึก']) === opName).length;
                    const fCnt = filteredFilmStats.filter(fr => fr.operator === opName).length;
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
              <span className="text-[10px] font-mono bg-white/20 px-2 py-0.5 rounded-md font-bold">{MACHINES.length} เครื่อง</span>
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
                  {MACHINES.map(m => {
                    const mSeal = filteredSealStats.filter(r => r.machine === m.name);
                    const mOee = filteredOeeStats.filter((r: any) => (r.machine ?? r['เครื่องจักร']) === m.name);
                    const mFilm = filteredFilmStats.filter(fr => fr.machine === m.name);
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

        {/* 14-Day Daily Activity Table */}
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
    <div className={`min-h-screen ${appBg} font-sans relative overflow-x-hidden transition-colors duration-300`}>
      {/* Background Image (compressed pink-smoke-bg.webp ~31KB) with slow ambient glassy drift */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none bg-cover bg-center bg-no-repeat animate-glass-bg"
        style={{ backgroundImage: "url('./assets/aistudio/pink-smoke-bg.webp')" }}
      />
      {/* Subtle Atmospheric Glass Scrim & Refractive Ambient Orbs */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none bg-gradient-to-br from-pink-50/15 via-white/10 to-sky-50/15"
      />
      <div
        aria-hidden="true"
        className="hidden md:block fixed -top-24 -left-24 w-96 h-96 rounded-full pointer-events-none z-0 bg-pink-300/25 blur-3xl animate-glass-orb"
      />
      <div
        aria-hidden="true"
        className="hidden md:block fixed top-1/3 -right-28 w-[28rem] h-[28rem] rounded-full pointer-events-none z-0 bg-purple-300/22 blur-3xl animate-glass-orb-alt"
      />
      <div
        aria-hidden="true"
        className="hidden md:block fixed -bottom-24 left-1/3 w-80 h-80 rounded-full pointer-events-none z-0 bg-sky-300/22 blur-3xl animate-glass-orb"
      />

      <div className="max-w-7xl mx-auto min-h-screen flex flex-col pb-24 md:pb-10 relative z-10">
        {/* Main Header Navbar - Frosted Glass */}
        <header className={`sticky top-0 z-50 backdrop-blur-2xl border-b ${navbarBg}`}>
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex items-center justify-between gap-4">
            {/* Redesigned Brand Identity */}
            <div
              onClick={() => setCurrentView('form')}
              className="flex items-center gap-3 cursor-pointer group select-none"
            >
              <div
                className="relative w-11 h-11 md:w-12 md:h-12 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-500/25 ring-2 ring-white/80 transition-transform duration-300 group-hover:scale-105 shrink-0"
                style={{ background: 'linear-gradient(135deg, #3498db 0%, #6366f1 55%, #8e44ad 100%)' }}
              >
                <Factory className="w-6 h-6 text-white drop-shadow-sm" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-base md:text-lg font-extrabold font-display leading-tight truncate flex items-center gap-1.5 text-slate-900">
                    <span className="text-slate-900 tracking-tight">SMART PACKING</span>
                    <span
                      className="font-black bg-clip-text text-transparent animate-text-flow inline-block"
                      style={{
                        backgroundImage: 'linear-gradient(90deg, #3498db 0%, #8e44ad 50%, #3498db 100%)'
                      }}
                    >
                      PRO
                    </span>
                  </h1>
                </div>
                <p className="text-[11px] md:text-xs font-semibold text-slate-500 leading-tight mt-0.5 truncate">
                  ระบบควบคุม OEE และคุณภาพเครื่องบรรจุ 1Kg
                </p>
              </div>
            </div>

            {/* Desktop Navigation Dock */}
            <nav
              onMouseLeave={() => setHoveredNav(null)}
              className={`hidden md:flex relative items-center p-1.5 rounded-2xl border gap-1 shadow-inner ${navDockBg}`}
            >
              {[
                {
                  key: 'form',
                  label: 'บันทึก Seal Temp',
                  icon: <ClipboardEdit className={`w-3.5 h-3.5 transition-colors duration-300 ${targetNavKey === 'form' ? 'text-white' : 'text-blue-600'}`} />
                },
                {
                  key: 'oee',
                  label: 'บันทึก OEE',
                  icon: <FileSpreadsheet className={`w-3.5 h-3.5 transition-colors duration-300 ${targetNavKey === 'oee' ? 'text-white' : 'text-emerald-600'}`} />
                },
                {
                  key: 'film',
                  label: 'บันทึกม้วนฟิล์ม',
                  icon: (
                    <svg className={`w-3.5 h-3.5 transition-colors duration-300 ${targetNavKey === 'film' ? 'text-white' : 'text-purple-600'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><line x1="12" y1="3" x2="12" y2="8.5"/>
                    </svg>
                  )
                },
                {
                  key: 'dashboard',
                  label: 'แดชบอร์ด',
                  icon: <Award className={`w-3.5 h-3.5 transition-colors duration-300 ${targetNavKey === 'dashboard' ? 'text-white' : 'text-indigo-500'}`} />
                }
              ].map(item => {
                const isHighlighted = targetNavKey === item.key;
                return (
                  <button
                    key={item.key}
                    ref={el => { navBtnRefs.current[item.key] = el; }}
                    onClick={() => setCurrentView(item.key as any)}
                    onMouseEnter={() => setHoveredNav(item.key)}
                    className={`relative z-10 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors duration-300 whitespace-nowrap ${
                      isHighlighted ? 'text-white' : 'text-slate-700 hover:text-slate-900'
                    }`}
                  >
                    {item.icon} {item.label}
                  </button>
                );
              })}
              <span
                aria-hidden="true"
                className="absolute top-1.5 bottom-1.5 rounded-xl pointer-events-none transition-all duration-500 ease-out shadow-md z-0"
                style={{
                  left: `${navIndicatorStyle.left}px`,
                  width: `${navIndicatorStyle.width}px`,
                  opacity: navIndicatorStyle.opacity,
                  background: 'linear-gradient(to right, #3498db, #8e44ad)'
                }}
              />
            </nav>

          </div>
        </header>

        {/* =========================================================
            VIEW 1: SMART DATA ENTRY FORM
           ========================================================= */}
        {currentView === 'form' && (
          <motion.main
            key="view-form"
            initial={{ opacity: 0, y: 14, scale: 0.992, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 p-4 md:p-6 space-y-5"
          >
            {/* Active Context Banner */}
            <section className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen transition-all duration-300 ${cardBg}`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors duration-300"
                    style={{ backgroundColor: `${activeMachineObj.color}20`, color: activeMachineObj.color }}
                  >
                    <SlidersHorizontal className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight font-display">
                      บันทึกพารามิเตอร์
                    </h2>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      ตรวจสอบและบันทึกค่ามาตรฐานเครื่องบรรจุประจำกะ
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 justify-between md:justify-end">
                  {/* Live Digital Clock Pill */}
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/90 border border-slate-200/80 shadow-inner">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-mono text-xs font-semibold text-slate-700 tracking-tight">
                      <LiveClock />
                    </span>
                  </div>

                  {/* Dynamic Machine & Shift Summary Pill */}
                  <div
                    className="flex items-center justify-center gap-3 px-4 py-2 rounded-2xl text-white transition-all duration-300"
                    style={{
                      backgroundColor: activeMachineObj.color,
                      boxShadow: `0 10px 24px -6px ${activeMachineObj.color}75`
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse"></span>
                      <span className="font-bold text-xs sm:text-sm tracking-wide font-display">
                        เครื่องบรรจุ 1Kg • No.{activeMachineObj.id}
                      </span>
                    </div>
                    <span className="h-4 w-px bg-white/35"></span>
                    <span className="text-xs font-semibold bg-black/15 px-2.5 py-0.5 rounded-xl whitespace-nowrap">
                      กะ {shift} • {shiftType === '12h' ? '12 ชม.' : '8 ชม.'}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* View Switcher Tabs (2 Tabs: บันทึกข้อมูล / ประวัติล่าสุด) */}
            {(() => {
              const recentSealLogs = sealTempRecords.length > 0
                ? sealTempRecords
                : records.filter(r => r.recordType === 'sealTemp' || (!r.recordType && r.tempFront != null));

              return (
                <>
                  <div
                    role="tablist"
                    aria-label="มุมมองบันทึกพารามิเตอร์"
                    className={`p-1.5 rounded-2xl backdrop-blur-2xl border shadow-glass glass-sheen grid grid-cols-3 gap-1.5 ${cardBg}`}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={formSubTab === 'form'}
                      onClick={() => setFormSubTab('form')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                        formSubTab === 'form'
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
                      aria-selected={formSubTab === 'history'}
                      onClick={() => setFormSubTab('history')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                        formSubTab === 'history'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                          : 'text-slate-600 hover:bg-white/60'
                      }`}
                    >
                      <History className="w-4 h-4 shrink-0" />
                      <span className="truncate">ประวัติล่าสุด</span>
                      <span
                        className={`px-2 py-0.5 text-xs font-mono font-bold rounded-full transition-colors ${
                          formSubTab === 'history'
                            ? 'bg-white/25 text-white'
                            : 'bg-slate-200/90 text-slate-700'
                        }`}
                      >
                        {recentSealLogs.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={formSubTab === 'dashboard'}
                      onClick={() => setFormSubTab('dashboard')}
                      className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                        formSubTab === 'dashboard'
                          ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                          : 'text-slate-600 hover:bg-white/60'
                      }`}
                    >
                      <GaugeCircle className="w-4 h-4 shrink-0" />
                      <span className="truncate">สถานะเครื่องจักร & แนวโน้ม</span>
                    </button>
                  </div>

                  <motion.div
                    key={`form-sub-${formSubTab}`}
                    initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                  >
                  {formSubTab === 'dashboard' && renderMachineTrendDashboard()}

                  {formSubTab === 'history' && (() => {
                    const availableYears = FILTER_YEARS;

                    const filteredSeal = recentSealLogs.filter(r => {
                      const recDate = r.reportDate || r.datetime || '';
                      if (sealFilterYear !== 'all' || sealFilterQuarter !== 'all') {
                        const qInfo = getSealQuarterInfoForDate(recDate);
                        if (sealFilterYear !== 'all' && String(qInfo.year) !== sealFilterYear) return false;
                        if (sealFilterQuarter !== 'all' && qInfo.quarter !== sealFilterQuarter) return false;
                      }
                      if (sealFilterDate && !matchesDateFilter(recDate, sealFilterDate)) return false;
                      if (sealFilterMachine !== 'all' && r.machine !== sealFilterMachine) return false;
                      if (sealFilterShift !== 'all' && r.shift !== sealFilterShift) return false;
                      if (sealFilterOperator !== 'all' && r.operator !== sealFilterOperator) return false;
                      return true;
                    });

                    const renderChecklistBadge = (val?: string | null) => {
                      const isPass = val === 'pass' || val === 'ผ่าน';
                      const isFail = val === 'fail' || val === 'ไม่ผ่าน';
                      if (isPass) return <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[10px] font-black border border-emerald-200">✔ ผ่าน</span>;
                      if (isFail) return <span className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] font-black border border-rose-200">✘ ไม่ผ่าน</span>;
                      return <span className="text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-slate-200">-</span>;
                    };

                    return (
                    <section className="space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                        <div>
                          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
                            <ListCheck className="w-5 h-5 text-blue-600" />
                            <span>ประวัติบันทึก Seal Temp (Temperature & Check Sheet)</span>
                          </h3>
                          <p className="text-xs text-slate-500">รองรับชีตแยก 4 ไตรมาส/ปี (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec)</p>
                        </div>
                        <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                          <button
                            type="button"
                            onClick={handleSyncFromGoogleSheets}
                            disabled={isSyncingSheets}
                            className="px-3.5 py-2 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-800 text-xs font-black flex items-center gap-1.5 hover:bg-blue-500/25 transition shadow-sm disabled:opacity-60"
                          >
                            <RotateCw className={`w-4 h-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                            {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
                          </button>
                          <button
                            type="button"
                            onClick={handleExportExcel}
                            className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 text-xs font-black flex items-center gap-2 hover:bg-emerald-500/30 transition shadow-sm"
                          >
                            <FileSpreadsheet className="w-4 h-4" /> ส่งออก Excel
                          </button>
                        </div>
                      </div>

                      {/* Filter Bar for Seal Temp History */}
                      <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5`}>
                        <div>
                          <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
                          <select
                            value={sealFilterYear}
                            onChange={e => handleSealQuarterFilterChange(e.target.value, sealFilterQuarter)}
                            className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                          >
                            <option value="all">All (ทุกปี)</option>
                            {availableYears.map(y => (
                              <option key={y} value={String(y)}>{y}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-600 block mb-1">📂 ชีตไตรมาส (4/ปี)</label>
                          <select
                            value={sealFilterQuarter}
                            onChange={e => handleSealQuarterFilterChange(sealFilterYear, e.target.value)}
                            className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                          >
                            <option value="all">All (ทุกไตรมาส)</option>
                            <option value="Jan-Mar">Q1: Jan-Mar (ม.ค.-มี.ค.)</option>
                            <option value="Apr-Jun">Q2: Apr-Jun (เม.ย.-มิ.ย.)</option>
                            <option value="Jul-Sep">Q3: Jul-Sep (ก.ค.-ก.ย.)</option>
                            <option value="Oct-Dec">Q4: Oct-Dec (ต.ค.-ธ.ค.)</option>
                          </select>
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
                            <button
                              type="button"
                              onClick={() => setSealFilterDate(sealFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                              className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!sealFilterDate ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'}`}
                            >
                              {!sealFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                            </button>
                          </div>
                          <input
                            type="date"
                            value={sealFilterDate}
                            onChange={e => setSealFilterDate(e.target.value)}
                            className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
                          <select
                            value={sealFilterMachine}
                            onChange={e => setSealFilterMachine(e.target.value)}
                            className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                          >
                            <option value="all">All (ทุกเครื่อง)</option>
                            {MACHINES.map(m => (
                              <option key={m.id} value={m.name}>{m.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
                          <select
                            value={sealFilterShift}
                            onChange={e => setSealFilterShift(e.target.value)}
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
                            value={sealFilterOperator}
                            onChange={e => setSealFilterOperator(e.target.value)}
                            className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                          >
                            <option value="all">All (ทุกคน)</option>
                            {INSPECTORS.map(ins => (
                              <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {(sealFilterYear !== 'all' || sealFilterQuarter !== 'all' || sealFilterDate || sealFilterMachine !== 'all' || sealFilterShift !== 'all' || sealFilterOperator !== 'all') && (
                        <div className="flex items-center justify-between bg-blue-50 border border-blue-200 px-3 py-1.5 rounded-xl text-xs text-blue-800 font-bold">
                          <span>กำลังกรองข้อมูล (Matched: {filteredSeal.length})</span>
                          <button
                            type="button"
                            onClick={() => {
                              setSealFilterYear('all');
                              setSealFilterQuarter('all');
                              setSealFilterDate('');
                              setSealFilterMachine('all');
                              setSealFilterShift('all');
                              setSealFilterOperator('all');
                              setSealVisibleCount(24);
                            }}
                            className="text-rose-600 hover:underline font-black"
                          >
                            ล้างตัวกรอง ✕
                          </button>
                        </div>
                      )}

                      {filteredSeal.length === 0 ? (
                        <div className={`rounded-3xl backdrop-blur-xl border p-10 text-center space-y-3 ${cardBg}`}>
                          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center">
                            <Inbox className="w-7 h-7" />
                          </div>
                          <h4 className="font-bold text-slate-700 font-display">ไม่พบประวัติ Seal Temp ตามเงื่อนไขที่เลือก</h4>
                          <p className="text-xs text-slate-500">ลองปรับตัวกรอง หรือกรอกพารามิเตอร์ในแท็บ "บันทึกข้อมูล"</p>
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {(() => {
                            const visibleSealLogs = filteredSeal.slice(0, sealVisibleCount);
                            const getSealRowKey = (r: any, idx: number) =>
                              String(r.id || `seal-${r.datetime || ''}-${r.machine || ''}-${idx}`);
                            const allVisibleExpanded =
                              visibleSealLogs.length > 0 &&
                              visibleSealLogs.every((r, idx) => !!expandedCards[getSealRowKey(r, idx)]);
                            const toggleSealRow = (rowKey: string) => {
                              setExpandedCards(prev => ({ ...prev, [rowKey]: !prev[rowKey] }));
                            };
                            const toggleAllVisibleSealRows = () => {
                              const nextVal = !allVisibleExpanded;
                              setExpandedCards(prev => {
                                const next = { ...prev };
                                visibleSealLogs.forEach((r, idx) => {
                                  next[getSealRowKey(r, idx)] = nextVal;
                                });
                                return next;
                              });
                            };

                            return (
                              <>
                                <div className="flex items-center justify-between gap-2 px-1">
                                  <span className="text-[11px] font-semibold text-slate-600">
                                    แสดง {visibleSealLogs.length} จาก {filteredSeal.length} รายการ (แตะที่แถวเพื่อพับ/ขยายรายละเอียด)
                                  </span>
                                  <button
                                    type="button"
                                    onClick={toggleAllVisibleSealRows}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-white/90 hover:bg-white border border-slate-200 text-slate-700 text-[11px] font-bold shadow-xs transition shrink-0"
                                  >
                                    {allVisibleExpanded ? (
                                      <>
                                        <ChevronUp className="w-3.5 h-3.5 text-blue-600" />
                                        <span>พับทั้งหมด</span>
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="w-3.5 h-3.5 text-blue-600" />
                                        <span>ขยายทั้งหมด</span>
                                      </>
                                    )}
                                  </button>
                                </div>

                                <div className="flex flex-col gap-2">
                                  {visibleSealLogs.map((r, idx) => {
                                    const m = MACHINES.find(item => item.name === r.machine) || { id: 1, name: r.machine, color: '#3b82f6' };
                                    const ok = recordOk(r);
                                    const rowKey = getSealRowKey(r, idx);
                                    const isRowExpanded = !!expandedCards[rowKey];
                                    return (
                                      <article
                                        key={r.id || `seal-${idx}`}
                                        className={`rounded-2xl backdrop-blur-xl border border-slate-200/90 overflow-hidden transition-all hover:shadow-md hover:border-blue-300 ${cardBg}`}
                                      >
                                        {/* Row 1: Machine, Shift, Operator, Time, 4 Numeric Metrics, Status & Collapse Toggle */}
                                        <div
                                          role="button"
                                          tabIndex={0}
                                          aria-expanded={isRowExpanded}
                                          onClick={() => toggleSealRow(rowKey)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter' || e.key === ' ') {
                                              e.preventDefault();
                                              toggleSealRow(rowKey);
                                            }
                                          }}
                                          className={`grid grid-cols-1 lg:grid-cols-12 items-center gap-2 px-3 py-2 bg-slate-50/75 hover:bg-slate-100/75 cursor-pointer select-none transition-colors ${
                                            isRowExpanded ? 'border-b border-slate-200/80' : ''
                                          }`}
                                        >
                                          <div className="lg:col-span-5 flex items-center gap-2 flex-wrap">
                                            <span
                                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold text-white shadow-xs font-display shrink-0"
                                              style={{ backgroundColor: m.color }}
                                            >
                                              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                                              {m.name}
                                            </span>
                                            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-white border border-slate-200 text-slate-700 shrink-0">
                                              กะ {r.shift || '-'} • {r.shiftType === '12h' ? '12 ชม.' : '8 ชม.'}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                                              <UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                              {r.operator || '-'}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                                              <Clock className="w-3 h-3 shrink-0" />
                                              {formatDDMMYYYY(r.datetime)}
                                            </span>
                                          </div>

                                          <div className="lg:col-span-5 grid grid-cols-4 divide-x divide-slate-200 bg-white rounded-xl border border-slate-200/90 py-1 text-center">
                                            <div className="px-2">
                                              <span className="text-[9px] text-slate-400 block leading-tight">ความเร็ว</span>
                                              <span className="font-mono font-bold text-xs text-slate-800">
                                                {r.speed ?? '-'} <span className="text-[9px] font-sans font-normal text-slate-400">bag/m</span>
                                              </span>
                                            </div>
                                            <div className="px-2">
                                              <span className="text-[9px] text-slate-400 block leading-tight">{m.id <= 2 ? 'ซีลบน' : 'ซีลหน้า'}</span>
                                              <span className={`font-mono font-bold text-xs ${r.tfStatus === 'fail' ? 'text-rose-600' : 'text-slate-800'}`}>
                                                {r.tempFront ?? '-'} <span className="text-[9px] font-sans font-normal text-slate-400">°C</span>
                                              </span>
                                            </div>
                                            <div className="px-2">
                                              <span className="text-[9px] text-slate-400 block leading-tight">{m.id <= 2 ? 'ซีลล่าง' : 'ซีลหลัง'}</span>
                                              <span className={`font-mono font-bold text-xs ${r.tbStatus === 'fail' ? 'text-rose-600' : 'text-slate-800'}`}>
                                                {r.tempBack ?? '-'} <span className="text-[9px] font-sans font-normal text-slate-400">°C</span>
                                              </span>
                                            </div>
                                            <div className="px-2">
                                              <span className="text-[9px] text-slate-400 block leading-tight">ซีลกลาง</span>
                                              <span className={`font-mono font-bold text-xs ${r.tmStatus === 'fail' ? 'text-rose-600' : 'text-slate-800'}`}>
                                                {r.tempMid ?? '-'} <span className="text-[9px] font-sans font-normal text-slate-400">°C</span>
                                              </span>
                                            </div>
                                          </div>

                                          <div className="lg:col-span-2 flex items-center justify-between lg:justify-end gap-1.5">
                                            <span
                                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                                                ok ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                                              }`}
                                            >
                                              {ok ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                              {ok ? 'ผ่านทั้งหมด' : 'ไม่ผ่าน'}
                                            </span>
                                            <span
                                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-600 whitespace-nowrap"
                                              aria-hidden="true"
                                            >
                                              <span>{isRowExpanded ? 'พับ' : 'รายละเอียด'}</span>
                                              <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isRowExpanded ? 'rotate-180 text-blue-600' : 'text-slate-500'}`} />
                                            </span>
                                          </div>
                                        </div>

                                        {/* Row 2: 6 Checklist Columns + Notes (Collapsible) */}
                                        {isRowExpanded && (
                                          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 px-3 py-1.5 bg-white/95 text-[11px]">
                                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 flex-1 border border-slate-200/80 rounded-xl bg-slate-50/50 overflow-hidden">
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">🏷️ Lot</span>
                                                {renderChecklistBadge(r.lot)}
                                              </div>
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">🛠️ เทปล่อน</span>
                                                {renderChecklistBadge(r.teflon)}
                                              </div>
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">📦 Seal บน</span>
                                                {renderChecklistBadge(r.packSealTop)}
                                              </div>
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">📦 Seal กลาง</span>
                                                {renderChecklistBadge(r.packSealMid)}
                                              </div>
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">📦 Seal ล่าง</span>
                                                {renderChecklistBadge(r.packSealBot)}
                                              </div>
                                              <div className="flex items-center justify-between gap-1 px-2 py-1">
                                                <span className="font-bold text-slate-600 truncate">🎯 รูเข็ม</span>
                                                {renderChecklistBadge(r.hole)}
                                              </div>
                                            </div>

                                            {r.notes && (
                                              <div
                                                title={r.notes}
                                                className="px-2.5 py-1 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[11px] text-slate-700 flex items-center gap-1.5 lg:max-w-[260px] shrink-0"
                                              >
                                                <MessageSquare className="w-3 h-3 text-blue-500 shrink-0" />
                                                <span className="truncate">{r.notes}</span>
                                              </div>
                                            )}
                                          </div>
                                        )}
                                      </article>
                                    );
                                  })}
                                </div>
                              </>
                            );
                          })()}
                          {filteredSeal.length > sealVisibleCount && (
                            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                              <button
                                type="button"
                                onClick={() => setSealVisibleCount(c => c + 30)}
                                className="px-5 py-2.5 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-black shadow-md transition"
                              >
                                แสดงเพิ่มอีก 30 รายการ (แสดง {Math.min(sealVisibleCount, filteredSeal.length)} / {filteredSeal.length})
                              </button>
                              <button
                                type="button"
                                onClick={() => setSealVisibleCount(filteredSeal.length)}
                                className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-black shadow-xs transition"
                              >
                                แสดงทั้งหมด ({filteredSeal.length})
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                    );
                  })()}

                  {formSubTab === 'form' && (
                    <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Card 1: Shift & Operator & Machine Selector */}
              <div className={`rounded-3xl backdrop-blur-xl border p-5 sm:p-6 flex flex-col gap-5 ${cardBg}`}>
                {/* Section Header */}
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200/70">
                  <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold tracking-wider uppercase text-blue-600 font-display">
                      SHIFT & OPERATOR SELECTION
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">เลือกเครื่องจักร กะการทำงาน และผู้ตรวจสอบ</p>
                  </div>
                </div>

                {/* Machine Selection Cards */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                    <Cpu className="w-4 h-4 text-slate-400" />
                    <span>เลือกเครื่องจักร (Machine)</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-3 gap-2">
                    {MACHINES.map(m => {
                      const isSelected = selectedMachine === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSelectedMachine(m.id)}
                          style={isSelected ? {
                            borderColor: m.color,
                            color: m.color,
                            backgroundColor: `${m.color}18`,
                            boxShadow: `0 0 0 2px ${m.color}38, 0 6px 14px -4px ${m.color}55`
                          } : undefined}
                          className={`relative overflow-hidden py-2.5 px-2 rounded-2xl font-bold text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-1.5 border active:scale-95 ${
                            isSelected
                              ? 'scale-[1.02]'
                              : 'bg-slate-50/90 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300'
                          }`}
                        >
                          <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full transition-all" style={{ backgroundColor: m.color }}></span>
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }}></span>
                          <span className="font-display">No.{m.id}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Shift Segmented Control */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                    <Clock className="w-4 h-4 text-slate-400" />
                    <span>กะการทำงาน (Shift)</span>
                  </label>
                  <div className="p-1.5 rounded-2xl bg-slate-100/90 border border-slate-200/70 grid grid-cols-3 gap-1.5">
                    {[
                      { key: 'A', label: 'กะ A', gradient: 'from-blue-600 to-indigo-600 shadow-blue-500/25' },
                      { key: 'B', label: 'กะ B', gradient: 'from-amber-500 to-orange-600 shadow-amber-500/25' },
                      { key: 'C', label: 'กะ C', gradient: 'from-emerald-600 to-teal-600 shadow-emerald-500/25' }
                    ].map(sh => (
                      <button
                        key={sh.key}
                        type="button"
                        onClick={() => setShift(sh.key)}
                        className={`py-2 rounded-xl text-xs sm:text-sm font-semibold font-display transition-all duration-200 ${
                          shift === sh.key
                            ? `bg-gradient-to-r ${sh.gradient} text-white shadow-md`
                            : 'text-slate-600 hover:bg-white/70'
                        }`}
                      >
                        {sh.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Shift Duration Toggle */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                    <CalendarClock className="w-4 h-4 text-slate-400" />
                    <span>ระยะเวลากะ (Duration)</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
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

                {/* Operator Select Dropdown */}
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700">
                    <Shield className="w-4 h-4 text-slate-400" />
                    <span>ผู้ตรวจสอบ (Operator)</span>
                    <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-blue-600">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <select
                      value={operator}
                      onChange={e => setOperator(e.target.value)}
                      required
                      className={`w-full appearance-none border rounded-2xl py-3 pl-10 pr-9 text-xs sm:text-sm font-semibold transition-all cursor-pointer focus:outline-none ${inputBg}`}
                    >
                      <option value="">-- กรุณาเลือกรายชื่อผู้ตรวจสอบ --</option>
                      {INSPECTORS.map(ins => (
                        <option key={ins.name} value={ins.name}>
                          {ins.emoji} {ins.name}
                        </option>
                      ))}
                    </select>
                    <div className="pointer-events-none absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400">
                      <ChevronDown className="w-4 h-4" />
                    </div>
                  </div>
                </div>

                {/* Speed Input with +/- Stepper & Live Badge */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-700">
                      <Zap className="w-4 h-4 text-amber-500" />
                      <span>ความเร็ว Speed (bag/min)</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    {(() => {
                      const spd = parseFloat(speed);
                      const setTarget = customSpeedSpecs[selectedMachine]?.set ?? 45;
                      if (!speed.trim() || isNaN(spd) || spd <= 0) {
                        return (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200/80 text-slate-600">
                            รอระบุค่า
                          </span>
                        );
                      }
                      if (spd >= setTarget * 0.9) {
                        return (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                            <CheckCircle2 className="w-3 h-3" /> ปกติ
                          </span>
                        );
                      }
                      return (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-700">
                          ต่ำกว่า Set ({setTarget})
                        </span>
                      );
                    })()}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-label="ลดความเร็ว"
                      onClick={() => {
                        const curr = parseFloat(speed) || (customSpeedSpecs[selectedMachine]?.set ?? 30);
                        setSpeed(String(Math.max(0, Number((curr - 1).toFixed(1)))));
                      }}
                      className="w-11 h-11 shrink-0 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition-all"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <div className="relative flex-1">
                      <input
                        type="number"
                        step="0.1"
                        value={speed}
                        onChange={e => setSpeed(e.target.value)}
                        placeholder="เช่น 50"
                        required
                        className={`w-full h-11 px-3 pr-16 rounded-2xl border font-mono text-base font-bold text-center focus:outline-none transition-all ${inputBg}`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[10px] font-semibold text-slate-400">
                        bag/min
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="เพิ่มความเร็ว"
                      onClick={() => {
                        const curr = parseFloat(speed) || (customSpeedSpecs[selectedMachine]?.set ?? 30);
                        setSpeed(String(Math.min(150, Number((curr + 1).toFixed(1)))));
                      }}
                      className="w-11 h-11 shrink-0 rounded-2xl bg-slate-100 hover:bg-slate-200 border border-slate-200 flex items-center justify-center text-slate-700 active:scale-95 transition-all"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Card 2: Thermal, Time & QC Parameters */}
              <div className={`lg:col-span-2 rounded-3xl backdrop-blur-xl border p-5 sm:p-6 flex flex-col gap-5 ${cardBg}`}>
                {/* Section Header */}
                <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200/70">
                  <div className="w-8 h-8 rounded-xl bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0">
                    <Gauge className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-bold tracking-wider uppercase text-indigo-600 font-display">
                      TEMP. & TIME PARAMETERS
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">ค่าความร้อนซีล เวลาแช่ และตรวจสอบคุณภาพแพ็คเกจ</p>
                  </div>
                </div>

                {selectedMachine === 1 && (
                  <div className={`border p-3.5 rounded-2xl ${subCardBg}`}>
                    <label className="text-xs font-bold text-blue-700 block mb-1.5 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-blue-600" /> เลือกลักษณะสเปคอุณหภูมิ No.1
                    </label>
                    <select
                      value={no1Group}
                      onChange={e => setNo1Group(e.target.value as any)}
                      className={`w-full border rounded-xl py-2.5 px-3 text-xs font-bold ${inputBg}`}
                    >
                      <option value="group1">กลุ่ม 1 (มาตรฐาน: 175-210 / 175-210)</option>
                      <option value="group2">กลุ่ม 2 (ความร้อนสูง: 170-190 / 170-185)</option>
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {/* Front/Top Temp */}
                  <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5"><Thermometer className="w-4 h-4 text-rose-500" /> {selectedMachine === 1 || selectedMachine === 2 ? 'ซีลบน' : 'ซีลหน้า'} <span className="text-rose-500">*</span></span>
                      <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${tfStatus === 'pass' ? 'bg-emerald-100 text-emerald-700' : tfStatus === 'fail' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200/80 text-slate-600'}`}>
                        {tfStatus === 'pass' ? `✔ ปกติ` : tfStatus === 'fail' ? `✘ หลุด` : 'รอระบุ'}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        value={tempFront}
                        onChange={e => setTempFront(e.target.value)}
                        placeholder="เช่น 185"
                        required
                        className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">°C</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Min:</span>
                        <input
                          type="number"
                          value={limits.tempFront[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempFront: [val, prev.tempFront[1]] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Max:</span>
                        <input
                          type="number"
                          value={limits.tempFront[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempFront: [prev.tempFront[0], val] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Back/Bot Temp */}
                  <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5"><Flame className="w-4 h-4 text-orange-500" /> {selectedMachine === 1 || selectedMachine === 2 ? 'ซีลล่าง' : 'ซีลหลัง'} <span className="text-rose-500">*</span></span>
                      <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${tbStatus === 'pass' ? 'bg-emerald-100 text-emerald-700' : tbStatus === 'fail' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200/80 text-slate-600'}`}>
                        {tbStatus === 'pass' ? `✔ ปกติ` : tbStatus === 'fail' ? `✘ หลุด` : 'รอระบุ'}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        value={tempBack}
                        onChange={e => setTempBack(e.target.value)}
                        placeholder="เช่น 185"
                        required
                        className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">°C</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Min:</span>
                        <input
                          type="number"
                          value={limits.tempBack[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempBack: [val, prev.tempBack[1]] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Max:</span>
                        <input
                          type="number"
                          value={limits.tempBack[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempBack: [prev.tempBack[0], val] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Mid Temp */}
                  <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                    <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                      <span className="flex items-center gap-1.5"><Thermometer className="w-4 h-4 text-emerald-500" /> ซีลกลาง <span className="text-rose-500">*</span></span>
                      <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${tmStatus === 'pass' ? 'bg-emerald-100 text-emerald-700' : tmStatus === 'fail' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200/80 text-slate-600'}`}>
                        {tmStatus === 'pass' ? `✔ ปกติ` : tmStatus === 'fail' ? `✘ หลุด` : 'รอระบุ'}
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        value={tempMid}
                        onChange={e => setTempMid(e.target.value)}
                        placeholder="เช่น 180"
                        required
                        className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                      />
                      <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">°C</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Min:</span>
                        <input
                          type="number"
                          value={limits.tempMid[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempMid: [val, prev.tempMid[1]] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                      <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                        <span className="text-slate-400 font-semibold">Max:</span>
                        <input
                          type="number"
                          value={limits.tempMid[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempMid: [prev.tempMid[0], val] }));
                          }}
                          className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Dwell Time Front/Back (Machines 3-7) */}
                  {selectedMachine > 2 && (
                    <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="flex items-center gap-1.5"><Gauge className="w-4 h-4 text-blue-600" /> แช่จอหน้า-หลัง <span className="text-rose-500">*</span></span>
                        <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${timeFbStatus === 'pass' ? 'bg-emerald-100 text-emerald-700' : timeFbStatus === 'fail' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200/80 text-slate-600'}`}>
                          {timeFbStatus === 'pass' ? '✔ ปกติ' : timeFbStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          value={timeFrontBack}
                          onChange={e => setTimeFrontBack(e.target.value)}
                          placeholder="เช่น 120-360"
                          required
                          className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">ms</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                        <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                          <span className="text-slate-400 font-semibold">Min:</span>
                          <input
                            type="number"
                            value={limits.timeFrontBack?.[0] || 0}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setLimits(prev => ({ ...prev, timeFrontBack: [val, prev.timeFrontBack?.[1] || 0] }));
                            }}
                            className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                          <span className="text-slate-400 font-semibold">Max:</span>
                          <input
                            type="number"
                            value={limits.timeFrontBack?.[1] || 0}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setLimits(prev => ({ ...prev, timeFrontBack: [prev.timeFrontBack?.[0] || 0, val] }));
                            }}
                            className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Dwell Time Mid (Machines 3-7) */}
                  {selectedMachine > 2 && (
                    <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                      <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                        <span className="flex items-center gap-1.5"><Gauge className="w-4 h-4 text-blue-600" /> แช่จอกลาง <span className="text-rose-500">*</span></span>
                        <span className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${timeMStatus === 'pass' ? 'bg-emerald-100 text-emerald-700' : timeMStatus === 'fail' ? 'bg-rose-100 text-rose-700' : 'bg-slate-200/80 text-slate-600'}`}>
                          {timeMStatus === 'pass' ? '✔ ปกติ' : timeMStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          value={timeMid}
                          onChange={e => setTimeMid(e.target.value)}
                          placeholder="เช่น 120-360"
                          required
                          className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                        />
                        <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">ms</span>
                      </div>
                      <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                        <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                          <span className="text-slate-400 font-semibold">Min:</span>
                          <input
                            type="number"
                            value={limits.timeMid?.[0] || 0}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setLimits(prev => ({ ...prev, timeMid: [val, prev.timeMid?.[1] || 0] }));
                            }}
                            className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                          />
                        </div>
                        <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                          <span className="text-slate-400 font-semibold">Max:</span>
                          <input
                            type="number"
                            value={limits.timeMid?.[1] || 0}
                            onChange={e => {
                              const val = parseFloat(e.target.value) || 0;
                              setLimits(prev => ({ ...prev, timeMid: [prev.timeMid?.[0] || 0, val] }));
                            }}
                            className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* QC Checklist */}
                <div>
                  <div className="text-xs font-bold text-blue-600 uppercase tracking-wider mb-2.5 flex items-center gap-1.5 font-display">
                    <ListCheck className="w-4 h-4 text-blue-600" /> Quality & Package Verification <span className="text-rose-500">*</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {[
                      { key: 'lot', label: '🏷️ Lot No.' },
                      { key: 'teflon', label: '🛠️ เทปล่อน' },
                      { key: 'packSealTop', label: '📦 Seal (บน)' },
                      { key: 'packSealMid', label: '📦 Seal (กลาง)' },
                      { key: 'packSealBot', label: '📦 Seal (ล่าง)' },
                      { key: 'hole', label: '🎯 ตำแหน่งรูเข็ม' }
                    ].map(item => {
                      const val = (qc as any)[item.key];
                      return (
                        <div key={item.key} className={`border p-3 rounded-2xl flex flex-col gap-2 ${subCardBg}`}>
                          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5"><CheckSquare className="w-3.5 h-3.5 text-blue-600" /> {item.label} <span className="text-rose-500">*</span></span>
                          <div className="grid grid-cols-2 gap-2">
                            <motion.button
                              type="button"
                              onClick={() => setQc({ ...qc, [item.key]: val === 'pass' ? null : 'pass' })}
                              whileHover={{ scale: 1.03, y: -1 }}
                              whileTap={{ scale: 0.88 }}
                              animate={{ scale: val === 'pass' ? 1.02 : 1 }}
                              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                              className={`relative overflow-hidden py-2 px-3 rounded-2xl text-xs font-semibold transition-colors duration-200 border flex items-center justify-center gap-1 ${
                                val === 'pass'
                                  ? 'bg-emerald-500 text-white border-emerald-500 shadow-md shadow-emerald-500/30'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50/60 hover:border-emerald-200'
                              }`}
                            >
                              {val === 'pass' && (
                                <motion.span
                                  key={`${item.key}-pass-ripple`}
                                  initial={{ scale: 0.35, opacity: 0.7 }}
                                  animate={{ scale: 1.9, opacity: 0 }}
                                  transition={{ duration: 0.45, ease: 'easeOut' }}
                                  className="pointer-events-none absolute inset-0 rounded-2xl bg-white/45"
                                />
                              )}
                              <motion.span
                                key={`${item.key}-pass-icon-${val === 'pass' ? 'on' : 'off'}`}
                                initial={val === 'pass' ? { scale: 0.5, rotate: -25 } : false}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                                className="relative z-10 inline-block"
                              >
                                ✔
                              </motion.span>
                              <span className="relative z-10">ผ่าน</span>
                            </motion.button>
                            <motion.button
                              type="button"
                              onClick={() => setQc({ ...qc, [item.key]: val === 'fail' ? null : 'fail' })}
                              whileHover={{ scale: 1.03, y: -1 }}
                              whileTap={{ scale: 0.88 }}
                              animate={{ scale: val === 'fail' ? 1.02 : 1 }}
                              transition={{ type: 'spring', stiffness: 460, damping: 20 }}
                              className={`relative overflow-hidden py-2 px-3 rounded-2xl text-xs font-semibold transition-colors duration-200 border flex items-center justify-center gap-1 ${
                                val === 'fail'
                                  ? 'bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-500/30'
                                  : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50/60 hover:border-rose-200'
                              }`}
                            >
                              {val === 'fail' && (
                                <motion.span
                                  key={`${item.key}-fail-ripple`}
                                  initial={{ scale: 0.35, opacity: 0.7 }}
                                  animate={{ scale: 1.9, opacity: 0 }}
                                  transition={{ duration: 0.45, ease: 'easeOut' }}
                                  className="pointer-events-none absolute inset-0 rounded-2xl bg-white/45"
                                />
                              )}
                              <motion.span
                                key={`${item.key}-fail-icon-${val === 'fail' ? 'on' : 'off'}`}
                                initial={val === 'fail' ? { scale: 0.5, rotate: 25 } : false}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                                className="relative z-10 inline-block"
                              >
                                ✘
                              </motion.span>
                              <span className="relative z-10">ไม่ผ่าน</span>
                            </motion.button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Notes */}
                <div className="space-y-1.5">
                  <label className="text-xs sm:text-sm font-semibold text-slate-700 block">📝 หมายเหตุเพิ่มเติม (Notes)</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder="ระบุรายละเอียดเพิ่มเติม เช่น เปลี่ยนม้วนฟิล์ม ปรับตั้งค่าอุณหภูมิ หรือปัญหาที่พบ..."
                    className={`w-full border rounded-2xl p-3.5 text-xs sm:text-sm focus:outline-none transition-all resize-none ${inputBg}`}
                  ></textarea>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSpeed('');
                      setTempFront('');
                      setTempBack('');
                      setTempMid('');
                      setTimeFrontBack('');
                      setTimeMid('');
                      setQc({ lot: null, teflon: null, packSealTop: null, packSealMid: null, packSealBot: null, hole: null });
                      setTargetKg('');
                      setActualKg('');
                      setGoodKg('');
                      setRejectKg('');
                      setNotes('');
                      showToast('ล้างค่าฟอร์มแล้ว');
                    }}
                    className="px-5 py-3.5 rounded-2xl border font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all border-slate-200 bg-white hover:bg-slate-100 text-slate-700 shadow-sm active:scale-[0.98]"
                  >
                    <RotateCcw className="w-4 h-4 text-slate-600" /> ล้างข้อมูล
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-110 text-white font-bold text-xs sm:text-sm shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                  >
                    <Save className="w-4 h-4" /> บันทึก
                  </button>
                </div>
              </div>
                    </form>
                  )}
                  </motion.div>
                </>
              );
            })()}
          </motion.main>
        )}

        {/* =========================================================
            VIEW 2: OEE RECORDING VIEW (บันทึก OEE)
           ========================================================= */}
        {currentView === 'oee' && (() => {
          const allOeeRecords = records.filter(item => {
            const r = item as any;
            return r.recordType === 'oee' ||
              r.targetKg !== undefined || r.target !== undefined ||
              r.goodKg !== undefined || r.good !== undefined ||
              r.actualKg !== undefined || r.actual !== undefined ||
              r.speed !== undefined || r.speedActual !== undefined ||
              r['Target'] !== undefined || r['Good'] !== undefined ||
              r.tempFront === undefined || r.tempFront === null;
          });

          return (
          <motion.main
            key="view-oee"
            initial={{ opacity: 0, y: 14, scale: 0.992, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 p-4 md:p-6"
          >
            <div className="w-full space-y-5">
              <div className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen flex items-center justify-between ${cardBg}`}>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 text-emerald-600 flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-black font-display text-slate-900">
                      บันทึกข้อมูล OEE และการผลิต (OEE Production Records)
                    </h2>
                    <p className="text-xs text-slate-500 font-semibold">บันทึกค่า Target, Actual, Good, Reject และ Breakdown Time แยกตามกะและเครื่องจักร</p>
                  </div>
                </div>
              </div>

              {/* View Switcher Tabs (3 Tabs: บันทึกข้อมูล / ประวัติล่าสุด / รายงาน OEE) */}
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
                      oeeSubTab === 'history'
                        ? 'bg-white/25 text-white'
                        : 'bg-slate-200/90 text-slate-700'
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

              <motion.div
                key={`oee-sub-${oeeSubTab}`}
                initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              >
              {oeeSubTab === 'dashboard' && renderOeeReportDashboard()}

              {oeeSubTab === 'form' && (
              <form onSubmit={handleOeeSubmit} className={`backdrop-blur-xl border rounded-3xl p-6 shadow-2xl space-y-6 ${cardBg}`}>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                      <Factory className="w-4 h-4 text-blue-600" /> เลือกเครื่องจักร (Machine)
                    </label>
                    <select
                      value={selectedMachine}
                      onChange={e => setSelectedMachine(Number(e.target.value))}
                      className={`w-full border rounded-xl py-3 px-3 text-sm font-black ${inputBg}`}
                    >
                      {MACHINES.map(m => (
                        <option key={m.id} value={m.id}>{m.name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-black text-slate-700 block mb-1.5 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-amber-500" /> กะการทำงาน (Shift)
                    </label>
                    <div className="grid grid-cols-3 gap-1.5 p-1 border rounded-xl bg-slate-100 border-slate-300">
                      {[
                        { key: 'A', label: 'กะ A', color: 'from-blue-600 to-indigo-600' },
                        { key: 'B', label: 'กะ B', color: 'from-amber-500 to-orange-600' },
                        { key: 'C', label: 'กะ C', color: 'from-emerald-600 to-teal-600' }
                      ].map(sh => (
                        <button
                          key={sh.key}
                          type="button"
                          onClick={() => setShift(sh.key)}
                          className={`py-2 rounded-lg text-xs md:text-sm font-black font-display transition-all shadow-sm ${shift === sh.key ? `bg-gradient-to-r ${sh.color} text-white ring-2 ring-offset-1 ring-blue-400 scale-105` : 'bg-white text-slate-700 hover:bg-slate-200 border border-slate-300'}`}
                        >
                          {sh.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Shift Hours Type Selector (กะปกติ 8 ชม. / กะยาว 12 ชม.) */}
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
                    onChange={e => setOperator(e.target.value)}
                    required
                    className={`w-full border rounded-xl py-3 px-3 text-sm font-black ${inputBg}`}
                  >
                    <option value="">-- เลือกผู้บันทึก --</option>
                    {INSPECTORS.map(ins => (
                      <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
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
                    onChange={e => {
                      const val = e.target.value;
                      setReportDate(val);
                      if (val) setShiftType(getDefaultShiftTypeByDate(val));
                    }}
                    required
                    className={`w-full border rounded-xl py-3 px-3 text-sm font-black font-mono ${inputBg}`}
                  />
                </div>

              {/* 3 Distinct Cards Layout for Availability, Performance, Quality */}
              {(() => {
                const ptNum = parseFormattedNumber(planTime) || 0;
                const rtNum = parseFormattedNumber(runTime) || 0;
                const meLive = ptNum > 0 ? Math.min(100, Math.max(0, (rtNum / ptNum) * 100)) : 0;

                const setNum = parseFormattedNumber(speedSet) || 0;
                const actSpeedNum = parseFormattedNumber(speed) || 0;
                const perfLive = setNum > 0 && speed.trim() !== '' ? Math.max(0, (actSpeedNum / setNum) * 100) : 0;

                const actKgNum = parseFormattedNumber(actualKg) || 0;
                const goodKgNum = parseFormattedNumber(goodKg) || 0;
                const qualLive = actKgNum > 0 ? Math.min(100, Math.max(0, (goodKgNum / actKgNum) * 100)) : 0;

                return (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
                {/* 1. Availability Card */}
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
                            <span>📅 Plan Time <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={planTime}
                              onChange={e => setPlanTime(formatNumberInput(e.target.value))}
                              placeholder="480"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">min</span>
                          </div>
                        </div>

                        <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center gap-1.5">
                            <span>⏳ Run Time <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={runTime}
                              onChange={e => setRunTime(formatNumberInput(e.target.value))}
                              placeholder="480"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-emerald-700 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">min</span>
                          </div>
                        </div>

                        <div className="bg-amber-50/75 border border-amber-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-amber-900 block mb-1.5 flex items-center gap-1.5">
                            <span>🔧 BD (Min) <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={breakdownMin}
                              onChange={e => setBreakdownMin(formatNumberInput(e.target.value))}
                              onBlur={() => {
                                if (breakdownMin.trim() === '') setBreakdownMin('0');
                              }}
                              placeholder="0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-amber-800 bg-white border border-amber-200 rounded-xl py-2.5 pl-3 pr-11 focus:outline-none focus:ring-2 focus:ring-amber-500/35 focus:border-amber-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-amber-500">min</span>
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

                {/* 2. Performance Card */}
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
                            <span>⚙️ Speed Std. <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              value={speedStd}
                              onChange={e => setSpeedStd(e.target.value)}
                              placeholder="34.67"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-purple-500/35 focus:border-purple-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">bag/min</span>
                          </div>
                        </div>

                        <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-slate-600 block mb-1.5 flex items-center gap-1.5">
                            <span>🚀 Speed Set <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.01"
                              value={speedSet}
                              onChange={e => setSpeedSet(e.target.value)}
                              placeholder="45.00"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-indigo-700 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-indigo-500/35 focus:border-indigo-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">bag/min</span>
                          </div>
                        </div>

                        <div className="bg-blue-50/75 border border-blue-200/90 rounded-2xl p-3 shadow-2xs">
                          <label className="text-[11px] font-bold text-blue-900 block mb-1.5 flex items-center gap-1.5">
                            <span>⚡ Speed Act. <span className="text-rose-500">*</span></span>
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              step="0.1"
                              value={speed}
                              onChange={e => setSpeed(e.target.value)}
                              placeholder="0.0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-blue-800 bg-white border border-blue-200 rounded-xl py-2.5 pl-3 pr-16 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-blue-400">bag/min</span>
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

                {/* 3. Quality Card */}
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
                        {/* Target (kg) */}
                        <div className="bg-slate-50/90 border border-slate-200/90 rounded-2xl p-3 shadow-2xs">
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                              <span>🎯 Target (kg) <span className="text-rose-500">*</span></span>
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
                              onChange={e => {
                                setUserModifiedTarget(true);
                                setTargetKg(formatNumberInput(e.target.value));
                              }}
                              placeholder="0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-slate-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-slate-400">kg</span>
                          </div>
                        </div>

                        {/* Actual (kg) */}
                        <div className="bg-blue-50/55 border border-blue-200/90 rounded-2xl p-3 shadow-2xs">
                          <div className="flex items-center justify-between mb-1.5 gap-2">
                            <label className="text-[11px] font-bold text-blue-950 flex items-center gap-1">
                              <span>📦 Actual (kg) <span className="text-rose-500">*</span></span>
                            </label>
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              inputMode="decimal"
                              value={actualKg}
                              onChange={e => handleActualKgChange(e.target.value)}
                              placeholder="0"
                              required
                              className="w-full text-sm font-mono tabular-nums font-black text-slate-900 bg-white border border-blue-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-blue-500/35 focus:border-blue-500 transition-all"
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-blue-400">kg</span>
                          </div>
                        </div>

                        {/* Good (kg) & Reject (kg) */}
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
                                onChange={e => handleGoodKgChange(e.target.value)}
                                placeholder="0"
                                required
                                className="w-full text-sm font-mono tabular-nums font-black text-emerald-700 bg-white border border-emerald-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500 transition-all"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-emerald-500">kg</span>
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
                                onChange={e => handleRejectKgChange(e.target.value)}
                                onBlur={() => {
                                  if (rejectKg.trim() === '') setRejectKg('0');
                                }}
                                placeholder="0"
                                required
                                className="w-full text-sm font-mono tabular-nums font-black text-rose-700 bg-white border border-rose-200 rounded-xl py-2.5 pl-3 pr-10 focus:outline-none focus:ring-2 focus:ring-rose-500/35 focus:border-rose-500 transition-all"
                              />
                              <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[11px] font-semibold text-rose-400">kg</span>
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
                );
              })()}

                <div>
                  <label className="text-xs font-black text-slate-700 block mb-1.5">📝 หมายเหตุการผลิต / ปัญหาที่พบ</label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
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

              {oeeSubTab === 'history' && (() => {
                const oeeList = allOeeRecords.filter(item => {
                  const r = item as any;
                  const machineName = r.machine ?? r['เครื่องจักร'] ?? 'เครื่องบรรจุ 1Kg No.1';
                  const shiftVal = r.shift ?? 'A';
                  const operatorVal = r.operator ?? r['ชื่อผู้บันทึก'] ?? '-';
                  const reportDateVal = r.reportDate ?? r['ข้อมูลวันที่'] ?? r.datetime ?? '';

                  if (oeeFilterYear !== 'all') {
                    const y = getSealQuarterInfoForDate(reportDateVal || r.datetime).year;
                    if (String(y) !== oeeFilterYear) return false;
                  }
                  if (oeeFilterDate && !matchesDateFilter(reportDateVal, oeeFilterDate)) return false;
                  if (oeeFilterMachine !== 'all' && machineName !== oeeFilterMachine) return false;
                  if (oeeFilterShift !== 'all' && shiftVal !== oeeFilterShift) return false;
                  if (oeeFilterOperator !== 'all' && operatorVal !== oeeFilterOperator) return false;
                  return true;
                });

                return (
                  <section className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                      <div>
                        <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
                          <TrendingUp className="w-5 h-5 text-emerald-600" />
                          <span>ประวัติบันทึก OEE (Production & Performance Records)</span>
                        </h3>
                        <p className="text-xs text-slate-500">รายการประวัติการบันทึก OEE เป้าหมาย ผลผลิต ของดี ของเสีย และเวลาหยุดเครื่อง</p>
                      </div>
                      <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                        <button
                          type="button"
                          onClick={handleSyncFromGoogleSheets}
                          disabled={isSyncingSheets}
                          className="px-3.5 py-2 rounded-xl bg-blue-500/15 border border-blue-500/35 text-blue-800 text-xs font-black flex items-center gap-1.5 hover:bg-blue-500/25 transition shadow-sm disabled:opacity-60"
                        >
                          <RotateCw className={`w-4 h-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                          {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
                        </button>
                        <button
                          type="button"
                          onClick={handleExportExcel}
                          className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 text-xs font-black flex items-center gap-2 hover:bg-emerald-500/30 transition shadow-sm"
                        >
                          <FileSpreadsheet className="w-4 h-4" /> ส่งออก Excel
                        </button>
                      </div>
                    </div>

                    {/* Filter Bar for OEE History */}
                    <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5`}>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
                        <select
                          value={oeeFilterYear}
                          onChange={e => {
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
                          {FILTER_YEARS.map(y => (
                            <option key={y} value={String(y)}>{y}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
                          <button
                            type="button"
                            onClick={() => setOeeFilterDate(oeeFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                            className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!oeeFilterDate ? 'bg-blue-600 text-white border-blue-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'}`}
                          >
                            {!oeeFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                          </button>
                        </div>
                        <input
                          type="date"
                          value={oeeFilterDate}
                          onChange={e => setOeeFilterDate(e.target.value)}
                          className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
                        <select
                          value={oeeFilterMachine}
                          onChange={e => setOeeFilterMachine(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกเครื่อง)</option>
                          {MACHINES.map(m => (
                            <option key={m.id} value={m.name}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
                        <select
                          value={oeeFilterShift}
                          onChange={e => setOeeFilterShift(e.target.value)}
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
                          onChange={e => setOeeFilterOperator(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกคน)</option>
                          {INSPECTORS.map(ins => (
                            <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(oeeFilterYear !== 'all' || oeeFilterDate || oeeFilterMachine !== 'all' || oeeFilterShift !== 'all' || oeeFilterOperator !== 'all') && (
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
                                  <th className="p-2 bg-slate-700 whitespace-nowrap">💬 หมายเหตุ</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                                {oeeList.slice(0, oeeVisibleCount).map((item, idx) => {
                                  const r = item as any;
                                  const machineName = r.machine ?? r['เครื่องจักร'] ?? 'เครื่องบรรจุ 1Kg No.1';
                                  const m = MACHINES.find(item => item.name === machineName) || { color: '#3b82f6', name: machineName };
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
                                  const actualVal = Number(r.actualKg ?? r.actual ?? (goodVal + rejectVal));
                                  const targetVal = Number(r.targetKg ?? r.target ?? 15000);

                                  const mePct = Number(r['%ME'] ?? (planTimeVal > 0 ? (runTimeVal / planTimeVal) * 100 : 100));
                                  const perfPct = Number(r['%Perf'] ?? (speedSetVal > 0 ? (speedActVal / speedSetVal) * 100 : 100));
                                  const qualPct = Number(r['%Quality'] ?? (actualVal > 0 ? (goodVal / actualVal) * 100 : 100));
                                  const oeePct = Number(r['%OEE'] ?? ((mePct * perfPct * qualPct) / 10000));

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
                                      <td className="p-2 text-slate-600 max-w-[180px] truncate" title={r.notes || ''}>{r.notes || '-'}</td>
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
                              onClick={() => setOeeVisibleCount(c => c + 30)}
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
                );
              })()}
              </motion.div>
            </div>
          </motion.main>
          );
        })()}

        {/* =========================================================
            VIEW 3: FILM ROLL INSPECTION VIEW (บันทึกม้วนฟิล์ม)
           ========================================================= */}
        {currentView === 'film' && (
          <motion.main
            key="view-film"
            initial={{ opacity: 0, y: 14, scale: 0.992, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 p-4 md:p-6"
          >
            <div className="w-full space-y-5">
              <div className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen flex items-center justify-between ${cardBg}`}>
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
                    <svg className="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><line x1="12" y1="3" x2="12" y2="8.5"/></svg>
                  </div>
                  <div>
                    <h2 className="text-lg md:text-xl font-black font-display text-slate-900">
                      บันทึกการตรวจสอบม้วนฟิล์ม (Film Roll Inspection)
                    </h2>
                    <p className="text-xs text-slate-500 font-semibold">ตรวจสอบคุณภาพ Lot ฟิล์ม ผู้ผลิต Supplier (TG / S&S) เวลาเปลี่ยน และรูปถ่ายป้าย Tag</p>
                  </div>
                </div>
              </div>

              {/* View Switcher Tabs (3 Tabs: บันทึกข้อมูล / ประวัติล่าสุด / แดชบอร์ดม้วนฟิล์ม) */}
              <div
                role="tablist"
                aria-label="มุมมองบันทึกม้วนฟิล์ม"
                className={`p-1.5 rounded-2xl backdrop-blur-2xl border shadow-glass glass-sheen grid grid-cols-3 gap-1.5 ${cardBg}`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={filmSubTab === 'form'}
                  onClick={() => setFilmSubTab('form')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                    filmSubTab === 'form'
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
                  aria-selected={filmSubTab === 'history'}
                  onClick={() => setFilmSubTab('history')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                    filmSubTab === 'history'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                      : 'text-slate-600 hover:bg-white/60'
                  }`}
                >
                  <History className="w-4 h-4 shrink-0" />
                  <span className="truncate">ประวัติล่าสุด</span>
                  <span
                    className={`px-2 py-0.5 text-xs font-mono font-bold rounded-full transition-colors ${
                      filmSubTab === 'history'
                        ? 'bg-white/25 text-white'
                        : 'bg-slate-200/90 text-slate-700'
                    }`}
                  >
                    {filmRecords.length}
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={filmSubTab === 'dashboard'}
                  onClick={() => setFilmSubTab('dashboard')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold transition-all duration-200 font-display ${
                    filmSubTab === 'dashboard'
                      ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                      : 'text-slate-600 hover:bg-white/60'
                  }`}
                >
                  <TrendingUp className="w-4 h-4 shrink-0" />
                  <span className="truncate">แดชบอร์ดม้วนฟิล์ม</span>
                </button>
              </div>

              <motion.div
                key={`film-sub-${filmSubTab}`}
                initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
                animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              >
              {filmSubTab === 'dashboard' && renderFilmDashboard()}

              {filmSubTab === 'form' && (
              <div className={`backdrop-blur-xl border rounded-3xl shadow-2xl overflow-hidden ${cardBg}`}>
                <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
                <div className="p-5 sm:p-6 space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                        <Factory className="w-4 h-4 text-blue-600" /> เลือกเครื่อง (Machine)
                      </label>
                      <select
                        value={filmMachine}
                        onChange={e => setFilmMachine(Number(e.target.value))}
                        className={`w-full border rounded-xl py-2.5 px-3 text-sm font-bold transition-all ${inputBg}`}
                      >
                        {MACHINES.map(m => (
                          <option key={m.id} value={m.id}>{m.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                        <UserCheck className="w-4 h-4 text-emerald-600" /> ผู้บันทึก (Operator) <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={filmOperator}
                        onChange={e => setFilmOperator(e.target.value)}
                        required
                        className={`w-full border rounded-xl py-2.5 px-3 text-sm font-bold transition-all ${inputBg}`}
                      >
                        <option value="">-- เลือกผู้บันทึก --</option>
                        {INSPECTORS.map(ins => (
                          <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="space-y-2.5">
                      <label className="text-xs font-bold text-slate-700 block flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-amber-500" /> กะการทำงาน (Shift & Duration)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200/90">
                        {[
                          { key: 'A', activeClass: 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/25' },
                          { key: 'B', activeClass: 'bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-sm shadow-amber-500/25' },
                          { key: 'C', activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/25' }
                        ].map(sh => (
                          <button
                            key={sh.key}
                            type="button"
                            onClick={() => setFilmShift(sh.key)}
                            className={`py-2 rounded-lg text-xs font-bold font-display transition-all ${filmShift === sh.key ? sh.activeClass : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'}`}
                          >
                            กะ {sh.key}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 max-w-sm">
                        <button
                          type="button"
                          onClick={() => setFilmShiftType('8h')}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-2xl text-xs font-semibold border transition-all duration-200 active:scale-[0.98] font-display ${
                            filmShiftType === '8h'
                              ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white border-transparent shadow-md shadow-blue-500/25'
                              : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>กะ 8 ชม. (จ-พฤ)</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setFilmShiftType('12h')}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 rounded-2xl text-xs font-semibold border transition-all duration-200 active:scale-[0.98] font-display ${
                            filmShiftType === '12h'
                              ? 'bg-gradient-to-r from-purple-600 to-pink-600 text-white border-transparent shadow-md shadow-purple-500/25'
                              : 'bg-slate-50/90 text-slate-600 border-slate-200 hover:bg-white'
                          }`}
                        >
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>กะ 12 ชม. (ศ-อา)</span>
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                          <Factory className="w-4 h-4 text-indigo-600" /> เลือก Supplier (ผู้ผลิตฟิล์ม)
                        </label>
                        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100/90 border border-slate-200/90">
                          {['TG', 'S&S'].map(sup => (
                            <button
                              key={sup}
                              type="button"
                              onClick={() => setFilmSupplier(sup)}
                              className={`py-1.5 px-3 rounded-lg text-xs font-bold font-display transition-all flex items-center justify-center gap-1.5 ${
                                filmSupplier === sup
                                  ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-sm shadow-blue-500/25'
                                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                              }`}
                            >
                              <Box className="w-3.5 h-3.5 shrink-0" />
                              <span>{sup}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-rose-500" /> เวลาเปลี่ยนม้วนฟิล์ม (Change Time) <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="time"
                          value={filmChangeTime}
                          onChange={e => setFilmChangeTime(e.target.value)}
                          required
                          className={`w-full border rounded-xl py-2 px-3 text-sm font-bold font-mono transition-all ${inputBg}`}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Tag Photo Upload Section (Camera + Gallery / Native File Picker) */}
                  <div className="border-2 border-dashed border-indigo-200/90 rounded-2xl p-4 bg-gradient-to-br from-blue-50/50 via-indigo-50/35 to-slate-50/60 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-800 flex items-center gap-2 font-display">
                        <span className="w-7 h-7 rounded-lg bg-indigo-100/90 text-indigo-600 flex items-center justify-center shrink-0">
                          <Camera className="w-4 h-4" />
                        </span>
                        <span>รูปป้าย tag ม้วนฟิล์ม (Film Roll Tag Photo) <span className="text-rose-500">*</span></span>
                      </label>
                      {filmTagPhoto && (
                        <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                          ✔ แนบรูปแล้ว
                        </span>
                      )}
                    </div>

                    {/* Hidden Inputs: Camera Capture & Native File/Gallery Picker */}
                    <input
                      ref={filmCameraInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFilmPhotoSelect}
                      className="hidden"
                    />
                    <input
                      ref={filmGalleryInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFilmPhotoSelect}
                      className="hidden"
                    />

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                      <div className="grid grid-cols-2 gap-2.5 flex-1">
                        <button
                          type="button"
                          onClick={startCamera}
                          className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 text-white text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-md shadow-blue-500/20 active:scale-[0.98]"
                        >
                          <Camera className="w-4 h-4 shrink-0" />
                          <span>ถ่ายรูปจากกล้อง</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => filmGalleryInputRef.current?.click()}
                          className="py-2.5 px-3 rounded-xl bg-white hover:bg-indigo-50/70 text-indigo-700 border border-indigo-200/90 text-xs font-bold flex items-center justify-center gap-2 transition-all shadow-xs active:scale-[0.98]"
                        >
                          <ImagePlus className="w-4 h-4 shrink-0 text-indigo-600" />
                          <span>เลือกรูป / แนบไฟล์</span>
                        </button>
                      </div>

                      {filmTagPhoto && (
                        <div className="relative w-20 h-20 rounded-xl overflow-hidden border-2 border-indigo-300 shadow-md shrink-0 self-center sm:self-auto bg-white">
                          <img src={filmTagPhoto} alt="Tag preview" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => setFilmTagPhoto(null)}
                            title="ลบรูปภาพ"
                            className="absolute top-0 right-0 bg-rose-600 hover:bg-rose-700 text-white text-[10px] w-5 h-5 flex items-center justify-center font-bold rounded-bl-lg"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Live Camera Modal */}
                  {showCameraModal && (
                    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex flex-col items-center justify-center p-4">
                      <div className="bg-white rounded-3xl overflow-hidden max-w-lg w-full shadow-2xl flex flex-col border border-slate-200">
                        <div className="bg-gradient-to-r from-blue-700 to-indigo-700 text-white p-4 flex items-center justify-between">
                          <h3 className="text-sm font-black flex items-center gap-2">
                            <Camera className="w-5 h-5 text-blue-200" /> ถ่ายภาพป้าย Tag ม้วนฟิล์ม
                          </h3>
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="text-white hover:text-rose-200 text-lg font-bold w-8 h-8 rounded-full flex items-center justify-center bg-white/10"
                          >
                            ✕
                          </button>
                        </div>
                        <div className="relative bg-black aspect-video flex items-center justify-center overflow-hidden">
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-4 bg-slate-50 flex items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={captureSnapshot}
                            className="px-6 py-3 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:brightness-110 text-white font-bold text-sm shadow-xl flex items-center gap-2"
                          >
                            <Camera className="w-5 h-5" /> กดถ่ายภาพ
                          </button>
                          <button
                            type="button"
                            onClick={stopCamera}
                            className="px-4 py-3 rounded-2xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-sm"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex gap-3 pt-1">
                    <button
                      type="button"
                      onClick={async () => {
                        if (!filmOperator) {
                          showToast('กรุณาเลือกผู้บันทึก (Operator)');
                          return;
                        }
                        if (!filmChangeTime) {
                          showToast('กรุณาระบุเวลาเปลี่ยนม้วนฟิล์ม');
                          return;
                        }
                        if (!filmTagPhoto) {
                          showToast('กรุณาถ่ายหรือแนบรูปป้าย tag ม้วนฟิล์ม');
                          return;
                        }
                        const now = new Date();
                        const formattedDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;

                        const mObj = MACHINES.find(m => m.id === filmMachine) || MACHINES[0];
                        const newFilmRec = {
                          id: String(Date.now()),
                          machine: mObj.name,
                          operator: filmOperator,
                          shift: filmShift,
                          shiftType: filmShiftType,
                          supplier: filmSupplier,
                          filmDate: formattedDate,
                          changeTime: filmChangeTime,
                          tagPhoto: filmTagPhoto,
                          datetime: new Date().toISOString()
                        };
                        setFilmRecords([newFilmRec, ...filmRecords]);
                        setFilmTagPhoto(null);
                        showToast('บันทึกตรวจสอบม้วนฟิล์มลง Firebase สำเร็จ (ซิงค์เข้า Sheet ~5 วินาที) ✔');

                        try {
                          await DatabaseService.submitFilmRollRecord(newFilmRec);
                        } catch (err) {
                          console.warn("Failed to save film roll record to Firebase:", err);
                          showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์ Firebase เมื่อออนไลน์)');
                        }
                      }}
                      className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
                    >
                      <Save className="w-4 h-4" /> บันทึกตรวจสอบม้วนฟิล์ม
                    </button>
                  </div>
                </div>
              </div>
              )}

              {filmSubTab === 'history' && (() => {
                const filteredFilmRecs = filmRecords.filter(fr => {
                  if (filmHistFilterYear !== 'all') {
                    const y = getSealQuarterInfoForDate(fr.filmDate || fr.datetime).year;
                    if (String(y) !== filmHistFilterYear) return false;
                  }
                  if (filmHistFilterDate && fr.filmDate && !matchesDateFilter(fr.filmDate, filmHistFilterDate) && !fr.datetime?.startsWith(filmHistFilterDate)) return false;
                  if (filmHistFilterMachine !== 'all' && fr.machine !== filmHistFilterMachine) return false;
                  if (filmHistFilterShift !== 'all' && fr.shift !== filmHistFilterShift) return false;
                  if (filmHistFilterSupplier !== 'all' && fr.supplier !== filmHistFilterSupplier) return false;
                  if (filmHistFilterOperator !== 'all' && fr.operator !== filmHistFilterOperator) return false;
                  return true;
                });

                return (
                  <section className="space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
                      <div>
                        <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
                          <svg className="w-5 h-5 text-purple-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><line x1="12" y1="3" x2="12" y2="8.5"/></svg>
                          <span>ประวัติบันทึกม้วนฟิล์ม (Film Roll Inspection History)</span>
                        </h3>
                        <p className="text-xs text-slate-500">รายการประวัติการตรวจสอบ Lot ม้วนฟิล์ม ความหนา ความกว้าง และผลการตรวจ</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleSyncFromGoogleSheets}
                        disabled={isSyncingSheets}
                        className="px-3.5 py-2 rounded-xl bg-purple-500/15 border border-purple-500/35 text-purple-800 text-xs font-black flex items-center gap-1.5 hover:bg-purple-500/25 transition shadow-sm self-start sm:self-auto disabled:opacity-60"
                      >
                        <RotateCw className={`w-4 h-4 ${isSyncingSheets ? 'animate-spin' : ''}`} />
                        {isSyncingSheets ? 'กำลังดึงข้อมูล...' : 'ดึงข้อมูลจาก Sheet'}
                      </button>
                    </div>

                    {/* Filter Bar for Film Roll History */}
                    <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5`}>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
                        <select
                          value={filmHistFilterYear}
                          onChange={e => {
                            const val = e.target.value;
                            setFilmHistFilterYear(val);
                            setFilmVisibleCount(24);
                            if (val !== 'all' && filmHistFilterDate && !filmHistFilterDate.startsWith(val)) {
                              setFilmHistFilterDate('');
                            }
                          }}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกปี)</option>
                          {FILTER_YEARS.map(y => (
                            <option key={y} value={String(y)}>{y}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="text-[10px] font-black text-slate-600 block">📅 วันที่ (Date)</label>
                          <button
                            type="button"
                            onClick={() => setFilmHistFilterDate(filmHistFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                            className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${!filmHistFilterDate ? 'bg-purple-600 text-white border-purple-700 shadow-xs' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'}`}
                          >
                            {!filmHistFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                          </button>
                        </div>
                        <input
                          type="date"
                          value={filmHistFilterDate}
                          onChange={e => setFilmHistFilterDate(e.target.value)}
                          className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่อง (Machine)</label>
                        <select
                          value={filmHistFilterMachine}
                          onChange={e => setFilmHistFilterMachine(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกเครื่อง)</option>
                          {MACHINES.map(m => (
                            <option key={m.id} value={m.name}>{m.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">⏰ กะ (Shift)</label>
                        <select
                          value={filmHistFilterShift}
                          onChange={e => setFilmHistFilterShift(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกกะ)</option>
                          <option value="A">กะ A</option>
                          <option value="B">กะ B</option>
                          <option value="C">กะ C</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">🏭 Supplier</label>
                        <select
                          value={filmHistFilterSupplier}
                          onChange={e => setFilmHistFilterSupplier(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุก Supplier)</option>
                          <option value="TG">TG</option>
                          <option value="S&S">S&S</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-black text-slate-600 block mb-1">👤 ผู้ตรวจ (Operator)</label>
                        <select
                          value={filmHistFilterOperator}
                          onChange={e => setFilmHistFilterOperator(e.target.value)}
                          className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
                        >
                          <option value="all">All (ทุกคน)</option>
                          {INSPECTORS.map(ins => (
                            <option key={ins.name} value={ins.name}>{ins.emoji} {ins.name}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {(filmHistFilterYear !== 'all' || filmHistFilterDate || filmHistFilterMachine !== 'all' || filmHistFilterShift !== 'all' || filmHistFilterOperator !== 'all' || filmHistFilterSupplier !== 'all') && (
                      <div className="flex items-center justify-between bg-purple-50 border border-purple-200 px-3 py-1.5 rounded-xl text-xs text-purple-900 font-bold">
                        <span>กำลังกรองข้อมูล (Matched: {filteredFilmRecs.length})</span>
                        <button
                          type="button"
                          onClick={() => {
                            setFilmHistFilterYear('all');
                            setFilmHistFilterDate('');
                            setFilmHistFilterMachine('all');
                            setFilmHistFilterShift('all');
                            setFilmHistFilterOperator('all');
                            setFilmHistFilterSupplier('all');
                          }}
                          className="text-purple-700 hover:text-purple-900 underline text-xs font-black"
                        >
                          ล้างตัวกรอง ✕
                        </button>
                      </div>
                    )}

                    {filteredFilmRecs.length === 0 ? (
                      <div className={`rounded-3xl backdrop-blur-xl border p-12 text-center space-y-3 ${cardBg}`}>
                        <Box className="w-12 h-12 mx-auto text-slate-400 opacity-50" />
                        <h3 className="text-base font-black text-slate-900 font-display">ไม่พบประวัติม้วนฟิล์มตามเงื่อนไขการกรอง</h3>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                              <thead>
                                <tr className="bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-700 text-white text-[11px] font-black uppercase tracking-wide">
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 whitespace-nowrap">⚙️ เครื่องจักร</th>
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 text-center whitespace-nowrap">🏭 Supplier</th>
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 text-center whitespace-nowrap">⏰ กะ</th>
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 text-center whitespace-nowrap">📅 วันที่เปลี่ยน</th>
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 text-center whitespace-nowrap">🕒 เวลาเปลี่ยน</th>
                                  <th className="py-2.5 px-3 border-r border-purple-500/60 whitespace-nowrap">👤 ผู้บันทึก</th>
                                  <th className="py-2.5 px-3 text-center whitespace-nowrap">📷 รูป Tag</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                                {filteredFilmRecs.slice(0, filmVisibleCount).map((fr, idx) => {
                                  const m = MACHINES.find(item => item.name === fr.machine);
                                  return (
                                    <tr
                                      key={fr.id || `film-${idx}`}
                                      className="hover:bg-purple-50/50 even:bg-slate-50/60 transition-colors"
                                    >
                                      <td className="py-2 px-3 border-r border-slate-200 whitespace-nowrap">
                                        <span
                                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold text-white shadow-xs font-display"
                                          style={{ backgroundColor: m?.color || '#9333ea' }}
                                        >
                                          <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
                                          {fr.machine || 'เครื่องบรรจุ'}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 text-center whitespace-nowrap">
                                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-200/80">
                                          {fr.supplier || '-'}
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 text-center whitespace-nowrap">
                                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200/80">
                                          กะ {fr.shift || '-'} ({fr.shiftType || '8h'})
                                        </span>
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                                        {fr.filmDate || '-'}
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 text-center font-mono font-bold text-slate-800 whitespace-nowrap">
                                        {fr.changeTime || '-'}
                                      </td>
                                      <td className="py-2 px-3 border-r border-slate-200 font-semibold text-slate-700 whitespace-nowrap">
                                        {fr.operator || '-'}
                                      </td>
                                      <td className="py-1.5 px-3 text-center whitespace-nowrap">
                                        {fr.tagPhoto ? (() => {
                                          const resolvedSrc = normalizeDriveImageUrl(fr.tagPhoto) || fr.tagPhoto;
                                          const driveId = extractGoogleDriveFileId(String(fr.tagPhoto));
                                          return (
                                            <button
                                              type="button"
                                              onClick={() => setPreviewFilmPhoto({
                                                url: resolvedSrc,
                                                title: `${fr.machine || 'เครื่องบรรจุ'} • Supplier: ${fr.supplier || '-'} (${fr.filmDate || '-'} ${fr.changeTime || ''})`
                                              })}
                                              title="คลิกเพื่อดูรูปขนาดใหญ่"
                                              className="inline-flex items-center gap-1.5 p-1 pr-2 rounded-lg border border-purple-200 bg-purple-50/70 hover:bg-purple-100 hover:border-purple-400 transition cursor-pointer group"
                                            >
                                              <div className="w-7 h-7 rounded overflow-hidden border border-purple-300 shrink-0 bg-white flex items-center justify-center">
                                                <img
                                                  src={resolvedSrc}
                                                  alt="Film Roll Tag"
                                                  referrerPolicy="no-referrer"
                                                  loading="lazy"
                                                  onError={(e) => {
                                                    const img = e.currentTarget;
                                                    const step = img.dataset.fallbackStep || '0';
                                                    if (driveId && step === '0') {
                                                      img.dataset.fallbackStep = '1';
                                                      img.src = `https://lh3.googleusercontent.com/d/${driveId}=w1000`;
                                                    } else if (driveId && step === '1') {
                                                      img.dataset.fallbackStep = '2';
                                                      img.src = `https://drive.google.com/uc?export=view&id=${driveId}`;
                                                    } else {
                                                      img.style.display = 'none';
                                                      const fallbackEl = img.nextElementSibling as HTMLElement | null;
                                                      if (fallbackEl) fallbackEl.style.display = 'flex';
                                                    }
                                                  }}
                                                  className="w-full h-full object-cover"
                                                />
                                                <div style={{ display: 'none' }} className="w-full h-full items-center justify-center text-purple-400 bg-purple-50">
                                                  <Camera className="w-3.5 h-3.5" />
                                                </div>
                                              </div>
                                              <span className="text-[11px] font-bold text-purple-800 group-hover:underline">ดูรูป</span>
                                            </button>
                                          );
                                        })() : (
                                          <span className="text-[11px] text-slate-400 font-medium">-</span>
                                        )}
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>
                        {filteredFilmRecs.length > filmVisibleCount && (
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                            <button
                              type="button"
                              onClick={() => setFilmVisibleCount(c => c + 30)}
                              className="px-5 py-2.5 rounded-2xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black shadow-md transition"
                            >
                              แสดงเพิ่มอีก 30 รายการ (แสดง {Math.min(filmVisibleCount, filteredFilmRecs.length)} / {filteredFilmRecs.length})
                            </button>
                            <button
                              type="button"
                              onClick={() => setFilmVisibleCount(filteredFilmRecs.length)}
                              className="px-4 py-2.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-black shadow-xs transition"
                            >
                              แสดงทั้งหมด ({filteredFilmRecs.length})
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </section>
                );
              })()}
              </motion.div>
            </div>
          </motion.main>
        )}

        {/* =========================================================
            VIEW 3: PREDICTIVE DASHBOARD
           ========================================================= */}
        {currentView === 'dashboard' && (
          <motion.main
            key="view-dashboard"
            initial={{ opacity: 0, y: 14, scale: 0.992, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex-1 p-4 md:p-6 space-y-6"
          >
            {/* Dashboard Sub-Tab Switcher (3 Tabs: สถิติการบันทึกข้อมูล / สถานะเครื่องจักร & แนวโน้ม / รายงาน OEE) */}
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
                  dashSubTab === 'stats'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                    : 'text-slate-600 hover:bg-white/60'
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
                  dashSubTab === 'machine'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                    : 'text-slate-600 hover:bg-white/60'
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
                  dashSubTab === 'overall'
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md shadow-blue-500/25'
                    : 'text-slate-600 hover:bg-white/60'
                }`}
              >
                <Activity className="w-4 h-4 shrink-0" />
                <span className="truncate">รายงาน OEE</span>
              </button>
            </div>

            <motion.div
              key={`dash-sub-${dashSubTab}`}
              initial={{ opacity: 0, y: 10, filter: 'blur(4px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
            {dashSubTab === 'stats' && renderDataEntryStatsDashboard()}

            {dashSubTab === 'machine' && renderMachineTrendDashboard()}

            {dashSubTab === 'overall' && renderOeeReportDashboard()}
            </motion.div>

          </motion.main>
        )}

        {/* Mobile Bottom Tabbar */}
        <nav
          onMouseLeave={() => setMobileHoveredNav(null)}
          className="md:hidden fixed bottom-0 left-0 right-0 z-50 backdrop-blur-2xl border-t flex px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] justify-around items-center shadow-[0_-8px_32px_rgba(15,23,42,0.12)] bg-white/86 border-white/85 glass-sheen"
        >
          {[
            {
              key: 'form',
              label: 'ตรวจเช็ค',
              icon: <ClipboardEdit className={`w-6 h-6 transition-colors duration-300 ${mobileTargetNavKey === 'form' ? 'text-white' : 'text-blue-600'}`} />
            },
            {
              key: 'oee',
              label: 'บันทึก OEE',
              icon: <FileSpreadsheet className={`w-6 h-6 transition-colors duration-300 ${mobileTargetNavKey === 'oee' ? 'text-white' : 'text-emerald-600'}`} />
            },
            {
              key: 'film',
              label: 'ม้วนฟิล์ม',
              icon: (
                <svg className={`w-6 h-6 transition-colors duration-300 ${mobileTargetNavKey === 'film' ? 'text-white' : 'text-purple-600'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><line x1="12" y1="3" x2="12" y2="8.5"/>
                </svg>
              )
            },
            {
              key: 'dashboard',
              label: 'แดชบอร์ด',
              icon: <TrendingUp className={`w-6 h-6 transition-colors duration-300 ${mobileTargetNavKey === 'dashboard' ? 'text-white' : 'text-emerald-500'}`} />
            }
          ].map(item => {
            const isHighlighted = mobileTargetNavKey === item.key;
            return (
              <motion.button
                key={item.key}
                type="button"
                ref={el => { mobileNavBtnRefs.current[item.key] = el; }}
                onClick={() => {
                  setMobileHoveredNav(null);
                  setCurrentView(item.key as any);
                }}
                onMouseEnter={() => setMobileHoveredNav(item.key)}
                whileTap={{ scale: 0.92 }}
                className={`relative z-10 flex flex-col items-center justify-center gap-1 text-[10px] font-bold px-3.5 py-2 min-h-[44px] rounded-xl transition-colors duration-300 ${
                  isHighlighted ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <motion.span
                  animate={isHighlighted ? { scale: 1.18, y: -2, rotate: [0, -6, 4, 0] } : { scale: 1, y: 0, rotate: 0 }}
                  whileHover={{ scale: 1.16, y: -2 }}
                  transition={{
                    scale: { type: 'spring', stiffness: 420, damping: 18 },
                    y: { type: 'spring', stiffness: 420, damping: 18 },
                    rotate: { type: 'tween', duration: 0.4, ease: 'easeInOut' }
                  }}
                  className={`inline-flex items-center justify-center ${isHighlighted ? 'drop-shadow-[0_2px_8px_rgba(255,255,255,0.75)]' : ''}`}
                >
                  {item.icon}
                </motion.span>
                <span className="leading-none whitespace-nowrap">{item.label}</span>
              </motion.button>
            );
          })}
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 rounded-xl pointer-events-none transition-all duration-500 ease-out shadow-md z-0"
            style={{
              left: `${mobileNavIndicatorStyle.left}px`,
              width: `${mobileNavIndicatorStyle.width}px`,
              opacity: mobileNavIndicatorStyle.opacity,
              background: 'linear-gradient(to right, #3498db, #8e44ad)'
            }}
          />
        </nav>
      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 20, x: '-50%' }}
            animate={{ opacity: 1, y: 0, x: '-50%' }}
            exit={{ opacity: 0, y: 10, x: '-50%' }}
            className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 backdrop-blur-xl border px-5 py-2.5 rounded-full text-xs font-black shadow-2xl flex items-center gap-2 bg-slate-900 text-white border-blue-500 shadow-blue-500/20"
          >
            <Sparkles className="w-4 h-4 text-blue-400 animate-spin" /> {toastMsg}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Success Modal */}
      <AnimatePresence>
        {showModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="border rounded-3xl p-6 max-w-sm w-full text-center shadow-2xl space-y-3 bg-white border-slate-300 text-slate-900"
            >
              <div className="w-14 h-14 rounded-full bg-emerald-500/20 text-emerald-700 border border-emerald-500/40 flex items-center justify-center mx-auto text-xl shadow-lg shadow-emerald-500/25">
                <Check className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black font-display text-slate-900">บันทึกข้อมูลสำเร็จ</h3>
              <p className={`text-xs font-semibold ${textMuted}`}>{modalDesc}</p>
              <button
                onClick={() => setShowModal(false)}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-lg shadow-blue-500/25 hover:scale-[1.02] transition ring-2 ring-blue-400/50"
              >
                เรียบร้อย
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Film Roll Photo Preview Modal */}
      <AnimatePresence>
        {previewFilmPhoto && (
          <div
            onClick={() => setPreviewFilmPhoto(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl p-4 max-w-lg w-full shadow-2xl space-y-3 border border-slate-200"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-black text-slate-800 truncate">{previewFilmPhoto.title}</h4>
                <button
                  type="button"
                  onClick={() => setPreviewFilmPhoto(null)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black"
                >
                  ปิด ✕
                </button>
              </div>
              <div className="rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center max-h-[70vh]">
                <img
                  src={previewFilmPhoto.url}
                  alt="Film Roll Tag Preview"
                  referrerPolicy="no-referrer"
                  className="max-w-full max-h-[68vh] object-contain"
                />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>



      {/* Quarterly Archive Sheet Setup Modal */}
      <AnimatePresence>
        {showSealQuarterModal && (
          <div
            onClick={() => setShowSealQuarterModal(false)}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.92, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              className="border rounded-3xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl space-y-4 bg-white border-slate-200 text-slate-900 max-h-[88vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between border-b border-slate-200 pb-3 gap-2">
                <div>
                  <h3 className="text-base font-black font-display flex items-center gap-2 text-slate-900">
                    <Layers className="w-5 h-5 text-indigo-600" />
                    <span>จัดการชีตแยก 4 ไตรมาส / ปี (TPM_Logs)</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    แยกจัดเก็บข้อมูลออกเป็น 4 ชีตต่อปี เพื่อลดขนาดไฟล์และโหลดประวัติได้รวดเร็วตลอดปี
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSealQuarterModal(false)}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black"
                >
                  ปิด ✕
                </button>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-black text-slate-700">โครงสร้างชีตประจำปี</span>
                  <div className="flex items-center gap-1.5">
                    {[sealQuarterModalYear - 1, sealQuarterModalYear, sealQuarterModalYear + 1].map(y => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setSealQuarterModalYear(y)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-black transition ${
                          y === sealQuarterModalYear
                            ? 'bg-indigo-600 text-white shadow-xs'
                            : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {SEAL_QUARTERS.map((q, idx) => {
                    const sheetTab = getSealQuarterSheetName(sealQuarterModalYear, q);
                    const thaiMonths = ['ม.ค. – มี.ค.', 'เม.ย. – มิ.ย.', 'ก.ค. – ก.ย.', 'ต.ค. – ธ.ค.'][idx];
                    const autoDates = [`1/1/${sealQuarterModalYear}`, `1/4/${sealQuarterModalYear}`, `1/7/${sealQuarterModalYear}`, `1/10/${sealQuarterModalYear}`][idx];
                    return (
                      <div key={q} className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-black text-indigo-700 font-mono">{sheetTab}</div>
                          <div className="text-[11px] text-slate-500 font-semibold">ไตรมาส {idx + 1} ({thaiMonths}) • สร้างอัตโนมัติ {autoDates}</div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setShowSealQuarterModal(false);
                            handleSealQuarterFilterChange(String(sealQuarterModalYear), q);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[11px] font-black border border-indigo-200"
                        >
                          เปิดดู
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs">
                  <div className="font-black text-emerald-950">ซิงค์ Firebase → Google Sheet (~5–10 วินาที + เก็บตก 00:00 น.)</div>
                  <div className="text-[11px] font-semibold text-emerald-800">
                    รอส่งเข้า Sheet ตอนนี้: {[...records, ...sealTempRecords, ...filmRecords].filter((r: any) => r && r._docId && r.backedUpToSheet !== true).length} รายการ
                    {backupState?.lastBackupDate ? ` • รอบล่าสุด: ${backupState.lastBackupDate}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleManualBackupToSheets}
                  disabled={isBackingUpToSheet}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm disabled:opacity-60 transition shrink-0"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isBackingUpToSheet ? 'animate-spin' : ''}`} />
                  {isBackingUpToSheet ? 'กำลังสำรอง...' : 'Backup ลง Sheet ทันที'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRunSealQuarterlyArchive}
                  disabled={isArchivingSealSheets}
                  className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-2 shadow-sm disabled:opacity-60 transition"
                >
                  <RotateCw className={`w-4 h-4 ${isArchivingSealSheets ? 'animate-spin' : ''}`} />
                  {isArchivingSealSheets ? 'กำลังสั่ง Archive...' : 'สั่งสร้างชีต & Archive ทันที'}
                </button>
                <button
                  type="button"
                  onClick={handleCopySealAppsScript}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-2 shadow-sm transition"
                >
                  {copiedSealScript ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedSealScript ? 'คัดลอกโค้ดแล้ว ✔' : 'คัดลอกโค้ด Google Apps Script'}
                </button>
              </div>

              <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-3.5 text-xs text-slate-700 space-y-1.5">
                <div className="font-black text-blue-900">วิธีเปิดสร้างชีตอัตโนมัติทุกวันที่ 1/1, 1/4, 1/7, 1/10 (ทำครั้งเดียว):</div>
                <ol className="list-decimal list-inside space-y-1 text-[11px] font-semibold">
                  <li>เปิดไฟล์ Google Sheet (TPM_Logs) → เมนู <b>Extensions (ส่วนขยาย)</b> → <b>Apps Script</b></li>
                  <li>กดปุ่ม <b>คัดลอกโค้ด Google Apps Script</b> ด้านบน แล้ววางแทนที่โค้ดเดิมและกดบันทึก (Save)</li>
                  <li>เลือก <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono">archiveTPMLogsQuarterly</code> แล้วกด <b>Run</b> เพื่อแยกข้อมูลเดิมลงชีตไตรมาสทันที</li>
                  <li>เลือก <code className="bg-white px-1.5 py-0.5 rounded border border-blue-200 font-mono">setupQuarterlyTriggers</code> แล้วกด <b>Run</b> (และ Deploy Web App ใหม่) — ระบบจะสร้างชีตใหม่อัตโนมัติเวลา 00:00 น. ทุกวันที่ 1/1, 1/4, 1/7, 1/10 ของทุกปีครับ</li>
                </ol>
              </div>

              <details className="border border-slate-200 rounded-2xl bg-slate-900 text-slate-100 p-3">
                <summary className="cursor-pointer text-xs font-black text-slate-200 select-none">
                  ดูโค้ด Google Apps Script (TPM_Quarterly_Archive.gs)
                </summary>
                <pre className="mt-2 text-[11px] font-mono overflow-x-auto max-h-56 leading-relaxed text-emerald-300 whitespace-pre">
                  {sealAppsScriptCode || 'กำลังโหลดโค้ด Google Apps Script...'}
                </pre>
              </details>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Specs & Limits Settings Modal */}
      <AnimatePresence>
        {showSpecsModal && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.8, opacity: 0 }}
              className="border rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-4 bg-white border-slate-300 text-slate-900"
            >
              <div className="flex items-center justify-between border-b pb-3">
                <h3 className="text-base font-black font-display flex items-center gap-2 text-slate-900">
                  <Wrench className="w-5 h-5 text-blue-600" /> ตั้งค่าสเปคเครื่อง: {activeMachineObj.name}
                </h3>
                <button
                  type="button"
                  onClick={() => setShowSpecsModal(false)}
                  className="text-slate-400 hover:text-slate-700 font-black text-base"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-4 max-h-[60vh] overflow-y-auto pr-1 text-xs">
                {/* Speed Specs */}
                <div className="bg-blue-50 p-3 rounded-2xl border border-blue-200 space-y-2">
                  <div className="font-black text-blue-900 font-display">🚀 ตั้งค่าความเร็ว (Speed bag/min)</div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Speed Std. (มาตรฐาน)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={customSpeedSpecs[selectedMachine]?.std ?? 34.67}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setCustomSpeedSpecs(prev => ({
                            ...prev,
                            [selectedMachine]: { ...(prev[selectedMachine] || { std: 34.67, set: 45.00 }), std: val }
                          }));
                        }}
                        className="w-full border rounded-lg p-2 font-mono font-bold bg-white"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Speed Set (ตั้งค่า)</label>
                      <input
                        type="number"
                        step="0.1"
                        value={customSpeedSpecs[selectedMachine]?.set ?? 45.00}
                        onChange={e => {
                          const val = parseFloat(e.target.value) || 0;
                          setCustomSpeedSpecs(prev => ({
                            ...prev,
                            [selectedMachine]: { ...(prev[selectedMachine] || { std: 34.67, set: 45.00 }), set: val }
                          }));
                        }}
                        className="w-full border rounded-lg p-2 font-mono font-bold bg-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Temp Limits */}
                <div className="bg-amber-50 p-3 rounded-2xl border border-amber-200 space-y-3">
                  <div className="font-black text-amber-900 font-display">🌡️ ตั้งค่าช่วงอุณหภูมิ (Min / Max °C)</div>
                  
                  <div className="space-y-2">
                    <div className="font-bold text-slate-800">ซีลหน้า / ซีลบน:</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-600 block">Min</span>
                        <input
                          type="number"
                          value={limits.tempFront[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempFront: [val, prev.tempFront[1]] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-600 block">Max</span>
                        <input
                          type="number"
                          value={limits.tempFront[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempFront: [prev.tempFront[0], val] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-slate-800">ซีลหลัง / ซีลล่าง:</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-600 block">Min</span>
                        <input
                          type="number"
                          value={limits.tempBack[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempBack: [val, prev.tempBack[1]] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-600 block">Max</span>
                        <input
                          type="number"
                          value={limits.tempBack[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempBack: [prev.tempBack[0], val] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <div className="font-bold text-slate-800">ซีลกลาง:</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-slate-600 block">Min</span>
                        <input
                          type="number"
                          value={limits.tempMid[0]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempMid: [val, prev.tempMid[1]] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-600 block">Max</span>
                        <input
                          type="number"
                          value={limits.tempMid[1]}
                          onChange={e => {
                            const val = parseFloat(e.target.value) || 0;
                            setLimits(prev => ({ ...prev, tempMid: [prev.tempMid[0], val] }));
                          }}
                          className="w-full border rounded-lg p-1.5 font-mono font-bold bg-white text-xs"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowSpecsModal(false);
                    showToast('บันทึกการตั้งค่าสเปคเครื่องเรียบร้อยแล้ว ✔');
                  }}
                  className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-black text-xs shadow-lg shadow-blue-500/25 transition"
                >
                  บันทึกการตั้งค่า
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
