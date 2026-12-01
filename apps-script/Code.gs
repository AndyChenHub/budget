/**
 * Revolut Budget — Google Apps Script Bi-Directional Bridge (Main.Sub Expenditure Edition)
 *
 * Setup (~60 seconds):
 * 1. Open your "Revolut Budget OS" Google Sheet.
 * 2. Go to Extensions -> Apps Script.
 * 3. Replace all code in Code.gs with this file and click Save.
 * 4. Click Deploy -> New deployment -> Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL (ends with /exec) and paste it into the app's Sheets tab.
 */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'sync';
    if (action === 'health') {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      return jsonResponse({
        ok: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        spreadsheetUrl: ss.getUrl(),
        syncedAt: new Date().toISOString()
      });
    }
    return jsonResponse(buildFullPayload());
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  }
}

function doPost(e) {
  try {
    var raw = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    var body = JSON.parse(raw);
    var action = body.action || '';

    if (action === 'addExpenditure') {
      handleAddExpenditure(body);
    } else if (action === 'updateExpenditure') {
      handleUpdateExpenditure(body);
    } else if (action === 'deleteExpenditure') {
      handleDeleteExpenditure(body);
    } else if (action === 'addCategory') {
      handleAddCategory(body);
    } else if (action === 'updateCategory') {
      handleUpdateCategory(body);
    } else if (action === 'deleteCategory') {
      handleDeleteCategory(body);
    } else if (action === 'updateLimit') {
      handleUpdateLimit(body);
    } else if (action === 'updateMember') {
      handleUpdateMember(body);
    } else if (action === 'updateSettings') {
      handleUpdateSettings(body);
    } else if (action === 'sync') {
      // Read-only pull
    } else {
      return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
    }

    SpreadsheetApp.flush();
    return jsonResponse(buildFullPayload());
  } catch (err) {
    return jsonResponse({ ok: false, error: err.message || String(err) });
  }
}

function handleAddExpenditure(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Expenditures');
  if (!sheet) throw new Error('Missing Expenditures tab');

  var amount = Math.abs(Number(body.amount || 0));
  if (!amount || isNaN(amount)) throw new Error('Amount must be greater than 0');

  var id = body.id || ('exp-' + Date.now());
  var dateStr = body.date || formatIsoDate(new Date());
  var mainCategory = String(body.mainCategory || 'Expenditure').trim();
  var subcategory = String(body.subcategory || '').trim();
  var fullPath = body.fullPath || (subcategory ? (mainCategory + '.' + subcategory) : mainCategory);
  var title = String(body.title || subcategory || mainCategory).trim();
  var paidBy = String(body.paidBy || 'Alex').trim();
  var scope = body.scope === 'Personal' ? 'Personal' : 'Shared';
  var note = String(body.note || '').trim();
  var splitMode = String(body.splitMode || (scope === 'Personal' ? 'full' : 'equal')).trim();
  var p1Share = body.person1Share !== undefined ? Number(body.person1Share) : (scope === 'Personal' ? amount : Math.round(amount * 50) / 100);
  var p2Share = body.person2Share !== undefined ? Number(body.person2Share) : Math.round((amount - p1Share) * 100) / 100;

  sheet.appendRow([id, dateStr, title, fullPath, mainCategory, subcategory, amount, paidBy, scope, note, splitMode, p1Share, p2Share]);
}

function handleUpdateExpenditure(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Expenditures');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();

  for (var r = 1; r < values.length; r++) {
    if (String(values[r][0]) === targetId) {
      var row = r + 1;
      var mainCategory = body.mainCategory !== undefined ? String(body.mainCategory).trim() : String(values[r][4]);
      var subcategory = body.subcategory !== undefined ? String(body.subcategory).trim() : String(values[r][5]);
      var fullPath = subcategory ? (mainCategory + '.' + subcategory) : mainCategory;
      var nextAmount = body.amount !== undefined ? Math.abs(Number(body.amount)) : Number(values[r][6]);
      var nextScope = body.scope !== undefined ? (body.scope === 'Personal' ? 'Personal' : 'Shared') : values[r][8];
      var nextSplitMode = body.splitMode !== undefined ? String(body.splitMode).trim() : String(values[r][10] || (nextScope === 'Personal' ? 'full' : 'equal'));
      var nextP1 = body.person1Share !== undefined ? Number(body.person1Share) : Number(values[r][11] || 0);
      var nextP2 = body.person2Share !== undefined ? Number(body.person2Share) : Number(values[r][12] || 0);
      sheet.getRange(row, 2, 1, 12).setValues([[
        body.date !== undefined ? body.date : values[r][1],
        body.title !== undefined ? String(body.title).trim() : values[r][2],
        fullPath,
        mainCategory,
        subcategory,
        nextAmount,
        body.paidBy !== undefined ? String(body.paidBy).trim() : values[r][7],
        nextScope,
        body.note !== undefined ? String(body.note).trim() : values[r][9],
        nextSplitMode,
        nextP1,
        nextP2
      ]]);
      return;
    }
  }
  throw new Error('Expenditure not found: ' + targetId);
}

