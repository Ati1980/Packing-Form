export const TPM_QUARTERLY_APPS_SCRIPT = `/**
 * Smart Packing Pro — TPM_Logs Quarterly Archive & Auto-Router
 * แยกชีต 4 ไตรมาส/ปี: Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec ของทุกปี
 * ชื่อชีตมาตรฐาน: TPM_Logs_YYYY_Jan-Mar, TPM_Logs_YYYY_Apr-Jun, TPM_Logs_YYYY_Jul-Sep, TPM_Logs_YYYY_Oct-Dec
 */

var SOURCE_SHEET_NAME = 'TPM_Logs';
var QUARTERS = ['Jan-Mar', 'Apr-Jun', 'Jul-Sep', 'Oct-Dec'];
var QUARTER_COLORS = {
  'Jan-Mar': '#2563eb',
  'Apr-Jun': '#059669',
  'Jul-Sep': '#d97706',
  'Oct-Dec': '#7c3aed'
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

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('📦 TPM Quarterly Archive')
    .addItem('1. สร้างชีต 4 ไตรมาสของปีปัจจุบัน', 'createCurrentYearQuarterlySheets')
    .addItem('2. สร้างชีต 4 ไตรมาสของปีถัดไป', 'createNextYearQuarterlySheets')
    .addSeparator()
    .addItem('3. ย้ายข้อมูล TPM_Logs แยกชีตไตรมาส (Archive)', 'archiveTPMLogsQuarterly')
    .addItem('4. ตั้งเวลาอัตโนมัติ (รันทุกไตรมาส)', 'setupQuarterlyTriggers')
    .addToUi();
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

function ensureQuarterSheet_(ss, sheetName, headers, quarterLabel) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight('bold')
      .setBackground('#1e293b')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    if (quarterLabel && QUARTER_COLORS[quarterLabel]) {
      sheet.setTabColor(QUARTER_COLORS[quarterLabel]);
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

function ensureCurrentQuarterSheet(ssOpt) {
  var ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  var now = new Date();
  var year = now.getFullYear();
  var qLabel = getQuarterLabel_(now.getMonth());
  var targetName = getQuarterSheetName_(year, qLabel);
  var existed = Boolean(ss.getSheetByName(targetName));
  var headers = getSourceHeaders_(ss);
  ensureQuarterSheet_(ss, targetName, headers, qLabel);
  return { sheetName: targetName, created: !existed };
}

function createQuarterlySheetsForYear(year, ssOpt) {
  var ss = ssOpt || SpreadsheetApp.getActiveSpreadsheet();
  var headers = getSourceHeaders_(ss);
  var created = [];
  for (var i = 0; i < QUARTERS.length; i++) {
    var q = QUARTERS[i];
    var name = getQuarterSheetName_(year, q);
    if (!ss.getSheetByName(name)) {
      ensureQuarterSheet_(ss, name, headers, q);
      created.push(name);
    }
  }
  return created;
}

function createCurrentYearQuarterlySheets() {
  var year = new Date().getFullYear();
  var created = createQuarterlySheetsForYear(year);
  SpreadsheetApp.getUi().alert(
    created.length > 0
      ? 'สร้างชีตไตรมาสปี ' + year + ' สำเร็จ:\\n' + created.join('\\n')
      : 'ชีตทั้ง 4 ไตรมาสของปี ' + year + ' มีอยู่ครบแล้ว'
  );
}

function createNextYearQuarterlySheets() {
  var year = new Date().getFullYear() + 1;
  var created = createQuarterlySheetsForYear(year);
  SpreadsheetApp.getUi().alert(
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

/**
 * ย้ายข้อมูลจาก TPM_Logs ไปยังชีตแยกไตรมาส (Jan-Mar, Apr-Jun, Jul-Sep, Oct-Dec) ของทุกปี
 * สร้างชีตเฉพาะไตรมาสที่มีข้อมูลและไตรมาสปัจจุบันโดยอัตโนมัติ
 */
function archiveTPMLogsQuarterly(keepCurrentQuarter) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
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
  var dtIdx = headers.indexOf('วันที่/เวลา');
  if (dtIdx < 0) dtIdx = 2;

  var now = new Date();
  var currentQuarterName = getQuarterSheetName_(now.getFullYear(), getQuarterLabel_(now.getMonth()));

  var buckets = {};
  var keepRows = [];

  for (var r = 1; r < allValues.length; r++) {
    var row = allValues[r];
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
    var qLabel = targetName.split('_').pop();
    var targetSheet = ensureQuarterSheet_(ss, targetName, headers, qLabel);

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

  // ล้างข้อมูลที่ย้ายแล้วออกจาก TPM_Logs
  if (lastRow > 1) {
    src.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    if (keepRows.length > 0) {
      src.getRange(2, 1, keepRows.length, lastCol).setValues(keepRows);
    }
  }

  return { moved: movedCount, sheets: sheetNames };
}

/**
 * ตั้ง Trigger อัตโนมัติ (ทำงานหลังเที่ยงคืนทุกวัน)
 * ทันทีที่เข้าวันที่ 1/1, 1/4, 1/7, 1/10 ของทุกปี จะสร้างชีตไตรมาสใหม่ให้ทันทีและ Archive ข้อมูลเก่าให้อัตโนมัติ
 */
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

function doPost(e) {
  try {
    var raw = e.postData && e.postData.contents ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var ss = data.sheetId ? SpreadsheetApp.openById(data.sheetId) : SpreadsheetApp.getActiveSpreadsheet();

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
      ensureQuarterSheet_(ss, qSheetName, qHeaders, qNameLabel);
      return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: qSheetName, created: !existed }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var dt = parseRowDate_(data.id, data.reportDate || data.datetime) || new Date();
    var year = dt.getFullYear();
    var qLabel = getQuarterLabel_(dt.getMonth());
    var targetSheetName = data.quarterSheetName || getQuarterSheetName_(year, qLabel);

    var headers = getSourceHeaders_(ss);
    var sheet = ensureQuarterSheet_(ss, targetSheetName, headers, qLabel);

    var seqId = data.id || (Date.now() + '-' + Math.random().toString(36).slice(2, 7));
    var rowObj = {
      'ลำดับ': seqId,
      'เครื่องบรรจุ': data.machine || '',
      'วันที่/เวลา': data.datetime ? new Date(data.datetime) : new Date(),
      'กะ': data.shift || 'A',
      'ผู้ตรวจสอบ': data.operator || '',
      'Speed (bag/min)': data.speed !== undefined ? data.speed : '',
      'Min อุณหภูมิซีลบน (°C)': data.tempFrontMin !== undefined ? data.tempFrontMin : '',
      'Max อุณหภูมิซีลบน (°C)': data.tempFrontMax !== undefined ? data.tempFrontMax : '',
      'Temp บน': data.tempFront !== undefined ? data.tempFront : '',
      'Min อุณหภูมิซีลล่าง (°C)': data.tempBackMin !== undefined ? data.tempBackMin : '',
      'Max อุณหภูมิซีลล่าง (°C)': data.tempBackMax !== undefined ? data.tempBackMax : '',
      'Temp ล่าง': data.tempBack !== undefined ? data.tempBack : '',
      'Temp หน้า Min': data.tempFrontMin !== undefined ? data.tempFrontMin : '',
      'Temp หน้า Max': data.tempFrontMax !== undefined ? data.tempFrontMax : '',
      'อุณหภูมิซีลหน้า (°C)': data.tempFront !== undefined ? data.tempFront : '',
      'Temp หลัง Min': data.tempBackMin !== undefined ? data.tempBackMin : '',
      'Temp หลัง Max': data.tempBackMax !== undefined ? data.tempBackMax : '',
      'อุณหภูมิซีลหลัง (°C)': data.tempBack !== undefined ? data.tempBack : '',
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

    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheet: targetSheetName, id: seqId }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'error', message: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  var params = (e && e.parameter) ? e.parameter : {};
  var ss = params.sheetId ? SpreadsheetApp.openById(params.sheetId) : SpreadsheetApp.getActiveSpreadsheet();

  if (params.action === 'listQuarterSheets') {
    var names = ss.getSheets().map(function(s) { return s.getName(); });
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', sheets: names }))
      .setMimeType(ContentService.MimeType.JSON);
  }

  var targetName = params.sheetName || SOURCE_SHEET_NAME;
  var sheet = ss.getSheetByName(targetName);
  if (!sheet) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', data: [] }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var values = sheet.getDataRange().getValues();
  if (values.length <= 1) {
    return ContentService.createTextOutput(JSON.stringify({ status: 'ok', data: [] }))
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
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok', data: data }))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
