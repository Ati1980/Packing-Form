export const FILM_ROLL_APPS_SCRIPT = `/**
 * Smart Packing Pro — Film Roll Google Sheet & Google Drive Photo Backend (v2)
 * - ไลน์ 1 Kg: บันทึกและดึงประวัติจากชีต "FilmRoll_logs_1Kg"
 * - ไลน์ Demer: บันทึกและดึงประวัติจากชีต "FilmRoll_logs_demer"
 * - อัปโหลดรูปป้าย Tag (Base64) เข้า Google Drive Folder อัตโนมัติ
 * - เขียนทั้งคอลัมน์ "รูปป้าย Tag" (=IMAGE แสดงรูปในชีต) และคอลัมน์ "Link" (ลิงก์ Google Drive)
 * - รองรับดึงรูปตรงจาก Google Drive (?action=getDriveImage&fileId=...) เพื่อให้แอปแสดงรูปได้ 100%
 * - มีฟังก์ชัน syncDriveLinksToSheets() สำหรับจับคู่รูปเก่าใน Google Drive มาเติมลิงก์ให้แถวที่ยังว่าง
 */

var SHEET_ID = '1RZKQqR3hGMA4aRnUrCTrXDkRDo0tOqutdEo1PKnYm-0';
var FOLDER_ID = '1Mrrn2uV3qZ0xhZeDDxd7TSkgfjWwETn2';
var SHEET_1KG = 'FilmRoll_logs_1Kg';
var SHEET_DEMER = 'FilmRoll_logs_demer';
var SHEET_LEGACY = 'FilmRoll_logs';

var FILM_HEADERS = [
  'date', 'เครื่องจักร', 'Operator', 'กะ', 'Duration shift',
  'Supplier', 'เวลาเปลี่ยนม้วนฟิล์ม', 'รูปป้าย Tag', 'Link', 'id'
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

function extractDriveId_(val) {
  var s = String(val || '').trim();
  if (!s) return '';
  var m1 = s.match(/\\/file\\/d\\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  var m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  var m3 = s.match(/googleusercontent\\.com\\/d\\/([a-zA-Z0-9_-]+)/);
  if (m3) return m3[1];
  return '';
}

function buildDriveViewUrl_(fileId) {
  return fileId ? ('https://drive.google.com/file/d/' + fileId + '/view') : '';
}

function buildDriveThumbUrl_(fileId) {
  return fileId ? ('https://drive.google.com/thumbnail?id=' + fileId + '&sz=w400') : '';
}

function buildSheetImageFormula_(fileId, fallbackUrl) {
  if (fileId) {
    return '=IMAGE("' + buildDriveThumbUrl_(fileId) + '")';
  }
  if (fallbackUrl && String(fallbackUrl).indexOf('http') === 0) {
    return '=IMAGE("' + String(fallbackUrl).replace(/"/g, '') + '")';
  }
  return '';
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
    return sheet;
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, FILM_HEADERS.length).setValues([FILM_HEADERS]);
    sheet.getRange(1, 1, 1, FILM_HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#4c1d95')
      .setFontColor('#ffffff');
    sheet.setFrozenRows(1);
    return sheet;
  }

  ensureRequiredColumns_(sheet);
  return sheet;
}

function ensureRequiredColumns_(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var headers = [];
  for (var i = 0; i < rawHeaders.length; i++) {
    headers.push(String(rawHeaders[i] || '').trim());
  }

  var required = ['รูปป้าย Tag', 'Link', 'id'];
  for (var r = 0; r < required.length; r++) {
    var colName = required[r];
    if (headers.indexOf(colName) === -1) {
      var targetColIdx = headers.indexOf('');
      if (targetColIdx === -1) {
        targetColIdx = headers.length;
        headers.push(colName);
      } else {
        headers[targetColIdx] = colName;
      }
      var cell = sheet.getRange(1, targetColIdx + 1);
      cell.setValue(colName).setFontWeight('bold');
    }
  }
  return headers;
}

/**
 * เรียกใช้ฟังก์ชันนี้จากหน้า Apps Script Editor เพื่อ:
 * 1) สร้างชีต FilmRoll_logs_1Kg และ FilmRoll_logs_demer พร้อมคอลัมน์ Link + id
 * 2) ขออนุญาตสิทธิ์ Google Drive Folder ล่วงหน้า
 * 3) จับคู่ไฟล์รูปใน Google Drive มาเติมลงคอลัมน์ รูปป้าย Tag และ Link ให้แถวที่ยังว่าง
 */
function createFilmRollSheets() {
  var ss = getSpreadsheet_();
  ensureFilmSheet_(ss, SHEET_1KG);
  ensureFilmSheet_(ss, SHEET_DEMER);

  var folderName = '';
  try {
    folderName = DriveApp.getFolderById(FOLDER_ID).getName();
  } catch (err) {
    folderName = 'ไม่สามารถเข้าถึง Folder ได้: ' + err.toString();
  }

  var filledCount = syncDriveLinksToSheetsInternal_(ss);
  safeAlert_(
    'พร้อมใช้งานทั้ง 2 ชีต (' + SHEET_1KG + ', ' + SHEET_DEMER + ') พร้อมคอลัมน์ Link แล้ว' +
    ' | Drive Folder: ' + folderName +
    ' | เติมลิงก์รูปจาก Drive ให้แถวเก่า: ' + filledCount + ' แถว'
  );
}

/**
 * สแกนไฟล์รูปใน Google Drive Folder แล้วเติมคอลัมน์ รูปป้าย Tag (=IMAGE) และ Link ให้แถวที่ยังไม่มีลิงก์
 */
function syncDriveLinksToSheets() {
  var ss = getSpreadsheet_();
  var filledCount = syncDriveLinksToSheetsInternal_(ss);
  safeAlert_('จับคู่รูปจาก Google Drive และเติมคอลัมน์ Link สำเร็จ: ' + filledCount + ' แถว');
}

function normalizeMachineKey_(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9ก-๙]+/g, '');
}

function normalizeDateKey_(val) {
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'Asia/Bangkok', 'dd/MM/yyyy');
  }
  var s = String(val || '').trim();
  var iso = s.match(/^(\\d{4})-(\\d{2})-(\\d{2})/);
  if (iso) {
    var y = parseInt(iso[1], 10);
    if (y > 2400) y -= 543;
    return iso[3] + '/' + iso[2] + '/' + y;
  }
  var dmy = s.match(/^(\\d{1,2})\\/(\\d{1,2})\\/(\\d{4})/);
  if (dmy) {
    var y2 = parseInt(dmy[3], 10);
    if (y2 > 2400) y2 -= 543;
    var dd = ('0' + parseInt(dmy[1], 10)).slice(-2);
    var mm = ('0' + parseInt(dmy[2], 10)).slice(-2);
    return dd + '/' + mm + '/' + y2;
  }
  return s;
}

function parseTimeToMinutes_(val) {
  if (val instanceof Date) {
    var hm = Utilities.formatDate(val, 'Asia/Bangkok', 'HH:mm').split(':');
    return parseInt(hm[0], 10) * 60 + parseInt(hm[1], 10);
  }
  var m = String(val || '').trim().match(/(\\d{1,2}):(\\d{2})/);
  if (!m) return -1;
  return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
}

function listDriveTagFiles_() {
  var items = [];
  try {
    var folder = DriveApp.getFolderById(FOLDER_ID);
    var files = folder.getFiles();
    while (files.hasNext()) {
      var f = files.next();
      var mime = String(f.getMimeType() || '');
      if (mime.indexOf('image/') !== 0) continue;
      var created = f.getDateCreated();
      items.push({
        id: f.getId(),
        name: String(f.getName() || ''),
        normName: normalizeMachineKey_(f.getName()),
        dateStr: Utilities.formatDate(created, 'Asia/Bangkok', 'dd/MM/yyyy'),
        timeMin: parseTimeToMinutes_(created),
        createdMs: created.getTime(),
        file: f
      });
    }
  } catch (err) {
    Logger.log('listDriveTagFiles_ error: ' + err.toString());
  }
  return items;
}

function ensureFilePublicView_(file) {
  try {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (e1) {
    try {
      file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (e2) {
      Logger.log('setSharing skipped: ' + e2.toString());
    }
  }
}

function syncDriveLinksToSheetsInternal_(ss) {
  var sheetNames = [SHEET_1KG, SHEET_DEMER];
  var driveFiles = null;
  var totalFilled = 0;

  for (var sIdx = 0; sIdx < sheetNames.length; sIdx++) {
    var sheet = ss.getSheetByName(sheetNames[sIdx]);
    if (!sheet || sheet.getLastRow() <= 1) continue;

    var headers = ensureRequiredColumns_(sheet);
    var lastRow = sheet.getLastRow();
    var lastCol = headers.length;
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var formulas = sheet.getRange(1, 1, lastRow, lastCol).getFormulas();

    var photoIdx = headers.indexOf('รูปป้าย Tag');
    var linkIdx = headers.indexOf('Link');
    var idIdx = headers.indexOf('id');
    var dateIdx = headers.indexOf('date');
    var machineIdx = headers.indexOf('เครื่องจักร');
    var timeIdx = headers.indexOf('เวลาเปลี่ยนม้วนฟิล์ม');

    var usedFileIds = {};
    for (var k = 1; k < values.length; k++) {
      var existingId =
        extractDriveId_(linkIdx >= 0 ? values[k][linkIdx] : '') ||
        extractDriveId_(photoIdx >= 0 ? (formulas[k][photoIdx] || values[k][photoIdx]) : '');
      if (existingId) usedFileIds[existingId] = true;
    }

    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      var fRow = formulas[i];
      var currentLink = linkIdx >= 0 ? String(row[linkIdx] || '').trim() : '';
      var currentPhotoVal = photoIdx >= 0 ? String(fRow[photoIdx] || row[photoIdx] || '').trim() : '';
      var existingFileId = extractDriveId_(currentLink) || extractDriveId_(currentPhotoVal);

      // กรณีมีลิงก์อยู่ในคอลัมน์ รูปป้าย Tag อยู่แล้ว แต่คอลัมน์ Link ยังว่าง -> คัดลอกมาเติมให้ครบทั้ง 2 คอลัมน์
      if (existingFileId) {
        var viewUrl0 = buildDriveViewUrl_(existingFileId);
        if (linkIdx >= 0 && !currentLink) {
          sheet.getRange(i + 1, linkIdx + 1).setValue(viewUrl0);
          totalFilled++;
        }
        if (photoIdx >= 0 && currentPhotoVal.indexOf('=IMAGE(') !== 0) {
          sheet.getRange(i + 1, photoIdx + 1).setFormula(buildSheetImageFormula_(existingFileId, viewUrl0));
          sheet.setRowHeight(i + 1, 60);
        }
        continue;
      }

      // กรณีทั้งคอลัมน์ รูปป้าย Tag และ Link ยังว่าง -> ค้นหาไฟล์จาก Google Drive Folder
      if (driveFiles === null) {
        driveFiles = listDriveTagFiles_();
      }
      if (!driveFiles || driveFiles.length === 0) continue;

      var rowRecId = idIdx >= 0 ? String(row[idIdx] || '').trim() : '';
      var rowMachineKey = machineIdx >= 0 ? normalizeMachineKey_(row[machineIdx]) : '';
      var rowDateStr = dateIdx >= 0 ? normalizeDateKey_(row[dateIdx]) : '';
      var rowTimeMin = timeIdx >= 0 ? parseTimeToMinutes_(row[timeIdx]) : -1;

      var matched = null;

      // 1) จับคู่จาก id ในชื่อไฟล์ก่อน (แม่นยำ 100%)
      if (rowRecId) {
        for (var d1 = 0; d1 < driveFiles.length; d1++) {
          if (usedFileIds[driveFiles[d1].id]) continue;
          if (driveFiles[d1].name.indexOf(rowRecId) !== -1) {
            matched = driveFiles[d1];
            break;
          }
        }
      }

      // 2) จับคู่จากชื่อเครื่อง + วันที่สร้างไฟล์ + เวลาใกล้เคียงที่สุด
      if (!matched && rowMachineKey) {
        var bestScore = 999999;
        for (var d2 = 0; d2 < driveFiles.length; d2++) {
          var cand = driveFiles[d2];
          if (usedFileIds[cand.id]) continue;
          if (cand.normName.indexOf(rowMachineKey) === -1) continue;
          if (rowDateStr && cand.dateStr !== rowDateStr) continue;
          var diffMin = (rowTimeMin >= 0 && cand.timeMin >= 0) ? Math.abs(cand.timeMin - rowTimeMin) : 30;
          if (diffMin <= 180 && diffMin < bestScore) {
            bestScore = diffMin;
            matched = cand;
          }
        }
      }

      if (matched) {
        usedFileIds[matched.id] = true;
        ensureFilePublicView_(matched.file);
        var viewUrl = buildDriveViewUrl_(matched.id);
        if (photoIdx >= 0) {
          sheet.getRange(i + 1, photoIdx + 1).setFormula(buildSheetImageFormula_(matched.id, viewUrl));
          sheet.setRowHeight(i + 1, 60);
        }
        if (linkIdx >= 0) {
          sheet.getRange(i + 1, linkIdx + 1).setValue(viewUrl);
        }
        totalFilled++;
      }
    }
  }

  return totalFilled;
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
  if (!photoStr) return { fileId: '', viewUrl: '', error: '' };

  var existingId = extractDriveId_(photoStr);
  if (existingId) {
    return { fileId: existingId, viewUrl: buildDriveViewUrl_(existingId), error: '' };
  }
  if (photoStr.indexOf('http://') === 0 || photoStr.indexOf('https://') === 0) {
    return { fileId: '', viewUrl: photoStr, error: '' };
  }
  if (photoStr.indexOf('data:image/') !== 0) {
    return { fileId: '', viewUrl: '', error: '' };
  }

  try {
    var folder = DriveApp.getFolderById(FOLDER_ID);
    var parts = photoStr.split(',');
    if (parts.length < 2) return { fileId: '', viewUrl: '', error: 'Invalid base64 image' };
    var mimeMatch = parts[0].match(/:(.*?);/);
    var contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    var ext = contentType.indexOf('png') !== -1 ? 'png' : 'jpg';
    var decoded = Utilities.base64Decode(parts[1]);
    var safeMachine = String(machine || 'Machine').replace(/[^a-zA-Z0-9ก-๙_-]/g, '_');
    var safeId = String(recId || Date.now()).replace(/[^a-zA-Z0-9_-]/g, '');
    var fileName = 'FilmTag_' + safeMachine + '_' + safeId + '.' + ext;
    var blob = Utilities.newBlob(decoded, contentType, fileName);
    var file = folder.createFile(blob);
    var fileId = file.getId();

    // ตั้งค่าแชร์แยก try/catch เพื่อไม่ให้ error จากนโยบายโดเมนทำให้ลิงก์หาย
    ensureFilePublicView_(file);

    return {
      fileId: fileId,
      viewUrl: buildDriveViewUrl_(fileId),
      error: ''
    };
  } catch (imgErr) {
    Logger.log('Drive upload error: ' + imgErr.toString());
    return { fileId: '', viewUrl: '', error: imgErr.toString() };
  }
}

function makeFilmSig_(dateStr, machine, shift, operator, supplier, changeTime) {
  return [
    normalizeDateKey_(dateStr),
    String(machine || '').trim(),
    String(shift || '').trim(),
    String(operator || '').trim(),
    String(supplier || '').trim(),
    String(changeTime || '').trim()
  ].join('|');
}

function getExistingFilmKeys_(sheet, headers) {
  var idMap = {};
  var sigMap = {};
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return { idMap: idMap, sigMap: sigMap };

  var lastCol = headers.length;
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var formulas = sheet.getRange(1, 1, lastRow, lastCol).getFormulas();
  var idIdx = headers.indexOf('id');
  var photoIdx = headers.indexOf('รูปป้าย Tag');
  var linkIdx = headers.indexOf('Link');

  for (var i = 1; i < values.length; i++) {
    var r = values[i];
    var f = formulas[i];
    var existingLink = linkIdx >= 0 ? String(r[linkIdx] || '').trim() : '';
    var existingPhoto = photoIdx >= 0 ? String(f[photoIdx] || r[photoIdx] || '').trim() : '';
    var existingDriveId = extractDriveId_(existingLink) || extractDriveId_(existingPhoto);
    var existingUrl = existingDriveId ? buildDriveViewUrl_(existingDriveId) : existingLink;

    var info = { rowNumber: i + 1, fileUrl: existingUrl, fileId: existingDriveId };
    if (idIdx >= 0 && r[idIdx]) {
      idMap[String(r[idIdx]).trim()] = info;
    }
    var dVal = r[0];
    var dStr = (dVal instanceof Date)
      ? Utilities.formatDate(dVal, 'Asia/Bangkok', 'dd/MM/yyyy')
      : String(dVal || '').trim();
    var tVal = r[6];
    var tStr = (tVal instanceof Date)
      ? Utilities.formatDate(tVal, 'Asia/Bangkok', 'HH:mm')
      : String(tVal || '').trim();
    var sig = makeFilmSig_(dStr, r[1], r[3], r[2], r[5], tStr);
    sigMap[sig] = info;
  }
  return { idMap: idMap, sigMap: sigMap };
}

function buildFilmRowFromHeaders_(headers, rec, uploaded) {
  var fileId = uploaded && uploaded.fileId ? uploaded.fileId : extractDriveId_(uploaded && uploaded.viewUrl);
  var viewUrl = uploaded && uploaded.viewUrl ? uploaded.viewUrl : buildDriveViewUrl_(fileId);
  var imgFormula = buildSheetImageFormula_(fileId, viewUrl);

  return headers.map(function(h) {
    var key = String(h || '').trim();
    if (key === 'date') return String(rec.filmDate || rec.date || '');
    if (key === 'เครื่องจักร') return String(rec.machine || '');
    if (key === 'Operator') return String(rec.operator || '');
    if (key === 'กะ') return String(rec.shift || 'A');
    if (key === 'Duration shift') return String(rec.shiftType || '8h');
    if (key === 'Supplier') return String(rec.supplier || 'TG');
    if (key === 'เวลาเปลี่ยนม้วนฟิล์ม') return String(rec.changeTime || '');
    if (key === 'รูปป้าย Tag') return imgFormula || viewUrl || '';
    if (key === 'Link') return viewUrl || '';
    if (key === 'id') return String(rec.id || '');
    return rec[key] !== undefined ? rec[key] : '';
  });
}

function appendUniqueFilmRecords_(sheet, records) {
  var headers = ensureRequiredColumns_(sheet);
  var photoIdx = headers.indexOf('รูปป้าย Tag');
  var linkIdx = headers.indexOf('Link');
  var idIdx = headers.indexOf('id');

  var keys = getExistingFilmKeys_(sheet, headers);
  var toAppend = [];
  var hasPhotoFlags = [];
  var results = [];

  for (var i = 0; i < records.length; i++) {
    var rec = records[i];
    if (!rec) continue;
    var recId = String(rec.id || '').trim();
    var dateVal = String(rec.filmDate || rec.date || '').trim();
    var sig = makeFilmSig_(dateVal, rec.machine, rec.shift, rec.operator, rec.supplier, rec.changeTime);

    var existingHit = (recId && keys.idMap[recId]) || keys.sigMap[sig];
    if (existingHit) {
      var existingUrl = existingHit.fileUrl || '';
      var existingFileId = existingHit.fileId || extractDriveId_(existingUrl);
      var photoErr = '';

      // หากแถวเก่าในชีตยังไม่มีรูป/ลิงก์ และมีรูปส่งเข้ามาใหม่ -> อัปโหลดเข้า Drive แล้วอัปเดตเติมแถวเดิมทันที
      if (!existingUrl && rec.tagPhoto) {
        var uploadedExisting = uploadTagPhotoToDrive_(rec.tagPhoto, rec.machine, recId);
        existingUrl = uploadedExisting.viewUrl || '';
        existingFileId = uploadedExisting.fileId || extractDriveId_(existingUrl);
        photoErr = uploadedExisting.error || '';
        if (existingUrl && existingHit.rowNumber) {
          if (photoIdx >= 0) {
            sheet.getRange(existingHit.rowNumber, photoIdx + 1).setFormula(buildSheetImageFormula_(existingFileId, existingUrl));
            sheet.setRowHeight(existingHit.rowNumber, 60);
          }
          if (linkIdx >= 0) {
            sheet.getRange(existingHit.rowNumber, linkIdx + 1).setValue(existingUrl);
          }
          if (idIdx >= 0 && recId) {
            var curIdVal = String(sheet.getRange(existingHit.rowNumber, idIdx + 1).getValue() || '').trim();
            if (!curIdVal) sheet.getRange(existingHit.rowNumber, idIdx + 1).setValue(recId);
          }
          existingHit.fileUrl = existingUrl;
          existingHit.fileId = existingFileId;
        }
      }
      results.push({
        id: recId,
        sheet: sheet.getName(),
        fileUrl: existingUrl,
        fileId: existingFileId,
        photoError: photoErr,
        duplicate: true
      });
      continue;
    }

    var uploaded = uploadTagPhotoToDrive_(rec.tagPhoto, rec.machine, recId);
    var row = buildFilmRowFromHeaders_(headers, rec, uploaded);
    toAppend.push(row);
    hasPhotoFlags.push(Boolean(uploaded.fileId || uploaded.viewUrl));

    var newInfo = { rowNumber: sheet.getLastRow() + toAppend.length, fileUrl: uploaded.viewUrl || '', fileId: uploaded.fileId || '' };
    if (recId) keys.idMap[recId] = newInfo;
    keys.sigMap[sig] = newInfo;
    results.push({
      id: recId,
      sheet: sheet.getName(),
      fileUrl: uploaded.viewUrl || '',
      fileId: uploaded.fileId || '',
      photoError: uploaded.error || '',
      duplicate: false
    });
  }

  if (toAppend.length > 0) {
    var startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, toAppend.length, headers.length).setValues(toAppend);
    sheet.getRange(startRow, 1, toAppend.length, 1).setNumberFormat('@');
    var timeIdx = headers.indexOf('เวลาเปลี่ยนม้วนฟิล์ม');
    if (timeIdx >= 0) {
      sheet.getRange(startRow, timeIdx + 1, toAppend.length, 1).setNumberFormat('@');
    }
    for (var rIdx = 0; rIdx < hasPhotoFlags.length; rIdx++) {
      if (hasPhotoFlags[rIdx]) {
        sheet.setRowHeight(startRow + rIdx, 60);
      }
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
  var firstRes = single.results[0] || { fileUrl: '', fileId: '', photoError: '' };
  return {
    status: 'ok',
    success: true,
    sheet: targetName,
    added: single.added,
    fileUrl: firstRes.fileUrl || '',
    fileId: firstRes.fileId || '',
    photoError: firstRes.photoError || ''
  };
}

function handleGetDriveImage_(fileId) {
  var cleanId = String(fileId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleanId) {
    return { status: 'error', error: 'Missing fileId' };
  }
  try {
    var file = DriveApp.getFileById(cleanId);
    ensureFilePublicView_(file);
    var blob = file.getBlob();
    var mime = blob.getContentType() || 'image/jpeg';
    if (mime.indexOf('image/') !== 0) {
      return { status: 'error', error: 'File is not an image' };
    }
    var b64 = Utilities.base64Encode(blob.getBytes());
    return {
      status: 'ok',
      fileId: cleanId,
      viewUrl: buildDriveViewUrl_(cleanId),
      dataUrl: 'data:' + mime + ';base64,' + b64
    };
  } catch (err) {
    return { status: 'error', error: err.toString() };
  }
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
    if (params.action === 'getDriveImage') {
      return jsonOut_(handleGetDriveImage_(params.fileId));
    }
    if (params.action === 'syncDriveLinks') {
      var ssSync = getSpreadsheet_(params.sheetId);
      var filled = syncDriveLinksToSheetsInternal_(ssSync);
      return jsonOut_({ status: 'ok', filled: filled });
    }

    var ss = getSpreadsheet_(params.sheetId);
    var sheetName = params.sheetName || SHEET_1KG;
    var sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    // ถ้ามีแถวไหนยังไม่มี Link ให้ลองจับคู่จาก Google Drive Folder ให้อัตโนมัติ
    if (params.autoSyncDrive !== '0') {
      try {
        syncDriveLinksToSheetsInternal_(ss);
      } catch (syncErr) {
        Logger.log('autoSyncDrive warning: ' + syncErr.toString());
      }
    }

    var range = sheet.getDataRange();
    var rows = range.getValues();
    var formulas = range.getFormulas();
    if (rows.length <= 1) {
      return jsonOut_({ status: 'ok', sheet: sheetName, data: [] });
    }

    var headers = rows[0];
    var result = [];
    for (var i = 1; i < rows.length; i++) {
      var row = rows[i];
      var fRow = formulas[i];
      var obj = {};
      var detectedDriveId = '';
      for (var j = 0; j < headers.length; j++) {
        var hKey = String(headers[j] || '').trim();
        if (!hKey) continue;
        var val = row[j];
        var fVal = fRow[j];
        if ((hKey === 'รูปป้าย Tag' || hKey === 'Link') && (fVal || val)) {
          var fid = extractDriveId_(fVal) || extractDriveId_(val);
          if (fid) detectedDriveId = fid;
          obj[hKey] = fid ? buildDriveViewUrl_(fid) : (val || fVal || '');
        } else {
          obj[hKey] = val;
        }
      }
      if (detectedDriveId) {
        var cleanUrl = buildDriveViewUrl_(detectedDriveId);
        if (!obj['Link']) obj['Link'] = cleanUrl;
        if (!obj['รูปป้าย Tag']) obj['รูปป้าย Tag'] = cleanUrl;
      }
      result.push(obj);
    }

    return jsonOut_({ status: 'ok', sheet: sheetName, data: result });
  } catch (err) {
    return jsonOut_({ status: 'error', error: err.toString() });
  }
}
`;