function handleDeleteExpenditure(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Expenditures');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();
  for (var r = values.length - 1; r >= 1; r--) {
    if (String(values[r][0]) === targetId) {
      sheet.deleteRow(r + 1);
      return;
    }
  }
}

function categoryFormulaCells(kind, row) {
  var matchCol = kind === 'Main' ? '$E$2:$E$2000' : '$D$2:$D$2000';
  var refCell = kind === 'Main' ? ('D' + row) : ('C' + row);
  var alexF = '=SUMIFS(Expenditures!$G$2:$G$2000,Expenditures!' + matchCol + ',' + refCell + ',Expenditures!$H$2:$H$2000,Members!$B$2,Expenditures!$B$2:$B$2000,">="&Settings!$B$5,Expenditures!$B$2:$B$2000,"<="&Settings!$B$6)';
  var samF = '=SUMIFS(Expenditures!$G$2:$G$2000,Expenditures!' + matchCol + ',' + refCell + ',Expenditures!$H$2:$H$2000,Members!$B$3,Expenditures!$B$2:$B$2000,">="&Settings!$B$5,Expenditures!$B$2:$B$2000,"<="&Settings!$B$6)';
  var totalF = '=SUMIFS(Expenditures!$G$2:$G$2000,Expenditures!' + matchCol + ',' + refCell + ',Expenditures!$B$2:$B$2000,">="&Settings!$B$5,Expenditures!$B$2:$B$2000,"<="&Settings!$B$6)';
  var remF = '=F' + row + '-K' + row;
  var statusF = '=IF(F' + row + '=0,"No Limit",IF(K' + row + '>F' + row + ',"Over Budget",IF(K' + row + '>=F' + row + '*0.85,"Near Limit","On Track")))';
  return [alexF, samF, totalF, remF, statusF];
}

function handleAddCategory(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Categories');
  var kind = body.kind === 'Sub' ? 'Sub' : 'Main';
  var mainCategory = String(body.mainCategory || '').trim();
  var subcategory = kind === 'Sub' ? String(body.subcategory || '').trim() : '';
  if (!mainCategory) throw new Error('Main category name is required');
  if (kind === 'Sub' && !subcategory) throw new Error('Subcategory name is required');

  var fullPath = kind === 'Sub' ? (mainCategory + '.' + subcategory) : mainCategory;
  var id = body.id || ((kind === 'Sub' ? 'sub-' : 'cat-') + Date.now());
  var limit = Math.max(0, Number(body.monthlyLimit || 0));
  var color = body.color || '#38BDF8';
  var icon = body.icon || 'tag';

  var row = sheet.getLastRow() + 1;
  var formulas = categoryFormulaCells(kind, row);
  sheet.getRange(row, 1, 1, 13).setValues([[
    id, kind, fullPath, mainCategory, subcategory, limit, color, icon,
    formulas[0], formulas[1], formulas[2], formulas[3], formulas[4]
  ]]);
}

