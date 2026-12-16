import React from 'react';
import {
  Cpu,
  Layers,
  Zap,
  Activity,
  GaugeCircle,
  Box,
  Sparkles,
} from 'lucide-react';
import { Machine, InspectionRecord } from '../types';

export type MachineOption = Machine & { shortName?: string; icon: any; badgeColor: string };

export const MACHINES: MachineOption[] = [
  { id: 1, name: 'เครื่องบรรจุ 1Kg No.1', color: '#ef4444', icon: Cpu, badgeColor: 'bg-red-50 text-red-600 border-red-200' },
  { id: 2, name: 'เครื่องบรรจุ 1Kg No.2', color: '#f59e0b', icon: Layers, badgeColor: 'bg-amber-50 text-amber-600 border-amber-200' },
  { id: 3, name: 'เครื่องบรรจุ 1Kg No.3', color: '#eab308', icon: Zap, badgeColor: 'bg-yellow-50 text-yellow-600 border-yellow-200' },
  { id: 4, name: 'เครื่องบรรจุ 1Kg No.4', color: '#10b981', icon: Activity, badgeColor: 'bg-emerald-50 text-emerald-600 border-emerald-200' },
  { id: 5, name: 'เครื่องบรรจุ 1Kg No.5', color: '#3b82f6', icon: GaugeCircle, badgeColor: 'bg-blue-50 text-blue-600 border-blue-200' },
  { id: 6, name: 'เครื่องบรรจุ 1Kg No.6', color: '#8b5cf6', icon: Box, badgeColor: 'bg-purple-50 text-purple-600 border-purple-200' },
  { id: 7, name: 'เครื่องบรรจุ 1Kg No.7', color: '#ec4899', icon: Sparkles, badgeColor: 'bg-pink-50 text-pink-600 border-pink-200' },
];

export const DEMER_MACHINES: MachineOption[] = [
  { id: 3, name: 'เครื่องบรรจุ 1Kg Demer', shortName: 'Demer', color: '#eab308', icon: Zap, badgeColor: 'bg-yellow-50 text-yellow-600 border-yellow-200' },
];

export const getMachineShortLabel = (machine: { id: number; shortName?: string }): string =>
  machine.shortName || `No.${machine.id}`;

export const isDemerMachineName = (name?: string | null): boolean =>
  Boolean(name && /demer/i.test(String(name).trim()));

export const isSameMachineName = (a?: string | null, b?: string | null): boolean => {
  if (!a || !b) return false;
  if (a === b) return true;
  const normalize = (s: string) => {
    const trimmed = s.trim();
    if (trimmed === 'Demer') {
      return 'เครื่องบรรจุ 1Kg Demer';
    }
    return trimmed;
  };
  return normalize(a) === normalize(b);
};

export const MACHINE_DEFAULTS: Record<number, any> = {
  1: {
    group1: { tempFront: [175, 210], tempBack: [175, 210], tempMid: [175, 210], timeFrontBack: null, timeMid: null },
    group2: { tempFront: [170, 190], tempBack: [170, 190], tempMid: [170, 185], timeFrontBack: null, timeMid: null },
  },
  2: { tempFront: [175, 210], tempBack: [175, 210], tempMid: [175, 210], timeFrontBack: null, timeMid: null },
  3: { tempFront: [175, 190], tempBack: [175, 190], tempMid: [165, 185], timeFrontBack: [80, 350], timeMid: [120, 320] },
  4: { tempFront: [170, 185], tempBack: [170, 185], tempMid: [170, 185], timeFrontBack: [150, 1300], timeMid: [150, 900] },
  5: { tempFront: [160, 180], tempBack: [160, 180], tempMid: [165, 175], timeFrontBack: [150, 1300], timeMid: [150, 900] },
  6: { tempFront: [160, 180], tempBack: [160, 180], tempMid: [165, 175], timeFrontBack: [250, 1120], timeMid: [300, 1080] },
  7: { tempFront: [145, 170], tempBack: [145, 170], tempMid: [150, 175], timeFrontBack: [220, 1200], timeMid: [220, 1100] },
};

