import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  PieChart,
  Plus,
  FolderTree,
  LayoutGrid,
  Smartphone,
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { ActiveTab, AppState, Expenditure, Perspective, PresenceClient, SplitMode } from './types';
import {
  connectSheetsWebApp,
  createCategory,
  createExpenditure,
  fetchState,
  removeCategory,
  removeExpenditure,
  saveBudgetLimit,
  subscribeRealtimeSync,
  syncWithSheets,
  updateAppSettings,
  updateCategory,
  updateExpenditure,
  updateMemberProfile,
} from './api';
import { detectDeviceLabel, formatCompactMoney, formatMoney } from './utils/format';
import { HomeScreen } from './components/HomeScreen';
import { BreakdownScreen, type BreakdownSubTab } from './components/BreakdownScreen';
import { CategoriesManagerScreen } from './components/CategoriesManagerScreen';
import { SheetsHubScreen } from './components/SheetsHubScreen';
import { AddExpenditureModal } from './components/AddExpenditureModal';
import { SetLimitModal } from './components/SetLimitModal';
import { PairPhoneModal } from './components/PairPhoneModal';
import { ExpendituresLedgerModal } from './components/ExpendituresLedgerModal';
import { SetupScreen } from './components/SetupScreen';

const SETUP_DONE_KEY = 'revolut_budget_setup_done_v1';

function resolveInitialSetupOpen(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.get('setup') === '1') return true;
  // QR-paired partner phones jump straight into the live synced app!
  if (params.get('member')) {
    localStorage.setItem(SETUP_DONE_KEY, '1');
    return false;
  }
  return localStorage.getItem(SETUP_DONE_KEY) !== '1';
}

