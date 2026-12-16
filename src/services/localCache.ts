import { InspectionRecord, DailyEventRecord } from '../types';

export const CACHE_KEY = 'am_records';
export const CACHE_TIME_KEY = 'am_records_last_sync';
export const CACHE_EXPIRY_MS = 3 * 60 * 1000;

export const SEAL_CACHE_KEY = 'am_seal_temp_records';
export const SEAL_QUARTERLY_ACTIVE_KEY = 'am_seal_quarterly_active';
export const SEAL_AUTO_ENSURED_KEY = 'am_seal_auto_ensured_quarter';
export const FILM_CACHE_KEY = 'am_film_roll_records';
export const EVENT_CACHE_KEY = 'am_daily_event_records';
export const CONSUMED_OEE_EVENTS_KEY = 'am_consumed_oee_event_ids';

export type SealQuarter = 'Jan-Mar' | 'Apr-Jun' | 'Jul-Sep' | 'Oct-Dec';
export const SEAL_QUARTERS: SealQuarter[] = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Oct-Dec'];

export const getSealQuarterFromMonth = (monthIndex0: number): SealQuarter => {
  if (monthIndex0 < 3) return 'Jan-Mar';
  if (monthIndex0 < 6) return 'Apr-Jun';
  if (monthIndex0 < 9) return 'Jul-Sep';
  return 'Oct-Dec';
};

export const getSealQuarterSheetName = (year: number, quarter: SealQuarter): string =>
  `TPM_Logs_${year}_${quarter}`;

export const getSealQuarterInfoForDate = (
  dateInput?: string | Date
): { year: number; quarter: SealQuarter; sheetName: string } => {
  let year: number | null = null;
  let month0: number | null = null;

  if (dateInput instanceof Date && !isNaN(dateInput.getTime())) {
    year = dateInput.getFullYear();
    month0 = dateInput.getMonth();
  } else if (typeof dateInput === 'string' && dateInput.trim()) {
    const s = dateInput.trim();
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      year = parseInt(iso[1], 10);
      if (year > 2400) year -= 543;
      month0 = Math.max(0, Math.min(11, parseInt(iso[2], 10) - 1));
    } else {
      const dmy = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
      if (dmy) {
        year = parseInt(dmy[3], 10);
        if (year > 2400) year -= 543;
        month0 = Math.max(0, Math.min(11, parseInt(dmy[2], 10) - 1));
      } else {
        const parsed = new Date(s);
        if (!isNaN(parsed.getTime())) {
          year = parsed.getFullYear();
          month0 = parsed.getMonth();
        }
      }
    }
  }

  if (year === null || month0 === null) {
    const now = new Date();
    year = now.getFullYear();
    month0 = now.getMonth();
  }

  const quarter = getSealQuarterFromMonth(month0);
  return {
    year,
    quarter,
    sheetName: getSealQuarterSheetName(year, quarter),
  };
};

export const FILM_GAS_URL =
  'https://script.google.com/macros/s/AKfycbxhbORz5XB6pjqDaQWLt0cV7kuxC_YArKfh5a5veeRdXWSCvBRbhknlJkuY6LNiqUcO-w/exec';

export const extractGoogleDriveFileId = (url: string): string | null => {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const match1 = trimmed.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (match1) return match1[1];
  const match2 = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (match2) return match2[1];
  const match3 = trimmed.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/);
  if (match3) return match3[1];
  return null;
};

export const toGoogleDriveViewUrl = (rawUrl: any): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId) {
    return `https://drive.google.com/file/d/${fileId}/view`;
  }
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return null;
};

