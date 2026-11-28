import { InspectionRecord } from '../types';

export interface AiInsightResult {
  level: 'good' | 'warning' | 'critical';
  headline: string;
  summary: string;
  findings: string[];
  recommendations: string[];
  focusTarget: string;
}

export interface StatsSummaryPayload {
  filters: { year: string; date: string; machine: string };
  totalAllModules: number;
  todayAllModules: number;
  sealCount: number;
  sealPassRate: number;
  oeeCount: number;
  filmCount: number;
  filmPhotoPct: number;
  pendingSheetCount: number;
  operators: Array<{ name: string; seal: number; oee: number; film: number }>;
  machines: Array<{ name: string; seal: number; oee: number; film: number }>;
  recentDaily: Array<{ date: string; seal: number; oee: number; film: number }>;
}

export interface OeeRowPayload {
  name: string;
  oeePct: number;
  perfPct: number;
  mePct: number;
  qualityPct: number;
  speedAct: number;
  targetKg: number;
  actualKg: number;
  goodKg: number;
  rejectKg: number;
  bdMin: number;
  machines?: Array<{
    machine: string;
    oeePct: number;
    rejectKg: number;
    bdMin: number;
  }>;
}

export interface OeeSummaryPayload {
  filters: {
    date: string;
    shift: string;
    operator: string;
    machine: string;
    viewMode: string;
  };
  matchedRecords: number;
  rows: OeeRowPayload[];
}

const isRecordPassed = (r: InspectionRecord): boolean => {
  return (
    r.tfStatus !== 'fail' &&
    r.tbStatus !== 'fail' &&
    r.tmStatus !== 'fail' &&
    r.timeFbStatus !== 'fail' &&
    r.timeMStatus !== 'fail' &&
    (r.lot === 'pass' || r.lot === 'ผ่าน') &&
    r.teflon === 'pass' &&
    r.packSealTop === 'pass' &&
    r.packSealMid === 'pass' &&
    r.packSealBot === 'pass' &&
    r.hole === 'pass'
  );
};