function handleUpdateCategory(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Categories');
  var expSheet = ss.getSheetByName('Expenditures');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      var kind = String(values[i][1]);
      var oldFull = String(values[i][2]);
      var oldMain = String(values[i][3]);
      var nextMain = body.mainCategory !== undefined ? String(body.mainCategory).trim() : oldMain;
      var nextSub = kind === 'Sub'
        ? (body.subcategory !== undefined ? String(body.subcategory).trim() : String(values[i][4]))
        : '';
      var nextFull = kind === 'Sub' ? (nextMain + '.' + nextSub) : nextMain;
      var nextLimit = body.monthlyLimit !== undefined ? Math.max(0, Number(body.monthlyLimit)) : Number(values[i][5] || 0);
      var nextColor = body.color || values[i][6];
      var nextIcon = body.icon || values[i][7];

      sheet.getRange(i + 1, 3, 1, 6).setValues([[nextFull, nextMain, nextSub, nextLimit, nextColor, nextIcon]]);

      // Cascade rename to child subcategories and linked expenditures
      if (kind === 'Main' && nextMain !== oldMain) {
        for (var j = 1; j < values.length; j++) {
          if (String(values[j][1]) === 'Sub' && String(values[j][3]) === oldMain) {
            var childSub = String(values[j][4]);
            sheet.getRange(j + 1, 3, 1, 2).setValues([[nextMain + '.' + childSub, nextMain]]);
          }
        }
        if (expSheet) {
          var eVals = expSheet.getDataRange().getValues();
          for (var e = 1; e < eVals.length; e++) {
            if (String(eVals[e][4]) === oldMain) {
              var subVal = String(eVals[e][5] || '');
              expSheet.getRange(e + 1, 4, 1, 2).setValues([[subVal ? (nextMain + '.' + subVal) : nextMain, nextMain]]);
            }
          }
        }
      } else if (kind === 'Sub' && nextFull !== oldFull && expSheet) {
        var eVals2 = expSheet.getDataRange().getValues();
        for (var e2 = 1; e2 < eVals2.length; e2++) {
          if (String(eVals2[e2][3]) === oldFull) {
            expSheet.getRange(e2 + 1, 4, 1, 3).setValues([[nextFull, nextMain, nextSub]]);
          }
        }
      }
      return;
    }
  }
}

function handleDeleteCategory(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Categories');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();
  var targetRow = -1;
  var targetKind = '';
  var targetMain = '';

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      targetRow = i;
      targetKind = String(values[i][1]);
      targetMain = String(values[i][3]);
      break;
    }
  }
  if (targetRow === -1) return;

  for (var r = values.length - 1; r >= 1; r--) {
    if (r === targetRow || (targetKind === 'Main' && String(values[r][1]) === 'Sub' && String(values[r][3]) === targetMain)) {
      sheet.deleteRow(r + 1);
    }
  }
}

function handleUpdateLimit(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var limit = Math.max(0, Number(body.limit || 0));
  if (!body.targetId || body.targetId === '__OVERALL__') {
    var settingsSheet = ss.getSheetByName('Settings');
    var sVals = settingsSheet.getDataRange().getValues();
    for (var i = 1; i < sVals.length; i++) {
      if (String(sVals[i][0]) === 'MonthlyBudgetLimit') {
        settingsSheet.getRange(i + 1, 2).setValue(limit);
        return;
      }
    }
    return;
  }
  var catSheet = ss.getSheetByName('Categories');
  var cVals = catSheet.getDataRange().getValues();
  for (var j = 1; j < cVals.length; j++) {
    if (String(cVals[j][0]) === String(body.targetId) || String(cVals[j][2]) === String(body.targetId)) {
      catSheet.getRange(j + 1, 6).setValue(limit);
      return;
    }
  }
}

function handleUpdateMember(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Members');
  var expSheet = ss.getSheetByName('Expenditures');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      var oldName = String(values[i][1]);
      var newName = body.name ? String(body.name).trim() : oldName;
      if (newName && newName !== oldName) {
        sheet.getRange(i + 1, 2).setValue(newName);
        sheet.getRange(i + 1, 12).setValue(newName.slice(0, 2).toUpperCase());
        if (expSheet) {
          var eVals = expSheet.getDataRange().getValues();
          for (var e = 1; e < eVals.length; e++) {
            if (String(eVals[e][7]) === oldName) expSheet.getRange(e + 1, 8).setValue(newName);
          }
        }
      }
      if (body.monthlyIncome !== undefined) sheet.getRange(i + 1, 4).setValue(Number(body.monthlyIncome));
      if (body.personalAllowance !== undefined) sheet.getRange(i + 1, 6).setValue(Number(body.personalAllowance));
      return;
    }
  }
}

function handleUpdateSettings(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Settings');
  var updates = body.settings || {};
  var values = sheet.getDataRange().getValues();

  Object.keys(updates).forEach(function(key) {
    if (key === 'ActiveMonthEnd') return;
    var found = false;
    for (var i = 1; i < values.length; i++) {
      if (String(values[i][0]) === key) {
        sheet.getRange(i + 1, 2).setValue(updates[key]);
        found = true;
        break;
      }
    }
    if (!found) sheet.appendRow([key, updates[key], 'Updated from app']);
  });
}

