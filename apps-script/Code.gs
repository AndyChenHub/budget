/**
 * Revolut Budget OS — Google Apps Script Bi-Directional Bridge (7-Tab Shared Household Edition)
 *
 * Setup (~60 seconds):
 * 1. Open your "Revolut Budget OS" Google Sheet.
 * 2. Go to Extensions -> Apps Script.
 * 3. Replace all code in Code.gs with this file and click Save.
 * 4. Click Deploy -> New deployment -> Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Copy the Web App URL (ends with /exec) and paste it into the app's
 *    Sheets tab (or set SHEETS_WEBAPP_URL in .env).
 */

function doGet(e) {
  try {
    var action = (e && e.parameter && e.parameter.action) ? e.parameter.action : 'sync';
    if (action === 'health') {
      var ss = SpreadsheetApp.getActiveSpreadsheet();
      return jsonResponse({
        ok: true,
        mode: 'apps-script',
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

    if (action === 'addTransaction') {
      handleAddTransaction(body);
    } else if (action === 'deleteTransaction') {
      handleDeleteTransaction(body);
    } else if (action === 'updateBudgetLimit') {
      handleUpdateBudgetLimit(body);
    } else if (action === 'addCategoryBudget') {
      handleAddCategoryBudget(body);
    } else if (action === 'addAccount') {
      handleAddAccount(body);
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

function handleAddTransaction(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Transactions');
  if (!sheet) throw new Error('Missing Transactions tab');

  var dateStr = body.date || formatIsoDate(new Date());
  var amount = Math.abs(Number(body.amount || 0));
  if (!amount || isNaN(amount)) throw new Error('Amount must be greater than 0');

  var paidBy = body.paidBy || 'Alex';
  var scope = body.scope || 'Shared';
  var splitMode = body.splitMode || (scope === 'Personal' ? 'Personal' : '50/50');
  var note = body.note || '';
  var status = body.status || 'Completed';

  if (body.type === 'Transfer') {
    var fromAccount = body.fromAccount || body.account;
    var toAccount = body.toAccount;
    if (!fromAccount || !toAccount || fromAccount === toAccount) {
      throw new Error('Transfer requires two different accounts');
    }
    var baseId = body.id || ('tx-' + Date.now());
    var title = body.title || (fromAccount + ' -> ' + toAccount);
    sheet.appendRow([baseId + '-out', dateStr, title, 'Transfer', 'Transfer Out', fromAccount, amount, paidBy, scope, splitMode, note, status]);
    sheet.appendRow([baseId + '-in', dateStr, title, 'Transfer', 'Transfer In', toAccount, amount, paidBy, scope, splitMode, note, status]);
    return;
  }

  var id = body.id || ('tx-' + Date.now());
  var type = body.type === 'Income' ? 'Income' : 'Expense';
  var category = body.category || (type === 'Income' ? 'Salary' : 'Groceries');
  var account = body.account || 'Joint Account';
  var titleVal = body.title || category;

  sheet.appendRow([id, dateStr, titleVal, category, type, account, amount, paidBy, scope, splitMode, note, status]);
}

function handleDeleteTransaction(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Transactions');
  if (!sheet) throw new Error('Missing Transactions tab');

  var targetId = String(body.id || '');
  if (!targetId) throw new Error('Transaction id is required');

  var baseId = targetId.replace(/-(in|out)$/, '');
  var values = sheet.getDataRange().getValues();
  for (var r = values.length - 1; r >= 1; r--) {
    var rowId = String(values[r][0] || '');
    if (rowId === targetId || (baseId && (rowId === baseId + '-in' || rowId === baseId + '-out'))) {
      sheet.deleteRow(r + 1);
    }
  }
}

function handleUpdateBudgetLimit(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var limit = Number(body.limit);
  if (isNaN(limit) || limit < 0) throw new Error('Limit must be a non-negative number');

  if (body.category === '__OVERALL__' || !body.category) {
    var settingsSheet = ss.getSheetByName('Settings');
    var sValues = settingsSheet.getDataRange().getValues();
    for (var i = 1; i < sValues.length; i++) {
      if (String(sValues[i][0]) === 'MonthlyOverallLimit') {
        settingsSheet.getRange(i + 1, 2).setValue(limit);
        return;
      }
    }
    settingsSheet.appendRow(['MonthlyOverallLimit', limit, 'Master household monthly spending budget limit']);
    return;
  }

  var budgetSheet = ss.getSheetByName('Budgets');
  var bValues = budgetSheet.getDataRange().getValues();
  for (var j = 1; j < bValues.length; j++) {
    if (String(bValues[j][0]).toLowerCase() === String(body.category).toLowerCase()) {
      budgetSheet.getRange(j + 1, 4).setValue(limit); // Column D = MonthlyLimit
      return;
    }
  }
  throw new Error('Budget category not found: ' + body.category);
}

function handleAddCategoryBudget(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Budgets');
  var category = String(body.category || '').trim();
  if (!category) throw new Error('Category name is required');
  var icon = body.icon || 'tag';
  var bucket = body.bucket === 'Needs' ? 'Needs' : 'Wants';
  var limit = Math.max(0, Number(body.limit || 200));
  var color = body.color || '#38BDF8';

  var row = sheet.getLastRow() + 1;
  sheet.getRange(row, 1, 1, 11).setValues([[
    category,
    icon,
    bucket,
    limit,
    '=SUMIFS(Transactions!$G$2:$G$1000,Transactions!$D$2:$D$1000,A' + row + ',Transactions!$H$2:$H$1000,Members!$B$2,Transactions!$E$2:$E$1000,"Expense",Transactions!$B$2:$B$1000,">="&Settings!$B$5,Transactions!$B$2:$B$1000,"<="&Settings!$B$6)',
    '=SUMIFS(Transactions!$G$2:$G$1000,Transactions!$D$2:$D$1000,A' + row + ',Transactions!$H$2:$H$1000,Members!$B$3,Transactions!$E$2:$E$1000,"Expense",Transactions!$B$2:$B$1000,">="&Settings!$B$5,Transactions!$B$2:$B$1000,"<="&Settings!$B$6)',
    '=SUMIFS(Transactions!$G$2:$G$1000,Transactions!$D$2:$D$1000,A' + row + ',Transactions!$E$2:$E$1000,"Expense",Transactions!$B$2:$B$1000,">="&Settings!$B$5,Transactions!$B$2:$B$1000,"<="&Settings!$B$6)',
    '=D' + row + '-G' + row,
    '=IF(D' + row + '>0,G' + row + '/D' + row + ',0)',
    '=IF(D' + row + '=0,"No Limit",IF(G' + row + '>D' + row + ',"Over Budget",IF(G' + row + '>=D' + row + '*0.85,"Near Limit","On Track")))',
    color
  ]]);
}

function handleAddAccount(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Accounts');
  var name = String(body.name || '').trim();
  if (!name) throw new Error('Account name is required');

  var id = body.id || ('acc-' + Date.now());
  var group = body.categoryGroup || 'Pocket';
  var owner = body.owner || 'Shared';
  var startingBalance = Number(body.startingBalance || 0);
  var currency = body.currency || 'USD';
  var accentColor = body.accentColor || '#38BDF8';
  var last4 = body.last4 || String(Math.floor(1000 + Math.random() * 9000));
  var goalAmount = Number(body.goalAmount || 0);

  var row = sheet.getLastRow() + 1;
  var netFormula = group === 'Liability'
    ? '=SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Expense")-SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Transfer In")'
    : '=SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Income")-SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Expense")+SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Transfer In")-SUMIFS(Transactions!$G$2:$G$1000,Transactions!$F$2:$F$1000,B' + row + ',Transactions!$E$2:$E$1000,"Transfer Out")';

  sheet.getRange(row, 1, 1, 11).setValues([[
    id, name, group, owner, startingBalance, netFormula, '=E' + row + '+F' + row, currency, accentColor, last4, goalAmount
  ]]);
}

function handleUpdateMember(body) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Members');
  var txSheet = ss.getSheetByName('Transactions');
  var accSheet = ss.getSheetByName('Accounts');
  var targetId = String(body.id || '');
  var values = sheet.getDataRange().getValues();

  for (var i = 1; i < values.length; i++) {
    if (String(values[i][0]) === targetId) {
      var oldName = String(values[i][1]);
      var newName = body.name ? String(body.name).trim() : oldName;
      if (newName && newName !== oldName) {
        sheet.getRange(i + 1, 2).setValue(newName);
        var initials = newName.slice(0, 2).toUpperCase();
        sheet.getRange(i + 1, 12).setValue(initials);
        // Cascade rename in Transactions PaidBy and Accounts Owner
        if (txSheet) {
          var tVals = txSheet.getDataRange().getValues();
          for (var t = 1; t < tVals.length; t++) {
            if (String(tVals[t][7]) === oldName) txSheet.getRange(t + 1, 8).setValue(newName);
          }
        }
        if (accSheet) {
          var aVals = accSheet.getDataRange().getValues();
          for (var a = 1; a < aVals.length; a++) {
            if (String(aVals[a][3]) === oldName) accSheet.getRange(a + 1, 4).setValue(newName);
          }
        }
      }
      if (body.monthlyIncome !== undefined) {
        sheet.getRange(i + 1, 4).setValue(Number(body.monthlyIncome));
      }
      if (body.personalAllowance !== undefined) {
        sheet.getRange(i + 1, 6).setValue(Number(body.personalAllowance));
      }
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
    if (!found) {
      sheet.appendRow([key, updates[key], 'Updated from app']);
    }
  });
}

function buildFullPayload() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var settingsSheet = ss.getSheetByName('Settings');
  var membersSheet = ss.getSheetByName('Members');
  var accountsSheet = ss.getSheetByName('Accounts');
  var budgetsSheet = ss.getSheetByName('Budgets');
  var txSheet = ss.getSheetByName('Transactions');
  var dashSheet = ss.getSheetByName('Dashboard');
  var bdSheet = ss.getSheetByName('Budget Breakdown');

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

  var accounts = [];
  if (accountsSheet) {
    var aRows = accountsSheet.getDataRange().getValues();
    for (var a = 1; a < aRows.length; a++) {
      if (!aRows[a][0] && !aRows[a][1]) continue;
      accounts.push({
        id: String(aRows[a][0]),
        name: String(aRows[a][1]),
        categoryGroup: String(aRows[a][2] || 'Cash'),
        owner: String(aRows[a][3] || 'Shared'),
        startingBalance: Number(aRows[a][4] || 0),
        netActivity: Number(aRows[a][5] || 0),
        currentBalance: Number(aRows[a][6] || 0),
        currency: String(aRows[a][7] || settings.Currency || 'USD'),
        accentColor: String(aRows[a][8] || '#38BDF8'),
        last4: String(aRows[a][9] || '0000'),
        goalAmount: Number(aRows[a][10] || 0)
      });
    }
  }

  var budgets = [];
  if (budgetsSheet) {
    var bRows = budgetsSheet.getDataRange().getValues();
    for (var b = 1; b < bRows.length; b++) {
      if (!bRows[b][0]) continue;
      budgets.push({
        category: String(bRows[b][0]),
        icon: String(bRows[b][1] || 'tag'),
        bucket: String(bRows[b][2] || 'Wants'),
        monthlyLimit: Number(bRows[b][3] || 0),
        person1Spent: Number(bRows[b][4] || 0),
        person2Spent: Number(bRows[b][5] || 0),
        spent: Number(bRows[b][6] || 0),
        remaining: Number(bRows[b][7] || 0),
        pctUsed: Number(bRows[b][8] || 0),
        status: String(bRows[b][9] || 'On Track'),
        color: String(bRows[b][10] || '#38BDF8')
      });
    }
  }

  var transactions = [];
  if (txSheet) {
    var tRows = txSheet.getDataRange().getValues();
    for (var t = 1; t < tRows.length; t++) {
      if (!tRows[t][0] && !tRows[t][2]) continue;
      var rawDate = tRows[t][1];
      var dateStr = rawDate instanceof Date ? formatIsoDate(rawDate) : String(rawDate || '');
      transactions.push({
        id: String(tRows[t][0]),
        date: dateStr,
        title: String(tRows[t][2]),
        category: String(tRows[t][3]),
        type: String(tRows[t][4]),
        account: String(tRows[t][5]),
        amount: Number(tRows[t][6] || 0),
        paidBy: String(tRows[t][7] || 'Alex'),
        scope: String(tRows[t][8] || 'Shared'),
        splitMode: String(tRows[t][9] || '50/50'),
        note: String(tRows[t][10] || ''),
        status: String(tRows[t][11] || 'Completed')
      });
    }
  }

  transactions.sort(function(x, y) {
    return String(y.date).localeCompare(String(x.date));
  });

  var summary = {};
  if (dashSheet) {
    var kpiVals = dashSheet.getRange('A6:H6').getValues()[0];
    summary = {
      totalAssets: Number(kpiVals[0] || 0),
      totalLiabilities: Number(kpiVals[1] || 0),
      netWorth: Number(kpiVals[2] || 0),
      monthlyIncome: Number(kpiVals[3] || 0),
      monthlySpending: Number(kpiVals[4] || 0),
      netCashFlow: Number(kpiVals[5] || 0),
      budgetLimit: Number(kpiVals[6] || 0),
      savingsRate: Number(kpiVals[7] || 0)
    };
  }

  var breakdown = { rule503020: [], settlementText: 'All settled up!' };
  if (bdSheet) {
    breakdown.settlementText = String(bdSheet.getRange('F2').getValue() || 'All settled up!');
    var ruleRows = bdSheet.getRange('A6:G8').getValues();
    breakdown.rule503020 = ruleRows.map(function(r) {
      return {
        label: String(r[0]),
        targetPct: Number(r[1] || 0),
        targetAmount: Number(r[2] || 0),
        actualAmount: Number(r[3] || 0),
        actualPct: Number(r[4] || 0),
        variance: Number(r[5] || 0),
        status: String(r[6] || 'On Track')
      };
    });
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
    accounts: accounts,
    budgets: budgets,
    transactions: transactions,
    summary: summary,
    breakdown: breakdown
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

