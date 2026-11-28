import express from "express";
import fs from "fs";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import { initializeApp } from "firebase/app";
import {
  getFirestore,
  collection,
  getDocs,
  getDoc,
  setDoc,
  updateDoc,
  doc
} from "firebase/firestore";

dotenv.config();

const GAS_OEE_URL = "https://script.google.com/macros/s/AKfycbz0KDvCH2vcCtxvETw9XntJ4uFi1PyWOiaQAsSqA1iL3cpfuEuhgW8NyMO2Nbfbtsebog/exec";
const OEE_SHEET_ID = "1iSGxeBQx-LB0tNycfWo_xBQ6JLk_Dp8AGif0HkiPXBI";

const GAS_SEAL_URL = "https://script.google.com/macros/s/AKfycby1OLawv9WzsLVF6VJ5e86gngNXqYOH1lbUhWG5eu5ouWb3YQPhY6ikugNQq1N1g5NXIg/exec";
const SEAL_SHEET_ID = "1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y";

const GAS_FILM_URL = "https://script.google.com/macros/s/AKfycbxhbORz5XB6pjqDaQWLt0cV7kuxC_YArKfh5a5veeRdXWSCvBRbhknlJkuY6LNiqUcO-w/exec";
const FILM_SHEET_ID = "1RZKQqR3hGMA4aRnUrCTrXDkRDo0tOqutdEo1PKnYm-0";

const firebaseConfigPath = path.resolve(process.cwd(), "firebase-applet-config.json");
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf8"));
const fbApp = initializeApp(firebaseConfig, "server-backup-worker");
const fbDb = getFirestore(fbApp, firebaseConfig.firestoreDatabaseId);

const getBangkokDateParts = (date = new Date()) => {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Bangkok",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
  const parts: Record<string, string> = {};
  for (const p of fmt.formatToParts(date)) {
    if (p.type !== "literal") parts[p.type] = p.value;
  }
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    ymd: `${parts.year}-${parts.month}-${parts.day}`
  };
};

const getSealQuarterForRecord = (dateInput?: string) => {
  let year: number | null = null;
  let month0: number | null = null;
  if (typeof dateInput === "string" && dateInput.trim()) {
    const iso = dateInput.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) {
      year = parseInt(iso[1], 10);
      if (year > 2400) year -= 543;
      month0 = Math.max(0, Math.min(11, parseInt(iso[2], 10) - 1));
    } else {
      const d = new Date(dateInput);
      if (!isNaN(d.getTime())) {
        year = d.getFullYear();
        month0 = d.getMonth();
      }
    }
  }
  if (year === null || month0 === null) {
    const bkk = getBangkokDateParts();
    year = bkk.year;
    month0 = bkk.month - 1;
  }
  const quarter =
    month0 < 3 ? "Jan-Mar" : month0 < 6 ? "Apr-Jun" : month0 < 9 ? "Jul-Sep" : "Oct-Dec";
  return {
    year,
    quarter,
    sheetName: `TPM_Logs_${year}_${quarter}`
  };
};

async function postToAppsScript(url: string, payload: unknown): Promise<{ ok: boolean; authRequired?: boolean }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      method: "POST",
      redirect: "manual",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    const loc = res.headers.get("location") || "";
    if (res.status === 401 || res.status === 403 || loc.includes("accounts.google.com")) {
      return { ok: false, authRequired: true };
    }
    if (res.status === 200 || (res.status >= 300 && res.status < 400)) {
      return { ok: true };
    }
    return { ok: false };
  } catch (err) {
    console.warn("Apps Script backup POST error:", err);
    return { ok: false };
  } finally {
    clearTimeout(timer);
  }
}

