import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileSpreadsheet,
  Inbox,
  ListCheck,
  MessageSquare,
  RefreshCw,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { InspectionRecord } from '../types';
import {
  MACHINES,
  MachineOption,
  isSameMachineName,
  INSPECTORS,
  InspectorOption,
  FILTER_YEARS,
  matchesDateFilter,
  formatDDMMYYYY,
  recordOk,
  getRecordFailReasons,
} from '../constants/packing';
import { getSealQuarterInfoForDate } from '../services/localCache';
import DeletePinModal from './DeletePinModal';

export interface SealHistoryViewProps {
  recentSealLogs: InspectionRecord[];
  records: InspectionRecord[];
  sealFilterYear: string;
  setSealFilterYear: React.Dispatch<React.SetStateAction<string>>;
  sealFilterQuarter: string;
  setSealFilterQuarter: React.Dispatch<React.SetStateAction<string>>;
  sealFilterDate: string;
  setSealFilterDate: React.Dispatch<React.SetStateAction<string>>;
  sealFilterMachine: string;
  setSealFilterMachine: React.Dispatch<React.SetStateAction<string>>;
  sealFilterShift: string;
  setSealFilterShift: React.Dispatch<React.SetStateAction<string>>;
  sealFilterOperator: string;
  setSealFilterOperator: React.Dispatch<React.SetStateAction<string>>;
  onQuarterFilterChange: (nextYear: string, nextQuarter: string) => void;
  onRefreshFromSheet?: () => Promise<void> | void;
  isSyncingSheet?: boolean;
  sheetSubtitle?: string;
  onDeleteRecord?: (record: InspectionRecord) => Promise<void> | void;
  showToast: (msg: string) => void;
  cardBg: string;
  machines?: MachineOption[];
  inspectors?: InspectorOption[];
}

const renderChecklistBadge = (val?: string | null) => {
  const isPass = val === 'pass' || val === 'ผ่าน';
  const isFail = val === 'fail' || val === 'ไม่ผ่าน';
  if (isPass) {
    return (
      <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[10px] font-black border border-emerald-200">
        ✔ ผ่าน
      </span>
    );
  }
  if (isFail) {
    return (
      <span className="text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded text-[10px] font-black border border-rose-200">
        ✘ ไม่ผ่าน
      </span>
    );
  }
  return (
    <span className="text-slate-400 bg-slate-50 px-1.5 py-0.5 rounded text-[10px] font-semibold border border-slate-200">
      -
    </span>
  );
};

