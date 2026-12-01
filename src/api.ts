import { Capacitor } from '@capacitor/core';
import type {
  AppState,
  NetworkInfo,
  PresenceClient,
  SplitMode,
  UpdateApplyResult,
  UpdateStatus,
} from './types';
import {
  computeClientState,
  createDefaultRawStore,
  normalizeExpenditureSplit,
  resolveCategoryLink,
  type RawStore,
} from './utils/sheetEngine';
import bundledAppsScript from '../apps-script/Code.gs?raw';

const STORE_KEY = 'revolut_budget_standalone_store_v3';
const WEBAPP_KEY = 'revolut_budget_webapp_url';

export function isNativeApp(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (Capacitor.isNativePlatform()) return true;
  } catch {
    // ignore
  }
  return window.location.protocol === 'capacitor:' || window.location.protocol === 'file:';
}

let standaloneMode = isNativeApp();

export function isStandaloneMode(): boolean {
  return standaloneMode;
}

function loadStandaloneStore(): RawStore {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as RawStore;
      if (Array.isArray(parsed.categories) && Array.isArray(parsed.expenditures)) return parsed;
    }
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
    categories: (remote.categories || current.categories).map((c) => ({
      id: c.id,
      kind: c.kind === 'Sub' ? 'Sub' : 'Main',
      fullPath: c.fullPath,
      mainCategory: c.mainCategory,
      subcategory: c.subcategory || '',
      monthlyLimit: Number(c.monthlyLimit || 0),
      color: c.color || '#38BDF8',
      icon: c.icon || 'tag',
    })),
    expenditures: remote.expenditures || current.expenditures,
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
  if (!contentType.includes('application/json')) throw new Error('NO_LOCAL_API');
  const data = await res.json();
  if (!res.ok || data.ok === false) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

function isNetworkFallback(err: unknown) {
  return (
    err instanceof Error &&
    (err.message === 'NO_LOCAL_API' || err.message.includes('Failed to fetch') || err.message.includes('Load failed'))
  );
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
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }

  const webAppUrl = getSavedWebAppUrl();
  if (webAppUrl && (forceSync || standaloneMode)) {
    try {
      return await directAppsScript(webAppUrl, 'GET');
    } catch {
      // fallback to local store if temporarily offline
    }
  }
  return computeClientState(loadStandaloneStore(), webAppUrl);
}

export async function syncWithSheets(): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/sync', { method: 'POST' });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  const webAppUrl = getSavedWebAppUrl();
  if (webAppUrl) return directAppsScript(webAppUrl, 'GET');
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
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  if (!trimmed) return computeClientState(loadStandaloneStore(), '');
  if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/.test(trimmed)) {
    throw new Error('Enter a valid Google Apps Script /exec URL');
  }
  return directAppsScript(trimmed, 'GET');
}

export async function createExpenditure(payload: {
  title: string;
  mainCategory?: string;
  subcategory?: string;
  categoryLink?: string;
  amount: number;
  date: string;
  paidBy: string;
  scope: 'Shared' | 'Personal';
  splitMode?: SplitMode;
  splits?: Record<string, number>;
  splitValues?: Record<string, number>;
  note?: string;
}): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/expenditures', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }

  const id = `exp-${Date.now()}`;
  const current = loadStandaloneStore();
  const resolved = payload.mainCategory
    ? {
        mainCategory: payload.mainCategory.trim(),
        subcategory: (payload.subcategory || '').trim(),
        fullPath: payload.subcategory?.trim()
          ? `${payload.mainCategory.trim()}.${payload.subcategory.trim()}`
          : payload.mainCategory.trim(),
      }
    : resolveCategoryLink(current.categories, payload.categoryLink || '');

  const item = normalizeExpenditureSplit(
    {
      id,
      date: payload.date,
      title: payload.title.trim() || resolved.subcategory || resolved.mainCategory,
      fullPath: resolved.fullPath,
      mainCategory: resolved.mainCategory,
      subcategory: resolved.subcategory,
      amount: Math.abs(payload.amount),
      paidBy: payload.paidBy,
      scope: payload.scope,
      splitMode: payload.splitMode,
      splits: payload.splits,
      splitValues: payload.splitValues,
      note: payload.note || '',
    },
    current.members
  );

  const p1Name = current.members[0]?.name || 'Alex';
  const p2Name = current.members[1]?.name || 'Sam';
  const remotePayload = {
    ...item,
    person1Share: item.splits?.[p1Name] ?? 0,
    person2Share: item.splits?.[p2Name] ?? 0,
  };

  return standaloneMutate('addExpenditure', remotePayload, (store) => {
    store.expenditures.unshift(item);
  });
}