function buildFullPayload() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var settingsSheet = ss.getSheetByName('Settings');
  var membersSheet = ss.getSheetByName('Members');
  var categoriesSheet = ss.getSheetByName('Categories');
  var expSheet = ss.getSheetByName('Expenditures');

  var settings = {};
  if (settingsSheet) {
    var sRows = settingsSheet.getDataRange().getValues();
    for (var i = 1; i < sRows.length; i++) {
      var k = String(sRows[i][0] || '').trim();
      if (!k) continue;
      var val = sRows[i][1];
      if (val instanceof Date) val = formatIsoDate(val);
      settings[k] = val;
    }
  }

  var members = [];
  if (membersSheet) {
    var mRows = membersSheet.getDataRange().getValues();
    for (var m = 1; m < mRows.length; m++) {
      if (!mRows[m][0]) continue;
      members.push({
        id: String(mRows[m][0]),
        name: String(mRows[m][1]),
        role: String(mRows[m][2] || 'Partner'),
        monthlyIncome: Number(mRows[m][3] || 0),
        splitWeight: Number(mRows[m][4] || 0.5),
        personalAllowance: Number(mRows[m][5] || 0),
        totalPaid: Number(mRows[m][6] || 0),
        personalSpend: Number(mRows[m][7] || 0),
        sharedPaid: Number(mRows[m][8] || 0),
        fairShare: Number(mRows[m][9] || 0),
        netSettlement: Number(mRows[m][10] || 0),
        initials: String(mRows[m][11] || 'P'),
        accentColor: String(mRows[m][12] || '#38BDF8')
      });
    }
  }

  var categories = [];
  if (categoriesSheet) {
    var cRows = categoriesSheet.getDataRange().getValues();
    for (var c = 1; c < cRows.length; c++) {
      if (!cRows[c][0] || !cRows[c][2]) continue;
      categories.push({
        id: String(cRows[c][0]),
        kind: String(cRows[c][1] || 'Main'),
        fullPath: String(cRows[c][2]),
        mainCategory: String(cRows[c][3]),
        subcategory: String(cRows[c][4] || ''),
        monthlyLimit: Number(cRows[c][5] || 0),
        color: String(cRows[c][6] || '#38BDF8'),
        icon: String(cRows[c][7] || 'tag'),
        person1Spent: Number(cRows[c][8] || 0),
        person2Spent: Number(cRows[c][9] || 0),
        totalSpent: Number(cRows[c][10] || 0),
        remaining: Number(cRows[c][11] || 0),
        status: String(cRows[c][12] || 'On Track')
      });
    }
  }

  var p1Name = members.length > 0 ? members[0].name : 'Alex';
  var p2Name = members.length > 1 ? members[1].name : 'Sam';

  var expenditures = [];
  if (expSheet) {
    var eRows = expSheet.getDataRange().getValues();
    for (var e = 1; e < eRows.length; e++) {
      if (!eRows[e][0] || !eRows[e][2]) continue;
      var rawDate = eRows[e][1];
      var dateStr = rawDate instanceof Date ? formatIsoDate(rawDate) : String(rawDate || '');
      var amt = Number(eRows[e][6] || 0);
      var sc = String(eRows[e][8] || 'Shared');
      var sMode = String(eRows[e][10] || (sc === 'Personal' ? 'full' : 'equal'));
      var hasCustomCols = eRows[e].length >= 13 && eRows[e][11] !== '' && eRows[e][11] !== null && eRows[e][11] !== undefined;
      var splitsObj = {};
      if (hasCustomCols) {
        splitsObj[p1Name] = Number(eRows[e][11] || 0);
        splitsObj[p2Name] = Number(eRows[e][12] || 0);
      }
      expenditures.push({
        id: String(eRows[e][0]),
        date: dateStr,
        title: String(eRows[e][2]),
        fullPath: String(eRows[e][3]),
        mainCategory: String(eRows[e][4]),
        subcategory: String(eRows[e][5] || ''),
        amount: amt,
        paidBy: String(eRows[e][7] || p1Name),
        scope: sc,
        splitMode: sMode,
        splits: hasCustomCols ? splitsObj : undefined,
        note: String(eRows[e][9] || '')
      });
    }
  }

  return {
    ok: true,
    source: 'google-sheets-apps-script',
    spreadsheetId: ss.getId(),
    spreadsheetName: ss.getName(),
    spreadsheetUrl: ss.getUrl(),
    syncedAt: new Date().toISOString(),
    settings: settings,
    members: members,
    categories: categories,
    expenditures: expenditures
  };
}

function formatIsoDate(d) {
  var tz = Session.getScriptTimeZone() || 'UTC';
  return Utilities.formatDate(d, tz, 'yyyy-MM-dd');
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