export const MACHINE_SPEED_SPECS: Record<number, { std: number; set: number }> = {
  1: { std: 50.00, set: 50.00 },
  2: { std: 50.00, set: 50.00 },
  3: { std: 30.00, set: 25.00 },
  4: { std: 30.00, set: 25.00 },
  5: { std: 30.00, set: 25.00 },
  6: { std: 30.00, set: 25.00 },
  7: { std: 30.00, set: 25.00 },
};

export type InspectorOption = {
  name: string;
  emoji: string;
  color: string;
  badge: string;
};

export const INSPECTORS: InspectorOption[] = [
  { name: 'นายอนิวัฒน์ ทองลาด', emoji: '👨‍💻', color: '#ef4444', badge: 'bg-red-50 text-red-700 border-red-200' },
  { name: 'นายประจักร์ น้อยมูล', emoji: '🦸‍♂️', color: '#f59e0b', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
  { name: 'นายภานุพงค์ นามวิเศษ', emoji: '🧙‍♂️', color: '#10b981', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { name: 'นายวัชรากร ขวัญเฉลิม', emoji: '🥷', color: '#8b5cf6', badge: 'bg-purple-50 text-purple-700 border-purple-200' },
  { name: 'นายพิษณุ พูนโพค', emoji: '🤖', color: '#3b82f6', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { name: 'นายมงคล ติวสร้อย', emoji: '🐯', color: '#ec4899', badge: 'bg-pink-50 text-pink-700 border-pink-200' },
  { name: 'นายอำนาจ ทิพย์โพธิ์ศรี', emoji: '🦊', color: '#f97316', badge: 'bg-orange-50 text-orange-700 border-orange-200' },
  { name: 'นายอดิศักดิ์ มณีจันทร์', emoji: '🦁', color: '#eab308', badge: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
  { name: 'นายวีระพล จิตรเจริญ', emoji: '🚀', color: '#6366f1', badge: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
];

export const DEMER_INSPECTORS: InspectorOption[] = [
  { name: 'นายกิตติพงษ์ บุญชุบ', emoji: '👨‍🔧', color: '#2563eb', badge: 'bg-blue-50 text-blue-700 border-blue-200' },
  { name: 'นายกิตติภัส สีสังชุม', emoji: '👷‍♂️', color: '#10b981', badge: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  { name: 'นายปริวัฒน์ ทองมูล', emoji: '🛠️', color: '#f59e0b', badge: 'bg-amber-50 text-amber-700 border-amber-200' },
];

export const FILTER_YEARS = Array.from({ length: 11 }, (_, i) => 2026 + i);

export const pad = (n: number) => String(n).padStart(2, '0');
export const stripCommas = (val: string) => val.replace(/,/g, '');

export const parseFormattedNumber = (val: string): number => {
  const clean = stripCommas(val).trim();
  if (!clean) return NaN;
  return parseFloat(clean);
};

export const formatNumberInput = (raw: string): string => {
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

export const formatNumValue = (num: number, maxDecimals = 2): string => {
  if (!isFinite(num)) return '';
  const factor = Math.pow(10, maxDecimals);
  const rounded = Math.round(num * factor) / factor;
  return rounded.toLocaleString('en-US', { maximumFractionDigits: maxDecimals });
};

export const getDefaultShiftTypeByDate = (date?: Date | string): '8h' | '12h' => {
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
  return day >= 1 && day <= 4 ? '8h' : '12h';
};

export const matchesDateFilter = (recDateStr: string, filterDateStr: string) => {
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

export const formatDDMMYYYY = (dtStr?: string) => {
  if (!dtStr) return '-';
  const d = new Date(dtStr);
  if (isNaN(d.getTime())) return dtStr;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

const isChecklistPass = (val?: string | null) => val === 'pass' || val === 'ผ่าน';
const isChecklistFail = (val?: string | null) => val === 'fail' || val === 'ไม่ผ่าน';

export const recordOk = (r: InspectionRecord) => {
  return (
    r.tfStatus !== 'fail' &&
    r.tbStatus !== 'fail' &&
    r.tmStatus !== 'fail' &&
    r.timeFbStatus !== 'fail' &&
    r.timeMStatus !== 'fail' &&
    isChecklistPass(r.lot) &&
    isChecklistPass(r.teflon) &&
    isChecklistPass(r.packSealTop) &&
    isChecklistPass(r.packSealMid) &&
    isChecklistPass(r.packSealBot) &&
    isChecklistPass(r.hole)
  );
};

const formatSpecFailDetail = (
  val: number | string | null | undefined,
  min: number | null | undefined,
  max: number | null | undefined,
  unit: string
): string => {
  const numVal = val !== null && val !== undefined && String(val).trim() !== '' ? Number(val) : NaN;
  const hasMin = typeof min === 'number' && !isNaN(min);
  const hasMax = typeof max === 'number' && !isNaN(max);
  let dir = 'นอกเกณฑ์';
  if (!isNaN(numVal)) {
    if (hasMin && numVal < min) dir = 'ต่ำกว่าเกณฑ์';
    else if (hasMax && numVal > max) dir = 'สูงกว่าเกณฑ์';
  }
  const rangeStr =
    hasMin && hasMax
      ? `${min}–${max} ${unit}`
      : hasMin
        ? `≥ ${min} ${unit}`
        : hasMax
          ? `≤ ${max} ${unit}`
          : 'มาตรฐาน';
  const valStr = val !== null && val !== undefined && String(val).trim() !== '' ? `${val} ${unit}` : '-';
  return `${valStr} (${dir} ${rangeStr})`;
};

export const getRecordFailReasons = (r: InspectionRecord, machineId?: number): string[] => {
  const reasons: string[] = [];
  const isTopBot = typeof machineId === 'number' && machineId <= 2;

  if (r.tfStatus === 'fail') {
    reasons.push(
      `${isTopBot ? 'อุณหภูมิซีลบน' : 'อุณหภูมิซีลหน้า'}: ${formatSpecFailDetail(r.tempFront, r.tempFrontMin, r.tempFrontMax, '°C')}`
    );
  }
  if (r.tbStatus === 'fail') {
    reasons.push(
      `${isTopBot ? 'อุณหภูมิซีลล่าง' : 'อุณหภูมิซีลหลัง'}: ${formatSpecFailDetail(r.tempBack, r.tempBackMin, r.tempBackMax, '°C')}`
    );
  }
  if (r.tmStatus === 'fail') {
    reasons.push(
      `อุณหภูมิซีลกลาง: ${formatSpecFailDetail(r.tempMid, r.tempMidMin, r.tempMidMax, '°C')}`
    );
  }
  if (r.timeFbStatus === 'fail') {
    reasons.push(
      `เวลาซีลหน้า/หลัง: ${formatSpecFailDetail(r.timeFrontBack, r.timeFrontBackMin, r.timeFrontBackMax, 'ms')}`
    );
  }
  if (r.timeMStatus === 'fail') {
    reasons.push(
      `เวลาซีลกลาง: ${formatSpecFailDetail(r.timeMid, r.timeMidMin, r.timeMidMax, 'ms')}`
    );
  }

  const checklistChecks: Array<{ value?: string | null; label: string }> = [
    { value: r.lot, label: 'ตรวจ Lot' },
    { value: r.teflon, label: 'เปลี่ยนเทปล่อนตามรอบ' },
    { value: r.packSealTop, label: 'รอย Seal ถุงน้ำตาล (บน)' },
    { value: r.packSealMid, label: 'รอย Seal ถุงน้ำตาล (กลาง)' },
    { value: r.packSealBot, label: 'รอย Seal ถุงน้ำตาล (ล่าง)' },
    { value: r.hole, label: 'ตำแหน่งรูเข็ม' },
  ];

  for (const item of checklistChecks) {
    if (!isChecklistPass(item.value)) {
      reasons.push(isChecklistFail(item.value) ? `${item.label}: ไม่ผ่าน` : `${item.label}: ไม่มีข้อมูลผลตรวจ`);
    }
  }

  return reasons;
};

export const compressImageDataUrl = (dataUrl: string, maxDim = 1024, maxBytes = 750000): Promise<string> => {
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

export const renderPctBadge = (pct: number) => {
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