const SealHistoryView: React.FC<SealHistoryViewProps> = ({
  recentSealLogs,
  records,
  sealFilterYear,
  setSealFilterYear,
  sealFilterQuarter,
  setSealFilterQuarter,
  sealFilterDate,
  setSealFilterDate,
  sealFilterMachine,
  setSealFilterMachine,
  sealFilterShift,
  setSealFilterShift,
  sealFilterOperator,
  setSealFilterOperator,
  onQuarterFilterChange,
  onRefreshFromSheet,
  isSyncingSheet = false,
  sheetSubtitle,
  onDeleteRecord,
  showToast,
  cardBg,
  machines = MACHINES,
  inspectors = INSPECTORS,
}) => {
  const [sealVisibleCount, setSealVisibleCount] = useState<number>(24);
  const [expandedCards, setExpandedCards] = useState<Record<string, boolean>>({});
  const [pendingDeleteSeal, setPendingDeleteSeal] = useState<InspectionRecord | null>(null);

  const availableYears = FILTER_YEARS;

  const filteredSeal = recentSealLogs.filter((r) => {
    const recDate = r.reportDate || r.datetime || '';
    if (sealFilterYear !== 'all' || sealFilterQuarter !== 'all') {
      const qInfo = getSealQuarterInfoForDate(recDate);
      if (sealFilterYear !== 'all' && String(qInfo.year) !== sealFilterYear) return false;
      if (sealFilterQuarter !== 'all' && qInfo.quarter !== sealFilterQuarter) return false;
    }
    if (sealFilterDate && !matchesDateFilter(recDate, sealFilterDate)) return false;
    if (sealFilterMachine !== 'all' && !isSameMachineName(r.machine, sealFilterMachine)) return false;
    if (sealFilterShift !== 'all' && r.shift !== sealFilterShift) return false;
    if (sealFilterOperator !== 'all' && r.operator !== sealFilterOperator) return false;
    return true;
  });

  const handleExportExcel = async () => {
    const XLSX = await import('xlsx-js-style');
    const source = filteredSeal.length > 0 ? filteredSeal : records;
    const ws = XLSX.utils.json_to_sheet(
      source.map((r) => ({
        Machine: r.machine,
        Datetime: formatDDMMYYYY(r.datetime),
        Shift: r.shift,
        Inspector: r.operator,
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
        Notes: r.notes,
      }))
    );
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'InspectionRecords');
    XLSX.writeFile(wb, `SmartPackingPRO_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
    showToast('ส่งออกไฟล์ Excel สำเร็จ ✔');
  };

  const visibleSealLogs = filteredSeal.slice(0, sealVisibleCount);
  const getSealRowKey = (r: any, idx: number) =>
    String(r.id || `seal-${r.datetime || ''}-${r.machine || ''}-${idx}`);
  const allVisibleExpanded =
    visibleSealLogs.length > 0 && visibleSealLogs.every((r, idx) => !!expandedCards[getSealRowKey(r, idx)]);

  const toggleSealRow = (rowKey: string) => {
    setExpandedCards((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  const toggleAllVisibleSealRows = () => {
    const nextVal = !allVisibleExpanded;
    setExpandedCards((prev) => {
      const next = { ...prev };
      visibleSealLogs.forEach((r, idx) => {
        next[getSealRowKey(r, idx)] = nextVal;
      });
      return next;
    });
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
        <div>
          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
            <ListCheck className="w-5 h-5 text-blue-600" />
            <span>ประวัติบันทึก Seal Temp (Temperature & Check Sheet)</span>
          </h3>
          <p className="text-xs text-slate-500">
            {sheetSubtitle || 'รองรับชีตแยก 4 ไตรมาส/ปี (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec)'}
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
            onChange={(e) => {
              setSealVisibleCount(24);
              onQuarterFilterChange(e.target.value, sealFilterQuarter);
            }}
            className="w-full text-xs font-bold border rounded-xl p-2 bg-white text-slate-900"
          >
            <option value="all">All (ทุกปี)</option>
            {availableYears.map((y) => (
              <option key={y} value={String(y)}>
                {y}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">📂 ชีตไตรมาส (4/ปี)</label>
          <select
            value={sealFilterQuarter}
            onChange={(e) => {
              setSealVisibleCount(24);
              onQuarterFilterChange(sealFilterYear, e.target.value);
            }}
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
              className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                !sealFilterDate
                  ? 'bg-blue-600 text-white border-blue-700 shadow-xs'
                  : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
              }`}
            >
              {!sealFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
            </button>
          </div>
          <input
            type="date"
            value={sealFilterDate}
            onChange={(e) => setSealFilterDate(e.target.value)}
            className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
          />
        </div>
        <div>
          <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่องจักร (Machine)</label>
          <select
            value={sealFilterMachine}
            onChange={(e) => setSealFilterMachine(e.target.value)}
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
            value={sealFilterShift}
            onChange={(e) => setSealFilterShift(e.target.value)}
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
            onChange={(e) => setSealFilterOperator(e.target.value)}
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

      {(sealFilterYear !== 'all' ||
        sealFilterQuarter !== 'all' ||
        sealFilterDate ||
        sealFilterMachine !== 'all' ||
        sealFilterShift !== 'all' ||
        sealFilterOperator !== 'all') && (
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
              const m = machines.find((item) => isSameMachineName(item.name, r.machine)) || { id: 1, name: r.machine, color: '#3b82f6' };
              const ok = recordOk(r);
              const failReasons = ok ? [] : getRecordFailReasons(r, m.id);
              const rowKey = getSealRowKey(r, idx);
              const isRowExpanded = !!expandedCards[rowKey];
              return (
                <article
                  key={r.id || `seal-${idx}`}
                  className={`cv-auto rounded-2xl backdrop-blur-xl border border-slate-200/90 overflow-hidden transition-all hover:shadow-md hover:border-blue-300 ${cardBg}`}
                >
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
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isRowExpanded ? 'rotate-180 text-blue-600' : 'text-slate-500'
                          }`}
                        />
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeleteSeal(r);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        title="ลบรายการนี้"
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {isRowExpanded && (
                    <div className="px-3 py-2 bg-white/95 text-[11px] space-y-2">
                      {!ok && failReasons.length > 0 && (
                        <div className="rounded-xl border border-rose-200 bg-rose-50/90 px-3 py-2 text-rose-800 space-y-1">
                          <div className="flex items-center gap-1.5 font-black text-rose-700">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>สาเหตุที่ไม่ผ่าน ({failReasons.length} รายการ)</span>
                          </div>
                          <ul className="flex flex-wrap gap-1.5 pt-0.5">
                            {failReasons.map((reason, rIdx) => (
                              <li
                                key={rIdx}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/90 border border-rose-200 text-[11px] font-bold text-rose-700"
                              >
                                <span className="text-rose-500">✘</span>
                                <span>{reason}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {(r.timeFrontBack !== null && r.timeFrontBack !== undefined && String(r.timeFrontBack).trim() !== '') ||
                      (r.timeMid !== null && r.timeMid !== undefined && String(r.timeMid).trim() !== '') ? (
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {r.timeFrontBack !== null && r.timeFrontBack !== undefined && String(r.timeFrontBack).trim() !== '' && (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                                r.timeFbStatus === 'fail'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <span>⏱️ เวลาซีลหน้า/หลัง:</span>
                              <span className="font-mono font-bold">{r.timeFrontBack} ms</span>
                              {r.timeFrontBackMin != null && r.timeFrontBackMax != null && (
                                <span className="text-[10px] opacity-75">
                                  ({r.timeFrontBackMin}–{r.timeFrontBackMax})
                                </span>
                              )}
                            </span>
                          )}
                          {r.timeMid !== null && r.timeMid !== undefined && String(r.timeMid).trim() !== '' && (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border font-semibold ${
                                r.timeMStatus === 'fail'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              <span>⏱️ เวลาซีลกลาง:</span>
                              <span className="font-mono font-bold">{r.timeMid} ms</span>
                              {r.timeMidMin != null && r.timeMidMax != null && (
                                <span className="text-[10px] opacity-75">
                                  ({r.timeMidMin}–{r.timeMidMax})
                                </span>
                              )}
                            </span>
                          )}
                        </div>
                      ) : null}

                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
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
                            className="px-2.5 py-1 rounded-xl bg-blue-50/80 border border-blue-200/80 text-[11px] text-slate-700 flex items-start gap-1.5 lg:max-w-[300px] shrink-0"
                          >
                            <MessageSquare className="w-3 h-3 text-blue-500 shrink-0 mt-0.5" />
                            <span className="break-words">{r.notes}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>

          {filteredSeal.length > sealVisibleCount && (
            <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSealVisibleCount((c) => c + 30)}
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

      <DeletePinModal
        isOpen={Boolean(pendingDeleteSeal)}
        itemLabel={
          pendingDeleteSeal
            ? `${pendingDeleteSeal.machine || 'เครื่องบรรจุ'} • ${pendingDeleteSeal.operator || '-'} (${formatDDMMYYYY(pendingDeleteSeal.datetime)})`
            : undefined
        }
        onClose={() => setPendingDeleteSeal(null)}
        onConfirmDelete={async () => {
          if (pendingDeleteSeal && onDeleteRecord) {
            await onDeleteRecord(pendingDeleteSeal);
          }
        }}
      />
    </section>
  );
};

export default SealHistoryView;