export async function updateExpenditure(
  id: string,
  payload: {
    title?: string;
    mainCategory?: string;
    subcategory?: string;
    amount?: number;
    date?: string;
    paidBy?: string;
    scope?: 'Shared' | 'Personal';
    splitMode?: SplitMode;
    splits?: Record<string, number>;
    splitValues?: Record<string, number>;
    note?: string;
  }
): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/expenditures/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }

  const current = loadStandaloneStore();
  const prev = current.expenditures.find((e) => e.id === id);
  const mainCategory = payload.mainCategory ?? prev?.mainCategory ?? 'Expenditure';
  const subcategory = payload.subcategory ?? prev?.subcategory ?? '';
  const merged = prev
    ? normalizeExpenditureSplit(
        {
          ...prev,
          ...payload,
          mainCategory,
          subcategory,
          fullPath: subcategory ? `${mainCategory}.${subcategory}` : mainCategory,
        },
        current.members
      )
    : null;

  const p1Name = current.members[0]?.name || 'Alex';
  const p2Name = current.members[1]?.name || 'Sam';
  const remotePayload = merged
    ? {
        ...merged,
        person1Share: merged.splits?.[p1Name] ?? 0,
        person2Share: merged.splits?.[p2Name] ?? 0,
      }
    : { id, ...payload };

  return standaloneMutate('updateExpenditure', remotePayload, (store) => {
    const idx = store.expenditures.findIndex((e) => e.id === id);
    if (idx === -1 || !merged) return;
    store.expenditures[idx] = merged;
  });
}

export async function removeExpenditure(id: string): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/expenditures/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  return standaloneMutate('deleteExpenditure', { id }, (store) => {
    store.expenditures = store.expenditures.filter((e) => e.id !== id);
  });
}

export async function createCategory(payload: {
  kind: 'Main' | 'Sub';
  mainCategory: string;
  subcategory?: string;
  monthlyLimit: number;
  color: string;
  icon: string;
}): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/categories', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }

  const mainCategory = payload.mainCategory.trim();
  const subcategory = payload.kind === 'Sub' ? (payload.subcategory || '').trim() : '';
  const fullPath = payload.kind === 'Sub' ? `${mainCategory}.${subcategory}` : mainCategory;
  const item = {
    id: `${payload.kind === 'Sub' ? 'sub' : 'cat'}-${Date.now()}`,
    kind: payload.kind,
    fullPath,
    mainCategory,
    subcategory,
    monthlyLimit: Math.max(0, payload.monthlyLimit),
    color: payload.color,
    icon: payload.icon,
  };

  return standaloneMutate('addCategory', item, (store) => {
    if (store.categories.some((c) => c.fullPath.toLowerCase() === fullPath.toLowerCase())) {
      throw new Error(`"${fullPath}" already exists`);
    }
    store.categories.push(item);
  });
}

export async function updateCategory(
  id: string,
  payload: {
    mainCategory?: string;
    subcategory?: string;
    monthlyLimit?: number;
    color?: string;
    icon?: string;
  }
): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/categories/${encodeURIComponent(id)}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }

  return standaloneMutate('updateCategory', { id, ...payload }, (store) => {
    const cat = store.categories.find((c) => c.id === id);
    if (!cat) return;
    const oldMain = cat.mainCategory;
    const oldFull = cat.fullPath;
    const nextMain = payload.mainCategory !== undefined ? payload.mainCategory.trim() : oldMain;
    const nextSub = cat.kind === 'Sub' ? (payload.subcategory !== undefined ? payload.subcategory.trim() : cat.subcategory) : '';
    const nextFull = cat.kind === 'Sub' ? `${nextMain}.${nextSub}` : nextMain;

    cat.mainCategory = nextMain;
    cat.subcategory = nextSub;
    cat.fullPath = nextFull;
    if (payload.monthlyLimit !== undefined) cat.monthlyLimit = Math.max(0, payload.monthlyLimit);
    if (payload.color) cat.color = payload.color;
    if (payload.icon) cat.icon = payload.icon;

    if (cat.kind === 'Main' && nextMain !== oldMain) {
      store.categories.forEach((c) => {
        if (c.kind === 'Sub' && c.mainCategory === oldMain) {
          c.mainCategory = nextMain;
          c.fullPath = `${nextMain}.${c.subcategory}`;
        }
      });
      store.expenditures.forEach((e) => {
        if (e.mainCategory === oldMain) {
          e.mainCategory = nextMain;
          e.fullPath = e.subcategory ? `${nextMain}.${e.subcategory}` : nextMain;
        }
      });
    } else if (cat.kind === 'Sub' && nextFull !== oldFull) {
      store.expenditures.forEach((e) => {
        if (e.fullPath === oldFull) {
          e.mainCategory = nextMain;
          e.subcategory = nextSub;
          e.fullPath = nextFull;
        }
      });
    }
  });
}

