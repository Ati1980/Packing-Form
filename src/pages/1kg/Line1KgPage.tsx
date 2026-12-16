/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Award,
  BellRing,
  CalendarClock,
  Check,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ClipboardEdit,
  Clock,
  Cpu,
  ExternalLink,
  Factory,
  FileSpreadsheet,
  Flame,
  Gauge,
  GaugeCircle,
  History,
  Home,
  ListCheck,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Thermometer,
  TrendingUp,
  UserCheck,
  Zap,
} from 'lucide-react';
import { InspectionRecord, DailyEventRecord } from '../../types';
import {
  MACHINES,
  MACHINE_DEFAULTS,
  MACHINE_SPEED_SPECS,
  INSPECTORS,
  pad,
  getDefaultShiftTypeByDate,
  isDemerMachineName,
} from '../../constants/packing';
import { LocalCache, SealQuarter, loadDatabaseService } from '../../services/localCache';
import {
  SealTwoHourIndicatorCard,
  computeTwoHourSchedule,
  getLocalTodayYMD,
} from '../../components/SealTwoHourIndicator';
import DriveTagImage from '../../components/DriveTagImage';

const DailyEventView = lazy(() => import('../../components/DailyEventView'));
const SealHistoryView = lazy(() => import('../../components/SealHistoryView'));
const OeeView = lazy(() => import('../../components/OeeView'));
const FilmRollView = lazy(() => import('../../components/FilmRollView'));
const DashboardView = lazy(() => import('../../components/DashboardTabs'));
const MachineTrendPanel = lazy(() =>
  import('../../components/DashboardTabs').then((m) => ({ default: m.MachineTrendPanel }))
);

