export const FILM_ROLL_APPS_SCRIPT = `/**
 * Smart Packing Pro — Film Roll Google Sheet & Google Drive Photo Backend
 * - ไลน์ 1 Kg: บันทึกและดึงประวัติจากชีต "FilmRoll_logs_1Kg"
 * - ไลน์ Demer: บันทึกและดึงประวัติจากชีต "FilmRoll_logs_demer"
 * - อัปโหลดรูปป้าย Tag (Base64) เข้า Google Drive Folder อัตโนมัติ และคืนลิงก์ URL สั้นกลับไปเก็บใน Sheet & Firebase
 *   (แก้ปัญหาโควต้าอ่าน Firebase เต็มเร็วจากการเก็บรูป Base64 ขนาดใหญ่)
 */

var SHEET_ID = '1RZKQqR3hGMA4aRnUrCTrXDkRDo0tOqutdEo1PKnYm-0';
var FOLDER_ID = '1Mrrn2uV3qZ0xhZeDDxd7TSkgfjWwETn2';
var SHEET_1KG = 'FilmRoll_logs_1Kg';
var SHEET_DEMER = 'FilmRoll_logs_demer';
var SHEET_LEGACY = 'FilmRoll_logs';

var FILM_HEADERS = [
  'date', 'เครื่องจักร', 'Operator', 'กะ', 'Duration shift',
  'Supplier', 'เวลาเปลี่ยนม้วนฟิล์ม', 'รูปป้าย Tag', 'id'
];

var SHEET_COLORS = {
  'FilmRoll_logs_1Kg': '#7c3aed',
  'FilmRoll_logs_demer': '#0284c7'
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

function ensureFilmSheet_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    sheet.getRange(1, 1, 1, FILM_HEADERS.length).setValues([FILM_HEADERS]);
    sheet.getRange(1, 1, 1, FILM_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#4c1d95')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    if (SHEET_COLORS[sheetName]) {
      sheet.setTabColor(SHEET_COLORS[sheetName]);
    }
  } else if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, FILM_HEADERS.length).setValues([FILM_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/**
 * เรียกใช้ฟังก์ชันนี้จากหน้า Apps Script Editor เพื่อสร้างทั้ง 2 ชีต (FilmRoll_logs_1Kg และ FilmRoll_logs_demer)
 * และขอสิทธิ์ Google Drive ล่วงหน้าในคลิกเดียว
 */
function createFilmRollSheets() {
  var ss = getSpreadsheet_();
  var created = [];
  if (!ss.getSheetByName(SHEET_1KG)) {
    ensureFilmSheet_(ss, SHEET_1KG);
    created.push(SHEET_1KG);
  }
  if (!ss.getSheetByName(SHEET_DEMER)) {
    ensureFilmSheet_(ss, SHEET_DEMER);
    created.push(SHEET_DEMER);
  }
  // ตรวจสอบสิทธิ์เข้าถึง Google Drive Folder ให้พร้อมใช้งาน
  var folderName = '';
  try {
    folderName = DriveApp.getFolderById(FOLDER_ID).getName();
  } catch (err) {
    folderName = 'ไม่สามารถเข้าถึง Folder ได้: ' + err.toString();
  }
  safeAlert_(
    (created.length > 0
      ? 'สร้างชีตม้วนฟิล์มสำเร็จ: ' + created.join(', ')
      : 'ชีต ' + SHEET_1KG + ' และ ' + SHEET_DEMER + ' มีอยู่ครบแล้ว') +
    ' | Drive Folder: ' + folderName
  );
}

function resolveTargetSheetName_(rec, fallbackSheetName) {
  if (rec && (rec.isDemer === true || rec.line === 'demer' || rec.sheetName === SHEET_DEMER || isDemerMachine_(rec.machine))) {
    return SHEET_DEMER;
  }
  if (rec && (rec.line === '1kg' || rec.sheetName === SHEET_1KG)) {
    return SHEET_1KG;
  }
  if (fallbackSheetName === SHEET_DEMER || fallbackSheetName === SHEET_1KG) {
    return fallbackSheetName;
  }
  return SHEET_1KG;
}

function uploadTagPhotoToDrive_(rawPhoto, machine, recId) {
  var photoStr = String(rawPhoto || '').trim();
  if (!photoStr) return '';
  if (photoStr.indexOf('http://') === 0 || photoStr.indexOf('https://') === 0) {
    return photoStr;
  }
  if (photoStr.indexOf('data:image/') !== 0) {
    return photoStr;
  }
  try {
    var folder = DriveApp.getFolderById(FOLDER_ID);
    var parts = photoStr.split(',');
    if (parts.length < 2) return '';
    var mimeMatch = parts[0].match(/:(.*?);/);
    var contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    var ext = contentType.indexOf('png') !== -1 ? 'png' : 'jpg';
    var decoded = Utilities.base64Decode(parts[1]);
    var safeMachine = String(machine || 'Machine').replace(/[^a-zA-Z0-9ก-๙_-]/g, '_');
    var safeId = String(recId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
    var fileName = 'FilmTag_' + safeMachine + '_' + safeId + '.' + ext;
    var blob = Utilities.newBlob(decoded, contentType, fileName);
    var file = folder.createFile(blob);
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return 'https://drive.google.com/file/d/' + file.getId() + '/view';
  } catch (imgErr) {
    Logger.log('Drive upload error: ' + imgErr.toString());
    return '';
  }
}

function makeFilmSig_(dateStr, machine, shift, operator, supplier, changeTime) {
  return [
    String(dateStr || '').trim(),
    String(machine || '').trim(),
    String(shift || '').trim(),
    String(operator || '').trim(),
    String(supplier || '').trim(),
    String(changeTime || '').trim()
  ].join('|');
}

function getExistingFilmKeys_(sheet) {
  var idMap = {};
  var sigMap = {};
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { idMap: idMap, sigMap: sigMap };

  var lastCol = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0];
  var idIdx = headers.indexOf('id');
  var photoIdx = headers.indexOf('รูปป้าย Tag');

  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    var existingPhoto = (photoIdx >= 0 && r[photoIdx]) ? String(r[photoIdx]).trim() : '';
    if (idIdx >= 0 && r[idIdx]) {
      idMap[String(r[idIdx]).trim()] = existingPhoto || true;
    }
    var dVal = r[0];
    var dStr = (dVal instanceof Date)
      ? Utilities.formatDate(dVal, 'Asia/Bangkok', 'yyyy-MM-dd')
      : String(dVal || '').trim();
    var tVal = r[6];
    var tStr = (tVal instanceof Date)
      ? Utilities.formatDate(tVal, 'Asia/Bangkok', 'HH:mm')
      : String(tVal || '').trim();
    var sig = makeFilmSig_(dStr, r[1], r[3], r[2], r[5], tStr);
    sigMap[sig] = existingPhoto || true;
  }
  return { idMap: idMap, sigMap: sigMap };
}

function buildFilmRowFromHeaders_(headers, rec, tagPhotoUrl) {
  return headers.map(function(h) {
    var key = String(h || '').trim();
    if (key === 'date') return String(rec.filmDate || rec.date || '');
    if (key === 'เครื่องจักร') return String(rec.machine || '');
    if (key === 'Operator') return String(rec.operator || '');
    if (key === 'กะ') return String(rec.shift || 'A');
    if (key === 'Duration shift') return String(rec.shiftType || '8h');
    if (key === 'Supplier') return String(rec.supplier || 'TG');
    if (key === 'เวลาเปลี่ยนม้วนฟิล์ม') return String(rec.changeTime || '');
    if (key === 'รูปป้าย Tag') return String(tagPhotoUrl || '');
    if (key === 'id') return String(rec.id || '');
    return rec[key] !== undefined ? rec[key] : '';
  });
}

function appendUniqueFilmRecords_(sheet, records) {
  var headersRange = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), FILM_HEADERS.length));
  var headers = headersRange.getValues()[0];
  var hasIdCol = headers.indexOf('id') !== -1;
  if (!hasIdCol && headers.length <= 8) {
    sheet.getRange(1, headers.length + 1).setValue('id').setFontWeight('bold');
    headers.push('id');
  }

  var keys = getExistingFilmKeys_(sheet);
  var toAppend = [];
  var results = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (!rec) continue;
    var recId = String(rec.id || '').trim();
    var dateVal = String(rec.filmDate || rec.date || '').trim();
    var sig = makeFilmSig_(dateVal, rec.machine, rec.shift, rec.operator, rec.supplier, rec.changeTime);

    var existingHit = (recId && keys.idMap[recId]) || keys.sigMap[sig];
    if (existingHit) {
      var existingUrl = typeof existingHit === 'string' && existingHit.indexOf('http') === 0 ? existingHit : '';
      if (!existingUrl && rec.tagPhoto && String(rec.tagPhoto).indexOf('data:image/') === 0) {
        existingUrl = uploadTagPhotoToDrive_(rec.tagPhoto, rec.machine, recId);
      }
      results.push({ id: recId, sheet: sheet.getName(), fileUrl: existingUrl, duplicate: true });
      continue;
    }

    var fileUrl = uploadTagPhotoToDrive_(rec.tagPhoto, rec.machine, recId);
    var row = buildFilmRowFromHeaders_(headers, rec, fileUrl);
    toAppend.push(row);

    if (recId) keys.idMap[recId] = fileUrl || true;
    keys.sigMap[sig] = fileUrl || true;
    results.push({ id: recId, sheet: sheet.getName(), fileUrl: fileUrl, duplicate: false });
  }

  if (toAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, toAppend.length, headers.length).setValues(toAppend);
    sheet.getRange(startRow, 1, toAppend.length, 1).setNumberFormat('@');
    var timeIdx = headers.indexOf('เวลาเปลี่ยนม้วนฟิล์ม');
    if (timeIdx >= 0) {
      sheet.getRange(startRow, timeIdx + 1, toAppend.length, 1).setNumberFormat('@');
    }
  }

  return { added: toAppend.length, results: results };
}

function parsePayload_(e) {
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

function handleSave_(payload) {
  var ss = getSpreadsheet_(payload.sheetId);

  if (payload.action === 'saveBatch' && Array.isArray(payload.records)) {
    var grouped = {};
    for (var i = 0; i < payload.records.length; i++) {
      var rec = payload.records[i];
      var target = resolveTargetSheetName_(rec, payload.sheetName);
      if (!grouped[target]) grouped[target] = [];
      grouped[target].push(rec);
    }
    var totalAdded = 0;
    var allResults = [];
    var bySheet = {};
    for (var name in grouped) {
      var sheet = ensureFilmSheet_(ss, name);
      var res = appendUniqueFilmRecords_(sheet, grouped[name]);
      totalAdded += res.added;
      bySheet[name] = res.added;
      allResults = allResults.concat(res.results);
    }
    return { status: 'ok', success: true, added: totalAdded, bySheet: bySheet, results: allResults };
  }

  var targetName = resolveTargetSheetName_(payload, payload.sheetName);
  var targetSheet = ensureFilmSheet_(ss, targetName);
  var single = appendUniqueFilmRecords_(targetSheet, [payload]);
  var firstRes = single.results[0] || { fileUrl: '' };
  return {
    status: 'ok',
    success: true,
    sheet: targetName,
    added: single.added,
    fileUrl: firstRes.fileUrl || ''
  };
}

function doPost(e) {
  try {
    var payload = parsePayload_(e);
    return jsonOut_(handleSave_(payload));
  } catch (err) {
    return jsonOut_({ status: 'error', success: false, error: err.toString() });
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (params.action === 'saveRecord') {
      return jsonOut_(handleSave_(params));
    }

    var ss = getSpreadsheet_(params.sheetId);
    var sheetName = params.sheetName || SHEET_1KG;
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    var rows = sheet.getDataRange().getValues();
    if (rows.length <= 1) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    var headers = rows[0];
    var result = [];
    for (var i = 1; i < rows.length; i++) {
      var row = rows[i];
      var obj = {};
      for (var j = 0; j < headers.length; j++) {
        obj[headers[j]] = row[j];
      }
      result.push(obj);
    }

    return jsonOut_({ status: 'ok', sheet: sheetName, data: result });
  } catch (err) {
    return jsonOut_({ status: 'error', error: err.toString() });
  }
}
`;