async function runDailySheetsBackup(options?: { onlyIfNewDay?: boolean; includeToday?: boolean }) {
  const bkkToday = getBangkokDateParts().ymd;
  const includeToday = options?.includeToday ?? false;
  const stateRef = doc(fbDb, "system_state", "daily_sheet_backup");

  if (options?.onlyIfNewDay) {
    try {
      const stateSnap = await getDoc(stateRef);
      if (stateSnap.exists() && stateSnap.data()?.lastBackupDate === bkkToday) {
        return { skipped: true, backedUpCount: 0, lastBackupDate: bkkToday, authRequired: false };
      }
    } catch (err) {
      console.warn("Read daily_sheet_backup error:", err);
    }
  }

  const isEligible = (raw: any): boolean => {
    if (includeToday) return true;
    const dt = raw.createdAt || raw.datetime || raw.reportDate || raw.filmDate;
    if (!dt) return false;
    const d = new Date(dt);
    if (isNaN(d.getTime())) {
      const s = String(dt).slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(s) && s < bkkToday;
    }
    return getBangkokDateParts(d).ymd < bkkToday;
  };

  const [oeeSnap, sealSnap, filmSnap] = await Promise.all([
    getDocs(collection(fbDb, "oee_records")),
    getDocs(collection(fbDb, "seal_temp_records")),
    getDocs(collection(fbDb, "film_roll_records"))
  ]);

  const nowIso = new Date().toISOString();
  let backedUpCount = 0;
  let eligiblePending = 0;
  let authRequired = false;

  for (const dSnap of oeeSnap.docs) {
    const r = dSnap.data() as any;
    if (r.backedUpToSheet === true || !isEligible(r)) continue;
    eligiblePending++;
    const planTime = r.shiftType === "12h" ? 720 : 480;
    const bd = Number(r.breakdownMin || 0);
    const runTime = Math.max(0, planTime - bd);
    const res = await postToAppsScript(GAS_OEE_URL, {
      action: "saveRecord",
      sheetId: OEE_SHEET_ID,
      sheetName: "OEE_logs",
      id: String(r.id || dSnap.id),
      datetime: r.datetime || nowIso,
      reportDate: r.reportDate || bkkToday,
      machine: r.machine || "",
      shift: r.shift || "A",
      shiftType: r.shiftType || "8h",
      operator: r.operator || "",
      planTime,
      runTime,
      bd,
      speedStd: Number(r.speedStd ?? 34.67),
      speedSet: Number(r.speedSet ?? 45.0),
      speedActual: Number(r.speed ?? 38.5),
      target: Number(r.targetKg || 0),
      actual: Number(r.actualKg || 0),
      good: Number(r.goodKg || 0),
      reject: Number(r.rejectKg || 0)
    });
    if (res.authRequired) authRequired = true;
    if (res.ok) {
      await updateDoc(doc(fbDb, "oee_records", dSnap.id), {
        backedUpToSheet: true,
        backedUpAt: nowIso
      });
      backedUpCount++;
    }
  }

  for (const dSnap of sealSnap.docs) {
    const r = dSnap.data() as any;
    if (r.backedUpToSheet === true || !isEligible(r)) continue;
    eligiblePending++;
    const qInfo = getSealQuarterForRecord(r.reportDate || r.datetime);
    const res = await postToAppsScript(GAS_SEAL_URL, {
      action: "saveRecord",
      sheetId: SEAL_SHEET_ID,
      sheetName: "TPM_Logs",
      quarterSheetName: qInfo.sheetName,
      year: qInfo.year,
      quarter: qInfo.quarter,
      id: String(r.id || dSnap.id),
      datetime: r.datetime || nowIso,
      reportDate: r.reportDate || bkkToday,
      machine: r.machine || "",
      shift: r.shift || "A",
      shiftType: r.shiftType || "8h",
      operator: r.operator || "",
      speed: r.speed ?? "",
      tempFront: r.tempFront ?? "",
      tempFrontMin: r.tempFrontMin ?? "",
      tempFrontMax: r.tempFrontMax ?? "",
      tempBack: r.tempBack ?? "",
      tempBackMin: r.tempBackMin ?? "",
      tempBackMax: r.tempBackMax ?? "",
      tempMid: r.tempMid ?? "",
      tempMidMin: r.tempMidMin ?? "",
      tempMidMax: r.tempMidMax ?? "",
      timeFrontBack: r.timeFrontBack ?? "",
      timeFrontBackMin: r.timeFrontBackMin ?? "",
      timeFrontBackMax: r.timeFrontBackMax ?? "",
      timeMid: r.timeMid ?? "",
      timeMidMin: r.timeMidMin ?? "",
      timeMidMax: r.timeMidMax ?? "",
      lot: r.lot || "pass",
      teflon: r.teflon || "pass",
      packSealTop: r.packSealTop || "pass",
      packSealMid: r.packSealMid || "pass",
      packSealBot: r.packSealBot || "pass",
      hole: r.hole || "pass",
      notes: r.notes || ""
    });
    if (res.authRequired) authRequired = true;
    if (res.ok) {
      await updateDoc(doc(fbDb, "seal_temp_records", dSnap.id), {
        backedUpToSheet: true,
        backedUpAt: nowIso
      });
      backedUpCount++;
    }
  }

  for (const dSnap of filmSnap.docs) {
    const r = dSnap.data() as any;
    if (r.backedUpToSheet === true || !isEligible(r)) continue;
    eligiblePending++;
    const res = await postToAppsScript(GAS_FILM_URL, {
      action: "saveRecord",
      sheetId: FILM_SHEET_ID,
      sheetName: "FilmRoll_logs",
      id: String(r.id || dSnap.id),
      datetime: r.datetime || nowIso,
      filmDate: r.filmDate || bkkToday,
      machine: r.machine || "",
      operator: r.operator || "",
      shift: r.shift || "A",
      shiftType: r.shiftType || "8h",
      supplier: r.supplier || "TG",
      changeTime: r.changeTime || "",
      tagPhoto: r.tagPhoto || ""
    });
    if (res.authRequired) authRequired = true;
    if (res.ok) {
      await updateDoc(doc(fbDb, "film_roll_records", dSnap.id), {
        backedUpToSheet: true,
        backedUpAt: nowIso
      });
      backedUpCount++;
    }
  }

  if (eligiblePending === 0 || (backedUpCount > 0 && !authRequired)) {
    await setDoc(stateRef, {
      lastBackupDate: bkkToday,
      lastBackupAt: nowIso,
      backedUpCount,
      status: "completed"
    });
  }

  return { skipped: false, backedUpCount, lastBackupDate: bkkToday, authRequired };
}