export async function removeCategory(id: string): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>(`/api/categories/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  return standaloneMutate('deleteCategory', { id }, (store) => {
    const cat = store.categories.find((c) => c.id === id);
    if (!cat) return;
    store.categories = store.categories.filter(
      (c) => c.id !== id && !(cat.kind === 'Main' && c.kind === 'Sub' && c.mainCategory === cat.mainCategory)
    );
  });
}

export async function saveBudgetLimit(targetId: string, limit: number): Promise<AppState> {
  if (!standaloneMode) {
    try {
      return await request<AppState>('/api/limits', {
        method: 'PUT',
        body: JSON.stringify({ targetId, limit }),
      });
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  return standaloneMutate('updateLimit', { targetId, limit }, (store) => {
    if (!targetId || targetId === '__OVERALL__') {
      store.settings.MonthlyBudgetLimit = limit;
    } else {
      const cat = store.categories.find((c) => c.id === targetId || c.fullPath === targetId);
      if (cat) cat.monthlyLimit = limit;
    }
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
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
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
      store.expenditures.forEach((e) => {
        if (e.paidBy === oldName) e.paidBy = nextName;
        if (e.splits && oldName in e.splits) {
          e.splits[nextName] = e.splits[oldName];
          delete e.splits[oldName];
        }
        if (e.splitValues && oldName in e.splitValues) {
          e.splitValues[nextName] = e.splitValues[oldName];
          delete e.splitValues[oldName];
        }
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
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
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
      lanUrl: isNativeApp() ? '' : window.location.origin,
      interfaces: [],
      presence: [],
    };
  }
  try {
    return await request<NetworkInfo>('/api/network');
  } catch {
    standaloneMode = true;
    return {
      primaryIp: 'localhost',
      webPort: 5173,
      apiPort: 4000,
      lanUrl: isNativeApp() ? '' : window.location.origin,
      interfaces: [],
      presence: [],
    };
  }
}

export async function fetchAppsScriptCode(): Promise<{ code: string }> {
  if (!standaloneMode) {
    try {
      return await request<{ code: string }>('/api/apps-script');
    } catch {
      // fall through to bundled Code.gs
    }
  }
  return {
    code: bundledAppsScript,
  };
}

export function getBuildInfo() {
  return {
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.0.0',
    build: typeof __BUILD_NUMBER__ !== 'undefined' ? __BUILD_NUMBER__ : 'local',
    sha: typeof __GIT_SHA__ !== 'undefined' ? __GIT_SHA__ : 'local',
    builtAt: typeof __BUILT_AT__ !== 'undefined' ? __BUILT_AT__ : '',
    repo: typeof __GITHUB_REPO__ !== 'undefined' ? __GITHUB_REPO__ : 'AndyChenHub/budget',
  };
}

async function fetchDirectGitHubUpdateStatus(): Promise<UpdateStatus> {
  const info = getBuildInfo();
  const ipaFallback = `https://github.com/${info.repo}/releases/download/ipa-latest/RevolutBudget.ipa`;
  const sourceFallback = `https://github.com/${info.repo}/releases/download/ipa-latest/altstore-source.json`;
  const releasesUrl = `https://github.com/${info.repo}/releases`;

  let latestBuild: string | null = null;
  let latestSha: string | null = null;
  let latestCommitMessage: string | null = null;
  let latestDate: string | null = null;
  let ipaSizeBytes: number | null = null;
  let ipaDownloadUrl = ipaFallback;
  let fetchError: string | null = null;

  try {
    const [relRes, commitRes] = await Promise.all([
      fetch(`https://api.github.com/repos/${info.repo}/releases/tags/ipa-latest`, {
        headers: { Accept: 'application/vnd.github+json' },
      }).catch(() => null),
      fetch(`https://api.github.com/repos/${info.repo}/commits/main`, {
        headers: { Accept: 'application/vnd.github+json' },
      }).catch(() => null),
    ]);

    if (relRes && relRes.ok) {
      const rel = await relRes.json();
      const ipaAsset = (rel.assets || []).find(
        (a: { name?: string }) => a.name === 'RevolutBudget.ipa'
      );
      const buildMatch = String(rel.body || '').match(/Build #(\d+)/i);
      if (buildMatch) latestBuild = buildMatch[1];
      if (ipaAsset?.browser_download_url) ipaDownloadUrl = ipaAsset.browser_download_url;
      if (ipaAsset?.size) ipaSizeBytes = Number(ipaAsset.size);
      latestDate = ipaAsset?.updated_at || rel.published_at || null;
    }

    if (commitRes && commitRes.ok) {
      const c = await commitRes.json();
      if (c?.sha) latestSha = String(c.sha).slice(0, 7);
      if (c?.commit?.message) latestCommitMessage = String(c.commit.message).split('\n')[0];
      if (!latestDate && c?.commit?.committer?.date) latestDate = c.commit.committer.date;
    }

    if ((!relRes || !relRes.ok) && (!commitRes || !commitRes.ok)) {
      fetchError = 'Could not reach GitHub right now. Check your internet connection.';
    }
  } catch (err) {
    fetchError = err instanceof Error ? err.message : 'Could not reach GitHub';
  }

  const curBuildNum = Number(info.build);
  const latBuildNum = Number(latestBuild);
  const buildNewer =
    !Number.isNaN(curBuildNum) && !Number.isNaN(latBuildNum) && latBuildNum > curBuildNum;
  const shaDifferent =
    Boolean(latestSha) &&
    Boolean(info.sha) &&
    info.sha !== 'local' &&
    latestSha !== info.sha;
  const updateAvailable = buildNewer || (Number.isNaN(curBuildNum) ? shaDifferent : false);

  return {
    mode: 'ios-ipa',
    repo: info.repo,
    branch: 'main',
    currentVersion: info.version,
    currentBuild: info.build,
    currentSha: info.sha,
    latestBuild,
    latestSha,
    latestCommitMessage,
    latestDate,
    ipaSizeBytes,
    commitsBehind: updateAvailable ? 1 : 0,
    pendingCommits:
      updateAvailable && latestSha && latestCommitMessage
        ? [`${latestSha} ${latestCommitMessage}`]
        : [],
    updateAvailable,
    fetchError,
    ipaDownloadUrl,
    altstoreSourceUrl: sourceFallback,
    releasesUrl,
    checkedAt: new Date().toISOString(),
  };
}

export async function checkAppUpdate(): Promise<UpdateStatus> {
  if (!standaloneMode) {
    try {
      return await request<UpdateStatus>('/api/update/status');
    } catch (err) {
      if (!isNetworkFallback(err)) throw err;
      standaloneMode = true;
    }
  }
  return fetchDirectGitHubUpdateStatus();
}

export async function pullAndUpdateFromGitHub(
  options?: { autoStash?: boolean }
): Promise<UpdateApplyResult> {
  if (standaloneMode) {
    throw new Error(
      'On iPhone, install the latest RevolutBudget.ipa via Download, SideStore, or AltStore.'
    );
  }
  return request<UpdateApplyResult>('/api/update', {
    method: 'POST',
    body: JSON.stringify({ autoStash: Boolean(options?.autoStash) }),
  });
}

export function subscribeRealtimeSync(
  member: string,
  device: string,
  onState: (state: AppState) => void,
  onPresence: (presence: PresenceClient[]) => void,
  onAppUpdated?: (info: { newSha: string; commitsPulled: number }) => void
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

  es.addEventListener('app_updated', (event) => {
    try {
      const data = JSON.parse((event as MessageEvent).data);
      onAppUpdated?.(data);
    } catch {
      // ignore
    }
  });

  return () => {
    es.close();
  };
}
