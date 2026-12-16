import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  getFirestore,
  collection,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocFromServer,
  doc,
  query,
  onSnapshot,
  Unsubscribe
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { InspectionRecord, DailyEventRecord } from '../types';
import { isDemerMachineName } from '../constants/packing';
import {
  CACHE_KEY,
  CACHE_TIME_KEY,
  CACHE_EXPIRY_MS,
  SEAL_CACHE_KEY,
  SEAL_QUARTERLY_ACTIVE_KEY,
  SEAL_AUTO_ENSURED_KEY,
  FILM_CACHE_KEY,
  EVENT_CACHE_KEY,
  SealQuarter,
  SEAL_QUARTERS,
  getSealQuarterFromMonth,
  getSealQuarterSheetName,
  getSealQuarterInfoForDate,
  extractGoogleDriveFileId,
  toGoogleDriveViewUrl,
  normalizeDriveImageUrl,
  LocalCache,
} from './localCache';

export {
  SEAL_QUARTERS,
  getSealQuarterFromMonth,
  getSealQuarterSheetName,
  getSealQuarterInfoForDate,
  extractGoogleDriveFileId,
  toGoogleDriveViewUrl,
  normalizeDriveImageUrl,
};
export type { SealQuarter };

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isFirestoreQuotaError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as any).code || '').toLowerCase() : '';
  return (
    code.includes('resource-exhausted') ||
    msg.includes('quota exceeded') ||
    msg.includes('resource-exhausted') ||
    msg.includes('resource_exhausted')
  );
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testFirestoreConnection();

const GAS_API_URL = "https://script.google.com/macros/s/AKfycbz0KDvCH2vcCtxvETw9XntJ4uFi1PyWOiaQAsSqA1iL3cpfuEuhgW8NyMO2Nbfbtsebog/exec";
const SHEET_ID = "1iSGxeBQx-LB0tNycfWo_xBQ6JLk_Dp8AGif0HkiPXBI";
const SHEET_NAME = "OEE_logs";
const OEE_SHEET_1KG = "OEE_logs_1KG";
const OEE_SHEET_DEMER = "OEE_logs_demer";

const getOeeTargetSheetName = (machine?: string | null): string =>
  isDemerMachineName(machine) ? OEE_SHEET_DEMER : OEE_SHEET_1KG;

const DOWNTIME_SHEET_1KG = "Downtime_log_1KG";
const DOWNTIME_SHEET_DEMER = "Downtime_log_demer";
const getDowntimeTargetSheetName = (machine?: string | null): string =>
  isDemerMachineName(machine) ? DOWNTIME_SHEET_DEMER : DOWNTIME_SHEET_1KG;

const FILM_SHEET_ID = "1RZKQqR3hGMA4aRnUrCTrXDkRDo0tOqutdEo1PKnYm-0";
const FILM_SHEET_LEGACY = "FilmRoll_logs";
const FILM_SHEET_1KG = "FilmRoll_logs_1Kg";
const FILM_SHEET_DEMER = "FilmRoll_logs_demer";
const FILM_GAS_URL = "https://script.google.com/macros/s/AKfycbxhbORz5XB6pjqDaQWLt0cV7kuxC_YArKfh5a5veeRdXWSCvBRbhknlJkuY6LNiqUcO-w/exec";

const getFilmTargetSheetName = (machine?: string | null): string =>
  isDemerMachineName(machine) ? FILM_SHEET_DEMER : FILM_SHEET_1KG;

const sanitizeTagPhotoForFirestore = (raw: unknown): string => {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  // Never save raw Base64 images into Firestore (each 400KB photo burns ~100 read units per read!)
  if (!trimmed || trimmed.startsWith('data:image/') || trimmed.length > 1000) return '';
  return trimmed.slice(0, 500);
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const parseGvizDate = (val: any): string | null => {
  if (typeof val !== 'string') return null;
  const match = val.match(/^Date\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d+),\s*(\d+)(?:,\s*(\d+))?)?\)$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  const hour = match[4] ? parseInt(match[4], 10) : 0;
  const min = match[5] ? parseInt(match[5], 10) : 0;
  const sec = match[6] ? parseInt(match[6], 10) : 0;
  if (year === 1899) {
    return `${pad2(hour)}:${pad2(min)}`;
  }
  return `${year}-${pad2(month + 1)}-${pad2(day)}T${pad2(hour)}:${pad2(min)}:${pad2(sec)}`;
};

const normalizeTimeOnly = (val: any): string => {
  if (!val) return '00:00';
  const gviz = parseGvizDate(val);
  if (gviz) {
    if (/^\d{2}:\d{2}$/.test(gviz)) return gviz;
    const m = gviz.match(/T(\d{2}:\d{2})/);
    if (m) return m[1];
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const hhmm = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (hhmm) return `${pad2(parseInt(hhmm[1], 10))}:${hhmm[2]}`;
    if (trimmed.startsWith('1899-12-30T') || trimmed.startsWith('1899-12-29T')) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    }
    const isoTime = trimmed.match(/T(\d{2}:\d{2})/);
    if (isoTime) {
      const d = new Date(trimmed);
      if (!isNaN(d.getTime())) return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    }
  }
  return String(val);
};

const normalizeDateTime = (val: any): string => {
  if (!val) return new Date().toISOString();
  const gvizIso = parseGvizDate(val);
  if (gvizIso && !/^\d{2}:\d{2}$/.test(gvizIso)) return gvizIso;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    const ddmmyyyy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:,?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
    if (ddmmyyyy) {
      let y = parseInt(ddmmyyyy[3], 10);
      if (y > 2400) y -= 543;
      const m = parseInt(ddmmyyyy[2], 10);
      const d = parseInt(ddmmyyyy[1], 10);
      const hh = ddmmyyyy[4] ? parseInt(ddmmyyyy[4], 10) : 0;
      const mm = ddmmyyyy[5] ? parseInt(ddmmyyyy[5], 10) : 0;
      const ss = ddmmyyyy[6] ? parseInt(ddmmyyyy[6], 10) : 0;
      return `${y}-${pad2(m)}-${pad2(d)}T${pad2(hh)}:${pad2(mm)}:${pad2(ss)}`;
    }
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) return trimmed.includes('T') ? trimmed : parsed.toISOString();
  }
  return new Date().toISOString();
};

const normalizeReportDate = (val: any, fallbackIso?: string): string => {
  const gvizIso = parseGvizDate(val);
  if (gvizIso && /^\d{4}-\d{2}-\d{2}/.test(gvizIso)) {
    return gvizIso.slice(0, 10);
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
      if (trimmed.endsWith('Z')) {
        const d = new Date(trimmed);
        if (!isNaN(d.getTime())) return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      }
      return trimmed.slice(0, 10);
    }
    const ddmmyyyy = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (ddmmyyyy) {
      let y = parseInt(ddmmyyyy[3], 10);
      if (y > 2400) y -= 543;
      return `${y}-${pad2(parseInt(ddmmyyyy[2], 10))}-${pad2(parseInt(ddmmyyyy[1], 10))}`;
    }
  }
  if (fallbackIso) {
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(fallbackIso)) {
      return fallbackIso.slice(0, 10);
    }
    const d = new Date(fallbackIso);
    if (!isNaN(d.getTime())) {
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    }
  }
  return new Date().toISOString().slice(0, 10);
};

const parseNumeric = (val: any, fallback: number): number => {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'number') return isNaN(val) ? fallback : val;
  const cleaned = String(val).replace(/,/g, '').trim();
  if (!cleaned) return fallback;
  const n = Number(cleaned);
  return isNaN(n) ? fallback : n;
};

const pickField = (obj: any, keys: string[]): any => {
  if (!obj) return undefined;
  for (let i = 0; i < keys.length; i++) {
    const val = obj[keys[i]];
    if (val !== undefined && val !== null && val !== '') return val;
  }
  const objKeys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const targetLower = keys[i].trim().toLowerCase();
    for (let j = 0; j < objKeys.length; j++) {
      const ok = objKeys[j];
      if (ok.trim().toLowerCase() === targetLower) {
        const val = obj[ok];
        if (val !== undefined && val !== null && val !== '') return val;
      }
    }
  }
  return undefined;
};

const fetchWithTimeout = async (url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
};

const sortRecordsDesc = <T extends { datetime?: string }>(items: T[]): T[] => {
  const decorated = items.map(item => ({
    item,
    ts: item.datetime ? (Date.parse(item.datetime) || 0) : 0
  }));
  decorated.sort((a, b) => b.ts - a.ts);
  return decorated.map(d => d.item);
};

const makeDeterministicId = (prefix: string, idx: number, ...parts: any[]): string => {
  const raw = parts.map(p => String(p ?? '').trim()).join('|');
  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = ((hash << 5) - hash + raw.charCodeAt(i)) | 0;
  }
  return `${prefix}_${idx}_${Math.abs(hash).toString(36)}`;
};

const isLegacyRandomSheetId = (id: string): boolean => /^[a-z0-9]{6,8}$/.test(id);

const safeDocId = (rawId: any, prefix: string): string => {
  const cleaned = String(rawId || `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`)
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_');
  return (cleaned || `${prefix}_${Date.now()}`).slice(0, 64);
};

const getLocalTodayYYYYMMDD = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const evalNumRangeSimple = (val: number | null, min: number | null, max: number | null): string => {
  if (val === null || min === null || max === null) return 'pass';
  return val >= min && val <= max ? 'pass' : 'fail';
};

const evalStrRangeSimple = (valStr: string | null, min: number | null, max: number | null): string => {
  if (!valStr || min === null || max === null) return 'pass';
  const clean = valStr.trim();
  if (clean.includes('-')) {
    const parts = clean.split('-').map(p => parseFloat(p.trim()));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      return parts[0] >= min && parts[1] <= max ? 'pass' : 'fail';
    }
  } else {
    const n = parseFloat(clean);
    if (!isNaN(n)) return n >= min && n <= max ? 'pass' : 'fail';
  }
  return 'pass';
};

const mapFirestoreOeeDoc = (docSnap: any): InspectionRecord => {
  const d = docSnap.data() as any;
  return {
    id: String(d.id || docSnap.id),
    _docId: docSnap.id,
    recordType: 'oee' as const,
    machine: d.machine || 'เครื่องบรรจุ 1Kg No.1',
    datetime: d.datetime || new Date().toISOString(),
    reportDate: d.reportDate || normalizeReportDate(d.datetime),
    shift: d.shift || 'A',
    shiftType: d.shiftType || '8h',
    operator: d.operator || '-',
    speed: Number(d.speed || 0),
    speedStd: Number(d.speedStd !== undefined && d.speedStd !== null ? d.speedStd : 34.67),
    speedSet: Number(d.speedSet !== undefined && d.speedSet !== null ? d.speedSet : 45.00),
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
    targetKg: Number(d.targetKg || 15000),
    actualKg: Number(d.actualKg || 12500),
    goodKg: Number(d.goodKg || 12500),
    rejectKg: Number(d.rejectKg || 0),
    breakdownMin: Number(d.breakdownMin || 0),
    notes: d.notes || '',
    linkedEventIds: Array.isArray(d.linkedEventIds) ? d.linkedEventIds.map(String) : undefined,
    backedUpToSheet: Boolean(d.backedUpToSheet),
    backedUpAt: d.backedUpAt ?? null
  };
};

const mapFirestoreSealDoc = (docSnap: any): InspectionRecord => {
  const d = docSnap.data() as any;
  const tf = d.tempFront !== undefined && d.tempFront !== null ? Number(d.tempFront) : null;
  const tfMin = d.tempFrontMin !== undefined && d.tempFrontMin !== null ? Number(d.tempFrontMin) : 175;
  const tfMax = d.tempFrontMax !== undefined && d.tempFrontMax !== null ? Number(d.tempFrontMax) : 210;
  const tb = d.tempBack !== undefined && d.tempBack !== null ? Number(d.tempBack) : null;
  const tbMin = d.tempBackMin !== undefined && d.tempBackMin !== null ? Number(d.tempBackMin) : 175;
  const tbMax = d.tempBackMax !== undefined && d.tempBackMax !== null ? Number(d.tempBackMax) : 210;
  const tm = d.tempMid !== undefined && d.tempMid !== null ? Number(d.tempMid) : null;
  const tmMin = d.tempMidMin !== undefined && d.tempMidMin !== null ? Number(d.tempMidMin) : 175;
  const tmMax = d.tempMidMax !== undefined && d.tempMidMax !== null ? Number(d.tempMidMax) : 210;
  const tfb = d.timeFrontBack !== undefined && d.timeFrontBack !== null ? String(d.timeFrontBack) : null;
  const tfbMin = d.timeFrontBackMin !== undefined && d.timeFrontBackMin !== null ? Number(d.timeFrontBackMin) : null;
  const tfbMax = d.timeFrontBackMax !== undefined && d.timeFrontBackMax !== null ? Number(d.timeFrontBackMax) : null;
  const tmid = d.timeMid !== undefined && d.timeMid !== null ? String(d.timeMid) : null;
  const tmidMin = d.timeMidMin !== undefined && d.timeMidMin !== null ? Number(d.timeMidMin) : null;
  const tmidMax = d.timeMidMax !== undefined && d.timeMidMax !== null ? Number(d.timeMidMax) : null;

  return {
    id: String(d.id || docSnap.id),
    _docId: docSnap.id,
    recordType: 'sealTemp' as const,
    machine: d.machine || 'เครื่องบรรจุ 1Kg No.1',
    datetime: d.datetime || new Date().toISOString(),
    reportDate: d.reportDate || normalizeReportDate(d.datetime),
    shift: d.shift || 'A',
    shiftType: d.shiftType || '8h',
    operator: d.operator || '-',
    speed: Number(d.speed || 0),
    tempFront: tf,
    tempFrontMin: tfMin,
    tempFrontMax: tfMax,
    tfStatus: evalNumRangeSimple(tf, tfMin, tfMax),
    tempBack: tb,
    tempBackMin: tbMin,
    tempBackMax: tbMax,
    tbStatus: evalNumRangeSimple(tb, tbMin, tbMax),
    tempMid: tm,
    tempMidMin: tmMin,
    tempMidMax: tmMax,
    tmStatus: evalNumRangeSimple(tm, tmMin, tmMax),
    timeFrontBack: tfb,
    timeFrontBackMin: tfbMin,
    timeFrontBackMax: tfbMax,
    timeFbStatus: evalStrRangeSimple(tfb, tfbMin, tfbMax),
    timeMid: tmid,
    timeMidMin: tmidMin,
    timeMidMax: tmidMax,
    timeMStatus: evalStrRangeSimple(tmid, tmidMin, tmidMax),
    lot: d.lot || 'pass',
    teflon: d.teflon || 'pass',
    packSealTop: d.packSealTop || 'pass',
    packSealMid: d.packSealMid || 'pass',
    packSealBot: d.packSealBot || 'pass',
    hole: d.hole || 'pass',
    targetKg: null,
    actualKg: null,
    goodKg: null,
    rejectKg: null,
    breakdownMin: 0,
    notes: d.notes || '',
    backedUpToSheet: Boolean(d.backedUpToSheet),
    backedUpAt: d.backedUpAt ?? null
  };
};

const mapFirestoreFilmDoc = (docSnap: any): any => {
  const d = docSnap.data() as any;
  return {
    id: String(d.id || docSnap.id),
    _docId: docSnap.id,
    machine: d.machine || 'เครื่องบรรจุ 1Kg No.1',
    operator: d.operator || '-',
    shift: d.shift || 'A',
    shiftType: d.shiftType || '8h',
    supplier: d.supplier || 'TG',
    filmDate: d.filmDate ? normalizeReportDate(d.filmDate, d.datetime) : normalizeReportDate(d.datetime),
    changeTime: d.changeTime ? normalizeTimeOnly(d.changeTime) : '00:00',
    tagPhoto: normalizeDriveImageUrl(d.driveLink || d.tagPhoto),
    driveLink: toGoogleDriveViewUrl(d.driveLink || d.tagPhoto),
    rawTagPhoto: d.driveLink || d.tagPhoto || '',
    datetime: d.datetime || new Date().toISOString(),
    backedUpToSheet: Boolean(d.backedUpToSheet),
    backedUpAt: d.backedUpAt ?? null
  };
};

const mapFirestoreDailyEventDoc = (docSnap: any): DailyEventRecord => {
  const d = docSnap.data() as any;
  return {
    id: String(d.id || docSnap.id),
    _docId: docSnap.id,
    machine: String(d.machine || 'เครื่องบรรจุ 1Kg No.1'),
    eventDate: d.eventDate ? normalizeReportDate(d.eventDate, d.datetime) : normalizeReportDate(d.datetime),
    datetime: String(d.datetime || new Date().toISOString()),
    shift: String(d.shift || 'A'),
    shiftType: String(d.shiftType || '8h'),
    operator: String(d.operator || '-'),
    startTime: normalizeTimeOnly(d.startTime) || '00:00',
    endTime: normalizeTimeOnly(d.endTime) || '00:00',
    durationMin: typeof d.durationMin === 'number' && isFinite(d.durationMin) ? d.durationMin : 0,
    detail: String(d.detail || ''),
    solution: typeof d.solution === 'string' ? d.solution : '',
    createdAt: d.createdAt || d.datetime || new Date().toISOString()
  };
};