function scheduleServerMidnightBackup() {
  const scheduleNext = () => {
    const bkk = getBangkokDateParts();
    const secondsElapsedToday = bkk.hour * 3600 + bkk.minute * 60 + bkk.second;
    const delayMs = Math.max(5000, (86400 - secondsElapsedToday + 5) * 1000);
    setTimeout(async () => {
      try {
        await runDailySheetsBackup({ onlyIfNewDay: true, includeToday: false });
      } catch (err) {
        console.warn("Server midnight backup warning:", err);
      }
      scheduleNext();
    }, delayMs);
  };
  scheduleNext();
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

async function startServer() {
  const app = express();
  app.use(express.json());

  app.post("/api/backup-sheets", async (req, res) => {
    try {
      const includeToday = Boolean(req.body?.includeToday);
      const result = await runDailySheetsBackup({ onlyIfNewDay: false, includeToday });
      res.json({ success: true, ...result });
    } catch (error: any) {
      console.error("Backup to sheets error:", error);
      res.status(500).json({ success: false, error: error.message || "Backup failed" });
    }
  });

  // API route for AI maintenance prediction
  app.post("/api/predict-maintenance", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ (Settings > Secrets)"
        });
      }
      const { Type } = await import("@google/genai");
      const { machineName, records } = req.body || {};
      const prompt = `วิเคราะห์ประวัติการตรวจเช็คเครื่องบรรจุน้ำตาล 1Kg สำหรับเครื่อง "${machineName}" ต่อไปนี้:
${JSON.stringify((records || []).slice(0, 30), null, 2)}

สรุปผลการวิเคราะห์เชิงวิศวกรรมและการบำรุงรักษาเชิงพยากรณ์เป็นภาษาไทยที่กระชับ ชัดเจน และนำไปปฏิบัติได้จริง`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction:
            "You are a senior industrial maintenance & packaging reliability engineer for 1Kg sugar packing machines. Always respond in concise, actionable Thai grounded strictly in the provided telemetry numbers.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              level: {
                type: Type.STRING,
                enum: ["good", "warning", "critical"],
                description: "Overall health severity level."
              },
              headline: {
                type: Type.STRING,
                description: "Short Thai headline summarizing machine condition."
              },
              summary: {
                type: Type.STRING,
                description: "2-3 sentence Thai summary covering seal temp, speed stability, and checklist status."
              },
              findings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 concise Thai observations citing specific numbers or dates."
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3 concrete predictive maintenance actions in Thai."
              },
              focusTarget: {
                type: Type.STRING,
                description: "Priority component or check timeframe in Thai."
              }
            },
            required: ["level", "headline", "summary", "findings", "recommendations", "focusTarget"]
          }
        }
      });

      const rawText = (response.text ?? "{}").trim();
      const insight = JSON.parse(rawText);
      res.json({ success: true, insight, analysis: insight.summary });
    } catch (error: any) {
      console.error("Gemini API error (/api/predict-maintenance):", error);
      res.status(error?.status || 500).json({
        success: false,
        error: error?.message || "ไม่สามารถประมวลผล AI ได้ในขณะนี้"
      });
    }
  });

  // API route for AI Mode in Data Entry Statistics & OEE Report
  app.post("/api/ai-insights", async (req, res) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
          success: false,
          error: "ยังไม่ได้ตั้งค่า GEMINI_API_KEY ในระบบ (Settings > Secrets)"
        });
      }
      const { Type } = await import("@google/genai");
      const { mode, summaryData } = req.body || {};

      const isOee = mode === "oee";
      const systemInstruction = isOee
        ? "You are a senior manufacturing OEE & packaging production analyst for 1Kg sugar packing lines. Analyze Availability (ME%), Performance%, Quality%, Reject kg, Breakdown minutes, and operator/machine metrics. Respond strictly in concise, actionable Thai grounded in the provided data."
        : "You are an industrial operations & quality compliance analyst monitoring data logging coverage across Seal Temp, OEE Production, and Film Roll Inspection logs. Identify logging gaps, compliance risks (seal pass rate, film tag photo rate, sheet sync backlog), operator balance, and machine coverage. Respond strictly in concise, actionable Thai grounded in the provided data.";

      const prompt = isOee
        ? `วิเคราะห์ข้อมูลรายงาน OEE และการผลิตต่อไปนี้:\n${JSON.stringify(summaryData, null, 2)}`
        : `วิเคราะห์สถิติการบันทึกข้อมูลจากทั้ง 3 ระบบต่อไปนี้:\n${JSON.stringify(summaryData, null, 2)}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          systemInstruction,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              level: {
                type: Type.STRING,
                enum: ["good", "warning", "critical"],
                description: "Overall operational status level."
              },
              headline: {
                type: Type.STRING,
                description: "Short punchy Thai headline summarizing key insight."
              },
              summary: {
                type: Type.STRING,
                description: "Concise 2-3 sentence Thai executive summary with specific metrics."
              },
              findings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3-4 bullet findings in Thai referencing actual machines, operators, or percentages."
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: "3-4 practical, prioritized action items in Thai."
              },
              focusTarget: {
                type: Type.STRING,
                description: "Top machine, operator, or bottleneck metric to prioritize next."
              }
            },
            required: ["level", "headline", "summary", "findings", "recommendations", "focusTarget"]
          }
        }
      });

      const rawText = (response.text ?? "{}").trim();
      const insight = JSON.parse(rawText);
      res.json({ success: true, insight });
    } catch (error: any) {
      console.error("Gemini API error (/api/ai-insights):", error);
      res.status(error?.status || 500).json({
        success: false,
        error: error?.message || "ไม่สามารถประมวลผล AI Mode ได้ในขณะนี้"
      });
    }
  });

  // Vite middleware for frontend development
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: "spa",
  });
  app.use(vite.middlewares);

  scheduleServerMidnightBackup();

  const PORT = 3000;
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
