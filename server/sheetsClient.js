import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_SPREADSHEET_ID,
  DEFAULT_SPREADSHEET_URL,
  computeSheetState,
  createInitialStore,
} from './seedData.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');
const APPS_SCRIPT_PATH = path.join(__dirname, '..', 'apps-script', 'Code.gs');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadConfig() {
  ensureDataDir();
  const base = {
    spreadsheetId: process.env.SPREADSHEET_ID || DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: process.env.SPREADSHEET_URL || DEFAULT_SPREADSHEET_URL,
    webAppUrl: process.env.SHEETS_WEBAPP_URL || '',
    lastSyncedAt: null,
  };
  if (fs.existsSync(CONFIG_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
      return { ...base, ...saved };
    } catch {
      return base;
    }
  }
  return base;
}

export function saveConfig(partial) {
  ensureDataDir();
  const next = { ...loadConfig(), ...partial };
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function loadRawStore() {
  ensureDataDir();
  if (!fs.existsSync(STORE_PATH)) {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    const initial = createInitialStore();
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
    return initial;
  }
}

export function saveRawStore(store) {
  ensureDataDir();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
  return store;
}

export function getAppsScriptSource() {
  try {
    return fs.readFileSync(APPS_SCRIPT_PATH, 'utf8');
  } catch {
    return '// Apps Script file not found';
  }
}

async function callAppsScript(webAppUrl, method, payload) {
  const url = method === 'GET' ? `${webAppUrl}${webAppUrl.includes('?') ? '&' : '?'}action=sync` : webAppUrl;
  const res = await fetch(url, {
    method,
    redirect: 'follow',
    headers: method === 'POST' ? { 'Content-Type': 'text/plain;charset=utf-8' } : undefined,
    body: method === 'POST' ? JSON.stringify(payload) : undefined,
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(
      'Google Apps Script did not return valid JSON. Confirm you deployed as a Web App with access set to "Anyone" and copied the /exec URL.'
    );
  }
  if (!json.ok) {
    throw new Error(json.error || 'Apps Script returned an error');
  }
  return json;
}

function hydrateLocalFromRemote(remote) {
  const current = loadRawStore();
  const next = {
    settings: { ...current.settings, ...(remote.settings || {}) },
    members: (remote.members || current.members).map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      monthlyIncome: m.monthlyIncome,
      personalAllowance: m.personalAllowance,
      initials: m.initials,
      accentColor: m.accentColor,
    })),
    accounts: (remote.accounts || current.accounts).map((a) => ({
      id: a.id,
      name: a.name,
      categoryGroup: a.categoryGroup,
      owner: a.owner || 'Shared',
      startingBalance: a.startingBalance,
      currency: a.currency,
      accentColor: a.accentColor,
      last4: a.last4,
      goalAmount: a.goalAmount,
    })),
    budgets: (remote.budgets || current.budgets).map((b) => ({
      category: b.category,
      icon: b.icon,
      bucket: b.bucket || 'Wants',
      monthlyLimit: b.monthlyLimit,
      color: b.color,
    })),
    transactions: remote.transactions || current.transactions,
  };
  saveRawStore(next);
  return next;
}

export async function getFullState({ forceRemote = false } = {}) {
  const config = loadConfig();
  let syncedRemote = false;
  let syncError = null;

  if (config.webAppUrl && forceRemote) {
    try {
      const remote = await callAppsScript(config.webAppUrl, 'GET');
      hydrateLocalFromRemote(remote);
      saveConfig({
        lastSyncedAt: remote.syncedAt || new Date().toISOString(),
        spreadsheetId: remote.spreadsheetId || config.spreadsheetId,
        spreadsheetUrl: remote.spreadsheetUrl || config.spreadsheetUrl,
      });
      syncedRemote = true;
    } catch (err) {
      syncError = err.message;
    }
  }

  const latestConfig = loadConfig();
  const computed = computeSheetState(loadRawStore());

  return {
    ...computed,
    connection: {
      mode: latestConfig.webAppUrl ? 'google-sheets-live' : 'local-mirror',
      connected: Boolean(latestConfig.webAppUrl),
      syncedRemote,
      syncError,
      spreadsheetId: latestConfig.spreadsheetId,
      spreadsheetUrl: latestConfig.spreadsheetUrl,
      webAppUrl: latestConfig.webAppUrl,
      lastSyncedAt: latestConfig.lastSyncedAt || new Date().toISOString(),
    },
  };
}

export async function mutateState(action, payload, localMutator) {
  const config = loadConfig();

  // Always apply locally first for instant parity & resilience
  const store = loadRawStore();
  localMutator(store);
  saveRawStore(store);

  let syncError = null;
  if (config.webAppUrl) {
    try {
      const remote = await callAppsScript(config.webAppUrl, 'POST', { action, ...payload });
      hydrateLocalFromRemote(remote);
      saveConfig({ lastSyncedAt: remote.syncedAt || new Date().toISOString() });
    } catch (err) {
      syncError = err.message;
    }
  }

  const state = await getFullState({ forceRemote: false });
  if (syncError) {
    state.connection.syncError = syncError;
  }
  return state;
}

export async function testAndSaveWebAppUrl(webAppUrl) {
  const trimmed = String(webAppUrl || '').trim();
  if (!trimmed) {
    saveConfig({ webAppUrl: '', lastSyncedAt: null });
    return getFullState({ forceRemote: false });
  }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(trimmed)) {
    throw new Error(
      'Please enter a valid Google Apps Script Web App URL starting with https://script.google.com/macros/s/ and ending with /exec'
    );
  }
  const remote = await callAppsScript(trimmed, 'GET');
  hydrateLocalFromRemote(remote);
  saveConfig({
    webAppUrl: trimmed,
    spreadsheetId: remote.spreadsheetId || DEFAULT_SPREADSHEET_ID,
    spreadsheetUrl: remote.spreadsheetUrl || DEFAULT_SPREADSHEET_URL,
    lastSyncedAt: remote.syncedAt || new Date().toISOString(),
  });
  return getFullState({ forceRemote: false });
}
