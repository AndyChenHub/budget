import type { AppState, NetworkInfo, PresenceClient } from './types';
import {
  computeClientState,
  createDefaultRawStore,
  type RawStore,
} from './utils/sheetEngine';

const STORE_KEY = 'revolut_budget_standalone_store_v2';
const WEBAPP_KEY = 'revolut_budget_webapp_url';

// Detect whether we are running inside Capacitor native iOS/Android shell or standalone offline mode
let standaloneMode =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'capacitor:' ||
    window.location.protocol === 'file:' ||
    Boolean((window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()));

function loadStandaloneStore(): RawStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) return JSON.parse(raw) as RawStore;
  } catch {
    // ignore
  }
  const initial = createDefaultRawStore();
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(initial));
  } catch {
    // ignore
  }
  return initial;
}

function saveStandaloneStore(store: RawStore) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
  } catch {
    // ignore
  }
}

export function getSavedWebAppUrl(): string {
  try {
    return localStorage.getItem(WEBAPP_KEY) || '';
  } catch {
    return '';
  }
}

export function setSavedWebAppUrl(url: string) {
  try {
    if (url) localStorage.setItem(WEBAPP_KEY, url);
    else localStorage.removeItem(WEBAPP_KEY);
  } catch {
    // ignore
  }
}

function hydrateStandaloneFromRemote(remote: AppState): RawStore {
  const current = loadStandaloneStore();
  const next: RawStore = {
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
  saveStandaloneStore(next);
  return next;
}

async function directAppsScript(
  webAppUrl: string,
  method: 'GET' | 'POST',
  payload?: Record<string, unknown>
): Promise<AppState> {
  const url =
    method === 'GET'
      ? `${webAppUrl}${webAppUrl.includes('?') ? '&' : '?'}action=sync`
      : webAppUrl;
  const res = await fetch(url, {
    method,
    redirect: 'follow',
    headers: method === 'POST' ? { 'Content-Type': 'text/plain;charset=utf-8' } : undefined,
    body: method === 'POST' ? JSON.stringify(payload || {}) : undefined,
  });
  const text = await res.text();
  const json = JSON.parse(text);
  if (!json.ok) throw new Error(json.error || 'Apps Script error');
  hydrateStandaloneFromRemote(json);
  return computeClientState(loadStandaloneStore(), webAppUrl);
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('NO_LOCAL_API');
  }
  const data = await res.json();
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

async function standaloneMutate(
  action: string,
  payload: Record<string, unknown>,
  mutator: (store: RawStore) => void
): Promise<AppState> {
  const store = loadStandaloneStore();
  mutator(store);
  saveStandaloneStore(store);

  const webAppUrl = getSavedWebAppUrl();
  if (webAppUrl) {
    try {
      return await directAppsScript(webAppUrl, 'POST', { action, ...payload });
    } catch {
      // Keep local update if temporarily offline
    }
  }
  return computeClientState(store, webAppUrl);
}

export async function fetchState(forceSync = false): Promise<AppState> {
  if (!standaloneMode) {
    try {
      const state = await request<AppState>(`/api/state${forceSync ? '?sync=1' : ''}`);
      if (state.connection?.webAppUrl) setSavedWebAppUrl(state.connection.webAppUrl);
      return state;
    } catch (err) {
      if (err instanceof Error && err.message !== 'NO_LOCAL_API' && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      standaloneMode = true;
    }
  }

  const webAppUrl = getSavedWebAppUrl();
  if (webAppUrl && forceSync) {
    try {
      return await directAppsScript(webAppUrl, 'GET');
    } catch {
      // Fall back to cached standalone state
    }
  }
  return computeClientState(loadStandaloneStore(), webAppUrl);
}

export async function syncWithSheets(): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/sync', { method: 'POST' });
    } catch {
      standaloneMode = true;
    }
  }
  const webAppUrl = getSavedWebAppUrl();
  if (webAppUrl) {
    return directAppsScript(webAppUrl, 'GET');
  }
  return computeClientState(loadStandaloneStore(), '');
}