function resolveInitialMember(): string {
  const params = new URLSearchParams(window.location.search);
  const fromUrl = params.get('member');
  if (fromUrl) {
    localStorage.setItem('revolut_budget_member', fromUrl);
    return fromUrl;
  }
  return localStorage.getItem('revolut_budget_member') || 'Alex';
}

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  const [breakdownTab, setBreakdownTab] = useState<BreakdownSubTab>('categories');
  const [activeMember, setActiveMember] = useState<string>(resolveInitialMember);
  const [perspective, setPerspective] = useState<Perspective>('all');
  const [presence, setPresence] = useState<PresenceClient[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [expModal, setExpModal] = useState<{
    open: boolean;
    editing?: Expenditure | null;
    initialFullPath?: string;
  }>({ open: false });

  const [limitModal, setLimitModal] = useState<{
    targetId: string;
    title: string;
    currentLimit: number;
    spent: number;
  } | null>(null);

  const [showPairModal, setShowPairModal] = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [showSetup, setShowSetup] = useState<boolean>(resolveInitialSetupOpen);

  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    viewportRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pairedWebApp = params.get('webapp');
    const pairedMember = params.get('member');

    const init = pairedWebApp
      ? connectSheetsWebApp(pairedWebApp).catch(() => fetchState(false))
      : fetchState(false);

    init
      .then((data) => {
        setState(data);
        if (data.presence) setPresence(data.presence);
        if (pairedMember) {
          showToast(`Paired as ${pairedMember} · Live sync active`);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to connect to API'))
      .finally(() => setLoading(false));
  }, [showToast]);

  useEffect(() => {
    const device = detectDeviceLabel();
    const unsub = subscribeRealtimeSync(
      activeMember,
      device,
      (nextState) => setState(nextState),
      (nextPresence) => setPresence(nextPresence),
      (info) => {
        showToast(`Updated from GitHub (${info.newSha}) — reloading...`);
        setTimeout(() => window.location.reload(), 1200);
      }
    );
    return unsub;
  }, [activeMember, showToast]);

  useEffect(() => {
    if (!state?.connection.connected) return;
    const timer = setInterval(() => {
      fetchState(true).then(setState).catch(() => {});
    }, 25000);
    return () => clearInterval(timer);
  }, [state?.connection.connected]);

  function handleSelectLocalMember(name: string) {
    setActiveMember(name);
    localStorage.setItem('revolut_budget_member', name);
    showToast(`Switched profile to ${name}`);
  }

  function handleCycleMember() {
    if (!state || state.members.length < 2) return;
    const idx = state.members.findIndex((m) => m.name === activeMember);
    const next = state.members[(idx + 1) % state.members.length];
    handleSelectLocalMember(next.name);
  }

  async function handleSaveExpenditure(payload: {
    id?: string;
    title: string;
    mainCategory: string;
    subcategory: string;
    amount: number;
    date: string;
    paidBy: string;
    scope: 'Shared' | 'Personal';
    splitMode: SplitMode;
    splits: Record<string, number>;
    splitValues?: Record<string, number>;
    note: string;
  }) {
    const next = payload.id
      ? await updateExpenditure(payload.id, payload)
      : await createExpenditure(payload);
    setState(next);
    const label = payload.subcategory
      ? `${payload.subcategory} (${payload.mainCategory})`
      : payload.mainCategory;
    showToast(payload.id ? `Updated ${payload.title}` : `Saved to ${label}`);
  }

  async function handleDeleteExpenditure(id: string) {
    const next = await removeExpenditure(id);
    setState(next);
    showToast('Expenditure deleted');
  }

  async function handleCreateCategory(payload: Parameters<typeof createCategory>[0]) {
    const next = await createCategory(payload);
    setState(next);
    const label =
      payload.kind === 'Sub'
        ? `${payload.subcategory} under ${payload.mainCategory}`
        : payload.mainCategory;
    showToast(`Added ${label}`);
  }

  async function handleUpdateCategory(id: string, payload: Parameters<typeof updateCategory>[1]) {
    const next = await updateCategory(id, payload);
    setState(next);
    showToast('Category updated');
  }

  async function handleDeleteCategory(id: string) {
    const next = await removeCategory(id);
    setState(next);
    showToast('Category deleted');
  }

  async function handleSaveLimit(limit: number) {
    if (!limitModal) return;
    const next = await saveBudgetLimit(limitModal.targetId, limit);
    setState(next);
    showToast(`Limit set to ${formatCompactMoney(limit, next.settings.CurrencySymbol)}`);
  }

  async function handleUpdateMember(
    id: string,
    payload: { name?: string; monthlyIncome?: number; personalAllowance?: number }
  ) {
    const oldMember = state?.members.find((m) => m.id === id);
    const next = await updateMemberProfile(id, payload);
    setState(next);
    if (oldMember && payload.name && activeMember === oldMember.name) {
      setActiveMember(payload.name);
      localStorage.setItem('revolut_budget_member', payload.name);
    }
    showToast('Partner updated');
  }

  async function handleUpdateSettings(updates: Record<string, string | number>) {
    const next = await updateAppSettings(updates);
    setState(next);
    showToast('Preferences saved');
  }

  async function handleSyncSheets() {
    const next = await syncWithSheets();
    setState(next);
    showToast('Synced with Google Sheets');
  }

  async function handleConnectWebApp(url: string) {
    const next = await connectSheetsWebApp(url);
    setState(next);
  }

  async function handleImportPairLink(rawLink: string) {
    let parsed: URL;
    try {
      parsed = new URL(rawLink);
    } catch {
      throw new Error('Paste a valid revolutbudget://pair or https:// link');
    }
    const member = parsed.searchParams.get('member');
    const webapp = parsed.searchParams.get('webapp');
    if (!member && !webapp) {
      throw new Error('Link does not contain partner or Google Sheet sync details');
    }
    if (member) {
      handleSelectLocalMember(member);
    }
    if (webapp) {
      const next = await connectSheetsWebApp(webapp);
      setState(next);
      showToast(`Paired & synced with Google Sheets${member ? ` as ${member}` : ''}`);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black text-white">
        <div className="text-4xl font-extrabold tracking-tight">Revolut</div>
        <p className="mt-2 text-xs text-white/45">Loading your expenditure budget...</p>
      </div>
    );
  }

  if (error || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-bold">Revolut Budget</h1>
        <p className="mt-2 text-sm text-rose-400">{error || 'Unable to load state'}</p>
        <button
          onClick={() => window.location.reload()}
          className="mt-4 rounded-full bg-white px-6 py-2.5 text-sm font-bold text-black"
        >
          Retry
        </button>
      </div>
    );
  }

  const symbol = state.settings.CurrencySymbol || '$';
  const mainCategories = state.categories.filter((c) => c.kind === 'Main');

  return (
    <div className="min-h-screen bg-[#05060B] text-white lg:flex lg:items-center lg:justify-center lg:gap-8 lg:px-8 lg:py-6">
      {/* Main Revolut App Phone Canvas */}
      <div className="relative mx-auto flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-black shadow-[0_30px_100px_rgba(16,42,140,0.45)] lg:h-[852px] lg:rounded-[44px] lg:border lg:border-white/15">
        <div ref={viewportRef} className="no-scrollbar flex-1 overflow-y-auto">
          {activeTab === 'home' && (
            <HomeScreen
              state={state}
              activeMember={activeMember}
              perspective={perspective}
              presence={presence}
              onChangePerspective={setPerspective}
              onSwitchActiveMember={handleCycleMember}
              onOpenAdd={(path) => setExpModal({ open: true, editing: null, initialFullPath: path })}
              onOpenEdit={(exp) => setExpModal({ open: true, editing: exp })}
              onOpenLimit={(targetId, title, currentLimit, spent) =>
                setLimitModal({ targetId, title, currentLimit, spent })
              }
              onOpenPair={() => setShowPairModal(true)}
              onOpenLedger={() => setShowLedger(true)}
              onGoBreakdown={(tab) => {
                if (tab) setBreakdownTab(tab);
                setActiveTab('breakdown');
              }}
              onGoCategories={() => setActiveTab('categories')}
            />
          )}

          {activeTab === 'breakdown' && (
            <BreakdownScreen
              state={state}
              initialTab={breakdownTab}
              onOpenLimit={(targetId, title, currentLimit, spent) =>
                setLimitModal({ targetId, title, currentLimit, spent })
              }
              onChangeSplitRule={(rule) => handleUpdateSettings({ SplitRule: rule })}
              onUpdateSettings={handleUpdateSettings}
              onUpdateMember={handleUpdateMember}
              onGoCategories={() => setActiveTab('categories')}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesManagerScreen
              state={state}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
              onDeleteCategory={handleDeleteCategory}
              onOpenAddWithCategory={(path) =>
                setExpModal({ open: true, editing: null, initialFullPath: path })
              }
            />
          )}

          {activeTab === 'sheets' && (
            <SheetsHubScreen
              state={state}
              onSync={handleSyncSheets}
              onConnectWebApp={handleConnectWebApp}
              onUpdateSettings={handleUpdateSettings}
              onOpenSetup={() => setShowSetup(true)}
            />
          )}
        </div>

        {/* Floating Live Toast */}
        {toast && (
          <div className="pointer-events-none absolute bottom-22 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-xs font-bold text-black shadow-2xl">
            {toast}
          </div>
        )}

        {/* Simplified 5-Slot Revolut Bottom Dock (Center Prominent + Add Expenditure!) */}
        <nav className="revolut-dock absolute right-0 bottom-0 left-0 z-30 grid grid-cols-5 items-center px-2 pt-2">
          <DockButton
            active={activeTab === 'home'}
            label="Home"
            onClick={() => setActiveTab('home')}
            icon={<span className="text-[19px] leading-none font-black tracking-tighter">R</span>}
          />
          <DockButton
            active={activeTab === 'breakdown'}
            label="Breakdown"
            onClick={() => setActiveTab('breakdown')}
            icon={<PieChart size={19} />}
          />
          <div className="flex justify-center">
            <button
              onClick={() => setExpModal({ open: true, editing: null })}
              aria-label="Add expenditure"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-black shadow-[0_6px_22px_rgba(56,189,248,0.45)] transition hover:scale-105 active:scale-95"
            >
              <Plus size={22} strokeWidth={2.8} />
            </button>
          </div>
          <DockButton
            active={activeTab === 'categories'}
            label="Categories"
            onClick={() => setActiveTab('categories')}
            icon={<FolderTree size={19} />}
          />
          <DockButton
            active={activeTab === 'sheets'}
            label="Sheets"
            onClick={() => setActiveTab('sheets')}
            icon={<LayoutGrid size={19} />}
          />
        </nav>
      </div>

      {/* Desktop Companion Live Hub */}
      <aside className="hidden w-[360px] shrink-0 space-y-4 lg:block">
        <div className="rounded-[28px] border border-white/10 bg-[#0E1019] p-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-sky-400 uppercase">
                Revolut Budget
              </span>
              <h2 className="mt-0.5 text-lg font-bold text-white">
                {state.settings.HouseholdName} · Live Hub
              </h2>
            </div>
            <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <span className="h-2 w-2 rounded-full bg-emerald-400" />
              {presence.length} online
            </span>
          </div>

          <div className="mt-4">
            <p className="text-[11px] font-medium text-white/50">Active phone profile</p>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              {state.members.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleSelectLocalMember(m.name)}
                  className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold transition ${
                    activeMember === m.name
                      ? 'bg-white text-black'
                      : 'bg-white/8 text-white/75 hover:bg-white/14'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: m.accentColor }}
                  />
                  {m.name}&apos;s Phone
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-black/45 p-3">
              <p className="text-[11px] text-white/45">Total Spent</p>
              <p className="tabular-nums mt-1 text-lg font-bold text-white">
                {formatMoney(state.summary.totalSpent, symbol)}
              </p>
              <p className="text-[11px] text-white/45">
                of {formatCompactMoney(state.summary.budgetLimit, symbol)}
              </p>
            </div>
            <div className="rounded-2xl bg-black/45 p-3">
              <p className="text-[11px] text-white/45">Remaining</p>
              <p
                className={`tabular-nums mt-1 text-lg font-bold ${
                  state.summary.budgetRemaining >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatMoney(state.summary.budgetRemaining, symbol)}
              </p>
              <p className="text-[11px] text-white/45">
                {Math.round(state.summary.pctUsed * 100)}% used
              </p>
            </div>
          </div>

          <div className="mt-3 rounded-2xl bg-gradient-to-r from-[#162666] to-[#141728] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white/80">
                <Users size={13} className="text-sky-400" />
                Split balance
              </span>
              <span className="font-bold text-sky-300">{state.summary.settlementText}</span>
            </div>
          </div>

          <div className="mt-4 space-y-2">
            <button
              onClick={() => setShowPairModal(true)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-bold text-black transition hover:bg-white/90"
            >
              <Smartphone size={15} /> Pair Second Phone via QR Code
            </button>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={state.connection.spreadsheetUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-full bg-emerald-500/20 py-2.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/30"
              >
                <FileSpreadsheet size={14} /> Open Sheet <ExternalLink size={12} />
              </a>
              <button
                onClick={() => setShowSetup(true)}
                className="flex items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/18"
              >
                <RefreshCw size={13} /> Run Setup
              </button>
            </div>
          </div>
        </div>

        {/* Main Categories Live Snapshot */}
        <div className="rounded-[28px] border border-white/10 bg-[#0E1019] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-white/70 uppercase">
              Main Categories Rollup
            </h3>
            <button
              onClick={() => setActiveTab('categories')}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              Customize →
            </button>
          </div>
          <div className="space-y-2.5">
            {mainCategories.map((c) => (
              <div key={c.id} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                  <span className="font-semibold text-white/90">{c.mainCategory}</span>
                </div>
                <div className="tabular-nums text-right">
                  <span className="font-bold text-white">
                    {formatCompactMoney(c.totalSpent, symbol)}
                  </span>
                  {c.monthlyLimit > 0 && (
                    <span className="text-white/40">
                      {' '}
                      / {formatCompactMoney(c.monthlyLimit, symbol)}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Modals */}
      {expModal.open && (
        <AddExpenditureModal
          state={state}
          editing={expModal.editing}
          defaultPaidBy={activeMember}
          initialFullPath={expModal.initialFullPath}
          onClose={() => setExpModal({ open: false })}
          onSave={handleSaveExpenditure}
          onDelete={handleDeleteExpenditure}
          onQuickCreateSubcategory={handleCreateCategory}
        />
      )}

      {limitModal && (
        <SetLimitModal
          title={limitModal.title}
          isOverall={limitModal.targetId === '__OVERALL__'}
          currentLimit={limitModal.currentLimit}
          spentThisMonth={limitModal.spent}
          symbol={symbol}
          onClose={() => setLimitModal(null)}
          onSave={handleSaveLimit}
        />
      )}

      {showPairModal && (
        <PairPhoneModal
          state={state}
          activeMember={activeMember}
          presence={presence}
          onClose={() => setShowPairModal(false)}
          onSelectLocalMember={handleSelectLocalMember}
          onImportPairLink={handleImportPairLink}
        />
      )}

      {showLedger && (
        <ExpendituresLedgerModal
          state={state}
          onClose={() => setShowLedger(false)}
          onEditExpenditure={(exp) => setExpModal({ open: true, editing: exp })}
        />
      )}

      {showSetup && (
        <SetupScreen
          state={state}
          activeMember={activeMember}
          onComplete={(selectedMember) => {
            localStorage.setItem(SETUP_DONE_KEY, '1');
            handleSelectLocalMember(selectedMember);
            setShowSetup(false);
          }}
          onUpdateMember={handleUpdateMember}
          onUpdateSettings={handleUpdateSettings}
          onSaveOverallLimit={(limit) =>
            saveBudgetLimit('__OVERALL__', limit).then((next) => setState(next))
          }
          onCreateCategory={handleCreateCategory}
          onConnectWebApp={handleConnectWebApp}
        />
      )}
    </div>
  );
}

const DockButton: React.FC<{
  active: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}> = ({ active, label, icon, onClick }) => (
  <button
    onClick={onClick}
    className={`flex flex-col items-center justify-center gap-1 py-1 transition active:scale-95 ${
      active ? 'text-white' : 'text-white/45 hover:text-white/75'
    }`}
  >
    <div className="flex h-6 items-center justify-center">{icon}</div>
    <span className="text-[10px] font-semibold">{label}</span>
  </button>
);

export default App;
