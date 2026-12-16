import React, { useState, useRef } from 'react';
import {
  Box,
  Camera,
  ClipboardEdit,
  Clock,
  CloudUpload,
  Factory,
  FileSpreadsheet,
  History,
  ImagePlus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { Modern24HTimeInput, isValid24HTime, normalize24HOnBlur } from './Modern24HTimeInput';
import DeletePinModal from './DeletePinModal';
import {
  MACHINES,
  MachineOption,
  isSameMachineName,
  INSPECTORS,
  InspectorOption,
  FILTER_YEARS,
  pad,
  getDefaultShiftTypeByDate,
  matchesDateFilter,
  compressImageDataUrl,
} from '../constants/packing';
import {
  LocalCache,
  extractGoogleDriveFileId,
  getSealQuarterInfoForDate,
  loadDatabaseService,
  normalizeDriveImageUrl,
} from '../services/localCache';

export interface FilmRollViewProps {
  filmSubTab: 'form' | 'history' | 'dashboard';
  setFilmSubTab: React.Dispatch<React.SetStateAction<'form' | 'history' | 'dashboard'>>;
  filmRecords: any[];
  setFilmRecords: React.Dispatch<React.SetStateAction<any[]>>;
  defaultOperator: string;
  showToast: (msg: string) => void;
  onPreviewPhoto: (photo: { url: string; title: string } | null) => void;
  cardBg: string;
  inputBg: string;
  machines?: MachineOption[];
  defaultMachineId?: number;
  onRefreshFromSheet?: () => Promise<void> | void;
  onBackupAndMigrateToSheet?: () => Promise<void> | void;
  isSyncingSheet?: boolean;
  isBackingUpSheet?: boolean;
  backupProgressText?: string;
  targetSheetName?: string;
  sheetSubtitle?: string;
  inspectors?: InspectorOption[];
}

const FilmRollView: React.FC<FilmRollViewProps> = ({
  filmSubTab,
  setFilmSubTab,
  filmRecords,
  setFilmRecords,
  defaultOperator,
  showToast,
  onPreviewPhoto,
  cardBg,
  inputBg,
  machines = MACHINES,
  defaultMachineId,
  onRefreshFromSheet,
  onBackupAndMigrateToSheet,
  isSyncingSheet = false,
  isBackingUpSheet = false,
  backupProgressText,
  targetSheetName,
  sheetSubtitle,
  inspectors = INSPECTORS,
}) => {
  const [filmMachine, setFilmMachine] = useState<number>(() => defaultMachineId ?? machines[0]?.id ?? 1);
  const [filmOperator, setFilmOperator] = useState<string>(defaultOperator || '');
  const [filmShift, setFilmShift] = useState<string>('A');
  const [filmShiftType, setFilmShiftType] = useState<'8h' | '12h'>(() => getDefaultShiftTypeByDate());
  const [filmSupplier, setFilmSupplier] = useState<string>('TG');
  const [filmChangeTime, setFilmChangeTime] = useState<string>(() => new Date().toTimeString().slice(0, 5));
  const [filmTagPhoto, setFilmTagPhoto] = useState<string | null>(null);

  const [filmHistFilterYear, setFilmHistFilterYear] = useState<string>('all');
  const [filmHistFilterDate, setFilmHistFilterDate] = useState<string>('');
  const [filmHistFilterMachine, setFilmHistFilterMachine] = useState<string>('all');
  const [filmHistFilterShift, setFilmHistFilterShift] = useState<string>('all');
  const [filmHistFilterOperator, setFilmHistFilterOperator] = useState<string>('all');
  const [filmHistFilterSupplier, setFilmHistFilterSupplier] = useState<string>('all');
  const [filmVisibleCount, setFilmVisibleCount] = useState<number>(24);
  const [isExportingExcel, setIsExportingExcel] = useState<boolean>(false);
  const [isSavingFilm, setIsSavingFilm] = useState<boolean>(false);
  const [pendingDeleteFilm, setPendingDeleteFilm] = useState<any | null>(null);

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
      console.warn('getUserMedia failed, falling back to file input capture:', err);
      setShowCameraModal(false);
      filmCameraInputRef.current?.click();
    }
  };

  const stopCamera = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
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

  const filterFilmRow = (fr: any) => {
    if (filmHistFilterYear !== 'all') {
      const y = getSealQuarterInfoForDate(fr.filmDate || fr.datetime).year;
      if (String(y) !== filmHistFilterYear) return false;
    }
    if (
      filmHistFilterDate &&
      fr.filmDate &&
      !matchesDateFilter(fr.filmDate, filmHistFilterDate) &&
      !fr.datetime?.startsWith(filmHistFilterDate)
    ) {
      return false;
    }
    if (filmHistFilterMachine !== 'all' && !isSameMachineName(fr.machine, filmHistFilterMachine)) return false;
    if (filmHistFilterShift !== 'all' && fr.shift !== filmHistFilterShift) return false;
    if (filmHistFilterSupplier !== 'all' && fr.supplier !== filmHistFilterSupplier) return false;
    if (filmHistFilterOperator !== 'all' && fr.operator !== filmHistFilterOperator) return false;
    return true;
  };

  const renderFilmDashboard = () => {
    const filteredFilmDash = filmRecords.filter(filterFilmRow);
    const totalRolls = filteredFilmDash.length;
    const tgCount = filteredFilmDash.filter((fr) => fr.supplier === 'TG').length;
    const ssCount = filteredFilmDash.filter((fr) => fr.supplier === 'S&S').length;
    const shiftACount = filteredFilmDash.filter((fr) => fr.shift === 'A').length;
    const shiftBCount = filteredFilmDash.filter((fr) => fr.shift === 'B').length;
    const shiftCCount = filteredFilmDash.filter((fr) => fr.shift === 'C').length;
    const withPhotoCount = filteredFilmDash.filter((fr) => Boolean(fr.tagPhoto)).length;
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
        </div>

        <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5`}>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
            <select
              value={filmHistFilterYear}
              onChange={(e) => setFilmHistFilterYear(e.target.value)}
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
                onClick={() => setFilmHistFilterDate(filmHistFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                  !filmHistFilterDate
                    ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                    : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                }`}
              >
                {!filmHistFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
              </button>
            </div>
            <input
              type="date"
              value={filmHistFilterDate}
              onChange={(e) => setFilmHistFilterDate(e.target.value)}
              className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
            />
          </div>
          <div>
            <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่อง (Machine)</label>
            <select
              value={filmHistFilterMachine}
              onChange={(e) => setFilmHistFilterMachine(e.target.value)}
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
              value={filmHistFilterShift}
              onChange={(e) => setFilmHistFilterShift(e.target.value)}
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
              onChange={(e) => setFilmHistFilterSupplier(e.target.value)}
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
              onChange={(e) => setFilmHistFilterOperator(e.target.value)}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div className={`backdrop-blur-2xl border border-purple-200/80 rounded-2xl p-4 shadow-glass glass-sheen glass-panel-hover ${cardBg}`}>
            <div className="text-[11px] font-bold text-slate-500">🔄 เปลี่ยนม้วนฟิล์มทั้งหมด</div>
            <div className="text-2xl font-black font-mono text-purple-700 mt-1">
              {totalRolls.toLocaleString()} <span className="text-xs font-sans font-bold text-slate-500">ม้วน</span>
            </div>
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

        <div className={`backdrop-blur-xl border border-slate-300 rounded-2xl shadow-glass overflow-hidden ${cardBg}`}>
          <div className="px-4 py-3 bg-gradient-to-r from-purple-700 via-purple-600 to-indigo-700 text-white flex items-center justify-between">
            <h4 className="text-xs sm:text-sm font-black font-display">⚙️ สรุปจำนวนเปลี่ยนม้วนฟิล์มแยกตามเครื่องจักร</h4>
            <span className="text-[11px] font-mono bg-white/20 px-2.5 py-0.5 rounded-lg font-bold">{machines.length} เครื่อง</span>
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
                {machines.map((m) => {
                  const mRows = filteredFilmDash.filter((fr) => isSameMachineName(fr.machine, m.name));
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
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-blue-700">
                        {mRows.filter((fr) => fr.supplier === 'TG').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-bold text-indigo-700">
                        {mRows.filter((fr) => fr.supplier === 'S&S').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">
                        {mRows.filter((fr) => fr.shift === 'A').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">
                        {mRows.filter((fr) => fr.shift === 'B').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono">
                        {mRows.filter((fr) => fr.shift === 'C').length}
                      </td>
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
                {inspectors.map((ins) => {
                  const opRows = filteredFilmDash.filter((fr) => fr.operator === ins.name);
                  const latest = opRows[0];
                  return (
                    <tr key={ins.name} className="hover:bg-blue-50/40 even:bg-slate-50/60">
                      <td className="py-2 px-3 border-r border-slate-200 font-bold text-slate-800 whitespace-nowrap">
                        {ins.emoji} {ins.name}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono font-black text-purple-700">{opRows.length}</td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-blue-700 font-bold">
                        {opRows.filter((r) => r.supplier === 'TG').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-indigo-700 font-bold">
                        {opRows.filter((r) => r.supplier === 'S&S').length}
                      </td>
                      <td className="py-2 px-3 border-r border-slate-200 text-right font-mono text-emerald-700 font-bold">
                        {opRows.filter((r) => Boolean(r.tagPhoto)).length}
                      </td>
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

  const filteredFilmRecs = filmRecords.filter(filterFilmRow);

  const resolveImageForExcel = async (
    rawPhoto: string
  ): Promise<{ base64: string; extension: 'jpeg' | 'png'; width: number; height: number } | null> => {
    if (!rawPhoto) return null;

    const loadViaCanvas = (src: string, useCors: boolean): Promise<{ base64: string; extension: 'jpeg'; width: number; height: number } | null> =>
      new Promise((resolve) => {
        const img = new Image();
        if (useCors) img.crossOrigin = 'anonymous';
        const timer = setTimeout(() => resolve(null), 6000);
        img.onload = () => {
          clearTimeout(timer);
          try {
            const natW = img.naturalWidth || 320;
            const natH = img.naturalHeight || 240;
            const maxDim = 480;
            const scale = Math.min(1, maxDim / Math.max(natW, natH));
            const w = Math.max(1, Math.round(natW * scale));
            const h = Math.max(1, Math.round(natH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve(null);
              return;
            }
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.85);
            resolve({ base64: jpegDataUrl, extension: 'jpeg', width: w, height: h });
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => {
          clearTimeout(timer);
          resolve(null);
        };
        img.src = src;
      });

    const trimmed = rawPhoto.trim();
    if (trimmed.startsWith('data:image/')) {
      const res = await loadViaCanvas(trimmed, false);
      if (res) return res;
      const isPng = trimmed.startsWith('data:image/png');
      return { base64: trimmed, extension: isPng ? 'png' : 'jpeg', width: 320, height: 240 };
    }

    const driveId = extractGoogleDriveFileId(trimmed);
    const candidates = driveId
      ? [
          `https://lh3.googleusercontent.com/d/${driveId}=w800`,
          `https://drive.google.com/thumbnail?id=${driveId}&sz=w800`,
          `https://drive.google.com/uc?export=view&id=${driveId}`,
        ]
      : [normalizeDriveImageUrl(trimmed) || trimmed];

    for (const candidate of candidates) {
      const res = await loadViaCanvas(candidate, true);
      if (res) return res;
    }
    return null;
  };

  const handleExportFilmExcel = async () => {
    if (isExportingExcel) return;
    const rowsToExport = filteredFilmRecs.length > 0 ? filteredFilmRecs : filmRecords;
    if (rowsToExport.length === 0) {
      showToast('ไม่มีข้อมูลม้วนฟิล์มสำหรับส่งออก Excel');
      return;
    }

    setIsExportingExcel(true);
    showToast('กำลังสร้างไฟล์ Excel พร้อมรูปภาพป้าย Tag...');
    try {
      const ExcelJSModule = await import('exceljs');
      const ExcelJS = ExcelJSModule.default || (ExcelJSModule as any);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'SMART PACKING PRO';
      workbook.created = new Date();

      const ws = workbook.addWorksheet('FilmRollHistory', {
        views: [{ state: 'frozen', ySplit: 1 }],
      });

      ws.columns = [
        { header: 'ลำดับ', key: 'seq', width: 8 },
        { header: 'เครื่องจักร', key: 'machine', width: 25 },
        { header: 'Supplier', key: 'supplier', width: 12 },
        { header: 'กะ', key: 'shift', width: 14 },
        { header: 'วันที่เปลี่ยน', key: 'filmDate', width: 15 },
        { header: 'เวลาเปลี่ยน', key: 'changeTime', width: 14 },
        { header: 'ผู้บันทึก', key: 'operator', width: 24 },
        { header: 'รูปป้าย Tag', key: 'tagPhoto', width: 20 },
      ];

      const headerRow = ws.getRow(1);
      headerRow.height = 28;
      headerRow.eachCell((cell: any) => {
        cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11 };
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF6D28D9' },
        };
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
          right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        };
      });

      const resolvedImages = await Promise.all(
        rowsToExport.map(async (fr) => {
          const src = fr.tagPhoto || fr.rawTagPhoto;
          if (!src) return null;
          return resolveImageForExcel(String(src));
        })
      );

      let embeddedCount = 0;

      rowsToExport.forEach((fr, idx) => {
        const excelRowNumber = idx + 2;
        const imgData = resolvedImages[idx];
        const rawSrc = fr.rawTagPhoto || fr.tagPhoto || '';
        const hasAnyPhotoText = Boolean(rawSrc);

        const row = ws.addRow({
          seq: idx + 1,
          machine: fr.machine || '-',
          supplier: fr.supplier || '-',
          shift: `กะ ${fr.shift || '-'} (${fr.shiftType || '8h'})`,
          filmDate: fr.filmDate || '-',
          changeTime: fr.changeTime || '-',
          operator: fr.operator || '-',
          tagPhoto: imgData ? '' : hasAnyPhotoText && String(rawSrc).startsWith('http') ? String(rawSrc) : hasAnyPhotoText ? 'มีรูปภาพ' : '-',
        });

        row.height = imgData ? 82 : 24;
        row.eachCell((cell: any, colNumber: number) => {
          cell.font = { size: 10, color: { argb: 'FF1E293B' } };
          cell.alignment = {
            vertical: 'middle',
            horizontal: colNumber === 2 || colNumber === 7 ? 'left' : 'center',
            wrapText: true,
          };
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
          if (idx % 2 === 1) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF8FAFC' },
            };
          }
        });

        if (imgData) {
          const imageId = workbook.addImage({
            base64: imgData.base64,
            extension: imgData.extension,
          });
          const maxBoxW = 112;
          const maxBoxH = 98;
          const ratio = Math.min(maxBoxW / imgData.width, maxBoxH / imgData.height);
          const drawW = Math.max(24, Math.round(imgData.width * ratio));
          const drawH = Math.max(24, Math.round(imgData.height * ratio));

          ws.addImage(imageId, {
            tl: { col: 7.08, row: excelRowNumber - 1 + 0.08 },
            ext: { width: drawW, height: drawH },
            editAs: 'oneCell',
          });
          embeddedCount++;
        } else if (hasAnyPhotoText && String(rawSrc).startsWith('http')) {
          const photoCell = row.getCell(8);
          photoCell.value = { text: 'เปิดดูรูปภาพ', hyperlink: String(rawSrc) };
          photoCell.font = { size: 10, color: { argb: 'FF2563EB' }, underline: true };
        }
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `SmartPackingPRO_FilmRoll_${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 1500);

      showToast(
        `ส่งออก Excel สำเร็จ (${rowsToExport.length} รายการ${embeddedCount > 0 ? ` • แนบรูปภาพ ${embeddedCount} รูป` : ''}) ✔`
      );
    } catch (err) {
      console.error('Export Film Roll Excel error:', err);
      showToast('ไม่สามารถส่งออก Excel ได้ กรุณาลองใหม่อีกครั้ง');
    } finally {
      setIsExportingExcel(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      <div className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen flex items-center justify-between ${cardBg}`}>
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-purple-500/15 text-purple-600 flex items-center justify-center shrink-0">
            <svg
              className="w-6 h-6"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="9" />
              <circle cx="12" cy="12" r="3.5" />
              <line x1="12" y1="3" x2="12" y2="8.5" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg md:text-xl font-black font-display text-slate-900">
              บันทึกการตรวจสอบม้วนฟิล์ม (Film Roll Inspection)
            </h2>
            <p className="text-xs text-slate-500 font-semibold">
              ตรวจสอบคุณภาพ Lot ฟิล์ม ผู้ผลิต Supplier (TG / S&S) เวลาเปลี่ยน และรูปถ่ายป้าย Tag
            </p>
          </div>
        </div>
      </div>

      {/* View Switcher Tabs */}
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
              filmSubTab === 'history' ? 'bg-white/25 text-white' : 'bg-slate-200/90 text-slate-700'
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

      <div key={`film-sub-${filmSubTab}`} className="animate-subtab-enter">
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
                  {machines.length === 1 ? (
                    <div className="grid grid-cols-1 gap-2">
                      {machines.map((m) => {
                        const isSelected = filmMachine === m.id;
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setFilmMachine(m.id)}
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
                            className={`relative overflow-hidden py-2.5 px-4 rounded-2xl font-bold text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-2 border active:scale-95 ${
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
                      value={filmMachine}
                      onChange={(e) => setFilmMachine(Number(e.target.value))}
                      className={`w-full border rounded-xl py-2.5 px-3 text-sm font-bold transition-all ${inputBg}`}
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
                  <label className="text-xs font-bold text-slate-700 block mb-1.5 flex items-center gap-1.5">
                    <UserCheck className="w-4 h-4 text-emerald-600" /> ผู้บันทึก (Operator) <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={filmOperator}
                    onChange={(e) => setFilmOperator(e.target.value)}
                    required
                    className={`w-full border rounded-xl py-2.5 px-3 text-sm font-bold transition-all ${inputBg}`}
                  >
                    <option value="">-- เลือกผู้บันทึก --</option>
                    {inspectors.map((ins) => (
                      <option key={ins.name} value={ins.name}>
                        {ins.emoji} {ins.name}
                      </option>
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
                      { key: 'C', activeClass: 'bg-gradient-to-r from-emerald-600 to-teal-600 text-white shadow-sm shadow-emerald-500/25' },
                    ].map((sh) => (
                      <button
                        key={sh.key}
                        type="button"
                        onClick={() => setFilmShift(sh.key)}
                        className={`py-2 rounded-lg text-xs font-bold font-display transition-all ${
                          filmShift === sh.key ? sh.activeClass : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
                        }`}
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
                      {['TG', 'S&S'].map((sup) => (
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
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Clock className="w-4 h-4 text-rose-500" /> เวลาเปลี่ยนม้วนฟิล์ม (24H) <span className="text-rose-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setFilmChangeTime(new Date().toTimeString().slice(0, 5))}
                        className="px-2 py-0.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-[10px] font-bold transition active:scale-95"
                      >
                        ใช้เวลาปัจจุบัน
                      </button>
                    </div>
                    <Modern24HTimeInput
                      value={filmChangeTime}
                      onChange={setFilmChangeTime}
                      accent="rose"
                      ariaLabelPrefix="เวลาเปลี่ยนม้วนฟิล์ม"
                    />
                  </div>
                </div>
              </div>

              <div className="border-2 border-dashed border-indigo-200/90 rounded-2xl p-4 bg-gradient-to-br from-blue-50/50 via-indigo-50/35 to-slate-50/60 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-800 flex items-center gap-2 font-display">
                    <span className="w-7 h-7 rounded-lg bg-indigo-100/90 text-indigo-600 flex items-center justify-center shrink-0">
                      <Camera className="w-4 h-4" />
                    </span>
                    <span>
                      รูปป้าย tag ม้วนฟิล์ม (Film Roll Tag Photo) <span className="text-rose-500">*</span>
                    </span>
                  </label>
                  {filmTagPhoto && (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full shrink-0">
                      ✔ แนบรูปแล้ว
                    </span>
                  )}
                </div>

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
                      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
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
                  disabled={isSavingFilm}
                  onClick={async () => {
                    if (isSavingFilm) return;
                    if (!filmOperator) {
                      showToast('กรุณาเลือกผู้บันทึก (Operator)');
                      return;
                    }
                    const normalizedChangeTime = isValid24HTime(filmChangeTime)
                      ? filmChangeTime
                      : normalize24HOnBlur(filmChangeTime);
                    if (!isValid24HTime(normalizedChangeTime)) {
                      showToast('กรุณาระบุเวลาเปลี่ยนม้วนฟิล์มรูปแบบ 24 ชั่วโมง (เช่น 14:30)');
                      return;
                    }
                    if (!filmTagPhoto) {
                      showToast('กรุณาถ่ายหรือแนบรูปป้าย tag ม้วนฟิล์ม');
                      return;
                    }
                    setIsSavingFilm(true);
                    const now = new Date();
                    const formattedDate = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
                    const docId = `film_${Date.now()}`;

                    const mObj = machines.find((m) => m.id === filmMachine) || machines[0];
                    const newFilmRec = {
                      id: docId,
                      _docId: docId,
                      _pendingFirestore: true,
                      machine: mObj.name,
                      operator: filmOperator,
                      shift: filmShift,
                      shiftType: filmShiftType,
                      supplier: filmSupplier,
                      filmDate: formattedDate,
                      changeTime: normalizedChangeTime,
                      tagPhoto: filmTagPhoto,
                      datetime: now.toISOString(),
                      createdAt: now.toISOString(),
                    };
                    setFilmRecords((prev) => {
                      const next = [newFilmRec, ...prev.filter((r) => String(r?.id) !== docId)];
                      const cachedAll = LocalCache.getLocalFilmRollRecords().filter((r: any) => String(r?.id) !== docId);
                      LocalCache.setLocalFilmRollRecords([newFilmRec, ...cachedAll]);
                      return next;
                    });
                    setFilmTagPhoto(null);

                    try {
                      const db = await loadDatabaseService();
                      const res = await db.submitFilmRollRecord(newFilmRec);
                      if (res?.savedRecord) {
                        setFilmRecords((prev) => {
                          const next = prev.map((r) => (String(r?.id) === docId ? res.savedRecord : r));
                          const cachedAll = LocalCache.getLocalFilmRollRecords().filter((r: any) => String(r?.id) !== docId);
                          LocalCache.setLocalFilmRollRecords([res.savedRecord, ...cachedAll]);
                          return next;
                        });
                      }
                      const sheetLabel = res?.targetSheet || targetSheetName || 'FilmRoll_logs';
                      if (res?.syncedToSheet && res?.syncedToFirebase) {
                        showToast(
                          res.driveUrl
                            ? `อัปโหลดรูปเข้า Google Drive + บันทึก ${sheetLabel} & Firebase สำเร็จ ✔`
                            : `บันทึกม้วนฟิล์มลง ${sheetLabel} & Firebase สำเร็จ ✔`
                        );
                      } else if (res?.syncedToSheet) {
                        showToast(`อัปโหลดรูปเข้า Drive และบันทึกลงชีต ${sheetLabel} สำเร็จ ✔`);
                      } else if (res?.syncedToFirebase) {
                        showToast('บันทึกตรวจสอบม้วนฟิล์มลง Firebase สำเร็จ ✔');
                      } else {
                        showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์เมื่อออนไลน์)');
                      }
                    } catch (err) {
                      console.warn('Failed to save film roll record:', err);
                      showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์เมื่อออนไลน์)');
                    } finally {
                      setIsSavingFilm(false);
                    }
                  }}
                  className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600 hover:brightness-110 text-white font-bold text-sm shadow-lg shadow-indigo-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  <Save className="w-4 h-4" /> {isSavingFilm ? 'กำลังอัปโหลดรูปเข้า Drive และบันทึก...' : 'บันทึกตรวจสอบม้วนฟิล์ม'}
                </button>
              </div>
            </div>
          </div>
        )}

        {filmSubTab === 'history' && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-1">
              <div>
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2 font-display">
                  <svg
                    className="w-5 h-5 text-purple-600"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="9" />
                    <circle cx="12" cy="12" r="3.5" />
                    <line x1="12" y1="3" x2="12" y2="8.5" />
                  </svg>
                  <span>ประวัติบันทึกม้วนฟิล์ม (Film Roll Inspection History)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  {sheetSubtitle || 'รายการประวัติการตรวจสอบม้วนฟิล์ม และลิงก์รูปป้าย Tag จาก Google Drive'}
                </p>
              </div>
              <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                {onRefreshFromSheet && (
                  <button
                    type="button"
                    onClick={() => void onRefreshFromSheet()}
                    disabled={isSyncingSheet}
                    className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-black flex items-center gap-1.5 transition shadow-sm disabled:opacity-60"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncingSheet ? 'animate-spin' : ''}`} />
                    {isSyncingSheet ? 'กำลังดึงจาก Sheet...' : 'ดึงประวัติจาก Sheet'}
                  </button>
                )}
                {onBackupAndMigrateToSheet && (
                  <button
                    type="button"
                    onClick={() => void onBackupAndMigrateToSheet()}
                    disabled={isBackingUpSheet}
                    title={`อัปโหลดรูปเข้า Google Drive + สำรองลงชีต ${targetSheetName || ''} และลดขนาดใน Firebase`}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black flex items-center gap-1.5 transition shadow-sm disabled:opacity-60"
                  >
                    <CloudUpload className={`w-3.5 h-3.5 ${isBackingUpSheet ? 'animate-pulse' : ''}`} />
                    {isBackingUpSheet
                      ? (backupProgressText || 'กำลังย้ายรูปเข้า Drive...')
                      : 'ย้ายรูปไป Drive + สำรอง Sheet'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportFilmExcel}
                  disabled={isExportingExcel}
                  className="px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-800 text-xs font-black flex items-center gap-1.5 hover:bg-emerald-500/30 transition shadow-sm disabled:opacity-60"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  {isExportingExcel ? 'กำลังสร้าง Excel...' : 'Export Excel (พร้อมรูป)'}
                </button>
              </div>
            </div>

            <div className={`backdrop-blur-xl border rounded-2xl p-3 shadow-glass ${cardBg} grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5`}>
              <div>
                <label className="text-[10px] font-black text-slate-600 block mb-1">🗓️ ปี (Year)</label>
                <select
                  value={filmHistFilterYear}
                  onChange={(e) => {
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
                    onClick={() => setFilmHistFilterDate(filmHistFilterDate ? '' : new Date().toISOString().slice(0, 10))}
                    className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                      !filmHistFilterDate
                        ? 'bg-purple-600 text-white border-purple-700 shadow-xs'
                        : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {!filmHistFilterDate ? '✓ All (ทั้งหมด)' : 'All'}
                  </button>
                </div>
                <input
                  type="date"
                  value={filmHistFilterDate}
                  onChange={(e) => setFilmHistFilterDate(e.target.value)}
                  className="w-full text-xs font-mono font-bold border rounded-xl p-2 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="text-[10px] font-black text-slate-600 block mb-1">⚙️ เครื่อง (Machine)</label>
                <select
                  value={filmHistFilterMachine}
                  onChange={(e) => setFilmHistFilterMachine(e.target.value)}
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
                  value={filmHistFilterShift}
                  onChange={(e) => setFilmHistFilterShift(e.target.value)}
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
                  onChange={(e) => setFilmHistFilterSupplier(e.target.value)}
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
                  onChange={(e) => setFilmHistFilterOperator(e.target.value)}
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

            {(filmHistFilterYear !== 'all' ||
              filmHistFilterDate ||
              filmHistFilterMachine !== 'all' ||
              filmHistFilterShift !== 'all' ||
              filmHistFilterOperator !== 'all' ||
              filmHistFilterSupplier !== 'all') && (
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
              <div className={`rounded-3xl backdrop-blur-xl border p-12 text-center space-y-2 ${cardBg}`}>
                <Box className="w-12 h-12 mx-auto text-slate-400 opacity-50" />
                <h3 className="text-base font-black text-slate-900 font-display">
                  {filmRecords.length === 0
                    ? 'ยังไม่มีประวัติม้วนฟิล์ม (0 รายการ)'
                    : 'ไม่พบประวัติม้วนฟิล์มตามเงื่อนไขการกรอง'}
                </h3>
                {filmRecords.length === 0 && (
                  <p className="text-xs text-slate-500">
                    เมื่อบันทึกข้อมูลจากแท็บ &quot;บันทึกเปลี่ยนม้วนฟิล์ม&quot; รายการจะถูกจัดเก็บลง Firebase และแสดงที่นี่ทันที
                  </p>
                )}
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
                          <th className="py-2.5 px-3 border-r border-purple-500/60 text-center whitespace-nowrap">📷 รูป Tag</th>
                          <th className="py-2.5 px-3 text-center whitespace-nowrap">จัดการ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/75 bg-white/82 backdrop-blur-md">
                        {filteredFilmRecs.slice(0, filmVisibleCount).map((fr, idx) => {
                          const m = machines.find((item) => isSameMachineName(item.name, fr.machine));
                          return (
                            <tr key={fr.id || `film-${idx}`} className="hover:bg-purple-50/50 even:bg-slate-50/60 transition-colors">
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
                                <td className="py-1.5 px-3 border-r border-slate-200 text-center whitespace-nowrap">
                                  {fr.tagPhoto ? (
                                    (() => {
                                      const resolvedSrc = normalizeDriveImageUrl(fr.tagPhoto) || fr.tagPhoto;
                                      const driveId = extractGoogleDriveFileId(String(fr.tagPhoto));
                                      return (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            onPreviewPhoto({
                                              url: resolvedSrc,
                                              title: `${fr.machine || 'เครื่องบรรจุ'} • Supplier: ${fr.supplier || '-'} (${fr.filmDate || '-'} ${fr.changeTime || ''})`,
                                            })
                                          }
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
                                    })()
                                  ) : (
                                    <span className="text-[11px] text-slate-400 font-medium">-</span>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-center whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => setPendingDeleteFilm(fr)}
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
                {filteredFilmRecs.length > filmVisibleCount && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setFilmVisibleCount((c) => c + 30)}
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
        )}
      </div>

      <DeletePinModal
        isOpen={Boolean(pendingDeleteFilm)}
        itemLabel={
          pendingDeleteFilm
            ? `${pendingDeleteFilm.machine || 'เครื่องบรรจุ'} • ${pendingDeleteFilm.supplier || '-'} (${pendingDeleteFilm.filmDate || '-'} ${pendingDeleteFilm.changeTime || ''})`
            : undefined
        }
        onClose={() => setPendingDeleteFilm(null)}
        onConfirmDelete={async () => {
          if (!pendingDeleteFilm) return;
          const target = pendingDeleteFilm;
          const targetDocId = String(target._docId || target.id);
          setFilmRecords((prev) => {
            const next = prev.filter(
              (rec) => String(rec.id) !== String(target.id) && String(rec._docId || rec.id) !== targetDocId
            );
            const cachedRemaining = LocalCache.getLocalFilmRollRecords().filter(
              (rec: any) => String(rec.id) !== String(target.id) && String(rec._docId || rec.id) !== targetDocId
            );
            LocalCache.setLocalFilmRollRecords(cachedRemaining);
            return next;
          });
          const db = await loadDatabaseService();
          await db.deleteFilmRollRecord(target);
          showToast('ลบรายการม้วนฟิล์มแล้ว ✔');
        }}
      />
    </div>
  );
};

export default FilmRollView;