export async function connectSheetsWebApp(webAppUrl: string): Promise<AppState> {
  const trimmed = webAppUrl.trim();
  setSavedWebAppUrl(trimmed);
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/connect', {
        method: 'POST',
        body: JSON.stringify({ webAppUrl: trimmed }),
      });
    } catch (err) {
      if (err instanceof Error && !err.message.includes('NO_LOCAL_API') && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      standaloneMode = true;
    }
  }
  if (!trimmed) {
    return computeClientState(loadStandaloneStore(), '');
  }
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(trimmed)) {
    throw new Error('Enter a valid Google Apps Script /exec URL');
  }
  return directAppsScript(trimmed, 'GET');
}

export async function createTransaction(payload: {
  type: 'Expense' | 'Income' | 'Transfer';
  title: string;
  category?: string;
  account?: string;
  fromAccount?: string;
  toAccount?: string;
  amount: number;
  date: string;
  paidBy: string;
  scope: 'Shared' | 'Personal';
  splitMode?: string;
  note?: string;
}): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/transactions', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof Error && !err.message.includes('NO_LOCAL_API') && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      standaloneMode = true;
    }
  }

  const id = `tx-${Date.now()}`;
  return standaloneMutate('addTransaction', { ...payload, id }, (store) => {
    if (payload.type === 'Transfer') {
      const fromAccount = payload.fromAccount || payload.account || store.accounts[0].name;
      const toAccount = payload.toAccount || store.accounts[1]?.name || store.accounts[0].name;
      store.transactions.unshift(
        {
          id: `${id}-in`,
          date: payload.date,
          title: payload.title,
          category: 'Transfer',
          type: 'Transfer In',
          account: toAccount,
          amount: payload.amount,
          paidBy: payload.paidBy,
          scope: payload.scope,
          splitMode: payload.splitMode || '50/50',
          note: payload.note || '',
          status: 'Completed',
        },
        {
          id: `${id}-out`,
          date: payload.date,
          title: payload.title,
          category: 'Transfer',
          type: 'Transfer Out',
          account: fromAccount,
          amount: payload.amount,
          paidBy: payload.paidBy,
          scope: payload.scope,
          splitMode: payload.splitMode || '50/50',
          note: payload.note || '',
          status: 'Completed',
        }
      );
    } else {
      store.transactions.unshift({
        id,
        date: payload.date,
        title: payload.title,
        category: payload.category || 'Groceries',
        type: payload.type,
        account: payload.account || store.accounts[0].name,
        amount: payload.amount,
        paidBy: payload.paidBy,
        scope: payload.scope,
        splitMode: payload.splitMode || '50/50',
        note: payload.note || '',
        status: 'Completed',
      });
    }
  });
}

export async function removeTransaction(id: string): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/transactions/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch {
      standaloneMode = true;
    }
  }
  const baseId = id.replace(/-(in|out)$/, '');
  return standaloneMutate('deleteTransaction', { id }, (store) => {
    store.transactions = store.transactions.filter(
      (tx) => tx.id !== id && tx.id !== `${baseId}-in` && tx.id !== `${baseId}-out`
    );
  });
}

export async function saveBudgetLimit(category: string, limit: number): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/budgets/limit', {
        method: 'PUT',
        body: JSON.stringify({ category, limit }),
      });
    } catch {
      standaloneMode = true;
    }
  }
  return standaloneMutate('updateBudgetLimit', { category, limit }, (store) => {
    if (!category || category === '__OVERALL__') {
      store.settings.MonthlyOverallLimit = limit;
    } else {
      const target = store.budgets.find((b) => b.category.toLowerCase() === category.toLowerCase());
      if (target) target.monthlyLimit = limit;
    }
  });
}

export async function addBudgetCategory(payload: {
  category: string;
  bucket: 'Needs' | 'Wants';
  limit: number;
  icon: string;
  color: string;
}): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/budgets', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (err instanceof Error && !err.message.includes('NO_LOCAL_API') && !err.message.includes('Failed to fetch')) {
        throw err;
      }
      standaloneMode = true;
    }
  }
  return standaloneMutate('addCategoryBudget', payload, (store) => {
    store.budgets.push({
      category: payload.category,
      icon: payload.icon,
      bucket: payload.bucket,
      monthlyLimit: payload.limit,
      color: payload.color,
    });
  });
}

