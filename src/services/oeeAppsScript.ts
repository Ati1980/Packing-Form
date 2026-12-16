export const OEE_APPS_SCRIPT = `/**
 * Smart Packing Pro — Unified OEE + Downtime (เหตุการณ์รายวัน) Google Sheet Backend
 * ใช้ร่วมกันในไฟล์ Google Sheet เดียว (1iSGxeBQx-LB0tNycfWo_xBQ6JLk_Dp8AGif0HkiPXBI):
 * - OEE ไลน์ 1 Kg: ชีต "OEE_logs_1KG"
 * - OEE ไลน์ Demer: ชีต "OEE_logs_demer"
 * - เหตุการณ์รายวัน ไลน์ 1 Kg: ชีต "Downtime_log_1KG"
 * - เหตุการณ์รายวัน ไลน์ Demer: ชีต "Downtime_log_demer"
 * รองรับ doPost (JSON body), doGet (Query params), saveRecord/saveBatch และ saveDowntime/saveDowntimeBatch
 */

var SHEET_ID = '1iSGxeBQx-LB0tNycfWo_xBQ6JLk_Dp8AGif0HkiPXBI';
var SHEET_OEE_1KG = 'OEE_logs_1KG';
var SHEET_OEE_DEMER = 'OEE_logs_demer';
var SHEET_DOWNTIME_1KG = 'Downtime_log_1KG';
var SHEET_DOWNTIME_DEMER = 'Downtime_log_demer';

var OEE_HEADERS = [
  'datetime', 'ข้อมูลวันที่', 'เครื่องจักร', 'shift', 'shift duration type',
  'ชื่อผู้บันทึก', 'Plan time', 'Run time', 'BD', 'Speed Std', 'Speed Set',
  'Speed Actual', 'Target', 'Actual', 'Good', 'Reject',
  '%OEE', '%Perf', '%ME', '%Quality', 'หมายเหตุ', 'id'
];

var DOWNTIME_HEADERS = [
  'datetime', 'วันที่', 'เครื่องจักร', 'กะ', 'ระยะเวลากะ',
  'ผู้บันทึก', 'เวลาเริ่มต้น', 'เวลาสิ้นสุด', 'รวม (นาที)',
  'รายละเอียด/สาเหตุ', 'แนวทางแก้ไข', 'id'
];

var SHEET_COLORS = {
  'OEE_logs_1KG': '#059669',
  'OEE_logs_demer': '#0284c7',
  'Downtime_log_1KG': '#d97706',
  'Downtime_log_demer': '#e11d48'
};

function isDemerMachine_(machineName) {
  return /demer/i.test(String(machineName || '').trim());
}

function getSpreadsheet_(sheetIdOpt) {
  if (sheetIdOpt) {
    return SpreadsheetApp.openById(sheetIdOpt);
  }
  try {
    var active = SpreadsheetApp.getActiveSpreadsheet();
    if (active) return active;
  } catch (e) {}
  return SpreadsheetApp.openById(SHEET_ID);
}

function safeAlert_(msg) {
  try {
    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    Logger.log(msg);
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheetWithHeaders_(ss, sheetName, headers, headerBg) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground(headerBg || '#0f172a')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    if (SHEET_COLORS[sheetName]) {
      sheet.setTabColor(SHEET_COLORS[sheetName]);
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * เรียกใช้ฟังก์ชันนี้จากหน้า Apps Script Editor เพื่อสร้างทั้ง 4 ชีตในคลิกเดียว:
 * OEE_logs_1KG, OEE_logs_demer, Downtime_log_1KG, Downtime_log_demer
 */
function createOeeAndDowntimeSheets() {
  var ss = getSpreadsheet_();
  var specs = [
    { name: SHEET_OEE_1KG, headers: OEE_HEADERS, bg: '#0f172a' },
    { name: SHEET_OEE_DEMER, headers: OEE_HEADERS, bg: '#0c4a6e' },
    { name: SHEET_DOWNTIME_1KG, headers: DOWNTIME_HEADERS, bg: '#92400e' },
    { name: SHEET_DOWNTIME_DEMER, headers: DOWNTIME_HEADERS, bg: '#9f1239' }
  ];
  var created = [];
  for (var i = 0; i < specs.length; i++) {
    if (!ss.getSheetByName(specs[i].name)) {
      ensureSheetWithHeaders_(ss, specs[i].name, specs[i].headers, specs[i].bg);
      created.push(specs[i].name);
    }
  }
  safeAlert_(
    created.length > 0
      ? 'สร้างชีตสำเร็จ: ' + created.join(', ')
      : 'ชีต OEE และ Downtime ทั้ง 4 ชีตมีอยู่ครบแล้ว'
  );
}

// คงชื่อฟังก์ชันเดิมไว้เพื่อให้กดเรียกได้ทั้งสองชื่อ
function createOeeSheets() {
  createOeeAndDowntimeSheets();
}

function toNum_(val, fallback) {
  if (val === '' || val === null || val === undefined) return fallback;
  var n = parseFloat(val);
  return isNaN(n) ? fallback : n;
}

function formatBangkokDateTime_(rawDt) {
  try {
    var d = rawDt ? new Date(rawDt) : new Date();
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, 'Asia/Bangkok', 'dd/MM/yyyy HH:mm:ss');
    }
  } catch (e) {}
  return String(rawDt || '');
}

/* ==================== OEE HELPERS ==================== */

function resolveOeeTargetSheet_(rec, fallbackSheetName) {
  if (rec && (rec.isDemer === true || rec.line === 'demer' || rec.sheetName === SHEET_OEE_DEMER || isDemerMachine_(rec.machine))) {
    return SHEET_OEE_DEMER;
  }
  if (rec && (rec.line === '1kg' || rec.sheetName === SHEET_OEE_1KG)) {
    return SHEET_OEE_1KG;
  }
  if (fallbackSheetName === SHEET_OEE_DEMER || fallbackSheetName === SHEET_OEE_1KG) {
    return fallbackSheetName;
  }
  return SHEET_OEE_1KG;
}

function buildOeeRow_(rec) {
  var shiftType = String(rec.shiftType || '8h');
  var defaultPlan = shiftType.indexOf('12') !== -1 ? 720 : 480;
  var planTime = toNum_(rec.planTime, defaultPlan);
  var bd = toNum_(rec.bd !== undefined ? rec.bd : rec.breakdownMin, 0);
  var runTime = toNum_(rec.runTime, Math.max(0, planTime - bd));
  var speedStd = toNum_(rec.speedStd, 34.67);
  var speedSet = toNum_(rec.speedSet, 45.00);
  var speedAct = toNum_(rec.speedActual !== undefined ? rec.speedActual : rec.speed, 0);
  var target = toNum_(rec.target !== undefined ? rec.target : rec.targetKg, speedStd * runTime);
  var good = toNum_(rec.good !== undefined ? rec.good : rec.goodKg, 0);
  var reject = toNum_(rec.reject !== undefined ? rec.reject : rec.rejectKg, 0);
  var actual = toNum_(rec.actual !== undefined ? rec.actual : rec.actualKg, good + reject);

  var me = planTime > 0 ? Math.min(100, Math.max(0, (runTime / planTime) * 100)) : 0;
  var perf = speedSet > 0 ? Math.max(0, (speedAct / speedSet) * 100) : 0;
  var quality = actual > 0 ? Math.min(100, Math.max(0, (good / actual) * 100)) : 0;
  var oee = (me * perf * quality) / 10000;

  var dtDisplay = formatBangkokDateTime_(rec.datetime);
  var reportDate = String(rec.reportDate || '').trim();
  if (!reportDate) {
    try {
      var d = rec.datetime ? new Date(rec.datetime) : new Date();
      reportDate = !isNaN(d.getTime()) ? Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd') : '';
    } catch (e) {
      reportDate = '';
    }
  }

  return [
    dtDisplay,
    reportDate,
    String(rec.machine || ''),
    String(rec.shift || 'A'),
    shiftType,
    String(rec.operator || ''),
    planTime,
    runTime,
    bd,
    speedStd,
    speedSet,
    speedAct,
    target,
    actual,
    good,
    reject,
    Number(oee.toFixed(2)),
    Number(perf.toFixed(2)),
    Number(me.toFixed(2)),
    Number(quality.toFixed(2)),
    String(rec.notes || ''),
    String(rec.id || '')
  ];
}

function makeOeeRowSig_(row) {
  return [
    String(row[1] || '').trim(),
    String(row[2] || '').trim(),
    String(row[3] || '').trim(),
    String(row[5] || '').trim(),
    String(row[13] || '').trim(),
    String(row[14] || '').trim()
  ].join('|');
}

function getExistingOeeKeys_(sheet) {
  var idSet = {};
  var sigSet = {};
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { idSet: idSet, sigSet: sigSet };

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var idIdx = headers.indexOf('id');

  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (idIdx >= 0 && r[idIdx]) {
      idSet[String(r[idIdx]).trim()] = true;
    }
    var dateVal = r[1];
    var dateStr = (dateVal instanceof Date)
      ? Utilities.formatDate(dateVal, 'Asia/Bangkok', 'yyyy-MM-dd')
      : String(dateVal || '').trim();
    var sig = [
      dateStr,
      String(r[2] || '').trim(),
      String(r[3] || '').trim(),
      String(r[5] || '').trim(),
      String(r[13] || '').trim(),
      String(r[14] || '').trim()
    ].join('|');
    sigSet[sig] = true;
  }
  return { idSet: idSet, sigSet: sigSet };
}

function appendUniqueOeeRows_(sheet, records) {
  var keys = getExistingOeeKeys_(sheet);
  var colCount = Math.max(sheet.getLastColumn(), OEE_HEADERS.length);
  var toAppend = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (!rec) continue;
    var row = buildOeeRow_(rec);
    var recId = String(rec.id || '').trim();
    var sig = makeOeeRowSig_(row);
    if ((recId && keys.idSet[recId]) || keys.sigSet[sig]) {
      continue;
    }
    if (recId) keys.idSet[recId] = true;
    keys.sigSet[sig] = true;
    while (row.length < colCount) row.push('');
    toAppend.push(row.slice(0, colCount));
  }

  if (toAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, toAppend.length, colCount).setValues(toAppend);
    sheet.getRange(startRow, 1, toAppend.length, 2).setNumberFormat('@');
  }
  return toAppend.length;
}

/* ==================== DOWNTIME (เหตุการณ์รายวัน) HELPERS ==================== */

function resolveDowntimeTargetSheet_(rec, fallbackSheetName) {
  if (rec && (rec.isDemer === true || rec.line === 'demer' || rec.sheetName === SHEET_DOWNTIME_DEMER || isDemerMachine_(rec.machine))) {
    return SHEET_DOWNTIME_DEMER;
  }
  if (rec && (rec.line === '1kg' || rec.sheetName === SHEET_DOWNTIME_1KG)) {
    return SHEET_DOWNTIME_1KG;
  }
  if (fallbackSheetName === SHEET_DOWNTIME_DEMER || fallbackSheetName === SHEET_DOWNTIME_1KG) {
    return fallbackSheetName;
  }
  return SHEET_DOWNTIME_1KG;
}

function buildDowntimeRow_(rec) {
  var dtDisplay = formatBangkokDateTime_(rec.datetime || rec.createdAt);
  var eventDate = String(rec.eventDate || '').trim();
  if (!eventDate) {
    try {
      var d = rec.datetime ? new Date(rec.datetime) : new Date();
      eventDate = !isNaN(d.getTime()) ? Utilities.formatDate(d, 'Asia/Bangkok', 'yyyy-MM-dd') : '';
    } catch (e) {
      eventDate = '';
    }
  }
  return [
    dtDisplay,
    eventDate,
    String(rec.machine || ''),
    String(rec.shift || 'A'),
    String(rec.shiftType || '8h'),
    String(rec.operator || ''),
    String(rec.startTime || ''),
    String(rec.endTime || ''),
    toNum_(rec.durationMin, 0),
    String(rec.detail || ''),
    String(rec.solution || ''),
    String(rec.id || '')
  ];
}

function makeDowntimeSig_(row) {
  return [
    String(row[1] || '').trim(),
    String(row[2] || '').trim(),
    String(row[3] || '').trim(),
    String(row[5] || '').trim(),
    String(row[6] || '').trim(),
    String(row[7] || '').trim(),
    String(row[9] || '').trim()
  ].join('|');
}

function getExistingDowntimeKeys_(sheet) {
  var idSet = {};
  var sigSet = {};
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { idSet: idSet, sigSet: sigSet };

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var idIdx = headers.indexOf('id');

  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    if (idIdx >= 0 && r[idIdx]) {
      idSet[String(r[idIdx]).trim()] = true;
    }
    var dVal = r[1];
    var dStr = (dVal instanceof Date)
      ? Utilities.formatDate(dVal, 'Asia/Bangkok', 'yyyy-MM-dd')
      : String(dVal || '').trim();
    var sVal = r[6];
    var sStr = (sVal instanceof Date)
      ? Utilities.formatDate(sVal, 'Asia/Bangkok', 'HH:mm')
      : String(sVal || '').trim();
    var eVal = r[7];
    var eStr = (eVal instanceof Date)
      ? Utilities.formatDate(eVal, 'Asia/Bangkok', 'HH:mm')
      : String(eVal || '').trim();
    var sig = [
      dStr,
      String(r[2] || '').trim(),
      String(r[3] || '').trim(),
      String(r[5] || '').trim(),
      sStr,
      eStr,
      String(r[9] || '').trim()
    ].join('|');
    sigSet[sig] = true;
  }
  return { idSet: idSet, sigSet: sigSet };
}

function appendUniqueDowntimeRows_(sheet, records) {
  var keys = getExistingDowntimeKeys_(sheet);
  var colCount = Math.max(sheet.getLastColumn(), DOWNTIME_HEADERS.length);
  var toAppend = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (!rec) continue;
    var row = buildDowntimeRow_(rec);
    var recId = String(rec.id || '').trim();
    var sig = makeDowntimeSig_(row);
    if ((recId && keys.idSet[recId]) || keys.sigSet[sig]) {
      continue;
    }
    if (recId) keys.idSet[recId] = true;
    keys.sigSet[sig] = true;
    while (row.length < colCount) row.push('');
    toAppend.push(row.slice(0, colCount));
  }

  if (toAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, toAppend.length, colCount).setValues(toAppend);
    sheet.getRange(startRow, 1, toAppend.length, 2).setNumberFormat('@');
    sheet.getRange(startRow, 7, toAppend.length, 2).setNumberFormat('@');
  }
  return toAppend.length;
}

/* ==================== REQUEST ROUTER ==================== */

function parseRequestPayload_(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  if (e && e.postData && e.postData.contents) {
    try {
      var body = JSON.parse(e.postData.contents);
      if (body && typeof body === 'object') {
        var merged = {};
        for (var k in params) merged[k] = params[k];
        for (var j in body) merged[j] = body[j];
        return merged;
      }
    } catch (err) {}
  }
  return params;
}

function isDowntimePayload_(payload) {
  var act = String(payload.action || '');
  var sn = String(payload.sheetName || '');
  return (
    act === 'saveDowntime' ||
    act === 'saveDowntimeBatch' ||
    sn === SHEET_DOWNTIME_1KG ||
    sn === SHEET_DOWNTIME_DEMER
  );
}

function handleSaveRequest_(payload) {
  var ss = getSpreadsheet_(payload.sheetId);

  if (isDowntimePayload_(payload)) {
    if (payload.action === 'saveDowntimeBatch' && Array.isArray(payload.records)) {
      var dtGrouped = {};
      for (var i = 0; i < payload.records.length; i++) {
        var rec = payload.records[i];
        var dtTarget = resolveDowntimeTargetSheet_(rec, payload.sheetName);
        if (!dtGrouped[dtTarget]) dtGrouped[dtTarget] = [];
        dtGrouped[dtTarget].push(rec);
      }
      var dtSummary = {};
      var dtTotal = 0;
      for (var dtName in dtGrouped) {
        var bg = dtName === SHEET_DOWNTIME_DEMER ? '#9f1239' : '#92400e';
        var dtSheet = ensureSheetWithHeaders_(ss, dtName, DOWNTIME_HEADERS, bg);
        var dtAdded = appendUniqueDowntimeRows_(dtSheet, dtGrouped[dtName]);
        dtSummary[dtName] = dtAdded;
        dtTotal += dtAdded;
      }
      return { status: 'ok', success: true, added: dtTotal, bySheet: dtSummary };
    }

    var singleDtName = resolveDowntimeTargetSheet_(payload, payload.sheetName);
    var singleDtBg = singleDtName === SHEET_DOWNTIME_DEMER ? '#9f1239' : '#92400e';
    var singleDtSheet = ensureSheetWithHeaders_(ss, singleDtName, DOWNTIME_HEADERS, singleDtBg);
    var singleDtCount = appendUniqueDowntimeRows_(singleDtSheet, [payload]);
    return { status: 'ok', success: true, sheet: singleDtName, added: singleDtCount };
  }

  if (payload.action === 'saveBatch' && Array.isArray(payload.records)) {
    var grouped = {};
    for (var j = 0; j < payload.records.length; j++) {
      var oeeRec = payload.records[j];
      var target = resolveOeeTargetSheet_(oeeRec, payload.sheetName);
      if (!grouped[target]) grouped[target] = [];
      grouped[target].push(oeeRec);
    }
    var summary = {};
    var totalAdded = 0;
    for (var name in grouped) {
      var oeeBg = name === SHEET_OEE_DEMER ? '#0c4a6e' : '#0f172a';
      var sheet = ensureSheetWithHeaders_(ss, name, OEE_HEADERS, oeeBg);
      var added = appendUniqueOeeRows_(sheet, grouped[name]);
      summary[name] = added;
      totalAdded += added;
    }
    return { status: 'ok', success: true, added: totalAdded, bySheet: summary };
  }

  var targetName = resolveOeeTargetSheet_(payload, payload.sheetName);
  var targetBg = targetName === SHEET_OEE_DEMER ? '#0c4a6e' : '#0f172a';
  var targetSheet = ensureSheetWithHeaders_(ss, targetName, OEE_HEADERS, targetBg);
  var count = appendUniqueOeeRows_(targetSheet, [payload]);
  return { status: 'ok', success: true, sheet: targetName, added: count };
}

function doPost(e) {
  try {
    var payload = parseRequestPayload_(e);
    return jsonOut_(handleSaveRequest_(payload));
  } catch (err) {
    return jsonOut_({ status: 'error', success: false, error: err.toString() });
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (params.action === 'saveRecord' || params.action === 'saveDowntime') {
      return jsonOut_(handleSaveRequest_(params));
    }

    var ss = getSpreadsheet_(params.sheetId);
    var sheetName = params.sheetName || SHEET_OEE_1KG;
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    var data = sheet.getDataRange().getValues();
    if (data.length <= 1) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    var headers = data[0];
    var rows = [];
    for (var i = 1; i < data.length; i++) {
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        obj[headers[j]] = data[i][j];
      }
      rows.push(obj);
    }

    return jsonOut_({ status: 'ok', sheet: sheetName, data: rows });
  } catch (err) {
    return jsonOut_({ status: 'error', error: err.toString() });
  }
}
`;