export const DatabaseService = {
  getLocalRecords(): InspectionRecord[] {
    return LocalCache.getLocalRecords();
  },

  setLocalRecords(records: InspectionRecord[]) {
    LocalCache.setLocalRecords(records);
  },

  getLocalSealTempRecords(): InspectionRecord[] {
    return LocalCache.getLocalSealTempRecords();
  },

  setLocalSealTempRecords(records: InspectionRecord[]) {
    LocalCache.setLocalSealTempRecords(records);
  },

  getLocalFilmRollRecords(): any[] {
    return LocalCache.getLocalFilmRollRecords();
  },

  setLocalFilmRollRecords(records: any[]) {
    LocalCache.setLocalFilmRollRecords(records);
  },

  getLocalDailyEvents(): DailyEventRecord[] {
    return LocalCache.getLocalDailyEvents();
  },

  setLocalDailyEvents(records: DailyEventRecord[]) {
    LocalCache.setLocalDailyEvents(records);
  },

  async fetchGoogleSheetViaGVizWithMeta(sheetId: string, sheetName?: string): Promise<{ ok: boolean; rows: any[]; sig: string | null }> {
    try {
      const sheetParam = sheetName ? `&sheet=${encodeURIComponent(sheetName)}` : '';
      const url = `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:json${sheetParam}&_t=${Date.now()}`;
      const res = await fetchWithTimeout(url, {}, 8000);
      if (!res.ok) return { ok: false, rows: [], sig: null };
      const text = await res.text();
      const match = text.match(/google\.visualization\.Query\.setResponse\((.*)\);/s);
      if (match && match[1]) {
        const json = JSON.parse(match[1]);
        if (json.status === 'error') return { ok: false, rows: [], sig: null };
        const sig = json.sig ? String(json.sig) : null;
        const rawCols = json.table?.cols || [];
        let cols = rawCols.map((c: any) => (c ? (c.label || c.id || '') : ''));
        const hasAnyColLabel = rawCols.some((c: any) => Boolean(c && c.label && String(c.label).trim() !== ''));
        const rawRows = json.table?.rows || [];
        let startRowIdx = 0;

        if ((!hasAnyColLabel || json.table?.parsedNumHeaders === 0) && rawRows.length > 0) {
          const firstCells = rawRows[0]?.c || [];
          const candidateHeaders = rawCols.map((c: any, i: number) => {
            const cell = firstCells[i];
            const val = cell ? (cell.v ?? cell.f ?? '') : '';
            const strVal = String(val || '').trim();
            return strVal || (c ? (c.label || c.id || `col_${i}`) : `col_${i}`);
          });
          if (candidateHeaders.some((h: string, i: number) => h && h !== (rawCols[i]?.id || `col_${i}`))) {
            cols = candidateHeaders;
            startRowIdx = 1;
          }
        }

        const colCount = cols.length;
        const rows: any[] = [];
        for (let rIdx = startRowIdx; rIdx < rawRows.length; rIdx++) {
          const row = rawRows[rIdx];
          const obj: any = {};
          const cells = row?.c;
          if (cells) {
            for (let i = 0; i < colCount; i++) {
              const cell = cells[i];
              const colName = cols[i] || `col_${i}`;
              if (!cell) {
                obj[colName] = null;
              } else {
                const rawVal = cell.v !== undefined && cell.v !== null ? cell.v : cell.f;
                const parsedDate = typeof rawVal === 'string' && rawVal.startsWith('Date(') ? parseGvizDate(rawVal) : null;
                obj[colName] = parsedDate || rawVal;
                if (cell.f) {
                  obj[`${colName}__formatted`] = cell.f;
                }
              }
            }
          }
          rows.push(obj);
        }
        return { ok: true, rows, sig };
      }
    } catch (e) {
      console.warn("GViz fetch error:", e);
    }
    return { ok: false, rows: [], sig: null };
  },

  async fetchGoogleSheetViaGViz(sheetId: string, sheetName?: string): Promise<any[]> {
    const { rows } = await this.fetchGoogleSheetViaGVizWithMeta(sheetId, sheetName);
    return rows;
  },

  async fetchViaAppsScriptWithMeta(gasUrl: string, sheetId: string, sheetName: string): Promise<{ ok: boolean; rows: any[] }> {
    try {
      const requestUrl = `${gasUrl}?action=getAllRecords&sheetId=${encodeURIComponent(sheetId)}&sheetName=${encodeURIComponent(sheetName)}&_t=${Date.now()}`;
      const res = await fetchWithTimeout(requestUrl, {
        method: "GET",
        mode: "cors",
        redirect: "follow",
        headers: { "Accept": "application/json" }
      }, 5000);
      if (!res.ok) return { ok: false, rows: [] };
      const parsed = await res.json();
      if (Array.isArray(parsed)) return { ok: true, rows: parsed };
      if (parsed && Array.isArray(parsed.data)) return { ok: true, rows: parsed.data };
      if (parsed && Array.isArray(parsed.records)) return { ok: true, rows: parsed.records };
      if (parsed && Array.isArray(parsed.rows)) return { ok: true, rows: parsed.rows };
    } catch (e) {
      console.warn(`Apps Script fetch error (${sheetName}):`, e);
    }
    return { ok: false, rows: [] };
  },

  async fetchViaAppsScript(gasUrl: string, sheetId: string, sheetName: string): Promise<any[]> {
    const { rows } = await this.fetchViaAppsScriptWithMeta(gasUrl, sheetId, sheetName);
    return rows;
  },

  parseOeeSheetRows(rawSheetRows: any[], sheetLabel: string = OEE_SHEET_1KG): (InspectionRecord & { _fromSheet?: boolean })[] {
    if (!Array.isArray(rawSheetRows) || rawSheetRows.length === 0) return [];
    return rawSheetRows
      .filter((r: any) => {
        if (!r) return false;
        const machineVal = pickField(r, ['machine', 'เครื่องจักร', 'Machine']);
        const dtVal = pickField(r, ['datetime', 'Timestamp', 'ข้อมูลวันที่', 'รายงานวันที่', 'reportDate', 'วันที่']);
        if (!machineVal && !dtVal) return false;
        // Skip accidental repeated header row
        if (String(machineVal || '').trim() === 'เครื่องจักร' || String(dtVal || '').trim() === 'datetime') return false;
        return true;
      })
      .map((r: any, idx: number) => {
        const rawDt = pickField(r, ['datetime', 'Timestamp', 'วันที่บันทึก', 'ข้อมูลวันที่', 'รายงานวันที่', 'reportDate', 'วันที่']);
        const rawRepDate = pickField(r, ['reportDate', 'ข้อมูลวันที่', 'รายงานวันที่', 'วันที่', 'datetime', 'Timestamp']);
        const datetime = normalizeDateTime(rawDt);
        const reportDate = normalizeReportDate(rawRepDate, datetime);
        const machine = String(pickField(r, ['machine', 'เครื่องจักร', 'Machine']) ?? 'เครื่องบรรจุ 1Kg No.1').trim();
        const shift = String(pickField(r, ['shift', 'กะ', 'Shift']) ?? 'A').trim();
        const shiftTypeRaw = String(pickField(r, ['shiftType', 'shift duration type', 'Duration shift', 'ประเภทกะ']) ?? '8h');
        const shiftType: '8h' | '12h' = shiftTypeRaw.includes('12') ? '12h' : '8h';
        const operator = String(pickField(r, ['operator', 'ชื่อผู้บันทึก', 'Operator', 'ผู้บันทึก']) ?? '-').replace(/\s+/g, ' ').trim();
        const targetKg = parseNumeric(pickField(r, ['targetKg', 'target', 'Target', 'เป้าหมาย']), 0);
        const actualKg = parseNumeric(pickField(r, ['actualKg', 'actual', 'Actual', 'ผลผลิต']), 0);
        const goodKg = parseNumeric(pickField(r, ['goodKg', 'good', 'Good', 'ของดี']), 0);
        const rejectKg = parseNumeric(pickField(r, ['rejectKg', 'reject', 'Reject', 'ของเสีย']), 0);
        const breakdownMin = parseNumeric(pickField(r, ['breakdownMin', 'bd', 'BD', 'เวลาหยุดเครื่อง']), 0);
        const speed = parseNumeric(pickField(r, ['speedActual', 'speed', 'Speed Actual', 'Speed Act.']), 0);
        const speedStd = parseNumeric(pickField(r, ['speedStd', 'Speed Std', 'Speed Std.']), 34.67);
        const speedSet = parseNumeric(pickField(r, ['speedSet', 'Speed Set']), 45.00);
        const notes = String(pickField(r, ['notes', 'หมายเหตุ', 'Notes']) ?? '');

        const rowId = pickField(r, ['id', 'ID']) || makeDeterministicId(`gs_oee_${sheetLabel}`, idx, reportDate, machine, shift, operator, actualKg, goodKg, targetKg);

        return {
          id: String(rowId),
          _fromSheet: true,
          recordType: 'oee' as const,
          machine,
          datetime,
          reportDate,
          shift,
          shiftType,
          operator,
          speed,
          speedStd,
          speedSet,
          tempFront: null,
          tempFrontMin: null,
          tempFrontMax: null,
          tfStatus: 'pass' as const,
          tempBack: null,
          tempBackMin: null,
          tempBackMax: null,
          tbStatus: 'pass' as const,
          tempMid: null,
          tempMidMin: null,
          tempMidMax: null,
          tmStatus: 'pass' as const,
          timeFrontBack: null,
          timeFrontBackMin: null,
          timeFrontBackMax: null,
          timeFbStatus: 'pass' as const,
          timeMid: null,
          timeMidMin: null,
          timeMidMax: null,
          timeMStatus: 'pass' as const,
          lot: 'pass' as const,
          teflon: 'pass' as const,
          packSealTop: 'pass' as const,
          packSealMid: 'pass' as const,
          packSealBot: 'pass' as const,
          hole: 'pass' as const,
          targetKg,
          actualKg,
          goodKg,
          rejectKg,
          breakdownMin,
          notes
        };
      });
  },

  async fetchRecords(
    forceRefresh = false,
    options?: { reconcileWithSheet?: boolean; fallbackLocal?: InspectionRecord[]; line?: '1kg' | 'demer' | 'all' }
  ): Promise<{ data: InspectionRecord[]; synced: boolean; deletedCount?: number }> {
    const requestedLine = options?.line || 'all';
    const matchesRequestedLine = (r: InspectionRecord): boolean => {
      if (requestedLine === 'demer') return isDemerMachineName(r.machine);
      if (requestedLine === '1kg') return !isDemerMachineName(r.machine);
      return true;
    };

    const rawLocal = this.getLocalRecords();
    const localById = new Map<string, InspectionRecord>();
    [...rawLocal, ...(options?.fallbackLocal || [])].forEach((r: any) => {
      if (!r || !r.id) return;
      const sid = String(r.id);
      if (!localById.has(sid)) localById.set(sid, r);
    });
    const allLocalData = Array.from(localById.values());
    const otherLineLocal = requestedLine === 'all' ? [] : allLocalData.filter(r => !matchesRequestedLine(r));
    let localData = allLocalData.filter(matchesRequestedLine);

    let firestoreRecords: InspectionRecord[] = [];
    let sheetRecords: (InspectionRecord & { _fromSheet?: boolean })[] = [];

    const shouldFetch1Kg = requestedLine === '1kg' || requestedLine === 'all';
    const shouldFetchDemer = requestedLine === 'demer' || requestedLine === 'all';

    const [fsResult, legacyResult, sheet1KgResult, sheetDemerResult] = await Promise.allSettled([
      getDocs(query(collection(db, "oee_records"))),
      this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, SHEET_NAME),
      shouldFetch1Kg
        ? this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, OEE_SHEET_1KG)
        : Promise.resolve({ ok: false, rows: [], sig: null }),
      shouldFetchDemer
        ? this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, OEE_SHEET_DEMER)
        : Promise.resolve({ ok: false, rows: [], sig: null })
    ]);

    const fsFetchOk = fsResult.status === 'fulfilled';
    if (fsFetchOk && !fsResult.value.empty) {
      firestoreRecords = fsResult.value.docs.map(mapFirestoreOeeDoc);
    } else if (fsResult.status === 'rejected') {
      console.warn("Firestore fetch OEE error (falling back to Google Sheet):", fsResult.reason);
    }

    // Auto-sync only genuinely unsynced local OEE records back up to Firestore
    if (fsFetchOk && localData.length > 0) {
      const existingFsIds = new Set(firestoreRecords.map(r => String(r._docId || r.id)));
      const missingLocal = localData.filter((r: any) => {
        if (!r || !r.id) return false;
        const sid = String(r.id);
        if (r._fromSheet || sid.startsWith('gs_') || isLegacyRandomSheetId(sid)) return false;
        if (r._docId && !r._pendingFirestore) return false;
        const targetId = safeDocId(r._docId || r.id, 'oee');
        return !existingFsIds.has(targetId);
      });
      if (missingLocal.length > 0) {
        const uploadedIds = new Set<string>();
        for (const item of missingLocal) {
          const docId = safeDocId(item._docId || item.id, 'oee');
          try {
            await setDoc(doc(db, "oee_records", docId), {
              id: docId,
              machine: item.machine || 'เครื่องบรรจุ 1Kg No.1',
              datetime: item.datetime || new Date().toISOString(),
              reportDate: item.reportDate || normalizeReportDate(item.datetime),
              shift: item.shift || 'A',
              shiftType: item.shiftType || '8h',
              operator: item.operator || '-',
              speed: Number(item.speed || 0),
              speedStd: item.speedStd !== undefined && item.speedStd !== null ? Number(item.speedStd) : 0,
              speedSet: item.speedSet !== undefined && item.speedSet !== null ? Number(item.speedSet) : 0,
              targetKg: Number(item.targetKg || 0),
              actualKg: Number(item.actualKg || 0),
              goodKg: Number(item.goodKg || 0),
              rejectKg: Number(item.rejectKg || 0),
              breakdownMin: Number(item.breakdownMin || 0),
              notes: String(item.notes || '').slice(0, 2000),
              linkedEventIds: Array.isArray(item.linkedEventIds)
                ? item.linkedEventIds.slice(0, 50).map((id) => String(id).slice(0, 64))
                : [],
              createdAt: (item as any).createdAt || new Date().toISOString(),
              backedUpToSheet: Boolean(item.backedUpToSheet),
              backedUpAt: item.backedUpAt ?? null
            });
            uploadedIds.add(String(item.id));
            firestoreRecords.push({ ...item, id: docId, _docId: docId, _pendingFirestore: false });
          } catch (retryErr) {
            console.warn('Auto-sync local OEE to Firestore warning:', retryErr);
          }
        }
        if (uploadedIds.size > 0) {
          localData = localData.map((r: any) =>
            uploadedIds.has(String(r.id)) ? { ...r, _docId: safeDocId(r._docId || r.id, 'oee'), _pendingFirestore: false } : r
          );
          this.setLocalRecords([...localData, ...otherLineLocal]);
        }
      }
    }

    const legacyMeta = legacyResult.status === 'fulfilled' ? legacyResult.value : { ok: false, rows: [], sig: null };
    const meta1Kg = sheet1KgResult.status === 'fulfilled' ? sheet1KgResult.value : { ok: false, rows: [], sig: null };
    const metaDemer = sheetDemerResult.status === 'fulfilled' ? sheetDemerResult.value : { ok: false, rows: [], sig: null };
    const baseSig = legacyMeta.sig;
    let sheetFetchOk = legacyMeta.ok || meta1Kg.ok || metaDemer.ok;

    try {
      if (shouldFetch1Kg) {
        const isDistinct1Kg = Boolean(meta1Kg.ok && (!baseSig || !meta1Kg.sig || meta1Kg.sig !== baseSig));
        let parsed1Kg: (InspectionRecord & { _fromSheet?: boolean })[] = [];
        if (isDistinct1Kg && meta1Kg.rows.length > 0) {
          parsed1Kg = this.parseOeeSheetRows(meta1Kg.rows, OEE_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
        } else {
          const gas1Kg = await this.fetchViaAppsScriptWithMeta(GAS_API_URL, SHEET_ID, OEE_SHEET_1KG);
          if (gas1Kg.ok) sheetFetchOk = true;
          if (gas1Kg.rows.length > 0) {
            parsed1Kg = this.parseOeeSheetRows(gas1Kg.rows, OEE_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
          }
        }
        if (parsed1Kg.length > 0) {
          sheetRecords.push(...parsed1Kg);
        }
      }

      if (shouldFetchDemer) {
        const isDistinctDemer = Boolean(metaDemer.ok && (!baseSig || !metaDemer.sig || metaDemer.sig !== baseSig));
        let parsedDemer: (InspectionRecord & { _fromSheet?: boolean })[] = [];
        if (isDistinctDemer && metaDemer.rows.length > 0) {
          parsedDemer = this.parseOeeSheetRows(metaDemer.rows, OEE_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
        } else {
          const gasDemer = await this.fetchViaAppsScriptWithMeta(GAS_API_URL, SHEET_ID, OEE_SHEET_DEMER);
          if (gasDemer.ok) sheetFetchOk = true;
          if (gasDemer.rows.length > 0) {
            parsedDemer = this.parseOeeSheetRows(gasDemer.rows, OEE_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
          }
        }
        if (parsedDemer.length > 0) {
          sheetRecords.push(...parsedDemer);
        }
      }
    } catch (err) {
      console.warn("Google Sheet OEE fetch warning:", err);
    }

    const oeeSig = (r: InspectionRecord) =>
      `${r.reportDate}|${r.machine}|${r.shift}|${r.operator}|${r.actualKg}|${r.goodKg}`;

    // Never auto-delete Firebase OEE records when Sheet is empty/unconfirmed
    const deletedCount = 0;

    const scopedFsRecords = firestoreRecords.filter(matchesRequestedLine);
    const fsDocIds = new Set(scopedFsRecords.map(r => String(r._docId || r.id)));
    const cleanedLocal = (forceRefresh || sheetFetchOk || fsFetchOk)
      ? localData.filter((r: any) => {
          if (!r || !r.id) return false;
          const sid = String(r.id);
          if (isLegacyRandomSheetId(sid)) return false;
          if (sheetFetchOk && (r._fromSheet || sid.startsWith('gs_'))) return false;
          if (fsFetchOk && r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) return false;
          return true;
        })
      : localData;

    const map = new Map<string, InspectionRecord>();
    const fsSignatures = new Set(scopedFsRecords.map(oeeSig));

    [...cleanedLocal, ...scopedFsRecords].forEach(r => {
      if (r && r.id) map.set(String(r.id), r);
    });

    sheetRecords.forEach(r => {
      if (!matchesRequestedLine(r)) return;
      const sig = oeeSig(r);
      if (!map.has(r.id) && !fsSignatures.has(sig)) {
        map.set(r.id, r);
      }
    });

    const combinedScoped = sortRecordsDesc(Array.from(map.values()));
    const combinedAll = sortRecordsDesc([...combinedScoped, ...otherLineLocal]);

    if (sheetFetchOk || fsFetchOk || combinedAll.length > 0) {
      this.setLocalRecords(combinedAll);
      return { data: combinedScoped, synced: sheetFetchOk || fsFetchOk, deletedCount };
    }

    return { data: localData, synced: false, deletedCount: 0 };
  },

  buildOeeSheetPayloadItem(record: InspectionRecord) {
    const isDemer = isDemerMachineName(record.machine);
    const planTimeVal = record.shiftType === '12h' ? 720 : 480;
    const bdVal = record.breakdownMin ?? 0;
    const runTimeVal = Math.max(0, planTimeVal - bdVal);
    const speedStdVal = record.speedStd !== undefined && record.speedStd !== null ? Number(record.speedStd) : 34.67;
    const speedSetVal = record.speedSet !== undefined && record.speedSet !== null ? Number(record.speedSet) : 45.00;
    const speedActVal = record.speed ?? 0;
    const targetVal = record.targetKg !== undefined && record.targetKg !== null ? Number(record.targetKg) : (speedStdVal * runTimeVal);
    const goodVal = record.goodKg !== undefined && record.goodKg !== null ? Number(record.goodKg) : 0;
    const rejectVal = record.rejectKg !== undefined && record.rejectKg !== null ? Number(record.rejectKg) : 0;
    const actualVal = record.actualKg !== undefined && record.actualKg !== null ? Number(record.actualKg) : (goodVal + rejectVal);

    return {
      id: String(record.id),
      line: isDemer ? 'demer' : '1kg',
      isDemer,
      sheetName: isDemer ? OEE_SHEET_DEMER : OEE_SHEET_1KG,
      datetime: record.datetime || new Date().toISOString(),
      reportDate: record.reportDate || normalizeReportDate(record.datetime),
      machine: record.machine || "",
      shift: record.shift || "A",
      shiftType: record.shiftType || "8h",
      operator: record.operator || "",
      planTime: planTimeVal,
      runTime: runTimeVal,
      bd: bdVal,
      speedStd: speedStdVal,
      speedSet: speedSetVal,
      speedActual: speedActVal,
      target: targetVal,
      actual: actualVal,
      good: goodVal,
      reject: rejectVal,
      notes: record.notes || ""
    };
  },

  async sendOeeToSheet(record: InspectionRecord, sheetName?: string): Promise<boolean> {
    const targetSheet = sheetName || getOeeTargetSheetName(record.machine);
    const item = this.buildOeeSheetPayloadItem(record);
    const payload = {
      action: "saveRecord",
      sheetId: SHEET_ID,
      ...item,
      sheetName: targetSheet
    };

    try {
      await fetch(GAS_API_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (err) {
      console.warn("Google Sheet OEE backup warning:", err);
      return false;
    }
  },

  async sendOeeBatchToSheet(records: InspectionRecord[], sheetName: string): Promise<boolean> {
    if (!records.length) return true;
    const chunkSize = 80;
    try {
      for (let i = 0; i < records.length; i += chunkSize) {
        const chunk = records.slice(i, i + chunkSize).map(r => ({
          ...this.buildOeeSheetPayloadItem(r),
          sheetName
        }));
        await fetch(GAS_API_URL, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            action: "saveBatch",
            sheetId: SHEET_ID,
            sheetName,
            records: chunk
          })
        });
      }
      return true;
    } catch (err) {
      console.warn(`Google Sheet OEE batch backup warning (${sheetName}):`, err);
      return false;
    }
  },

  async backupAllOeeToSheets(options?: {
    line?: '1kg' | 'demer' | 'all';
    localFallbackRecords?: InspectionRecord[];
  }): Promise<{
    totalSent: number;
    count1Kg: number;
    countDemer: number;
    source: 'firebase' | 'cache';
    quotaBlocked: boolean;
  }> {
    const requestedLine = options?.line || 'all';
    let quotaBlocked = false;
    let source: 'firebase' | 'cache' = 'cache';
    const recordMap = new Map<string, InspectionRecord>();

    const addCandidate = (r: InspectionRecord) => {
      if (!r || !r.id) return;
      if (r.recordType === 'sealTemp') return;
      const isOee =
        r.recordType === 'oee' ||
        r.targetKg !== null && r.targetKg !== undefined ||
        r.actualKg !== null && r.actualKg !== undefined ||
        r.goodKg !== null && r.goodKg !== undefined;
      if (!isOee) return;
      recordMap.set(String(r.id), r);
    };

    try {
      const snap = await getDocs(query(collection(db, "oee_records")));
      if (!snap.empty) {
        source = 'firebase';
        snap.docs.map(mapFirestoreOeeDoc).forEach(addCandidate);
      }
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        quotaBlocked = true;
      }
      console.warn("Backup OEE: Firestore read failed, using local cache:", err);
    }

    [...this.getLocalRecords(), ...(options?.localFallbackRecords || [])].forEach(r => {
      if (!r || !r.id) return;
      if (!recordMap.has(String(r.id))) addCandidate(r);
    });

    // Sort oldest -> newest so Google Sheet rows appear in chronological order
    const allOee = Array.from(recordMap.values()).sort(
      (a, b) => (new Date(a.datetime || a.reportDate || 0).getTime() || 0) - (new Date(b.datetime || b.reportDate || 0).getTime() || 0)
    );

    const list1Kg = requestedLine === 'demer' ? [] : allOee.filter(r => !isDemerMachineName(r.machine));
    const listDemer = requestedLine === '1kg' ? [] : allOee.filter(r => isDemerMachineName(r.machine));

    let count1Kg = 0;
    let countDemer = 0;

    if (list1Kg.length > 0) {
      const ok1Kg = await this.sendOeeBatchToSheet(list1Kg, OEE_SHEET_1KG);
      if (ok1Kg) count1Kg = list1Kg.length;
    }
    if (listDemer.length > 0) {
      const okDemer = await this.sendOeeBatchToSheet(listDemer, OEE_SHEET_DEMER);
      if (okDemer) countDemer = listDemer.length;
    }

    return {
      totalSent: count1Kg + countDemer,
      count1Kg,
      countDemer,
      source,
      quotaBlocked
    };
  },

  scheduleSheetSync(
    collectionName: string,
    docId: string,
    sendFn: () => Promise<boolean>,
    delayMs = 5000
  ): void {
    const runSync = async () => {
      const ok = await sendFn();
      if (ok) {
        try {
          await updateDoc(doc(db, collectionName, docId), {
            backedUpToSheet: true,
            backedUpAt: new Date().toISOString()
          });
        } catch (err) {
          console.warn(`Mark sheet sync failed (${collectionName}/${docId}):`, err);
        }
      } else if (typeof window !== 'undefined') {
        window.addEventListener('online', () => {
          setTimeout(() => { void runSync(); }, 2000);
        }, { once: true });
      }
    };

    setTimeout(() => {
      void runSync();
    }, delayMs);
  },

  async submitRecord(record: InspectionRecord): Promise<{ success: boolean; primary: 'firebase' | 'sheet'; targetSheet: string }> {
    const docId = safeDocId(record.id, 'oee');
    const savedRec: InspectionRecord = {
      ...record,
      id: docId,
      _docId: docId,
      backedUpToSheet: false,
      backedUpAt: null
    };

    const current = this.getLocalRecords().filter(r => String(r.id) !== docId);
    current.unshift(savedRec);
    this.setLocalRecords(current);

    // Primary write to Firebase Firestore (real-time)
    const path = `oee_records/${docId}`;
    let fsWriteOk = true;
    try {
      await setDoc(doc(db, "oee_records", docId), {
        id: docId,
        machine: savedRec.machine,
        datetime: savedRec.datetime,
        reportDate: savedRec.reportDate || normalizeReportDate(savedRec.datetime),
        shift: savedRec.shift,
        shiftType: savedRec.shiftType,
        operator: savedRec.operator,
        speed: Number(savedRec.speed || 0),
        speedStd: savedRec.speedStd !== undefined && savedRec.speedStd !== null ? Number(savedRec.speedStd) : 0,
        speedSet: savedRec.speedSet !== undefined && savedRec.speedSet !== null ? Number(savedRec.speedSet) : 0,
        targetKg: Number(savedRec.targetKg || 0),
        actualKg: Number(savedRec.actualKg || 0),
        goodKg: Number(savedRec.goodKg || 0),
        rejectKg: Number(savedRec.rejectKg || 0),
        breakdownMin: Number(savedRec.breakdownMin || 0),
        notes: String(savedRec.notes || '').slice(0, 2000),
        linkedEventIds: Array.isArray(savedRec.linkedEventIds)
          ? savedRec.linkedEventIds.slice(0, 50).map((id) => String(id).slice(0, 64))
          : [],
        createdAt: new Date().toISOString(),
        backedUpToSheet: false,
        backedUpAt: null
      });
    } catch (fsErr) {
      fsWriteOk = false;
      if (fsErr instanceof Error && fsErr.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }
      const list = this.getLocalRecords().map((r: any) =>
        r.id === docId ? { ...r, _pendingFirestore: true } : r
      );
      this.setLocalRecords(list);
      console.warn("Saved OEE to local cache (Firebase pending, syncing to Google Sheet):", fsErr);
    }

    const targetSheet = getOeeTargetSheetName(savedRec.machine);

    if (fsWriteOk) {
      // Background near-real-time sync to Google Sheet (~5s after Firebase)
      this.scheduleSheetSync('oee_records', docId, () => this.sendOeeToSheet(savedRec, targetSheet), 5000);
    } else {
      // Firestore unavailable/quota exceeded: push straight to Google Sheet immediately
      void this.sendOeeToSheet(savedRec, targetSheet).then(ok => {
        if (ok) {
          const updated = this.getLocalRecords().map((r: any) =>
            r.id === docId ? { ...r, backedUpToSheet: true, backedUpAt: new Date().toISOString() } : r
          );
          this.setLocalRecords(updated);
        }
      });
    }

    return { success: true, primary: fsWriteOk ? 'firebase' : 'sheet', targetSheet };
  },

  parseSealSheetRows(rawSheetRows: any[], sheetLabel: string = 'TPM_Logs'): InspectionRecord[] {
    if (!Array.isArray(rawSheetRows) || rawSheetRows.length === 0) return [];

    const parseOptNum = (v: any): number | null => {
      if (v === undefined || v === null || v === '') return null;
      if (typeof v === 'number') return isNaN(v) ? null : v;
      const n = Number(String(v).replace(/,/g, '').trim());
      return isNaN(n) ? null : n;
    };

    const evalNumRange = (val: number | null, min: number | null, max: number | null): string => {
      if (val === null || min === null || max === null) return 'pass';
      return val >= min && val <= max ? 'pass' : 'fail';
    };

    const evalStrRange = (valStr: string | null, min: number | null, max: number | null): string => {
      if (!valStr || min === null || max === null) return 'pass';
      const clean = valStr.trim();
      if (/[-–~]/.test(clean)) {
        const parts = clean.split(/[-–~]/).map(p => parseFloat(p.trim()));
        if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
          return parts[0] >= min && parts[1] <= max ? 'pass' : 'fail';
        }
      } else {
        const n = parseFloat(clean);
        if (!isNaN(n)) return n >= min && n <= max ? 'pass' : 'fail';
      }
      return 'pass';
    };

    const normalizePassFail = (val: any): string => {
      const s = String(val ?? '').trim();
      if (!s) return 'pass';
      if (s === 'ผ่าน' || s.toLowerCase() === 'pass') return 'pass';
      if (s === 'ไม่ผ่าน' || s.toLowerCase() === 'fail') return 'fail';
      return s;
    };

    const extractIsoFromSeq = (seq: any): string | null => {
      if (typeof seq !== 'string') return null;
      const m = seq.trim().match(/^(\d{13})/);
      if (!m) return null;
      const ms = parseInt(m[1], 10);
      const d = new Date(ms);
      if (isNaN(d.getTime())) return null;
      return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
    };

    const out: InspectionRecord[] = [];
    for (let idx = 0; idx < rawSheetRows.length; idx++) {
      const r = rawSheetRows[idx];
      if (!r) continue;
      const seqVal = r['ลำดับ'] ?? r.id ?? r.ID;
      const machineRaw = r['เครื่องบรรจุ'] ?? r['เครื่องจักร'] ?? r.machine ?? r.Machine;
      const rawDtDirect = r['วันที่/เวลา'] ?? r.datetime ?? r.Timestamp ?? r['ข้อมูลวันที่'] ?? r.reportDate ?? r['วันที่'];
      if (!seqVal && !machineRaw && !rawDtDirect) continue;

      const rawDt = rawDtDirect || extractIsoFromSeq(seqVal);
      const datetime = normalizeDateTime(rawDt);
      const reportDate = normalizeReportDate(rawDt, datetime);
      const machine = String(machineRaw || 'เครื่องบรรจุ 1Kg No.1').trim();
      const isNo1Or2 = /No\.\s*[12]\b/i.test(machine) && !isDemerMachineName(machine);
      const shift = String(r['กะ'] ?? r.shift ?? r.Shift ?? 'A').trim();
      const shiftTypeRaw = String(r.shiftType ?? r['shift duration type'] ?? r['Duration shift'] ?? r['ประเภทกะ'] ?? '8h');
      const shiftType: '8h' | '12h' = shiftTypeRaw.includes('12') ? '12h' : '8h';
      const operatorRaw = String(r['ผู้ตรวจสอบ'] ?? r.operator ?? r['ชื่อผู้บันทึก'] ?? r.Operator ?? '-');
      const operator = operatorRaw.replace(/\s+/g, ' ').trim();

      const speed = parseNumeric(r['Speed (bag/min)'] ?? r.speed ?? r.Speed, 0);

      const topVal = parseOptNum(r['Temp บน']);
      const frontVal = parseOptNum(r['อุณหภูมิซีลหน้า (°C)']) ?? parseOptNum(r.tempFront) ?? parseOptNum(r['อุณหภูมิหน้า']);
      const tempFront = isNo1Or2 ? (topVal ?? frontVal) : (frontVal ?? topVal);

      const topMin = parseOptNum(r['Min อุณหภูมิซีลบน (°C)']);
      const frontMin = parseOptNum(r['Temp หน้า Min']) ?? parseOptNum(r.tempFrontMin);
      const tempFrontMin = (isNo1Or2 ? (topMin ?? frontMin) : (frontMin ?? topMin)) ?? 175;

      const topMax = parseOptNum(r['Max อุณหภูมิซีลบน (°C)']);
      const frontMax = parseOptNum(r['Temp หน้า Max']) ?? parseOptNum(r.tempFrontMax);
      const tempFrontMax = (isNo1Or2 ? (topMax ?? frontMax) : (frontMax ?? topMax)) ?? 210;

      const botVal = parseOptNum(r['Temp ล่าง']);
      const backVal = parseOptNum(r['อุณหภูมิซีลหลัง (°C)']) ?? parseOptNum(r.tempBack) ?? parseOptNum(r['อุณหภูมิหลัง']);
      const tempBack = isNo1Or2 ? (botVal ?? backVal) : (backVal ?? botVal);

      const botMin = parseOptNum(r['Min อุณหภูมิซีลล่าง (°C)']);
      const backMin = parseOptNum(r['Temp หลัง Min']) ?? parseOptNum(r.tempBackMin);
      const tempBackMin = (isNo1Or2 ? (botMin ?? backMin) : (backMin ?? botMin)) ?? 175;

      const botMax = parseOptNum(r['Max อุณหภูมิซีลล่าง (°C)']);
      const backMax = parseOptNum(r['Temp หลัง Max']) ?? parseOptNum(r.tempBackMax);
      const tempBackMax = (isNo1Or2 ? (botMax ?? backMax) : (backMax ?? botMax)) ?? 210;

      const tempMid = parseOptNum(r['อุณหภูมิซีลกลาง (°C)']) ?? parseOptNum(r.tempMid) ?? parseOptNum(r['อุณหภูมิกลาง']);
      const tempMidMin = (parseOptNum(r['Temp กลาง Min']) ?? parseOptNum(r.tempMidMin)) ?? 175;
      const tempMidMax = (parseOptNum(r['Temp กลาง Max']) ?? parseOptNum(r.tempMidMax)) ?? 210;

      const rawTimeFb = r['เวลาแช่จอซีลหน้า-หลัง (ms)'] ?? r.timeFrontBack;
      const timeFrontBack = rawTimeFb !== undefined && rawTimeFb !== null && String(rawTimeFb).trim() !== '' ? String(rawTimeFb).trim() : null;
      const timeFrontBackMin = parseOptNum(r['แช่จอหน้า-หลัง Min']) ?? parseOptNum(r.timeFrontBackMin);
      const timeFrontBackMax = parseOptNum(r['แช่จอหน้า-หลัง Max']) ?? parseOptNum(r.timeFrontBackMax);

      const rawTimeMid = r['เวลาแช่จอซีลกลาง (ms)'] ?? r.timeMid;
      const timeMid = rawTimeMid !== undefined && rawTimeMid !== null && String(rawTimeMid).trim() !== '' ? String(rawTimeMid).trim() : null;
      const timeMidMin = parseOptNum(r['แช่จอกลาง Min']) ?? parseOptNum(r.timeMidMin);
      const timeMidMax = parseOptNum(r['แช่จอกลาง Max']) ?? parseOptNum(r.timeMidMax);

      const rowId = seqVal || makeDeterministicId(`gs_seal_${sheetLabel}`, idx, reportDate, machine, shift, operator, tempFront, tempBack, tempMid);

      out.push({
        id: String(rowId),
        _fromSheet: true,
        recordType: 'sealTemp' as const,
        machine,
        datetime,
        reportDate,
        shift,
        shiftType,
        operator,
        speed,
        tempFront,
        tempFrontMin,
        tempFrontMax,
        tfStatus: evalNumRange(tempFront, tempFrontMin, tempFrontMax),
        tempBack,
        tempBackMin,
        tempBackMax,
        tbStatus: evalNumRange(tempBack, tempBackMin, tempBackMax),
        tempMid,
        tempMidMin,
        tempMidMax,
        tmStatus: evalNumRange(tempMid, tempMidMin, tempMidMax),
        timeFrontBack,
        timeFrontBackMin,
        timeFrontBackMax,
        timeFbStatus: evalStrRange(timeFrontBack, timeFrontBackMin, timeFrontBackMax),
        timeMid,
        timeMidMin,
        timeMidMax,
        timeMStatus: evalStrRange(timeMid, timeMidMin, timeMidMax),
        lot: normalizePassFail(r['Lot No.'] ?? r.lot),
        teflon: normalizePassFail(r['เปลี่ยนเทปล่อนตามรอบ'] ?? r.teflon),
        packSealTop: normalizePassFail(r['รอย Seal ถุงน้ำตาล (บน)'] ?? r.packSealTop),
        packSealMid: normalizePassFail(r['รอย Seal ถุงน้ำตาล (กลาง)'] ?? r.packSealMid),
        packSealBot: normalizePassFail(r['รอย Seal ถุงน้ำตาล (ล่าง)'] ?? r.packSealBot),
        hole: normalizePassFail(r['ตำแหน่งรูเข็ม'] ?? r.hole),
        targetKg: null,
        actualKg: null,
        goodKg: null,
        rejectKg: null,
        breakdownMin: 0,
        notes: String(r['หมายเหตุ'] ?? r.notes ?? '')
      });
    }
    return out;
  },

  isSealQuarterlyActive(): boolean {
    try {
      return localStorage.getItem(SEAL_QUARTERLY_ACTIVE_KEY) === '1';
    } catch {
      return false;
    }
  },

  async fetchSealTempRecords(options?: {
    year?: number | 'all';
    quarter?: SealQuarter | 'all';
    reconcileWithSheet?: boolean;
    line?: '1kg' | 'demer' | 'all';
  }): Promise<InspectionRecord[]> {
    const sealSheetId = "1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y";
    const sealSheetName = "TPM_Logs";
    const sealDemerSheetName = "TPM_Log Demer";
    const sealGasUrl = "https://script.google.com/macros/s/AKfycby1OLawv9WzsLVF6VJ5e86gngNXqYOH1lbUhWG5eu5ouWb3YQPhY6ikugNQq1N1g5NXIg/exec";
    const requestedLine = options?.line || 'all';

    const nowInfo = getSealQuarterInfoForDate(new Date());
    const targetQuarterSheets: string[] = [];

    if (requestedLine !== 'demer') {
      if (!options || (!options.year && !options.quarter)) {
        targetQuarterSheets.push(nowInfo.sheetName);
      } else {
        const yearsToLoad: number[] =
          options.year === 'all' || !options.year
            ? [nowInfo.year, nowInfo.year - 1]
            : [Number(options.year)];
        const quartersToLoad: SealQuarter[] =
          !options.quarter || options.quarter === 'all'
            ? [...SEAL_QUARTERS]
            : [options.quarter];

        for (const y of yearsToLoad) {
          for (const q of quartersToLoad) {
            targetQuarterSheets.push(getSealQuarterSheetName(y, q));
          }
        }
      }
    }

    const shouldFetchDemer = requestedLine === 'demer' || requestedLine === 'all';
    let firestoreRecords: InspectionRecord[] = [];
    let sheetRecords: (InspectionRecord & { _fromSheet?: boolean })[] = [];

    const [fsResult, baseResult, demerResult, ...quarterResults] = await Promise.allSettled([
      getDocs(query(collection(db, "seal_temp_records"))),
      this.fetchGoogleSheetViaGVizWithMeta(sealSheetId, sealSheetName),
      shouldFetchDemer
        ? this.fetchGoogleSheetViaGVizWithMeta(sealSheetId, sealDemerSheetName)
        : Promise.resolve({ ok: false, rows: [], sig: null }),
      ...targetQuarterSheets.map(qName => this.fetchGoogleSheetViaGVizWithMeta(sealSheetId, qName))
    ]);

    const fsFetchOk = fsResult.status === 'fulfilled';
    if (fsFetchOk && !fsResult.value.empty) {
      firestoreRecords = fsResult.value.docs.map(mapFirestoreSealDoc);
    } else if (fsResult.status === 'rejected') {
      console.warn("Firestore fetch seal temp error (falling back to Google Sheet):", fsResult.reason);
    }

    const fetchedPrefixes: string[] = [];
    const baseMeta = baseResult.status === 'fulfilled' ? baseResult.value : { ok: false, rows: [], sig: null };
    const demerMeta = demerResult.status === 'fulfilled' ? demerResult.value : { ok: false, rows: [], sig: null };
    let sheetFetchOk = baseMeta.ok || demerMeta.ok;
    let foundDistinctQuarterSheet = false;
    const coveredQuarterSet = new Set<string>();

    try {
      const baseSig = baseMeta.sig;

      if (requestedLine !== 'demer') {
        if (baseMeta.rows.length > 0) {
          fetchedPrefixes.push('gs_seal_TPM_Logs_');
          sheetRecords.push(
            ...this.parseSealSheetRows(baseMeta.rows, 'TPM_Logs').filter(r => !isDemerMachineName(r.machine))
          );
        }

        let currentQuarterExists = false;
        for (let i = 0; i < targetQuarterSheets.length; i++) {
          const qName = targetQuarterSheets[i];
          const qRes = quarterResults[i];
          if (!qRes || qRes.status !== 'fulfilled') continue;
          const { ok, rows, sig } = qRes.value;
          if (!ok) continue;
          sheetFetchOk = true;
          coveredQuarterSet.add(qName);
          // Google GViz silently falls back to the first sheet (TPM_Logs) if a sheet name doesn't exist
          if (sig && baseSig && sig === baseSig && rows.length > 0) {
            continue;
          }
          if (sig && baseSig && sig !== baseSig) {
            foundDistinctQuarterSheet = true;
            if (qName === nowInfo.sheetName) currentQuarterExists = true;
          }
          if (rows.length > 0) {
            foundDistinctQuarterSheet = true;
            if (qName === nowInfo.sheetName) currentQuarterExists = true;
            fetchedPrefixes.push(`gs_seal_${qName}_`);
            sheetRecords.push(
              ...this.parseSealSheetRows(rows, qName).filter(r => !isDemerMachineName(r.machine))
            );
          }
        }

        if (foundDistinctQuarterSheet) {
          if (baseMeta.rows.length === 0) {
            fetchedPrefixes.push('gs_seal_TPM_Logs_');
          }
          try {
            localStorage.setItem(SEAL_QUARTERLY_ACTIVE_KEY, '1');
          } catch {}
        }

        // Automatically request creation of the new quarter's sheet on 1/1, 1/4, 1/7, 1/10 if active and not yet created
        if ((foundDistinctQuarterSheet || this.isSealQuarterlyActive()) && !currentQuarterExists) {
          this.ensureSealQuarterSheet(nowInfo.year, nowInfo.quarter).catch(() => {});
        }

        if (sheetRecords.length === 0) {
          const gasRes = await this.fetchViaAppsScriptWithMeta(sealGasUrl, sealSheetId, sealSheetName);
          if (gasRes.ok) sheetFetchOk = true;
          if (gasRes.rows.length > 0) {
            sheetRecords.push(
              ...this.parseSealSheetRows(gasRes.rows, 'TPM_Logs').filter(r => !isDemerMachineName(r.machine))
            );
          }
        }
      }

      if (shouldFetchDemer) {
        // Guard against GViz silent fallback to TPM_Logs when TPM_Log Demer tab does not exist yet
        const demerIsDistinctSheet = Boolean(
          demerMeta.ok && (!baseSig || !demerMeta.sig || demerMeta.sig !== baseSig)
        );
        let parsedDemerRows: InspectionRecord[] = [];
        if (demerIsDistinctSheet && demerMeta.rows.length > 0) {
          fetchedPrefixes.push(`gs_seal_${sealDemerSheetName}_`);
          parsedDemerRows = this.parseSealSheetRows(demerMeta.rows, sealDemerSheetName).filter(r =>
            isDemerMachineName(r.machine)
          );
        } else if (requestedLine === 'demer') {
          const gasDemerRes = await this.fetchViaAppsScriptWithMeta(sealGasUrl, sealSheetId, sealDemerSheetName);
          if (gasDemerRes.ok) sheetFetchOk = true;
          if (gasDemerRes.rows.length > 0) {
            fetchedPrefixes.push(`gs_seal_${sealDemerSheetName}_`);
            parsedDemerRows = this.parseSealSheetRows(gasDemerRes.rows, sealDemerSheetName).filter(r =>
              isDemerMachineName(r.machine)
            );
          }
        }
        if (parsedDemerRows.length > 0) {
          sheetRecords.push(...parsedDemerRows);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch Seal Temp records from Sheet:", err);
    }

    const matchesRequestedLine = (r: InspectionRecord): boolean => {
      if (requestedLine === 'demer') return isDemerMachineName(r.machine);
      if (requestedLine === '1kg') return !isDemerMachineName(r.machine);
      return true;
    };

    const sealSig = (r: InspectionRecord) =>
      `${r.reportDate}|${r.machine}|${r.shift}|${String(r.operator || '').replace(/\s+/g, ' ').trim()}|${r.tempFront}|${r.tempBack}|${r.tempMid}`;

    if (options?.reconcileWithSheet && sheetFetchOk && sheetRecords.length > 0 && firestoreRecords.length > 0) {
      const sheetIdSet = new Set(sheetRecords.map(r => String(r.id)));
      const sheetSigSet = new Set(sheetRecords.map(sealSig));
      const keptFirestore: InspectionRecord[] = [];
      for (const r of firestoreRecords) {
        if (!matchesRequestedLine(r)) {
          keptFirestore.push(r);
          continue;
        }
        const qInfo = getSealQuarterInfoForDate(r.reportDate || r.datetime);
        const isCovered = isDemerMachineName(r.machine) || !foundDistinctQuarterSheet || coveredQuarterSet.has(qInfo.sheetName);
        if (
          isCovered &&
          r.backedUpToSheet === true &&
          r._docId &&
          !sheetIdSet.has(String(r.id)) &&
          !sheetSigSet.has(sealSig(r))
        ) {
          try {
            await deleteDoc(doc(db, "seal_temp_records", r._docId));
            continue;
          } catch (delErr) {
            console.warn(`Reconcile delete SealTemp (${r._docId}) failed:`, delErr);
          }
        }
        keptFirestore.push(r);
      }
      firestoreRecords = keptFirestore;
    }

    const fsDocIds = new Set(firestoreRecords.map(r => String(r._docId || r.id)));
    const allCached = this.getLocalSealTempRecords();
    const otherLineCached = requestedLine === 'all' ? [] : allCached.filter(r => r && r.id && !matchesRequestedLine(r));
    const cached = allCached.filter((r: any) => {
      if (!r || !r.id) return false;
      if (!matchesRequestedLine(r)) return false;
      const sid = String(r.id);
      if (isLegacyRandomSheetId(sid)) return false;
      if (sheetFetchOk && (r._fromSheet || sid.startsWith('gs_seal_'))) {
        if (sid.startsWith('gs_seal_') && fetchedPrefixes.length > 0 && !options?.reconcileWithSheet) {
          for (let i = 0; i < fetchedPrefixes.length; i++) {
            if (sid.startsWith(fetchedPrefixes[i])) return false;
          }
          return true;
        }
        return false;
      }
      if (fsFetchOk && r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) {
        return false;
      }
      return true;
    });
    const scopedFsRecords = firestoreRecords.filter(matchesRequestedLine);
    const map = new Map<string, InspectionRecord>();
    const fsSignatures = new Set(scopedFsRecords.map(sealSig));

    [...cached, ...scopedFsRecords].forEach(r => {
      if (r && r.id) map.set(String(r.id), r);
    });

    sheetRecords.forEach(r => {
      if (!matchesRequestedLine(r)) return;
      const sig = sealSig(r);
      if (!map.has(r.id) && !fsSignatures.has(sig)) {
        map.set(r.id, r);
      }
    });

    const combinedScoped = sortRecordsDesc(Array.from(map.values()));
    const combinedAll = sortRecordsDesc([...combinedScoped, ...otherLineCached]);
    if (sheetFetchOk || fsFetchOk || combinedAll.length > 0) {
      this.setLocalSealTempRecords(combinedAll);
    }
    return combinedScoped;
  },

  async sendSealTempToSheet(record: InspectionRecord): Promise<boolean> {
    const sealSheetId = "1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y";
    const sealGasUrl = "https://script.google.com/macros/s/AKfycby1OLawv9WzsLVF6VJ5e86gngNXqYOH1lbUhWG5eu5ouWb3YQPhY6ikugNQq1N1g5NXIg/exec";
    const isDemer = isDemerMachineName(record.machine);
    const qInfo = getSealQuarterInfoForDate(record.reportDate || record.datetime);
    const targetSheet = isDemer
      ? "TPM_Log Demer"
      : (this.isSealQuarterlyActive() ? qInfo.sheetName : "TPM_Logs");
    const targetQuarterSheet = isDemer ? "TPM_Log Demer" : qInfo.sheetName;

    const payload = {
      action: "saveRecord",
      sheetId: sealSheetId,
      sheetName: targetSheet,
      quarterSheetName: targetQuarterSheet,
      line: isDemer ? "demer" : "1kg",
      isDemer,
      year: qInfo.year,
      quarter: qInfo.quarter,
      id: String(record.id),
      datetime: record.datetime || new Date().toISOString(),
      reportDate: record.reportDate || new Date().toISOString().slice(0, 10),
      machine: record.machine || "",
      shift: record.shift || "A",
      shiftType: record.shiftType || "8h",
      operator: record.operator || "",
      speed: record.speed ?? '',
      tempFront: record.tempFront ?? '',
      tempFrontMin: record.tempFrontMin ?? '',
      tempFrontMax: record.tempFrontMax ?? '',
      tempBack: record.tempBack ?? '',
      tempBackMin: record.tempBackMin ?? '',
      tempBackMax: record.tempBackMax ?? '',
      tempMid: record.tempMid ?? '',
      tempMidMin: record.tempMidMin ?? '',
      tempMidMax: record.tempMidMax ?? '',
      timeFrontBack: record.timeFrontBack ?? '',
      timeFrontBackMin: record.timeFrontBackMin ?? '',
      timeFrontBackMax: record.timeFrontBackMax ?? '',
      timeMid: record.timeMid ?? '',
      timeMidMin: record.timeMidMin ?? '',
      timeMidMax: record.timeMidMax ?? '',
      lot: record.lot || 'pass',
      teflon: record.teflon || 'pass',
      packSealTop: record.packSealTop || 'pass',
      packSealMid: record.packSealMid || 'pass',
      packSealBot: record.packSealBot || 'pass',
      hole: record.hole || 'pass',
      notes: record.notes || ''
    };

    try {
      await fetch(sealGasUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return true;
    } catch (err) {
      console.warn("Seal Temp Sheet backup warning:", err);
      return false;
    }
  },

  async submitSealTempRecord(record: InspectionRecord): Promise<{ success: boolean; primary: 'firebase' | 'sheet'; targetSheet: string; quarterSheetName: string }> {
    const docId = safeDocId(record.id, 'seal');
    const savedRec: InspectionRecord = {
      ...record,
      id: docId,
      _docId: docId,
      backedUpToSheet: false,
      backedUpAt: null
    };

    const cached = this.getLocalSealTempRecords().filter(r => String(r.id) !== docId);
    cached.unshift(savedRec);
    this.setLocalSealTempRecords(cached);

    const path = `seal_temp_records/${docId}`;
    let fsWriteOk = true;
    try {
      await setDoc(doc(db, "seal_temp_records", docId), {
        id: docId,
        machine: savedRec.machine,
        datetime: savedRec.datetime,
        reportDate: savedRec.reportDate || normalizeReportDate(savedRec.datetime),
        shift: savedRec.shift,
        shiftType: savedRec.shiftType,
        operator: savedRec.operator,
        speed: Number(savedRec.speed || 0),
        tempFront: savedRec.tempFront !== undefined && savedRec.tempFront !== null ? Number(savedRec.tempFront) : null,
        tempFrontMin: savedRec.tempFrontMin !== undefined && savedRec.tempFrontMin !== null ? Number(savedRec.tempFrontMin) : null,
        tempFrontMax: savedRec.tempFrontMax !== undefined && savedRec.tempFrontMax !== null ? Number(savedRec.tempFrontMax) : null,
        tempBack: savedRec.tempBack !== undefined && savedRec.tempBack !== null ? Number(savedRec.tempBack) : null,
        tempBackMin: savedRec.tempBackMin !== undefined && savedRec.tempBackMin !== null ? Number(savedRec.tempBackMin) : null,
        tempBackMax: savedRec.tempBackMax !== undefined && savedRec.tempBackMax !== null ? Number(savedRec.tempBackMax) : null,
        tempMid: savedRec.tempMid !== undefined && savedRec.tempMid !== null ? Number(savedRec.tempMid) : null,
        tempMidMin: savedRec.tempMidMin !== undefined && savedRec.tempMidMin !== null ? Number(savedRec.tempMidMin) : null,
        tempMidMax: savedRec.tempMidMax !== undefined && savedRec.tempMidMax !== null ? Number(savedRec.tempMidMax) : null,
        timeFrontBack: savedRec.timeFrontBack ? String(savedRec.timeFrontBack) : null,
        timeFrontBackMin: savedRec.timeFrontBackMin !== undefined && savedRec.timeFrontBackMin !== null ? Number(savedRec.timeFrontBackMin) : null,
        timeFrontBackMax: savedRec.timeFrontBackMax !== undefined && savedRec.timeFrontBackMax !== null ? Number(savedRec.timeFrontBackMax) : null,
        timeMid: savedRec.timeMid ? String(savedRec.timeMid) : null,
        timeMidMin: savedRec.timeMidMin !== undefined && savedRec.timeMidMin !== null ? Number(savedRec.timeMidMin) : null,
        timeMidMax: savedRec.timeMidMax !== undefined && savedRec.timeMidMax !== null ? Number(savedRec.timeMidMax) : null,
        lot: savedRec.lot || 'pass',
        teflon: savedRec.teflon || 'pass',
        packSealTop: savedRec.packSealTop || 'pass',
        packSealMid: savedRec.packSealMid || 'pass',
        packSealBot: savedRec.packSealBot || 'pass',
        hole: savedRec.hole || 'pass',
        notes: savedRec.notes || '',
        createdAt: new Date().toISOString(),
        backedUpToSheet: false,
        backedUpAt: null
      });
    } catch (fsErr) {
      fsWriteOk = false;
      if (fsErr instanceof Error && fsErr.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }
      const list = this.getLocalSealTempRecords().map((r: any) =>
        r.id === docId ? { ...r, _pendingFirestore: true } : r
      );
      this.setLocalSealTempRecords(list);
      console.warn("Saved Seal Temp to local cache (Firebase pending, syncing to Google Sheet):", fsErr);
    }

    const isDemer = isDemerMachineName(savedRec.machine);
    const qInfo = getSealQuarterInfoForDate(savedRec.reportDate || savedRec.datetime);
    const targetSheet = isDemer
      ? "TPM_Log Demer"
      : (this.isSealQuarterlyActive() ? qInfo.sheetName : "TPM_Logs");
    const quarterSheetName = isDemer ? "TPM_Log Demer" : qInfo.sheetName;

    if (fsWriteOk) {
      // Background near-real-time sync to Google Sheet (~5s after Firebase)
      this.scheduleSheetSync('seal_temp_records', docId, () => this.sendSealTempToSheet(savedRec), 5000);
    } else {
      // Firestore unavailable/quota exceeded: push straight to Google Sheet immediately
      void this.sendSealTempToSheet(savedRec).then(ok => {
        if (ok) {
          const updated = this.getLocalSealTempRecords().map((r: any) =>
            r.id === docId ? { ...r, backedUpToSheet: true, backedUpAt: new Date().toISOString() } : r
          );
          this.setLocalSealTempRecords(updated);
        }
      });
    }

    return { success: true, primary: fsWriteOk ? 'firebase' : 'sheet', targetSheet, quarterSheetName };
  },

  async ensureSealQuarterSheet(year: number, quarter: SealQuarter): Promise<{ requested: boolean }> {
    const sheetName = getSealQuarterSheetName(year, quarter);
    try {
      if (localStorage.getItem(SEAL_AUTO_ENSURED_KEY) === sheetName) {
        return { requested: false };
      }
      localStorage.setItem(SEAL_AUTO_ENSURED_KEY, sheetName);
    } catch {}

    const sealSheetId = "1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y";
    const sealGasUrl = "https://script.google.com/macros/s/AKfycby1OLawv9WzsLVF6VJ5e86gngNXqYOH1lbUhWG5eu5ouWb3YQPhY6ikugNQq1N1g5NXIg/exec";
    try {
      await fetch(sealGasUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "ensureQuarterSheet",
          sheetId: sealSheetId,
          quarterSheetName: sheetName,
          year,
          quarter
        })
      });
      return { requested: true };
    } catch {
      return { requested: false };
    }
  },

  async archiveSealTempQuarterly(keepCurrentQuarter = false): Promise<{ requested: boolean }> {
    const sealSheetId = "1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y";
    const sealGasUrl = "https://script.google.com/macros/s/AKfycby1OLawv9WzsLVF6VJ5e86gngNXqYOH1lbUhWG5eu5ouWb3YQPhY6ikugNQq1N1g5NXIg/exec";
    try {
      await fetch(sealGasUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "archiveQuarterly",
          sheetId: sealSheetId,
          sourceSheetName: "TPM_Logs",
          keepCurrentQuarter
        })
      });
      return { requested: true };
    } catch (err) {
      console.warn("Archive quarterly request failed:", err);
      return { requested: false };
    }
  },

  parseFilmRollSheetRows(rawSheetRows: any[], sheetLabel: string = FILM_SHEET_1KG): any[] {
    if (!Array.isArray(rawSheetRows) || rawSheetRows.length === 0) return [];
    return rawSheetRows
      .filter((r: any) => {
        if (!r) return false;
        const machineVal = pickField(r, ['machine', 'เครื่องจักร', 'Machine']);
        const dtVal = pickField(r, ['datetime', 'Timestamp', 'date', 'filmDate', 'ข้อมูลวันที่', 'วันที่']);
        if (!machineVal && !dtVal) return false;
        if (String(machineVal || '').trim() === 'เครื่องจักร' || String(dtVal || '').trim() === 'date') return false;
        return true;
      })
      .map((r: any, idx: number) => {
        const rawDt = pickField(r, ['datetime', 'Timestamp', 'date', 'filmDate', 'ข้อมูลวันที่', 'วันที่']);
        const datetime = normalizeDateTime(rawDt);
        const rawFilmDate = pickField(r, ['filmDate', 'date', 'ข้อมูลวันที่', 'วันที่']);
        const filmDate = rawFilmDate ? normalizeReportDate(rawFilmDate, datetime) : normalizeReportDate(datetime);
        const machine = String(pickField(r, ['machine', 'เครื่องจักร', 'Machine']) ?? 'เครื่องบรรจุ 1Kg No.1').trim();
        const operator = String(pickField(r, ['operator', 'Operator', 'ชื่อผู้บันทึก', 'ผู้บันทึก']) ?? '-').trim();
        const shift = String(pickField(r, ['shift', 'กะ', 'Shift']) ?? 'A').trim();
        const shiftTypeRaw = String(pickField(r, ['shiftType', 'Duration shift', 'shift duration type', 'ประเภทกะ']) ?? '8h');
        const shiftType = shiftTypeRaw.includes('12') ? '12h' : '8h';
        const supplier = String(pickField(r, ['supplier', 'Supplier']) ?? 'TG').trim();
        const rawChangeTime = pickField(r, ['changeTime', 'เวลาเปลี่ยนม้วนฟิล์ม__formatted', 'เวลาเปลี่ยนม้วนฟิล์ม', 'Change Time']);
        const changeTime = normalizeTimeOnly(rawChangeTime);
        const rawLinkCol = pickField(r, ['Link', 'link', 'Drive Link', 'driveLink', 'URL', 'url']);
        const rawPhotoCol = pickField(r, ['tagPhoto', 'รูปป้าย Tag', 'Tag Photo', 'รูปป้าย']);
        const rawTagPhoto =
          (rawLinkCol && extractGoogleDriveFileId(String(rawLinkCol)) ? rawLinkCol : null) ||
          (rawPhotoCol && extractGoogleDriveFileId(String(rawPhotoCol)) ? rawPhotoCol : null) ||
          rawLinkCol ||
          rawPhotoCol ||
          '';
        const driveLink = toGoogleDriveViewUrl(rawTagPhoto);
        const tagPhoto = normalizeDriveImageUrl(rawTagPhoto);
        const rowId =
          pickField(r, ['id', 'ID']) ||
          makeDeterministicId(`gs_film_${sheetLabel}`, idx, filmDate, machine, shift, operator, supplier, changeTime);

        return {
          id: String(rowId),
          _fromSheet: true,
          machine,
          operator,
          shift,
          shiftType,
          supplier,
          filmDate,
          changeTime,
          tagPhoto,
          driveLink,
          rawTagPhoto: driveLink || rawTagPhoto || '',
          datetime
        };
      });
  },

  async fetchFilmRollRecordsWithMeta(options?: {
    reconcileWithSheet?: boolean;
    fallbackLocal?: any[];
    line?: '1kg' | 'demer' | 'all';
    sheetOnly?: boolean;
  }): Promise<{
    records: any[];
    firebaseCount: number;
    sheetCount: number;
    firebaseOk: boolean;
    sheetOk: boolean;
  }> {
    const requestedLine = options?.line || 'all';
    const matchesRequestedLine = (r: any): boolean => {
      const m = r?.machine ?? r?.['เครื่องจักร'] ?? '';
      if (requestedLine === 'demer') return isDemerMachineName(m);
      if (requestedLine === '1kg') return !isDemerMachineName(m);
      return true;
    };

    const rawLocal = this.getLocalFilmRollRecords();
    const localMap = new Map<string, any>();
    [...rawLocal, ...(options?.fallbackLocal || [])].forEach((r: any) => {
      if (!r || !r.id) return;
      const sid = String(r.id);
      if (!localMap.has(sid)) localMap.set(sid, r);
    });
    const allLocalData = Array.from(localMap.values());
    const otherLineLocal = requestedLine === 'all' ? [] : allLocalData.filter(r => !matchesRequestedLine(r));
    let localData = allLocalData.filter(matchesRequestedLine);

    let firestoreRecords: any[] = [];
    let sheetRecords: any[] = [];

    const shouldFetch1Kg = requestedLine === '1kg' || requestedLine === 'all';
    const shouldFetchDemer = requestedLine === 'demer' || requestedLine === 'all';

    const [fsResult, legacyResult, sheet1KgResult, sheetDemerResult] = await Promise.allSettled([
      options?.sheetOnly
        ? Promise.resolve(null)
        : getDocs(query(collection(db, "film_roll_records"))),
      this.fetchGoogleSheetViaGVizWithMeta(FILM_SHEET_ID, FILM_SHEET_LEGACY),
      shouldFetch1Kg
        ? this.fetchGoogleSheetViaGVizWithMeta(FILM_SHEET_ID, FILM_SHEET_1KG)
        : Promise.resolve({ ok: false, rows: [], sig: null }),
      shouldFetchDemer
        ? this.fetchGoogleSheetViaGVizWithMeta(FILM_SHEET_ID, FILM_SHEET_DEMER)
        : Promise.resolve({ ok: false, rows: [], sig: null })
    ]);

    const fsFetchOk = !options?.sheetOnly && fsResult.status === 'fulfilled' && fsResult.value !== null;
    if (fsFetchOk && fsResult.value && !fsResult.value.empty) {
      firestoreRecords = fsResult.value.docs.map(mapFirestoreFilmDoc);
    } else if (fsResult.status === 'rejected') {
      if (fsResult.reason instanceof Error && fsResult.reason.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsResult.reason, OperationType.LIST, 'film_roll_records');
      }
      console.warn("Firestore fetch film roll error (falling back to Google Sheet):", fsResult.reason);
    }

    // Retry / auto-sync only genuine unsynced local film roll records to Firestore (never push Base64 blobs!)
    if (fsFetchOk) {
      const existingFsIds = new Set(firestoreRecords.map(r => String(r._docId || r.id)));
      const itemsToSyncToFs = localData.filter((r: any) => {
        if (!r || !r.id) return false;
        const sid = String(r.id);
        if (r._fromSheet || sid.startsWith('gs_') || sid.startsWith('film_verify_') || isLegacyRandomSheetId(sid)) return false;
        if (r._pendingFirestore) return true;
        if (!r._docId) {
          const targetId = safeDocId(r.id, 'film');
          return !existingFsIds.has(targetId);
        }
        return false;
      });

      if (itemsToSyncToFs.length > 0) {
        const syncedMap = new Map<string, string>();
        for (const item of itemsToSyncToFs) {
          const docId = safeDocId(item._docId || item.id, 'film');
          if (existingFsIds.has(docId)) {
            syncedMap.set(String(item.id), docId);
            continue;
          }
          try {
            const safePhotoUrl = sanitizeTagPhotoForFirestore(item.rawTagPhoto || item.tagPhoto);
            await setDoc(doc(db, "film_roll_records", docId), {
              id: docId,
              machine: String(item.machine || 'เครื่องบรรจุ 1Kg No.1').slice(0, 100),
              operator: String(item.operator || '-').slice(0, 100),
              shift: String(item.shift || 'A').slice(0, 10),
              shiftType: String(item.shiftType || '8h').slice(0, 10),
              supplier: String(item.supplier || 'TG').slice(0, 50),
              filmDate: String(item.filmDate || '').slice(0, 32),
              changeTime: String(item.changeTime || '').slice(0, 32),
              tagPhoto: safePhotoUrl,
              datetime: String(item.datetime || new Date().toISOString()).slice(0, 64),
              createdAt: String(item.createdAt || new Date().toISOString()).slice(0, 64),
              backedUpToSheet: Boolean(item.backedUpToSheet),
              backedUpAt: item.backedUpAt ?? null
            });
            syncedMap.set(String(item.id), docId);
            existingFsIds.add(docId);
            firestoreRecords.push({
              ...item,
              id: docId,
              _docId: docId,
              tagPhoto: item.tagPhoto || normalizeDriveImageUrl(safePhotoUrl),
              _pendingFirestore: false
            });
          } catch (retryErr) {
            console.warn('Retry film roll upload warning:', retryErr);
          }
        }
        if (syncedMap.size > 0) {
          localData = localData.map((r: any) => {
            const newDocId = syncedMap.get(String(r.id));
            return newDocId ? { ...r, id: newDocId, _docId: newDocId, _pendingFirestore: false } : r;
          });
          this.setLocalFilmRollRecords([...localData, ...otherLineLocal]);
        }
      }
    }

    const legacyMeta = legacyResult.status === 'fulfilled' ? legacyResult.value : { ok: false, rows: [], sig: null };
    const meta1Kg = sheet1KgResult.status === 'fulfilled' ? sheet1KgResult.value : { ok: false, rows: [], sig: null };
    const metaDemer = sheetDemerResult.status === 'fulfilled' ? sheetDemerResult.value : { ok: false, rows: [], sig: null };
    const baseSig = legacyMeta.sig;
    let sheetFetchOk = legacyMeta.ok || meta1Kg.ok || metaDemer.ok;

    try {
      if (shouldFetch1Kg) {
        const isDistinct1Kg = Boolean(meta1Kg.ok && (!baseSig || !meta1Kg.sig || meta1Kg.sig !== baseSig));
        let parsed1Kg: any[] = [];
        if (isDistinct1Kg && meta1Kg.rows.length > 0) {
          parsed1Kg = this.parseFilmRollSheetRows(meta1Kg.rows, FILM_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
        }
        // If GViz returned no rows OR any row is missing its Google Drive Link/image (e.g. =IMAGE formula or unsynced Drive file),
        // fetch via Apps Script which reads formulas and auto-links files from Google Drive Folder!
        const needsGas1Kg = parsed1Kg.length === 0 || parsed1Kg.some(r => !r.driveLink && !r.tagPhoto);
        if (needsGas1Kg) {
          const gas1Kg = await this.fetchViaAppsScriptWithMeta(FILM_GAS_URL, FILM_SHEET_ID, FILM_SHEET_1KG);
          if (gas1Kg.ok) sheetFetchOk = true;
          if (gas1Kg.rows.length > 0) {
            const fromGas = this.parseFilmRollSheetRows(gas1Kg.rows, FILM_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
            if (fromGas.length > 0) parsed1Kg = fromGas;
          }
        }
        if (parsed1Kg.length > 0) {
          sheetRecords.push(...parsed1Kg);
        }
      }

      if (shouldFetchDemer) {
        const isDistinctDemer = Boolean(metaDemer.ok && (!baseSig || !metaDemer.sig || metaDemer.sig !== baseSig));
        let parsedDemer: any[] = [];
        if (isDistinctDemer && metaDemer.rows.length > 0) {
          parsedDemer = this.parseFilmRollSheetRows(metaDemer.rows, FILM_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
        }
        const needsGasDemer = parsedDemer.length === 0 || parsedDemer.some(r => !r.driveLink && !r.tagPhoto);
        if (needsGasDemer) {
          const gasDemer = await this.fetchViaAppsScriptWithMeta(FILM_GAS_URL, FILM_SHEET_ID, FILM_SHEET_DEMER);
          if (gasDemer.ok) sheetFetchOk = true;
          if (gasDemer.rows.length > 0) {
            const fromGas = this.parseFilmRollSheetRows(gasDemer.rows, FILM_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
            if (fromGas.length > 0) parsedDemer = fromGas;
          }
        }
        if (parsedDemer.length > 0) {
          sheetRecords.push(...parsedDemer);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch Film Roll records from Sheet:", err);
    }

    const filmSig = (r: any) =>
      `${normalizeReportDate(r.filmDate, r.datetime)}|${r.machine}|${r.shift}|${r.operator}|${r.supplier}|${r.changeTime}`;

    const scopedFsRecords = firestoreRecords.filter(matchesRequestedLine);
    const fsDocIds = new Set(scopedFsRecords.map(r => String(r._docId || r.id)));
    const cached = localData.filter((r: any) => {
      if (!r || !r.id) return false;
      const sid = String(r.id);
      if (sid.startsWith('film_verify_') || isLegacyRandomSheetId(sid)) return false;
      if (sheetFetchOk && (r._fromSheet || sid.startsWith('gs_'))) return false;
      if (fsFetchOk && r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) return false;
      return true;
    });
    const map = new Map<string, any>();
    const fsSignatures = new Set(scopedFsRecords.map(filmSig));

    cached.forEach(r => {
      if (r && r.id && !fsSignatures.has(filmSig(r))) {
        map.set(String(r.id), r);
      }
    });
    scopedFsRecords.forEach(r => {
      if (r && r.id) map.set(String(r.id), r);
    });

    sheetRecords.forEach(r => {
      if (!matchesRequestedLine(r)) return;
      const sig = filmSig(r);
      if (!map.has(r.id) && !fsSignatures.has(sig)) {
        map.set(r.id, r);
      } else {
        // Prefer Google Drive link from Sheet whenever existing record lacks a Drive photo!
        const existingEntry = map.get(r.id) || Array.from(map.values()).find(x => filmSig(x) === sig);
        const sheetHasDrive = Boolean(r.driveLink || (r.tagPhoto && extractGoogleDriveFileId(String(r.tagPhoto))));
        const existingHasDrive = Boolean(
          existingEntry?.driveLink ||
            (existingEntry?.tagPhoto && extractGoogleDriveFileId(String(existingEntry.tagPhoto)))
        );
        if (existingEntry && ((sheetHasDrive && !existingHasDrive) || (!existingEntry.tagPhoto && r.tagPhoto))) {
          existingEntry.tagPhoto = r.tagPhoto;
          existingEntry.driveLink = r.driveLink || toGoogleDriveViewUrl(r.rawTagPhoto || r.tagPhoto);
          existingEntry.rawTagPhoto = r.rawTagPhoto || r.driveLink || r.tagPhoto;
        }
      }
    });

    const combinedScoped = sortRecordsDesc(Array.from(map.values()));
    const combinedAll = sortRecordsDesc([...combinedScoped, ...otherLineLocal]);
    if (sheetFetchOk || fsFetchOk || combinedAll.length > 0) {
      this.setLocalFilmRollRecords(combinedAll);
    }
    return {
      records: combinedScoped,
      firebaseCount: scopedFsRecords.length,
      sheetCount: sheetRecords.length,
      firebaseOk: fsFetchOk,
      sheetOk: sheetFetchOk
    };
  },

  async fetchFilmRollRecords(options?: {
    reconcileWithSheet?: boolean;
    fallbackLocal?: any[];
    line?: '1kg' | 'demer' | 'all';
    sheetOnly?: boolean;
  }): Promise<any[]> {
    const res = await this.fetchFilmRollRecordsWithMeta(options);
    return res.records;
  },

  buildFilmRollSheetPayloadItem(record: any, sheetName?: string) {
    const isDemer = isDemerMachineName(record.machine);
    const targetSheet = sheetName || (isDemer ? FILM_SHEET_DEMER : FILM_SHEET_1KG);
    return {
      id: String(record.id),
      line: isDemer ? 'demer' : '1kg',
      isDemer,
      sheetName: targetSheet,
      datetime: record.datetime || new Date().toISOString(),
      filmDate: record.filmDate || normalizeReportDate(record.datetime),
      machine: record.machine || "",
      operator: record.operator || "",
      shift: record.shift || "A",
      shiftType: record.shiftType || "8h",
      supplier: record.supplier || "TG",
      changeTime: record.changeTime || "",
      tagPhoto: record.rawTagPhoto || record.tagPhoto || ""
    };
  },

  async uploadFilmRollToSheetWithMeta(
    record: any,
    sheetName?: string
  ): Promise<{ ok: boolean; fileUrl: string; sheet: string; photoError?: string }> {
    const targetSheet = sheetName || getFilmTargetSheetName(record.machine);
    const item = this.buildFilmRollSheetPayloadItem(record, targetSheet);
    const payload = {
      action: "saveRecord",
      sheetId: FILM_SHEET_ID,
      ...item,
      sheetName: targetSheet
    };

    try {
      // text/plain avoids CORS preflight while allowing us to read the returned Google Drive fileUrl
      const res = await fetchWithTimeout(
        FILM_GAS_URL,
        {
          method: "POST",
          mode: "cors",
          redirect: "follow",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload)
        },
        25000
      );
      if (res.ok) {
        const parsed = await res.json().catch(() => null);
        if (parsed && (parsed.success === true || parsed.status === 'ok')) {
          return {
            ok: true,
            fileUrl: typeof parsed.fileUrl === 'string' ? parsed.fileUrl : '',
            sheet: parsed.sheet || targetSheet,
            photoError: typeof parsed.photoError === 'string' ? parsed.photoError : ''
          };
        }
      }
    } catch (corsErr) {
      console.warn("Film Roll CORS POST failed, falling back to no-cors:", corsErr);
    }

    try {
      await fetch(FILM_GAS_URL, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload)
      });
      return { ok: true, fileUrl: '', sheet: targetSheet };
    } catch (err) {
      console.warn("Film Roll Sheet backup warning:", err);
      return { ok: false, fileUrl: '', sheet: targetSheet };
    }
  },

  async sendFilmRollToSheet(record: any, sheetName?: string): Promise<boolean> {
    const res = await this.uploadFilmRollToSheetWithMeta(record, sheetName);
    return res.ok;
  },

  async backupAndMigrateFilmRollsToSheets(options?: {
    line?: '1kg' | 'demer' | 'all';
    localFallbackRecords?: any[];
    onProgress?: (done: number, total: number) => void;
  }): Promise<{
    totalSent: number;
    count1Kg: number;
    countDemer: number;
    migratedBase64Count: number;
    source: 'firebase' | 'cache';
    quotaBlocked: boolean;
  }> {
    const requestedLine = options?.line || 'all';
    const matchesLine = (r: any) => {
      const m = r?.machine ?? r?.['เครื่องจักร'] ?? '';
      if (requestedLine === 'demer') return isDemerMachineName(m);
      if (requestedLine === '1kg') return !isDemerMachineName(m);
      return true;
    };

    let allRecords: any[] = [];
    let source: 'firebase' | 'cache' = 'firebase';
    let quotaBlocked = false;

    try {
      const snap = await getDocs(query(collection(db, "film_roll_records")));
      allRecords = snap.docs.map(d => ({
        ...mapFirestoreFilmDoc(d),
        _rawFirestoreDoc: d.data(),
        _fromFirestore: true
      }));
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        quotaBlocked = true;
      }
      source = 'cache';
      const combinedLocal = [
        ...this.getLocalFilmRollRecords(),
        ...(options?.localFallbackRecords || [])
      ];
      const dedup = new Map<string, any>();
      combinedLocal.forEach(r => {
        if (r && r.id && !dedup.has(String(r.id))) dedup.set(String(r.id), r);
      });
      allRecords = Array.from(dedup.values());
    }

    const scoped = allRecords.filter(matchesLine);
    const list1Kg = scoped.filter(r => !isDemerMachineName(r.machine));
    const listDemer = scoped.filter(r => isDemerMachineName(r.machine));

    const ordered = [
      ...list1Kg.map(r => ({ rec: r, targetSheet: FILM_SHEET_1KG })),
      ...listDemer.map(r => ({ rec: r, targetSheet: FILM_SHEET_DEMER }))
    ];

    const chunkSize = 4; // Small batches so Google Drive uploads never exceed Apps Script execution time
    let totalSent = 0;
    let migratedBase64Count = 0;
    const nowIso = new Date().toISOString();

    for (let i = 0; i < ordered.length; i += chunkSize) {
      const slice = ordered.slice(i, i + chunkSize);
      const batchItems = slice.map(x => this.buildFilmRollSheetPayloadItem(x.rec, x.targetSheet));

      let resultsById = new Map<string, string>();
      let batchOk = false;

      try {
        const res = await fetchWithTimeout(
          FILM_GAS_URL,
          {
            method: "POST",
            mode: "cors",
            redirect: "follow",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "saveBatch",
              sheetId: FILM_SHEET_ID,
              records: batchItems
            })
          },
          45000
        );
        if (res.ok) {
          const parsed = await res.json().catch(() => null);
          if (parsed && (parsed.success === true || parsed.status === 'ok')) {
            batchOk = true;
            if (Array.isArray(parsed.results)) {
              parsed.results.forEach((item: any) => {
                if (item?.id && typeof item?.fileUrl === 'string' && item.fileUrl.startsWith('http')) {
                  resultsById.set(String(item.id), item.fileUrl);
                }
              });
            }
          }
        }
      } catch (corsErr) {
        console.warn("Film Roll batch CORS warning, falling back to no-cors:", corsErr);
        try {
          await fetch(FILM_GAS_URL, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify({
              action: "saveBatch",
              sheetId: FILM_SHEET_ID,
              records: batchItems
            })
          });
          batchOk = true;
        } catch (fallbackErr) {
          console.warn("Film Roll batch fallback error:", fallbackErr);
        }
      }

      if (batchOk) {
        totalSent += slice.length;
      }

      // Shrink Firestore documents that still contain giant Base64 photos -> replace with tiny Google Drive URL!
      for (const { rec } of slice) {
        const docId = String(rec._docId || rec.id || '');
        const rawPhoto = String(rec._rawFirestoreDoc?.tagPhoto || rec.rawTagPhoto || rec.tagPhoto || '');
        const driveUrl = resultsById.get(String(rec.id)) || '';
        if (
          rec._fromFirestore &&
          docId &&
          rawPhoto.startsWith('data:image/') &&
          driveUrl &&
          driveUrl.startsWith('http')
        ) {
          try {
            const rawDoc = rec._rawFirestoreDoc || {};
            const ref = doc(db, "film_roll_records", docId);
            await deleteDoc(ref);
            await setDoc(ref, {
              id: String(rawDoc.id || docId).slice(0, 64),
              machine: String(rawDoc.machine || rec.machine || 'เครื่องบรรจุ 1Kg No.1').slice(0, 100),
              operator: String(rawDoc.operator || rec.operator || '-').slice(0, 100),
              shift: String(rawDoc.shift || rec.shift || 'A').slice(0, 10),
              shiftType: String(rawDoc.shiftType || rec.shiftType || '8h').slice(0, 10),
              supplier: String(rawDoc.supplier || rec.supplier || 'TG').slice(0, 50),
              filmDate: String(rawDoc.filmDate || rec.filmDate || '').slice(0, 32),
              changeTime: String(rawDoc.changeTime || rec.changeTime || '').slice(0, 32),
              tagPhoto: driveUrl.slice(0, 500),
              datetime: String(rawDoc.datetime || rec.datetime || nowIso).slice(0, 64),
              createdAt: String(rawDoc.createdAt || rec.createdAt || nowIso).slice(0, 64),
              backedUpToSheet: true,
              backedUpAt: nowIso
            });
            migratedBase64Count++;
          } catch (shrinkErr) {
            console.warn(`Shrink FilmRoll Firestore Base64 doc (${docId}) warning:`, shrinkErr);
          }
        }
      }

      options?.onProgress?.(Math.min(ordered.length, i + slice.length), ordered.length);
    }

    return {
      totalSent,
      count1Kg: list1Kg.length,
      countDemer: listDemer.length,
      migratedBase64Count,
      source,
      quotaBlocked
    };
  },

  async submitFilmRollRecord(record: any): Promise<{
    success: boolean;
    primary: 'firebase' | 'sheet';
    syncedToFirebase: boolean;
    syncedToSheet: boolean;
    driveUrl: string;
    targetSheet: string;
    savedRecord: any;
  }> {
    const docId = safeDocId(record.id, 'film');
    const createdAt = record.createdAt || new Date().toISOString();
    const targetSheet = getFilmTargetSheetName(record.machine);
    const originalPhoto = String(record.rawTagPhoto || record.tagPhoto || '');

    const normalizedRecord: any = {
      ...record,
      id: docId,
      _docId: docId,
      createdAt,
      backedUpToSheet: false,
      backedUpAt: null,
      _pendingFirestore: false
    };

    const upsertLocal = (recToSave: any) => {
      const current = this.getLocalFilmRollRecords().filter(
        (r: any) => String(r?.id) !== String(docId) && String(r?.id) !== String(record.id)
      );
      current.unshift(recToSave);
      this.setLocalFilmRollRecords(current);
    };
    upsertLocal(normalizedRecord);

    // STEP 1 (Drive-First): Upload photo to Google Drive & save row to FilmRoll_logs_1Kg / FilmRoll_logs_demer FIRST
    // so Firestore ONLY stores a tiny ~65-byte Drive URL (never 500KB Base64 blobs!).
    const sheetUpload = await this.uploadFilmRollToSheetWithMeta(
      { ...normalizedRecord, rawTagPhoto: originalPhoto, tagPhoto: originalPhoto },
      targetSheet
    );
    const driveUrl = sheetUpload.fileUrl || '';
    const nowIso = new Date().toISOString();

    if (sheetUpload.ok) {
      normalizedRecord.backedUpToSheet = true;
      normalizedRecord.backedUpAt = nowIso;
    }
    if (driveUrl) {
      normalizedRecord.driveLink = toGoogleDriveViewUrl(driveUrl) || driveUrl;
      normalizedRecord.rawTagPhoto = normalizedRecord.driveLink;
      normalizedRecord.tagPhoto = normalizeDriveImageUrl(driveUrl) || driveUrl;
      normalizedRecord._pendingDriveUpload = false;
    } else if (originalPhoto.startsWith('data:image/')) {
      normalizedRecord._pendingDriveUpload = true;
    }

    // STEP 2: Save lightweight metadata + Drive URL (0 Base64!) into Firestore
    const firestorePhotoUrl = sanitizeTagPhotoForFirestore(driveUrl || originalPhoto);
    let syncedToFirebase = true;
    const path = `film_roll_records/${docId}`;
    try {
      await setDoc(doc(db, "film_roll_records", docId), {
        id: docId,
        machine: String(normalizedRecord.machine || 'เครื่องบรรจุ 1Kg No.1').slice(0, 100),
        operator: String(normalizedRecord.operator || '-').slice(0, 100),
        shift: String(normalizedRecord.shift || 'A').slice(0, 10),
        shiftType: String(normalizedRecord.shiftType || '8h').slice(0, 10),
        supplier: String(normalizedRecord.supplier || 'TG').slice(0, 50),
        filmDate: String(normalizedRecord.filmDate || '').slice(0, 32),
        changeTime: String(normalizedRecord.changeTime || '').slice(0, 32),
        tagPhoto: firestorePhotoUrl,
        datetime: String(normalizedRecord.datetime || nowIso).slice(0, 64),
        createdAt,
        backedUpToSheet: Boolean(sheetUpload.ok),
        backedUpAt: sheetUpload.ok ? nowIso : null
      });
    } catch (fsErr) {
      syncedToFirebase = false;
      normalizedRecord._pendingFirestore = true;
      if (fsErr instanceof Error && fsErr.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }
      console.warn("Saved Film Roll to Sheet/local cache (Firebase pending):", fsErr);
    }

    upsertLocal(normalizedRecord);

    return {
      success: true,
      primary: syncedToFirebase ? 'firebase' : 'sheet',
      syncedToFirebase,
      syncedToSheet: sheetUpload.ok,
      driveUrl,
      targetSheet: sheetUpload.sheet || targetSheet,
      savedRecord: normalizedRecord
    };
  },

  mergeOeeRecords(existingList: InspectionRecord[], fsRecords: InspectionRecord[]): InspectionRecord[] {
    const fsDocIds = new Set(fsRecords.map(r => String(r._docId || r.id)));
    const fsSignatures = new Set(
      fsRecords.map(r => `${r.reportDate}|${r.machine}|${r.shift}|${r.operator}|${r.actualKg}|${r.goodKg}`)
    );
    const map = new Map<string, InspectionRecord>();
    for (let i = 0; i < existingList.length; i++) {
      const r: any = existingList[i];
      if (!r || !r.id) continue;
      const sid = String(r.id);
      if (r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) {
        continue;
      }
      if (r._fromSheet || sid.startsWith('gs_')) {
        const sig = `${r.reportDate}|${r.machine}|${r.shift}|${r.operator}|${r.actualKg}|${r.goodKg}`;
        if (fsSignatures.has(sig)) continue;
      }
      map.set(sid, r);
    }
    for (let i = 0; i < fsRecords.length; i++) {
      const r = fsRecords[i];
      if (r && r.id) map.set(String(r.id), r);
    }
    const merged = sortRecordsDesc(Array.from(map.values()));
    this.setLocalRecords(merged);
    return merged;
  },

  mergeSealTempRecords(existingList: InspectionRecord[], fsRecords: InspectionRecord[]): InspectionRecord[] {
    const fsDocIds = new Set(fsRecords.map(r => String(r._docId || r.id)));
    const fsSignatures = new Set(
      fsRecords.map(r => `${r.reportDate}|${r.machine}|${r.shift}|${String(r.operator || '').replace(/\s+/g, ' ').trim()}|${r.tempFront}|${r.tempBack}|${r.tempMid}`)
    );
    const map = new Map<string, InspectionRecord>();
    for (let i = 0; i < existingList.length; i++) {
      const r: any = existingList[i];
      if (!r || !r.id) continue;
      const sid = String(r.id);
      if (r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) {
        continue;
      }
      if (sid.startsWith('gs_seal_')) {
        const sig = `${r.reportDate}|${r.machine}|${r.shift}|${String(r.operator || '').replace(/\s+/g, ' ').trim()}|${r.tempFront}|${r.tempBack}|${r.tempMid}`;
        if (fsSignatures.has(sig)) continue;
      }
      map.set(sid, r);
    }
    for (let i = 0; i < fsRecords.length; i++) {
      const r = fsRecords[i];
      if (r && r.id) map.set(String(r.id), r);
    }
    const merged = sortRecordsDesc(Array.from(map.values()));
    this.setLocalSealTempRecords(merged);
    return merged;
  },

  mergeFilmRollRecords(existingList: any[], fsRecords: any[]): any[] {
    const fsDocIds = new Set(fsRecords.map(r => String(r._docId || r.id)));
    const fsSignatures = new Set(
      fsRecords.map(r => `${normalizeReportDate(r.filmDate, r.datetime)}|${r.machine}|${r.shift}|${r.operator}|${r.supplier}|${r.changeTime}`)
    );
    const map = new Map<string, any>();
    for (let i = 0; i < existingList.length; i++) {
      const r = existingList[i];
      if (!r || !r.id) continue;
      const sid = String(r.id);
      if (sid.startsWith('film_verify_')) continue;
      if (r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) {
        continue;
      }
      const sig = `${normalizeReportDate(r.filmDate, r.datetime)}|${r.machine}|${r.shift}|${r.operator}|${r.supplier}|${r.changeTime}`;
      if ((r._fromSheet || sid.startsWith('gs_film')) && fsSignatures.has(sig)) {
        continue;
      }
      map.set(sid, r);
    }
    for (let i = 0; i < fsRecords.length; i++) {
      const r = fsRecords[i];
      if (r && r.id) map.set(String(r.id), r);
    }
    const merged = sortRecordsDesc(Array.from(map.values()));
    this.setLocalFilmRollRecords(merged);
    return merged;
  },

  subscribeOeeRecords(onUpdate: (fsRecords: InspectionRecord[]) => void): Unsubscribe {
    const path = 'oee_records';
    return onSnapshot(
      collection(db, path),
      snap => {
        onUpdate(snap.docs.map(mapFirestoreOeeDoc));
      },
      err => {
        if (isFirestoreQuotaError(err)) {
          console.warn(`Firestore quota exceeded (${path}), using Google Sheet backup.`);
          return;
        }
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
  },

  subscribeSealTempRecords(onUpdate: (fsRecords: InspectionRecord[]) => void): Unsubscribe {
    const path = 'seal_temp_records';
    return onSnapshot(
      collection(db, path),
      snap => {
        onUpdate(snap.docs.map(mapFirestoreSealDoc));
      },
      err => {
        if (isFirestoreQuotaError(err)) {
          console.warn(`Firestore quota exceeded (${path}), using Google Sheet backup.`);
          return;
        }
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
  },

  subscribeFilmRollRecords(onUpdate: (fsRecords: any[]) => void): Unsubscribe {
    const path = 'film_roll_records';
    return onSnapshot(
      collection(db, path),
      snap => {
        onUpdate(snap.docs.map(mapFirestoreFilmDoc));
      },
      err => {
        if (isFirestoreQuotaError(err)) {
          console.warn(`Firestore quota exceeded (${path}), using Google Sheet backup.`);
          return;
        }
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
  },

  parseDowntimeSheetRows(rawSheetRows: any[], sheetLabel: string = DOWNTIME_SHEET_1KG): DailyEventRecord[] {
    if (!Array.isArray(rawSheetRows) || rawSheetRows.length === 0) return [];
    return rawSheetRows
      .filter((r: any) => {
        if (!r) return false;
        const machineVal = pickField(r, ['machine', 'เครื่องจักร', 'Machine']);
        const detailVal = pickField(r, ['detail', 'รายละเอียด/สาเหตุ', 'รายละเอียดว่าเป็นอะไร', 'สาเหตุ']);
        const dateVal = pickField(r, ['eventDate', 'วันที่', 'datetime', 'Timestamp']);
        if (!machineVal && !detailVal && !dateVal) return false;
        if (String(machineVal || '').trim() === 'เครื่องจักร' || String(dateVal || '').trim() === 'วันที่') return false;
        return true;
      })
      .map((r: any, idx: number) => {
        const rawDt = pickField(r, ['datetime', 'Timestamp', 'วันที่', 'eventDate']);
        const datetime = normalizeDateTime(rawDt);
        const rawDate = pickField(r, ['eventDate', 'วันที่', 'datetime', 'Timestamp']);
        const eventDate = normalizeReportDate(rawDate, datetime);
        const machine = String(pickField(r, ['machine', 'เครื่องจักร', 'Machine']) ?? 'เครื่องบรรจุ 1 Kg 1').trim();
        const shift = String(pickField(r, ['shift', 'กะ', 'Shift']) ?? 'A').trim();
        const shiftTypeRaw = String(pickField(r, ['shiftType', 'ระยะเวลากะ', 'Duration shift']) ?? '8h');
        const shiftType = shiftTypeRaw.includes('12') ? '12h' : '8h';
        const operator = String(pickField(r, ['operator', 'ผู้บันทึก', 'Operator']) ?? '-').trim();
        const startTime = normalizeTimeOnly(pickField(r, ['startTime', 'เวลาเริ่มต้น__formatted', 'เวลาเริ่มต้น', 'เริ่มต้น']));
        const endTime = normalizeTimeOnly(pickField(r, ['endTime', 'เวลาสิ้นสุด__formatted', 'เวลาสิ้นสุด', 'สิ้นสุด']));
        const durationMin = Math.max(0, Math.min(1440, parseNumeric(pickField(r, ['durationMin', 'รวม (นาที)', 'นาที']), 0)));
        const detail = String(pickField(r, ['detail', 'รายละเอียด/สาเหตุ', 'รายละเอียดว่าเป็นอะไร', 'สาเหตุ']) ?? '').trim();
        const solution = String(pickField(r, ['solution', 'แนวทางแก้ไข']) ?? '').trim();
        const rowId =
          pickField(r, ['id', 'ID']) ||
          makeDeterministicId(`gs_evt_${sheetLabel}`, idx, eventDate, machine, shift, operator, startTime, endTime, detail);

        return {
          id: String(rowId),
          _fromSheet: true,
          machine,
          eventDate,
          datetime,
          shift,
          shiftType,
          operator,
          startTime,
          endTime,
          durationMin,
          detail,
          solution,
          createdAt: datetime
        };
      });
  },

  mergeDailyEvents(existingList: DailyEventRecord[], fsRecords: DailyEventRecord[]): DailyEventRecord[] {
    const evtSig = (r: DailyEventRecord) =>
      `${r.eventDate}|${r.machine}|${r.shift}|${r.operator}|${r.startTime}|${r.endTime}|${r.detail}`;
    const fsDocIds = new Set(fsRecords.map(r => String(r._docId || r.id)));
    const fsSignatures = new Set(fsRecords.map(evtSig));
    const map = new Map<string, DailyEventRecord>();
    for (let i = 0; i < existingList.length; i++) {
      const r = existingList[i];
      if (!r || !r.id) continue;
      const sid = String(r.id);
      if (r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) {
        continue;
      }
      if ((r._fromSheet || sid.startsWith('gs_evt_')) && fsSignatures.has(evtSig(r))) {
        continue;
      }
      map.set(sid, r);
    }
    for (let i = 0; i < fsRecords.length; i++) {
      const r = fsRecords[i];
      if (r && r.id) map.set(String(r.id), r);
    }
    const merged = Array.from(map.values()).sort(
      (a, b) =>
        (new Date(b.datetime || b.createdAt || 0).getTime() || 0) -
        (new Date(a.datetime || a.createdAt || 0).getTime() || 0)
    );
    this.setLocalDailyEvents(merged);
    return merged;
  },

  async fetchDailyEvents(options?: {
    line?: '1kg' | 'demer' | 'all';
    sheetOnly?: boolean;
    fallbackLocal?: DailyEventRecord[];
  }): Promise<DailyEventRecord[]> {
    const requestedLine = options?.line || 'all';
    const matchesRequestedLine = (r: DailyEventRecord): boolean => {
      const m = r?.machine ?? '';
      if (requestedLine === 'demer') return isDemerMachineName(m);
      if (requestedLine === '1kg') return !isDemerMachineName(m);
      return true;
    };

    const rawLocal = this.getLocalDailyEvents();
    const localMap = new Map<string, DailyEventRecord>();
    [...rawLocal, ...(options?.fallbackLocal || [])].forEach(r => {
      if (r && r.id && !localMap.has(String(r.id))) localMap.set(String(r.id), r);
    });
    const allLocalData = Array.from(localMap.values());
    const otherLineLocal = requestedLine === 'all' ? [] : allLocalData.filter(r => !matchesRequestedLine(r));
    let localData = allLocalData.filter(matchesRequestedLine);

    const path = 'daily_event_records';
    const shouldFetch1Kg = requestedLine === '1kg' || requestedLine === 'all';
    const shouldFetchDemer = requestedLine === 'demer' || requestedLine === 'all';

    let fsRecords: DailyEventRecord[] = [];
    let fsFetchOk = false;

    const [fsResult, legacyResult, sheet1KgResult, sheetDemerResult] = await Promise.allSettled([
      options?.sheetOnly ? Promise.resolve(null) : getDocs(query(collection(db, path))),
      this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, SHEET_NAME),
      shouldFetch1Kg
        ? this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, DOWNTIME_SHEET_1KG)
        : Promise.resolve({ ok: false, rows: [], sig: null }),
      shouldFetchDemer
        ? this.fetchGoogleSheetViaGVizWithMeta(SHEET_ID, DOWNTIME_SHEET_DEMER)
        : Promise.resolve({ ok: false, rows: [], sig: null })
    ]);

    if (!options?.sheetOnly && fsResult.status === 'fulfilled' && fsResult.value !== null) {
      fsFetchOk = true;
      fsRecords = fsResult.value.docs.map(mapFirestoreDailyEventDoc);
    } else if (fsResult.status === 'rejected') {
      if (fsResult.reason instanceof Error && fsResult.reason.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsResult.reason, OperationType.GET, path);
      }
      console.warn('Fetch daily events Firestore warning (falling back to Sheet):', fsResult.reason);
    }

    // Retry pending local-only daily events to Firestore when Firestore is reachable
    if (fsFetchOk) {
      const pendingItems = localData.filter(r => r && r._pendingFirestore);
      if (pendingItems.length > 0) {
        let anySynced = false;
        const syncedIds = new Set<string>();
        for (const item of pendingItems) {
          const docId = safeDocId(item._docId || item.id, 'evt');
          const createdAt = item.createdAt || new Date().toISOString();
          try {
            await setDoc(doc(db, path, docId), {
              id: docId,
              machine: String(item.machine).slice(0, 100),
              eventDate: String(item.eventDate).slice(0, 32),
              datetime: String(item.datetime).slice(0, 64),
              shift: String(item.shift || 'A').slice(0, 10),
              shiftType: String(item.shiftType || '8h').slice(0, 10),
              operator: String(item.operator).slice(0, 100),
              startTime: String(item.startTime).slice(0, 16),
              endTime: String(item.endTime).slice(0, 16),
              durationMin: Math.max(0, Math.min(1440, Number(item.durationMin) || 0)),
              detail: String(item.detail).slice(0, 1000),
              solution: String(item.solution || '').slice(0, 1000),
              createdAt
            });
            syncedIds.add(String(item.id));
            anySynced = true;
            fsRecords.push({ ...item, id: docId, _docId: docId, _pendingFirestore: false });
          } catch (retryErr) {
            if (retryErr instanceof Error && retryErr.message.toLowerCase().includes('permission')) {
              handleFirestoreError(retryErr, OperationType.CREATE, `${path}/${docId}`);
            }
          }
        }
        if (anySynced) {
          localData = localData.map(r =>
            syncedIds.has(String(r.id)) ? { ...r, _pendingFirestore: false } : r
          );
          this.setLocalDailyEvents([...localData, ...otherLineLocal]);
        }
      }
    }

    const legacyMeta = legacyResult.status === 'fulfilled' ? legacyResult.value : { ok: false, rows: [], sig: null };
    const meta1Kg = sheet1KgResult.status === 'fulfilled' ? sheet1KgResult.value : { ok: false, rows: [], sig: null };
    const metaDemer = sheetDemerResult.status === 'fulfilled' ? sheetDemerResult.value : { ok: false, rows: [], sig: null };
    const baseSig = legacyMeta.sig;
    let sheetFetchOk = legacyMeta.ok || meta1Kg.ok || metaDemer.ok;
    const sheetRecords: DailyEventRecord[] = [];

    try {
      if (shouldFetch1Kg) {
        const isDistinct1Kg = Boolean(meta1Kg.ok && (!baseSig || !meta1Kg.sig || meta1Kg.sig !== baseSig));
        let parsed1Kg: DailyEventRecord[] = [];
        if (isDistinct1Kg && meta1Kg.rows.length > 0) {
          parsed1Kg = this.parseDowntimeSheetRows(meta1Kg.rows, DOWNTIME_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
        } else {
          const gas1Kg = await this.fetchViaAppsScriptWithMeta(GAS_API_URL, SHEET_ID, DOWNTIME_SHEET_1KG);
          if (gas1Kg.ok) sheetFetchOk = true;
          if (gas1Kg.rows.length > 0) {
            parsed1Kg = this.parseDowntimeSheetRows(gas1Kg.rows, DOWNTIME_SHEET_1KG).filter(r => !isDemerMachineName(r.machine));
          }
        }
        if (parsed1Kg.length > 0) sheetRecords.push(...parsed1Kg);
      }

      if (shouldFetchDemer) {
        const isDistinctDemer = Boolean(metaDemer.ok && (!baseSig || !metaDemer.sig || metaDemer.sig !== baseSig));
        let parsedDemer: DailyEventRecord[] = [];
        if (isDistinctDemer && metaDemer.rows.length > 0) {
          parsedDemer = this.parseDowntimeSheetRows(metaDemer.rows, DOWNTIME_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
        } else {
          const gasDemer = await this.fetchViaAppsScriptWithMeta(GAS_API_URL, SHEET_ID, DOWNTIME_SHEET_DEMER);
          if (gasDemer.ok) sheetFetchOk = true;
          if (gasDemer.rows.length > 0) {
            parsedDemer = this.parseDowntimeSheetRows(gasDemer.rows, DOWNTIME_SHEET_DEMER).filter(r => isDemerMachineName(r.machine));
          }
        }
        if (parsedDemer.length > 0) sheetRecords.push(...parsedDemer);
      }
    } catch (err) {
      console.warn('Google Sheet Downtime fetch warning:', err);
    }

    const evtSig = (r: DailyEventRecord) =>
      `${r.eventDate}|${r.machine}|${r.shift}|${r.operator}|${r.startTime}|${r.endTime}|${r.detail}`;

    const scopedFs = fsRecords.filter(matchesRequestedLine);
    const fsDocIds = new Set(scopedFs.map(r => String(r._docId || r.id)));
    const cleanedLocal = localData.filter(r => {
      if (!r || !r.id) return false;
      const sid = String(r.id);
      if (sheetFetchOk && (r._fromSheet || sid.startsWith('gs_evt_'))) return false;
      if (fsFetchOk && r._docId && !r._pendingFirestore && !fsDocIds.has(String(r._docId))) return false;
      return true;
    });

    const map = new Map<string, DailyEventRecord>();
    const fsSignatures = new Set(scopedFs.map(evtSig));
    [...cleanedLocal, ...scopedFs].forEach(r => {
      if (r && r.id) map.set(String(r.id), r);
    });
    sheetRecords.forEach(r => {
      if (!matchesRequestedLine(r)) return;
      if (!map.has(r.id) && !fsSignatures.has(evtSig(r))) {
        map.set(r.id, r);
      }
    });

    const sortEventsDesc = (arr: DailyEventRecord[]) =>
      arr.sort(
        (a, b) =>
          (new Date(b.datetime || b.createdAt || 0).getTime() || 0) -
          (new Date(a.datetime || a.createdAt || 0).getTime() || 0)
      );

    const combinedScoped = sortEventsDesc(Array.from(map.values()));
    const combinedAll = sortEventsDesc([...combinedScoped, ...otherLineLocal]);
    if (sheetFetchOk || fsFetchOk || combinedAll.length > 0) {
      this.setLocalDailyEvents(combinedAll);
    }
    return combinedScoped;
  },

  buildDowntimeSheetPayloadItem(record: DailyEventRecord, sheetName?: string) {
    const isDemer = isDemerMachineName(record.machine);
    const targetSheet = sheetName || (isDemer ? DOWNTIME_SHEET_DEMER : DOWNTIME_SHEET_1KG);
    return {
      id: String(record.id),
      line: isDemer ? 'demer' : '1kg',
      isDemer,
      sheetName: targetSheet,
      datetime: record.datetime || record.createdAt || new Date().toISOString(),
      eventDate: record.eventDate || normalizeReportDate(record.datetime),
      machine: record.machine || '',
      shift: record.shift || 'A',
      shiftType: record.shiftType || '8h',
      operator: record.operator || '',
      startTime: record.startTime || '',
      endTime: record.endTime || '',
      durationMin: Number(record.durationMin) || 0,
      detail: record.detail || '',
      solution: record.solution || ''
    };
  },

  async sendDowntimeToSheet(record: DailyEventRecord, sheetName?: string): Promise<boolean> {
    const targetSheet = sheetName || getDowntimeTargetSheetName(record.machine);
    const item = this.buildDowntimeSheetPayloadItem(record, targetSheet);
    try {
      await fetch(GAS_API_URL, {
        method: 'POST',
        mode: 'no-cors',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'saveDowntime',
          sheetId: SHEET_ID,
          ...item,
          sheetName: targetSheet
        })
      });
      return true;
    } catch (err) {
      console.warn('Downtime Google Sheet backup warning:', err);
      return false;
    }
  },

  async sendDowntimeBatchToSheet(records: DailyEventRecord[], sheetName: string): Promise<boolean> {
    if (!records.length) return true;
    const chunkSize = 80;
    try {
      for (let i = 0; i < records.length; i += chunkSize) {
        const chunk = records.slice(i, i + chunkSize).map(r => this.buildDowntimeSheetPayloadItem(r, sheetName));
        await fetch(GAS_API_URL, {
          method: 'POST',
          mode: 'no-cors',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'saveDowntimeBatch',
            sheetId: SHEET_ID,
            sheetName,
            records: chunk
          })
        });
      }
      return true;
    } catch (err) {
      console.warn(`Downtime Google Sheet batch backup warning (${sheetName}):`, err);
      return false;
    }
  },

  async backupAllDowntimeToSheets(options?: {
    line?: '1kg' | 'demer' | 'all';
    localFallbackRecords?: DailyEventRecord[];
  }): Promise<{
    totalSent: number;
    count1Kg: number;
    countDemer: number;
    source: 'firebase' | 'cache';
    quotaBlocked: boolean;
  }> {
    const requestedLine = options?.line || 'all';
    let allEvents: DailyEventRecord[] = [];
    let source: 'firebase' | 'cache' = 'firebase';
    let quotaBlocked = false;

    try {
      const snap = await getDocs(query(collection(db, 'daily_event_records')));
      allEvents = snap.docs.map(mapFirestoreDailyEventDoc);
    } catch (err) {
      if (isFirestoreQuotaError(err)) quotaBlocked = true;
      source = 'cache';
      const combinedLocal = [...this.getLocalDailyEvents(), ...(options?.localFallbackRecords || [])];
      const dedup = new Map<string, DailyEventRecord>();
      combinedLocal.forEach(r => {
        if (r && r.id && !dedup.has(String(r.id))) dedup.set(String(r.id), r);
      });
      allEvents = Array.from(dedup.values());
    }

    const chronological = [...allEvents].sort(
      (a, b) =>
        (new Date(a.datetime || a.createdAt || 0).getTime() || 0) -
        (new Date(b.datetime || b.createdAt || 0).getTime() || 0)
    );
    const list1Kg = chronological.filter(r => !isDemerMachineName(r.machine));
    const listDemer = chronological.filter(r => isDemerMachineName(r.machine));

    let count1Kg = 0;
    let countDemer = 0;

    if ((requestedLine === '1kg' || requestedLine === 'all') && list1Kg.length > 0) {
      const ok = await this.sendDowntimeBatchToSheet(list1Kg, DOWNTIME_SHEET_1KG);
      if (ok) count1Kg = list1Kg.length;
    }
    if ((requestedLine === 'demer' || requestedLine === 'all') && listDemer.length > 0) {
      const ok = await this.sendDowntimeBatchToSheet(listDemer, DOWNTIME_SHEET_DEMER);
      if (ok) countDemer = listDemer.length;
    }

    return {
      totalSent: count1Kg + countDemer,
      count1Kg,
      countDemer,
      source,
      quotaBlocked
    };
  },

  async submitDailyEvent(
    record: DailyEventRecord
  ): Promise<{
    success: boolean;
    primary: 'firebase' | 'sheet';
    synced: boolean;
    syncedToSheet: boolean;
    targetSheet: string;
    saved: DailyEventRecord;
  }> {
    const docId = safeDocId(record.id, 'evt');
    const createdAt = new Date().toISOString();
    const targetSheet = getDowntimeTargetSheetName(record.machine);
    const saved: DailyEventRecord = {
      ...record,
      id: docId,
      _docId: docId,
      createdAt,
      _pendingFirestore: false
    };

    const current = this.getLocalDailyEvents().filter(r => String(r.id) !== docId);
    current.unshift(saved);
    this.setLocalDailyEvents(current);

    const path = `daily_event_records/${docId}`;
    let synced = true;
    try {
      await setDoc(doc(db, 'daily_event_records', docId), {
        id: docId,
        machine: String(saved.machine).slice(0, 100),
        eventDate: String(saved.eventDate).slice(0, 32),
        datetime: String(saved.datetime).slice(0, 64),
        shift: String(saved.shift || 'A').slice(0, 10),
        shiftType: String(saved.shiftType || '8h').slice(0, 10),
        operator: String(saved.operator).slice(0, 100),
        startTime: String(saved.startTime).slice(0, 16),
        endTime: String(saved.endTime).slice(0, 16),
        durationMin: Math.max(0, Math.min(1440, Number(saved.durationMin) || 0)),
        detail: String(saved.detail).slice(0, 1000),
        solution: String(saved.solution || '').slice(0, 1000),
        createdAt
      });
    } catch (fsErr) {
      if (fsErr instanceof Error && fsErr.message.toLowerCase().includes('permission')) {
        handleFirestoreError(fsErr, OperationType.CREATE, path);
      }
      synced = false;
      saved._pendingFirestore = true;
      const pendingList = this.getLocalDailyEvents().map(r =>
        r.id === docId ? { ...r, _pendingFirestore: true } : r
      );
      this.setLocalDailyEvents(pendingList);
      console.warn('Saved daily event to local cache (Firebase pending):', fsErr);
    }

    const syncedToSheet = await this.sendDowntimeToSheet(saved, targetSheet);

    return {
      success: true,
      primary: synced ? 'firebase' : 'sheet',
      synced,
      syncedToSheet,
      targetSheet,
      saved
    };
  },

  async deleteOeeRecord(record: InspectionRecord): Promise<void> {
    const targetId = String(record._docId || record.id);
    const remaining = this.getLocalRecords().filter(
      r => String(r.id) !== String(record.id) && String(r._docId || r.id) !== targetId
    );
    this.setLocalRecords(remaining);

    if (record._docId || (!targetId.startsWith('local_') && !targetId.startsWith('gs_') && !record._fromSheet)) {
      const path = `oee_records/${targetId}`;
      try {
        await deleteDoc(doc(db, 'oee_records', targetId));
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
        console.warn('Delete OEE record warning:', err);
      }
    }
  },

  async deleteSealTempRecord(record: InspectionRecord): Promise<void> {
    const targetId = String(record._docId || record.id);
    const remainingSeal = this.getLocalSealTempRecords().filter(
      r => String(r.id) !== String(record.id) && String(r._docId || r.id) !== targetId
    );
    this.setLocalSealTempRecords(remainingSeal);

    const remainingOee = this.getLocalRecords().filter(
      r => String(r.id) !== String(record.id) && String(r._docId || r.id) !== targetId
    );
    this.setLocalRecords(remainingOee);

    if (record._docId || (!targetId.startsWith('local_') && !targetId.startsWith('gs_') && !record._fromSheet)) {
      const path = `seal_temp_records/${targetId}`;
      try {
        await deleteDoc(doc(db, 'seal_temp_records', targetId));
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
        console.warn('Delete Seal Temp record warning:', err);
      }
    }
  },

  async deleteFilmRollRecord(record: any): Promise<void> {
    const targetId = String(record._docId || record.id);
    const remaining = this.getLocalFilmRollRecords().filter(
      r => String(r.id) !== String(record.id) && String(r._docId || r.id) !== targetId
    );
    this.setLocalFilmRollRecords(remaining);

    if (record._docId || (!targetId.startsWith('local_') && !targetId.startsWith('gs_') && !record._fromSheet)) {
      const path = `film_roll_records/${targetId}`;
      try {
        await deleteDoc(doc(db, 'film_roll_records', targetId));
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
        console.warn('Delete Film Roll record warning:', err);
      }
    }
  },

  async deleteDailyEvent(record: DailyEventRecord): Promise<void> {
    const targetId = String(record._docId || record.id);
    const remaining = this.getLocalDailyEvents().filter(
      r => String(r.id) !== String(record.id) && String(r._docId || r.id) !== targetId
    );
    this.setLocalDailyEvents(remaining);

    if (record._docId || !targetId.startsWith('local_')) {
      const path = `daily_event_records/${targetId}`;
      try {
        await deleteDoc(doc(db, 'daily_event_records', targetId));
      } catch (err) {
        if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
          handleFirestoreError(err, OperationType.DELETE, path);
        }
        console.warn('Delete daily event warning:', err);
      }
    }
  },

  async deleteAllDailyEvents(recordsToDelete: DailyEventRecord[]): Promise<void> {
    const idsToRemove = new Set(recordsToDelete.flatMap(r => [String(r.id), String(r._docId || r.id)]));
    const remaining = this.getLocalDailyEvents().filter(
      r => !idsToRemove.has(String(r.id)) && !idsToRemove.has(String(r._docId || r.id))
    );
    this.setLocalDailyEvents(remaining);

    await Promise.allSettled(
      recordsToDelete.map(async (r) => {
        const targetId = String(r._docId || r.id);
        const path = `daily_event_records/${targetId}`;
        try {
          await deleteDoc(doc(db, 'daily_event_records', targetId));
        } catch (err) {
          if (err instanceof Error && err.message.toLowerCase().includes('permission')) {
            handleFirestoreError(err, OperationType.DELETE, path);
          }
        }
      })
    );
  },

  subscribeDailyEvents(onUpdate: (fsRecords: DailyEventRecord[]) => void): Unsubscribe {
    const path = 'daily_event_records';
    return onSnapshot(
      collection(db, path),
      snap => {
        onUpdate(snap.docs.map(mapFirestoreDailyEventDoc));
      },
      err => {
        if (isFirestoreQuotaError(err)) {
          console.warn(`Firestore quota exceeded (${path}), using local cache.`);
          return;
        }
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
  },

  subscribeBackupState(
    onUpdate: (state: { lastBackupDate: string; lastBackupAt: string; backedUpCount?: number } | null) => void
  ): Unsubscribe {
    const path = 'system_state/daily_sheet_backup';
    return onSnapshot(
      doc(db, 'system_state', 'daily_sheet_backup'),
      snap => {
        onUpdate(snap.exists() ? (snap.data() as any) : null);
      },
      err => {
        if (isFirestoreQuotaError(err)) {
          console.warn(`Firestore quota exceeded (${path}).`);
          return;
        }
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
  },

  async backupPendingToSheets(options?: { onlyIfNewDay?: boolean; includeToday?: boolean }): Promise<{
    backedUpCount: number;
    skipped: boolean;
    lastBackupDate: string;
  }> {
    const today = getLocalTodayYYYYMMDD();
    const stateRef = doc(db, 'system_state', 'daily_sheet_backup');
    const includeToday = options?.includeToday ?? false;

    if (options?.onlyIfNewDay) {
      try {
        const stateSnap = await getDoc(stateRef);
        if (stateSnap.exists()) {
          const data = stateSnap.data() as any;
          if (data.lastBackupDate === today) {
            return { backedUpCount: 0, skipped: true, lastBackupDate: today };
          }
        }
      } catch (e) {
        console.warn('Could not read daily backup state:', e);
      }
    }

    const isEligibleByTime = (raw: any): boolean => {
      if (includeToday) return true;
      const dtStr = raw.createdAt || raw.datetime || raw.reportDate || raw.filmDate;
      if (!dtStr) return false;
      const d = new Date(dtStr);
      if (isNaN(d.getTime())) {
        const ymd = normalizeReportDate(dtStr);
        return ymd < today;
      }
      const localYmd = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
      return localYmd < today;
    };

    const [oeeSnap, sealSnap, filmSnap] = await Promise.all([
      getDocs(collection(db, 'oee_records')),
      getDocs(collection(db, 'seal_temp_records')),
      getDocs(collection(db, 'film_roll_records'))
    ]);

    const nowIso = new Date().toISOString();
    let backedUpCount = 0;

    for (const d of oeeSnap.docs) {
      const raw = d.data() as any;
      if (raw.backedUpToSheet === true || !isEligibleByTime(raw)) continue;
      const mapped = mapFirestoreOeeDoc(d);
      const ok = await this.sendOeeToSheet(mapped);
      if (ok) {
        try {
          await updateDoc(doc(db, 'oee_records', d.id), {
            backedUpToSheet: true,
            backedUpAt: nowIso
          });
          backedUpCount++;
        } catch (err) {
          console.warn(`Mark OEE backup failed (${d.id}):`, err);
        }
      }
    }

    for (const d of sealSnap.docs) {
      const raw = d.data() as any;
      if (raw.backedUpToSheet === true || !isEligibleByTime(raw)) continue;
      const mapped = mapFirestoreSealDoc(d);
      const ok = await this.sendSealTempToSheet(mapped);
      if (ok) {
        try {
          await updateDoc(doc(db, 'seal_temp_records', d.id), {
            backedUpToSheet: true,
            backedUpAt: nowIso
          });
          backedUpCount++;
        } catch (err) {
          console.warn(`Mark SealTemp backup failed (${d.id}):`, err);
        }
      }
    }

    for (const d of filmSnap.docs) {
      const raw = d.data() as any;
      if (raw.backedUpToSheet === true || !isEligibleByTime(raw)) continue;
      const mapped = mapFirestoreFilmDoc(d);
      const ok = await this.sendFilmRollToSheet(mapped);
      if (ok) {
        try {
          await updateDoc(doc(db, 'film_roll_records', d.id), {
            backedUpToSheet: true,
            backedUpAt: nowIso
          });
          backedUpCount++;
        } catch (err) {
          console.warn(`Mark FilmRoll backup failed (${d.id}):`, err);
        }
      }
    }

    if (!options?.onlyIfNewDay || backedUpCount > 0 || !includeToday) {
      try {
        await setDoc(stateRef, {
          lastBackupDate: today,
          lastBackupAt: nowIso,
          backedUpCount,
          status: 'completed'
        });
      } catch (err) {
        console.warn('Update daily_sheet_backup state failed:', err);
      }
    }

    return { backedUpCount, skipped: false, lastBackupDate: today };
  },

  startMidnightBackupScheduler(onComplete?: (res: { backedUpCount: number; skipped: boolean }) => void): () => void {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const scheduleNextMidnight = () => {
      if (stopped) return;
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5, 0);
      const delayMs = Math.max(5000, nextMidnight.getTime() - now.getTime());

      timer = setTimeout(async () => {
        if (stopped) return;
        try {
          const res = await this.backupPendingToSheets({ onlyIfNewDay: true, includeToday: false });
          if (!res.skipped && onComplete) onComplete(res);
        } catch (err) {
          console.warn('Midnight scheduled backup error:', err);
        }
        scheduleNextMidnight();
      }, delayMs);
    };

    // On boot: catch up any un-backed-up records from prior days (< today 00:00) after first paint settles
    const bootTimer = setTimeout(async () => {
      if (stopped) return;
      try {
        const res = await this.backupPendingToSheets({ onlyIfNewDay: true, includeToday: false });
        if (!res.skipped && res.backedUpCount > 0 && onComplete) {
          onComplete(res);
        }
      } catch (err) {
        console.warn('Startup daily backup check warning:', err);
      }
      scheduleNextMidnight();
    }, 3500);

    return () => {
      stopped = true;
      clearTimeout(bootTimer);
      if (timer) clearTimeout(timer);
    };
  },

  async syncAllFromSheets(): Promise<{
    oee: InspectionRecord[];
    sealTemp: InspectionRecord[];
    filmRoll: any[];
    synced: boolean;
  }> {
    const [oeeRes, sealTemp, filmRoll] = await Promise.all([
      this.fetchRecords(true, { reconcileWithSheet: true }),
      this.fetchSealTempRecords({ year: 'all', quarter: 'all', reconcileWithSheet: true }),
      this.fetchFilmRollRecords({ reconcileWithSheet: true })
    ]);
    return {
      oee: oeeRes.data,
      sealTemp,
      filmRoll,
      synced: oeeRes.synced || sealTemp.length > 0 || filmRoll.length > 0
    };
  }
};