export async function createAccount(payload: {
  name: string;
  categoryGroup: string;
  owner: string;
  startingBalance: number;
  goalAmount?: number;
  accentColor?: string;
}): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/accounts', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch {
      standaloneMode = true;
    }
  }
  const id = `acc-${Date.now()}`;
  return standaloneMutate('addAccount', { ...payload, id }, (store) => {
    store.accounts.push({
      id,
      name: payload.name,
      categoryGroup: payload.categoryGroup,
      owner: payload.owner,
      startingBalance: payload.startingBalance,
      currency: store.settings.Currency || 'USD',
      accentColor: payload.accentColor || '#38BDF8',
      last4: String(Math.floor(1000 + Math.random() * 9000)),
      goalAmount: payload.goalAmount || 0,
    });
  });
}

export async function updateMemberProfile(
  id: string,
  payload: { name?: string; monthlyIncome?: number; personalAllowance?: number }
): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/members/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } catch {
      standaloneMode = true;
    }
  }
  return standaloneMutate('updateMember', { id, ...payload }, (store) => {
    const m = store.members.find((x) => x.id === id);
    if (!m) return;
    const oldName = m.name;
    if (payload.name && payload.name.trim() && payload.name.trim() !== oldName) {
      const nextName = payload.name.trim();
      m.name = nextName;
      m.initials = nextName.slice(0, 2).toUpperCase();
      store.transactions.forEach((tx) => {
        if (tx.paidBy === oldName) tx.paidBy = nextName;
      });
      store.accounts.forEach((acc) => {
        if (acc.owner === oldName) acc.owner = nextName;
      });
      store.settings.HouseholdName = store.members.map((x) => x.name).join(' & ');
    }
    if (payload.monthlyIncome !== undefined) m.monthlyIncome = payload.monthlyIncome;
    if (payload.personalAllowance !== undefined) m.personalAllowance = payload.personalAllowance;
  });
}

export async function updateAppSettings(settings: Record<string, string | number>): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({ settings }),
      });
    } catch {
      standaloneMode = true;
    }
  }
  return standaloneMutate('updateSettings', { settings }, (store) => {
    Object.assign(store.settings, settings);
  });
}

export async function fetchNetworkInfo(): Promise<NetworkInfo> {
  if (standaloneMode) {
    return {
      primaryIp: 'localhost',
      webPort: 5173,
      apiPort: 4000,
      lanUrl: window.location.origin,
      interfaces: [],
      presence: [],
    };
  }
  return request<NetworkInfo>('/api/network');
}

export async function fetchAppsScriptCode(): Promise<{ code: string }> {
  if (!standaloneMode) {
    try {
      return await request<{ code: string }>('/api/apps-script');
    } catch {
      // fall through
    }
  }
  return {
    code: '// Copy apps-script/Code.gs from your GitHub repo: https://github.com/AndyChenHub/budget/blob/main/apps-script/Code.gs',
  };
}

export function subscribeRealtimeSync(
  member: string,
  device: string,
  onState: (state: AppState) => void,
  onPresence: (presence: PresenceClient[]) => void
): () => void {
  if (standaloneMode || typeof EventSource === 'undefined') {
    onPresence([
      {
        id: 'local-device',
        member,
        device,
        connectedAt: new Date().toISOString(),
      },
    ]);
    return () => {};
  }

  const params = new URLSearchParams({ member, device });
  const es = new EventSource(`/api/events?${params.toString()}`);

  es.addEventListener('state', (event) => {
    try {
      onState(JSON.parse((event as MessageEvent).data) as AppState);
    } catch {
      // ignore
    }
  });

  es.addEventListener('connected', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      if (Array.isArray(data.presence)) onPresence(data.presence);
    } catch {
      // ignore
    }
  });

  es.addEventListener('presence', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      if (Array.isArray(data.presence)) onPresence(data.presence);
    } catch {
      // ignore
    }
  });

  return () => {
    es.close();
  };
}