export function analyzeStatsLocally(data: StatsSummaryPayload): AiInsightResult {
  const {
    filters,
    totalAllModules,
    todayAllModules,
    sealCount,
    sealPassRate,
    oeeCount,
    filmCount,
    filmPhotoPct,
    pendingSheetCount,
    operators,
    machines,
    recentDaily
  } = data;

  if (totalAllModules === 0) {
    return {
      level: 'warning',
      headline: 'ยังไม่พบข้อมูลการบันทึกในเงื่อนไขที่เลือก',
      summary: `ไม่พบรายการบันทึกในระบบ (ตัวกรอง: ปี ${filters.year}, วันที่ ${filters.date}, เครื่อง ${filters.machine}) แนะนำให้ล้างตัวกรองหรือดึงข้อมูลล่าสุดจาก Google Sheet`,
      findings: [
        'ยอดรวมทั้ง 3 ระบบ (Seal Temp / OEE / ม้วนฟิล์ม) เท่ากับ 0 รายการภายใต้ตัวกรองปัจจุบัน',
        pendingSheetCount > 0
          ? `มีรายการรอซิงค์เข้า Google Sheet ค้างอยู่ ${pendingSheetCount} รายการในเครื่อง`
          : 'สถานะการซิงค์ค้างส่ง Sheet อยู่ที่ 0 รายการ'
      ],
      recommendations: [
        'กดปุ่ม "ล้างตัวกรองทั้งหมด" เพื่อดูสถิติรวมย้อนหลังทุกวันและทุกเครื่องจักร',
        'กดปุ่ม "อัปเดตข้อมูลล่าสุด" เพื่อดึงฐานข้อมูลล่าสุดจาก Google Sheet เข้ามาวิเคราะห์',
        'ตรวจสอบให้พนักงานบันทึกข้อมูล Seal Temp และ OEE ประจำกะอย่างสม่ำเสมอ'
      ],
      focusTarget: 'ล้างตัวกรอง / ซิงค์ข้อมูล Sheet'
    };
  }

  const machineTotals = machines.map(m => ({ ...m, total: m.seal + m.oee + m.film }));
  const zeroMachines = machineTotals.filter(m => m.total === 0);
  const sortedMachines = [...machineTotals].sort((a, b) => b.total - a.total);
  const topMachine = sortedMachines[0];
  const lowMachine = sortedMachines[sortedMachines.length - 1];

  const opTotals = operators.map(o => ({ ...o, total: o.seal + o.oee + o.film }));
  const activeOps = opTotals.filter(o => o.total > 0).sort((a, b) => b.total - a.total);
  const inactiveOps = opTotals.filter(o => o.total === 0);
  const topOp = activeOps[0];

  const dailyTotals = recentDaily.map(d => ({
    date: d.date,
    total: d.seal + d.oee + d.film
  }));
  const latestDay = dailyTotals[0];
  const avgDaily =
    dailyTotals.length > 0
      ? dailyTotals.reduce((acc, d) => acc + d.total, 0) / dailyTotals.length
      : 0;

  let level: 'good' | 'warning' | 'critical' = 'good';
  if (sealPassRate < 80 || pendingSheetCount >= 20 || (sealCount > 0 && oeeCount === 0 && totalAllModules >= 10)) {
    level = 'critical';
  } else if (
    sealPassRate < 95 ||
    pendingSheetCount > 0 ||
    (filmCount > 0 && filmPhotoPct < 85) ||
    (filters.machine === 'all' && zeroMachines.length > 0)
  ) {
    level = 'warning';
  }

  const findings: string[] = [];
  findings.push(
    `มียอดบันทึกรวม ${totalAllModules.toLocaleString()} รายการ (Seal Temp ${sealCount.toLocaleString()} | OEE ${oeeCount.toLocaleString()} | ม้วนฟิล์ม ${filmCount.toLocaleString()}) โดยวันนี้บันทึกแล้ว ${todayAllModules} รายการ`
  );

  if (sealCount > 0) {
    findings.push(
      `อัตราผ่านเกณฑ์ตรวจเช็ค Seal Temp อยู่ที่ ${sealPassRate}% ${
        sealPassRate >= 95
          ? '(อยู่ในเกณฑ์มาตรฐานดีเยี่ยม)'
          : sealPassRate >= 85
          ? '(ต่ำกว่าเป้าหมาย 95% เล็กน้อย ควรติดตามจุดที่ไม่ผ่าน)'
          : '(ต่ำกว่าเกณฑ์ปลอดภัย ต้องตรวจสอบคุณภาพซีลและอุณหภูมิด่วน)'
      }`
    );
  }

  if (filmCount > 0) {
    findings.push(
      `ความครบถ้วนการแนบรูปป้าย Tag ม้วนฟิล์มอยู่ที่ ${filmPhotoPct}% (${Math.round((filmPhotoPct / 100) * filmCount)}/${filmCount} รายการ)${
        filmPhotoPct < 85 ? ' — ยังขาดหลักฐานภาพถ่ายในบางรายการ' : ' — ครบถ้วนตรวจสอบย้อนกลับได้'
      }`
    );
  } else {
    findings.push('ยังไม่พบรายการบันทึกเปลี่ยนม้วนฟิล์มในช่วงตัวกรองที่เลือก');
  }

  if (filters.machine === 'all' && machineTotals.length > 0) {
    if (zeroMachines.length > 0) {
      findings.push(
        `เครื่องจักรที่ยังไม่มีบันทึกเลย: ${zeroMachines.map(m => m.name.replace('เครื่องบรรจุ 1Kg ', '')).join(', ')} ขณะที่ ${topMachine?.name} มีบันทึกสูงสุด ${topMachine?.total.toLocaleString()} รายการ`
      );
    } else if (topMachine && lowMachine && topMachine.name !== lowMachine.name) {
      findings.push(
        `เครื่องที่มีบันทึกสูงสุดคือ ${topMachine.name} (${topMachine.total.toLocaleString()} รายการ) และต่ำสุดคือ ${lowMachine.name} (${lowMachine.total.toLocaleString()} รายการ)`
      );
    }
  }

  if (latestDay && dailyTotals.length >= 2) {
    const diffPct = avgDaily > 0 ? Math.round(((latestDay.total - avgDaily) / avgDaily) * 100) : 0;
    findings.push(
      `ปริมาณบันทึกล่าสุด (${latestDay.date}) อยู่ที่ ${latestDay.total} รายการ เทียบค่าเฉลี่ย ${avgDaily.toFixed(1)} รายการ/วัน (${diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`})`
    );
  }

  if (topOp) {
    findings.push(
      `ผู้บันทึกสม่ำเสมอสูงสุด: ${topOp.name} (${topOp.total.toLocaleString()} รายการ) | ผู้ปฏิบัติงานที่ยังไม่มียอดในช่วงนี้: ${inactiveOps.length} คน`
    );
  }

  const recommendations: string[] = [];
  if (pendingSheetCount > 0) {
    recommendations.push(
      `มีรายการรอซิงค์ Google Sheet ${pendingSheetCount} รายการ แนะนำให้กด "อัปเดตข้อมูลล่าสุด" หรือส่งข้อมูลสำรองเมื่อเชื่อมต่ออินเทอร์เน็ตเสถียร`
    );
  } else {
    recommendations.push('ข้อมูลทั้งหมดซิงค์กับ Google Sheet ครบถ้วนแล้ว รักษาวินัยการบันทึกและตรวจสอบย้อนหลังต่อเนื่อง');
  }

  if (sealPassRate < 95 && sealCount > 0) {
    recommendations.push(
      `เจาะดูรายการ Seal Temp ที่ไม่ผ่าน (${100 - sealPassRate}%) ในแท็บ "ประวัติ Seal Temp" เพื่อปรับค่าฮีตเตอร์และเทปล่อนก่อนส่งผลต่อ Reject`
    );
  }

  if (filmCount > 0 && filmPhotoPct < 85) {
    recommendations.push('กำชับผู้ปฏิบัติงานถ่ายภาพป้าย Tag ม้วนฟิล์มทุกครั้งที่เปลี่ยนม้วน เพื่อป้องกันปัญหาตรวจสอบ Lot ย้อนหลัง');
  }

  if (filters.machine === 'all' && zeroMachines.length > 0) {
    recommendations.push(
      `ตรวจสอบสถานะเครื่อง ${zeroMachines.map(m => m.name.replace('เครื่องบรรจุ 1Kg ', '')).join(', ')} ว่าหยุดซ่อมบำรุงหรือยังไม่ได้บันทึกข้อมูลเข้าระบบ`
    );
  }

  if (oeeCount === 0 && sealCount > 0) {
    recommendations.push('ยังไม่มีข้อมูล OEE ในช่วงที่เลือก แนะนำให้บันทึกผลผลิต Actual/Good/Reject ประจำกะในแท็บ "บันทึก OEE"');
  }

  let focusTarget = 'ภาพรวมการบันทึกข้อมูลปกติ';
  if (pendingSheetCount > 0) {
    focusTarget = `ซิงค์ข้อมูลค้างส่ง (${pendingSheetCount} รายการ)`;
  } else if (sealPassRate < 90 && sealCount > 0) {
    focusTarget = `คุณภาพ Seal Temp ผ่าน ${sealPassRate}%`;
  } else if (filters.machine === 'all' && zeroMachines.length > 0) {
    focusTarget = `${zeroMachines[0].name} (0 รายการ)`;
  } else if (filmCount > 0 && filmPhotoPct < 85) {
    focusTarget = `ความครบถ้วนรูป Tag (${filmPhotoPct}%)`;
  } else if (lowMachine && lowMachine.total < (topMachine?.total || 0) * 0.4) {
    focusTarget = `${lowMachine.name} (บันทึกน้อย)`;
  }

  const headline =
    level === 'critical'
      ? 'ตรวจพบจุดเสี่ยงด้านคุณภาพหรือความครบถ้วนของข้อมูล'
      : level === 'warning'
      ? 'ภาพรวมการบันทึกข้อมูลอยู่ในเกณฑ์ดี แต่มีบางจุดควรติดตามเพิ่ม'
      : 'วินัยการบันทึกข้อมูลและคุณภาพภาพรวมอยู่ในเกณฑ์ดีเยี่ยม';

  const summary = `วิเคราะห์ข้อมูลในเครื่องทันทีจาก ${totalAllModules.toLocaleString()} รายการ (Seal Temp ผ่าน ${sealPassRate}%, รูป Tag ฟิล์ม ${filmPhotoPct}%, ค้างซิงค์ ${pendingSheetCount} รายการ)${
    todayAllModules > 0 ? ` โดยวันนี้มีรายการใหม่เข้ามาแล้ว ${todayAllModules} รายการ` : ''
  }`;

  return {
    level,
    headline,
    summary,
    findings: findings.slice(0, 4),
    recommendations: recommendations.slice(0, 3),
    focusTarget
  };
}

export function analyzeOeeLocally(data: OeeSummaryPayload): AiInsightResult {
  const { filters, matchedRecords, rows } = data;

  if (!rows || rows.length === 0) {
    return {
      level: 'warning',
      headline: 'ไม่พบข้อมูล OEE สำหรับการวิเคราะห์ในตัวกรองปัจจุบัน',
      summary: `ไม่พบข้อมูลการเดินเครื่องในเงื่อนไข วันที่: ${filters.date}, กะ: ${filters.shift}, เครื่อง: ${filters.machine} กรุณาเลือกวันที่มีการผลิตหรือกด "All" เพื่อดูภาพรวม`,
      findings: [
        `จำนวนรายการที่ตรงกับตัวกรอง: ${matchedRecords} รายการ`,
        'ยังไม่สามารถคำนวณค่า Availability (ME%), Performance (Perf%) และ Quality% ได้'
      ],
      recommendations: [
        'กดปุ่ม "All" ที่ช่อง DayStart หรือ "ล้างตัวกรอง" เพื่อแสดงข้อมูลย้อนหลังทั้งหมด',
        'กดปุ่ม "ดึงข้อมูลจาก Sheet" หากเพิ่งมีการบันทึก OEE จากเครื่องอื่น',
        'บันทึกข้อมูล Target / Actual / Reject / Breakdown ประจำกะในหน้า "บันทึก OEE"'
      ],
      focusTarget: 'เลือกช่วงวันหรือซิงค์ OEE_logs'
    };
  }

  const totalTarget = rows.reduce((s, r) => s + (r.targetKg || 0), 0);
  const totalActual = rows.reduce((s, r) => s + (r.actualKg || 0), 0);
  const totalGood = rows.reduce((s, r) => s + (r.goodKg || 0), 0);
  const totalReject = rows.reduce((s, r) => s + (r.rejectKg || 0), 0);
  const totalBd = rows.reduce((s, r) => s + (r.bdMin || 0), 0);

  const avgOee = rows.reduce((s, r) => s + (r.oeePct || 0), 0) / rows.length;
  const avgPerf = rows.reduce((s, r) => s + (r.perfPct || 0), 0) / rows.length;
  const avgMe = rows.reduce((s, r) => s + (r.mePct || 0), 0) / rows.length;
  const avgQuality = rows.reduce((s, r) => s + (r.qualityPct || 0), 0) / rows.length;

  const sortedByOee = [...rows].sort((a, b) => a.oeePct - b.oeePct);
  const worstRow = sortedByOee[0];
  const bestRow = sortedByOee[sortedByOee.length - 1];
  const maxBdRow = [...rows].sort((a, b) => b.bdMin - a.bdMin)[0];
  const maxRejectRow = [...rows].sort((a, b) => b.rejectKg - a.rejectKg)[0];

  const subMachines = rows.flatMap(r =>
    (r.machines || []).map(m => ({ parent: r.name, ...m }))
  );
  const worstSubMachine = [...subMachines].sort((a, b) => a.oeePct - b.oeePct)[0];

  const pillars = [
    { key: 'ME%', label: 'Availability / เวลาเดินเครื่อง (ME%)', val: avgMe, target: 90 },
    { key: 'Perf%', label: 'Performance / ความเร็วบรรจุ (Perf%)', val: avgPerf, target: 85 },
    { key: 'Quality%', label: 'Quality / อัตราของดี (Quality%)', val: avgQuality, target: 98 }
  ];
  const weakestPillar = [...pillars].sort((a, b) => (a.val / a.target) - (b.val / b.target))[0];

  let level: 'good' | 'warning' | 'critical' = 'good';
  if (avgOee < 65 || worstRow.oeePct < 55 || totalBd >= 120 || avgQuality < 95) {
    level = 'critical';
  } else if (avgOee < 80 || totalBd > 30 || totalReject > 50 || avgPerf < 85) {
    level = 'warning';
  }

  const targetAchievePct = totalTarget > 0 ? Math.round((totalGood / totalTarget) * 100) : 0;

  const findings: string[] = [
    `ค่าเฉลี่ย OEE รวมอยู่ที่ ${avgOee.toFixed(1)}% (ME ${avgMe.toFixed(1)}% × Perf ${avgPerf.toFixed(1)}% × Quality ${avgQuality.toFixed(1)}%) จาก ${rows.length} รายการหลัก (${matchedRecords} เรคคอร์ด)`,
    `ยอดผลิตดีรวม ${totalGood.toLocaleString()} kg จากเป้าหมาย ${totalTarget.toLocaleString()} kg (${targetAchievePct}%) และมีของเสีย Reject รวม ${totalReject.toLocaleString()} kg`,
    `คอขวดหลักอยู่ที่ ${weakestPillar.label} ค่าเฉลี่ย ${weakestPillar.val.toFixed(1)}% (เกณฑ์เป้าหมาย ≥ ${weakestPillar.target}%)`
  ];

  if (maxBdRow && maxBdRow.bdMin > 0) {
    findings.push(
      `เวลาเครื่องจักรหยุดซ่อม (Breakdown) รวม ${totalBd.toLocaleString()} นาที โดยสูงสุดอยู่ที่ ${maxBdRow.name} (${maxBdRow.bdMin.toLocaleString()} นาที)`
    );
  } else if (maxRejectRow && maxRejectRow.rejectKg > 0) {
    findings.push(
      `ของเสีย (Reject) สูงสุดอยู่ที่ ${maxRejectRow.name} (${maxRejectRow.rejectKg.toLocaleString()} kg)`
    );
  } else if (rows.length > 1) {
    findings.push(
      `ผลงานเด่นสุด: ${bestRow.name} (OEE ${bestRow.oeePct.toFixed(1)}%) | ต่ำสุด: ${worstRow.name} (OEE ${worstRow.oeePct.toFixed(1)}%)`
    );
  }

  const recommendations: string[] = [];
  if (weakestPillar.key === 'ME%' || totalBd > 30) {
    recommendations.push(
      `ลดเวลาหยุดเครื่อง (BD ${totalBd} นาที) โดยเข้าทำ PM ล่วงหน้าและเตรียมอะไหล่สิ้นเปลืองที่ ${maxBdRow?.name || worstRow.name} ก่อนเริ่มกะ`
    );
  }
  if (weakestPillar.key === 'Perf%' || avgPerf < 85) {
    recommendations.push(
      `ปรับจูนความเร็วเดินเครื่องของ ${worstRow.name} (Perf ${worstRow.perfPct.toFixed(1)}%, Speed Act. ${worstRow.speedAct.toFixed(1)}) ให้เข้าใกล้ Speed Set มาตรฐานมากขึ้น`
    );
  }
  if (totalReject > 0 || avgQuality < 98) {
    recommendations.push(
      `ลดของเสีย Reject (รวม ${totalReject.toLocaleString()} kg โดยเฉพาะที่ ${maxRejectRow?.name || worstRow.name}) ด้วยการเช็ครอยซีล น้ำหนักซอง และความตึงม้วนฟิล์ม`
    );
  }
  if (recommendations.length < 2) {
    recommendations.push(
      `รักษามาตรฐานการเดินเครื่องของ ${bestRow.name} (OEE ${bestRow.oeePct.toFixed(1)}%) และขยายผลวิธีการปรับตั้งค่าให้เครื่องอื่น`
    );
  }

  const focusTarget =
    worstSubMachine && worstSubMachine.oeePct < worstRow.oeePct + 2
      ? `${worstSubMachine.machine} (${worstSubMachine.parent} • OEE ${worstSubMachine.oeePct.toFixed(1)}%)`
      : `${worstRow.name} (OEE ${worstRow.oeePct.toFixed(1)}% • BD ${worstRow.bdMin}น.)`;

  const headline =
    level === 'critical'
      ? `เตือนวิกฤต OEE เฉลี่ย ${avgOee.toFixed(1)}% — ต้องเร่งแก้ไขคอขวดทันที`
      : level === 'warning'
      ? `OEE เฉลี่ย ${avgOee.toFixed(1)}% — พบโอกาสปรับปรุงด้าน ${weakestPillar.key}`
      : `ประสิทธิภาพ OEE โดยรวมยอดเยี่ยม (${avgOee.toFixed(1)}%)`;

  const summary = `ประมวลผล OEE บนเครื่องทันทีจาก ${matchedRecords} รายการ: ได้สินค้าดี ${totalGood.toLocaleString()} kg (${targetAchievePct}% ของเป้า ${totalTarget.toLocaleString()} kg) ของเสีย ${totalReject.toLocaleString()} kg และเวลาหยุดเครื่องรวม ${totalBd.toLocaleString()} นาที`;

  return {
    level,
    headline,
    summary,
    findings: findings.slice(0, 4),
    recommendations: recommendations.slice(0, 3),
    focusTarget
  };
}

export function analyzeMachineLocally(
  machineName: string,
  machineRecords: InspectionRecord[],
  speedSpec?: { std: number; set: number }
): AiInsightResult {
  if (!machineRecords || machineRecords.length === 0) {
    return {
      level: 'warning',
      headline: `ยังไม่มีประวัติการตรวจเช็คของ ${machineName}`,
      summary: `ไม่พบข้อมูล Seal Temp ของ ${machineName} ในระบบ จึงยังไม่สามารถประเมินแนวโน้มความร้อนและความเสี่ยงชิ้นส่วนสึกหรอได้`,
      findings: [
        'จำนวนรายการบันทึก Seal Temp ของเครื่องนี้ = 0 รายการ',
        speedSpec
          ? `ค่าสเปคความเร็วอ้างอิง: Speed Std. ${speedSpec.std} / Set ${speedSpec.set} bag/min`
          : 'ยังไม่ได้เปรียบเทียบค่าความเร็วกับสเปคมาตรฐาน'
      ],
      recommendations: [
        'เริ่มบันทึกข้อมูล Seal Temp และ Checklist คุณภาพซองในหน้า "บันทึก Seal Temp"',
        'กดปุ่ม "ดึงข้อมูลจาก Sheet" เพื่อซิงค์ประวัติย้อนหลังของเครื่องนี้',
        'ตรวจสอบความพร้อมของฮีตเตอร์และแผ่นเทปล่อนก่อนเริ่มเดินเครื่อง'
      ],
      focusTarget: `${machineName} (รอข้อมูลแรก)`
    };
  }

  const recent = machineRecords.slice(0, 25);
  const total = recent.length;
  const passCount = recent.filter(isRecordPassed).length;
  const failCount = total - passCount;
  const passRate = Math.round((passCount / total) * 100);
  const recent5 = recent.slice(0, 5);
  const recent5Fail = recent5.filter(isRecordPassed).length === 5 ? 0 : recent5.filter(r => !isRecordPassed(r)).length;

  const avg = (nums: number[]) => (nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null);

  const frontTemps = recent.map(r => r.tempFront).filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const backTemps = recent.map(r => r.tempBack).filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const midTemps = recent.map(r => r.tempMid).filter((v): v is number => typeof v === 'number' && !isNaN(v));
  const speeds = recent.map(r => r.speed).filter((v): v is number => typeof v === 'number' && !isNaN(v) && v > 0);

  const avgFront = avg(frontTemps);
  const avgBack = avg(backTemps);
  const avgMid = avg(midTemps);
  const avgSpeed = avg(speeds);

  const tfFail = recent.filter(r => r.tfStatus === 'fail').length;
  const tbFail = recent.filter(r => r.tbStatus === 'fail').length;
  const tmFail = recent.filter(r => r.tmStatus === 'fail').length;
  const timeFail = recent.filter(r => r.timeFbStatus === 'fail' || r.timeMStatus === 'fail').length;

  const teflonFail = recent.filter(r => r.teflon === 'fail').length;
  const sealTopFail = recent.filter(r => r.packSealTop === 'fail').length;
  const sealMidFail = recent.filter(r => r.packSealMid === 'fail').length;
  const sealBotFail = recent.filter(r => r.packSealBot === 'fail').length;
  const holeFail = recent.filter(r => r.hole === 'fail').length;
  const lotFail = recent.filter(r => r.lot !== 'pass' && r.lot !== 'ผ่าน').length;

  const frontSpread =
    frontTemps.length >= 2 ? Math.max(...frontTemps) - Math.min(...frontTemps) : 0;
  const backSpread =
    backTemps.length >= 2 ? Math.max(...backTemps) - Math.min(...backTemps) : 0;

  let level: 'good' | 'warning' | 'critical' = 'good';
  if (recent5Fail >= 2 || passRate < 75 || tfFail + tbFail + tmFail >= 3 || holeFail >= 2) {
    level = 'critical';
  } else if (
    recent5Fail === 1 ||
    failCount > 0 ||
    (speedSpec && avgSpeed !== null && avgSpeed < speedSpec.set * 0.85) ||
    frontSpread > 25 ||
    backSpread > 25
  ) {
    level = 'warning';
  }

  const findings: string[] = [
    `วิเคราะห์ ${total} รอบตรวจล่าสุดของ ${machineName}: ผ่านเกณฑ์ ${passCount}/${total} รอบ (${passRate}%) และพบไม่ผ่านใน 5 รอบล่าสุด ${recent5Fail} ครั้ง`,
    `อุณหภูมิเฉลี่ย — ซีลหน้า/บน: ${avgFront !== null ? `${avgFront.toFixed(1)}°C` : '-'}, ซีลหลัง/ล่าง: ${avgBack !== null ? `${avgBack.toFixed(1)}°C` : '-'}, ซีลกลาง: ${avgMid !== null ? `${avgMid.toFixed(1)}°C` : '-'}`
  ];

  if (avgSpeed !== null) {
    const targetSpeed = speedSpec?.set || 45;
    const speedRatio = Math.round((avgSpeed / targetSpeed) * 100);
    findings.push(
      `ความเร็วบรรจุเฉลี่ย ${avgSpeed.toFixed(1)} bag/min (เทียบ Speed Set ${targetSpeed} = ${speedRatio}%)${
        speedRatio < 85 ? ' — ความเร็วต่ำกว่าค่าตั้งมาตรฐาน' : ' — เดินเครื่องใกล้เคียงสเปค'
      }`
    );
  }

  const issueTags: string[] = [];
  if (tfFail > 0) issueTags.push(`อุณหภูมิซีลหน้าหลุดสเปค ${tfFail} ครั้ง`);
  if (tbFail > 0) issueTags.push(`อุณหภูมิซีลหลังหลุดสเปค ${tbFail} ครั้ง`);
  if (tmFail > 0) issueTags.push(`อุณหภูมิซีลกลางหลุดสเปค ${tmFail} ครั้ง`);
  if (timeFail > 0) issueTags.push(`Time ซีลผิดสเปค ${timeFail} ครั้ง`);
  if (teflonFail > 0) issueTags.push(`เทปล่อนไม่ผ่าน ${teflonFail} ครั้ง`);
  if (sealTopFail + sealMidFail + sealBotFail > 0) {
    issueTags.push(`รอยซีลไม่สมบูรณ์ (บน ${sealTopFail} / กลาง ${sealMidFail} / ล่าง ${sealBotFail})`);
  }
  if (holeFail > 0) issueTags.push(`ซองรั่ว/ตามด ${holeFail} ครั้ง`);
  if (lotFail > 0) issueTags.push(`พิมพ์ Lot ไม่ชัด ${lotFail} ครั้ง`);

  if (issueTags.length > 0) {
    findings.push(`จุดที่พบความผิดปกติ: ${issueTags.slice(0, 4).join(', ')}`);
  } else {
    findings.push(
      `ค่าอุณหภูมิและชุด Checklist ทั้ง 6 จุดเสถียรดี (ช่วงสวิงซีลหน้า ${frontSpread.toFixed(0)}°C / ซีลหลัง ${backSpread.toFixed(0)}°C)`
    );
  }

  const recommendations: string[] = [];
  if (tfFail + tbFail + tmFail > 0 || frontSpread > 25 || backSpread > 25) {
    recommendations.push(
      'ตรวจสอบสภาพแท่งฮีตเตอร์ สายเทอร์โมคัปเปิล และขั้วต่อ PID Controller เพื่อลดการแกว่งของอุณหภูมิซีล'
    );
  }
  if (teflonFail > 0 || sealTopFail + sealMidFail + sealBotFail > 0) {
    recommendations.push(
      'เปลี่ยน/ทำความสะอาดแผ่นผ้าเทปล่อนกันติด และเช็คแรงกดปากซีล (Jaw Alignment & Air Pressure)'
    );
  }
  if (holeFail > 0) {
    recommendations.push(
      'ตรวจสอบมีดตัดซอง ขอบซีล และแนวฟิล์มบริเวณ Forming Collar เพื่อป้องกันซองรั่วหรือฟิล์มย่น'
    );
  }
  if (lotFail > 0) {
    recommendations.push('ทำความสะอาดหัวพิมพ์วันที่/Lot และตรวจสอบจังหวะ Sensor ตรวจจับตำแหน่งพิมพ์');
  }
  if (speedSpec && avgSpeed !== null && avgSpeed < speedSpec.set * 0.85) {
    recommendations.push(
      `ตรวจสอบสาเหตุที่ความเร็วเฉลี่ย (${avgSpeed.toFixed(1)}) ต่ำกว่า Speed Set (${speedSpec.set}) เช่น การป้อนน้ำตาลหรือความตึงฟิล์ม`
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      'สภาพเครื่องจักรเสถียรพร้อมทำงานต่อเนื่อง ทำความสะอาดก้านซีลและตรวจสอบเทปล่อนตามรอบ PM ปกติ',
      'บันทึกข้อมูล Seal Temp ทุกกะอย่างสม่ำเสมอเพื่อตรวจจับความเสื่อมของฮีตเตอร์ล่วงหน้า'
    );
  }

  let focusTarget = `${machineName} — ปกติ (${passRate}% ผ่าน)`;
  if (tfFail + tbFail + tmFail > 0) {
    focusTarget = 'ฮีตเตอร์ & เทอร์โมคัปเปิลชุดซีล';
  } else if (sealTopFail + sealMidFail + sealBotFail + teflonFail > 0) {
    focusTarget = 'ผ้าเทปล่อน & แรงกดขากดซีล';
  } else if (holeFail > 0) {
    focusTarget = 'ชุดมีดตัด & ซีลกันรั่ว';
  } else if (speedSpec && avgSpeed !== null && avgSpeed < speedSpec.set * 0.85) {
    focusTarget = `ความเร็วเดินเครื่อง (${avgSpeed.toFixed(1)}/${speedSpec.set})`;
  }

  const headline =
    level === 'critical'
      ? `⚠️ ${machineName}: ความเสี่ยงสูง ต้องตรวจสอบชุดซีลทันที`
      : level === 'warning'
      ? `⚡ ${machineName}: พบสัญญาณเฝ้าระวัง ควรตรวจเช็คเชิงป้องกัน`
      : `✅ ${machineName}: สภาพเครื่องจักรและค่าซีลเสถียรดีเยี่ยม`;

  const summary = `ประมวลผลเชิงพยากรณ์บนเครื่องทันทีจาก ${total} รายการล่าสุดของ ${machineName} (ผ่านเกณฑ์ ${passRate}%${
    avgSpeed !== null ? ` • ความเร็วเฉลี่ย ${avgSpeed.toFixed(1)} bag/min` : ''
  })`;

  return {
    level,
    headline,
    summary,
    findings: findings.slice(0, 4),
    recommendations: recommendations.slice(0, 3),
    focusTarget
  };
}