export const normalizeDriveImageUrl = (rawUrl: any): string | null => {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  let trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const imgFormula = trimmed.match(/^=IMAGE\(["']([^"']+)["']/i);
  if (imgFormula) trimmed = imgFormula[1].trim();
  if (trimmed.startsWith('data:image/')) return trimmed;
  const fileId = extractGoogleDriveFileId(trimmed);
  if (fileId) {
    return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
  }
  if (/^(\/9j\/|iVBORw0KGgo|R0lGOD|UklGR)/.test(trimmed)) {
    const mime = trimmed.startsWith('iVBOR') ? 'image/png' : 'image/jpeg';
    return `data:${mime};base64,${trimmed}`;
  }
  return trimmed;
};

export const LocalCache = {
  getLocalRecords(): InspectionRecord[] {
    try {
      const data = localStorage.getItem(CACHE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  setLocalRecords(records: InspectionRecord[]): void {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(records));
      localStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
    } catch {
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(records.slice(0, 300)));
        localStorage.setItem(CACHE_TIME_KEY, Date.now().toString());
      } catch (e) {
        console.warn('Storage quota exceeded or disabled:', e);
      }
    }
  },

  getLocalSealTempRecords(): InspectionRecord[] {
    try {
      const data = localStorage.getItem(SEAL_CACHE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  setLocalSealTempRecords(records: InspectionRecord[]): void {
    try {
      localStorage.setItem(SEAL_CACHE_KEY, JSON.stringify(records));
    } catch {
      try {
        localStorage.setItem(SEAL_CACHE_KEY, JSON.stringify(records.slice(0, 300)));
      } catch (e) {
        console.warn('Seal temp cache save error:', e);
      }
    }
  },

  getLocalFilmRollRecords(): any[] {
    try {
      const data = localStorage.getItem(FILM_CACHE_KEY);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed)
        ? parsed.filter((r: any) => r && !String(r.id || '').startsWith('film_verify_'))
        : [];
    } catch {
      return [];
    }
  },

  setLocalFilmRollRecords(records: any[]): void {
    try {
      localStorage.setItem(FILM_CACHE_KEY, JSON.stringify(records));
    } catch {
      try {
        localStorage.setItem(FILM_CACHE_KEY, JSON.stringify(records.slice(0, 300)));
      } catch (e) {
        console.warn('Film roll cache save error:', e);
      }
    }
  },

  getLocalDailyEvents(): DailyEventRecord[] {
    try {
      const data = localStorage.getItem(EVENT_CACHE_KEY);
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  },

  setLocalDailyEvents(records: DailyEventRecord[]): void {
    try {
      localStorage.setItem(EVENT_CACHE_KEY, JSON.stringify(records));
    } catch {
      try {
        localStorage.setItem(EVENT_CACHE_KEY, JSON.stringify(records.slice(0, 300)));
      } catch (e) {
        console.warn('Daily event cache save error:', e);
      }
    }
  },

  getConsumedOeeEventIds(): string[] {
    try {
      const data = localStorage.getItem(CONSUMED_OEE_EVENTS_KEY);
      const parsed = data ? JSON.parse(data) : [];
      return Array.isArray(parsed) ? parsed.map(String) : [];
    } catch {
      return [];
    }
  },

  addConsumedOeeEventIds(ids: string[]): string[] {
    const clean = ids.map(String).filter(Boolean);
    if (clean.length === 0) return this.getConsumedOeeEventIds();
    const existing = this.getConsumedOeeEventIds();
    const merged = Array.from(new Set([...existing, ...clean])).slice(-1000);
    try {
      localStorage.setItem(CONSUMED_OEE_EVENTS_KEY, JSON.stringify(merged));
    } catch (e) {
      console.warn('Consumed OEE events cache save error:', e);
    }
    return merged;
  },

  isSheetCacheFresh(maxAgeMs = CACHE_EXPIRY_MS): boolean {
    try {
      const last = Number(localStorage.getItem(CACHE_TIME_KEY) || 0);
      return last > 0 && Date.now() - last < maxAgeMs;
    } catch {
      return false;
    }
  },
};

export const loadDatabaseService = () =>
  import('./database').then((m) => m.DatabaseService);
