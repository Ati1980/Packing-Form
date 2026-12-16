export const TPM_QUARTERLY_APPS_SCRIPT = `/**
 * Smart Packing Pro — TPM_Logs Quarterly Archive, Demer Router & Teams Alert
 * - ไลน์ 1 Kg: แยกชีต 4 ไตรมาส/ปี (TPM_Logs_YYYY_Jan-Mar .. Oct-Dec) หรือ TPM_Logs ตามปกติ
 * - ไลน์ Demer: บันทึกและดึงข้อมูลจากชีตเฉพาะ "TPM_Log Demer" (สร้างชีตอัตโนมัติหากยังไม่มี)
 */

var SHEET_ID = '1tZ1hkPBVpSQ_ffab0j940IU20GUAj5zIv--eREu5V9Y';
var SOURCE_SHEET_NAME = 'TPM_Logs';
var DEMER_SHEET_NAME = 'TPM_Log Demer';
var TEAMS_WEBHOOK_URL = ''; // ใส่ Teams Webhook URL เดิมของคุณที่นี่หากต้องการแจ้งเตือนเมื่อ Fail

var QUARTERS = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Oct-Dec'];
var QUARTER_COLORS = {
  'Jan-Mar': '#2563eb',
  'Apr-Jun': '#059669',
  'Jul-Sep': '#d97706',
  'Oct-Dec': '#7c3aed',
  'Demer': '#0284c7'
};

var DEFAULT_HEADERS = [
  'ลำดับ', 'เครื่องบรรจุ', 'วันที่/เวลา', 'กะ', 'ผู้ตรวจสอบ', 'Speed (bag/min)',
  'Min อุณหภูมิซีลบน (°C)', 'Max อุณหภูมิซีลบน (°C)', 'Temp บน',
  'Min อุณหภูมิซีลล่าง (°C)', 'Max อุณหภูมิซีลล่าง (°C)', 'Temp ล่าง',
  'Temp หน้า Min', 'Temp หน้า Max', 'อุณหภูมิซีลหน้า (°C)',
  'Temp หลัง Min', 'Temp หลัง Max', 'อุณหภูมิซีลหลัง (°C)',
  'Temp กลาง Min', 'Temp กลาง Max', 'อุณหภูมิซีลกลาง (°C)',
  'แช่จอหน้า-หลัง Min', 'แช่จอหน้า-หลัง Max', 'เวลาแช่จอซีลหน้า-หลัง (ms)',
  'แช่จอกลาง Min', 'แช่จอกลาง Max', 'เวลาแช่จอซีลกลาง (ms)',
  'Lot No.', 'เปลี่ยนเทปล่อนตามรอบ', 'รอย Seal ถุงน้ำตาล (บน)',
  'รอย Seal ถุงน้ำตาล (กลาง)', 'รอย Seal ถุงน้ำตาล (ล่าง)', 'ตำแหน่งรูเข็ม', 'หมายเหตุ'
];

function isDemerMachine_(machineName) {
  return /demer/i.test(String(machineName || '').trim());
}

function isMachine1or2_(machineName) {
  var name = String(machineName || '');
  if (isDemerMachine_(name)) return false;
  return /No\\.\\s*1\\b/.test(name) || /No\\.\\s*2\\b/.test(name);
}

function getSpreadsheet_(ssOpt) {
  if (ssOpt) return ssOpt;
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

function onOpen() {
  try {
    SpreadsheetApp.getUi()
      .createMenu('📦 TPM Quarterly Archive')
      .addItem('1. สร้างชีต 4 ไตรมาสของปีปัจจุบัน', 'createCurrentYearQuarterlySheets')
      .addItem('2. สร้างชีต 4 ไตรมาสของปีถัดไป', 'createNextYearQuarterlySheets')
      .addItem('3. สร้างชีต TPM_Log Demer', 'createDemerSheet')
      .addSeparator()
      .addItem('4. ย้ายข้อมูล TPM_Logs แยกชีตไตรมาส (Archive)', 'archiveTPMLogsQuarterly')
      .addItem('5. ตั้งเวลาอัตโนมัติ (รันทุกไตรมาส)', 'setupQuarterlyTriggers')
      .addToUi();
  } catch (e) {
    // ไม่สามารถเรียก getUi() เมื่อรันจากหน้า Editor หรือ Standalone Script
    Logger.log('onOpen skipped UI menu: ' + e);
  }
}

function getQuarterLabel_(month0to11) {
  return QUARTERS[Math.floor(month0to11 / 3)] || 'Jan-Mar';
}

function getQuarterSheetName_(year, quarterLabel) {
  return 'TPM_Logs_' + year + '_' + quarterLabel;
}

function getSourceHeaders_(ss) {
  var src = ss.getSheetByName(SOURCE_SHEET_NAME);
  if (src && src.getLastColumn() > 0) {
    return src.getRange(1, 1, 1, src.getLastColumn()).getValues()[0];
  }
  return DEFAULT_HEADERS;
}

function ensureTargetSheet_(ss, sheetName, headers, colorKey) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1e293b')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    if (colorKey && QUARTER_COLORS[colorKey]) {
      sheet.setTabColor(QUARTER_COLORS[colorKey]);
    }
    var src = ss.getSheetByName(SOURCE_SHEET_NAME);
    if (src) {
      var colCount = Math.min(src.getLastColumn(), headers.length);
      for (var c = 1; c <= colCount; c++) {
        sheet.setColumnWidth(c, src.getColumnWidth(c));
      }
    }
  }
  return sheet;
}

function createDemerSheet() {
  var ss = getSpreadsheet_();
  var existed = Boolean(ss.getSheetByName(DEMER_SHEET_NAME));
  ensureTargetSheet_(ss, DEMER_SHEET_NAME, getSourceHeaders_(ss), 'Demer');
  safeAlert_(
    existed ? 'ชีต ' + DEMER_SHEET_NAME + ' มีอยู่แล้ว' : 'สร้างชีต ' + DEMER_SHEET_NAME + ' สำเร็จ'
  );
}

function ensureCurrentQuarterSheet(ssOpt) {
  var ss = getSpreadsheet_(ssOpt);
  var now = new Date();
  var year = now.getFullYear();
  var qLabel = getQuarterLabel_(now.getMonth());
  var targetName = getQuarterSheetName_(year, qLabel);
  var existed = Boolean(ss.getSheetByName(targetName));
  var headers = getSourceHeaders_(ss);
  ensureTargetSheet_(ss, targetName, headers, qLabel);
  return { sheetName: targetName, created: !existed };
}

function createQuarterlySheetsForYear(year, ssOpt) {
  var ss = getSpreadsheet_(ssOpt);
  var headers = getSourceHeaders_(ss);
  var created = [];
  for (var i = 0; i < QUARTERS.length; i++) {
    var q = QUARTERS[i];
    var name = getQuarterSheetName_(year, q);
    if (!ss.getSheetByName(name)) {
      ensureTargetSheet_(ss, name, headers, q);
      created.push(name);
    }
  }
  return created;
}

function createCurrentYearQuarterlySheets() {
  var year = new Date().getFullYear();
  var created = createQuarterlySheetsForYear(year);
  safeAlert_(
    created.length > 0
      ? 'สร้างชีตไตรมาสปี ' + year + ' สำเร็จ:\\n' + created.join('\\n')
      : 'ชีตทั้ง 4 ไตรมาสของปี ' + year + ' มีอยู่ครบแล้ว'
  );
}

function createNextYearQuarterlySheets() {
  var year = new Date().getFullYear() + 1;
  var created = createQuarterlySheetsForYear(year);
  safeAlert_(
    created.length > 0
      ? 'สร้างชีตไตรมาสปี ' + year + ' สำเร็จ:\\n' + created.join('\\n')
      : 'ชีตทั้ง 4 ไตรมาสของปี ' + year + ' มีอยู่ครบแล้ว'
  );
}

function parseRowDate_(seqVal, dtVal) {
  if (dtVal instanceof Date && !isNaN(dtVal.getTime())) {
    return dtVal;
  }
  if (typeof dtVal === 'string' && dtVal.trim()) {
    var s = dtVal.trim();
    var dmy = s.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})/);
    if (dmy) {
      var y = parseInt(dmy[3], 10);
      if (y > 2400) y -= 543;
      return new Date(y, parseInt(dmy[2], 10) - 1, parseInt(dmy[1], 10));
    }
    var parsed = new Date(s);
    if (!isNaN(parsed.getTime())) return parsed;
  }
  if (typeof seqVal === 'string') {
    var m = seqVal.trim().match(/^(\\d{13})/);
    if (m) {
      var d = new Date(parseInt(m[1], 10));
      if (!isNaN(d.getTime())) return d;
    }
  }
  return null;
}

function archiveTPMLogsQuarterly(keepCurrentQuarter) {
  var ss = getSpreadsheet_();
  var src = ss.getSheetByName(SOURCE_SHEET_NAME);
  if (!src) return { moved: 0, message: 'ไม่พบชีต ' + SOURCE_SHEET_NAME };

  ensureCurrentQuarterSheet(ss);

  var lastRow = src.getLastRow();
  var lastCol = src.getLastColumn();
  if (lastRow <= 1) {
    return { moved: 0, message: 'ไม่มีข้อมูลใหม่ให้ Archive' };
  }

  var allValues = src.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = allValues[0];
  var seqIdx = headers.indexOf('ลำดับ');
  if (seqIdx < 0) seqIdx = 0;
  var machineIdx = headers.indexOf('เครื่องบรรจุ');
  if (machineIdx < 0) machineIdx = 1;
  var dtIdx = headers.indexOf('วันที่/เวลา');
  if (dtIdx < 0) dtIdx = 2;

  var now = new Date();
  var currentQuarterName = getQuarterSheetName_(now.getFullYear(), getQuarterLabel_(now.getMonth()));

  var buckets = {};
  var keepRows = [];

  for (var r = 1; r < allValues.length; r++) {
    var row = allValues[r];
    if (isDemerMachine_(row[machineIdx])) {
      if (!buckets[DEMER_SHEET_NAME]) buckets[DEMER_SHEET_NAME] = [];
      buckets[DEMER_SHEET_NAME].push(row);
      continue;
    }
    var d = parseRowDate_(row[seqIdx], row[dtIdx]);
    if (!d) {
      keepRows.push(row);
      continue;
    }
    var y = d.getFullYear();
    var q = getQuarterLabel_(d.getMonth());
    var targetName = getQuarterSheetName_(y, q);
    if (keepCurrentQuarter && targetName === currentQuarterName) {
      keepRows.push(row);
      continue;
    }
    if (!buckets[targetName]) buckets[targetName] = [];
    buckets[targetName].push(row);
  }

  var movedCount = 0;
  var sheetNames = Object.keys(buckets);
  for (var s = 0; s < sheetNames.length; s++) {
    var targetName = sheetNames[s];
    var rowsToWrite = buckets[targetName];
    var colorKey = targetName === DEMER_SHEET_NAME ? 'Demer' : targetName.split('_').pop();
    var targetSheet = ensureTargetSheet_(ss, targetName, headers, colorKey);

    var existingIds = {};
    var tLast = targetSheet.getLastRow();
    if (tLast > 1) {
      var idVals = targetSheet.getRange(2, seqIdx + 1, tLast - 1, 1).getValues();
      for (var k = 0; k < idVals.length; k++) {
        if (idVals[k][0]) existingIds[String(idVals[k][0])] = true;
      }
    }

    var uniqueRows = [];
    for (var j = 0; j < rowsToWrite.length; j++) {
      var idStr = String(rowsToWrite[j][seqIdx] || '');
      if (!idStr || !existingIds[idStr]) {
        if (idStr) existingIds[idStr] = true;
        uniqueRows.push(rowsToWrite[j]);
      }
    }

    if (uniqueRows.length > 0) {
      targetSheet.getRange(tLast + 1, 1, uniqueRows.length, headers.length).setValues(uniqueRows);
      movedCount += uniqueRows.length;
    }
  }

  if (lastRow > 1) {
    src.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    if (keepRows.length > 0) {
      src.getRange(2, 1, keepRows.length, lastCol).setValues(keepRows);
    }
  }

  return { moved: movedCount, sheets: sheetNames };
}

function setupQuarterlyTriggers() {
  var triggers = ScriptApp.getProjectTriggers();
  for (var i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runScheduledQuarterlyMaintenance') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('runScheduledQuarterlyMaintenance')
    .timeBased()
    .everyDays(1)
    .atHour(0)
    .create();
}

function runScheduledQuarterlyMaintenance() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var ensureRes = ensureCurrentQuarterSheet(ss);
  var src = ss.getSheetByName(SOURCE_SHEET_NAME);
  var hasPendingRows = src && src.getLastRow() > 1;
  if (ensureRes.created || hasPendingRows) {
    archiveTPMLogsQuarterly(false);
  }
}

function parseValueRange_(v) {
  if (v === '' || v === null || v === undefined) return { low: null, high: null };
  if (typeof v === 'number') return isNaN(v) ? { low: null, high: null } : { low: v, high: v };
  var str = String(v).trim();
  var m = str.match(/^(-?\\d+(?:\\.\\d+)?)\\s*[-–~]\\s*(-?\\d+(?:\\.\\d+)?)$/);
  if (m) {
    var a = parseFloat(m[1]);
    var b = parseFloat(m[2]);
    return { low: Math.min(a, b), high: Math.max(a, b) };
  }
  var n = parseFloat(str);
  return isNaN(n) ? { low: null, high: null } : { low: n, high: n };
}

function checkMinMax_(value, min, max, label) {
  var result = { label: label, value: value, min: min, max: max, status: 'pass' };
  if (value === null || value === undefined || value === '') {
    result.status = 'unknown';
    return result;
  }
  var range = parseValueRange_(value);
  var minVal = (min === '' || min === null || min === undefined) ? null : parseFloat(min);
  var maxVal = (max === '' || max === null || max === undefined) ? null : parseFloat(max);
  if (range.low === null || range.high === null) {
    result.status = 'unknown';
    return result;
  }
  if (minVal !== null && !isNaN(minVal) && range.low < minVal) {
    result.status = 'fail';
    result.reason = 'ต่ำกว่า Min';
    return result;
  }
  if (maxVal !== null && !isNaN(maxVal) && range.high > maxVal) {
    result.status = 'fail';
    result.reason = 'สูงกว่า Max';
    return result;
  }
  return result;
}

function checkInspectionResult_(data) {
  var failures = [];
  var noteText = String(data.notes || '-');
  var isTop = isMachine1or2_(data.machine);

  var checks = [
    checkMinMax_(data.tempFront, data.tempFrontMin, data.tempFrontMax, isTop ? 'อุณหภูมิซีลบน' : 'อุณหภูมิซีลหน้า'),
    checkMinMax_(data.tempBack, data.tempBackMin, data.tempBackMax, isTop ? 'อุณหภูมิซีลล่าง' : 'อุณหภูมิซีลหลัง'),
    checkMinMax_(data.tempMid, data.tempMidMin, data.tempMidMax, 'อุณหภูมิซีลกลาง'),
    checkMinMax_(data.timeFrontBack, data.timeFrontBackMin, data.timeFrontBackMax, 'เวลาแช่จอซีลหน้า-หลัง'),
    checkMinMax_(data.timeMid, data.timeMidMin, data.timeMidMax, 'เวลาแช่จอซีลกลาง')
  ];
  checks.forEach(function(r) {
    if (r.status === 'fail') {
      r.notes = noteText;
      failures.push(r);
    }
  });

  var passFailFields = [
    { label: 'Lot No.', value: data.lot },
    { label: 'เปลี่ยนเทปล่อนตามรอบ', value: data.teflon },
    { label: 'รอย Seal ถุงน้ำตาล (บน)', value: data.packSealTop },
    { label: 'รอย Seal ถุงน้ำตาล (กลาง)', value: data.packSealMid },
    { label: 'รอย Seal ถุงน้ำตาล (ล่าง)', value: data.packSealBot },
    { label: 'ตำแหน่งรูเข็ม', value: data.hole }
  ];
  passFailFields.forEach(function(item) {
    var val = String(item.value || '').trim();
    if (val === 'ไม่ผ่าน' || val.toLowerCase() === 'fail') {
      failures.push({ label: item.label, value: val, min: null, max: null, reason: 'ประเมินไม่ผ่าน', notes: noteText });
    }
  });

  return { status: failures.length > 0 ? 'fail' : 'pass', failures: failures };
}

function sendTeamsNotification_(data, result) {
  if (!TEAMS_WEBHOOK_URL) return null;
  var formattedDatetime = data.datetime
    ? Utilities.formatDate(new Date(data.datetime), 'Asia/Bangkok', 'dd/MM/yyyy HH:mm:ss')
    : '-';
  var payload = {
    machine: String(data.machine || '-'),
    datetime: formattedDatetime,
    shift: String(data.shift || '-'),
    operator: String(data.operator || '-'),
    notes: String(data.notes || '-'),
    failures: (result && result.failures) ? result.failures : []
  };
  try {
    var response = UrlFetchApp.fetch(TEAMS_WEBHOOK_URL, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true
    });
    return { success: true, code: response.getResponseCode() };
  } catch (err) {
    return { success: false, error: err.toString() };
  }
}

function doPost(e) {
  try {
    var raw = e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var ss = data.sheetId ? SpreadsheetApp.openById(data.sheetId) : SpreadsheetApp.openById(SHEET_ID);

    if (data.action === 'archiveQuarterly') {
      var res = archiveTPMLogsQuarterly(Boolean(data.keepCurrentQuarter));
      return ContentService.createTextOutput(JSON.stringify({ status: 'ok', result: res }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    if (data.action === 'ensureQuarterSheet') {
      var qDt = parseRowDate_(null, data.reportDate || data.datetime) || new Date();
      var qYear = data.year ? Number(data.year) : qDt.getFullYear();
      var qNameLabel = data.quarter || getQuarterLabel_(qDt.getMonth());
      var qSheetName = data.quarterSheetName || getQuarterSheetName_(qYear, qNameLabel);
      var qHeaders = getSourceHeaders_(ss);
      var existed = Boolean(ss.getSheetByName(qSheetName));
      ensureTargetSheet_(ss, qSheetName, qHeaders, qNameLabel);
      return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: qSheetName, created: !existed }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var isDemer = Boolean(data.isDemer) || data.line === 'demer' || data.sheetName === DEMER_SHEET_NAME || isDemerMachine_(data.machine);
    var dt = parseRowDate_(data.id, data.reportDate || data.datetime) || new Date();
    var year = dt.getFullYear();
    var qLabel = getQuarterLabel_(dt.getMonth());
    var targetSheetName = isDemer
      ? DEMER_SHEET_NAME
      : (data.quarterSheetName || data.sheetName || getQuarterSheetName_(year, qLabel));

    var headers = getSourceHeaders_(ss);
    var sheet = ensureTargetSheet_(ss, targetSheetName, headers, isDemer ? 'Demer' : qLabel);

    var seqId = data.id || (Date.now() + '-' + Math.random().toString(36).slice(2, 7));
    var isTop = isMachine1or2_(data.machine || '');
    var dtObj = data.datetime ? new Date(data.datetime) : new Date();
    var datetimeBangkok = Utilities.formatDate(dtObj, 'Asia/Bangkok', 'dd/MM/yyyy HH:mm:ss');

    var rowObj = {
      'ลำดับ': seqId,
      'เครื่องบรรจุ': data.machine || '',
      'วันที่/เวลา': datetimeBangkok,
      'กะ': data.shift || 'A',
      'ผู้ตรวจสอบ': data.operator || '',
      'Speed (bag/min)': data.speed !== undefined ? data.speed : '',
      'Min อุณหภูมิซีลบน (°C)': isTop && data.tempFrontMin !== undefined ? data.tempFrontMin : '',
      'Max อุณหภูมิซีลบน (°C)': isTop && data.tempFrontMax !== undefined ? data.tempFrontMax : '',
      'Temp บน': isTop && data.tempFront !== undefined ? data.tempFront : '',
      'Min อุณหภูมิซีลล่าง (°C)': isTop && data.tempBackMin !== undefined ? data.tempBackMin : '',
      'Max อุณหภูมิซีลล่าง (°C)': isTop && data.tempBackMax !== undefined ? data.tempBackMax : '',
      'Temp ล่าง': isTop && data.tempBack !== undefined ? data.tempBack : '',
      'Temp หน้า Min': !isTop && data.tempFrontMin !== undefined ? data.tempFrontMin : '',
      'Temp หน้า Max': !isTop && data.tempFrontMax !== undefined ? data.tempFrontMax : '',
      'อุณหภูมิซีลหน้า (°C)': !isTop && data.tempFront !== undefined ? data.tempFront : '',
      'Temp หลัง Min': !isTop && data.tempBackMin !== undefined ? data.tempBackMin : '',
      'Temp หลัง Max': !isTop && data.tempBackMax !== undefined ? data.tempBackMax : '',
      'อุณหภูมิซีลหลัง (°C)': !isTop && data.tempBack !== undefined ? data.tempBack : '',
      'Temp กลาง Min': data.tempMidMin !== undefined ? data.tempMidMin : '',
      'Temp กลาง Max': data.tempMidMax !== undefined ? data.tempMidMax : '',
      'อุณหภูมิซีลกลาง (°C)': data.tempMid !== undefined ? data.tempMid : '',
      'แช่จอหน้า-หลัง Min': data.timeFrontBackMin !== undefined ? data.timeFrontBackMin : '',
      'แช่จอหน้า-หลัง Max': data.timeFrontBackMax !== undefined ? data.timeFrontBackMax : '',
      'เวลาแช่จอซีลหน้า-หลัง (ms)': data.timeFrontBack !== undefined ? data.timeFrontBack : '',
      'แช่จอกลาง Min': data.timeMidMin !== undefined ? data.timeMidMin : '',
      'แช่จอกลาง Max': data.timeMidMax !== undefined ? data.timeMidMax : '',
      'เวลาแช่จอซีลกลาง (ms)': data.timeMid !== undefined ? data.timeMid : '',
      'Lot No.': data.lot || 'pass',
      'เปลี่ยนเทปล่อนตามรอบ': data.teflon || 'pass',
      'รอย Seal ถุงน้ำตาล (บน)': data.packSealTop || 'pass',
      'รอย Seal ถุงน้ำตาล (กลาง)': data.packSealMid || 'pass',
      'รอย Seal ถุงน้ำตาล (ล่าง)': data.packSealBot || 'pass',
      'ตำแหน่งรูเข็ม': data.hole || 'pass',
      'หมายเหตุ': data.notes || ''
    };

    var rowValues = headers.map(function(h) {
      return rowObj.hasOwnProperty(h) ? rowObj[h] : '';
    });
    sheet.appendRow(rowValues);
    sheet.getRange(sheet.getLastRow(), 3).setNumberFormat('@').setValue(datetimeBangkok);

    var inspectionResult = checkInspectionResult_(data);
    var teamsResult = null;
    if (inspectionResult.status === 'fail') {
      teamsResult = sendTeamsNotification_(data, inspectionResult);
    }

    return ContentService.createTextOutput(JSON.stringify({
      status: 'ok',
      sheet: targetSheetName,
      id: seqId,
      inspection: inspectionResult.status,
      teams: teamsResult
    })).setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var ss = params.sheetId ? SpreadsheetApp.openById(params.sheetId) : SpreadsheetApp.openById(SHEET_ID);

  if (params.action === 'listQuarterSheets') {
    var names = ss.getSheets().map(function(s) { return s.getName(); });
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheets: names }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var targetName = params.sheetName || SOURCE_SHEET_NAME;
  var sheet = ss.getSheetByName(targetName);
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: targetName, data: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: targetName, data: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var headers = values[0];
  var data = [];
  for (var i = 1; i < values.length; i++) {
    var obj = {};
    for (var j = 0; j < headers.length; j++) {
      obj[headers[j]] = values[i][j];
    }
    data.push(obj);
  }
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: targetName, data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