const LiveClock = () => {
  const [text, setText] = useState<string>(() => {
    const d = new Date();
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      const d = new Date();
      setText(
        `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{text}</>;
};

const ViewLoadingFallback: React.FC<{ label: string; cardBg: string }> = ({ label, cardBg }) => (
  <div className={`rounded-3xl border p-8 text-center text-xs font-bold text-slate-500 ${cardBg}`}>
    {label}
  </div>
);

export interface Line1KgPageProps {
  onBackToMain: () => void;
}

export default function Line1KgPage({ onBackToMain }: Line1KgPageProps) {
  const [currentView, setCurrentView] = useState<'form' | 'oee' | 'film' | 'events' | 'dashboard'>('form');
  const [formSubTab, setFormSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [oeeSubTab, setOeeSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [filmSubTab, setFilmSubTab] = useState<'form' | 'history' | 'dashboard'>('form');
  const [dashSubTab, setDashSubTab] = useState<'stats' | 'machine' | 'overall'>('stats');

  const [statsFilterYear, setStatsFilterYear] = useState<string>('all');
  const [statsFilterDate, setStatsFilterDate] = useState<string>('');
  const [statsFilterMachine, setStatsFilterMachine] = useState<string>('all');

  const [selectedMachine, setSelectedMachine] = useState<number>(1);
  const [records, setRecords] = useState<InspectionRecord[]>([]);
  const [sealTempRecords, setSealTempRecords] = useState<InspectionRecord[]>([]);
  const [filmRecords, setFilmRecords] = useState<any[]>([]);
  const [dailyEvents, setDailyEvents] = useState<DailyEventRecord[]>([]);
  const [isSyncingSheets, setIsSyncingSheets] = useState<boolean>(false);
  const [isBackingUpOee, setIsBackingUpOee] = useState<boolean>(false);
  const [isBackingUpFilm, setIsBackingUpFilm] = useState<boolean>(false);
  const [filmBackupProgress, setFilmBackupProgress] = useState<string>('');
  const [isBackingUpEvents, setIsBackingUpEvents] = useState<boolean>(false);
  const [previewFilmPhoto, setPreviewFilmPhoto] = useState<{ url: string; title: string; driveUrl?: string } | null>(null);

  // Shared Form Context (persists across Seal Temp, OEE, Daily Events)
  const [shift, setShift] = useState<string>('A');
  const [shiftType, setShiftType] = useState<'8h' | '12h'>(() => getDefaultShiftTypeByDate());
  const [operator, setOperator] = useState<string>('');
  const [reportDate, setReportDate] = useState<string>(() => {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  });

  // Seal Temp Form State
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
    timeMid: null as number[] | null,
  });
  const [qc, setQc] = useState({
    lot: null as string | null,
    teflon: null as string | null,
    packSealTop: null as string | null,
    packSealMid: null as string | null,
    packSealBot: null as string | null,
    hole: null as string | null,
  });
  const [notes, setNotes] = useState<string>('');

  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [showModal, setShowModal] = useState<boolean>(false);
  const [modalDesc, setModalDesc] = useState<string>('');

  // Seal Temp History Filters
  const [sealFilterYear, setSealFilterYear] = useState<string>('all');
  const [sealFilterQuarter, setSealFilterQuarter] = useState<string>('all');
  const [sealFilterDate, setSealFilterDate] = useState<string>('');
  const [sealFilterMachine, setSealFilterMachine] = useState<string>('all');
  const [sealFilterShift, setSealFilterShift] = useState<string>('all');
  const [sealFilterOperator, setSealFilterOperator] = useState<string>('all');

  // Dashboard Table Filters
  const [dashFilterDate, setDashFilterDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [dashFilterShift, setDashFilterShift] = useState<string>('all');
  const [dashFilterOperator, setDashFilterOperator] = useState<string>('all');
  const [dashFilterMachine, setDashFilterMachine] = useState<string>('all');
  const [dashViewMode, setDashViewMode] = useState<'operator' | 'machineOnly' | 'operatorOnly'>('operator');

  // Sliding Nav Indicator (Desktop & Mobile)
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const navBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [navIndicatorStyle, setNavIndicatorStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 4,
    width: 0,
    opacity: 0,
  });

  const [mobileHoveredNav, setMobileHoveredNav] = useState<string | null>(null);
  const mobileNavBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [mobileNavIndicatorStyle, setMobileNavIndicatorStyle] = useState<{ left: number; width: number; opacity: number }>({
    left: 8,
    width: 0,
    opacity: 0,
  });

  const activeNavKey = currentView;
  const targetNavKey = hoveredNav || activeNavKey;
  const mobileTargetNavKey = mobileHoveredNav || activeNavKey;

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3800);
  };

  useEffect(() => {
    const updateIndicator = () => {
      const btn = navBtnRefs.current[targetNavKey];
      if (btn && btn.offsetWidth > 0) {
        setNavIndicatorStyle({
          left: btn.offsetLeft,
          width: btn.offsetWidth,
          opacity: 1,
        });
      }
      const mBtn = mobileNavBtnRefs.current[mobileTargetNavKey];
      if (mBtn && mBtn.offsetWidth > 0) {
        setMobileNavIndicatorStyle({
          left: mBtn.offsetLeft,
          width: mBtn.offsetWidth,
          opacity: 1,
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

  useEffect(() => {
    let active = true;
    const cleanups: Array<() => void> = [];
    let raf1 = 0;
    let raf2 = 0;
    let dbTimer: ReturnType<typeof setTimeout> | null = null;
    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    let idleId: number | null = null;

    const winWithIdle = window as unknown as {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };

    const hydrateLocalCaches = () => {
      if (!active) return;
      const cachedRecs = LocalCache.getLocalRecords();
      const cachedSeal = LocalCache.getLocalSealTempRecords();
      const cachedFilm = LocalCache.getLocalFilmRollRecords();
      const cachedEvents = LocalCache.getLocalDailyEvents();
      if (cachedRecs.length) setRecords(cachedRecs);
      if (cachedSeal.length) setSealTempRecords(cachedSeal);
      if (cachedFilm.length) setFilmRecords(cachedFilm);
      if (cachedEvents.length) setDailyEvents(cachedEvents);
    };

    const bootDatabaseAndSync = async () => {
      if (!active) return;
      try {
        const db = await loadDatabaseService();
        if (!active) return;

        cleanups.push(
          db.subscribeOeeRecords((fsRecs) => {
            if (!active) return;
            setRecords((prev) => db.mergeOeeRecords(prev, fsRecs));
          }),
          db.subscribeSealTempRecords((fsRecs) => {
            if (!active) return;
            setSealTempRecords((prev) => db.mergeSealTempRecords(prev, fsRecs));
          }),
          db.subscribeFilmRollRecords((fsRecs) => {
            if (!active) return;
            setFilmRecords((prev) => db.mergeFilmRollRecords(prev, fsRecs));
          }),
          db.subscribeDailyEvents((fsRecs) => {
            if (!active) return;
            setDailyEvents((prev) => db.mergeDailyEvents(prev, fsRecs));
          }),
          db.startMidnightBackupScheduler((res) => {
            if (!active) return;
            if (res.backedUpCount > 0) {
              showToast(`สำรองข้อมูลลง Google Sheet เที่ยงคืนสำเร็จ (${res.backedUpCount} รายการ)`);
            }
          })
        );

        const cached1KgSeal = LocalCache.getLocalSealTempRecords().filter(
          (r) => !isDemerMachineName(r.machine ?? (r as any)['เครื่องจักร'] ?? '')
        );
        const hasCachedData = LocalCache.getLocalRecords().length > 0 && cached1KgSeal.length > 0;
        const skipOtherSheets = LocalCache.isSheetCacheFresh() && hasCachedData;

        const runInitialSheetSync = () => {
          if (!active) return;
          setIsSyncingSheets(true);
          const tasks: [
            Promise<any>,
            Promise<InspectionRecord[]>,
            Promise<any>,
            Promise<any>,
          ] = [
            db.fetchRecords(false, { line: '1kg' }),
            db.fetchSealTempRecords({ line: '1kg' }),
            db.fetchFilmRollRecords({ line: '1kg', sheetOnly: true }),
            db.fetchDailyEvents({ line: '1kg', sheetOnly: true }),
          ];
          Promise.allSettled(tasks)
            .then(([oeeRes, sealRes, filmRes, eventsRes]) => {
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
              if (eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value)) {
                setDailyEvents(eventsRes.value);
              }
            })
            .finally(() => {
              if (active) setIsSyncingSheets(false);
            });
        };

        if (typeof winWithIdle.requestIdleCallback === 'function') {
          idleId = winWithIdle.requestIdleCallback(runInitialSheetSync, { timeout: 1500 });
        } else {
          syncTimer = setTimeout(runInitialSheetSync, 600);
        }
      } catch (err) {
        console.warn('Deferred database boot error:', err);
      }
    };

    raf1 = requestAnimationFrame(() => {
      hydrateLocalCaches();
      raf2 = requestAnimationFrame(() => {
        dbTimer = setTimeout(bootDatabaseAndSync, 30);
      });
    });

    return () => {
      active = false;
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (dbTimer !== null) clearTimeout(dbTimer);
      if (syncTimer !== null) clearTimeout(syncTimer);
      if (idleId !== null && typeof winWithIdle.cancelIdleCallback === 'function') {
        winWithIdle.cancelIdleCallback(idleId);
      }
      cleanups.forEach((fn) => fn());
    };
  }, []);

  // Apply machine defaults when selectedMachine or no1Group changes
  useEffect(() => {
    const isNo12 = selectedMachine === 1 || selectedMachine === 2;
    const defs = selectedMachine === 1 ? MACHINE_DEFAULTS[1][no1Group] : MACHINE_DEFAULTS[selectedMachine];
    if (defs) {
      setLimits({
        tempFront: defs.tempFront || [0, 0],
        tempBack: defs.tempBack || [0, 0],
        tempMid: defs.tempMid || [0, 0],
        timeFrontBack: isNo12 ? null : defs.timeFrontBack,
        timeMid: isNo12 ? null : defs.timeMid,
      });
    }
  }, [selectedMachine, no1Group]);

  const handleSealQuarterFilterChange = async (nextYear: string, nextQuarter: string) => {
    setSealFilterYear(nextYear);
    setSealFilterQuarter(nextQuarter);
    setIsSyncingSheets(true);
    try {
      const db = await loadDatabaseService();
      const updated = await db.fetchSealTempRecords({
        year: nextYear === 'all' ? 'all' : Number(nextYear),
        quarter: nextQuarter as SealQuarter | 'all',
        line: '1kg',
      });
      if (Array.isArray(updated)) {
        setSealTempRecords(updated);
      }
    } catch (err) {
      console.warn('Quarter sheet fetch error:', err);
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleRefreshSealFromSheet = async () => {
    setIsSyncingSheets(true);
    try {
      const db = await loadDatabaseService();
      const updated = await db.fetchSealTempRecords({
        year: sealFilterYear === 'all' ? 'all' : Number(sealFilterYear),
        quarter: sealFilterQuarter as SealQuarter | 'all',
        line: '1kg',
      });
      setSealTempRecords(updated);
      showToast(`ดึงประวัติ Seal Temp ไลน์ 1 Kg จาก Google Sheet แล้ว (${updated.length} รายการ) ✔`);
    } catch (err) {
      console.warn('Manual Seal Temp sheet refresh error:', err);
      showToast('ไม่สามารถดึงข้อมูลจาก Google Sheet ได้ในขณะนี้');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleRefreshOeeFromSheet = async () => {
    setIsSyncingSheets(true);
    try {
      const db = await loadDatabaseService();
      const res = await db.fetchRecords(true, { line: '1kg' });
      setRecords(res.data);
      showToast(
        res.data.length > 0
          ? `ดึงประวัติ OEE จากชีต OEE_logs_1KG แล้ว (${res.data.length} รายการ) ✔`
          : 'ตรวจสอบชีต OEE_logs_1KG แล้ว (ยังไม่มีข้อมูลใน Google Sheet)'
      );
    } catch (err) {
      console.warn('Manual OEE sheet refresh error:', err);
      showToast('ไม่สามารถดึงข้อมูล OEE จาก Google Sheet ได้ในขณะนี้');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleBackupOeeToSheet = async () => {
    setIsBackingUpOee(true);
    try {
      const db = await loadDatabaseService();
      const res = await db.backupAllOeeToSheets({
        line: '1kg',
        localFallbackRecords: line1KgRecords,
      });
      if (res.count1Kg > 0) {
        showToast(
          `ส่งสำรองข้อมูล OEE ไลน์ 1 Kg ไปยังชีต OEE_logs_1KG แล้ว (${res.count1Kg} รายการ จาก ${res.source === 'firebase' ? 'Firebase' : 'แคชในเครื่อง'}) ✔`
        );
      } else if (res.quotaBlocked) {
        showToast('โควตาอ่าน Firebase วันนี้เต็มชั่วคราว (เมื่อรีเซ็ตแล้วกดสำรองอีกครั้งได้เลยครับ)');
      } else {
        showToast('ไม่พบข้อมูล OEE ไลน์ 1 Kg สำหรับสำรอง');
      }
    } catch (err) {
      console.warn('Backup OEE 1Kg error:', err);
      showToast('ไม่สามารถสำรองข้อมูล OEE ลง Google Sheet ได้ในขณะนี้');
    } finally {
      setIsBackingUpOee(false);
    }
  };

  const handleRefreshFilmFromSheet = async () => {
    setIsSyncingSheets(true);
    try {
      const db = await loadDatabaseService();
      const rows = await db.fetchFilmRollRecords({ line: '1kg', sheetOnly: true });
      setFilmRecords(rows);
      showToast(
        rows.length > 0
          ? `ดึงประวัติม้วนฟิล์มจากชีต FilmRoll_logs_1Kg แล้ว (${rows.length} รายการ) ✔`
          : 'ตรวจสอบชีต FilmRoll_logs_1Kg แล้ว (ยังไม่มีข้อมูลใน Google Sheet)'
      );
    } catch (err) {
      console.warn('Manual 1Kg Film Roll sheet refresh error:', err);
      showToast('ไม่สามารถดึงข้อมูลจากชีต FilmRoll_logs_1Kg ได้ในขณะนี้');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleBackupFilmToSheet = async () => {
    setIsBackingUpFilm(true);
    setFilmBackupProgress('กำลังเตรียมข้อมูล...');
    try {
      const db = await loadDatabaseService();
      const res = await db.backupAndMigrateFilmRollsToSheets({
        line: '1kg',
        localFallbackRecords: line1KgFilmRecords,
        onProgress: (done, total) => setFilmBackupProgress(`อัปโหลด ${done}/${total}...`),
      });
      if (res.count1Kg > 0) {
        const shrinkNote = res.migratedBase64Count > 0 ? ` • ย้ายรูปออกจาก Firebase ${res.migratedBase64Count} รายการ` : '';
        showToast(
          `สำรองม้วนฟิล์มไลน์ 1 Kg ลงชีต FilmRoll_logs_1Kg แล้ว (${res.count1Kg} รายการ${shrinkNote}) ✔`
        );
      } else if (res.quotaBlocked) {
        showToast('โควตาอ่าน Firebase วันนี้เต็มชั่วคราว (เมื่อรีเซ็ตแล้วกดย้ายรูปอีกครั้งได้เลยครับ)');
      } else {
        showToast('ไม่พบข้อมูลม้วนฟิล์มไลน์ 1 Kg สำหรับสำรอง');
      }
    } catch (err) {
      console.warn('Backup Film Roll 1Kg error:', err);
      showToast('ไม่สามารถสำรองข้อมูลม้วนฟิล์มลง Google Sheet ได้ในขณะนี้');
    } finally {
      setIsBackingUpFilm(false);
      setFilmBackupProgress('');
    }
  };

  const handleRefreshEventsFromSheet = async () => {
    setIsSyncingSheets(true);
    try {
      const db = await loadDatabaseService();
      const rows = await db.fetchDailyEvents({ line: '1kg', sheetOnly: true });
      setDailyEvents(rows);
      showToast(
        rows.length > 0
          ? `ดึงประวัติเหตุการณ์รายวันจากชีต Downtime_log_1KG แล้ว (${rows.length} รายการ) ✔`
          : 'ตรวจสอบชีต Downtime_log_1KG แล้ว (ยังไม่มีข้อมูลใน Google Sheet)'
      );
    } catch (err) {
      console.warn('Manual 1Kg Downtime sheet refresh error:', err);
      showToast('ไม่สามารถดึงข้อมูลจากชีต Downtime_log_1KG ได้ในขณะนี้');
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleBackupEventsToSheet = async () => {
    setIsBackingUpEvents(true);
    try {
      const db = await loadDatabaseService();
      const res = await db.backupAllDowntimeToSheets({
        line: '1kg',
        localFallbackRecords: line1KgDailyEvents,
      });
      if (res.count1Kg > 0) {
        showToast(
          `ส่งสำรองเหตุการณ์รายวัน 1 Kg ลงชีต Downtime_log_1KG แล้ว (${res.count1Kg} รายการ จาก ${res.source === 'firebase' ? 'Firebase' : 'แคชในเครื่อง'}) ✔`
        );
      } else if (res.quotaBlocked) {
        showToast('โควตาอ่าน Firebase วันนี้เต็มชั่วคราว (เมื่อรีเซ็ตแล้วกดสำรองอีกครั้งได้เลยครับ)');
      } else {
        showToast('ไม่พบข้อมูลเหตุการณ์รายวันไลน์ 1 Kg สำหรับสำรอง');
      }
    } catch (err) {
      console.warn('Backup Downtime 1Kg error:', err);
      showToast('ไม่สามารถสำรองข้อมูลเหตุการณ์รายวันลง Google Sheet ได้ในขณะนี้');
    } finally {
      setIsBackingUpEvents(false);
    }
  };

  const checkRange = (valStr: string, min: number, max: number) => {
    if (!valStr.trim()) return 'unknown';
    if (valStr.includes('-')) {
      const parts = valStr.split('-').map((s) => parseFloat(s.trim()));
      if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
        return parts[0] >= min && parts[1] <= max ? 'pass' : 'fail';
      }
    } else {
      const v = parseFloat(valStr);
      if (!isNaN(v)) {
        return v >= min && v <= max ? 'pass' : 'fail';
      }
    }
    return 'unknown';
  };

  const tfStatus = checkRange(tempFront, limits.tempFront[0], limits.tempFront[1]);
  const tbStatus = checkRange(tempBack, limits.tempBack[0], limits.tempBack[1]);
  const tmStatus = checkRange(tempMid, limits.tempMid[0], limits.tempMid[1]);
  const timeFbStatus = limits.timeFrontBack
    ? checkRange(timeFrontBack, limits.timeFrontBack[0], limits.timeFrontBack[1])
    : 'pass';
  const timeMStatus = limits.timeMid ? checkRange(timeMid, limits.timeMid[0], limits.timeMid[1]) : 'pass';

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
    const m = MACHINES.find((item) => item.id === selectedMachine)!;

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
      timeFrontBack: selectedMachine === 1 || selectedMachine === 2 ? null : timeFrontBack.trim() || null,
      timeFrontBackMin: limits.timeFrontBack?.[0] || null,
      timeFrontBackMax: limits.timeFrontBack?.[1] || null,
      timeFbStatus,
      timeMid: selectedMachine === 1 || selectedMachine === 2 ? null : timeMid.trim() || null,
      timeMidMin: limits.timeMid?.[0] || null,
      timeMidMax: limits.timeMid?.[1] || null,
      timeMStatus,
      lot: qc.lot,
      teflon: qc.teflon,
      packSealTop: qc.packSealTop,
      packSealMid: qc.packSealMid,
      packSealBot: qc.packSealBot,
      hole: qc.hole,
      targetKg: null,
      actualKg: null,
      goodKg: null,
      rejectKg: null,
      breakdownMin: 0,
      notes,
    };

    const updated = [newRec, ...records];
    const updatedSeal = [newRec, ...sealTempRecords];
    setRecords(updated);
    setSealTempRecords(updatedSeal);
    LocalCache.setLocalRecords([
      newRec,
      ...LocalCache.getLocalRecords().filter((r) => String(r.id) !== String(newRec.id)),
    ]);
    LocalCache.setLocalSealTempRecords([
      newRec,
      ...LocalCache.getLocalSealTempRecords().filter((r) => String(r.id) !== String(newRec.id)),
    ]);

    setModalDesc(
      `บันทึกข้อมูล ${m.name} เรียบร้อยแล้ว และกำลังส่งเข้า Google Sheet อัตโนมัติ`
    );
    setShowModal(true);

    setSpeed('');
    setTempFront('');
    setTempBack('');
    setTempMid('');
    setTimeFrontBack('');
    setTimeMid('');
    setQc({ lot: null, teflon: null, packSealTop: null, packSealMid: null, packSealBot: null, hole: null });
    setNotes('');

    try {
      const db = await loadDatabaseService();
      const saveRes = await db.submitSealTempRecord(newRec);
      if (saveRes.primary === 'sheet') {
        showToast(`ส่งข้อมูลเข้า Google Sheet (${saveRes.targetSheet}) แล้ว ✔`);
      } else {
        showToast(`บันทึกข้อมูลสำเร็จ (ซิงค์เข้า Sheet ${saveRes.targetSheet} ~5 วินาที) ✔`);
      }
    } catch {
      showToast('บันทึกลงแคชในเครื่องแล้ว (รอซิงค์เมื่อออนไลน์)');
    }
  };

  const handleDeleteSealRecord = async (record: InspectionRecord) => {
    const targetId = String(record._docId || record.id);
    const matchesTarget = (r: InspectionRecord) =>
      String(r.id) === String(record.id) || String(r._docId || r.id) === targetId;

    setSealTempRecords((prev) => prev.filter((r) => !matchesTarget(r)));
    setRecords((prev) => prev.filter((r) => !matchesTarget(r)));
    LocalCache.setLocalSealTempRecords(LocalCache.getLocalSealTempRecords().filter((r) => !matchesTarget(r)));
    LocalCache.setLocalRecords(LocalCache.getLocalRecords().filter((r) => !matchesTarget(r)));

    const db = await loadDatabaseService();
    await db.deleteSealTempRecord(record);
    showToast('ลบรายการ Seal Temp แล้ว ✔');
  };

  const activeMachineObj = MACHINES.find((m) => m.id === selectedMachine) || MACHINES[0];

  const appBg = 'bg-pink-50 text-slate-800';
  const navbarBg = 'bg-white/85 border-white/85 shadow-glass glass-sheen mobile-nav-glass';
  const cardBg = 'bg-white/88 border-white/85 shadow-glass glass-panel';
  const subCardBg =
    'bg-white/80 border-white/80 text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]';
  const inputBg =
    'bg-white/92 border-slate-200/80 text-slate-900 placeholder-slate-400 focus:bg-white focus:ring-2 focus:ring-cyan-500/35 focus:border-cyan-500 shadow-inner';
  const textMuted = 'text-slate-500';
  const navDockBg = 'bg-white/75 border-white/80 backdrop-blur-xl';

  const line1KgRecords = useMemo(
    () => records.filter((r) => !isDemerMachineName(r.machine ?? (r as any)['เครื่องจักร'] ?? '')),
    [records]
  );
  const line1KgSealTempRecords = useMemo(
    () => sealTempRecords.filter((r) => !isDemerMachineName(r.machine ?? (r as any)['เครื่องจักร'] ?? '')),
    [sealTempRecords]
  );
  const line1KgFilmRecords = useMemo(
    () => filmRecords.filter((fr) => !isDemerMachineName(fr.machine ?? '')),
    [filmRecords]
  );
  const line1KgDailyEvents = useMemo(
    () => dailyEvents.filter((ev) => !isDemerMachineName(ev.machine ?? '')),
    [dailyEvents]
  );

  const recentSealLogs = useMemo(
    () =>
      line1KgSealTempRecords.length > 0
        ? line1KgSealTempRecords
        : line1KgRecords.filter((r) => r.recordType === 'sealTemp' || (!r.recordType && r.tempFront != null)),
    [line1KgSealTempRecords, line1KgRecords]
  );

  const [twoHourNow, setTwoHourNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setTwoHourNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);

  const currentTwoHourSummary = useMemo(
    () =>
      computeTwoHourSchedule({
        records: recentSealLogs,
        machineName: activeMachineObj.name,
        scope: 'machine',
        targetDate: getLocalTodayYMD(twoHourNow),
        shift,
        shiftType,
        now: twoHourNow,
      }),
    [recentSealLogs, activeMachineObj.name, shift, shiftType, twoHourNow]
  );

  return (
    <div className={`min-h-screen ${appBg} font-sans relative overflow-x-hidden transition-colors duration-300`}>
      {/* Background Image (compressed pink-smoke-bg.webp ~31KB) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none bg-cover bg-center bg-no-repeat animate-glass-bg"
        style={{ backgroundImage: "url('./assets/aistudio/pink-smoke-bg.webp')" }}
      />
      {/* Subtle Atmospheric Glass Scrim & Desktop Ambient Orbs */}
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
        {/* Main Header Navbar */}
        <header className={`sticky top-0 z-50 md:backdrop-blur-2xl border-b ${navbarBg}`}>
          <div className="max-w-7xl mx-auto px-4 md:px-6 py-2.5 flex items-center justify-between gap-3">
            <div
              onClick={() => setCurrentView('form')}
              className="flex items-center gap-3 cursor-pointer group select-none min-w-0"
            >
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onBackToMain();
                }}
                title="กลับหน้าหลัก"
                aria-label="กลับหน้าหลัก Smart Packing"
                className="relative w-11 h-11 md:w-12 md:h-12 rounded-2xl flex items-center justify-center text-white shadow-lg shadow-blue-500/25 ring-2 ring-white/80 transition-transform duration-300 hover:scale-105 active:scale-95 shrink-0"
                style={{ background: 'linear-gradient(135deg, #3498db 0%, #6366f1 55%, #8e44ad 100%)' }}
              >
                <Factory className="w-6 h-6 text-white drop-shadow-sm" />
              </a>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h1 className="text-[17px] sm:text-lg md:text-[21px] font-bold font-brand leading-tight flex items-center gap-1.5 text-slate-900">
                    <span className="animate-brand-reveal text-slate-900 tracking-[-0.02em] transition-transform duration-200 ease-out group-hover:translate-x-0.5">
                      1 Kg Packing
                    </span>
                    <span className="relative inline-flex items-center italic font-bold tracking-tight transition-transform duration-200 ease-out group-hover:scale-105">
                      <span
                        className="bg-clip-text text-transparent pr-0.5"
                        style={{
                          backgroundImage: 'linear-gradient(120deg, #0284c7 0%, #6366f1 50%, #ec4899 100%)',
                        }}
                      >
                        Form
                      </span>
                      <span aria-hidden="true" className="brand-beam-track">
                        <span className="brand-beam-runner" />
                      </span>
                    </span>
                  </h1>
                </div>
                <p className="text-[11px] md:text-xs font-semibold text-slate-500 leading-tight mt-0.5 truncate">
                  ระบบควบคุม OEE และคุณภาพเครื่องบรรจุ 1Kg
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Desktop Navigation Dock */}
              <nav
                onMouseLeave={() => setHoveredNav(null)}
                className={`hidden md:flex relative items-center p-1.5 rounded-2xl border gap-1 shadow-inner ${navDockBg}`}
              >
                {[
                  {
                    key: 'form',
                    label: 'บันทึก Seal Temp',
                    icon: (
                      <ClipboardEdit
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
                          targetNavKey === 'form' ? 'text-white' : 'text-blue-600'
                        }`}
                      />
                    ),
                  },
                  {
                    key: 'oee',
                    label: 'บันทึก OEE',
                    icon: (
                      <FileSpreadsheet
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
                          targetNavKey === 'oee' ? 'text-white' : 'text-emerald-600'
                        }`}
                      />
                    ),
                  },
                  {
                    key: 'film',
                    label: 'บันทึกม้วนฟิล์ม',
                    icon: (
                      <svg
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
                          targetNavKey === 'film' ? 'text-white' : 'text-purple-600'
                        }`}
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
                    ),
                  },
                  {
                    key: 'events',
                    label: 'เหตุการณ์รายวัน',
                    icon: (
                      <AlertTriangle
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
                          targetNavKey === 'events' ? 'text-white' : 'text-amber-600'
                        }`}
                      />
                    ),
                  },
                  {
                    key: 'dashboard',
                    label: 'แดชบอร์ด',
                    icon: (
                      <Award
                        className={`w-3.5 h-3.5 transition-colors duration-300 ${
                          targetNavKey === 'dashboard' ? 'text-white' : 'text-indigo-500'
                        }`}
                      />
                    ),
                  },
                ].map((item) => {
                  const isHighlighted = targetNavKey === item.key;
                  return (
                    <button
                      key={item.key}
                      ref={(el) => {
                        navBtnRefs.current[item.key] = el;
                      }}
                      onClick={() => setCurrentView(item.key as any)}
                      onMouseEnter={() => setHoveredNav(item.key)}
                      className={`relative z-10 flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition-colors duration-300 whitespace-nowrap ${
                        isHighlighted ? 'text-white' : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      {item.icon} {item.label}
                    </button>
                  );
                })}
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 bottom-1.5 rounded-xl pointer-events-none transition-all duration-300 ease-out shadow-md z-0"
                  style={{
                    left: `${navIndicatorStyle.left}px`,
                    width: `${navIndicatorStyle.width}px`,
                    opacity: navIndicatorStyle.opacity,
                    background: 'linear-gradient(to right, #3498db, #8e44ad)',
                  }}
                />
              </nav>

              <button
                type="button"
                onClick={onBackToMain}
                title="กลับหน้าหลัก"
                className="group relative overflow-hidden cursor-pointer flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border border-white/85 bg-white/85 text-slate-700 hover:text-white hover:border-indigo-400/70 text-xs font-bold shadow-sm hover:shadow-lg hover:shadow-indigo-500/30 hover:-translate-y-0.5 hover:scale-[1.03] active:scale-95 active:translate-y-0 transition-all duration-300 ease-out"
              >
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300 ease-out bg-gradient-to-r from-[#3498db] via-indigo-600 to-[#8e44ad]"
                />
                <Home className="relative z-10 w-3.5 h-3.5 text-indigo-600 group-hover:text-white group-hover:scale-110 group-hover:-translate-x-0.5 transition-all duration-300" />
                <span className="relative z-10 hidden sm:inline">หน้าหลัก</span>
              </button>
            </div>
          </div>
        </header>

        {/* =========================================================
            VIEW 1: SMART DATA ENTRY FORM (Seal Temp)
           ========================================================= */}
        {currentView === 'form' && (
          <main key="view-form" className="flex-1 p-4 md:p-6 space-y-5 animate-view-enter">
            {/* Active Context Banner */}
            <section className={`rounded-3xl backdrop-blur-2xl border p-4 sm:p-5 glass-sheen transition-all duration-300 space-y-3.5 ${cardBg}`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3.5">
                <div className="flex items-center gap-3">
                  <div
                    className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 transition-colors duration-300"
                    style={{ backgroundColor: `${activeMachineObj.color}20`, color: activeMachineObj.color }}
                  >
                    <SlidersHorizontal className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-tight font-display">
                        บันทึกพารามิเตอร์
                      </h2>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-black bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-sm shadow-amber-500/30">
                        <BellRing className="w-3.5 h-3.5 animate-pulse" />
                        <span>ตรวจเช็คทุก 2 ชม.</span>
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-medium mt-0.5">
                      ตรวจสอบและบันทึกค่ามาตรฐานเครื่องบรรจุประจำกะ (กำหนดตรวจทุก 2 ชั่วโมง)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 justify-between md:justify-end">
                  <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100/90 border border-slate-200/80 shadow-inner">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    <span className="font-mono text-xs font-semibold text-slate-700 tracking-tight">
                      <LiveClock />
                    </span>
                  </div>

                  <div
                    className="flex items-center justify-center gap-3 px-4 py-2 rounded-2xl text-white transition-all duration-300"
                    style={{
                      backgroundColor: activeMachineObj.color,
                      boxShadow: `0 10px 24px -6px ${activeMachineObj.color}75`,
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

              {/* Compact 2-Hour Inspection Alert Bar */}
              {(() => {
                const curSlot = currentTwoHourSummary.currentSlot;
                const isCheckedNow = curSlot.status === 'checked';
                return (
                  <div
                    className={`rounded-xl border px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 transition-all ${
                      isCheckedNow
                        ? 'bg-emerald-50/90 border-emerald-300 text-emerald-950'
                        : 'bg-gradient-to-r from-amber-50 via-orange-50 to-rose-50 border-amber-400 text-amber-950 shadow-2xs'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isCheckedNow
                            ? 'bg-emerald-500 text-white'
                            : 'bg-amber-500 text-white'
                        }`}
                      >
                        {isCheckedNow ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlarmClock className="w-3.5 h-3.5 animate-pulse" />
                        )}
                      </div>
                      <span className="text-[11px] sm:text-xs font-black font-display truncate">
                        {isCheckedNow
                          ? `รอบ ${curSlot.shortLabel} น. No.${activeMachineObj.id} ตรวจแล้ว (${curSlot.latestTime || '-'} น.)`
                          : `เตือนตรวจทุก 2 ชม. • รอบ ${curSlot.shortLabel} น. No.${activeMachineObj.id} ยังไม่ได้ตรวจ! (เหลือ ${currentTwoHourSummary.remainingMinutesInCurrentSlot} น.)`}
                      </span>
                    </div>

                    <span
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-black font-mono border shrink-0 ${
                        isCheckedNow
                          ? 'bg-white text-emerald-700 border-emerald-300'
                          : 'bg-rose-600 text-white border-rose-700'
                      }`}
                    >
                      {isCheckedNow ? `✔ ตรวจแล้ว (${currentTwoHourSummary.checkedCount} รอบ)` : `⏰ รอตรวจ ${curSlot.compactLabel}`}
                    </span>
                  </div>
                );
              })()}
            </section>

            {/* 2-Hour Schedule Indicator Card */}
            <SealTwoHourIndicatorCard
              records={recentSealLogs}
              selectedMachine={selectedMachine}
              shift={shift}
              shiftType={shiftType}
              now={twoHourNow}
              cardBg={cardBg}
              machines={MACHINES}
            />

            {/* View Switcher Tabs */}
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
                    formSubTab === 'history' ? 'bg-white/25 text-white' : 'bg-slate-200/90 text-slate-700'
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

            <div key={`form-sub-${formSubTab}`} className="animate-subtab-enter">
              {formSubTab === 'dashboard' && (
                <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดกราฟสถานะเครื่องจักร..." cardBg={cardBg} />}>
                  <MachineTrendPanel
                    records={line1KgRecords}
                    sealTempRecords={line1KgSealTempRecords}
                    selectedMachine={selectedMachine}
                    setSelectedMachine={setSelectedMachine}
                    customSpeedSpecs={MACHINE_SPEED_SPECS}
                    cardBg={cardBg}
                    inputBg={inputBg}
                    textMuted={textMuted}
                    machines={MACHINES}
                  />
                </Suspense>
              )}

              {formSubTab === 'history' && (
                <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดประวัติ Seal Temp..." cardBg={cardBg} />}>
                  <SealHistoryView
                    recentSealLogs={recentSealLogs}
                    records={line1KgRecords}
                    sealFilterYear={sealFilterYear}
                    setSealFilterYear={setSealFilterYear}
                    sealFilterQuarter={sealFilterQuarter}
                    setSealFilterQuarter={setSealFilterQuarter}
                    sealFilterDate={sealFilterDate}
                    setSealFilterDate={setSealFilterDate}
                    sealFilterMachine={sealFilterMachine}
                    setSealFilterMachine={setSealFilterMachine}
                    sealFilterShift={sealFilterShift}
                    setSealFilterShift={setSealFilterShift}
                    sealFilterOperator={sealFilterOperator}
                    setSealFilterOperator={setSealFilterOperator}
                    onQuarterFilterChange={handleSealQuarterFilterChange}
                    onRefreshFromSheet={handleRefreshSealFromSheet}
                    isSyncingSheet={isSyncingSheets}
                    sheetSubtitle="ดึงประวัติสำรองจาก Google Sheet (TPM_Logs & ชีตแยก 4 ไตรมาส/ปี)"
                    onDeleteRecord={handleDeleteSealRecord}
                    showToast={showToast}
                    cardBg={cardBg}
                    machines={MACHINES}
                  />
                </Suspense>
              )}

              {formSubTab === 'form' && (
                <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                  {/* Card 1: Shift & Operator & Machine Selector */}
                  <div className={`rounded-3xl backdrop-blur-xl border p-5 sm:p-6 flex flex-col gap-5 ${cardBg}`}>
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
                        {MACHINES.map((m) => {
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
                              className={`relative overflow-hidden py-2.5 px-2 rounded-2xl font-bold text-xs sm:text-sm transition-all duration-200 flex items-center justify-center gap-1.5 border active:scale-95 ${
                                isSelected
                                  ? 'scale-[1.02]'
                                  : 'bg-slate-50/90 border-slate-200/80 text-slate-700 hover:bg-white hover:border-slate-300'
                              }`}
                            >
                              <span
                                className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full transition-all"
                                style={{ backgroundColor: m.color }}
                              ></span>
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
                          { key: 'C', label: 'กะ C', gradient: 'from-emerald-600 to-teal-600 shadow-emerald-500/25' },
                        ].map((sh) => (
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
                          onChange={(e) => setOperator(e.target.value)}
                          required
                          className={`w-full appearance-none border rounded-2xl py-3 pl-10 pr-9 text-xs sm:text-sm font-semibold transition-all cursor-pointer focus:outline-none ${inputBg}`}
                        >
                          <option value="">-- กรุณาเลือกรายชื่อผู้ตรวจสอบ --</option>
                          {INSPECTORS.map((ins) => (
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
                          const setTarget = MACHINE_SPEED_SPECS[selectedMachine]?.set ?? 45;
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
                            const curr = parseFloat(speed) || (MACHINE_SPEED_SPECS[selectedMachine]?.set ?? 30);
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
                            onChange={(e) => setSpeed(e.target.value)}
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
                            const curr = parseFloat(speed) || (MACHINE_SPEED_SPECS[selectedMachine]?.set ?? 30);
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
                          onChange={(e) => setNo1Group(e.target.value as any)}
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
                          <span className="flex items-center gap-1.5">
                            <Thermometer className="w-4 h-4 text-rose-500" />{' '}
                            {selectedMachine === 1 || selectedMachine === 2 ? 'ซีลบน' : 'ซีลหน้า'}{' '}
                            <span className="text-rose-500">*</span>
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                              tfStatus === 'pass'
                                ? 'bg-emerald-100 text-emerald-700'
                                : tfStatus === 'fail'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {tfStatus === 'pass' ? '✔ ปกติ' : tfStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            value={tempFront}
                            onChange={(e) => setTempFront(e.target.value)}
                            placeholder="เช่น 185"
                            required
                            className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">
                            °C
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Min:</span>
                            <input
                              type="number"
                              value={limits.tempFront[0]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempFront: [val, prev.tempFront[1]] }));
                              }}
                              className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                            />
                          </div>
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Max:</span>
                            <input
                              type="number"
                              value={limits.tempFront[1]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempFront: [prev.tempFront[0], val] }));
                              }}
                              className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Back/Bot Temp */}
                      <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span className="flex items-center gap-1.5">
                            <Flame className="w-4 h-4 text-orange-500" />{' '}
                            {selectedMachine === 1 || selectedMachine === 2 ? 'ซีลล่าง' : 'ซีลหลัง'}{' '}
                            <span className="text-rose-500">*</span>
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                              tbStatus === 'pass'
                                ? 'bg-emerald-100 text-emerald-700'
                                : tbStatus === 'fail'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {tbStatus === 'pass' ? '✔ ปกติ' : tbStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            value={tempBack}
                            onChange={(e) => setTempBack(e.target.value)}
                            placeholder="เช่น 185"
                            required
                            className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">
                            °C
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Min:</span>
                            <input
                              type="number"
                              value={limits.tempBack[0]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempBack: [val, prev.tempBack[1]] }));
                              }}
                              className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                            />
                          </div>
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Max:</span>
                            <input
                              type="number"
                              value={limits.tempBack[1]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempBack: [prev.tempBack[0], val] }));
                              }}
                              className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Mid Temp */}
                      <div className={`border p-3.5 rounded-2xl flex flex-col gap-2.5 ${subCardBg}`}>
                        <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                          <span className="flex items-center gap-1.5">
                            <Thermometer className="w-4 h-4 text-emerald-500" /> ซีลกลาง <span className="text-rose-500">*</span>
                          </span>
                          <span
                            className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                              tmStatus === 'pass'
                                ? 'bg-emerald-100 text-emerald-700'
                                : tmStatus === 'fail'
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-slate-200/80 text-slate-600'
                            }`}
                          >
                            {tmStatus === 'pass' ? '✔ ปกติ' : tmStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            value={tempMid}
                            onChange={(e) => setTempMid(e.target.value)}
                            placeholder="เช่น 180"
                            required
                            className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                          />
                          <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">
                            °C
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Min:</span>
                            <input
                              type="number"
                              value={limits.tempMid[0]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempMid: [val, prev.tempMid[1]] }));
                              }}
                              className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                            />
                          </div>
                          <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                            <span className="text-slate-400 font-semibold">Max:</span>
                            <input
                              type="number"
                              value={limits.tempMid[1]}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setLimits((prev) => ({ ...prev, tempMid: [prev.tempMid[0], val] }));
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
                            <span className="flex items-center gap-1.5">
                              <Gauge className="w-4 h-4 text-blue-600" /> แช่จอหน้า-หลัง <span className="text-rose-500">*</span>
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                                timeFbStatus === 'pass'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : timeFbStatus === 'fail'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-200/80 text-slate-600'
                              }`}
                            >
                              {timeFbStatus === 'pass' ? '✔ ปกติ' : timeFbStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                            </span>
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              value={timeFrontBack}
                              onChange={(e) => setTimeFrontBack(e.target.value)}
                              placeholder={
                                limits.timeFrontBack
                                  ? `เช่น ${limits.timeFrontBack[0]}-${limits.timeFrontBack[1]}`
                                  : 'เช่น 120-360'
                              }
                              required
                              className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">
                              ms
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                            <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                              <span className="text-slate-400 font-semibold">Min:</span>
                              <input
                                type="number"
                                value={limits.timeFrontBack?.[0] || 0}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setLimits((prev) => ({
                                    ...prev,
                                    timeFrontBack: [val, prev.timeFrontBack?.[1] || 0],
                                  }));
                                }}
                                className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                              />
                            </div>
                            <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                              <span className="text-slate-400 font-semibold">Max:</span>
                              <input
                                type="number"
                                value={limits.timeFrontBack?.[1] || 0}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setLimits((prev) => ({
                                    ...prev,
                                    timeFrontBack: [prev.timeFrontBack?.[0] || 0, val],
                                  }));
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
                            <span className="flex items-center gap-1.5">
                              <Gauge className="w-4 h-4 text-blue-600" /> แช่จอกลาง <span className="text-rose-500">*</span>
                            </span>
                            <span
                              className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full ${
                                timeMStatus === 'pass'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : timeMStatus === 'fail'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-slate-200/80 text-slate-600'
                              }`}
                            >
                              {timeMStatus === 'pass' ? '✔ ปกติ' : timeMStatus === 'fail' ? '✘ หลุด' : 'รอระบุ'}
                            </span>
                          </div>
                          <div className="relative">
                            <input
                              type="text"
                              value={timeMid}
                              onChange={(e) => setTimeMid(e.target.value)}
                              placeholder={
                                limits.timeMid
                                  ? `เช่น ${limits.timeMid[0]}-${limits.timeMid[1]}`
                                  : 'เช่น 120-360'
                              }
                              required
                              className={`w-full border rounded-2xl h-11 pl-3.5 pr-10 text-base font-bold font-mono focus:outline-none transition-all ${inputBg}`}
                            />
                            <span className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-xs font-semibold text-slate-400">
                              ms
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-1.5 text-[10px] text-slate-500 font-mono font-bold">
                            <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                              <span className="text-slate-400 font-semibold">Min:</span>
                              <input
                                type="number"
                                value={limits.timeMid?.[0] || 0}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setLimits((prev) => ({
                                    ...prev,
                                    timeMid: [val, prev.timeMid?.[1] || 0],
                                  }));
                                }}
                                className="w-full text-right font-mono font-bold text-slate-800 bg-transparent focus:outline-none text-[11px]"
                              />
                            </div>
                            <div className="flex items-center gap-1 bg-white/90 border border-slate-200 rounded-xl px-2.5 py-1">
                              <span className="text-slate-400 font-semibold">Max:</span>
                              <input
                                type="number"
                                value={limits.timeMid?.[1] || 0}
                                onChange={(e) => {
                                  const val = parseFloat(e.target.value) || 0;
                                  setLimits((prev) => ({
                                    ...prev,
                                    timeMid: [prev.timeMid?.[0] || 0, val],
                                  }));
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
                        <ListCheck className="w-4 h-4 text-blue-600" /> Quality & Package Verification{' '}
                        <span className="text-rose-500">*</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {[
                          { key: 'lot', label: '🏷️ Lot No.' },
                          { key: 'teflon', label: '🛠️ เทปล่อน' },
                          { key: 'packSealTop', label: '📦 Seal (บน)' },
                          { key: 'packSealMid', label: '📦 Seal (กลาง)' },
                          { key: 'packSealBot', label: '📦 Seal (ล่าง)' },
                          { key: 'hole', label: '🎯 ตำแหน่งรูเข็ม' },
                        ].map((item) => {
                          const val = (qc as any)[item.key];
                          return (
                            <div key={item.key} className={`border p-3 rounded-2xl flex flex-col gap-2 ${subCardBg}`}>
                              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <CheckSquare className="w-3.5 h-3.5 text-blue-600" /> {item.label}{' '}
                                <span className="text-rose-500">*</span>
                              </span>
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => setQc({ ...qc, [item.key]: val === 'pass' ? null : 'pass' })}
                                  className={`relative overflow-hidden py-2 px-3 rounded-2xl text-xs font-semibold transition-all duration-150 border flex items-center justify-center gap-1 active:scale-90 ${
                                    val === 'pass'
                                      ? 'bg-emerald-500 text-white border-emerald-500 shadow-md shadow-emerald-500/30 animate-qc-pop'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-emerald-50/60 hover:border-emerald-200'
                                  }`}
                                >
                                  <span className="relative z-10">✔</span>
                                  <span className="relative z-10">ผ่าน</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQc({ ...qc, [item.key]: val === 'fail' ? null : 'fail' })}
                                  className={`relative overflow-hidden py-2 px-3 rounded-2xl text-xs font-semibold transition-all duration-150 border flex items-center justify-center gap-1 active:scale-90 ${
                                    val === 'fail'
                                      ? 'bg-rose-500 text-white border-rose-500 shadow-md shadow-rose-500/30 animate-qc-pop'
                                      : 'bg-white text-slate-600 border-slate-200 hover:bg-rose-50/60 hover:border-rose-200'
                                  }`}
                                >
                                  <span className="relative z-10">✘</span>
                                  <span className="relative z-10">ไม่ผ่าน</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Notes */}
                    <div className="space-y-1.5">
                      <label className="text-xs sm:text-sm font-semibold text-slate-700 block">
                        📝 หมายเหตุเพิ่มเติม (Notes)
                      </label>
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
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
                          setQc({
                            lot: null,
                            teflon: null,
                            packSealTop: null,
                            packSealMid: null,
                            packSealBot: null,
                            hole: null,
                          });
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
            </div>
          </main>
        )}

        {/* =========================================================
            VIEW 2: OEE RECORDING VIEW (Lazy)
           ========================================================= */}
        {currentView === 'oee' && (
          <main key="view-oee" className="flex-1 p-4 md:p-6 animate-view-enter">
            <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดหน้าบันทึก OEE..." cardBg={cardBg} />}>
              <OeeView
                oeeSubTab={oeeSubTab}
                setOeeSubTab={setOeeSubTab}
                records={line1KgRecords}
                setRecords={setRecords}
                dailyEvents={line1KgDailyEvents}
                selectedMachine={selectedMachine}
                setSelectedMachine={setSelectedMachine}
                shift={shift}
                setShift={setShift}
                shiftType={shiftType}
                setShiftType={setShiftType}
                operator={operator}
                setOperator={setOperator}
                reportDate={reportDate}
                setReportDate={setReportDate}
                customSpeedSpecs={MACHINE_SPEED_SPECS}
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
                onSavedSuccess={(msg) => {
                  setModalDesc(msg);
                  setShowModal(true);
                }}
                onRefreshFromSheet={handleRefreshOeeFromSheet}
                onBackupToSheet={handleBackupOeeToSheet}
                isSyncingSheet={isSyncingSheets}
                isBackingUpSheet={isBackingUpOee}
                targetSheetName="OEE_logs_1KG"
                sheetSubtitle="บันทึกและดึงประวัติสำรองแยกเฉพาะชีต OEE_logs_1KG ใน Google Sheet"
                cardBg={cardBg}
                inputBg={inputBg}
                machines={MACHINES}
              />
            </Suspense>
          </main>
        )}

        {/* =========================================================
            VIEW 3: FILM ROLL INSPECTION VIEW (Lazy)
           ========================================================= */}
        {currentView === 'film' && (
          <main key="view-film" className="flex-1 p-4 md:p-6 animate-view-enter">
            <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดหน้าบันทึกม้วนฟิล์ม..." cardBg={cardBg} />}>
              <FilmRollView
                filmSubTab={filmSubTab}
                setFilmSubTab={setFilmSubTab}
                filmRecords={line1KgFilmRecords}
                setFilmRecords={setFilmRecords}
                defaultOperator={operator}
                showToast={showToast}
                onPreviewPhoto={setPreviewFilmPhoto}
                cardBg={cardBg}
                inputBg={inputBg}
                machines={MACHINES}
                defaultMachineId={1}
                onRefreshFromSheet={handleRefreshFilmFromSheet}
                onBackupAndMigrateToSheet={handleBackupFilmToSheet}
                isSyncingSheet={isSyncingSheets}
                isBackingUpSheet={isBackingUpFilm}
                backupProgressText={filmBackupProgress}
                targetSheetName="FilmRoll_logs_1Kg"
                sheetSubtitle="อัปโหลดรูปป้าย Tag เข้า Google Drive + บันทึก/ดึงประวัติจากชีต FilmRoll_logs_1Kg อัตโนมัติ (ประหยัดโควต้า Firebase)"
              />
            </Suspense>
          </main>
        )}

        {/* =========================================================
            VIEW 4: DAILY EVENTS & DOWNTIME FORM (Lazy)
           ========================================================= */}
        {currentView === 'events' && (
          <main key="view-events" className="flex-1 p-4 md:p-6 space-y-5 animate-view-enter">
            <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดฟอร์มบันทึกเหตุการณ์ในวัน..." cardBg={cardBg} />}>
              <DailyEventView
                events={line1KgDailyEvents}
                setEvents={setDailyEvents}
                inspectors={INSPECTORS}
                cardBg={cardBg}
                inputBg={inputBg}
                showToast={showToast}
                onSavedSuccess={(msg) => {
                  setModalDesc(msg);
                  setShowModal(true);
                }}
                getDefaultShiftTypeByDate={getDefaultShiftTypeByDate}
                defaultOperator={operator}
                onRefreshFromSheet={handleRefreshEventsFromSheet}
                onBackupToSheet={handleBackupEventsToSheet}
                isSyncingSheet={isSyncingSheets}
                isBackingUpSheet={isBackingUpEvents}
                targetSheetName="Downtime_log_1KG"
                sheetSubtitle="บันทึกและดึงประวัติเหตุการณ์/เวลาหยุดเครื่อง ไลน์ 1 Kg จากชีต Downtime_log_1KG อัตโนมัติ"
              />
            </Suspense>
          </main>
        )}

        {/* =========================================================
            VIEW 5: PREDICTIVE DASHBOARD (Lazy)
           ========================================================= */}
        {currentView === 'dashboard' && (
          <main key="view-dashboard" className="flex-1 p-4 md:p-6 space-y-6 animate-view-enter">
            <Suspense fallback={<ViewLoadingFallback label="กำลังโหลดแดชบอร์ด..." cardBg={cardBg} />}>
              <DashboardView
                dashSubTab={dashSubTab}
                setDashSubTab={setDashSubTab}
                records={line1KgRecords}
                sealTempRecords={line1KgSealTempRecords}
                filmRecords={line1KgFilmRecords}
                selectedMachine={selectedMachine}
                setSelectedMachine={setSelectedMachine}
                customSpeedSpecs={MACHINE_SPEED_SPECS}
                statsFilterYear={statsFilterYear}
                setStatsFilterYear={setStatsFilterYear}
                statsFilterDate={statsFilterDate}
                setStatsFilterDate={setStatsFilterDate}
                statsFilterMachine={statsFilterMachine}
                setStatsFilterMachine={setStatsFilterMachine}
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
                inputBg={inputBg}
                textMuted={textMuted}
                machines={MACHINES}
              />
            </Suspense>
          </main>
        )}

        {/* Mobile Bottom Tabbar */}
        <nav
          onMouseLeave={() => setMobileHoveredNav(null)}
          className="md:hidden fixed bottom-0 left-0 right-0 z-50 border-t flex px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] justify-around items-center shadow-[0_-8px_32px_rgba(15,23,42,0.12)] bg-white/90 border-white/85 glass-sheen mobile-nav-glass"
        >
          {[
            {
              key: 'form',
              label: 'ตรวจเช็ค',
              icon: (
                <ClipboardEdit
                  className={`w-6 h-6 transition-colors duration-200 ${
                    mobileTargetNavKey === 'form' ? 'text-white' : 'text-blue-600'
                  }`}
                />
              ),
            },
            {
              key: 'oee',
              label: 'บันทึก OEE',
              icon: (
                <FileSpreadsheet
                  className={`w-6 h-6 transition-colors duration-200 ${
                    mobileTargetNavKey === 'oee' ? 'text-white' : 'text-emerald-600'
                  }`}
                />
              ),
            },
            {
              key: 'film',
              label: 'ม้วนฟิล์ม',
              icon: (
                <svg
                  className={`w-6 h-6 transition-colors duration-200 ${
                    mobileTargetNavKey === 'film' ? 'text-white' : 'text-purple-600'
                  }`}
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="12" cy="12" r="9" />
                  <circle cx="12" cy="12" r="3.5" />
                  <line x1="12" y1="3" x2="12" y2="8.5" />
                </svg>
              ),
            },
            {
              key: 'events',
              label: 'เหตุการณ์',
              icon: (
                <AlertTriangle
                  className={`w-6 h-6 transition-colors duration-200 ${
                    mobileTargetNavKey === 'events' ? 'text-white' : 'text-amber-600'
                  }`}
                />
              ),
            },
            {
              key: 'dashboard',
              label: 'แดชบอร์ด',
              icon: (
                <TrendingUp
                  className={`w-6 h-6 transition-colors duration-200 ${
                    mobileTargetNavKey === 'dashboard' ? 'text-white' : 'text-emerald-500'
                  }`}
                />
              ),
            },
          ].map((item) => {
            const isHighlighted = mobileTargetNavKey === item.key;
            return (
              <button
                key={item.key}
                type="button"
                ref={(el) => {
                  mobileNavBtnRefs.current[item.key] = el;
                }}
                onClick={() => {
                  setMobileHoveredNav(null);
                  setCurrentView(item.key as any);
                }}
                onMouseEnter={() => setMobileHoveredNav(item.key)}
                className={`relative z-10 flex flex-col items-center justify-center gap-1 text-[10px] font-bold px-2.5 py-2 min-h-[44px] rounded-xl transition-transform duration-150 active:scale-92 ${
                  isHighlighted ? 'text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span
                  className={`inline-flex items-center justify-center transition-transform duration-200 ${
                    isHighlighted ? 'scale-110 -translate-y-0.5 drop-shadow-[0_2px_8px_rgba(255,255,255,0.75)]' : ''
                  }`}
                >
                  {item.icon}
                </span>
                <span className="leading-none whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
          <span
            aria-hidden="true"
            className="absolute top-1.5 bottom-1.5 rounded-xl pointer-events-none transition-all duration-300 ease-out shadow-md z-0"
            style={{
              left: `${mobileNavIndicatorStyle.left}px`,
              width: `${mobileNavIndicatorStyle.width}px`,
              opacity: mobileNavIndicatorStyle.opacity,
              background: 'linear-gradient(to right, #3498db, #8e44ad)',
            }}
          />
        </nav>
      </div>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 border px-5 py-2.5 rounded-full text-xs font-black shadow-2xl flex items-center gap-2 bg-slate-900 text-white border-blue-500 shadow-blue-500/20 animate-toast-in">
          <Sparkles className="w-4 h-4 text-blue-400 animate-spin" /> {toastMsg}
        </div>
      )}

      {/* Success Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="border rounded-3xl p-6 max-w-sm w-full text-center shadow-2xl space-y-3 bg-white border-slate-300 text-slate-900 animate-modal-pop">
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
          </div>
        </div>
      )}

      {/* Film Roll Photo Preview Modal */}
      {previewFilmPhoto && (
        <div
          onClick={() => setPreviewFilmPhoto(null)}
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-4 max-w-lg w-full shadow-2xl space-y-3 border border-slate-200 animate-modal-pop"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black text-slate-800 truncate">{previewFilmPhoto.title}</h4>
              <div className="flex items-center gap-1.5 shrink-0">
                {previewFilmPhoto.driveUrl && (
                  <a
                    href={previewFilmPhoto.driveUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Google Drive</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewFilmPhoto(null)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black"
                >
                  ปิด ✕
                </button>
              </div>
            </div>
            <div className="rounded-2xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center min-h-[180px] max-h-[70vh]">
              <DriveTagImage
                src={previewFilmPhoto.driveUrl || previewFilmPhoto.url}
                alt="Film Roll Tag Preview"
                loading="eager"
                className="max-w-full max-h-[68vh] object-contain"
                fallbackClassName="w-full h-52 flex items-center justify-center text-purple-400 bg-purple-50"
                iconClassName="w-10 h-10"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
