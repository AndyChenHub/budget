import React, { useCallback, useEffect, useState } from 'react';
import {
  TrendingUp,
  ArrowLeftRight,
  CreditCard,
  LayoutGrid,
  Smartphone,
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  Users,
} from 'lucide-react';
import type { ActiveTab, AppState, Perspective, PresenceClient, Transaction } from './types';
import {
  addBudgetCategory,
  connectSheetsWebApp,
  createAccount,
  createTransaction,
  fetchState,
  removeTransaction,
  saveBudgetLimit,
  subscribeRealtimeSync,
  syncWithSheets,
  updateAppSettings,
  updateMemberProfile,
} from './api';
import { detectDeviceLabel, formatCompactMoney, formatMoney } from './utils/format';
import { HomeScreen } from './components/HomeScreen';
import { WealthAnalyticsScreen, type AnalyticsSubTab } from './components/WealthAnalyticsScreen';
import { CardsPocketsScreen } from './components/CardsPocketsScreen';
import { SheetsHubScreen } from './components/SheetsHubScreen';
import { AddMoveModal } from './components/AddMoveModal';
import { SetLimitModal } from './components/SetLimitModal';
import { PairPhoneModal } from './components/PairPhoneModal';
import { TransactionsLedgerModal } from './components/TransactionsLedgerModal';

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
  const [analyticsInitialTab, setAnalyticsInitialTab] = useState<AnalyticsSubTab>('breakdown');
  const [activeMember, setActiveMember] = useState<string>(resolveInitialMember);
  const [perspective, setPerspective] = useState<Perspective>('all');
  const [presence, setPresence] = useState<PresenceClient[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  // Modals
  const [addModal, setAddModal] = useState<{
    mode: 'Expense' | 'Income' | 'Transfer';
    toAccount?: string;
  } | null>(null);
  const [limitModal, setLimitModal] = useState<{
    category: string;
    currentLimit: number;
    spent: number;
  } | null>(null);
  const [showPairModal, setShowPairModal] = useState(false);
  const [ledgerModal, setLedgerModal] = useState<{
    open: boolean;
    selected?: Transaction | null;
  }>({ open: false });

  const viewportRef = React.useRef<HTMLDivElement>(null);

  useEffect(() => {
    viewportRef.current?.scrollTo({ top: 0 });
  }, [activeTab]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }, []);

  // Load initial state (and auto-apply ?webapp=... if scanned from Partner QR Code!)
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

  // Subscribe to real-time SSE multi-phone updates
  useEffect(() => {
    const device = detectDeviceLabel();
    const unsub = subscribeRealtimeSync(
      activeMember,
      device,
      (nextState) => {
        setState(nextState);
      },
      (nextPresence) => {
        setPresence(nextPresence);
      }
    );
    return unsub;
  }, [activeMember]);

  // Gentle auto-sync if Google Sheets Apps Script is connected
  useEffect(() => {
    if (!state?.connection.connected) return;
    const timer = setInterval(() => {
      fetchState(true)
        .then(setState)
        .catch(() => {});
    }, 25000);
    return () => clearInterval(timer);
  }, [state?.connection.connected]);

  function handleSelectLocalMember(name: string) {
    setActiveMember(name);
    localStorage.setItem('revolut_budget_member', name);
    showToast(`Switched phone profile to ${name}`);
  }

  function handleCycleMember() {
    if (!state || state.members.length < 2) return;
    const idx = state.members.findIndex((m) => m.name === activeMember);
    const next = state.members[(idx + 1) % state.members.length];
    handleSelectLocalMember(next.name);
  }

  async function handleAddTransaction(payload: Parameters<typeof createTransaction>[0]) {
    const next = await createTransaction(payload);
    setState(next);
    showToast(
      payload.type === 'Transfer'
        ? `Moved ${formatCompactMoney(payload.amount, next.settings.CurrencySymbol)}`
        : `Logged ${payload.title} · Synced`
    );
  }

  async function handleDeleteTransaction(id: string) {
    const next = await removeTransaction(id);
    setState(next);
    showToast('Transaction removed');
  }

  async function handleSaveLimit(limit: number) {
    if (!limitModal) return;
    const next = await saveBudgetLimit(limitModal.category, limit);
    setState(next);
    showToast(
      limitModal.category === '__OVERALL__'
        ? `Monthly limit set to ${formatCompactMoney(limit, next.settings.CurrencySymbol)}`
        : `${limitModal.category} limit updated`
    );
  }

  async function handleAddCategory(payload: Parameters<typeof addBudgetCategory>[0]) {
    const next = await addBudgetCategory(payload);
    setState(next);
    showToast(`Added ${payload.category} category`);
  }

  async function handleCreateAccount(payload: Parameters<typeof createAccount>[0]) {
    const next = await createAccount(payload);
    setState(next);
    showToast(`Created ${payload.name} pocket`);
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
    showToast('Partner profile updated');
  }

  async function handleUpdateSettings(updates: Record<string, string | number>) {
    const next = await updateAppSettings(updates);
    setState(next);
    showToast('Preferences saved');
  }

  async function handleSettleUp() {
    if (!state || state.members.length < 2) return;
    const [m1, m2] = state.members;
    const diff = m1.netSettlement;
    if (Math.abs(diff) < 0.01) return;
    const debtor = diff > 0 ? m2 : m1;
    const creditor = diff > 0 ? m1 : m2;
    const fromAcc =
      state.accounts.find((a) => a.owner === debtor.name && a.categoryGroup === 'Cash')?.name ||
      state.accounts[0].name;
    const toAcc =
      state.accounts.find((a) => a.owner === creditor.name && a.categoryGroup === 'Cash')?.name ||
      state.accounts[1]?.name ||
      state.accounts[0].name;
    const amount = Number(Math.abs(diff).toFixed(2));
    const next = await createTransaction({
      type: 'Transfer',
      title: `Settlement: ${debtor.name} -> ${creditor.name}`,
      fromAccount: fromAcc,
      toAccount: toAcc,
      amount,
      date: new Date().toISOString().slice(0, 10),
      paidBy: debtor.name,
      scope: 'Shared',
      note: 'Monthly shared budget settlement',
    });
    setState(next);
    showToast(`Recorded settlement of ${formatMoney(amount, next.settings.CurrencySymbol)}`);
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

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black text-white">
        <div className="text-4xl font-extrabold tracking-tight">Revolut</div>
        <p className="mt-2 text-xs text-white/45">Loading household budget & Google Sheet...</p>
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

  return (
    <div className="min-h-screen bg-[#05060B] text-white lg:flex lg:items-center lg:justify-center lg:gap-8 lg:px-8 lg:py-6">
      {/* Main Revolut App Phone Canvas (Full-bleed 100dvh on mobile, crisp iPhone frame on desktop) */}
      <div className="relative mx-auto flex h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden bg-black shadow-[0_30px_100px_rgba(16,42,140,0.45)] lg:h-[852px] lg:rounded-[44px] lg:border lg:border-white/15">
        {/* Scrollable Screen Viewport */}
        <div ref={viewportRef} className="no-scrollbar flex-1 overflow-y-auto">
          {activeTab === 'home' && (
            <HomeScreen
              state={state}
              activeMember={activeMember}
              perspective={perspective}
              presence={presence}
              onChangePerspective={setPerspective}
              onSwitchActiveMember={handleCycleMember}
              onOpenAdd={(mode) => setAddModal({ mode })}
              onOpenLimit={(category, currentLimit, spent) =>
                setLimitModal({ category, currentLimit, spent })
              }
              onOpenPair={() => setShowPairModal(true)}
              onOpenLedger={() => setLedgerModal({ open: true, selected: null })}
              onSelectTransaction={(tx) => setLedgerModal({ open: true, selected: tx })}
              onGoAnalytics={(tab) => {
                if (tab) setAnalyticsInitialTab(tab);
                setActiveTab('analytics');
              }}
              onGoCards={() => setActiveTab('cards')}
            />
          )}

          {activeTab === 'analytics' && (
            <WealthAnalyticsScreen
              state={state}
              initialTab={analyticsInitialTab}
              onOpenLimit={(category, currentLimit, spent) =>
                setLimitModal({ category, currentLimit, spent })
              }
              onAddCategory={handleAddCategory}
              onChangeSplitRule={(rule) => handleUpdateSettings({ SplitRule: rule })}
              onUpdateMember={handleUpdateMember}
              onSettleUp={handleSettleUp}
            />
          )}

          {activeTab === 'cards' && (
            <CardsPocketsScreen
              state={state}
              onChangeTheme={(theme) => handleUpdateSettings({ CardTheme: theme })}
              onOpenMoveToPocket={(pocketName) =>
                setAddModal({ mode: 'Transfer', toAccount: pocketName })
              }
              onCreateAccount={handleCreateAccount}
            />
          )}

          {activeTab === 'sheets' && (
            <SheetsHubScreen
              state={state}
              onSync={handleSyncSheets}
              onConnectWebApp={handleConnectWebApp}
              onUpdateSettings={handleUpdateSettings}
            />
          )}
        </div>

        {/* Floating Live Toast */}
        {toast && (
          <div className="pointer-events-none absolute bottom-22 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full bg-white px-4 py-2 text-xs font-bold text-black shadow-2xl">
            {toast}
          </div>
        )}

        {/* Authentic Revolut 5-Tab Frosted Bottom Dock (Screen 3) */}
        <nav className="revolut-dock absolute right-0 bottom-0 left-0 z-30 grid grid-cols-5 px-2 pt-2 pb-4">
          <DockButton
            active={activeTab === 'home'}
            label="Home"
            onClick={() => setActiveTab('home')}
            icon={<span className="text-[19px] leading-none font-black tracking-tighter">R</span>}
          />
          <DockButton
            active={activeTab === 'analytics'}
            label="Wealth"
            onClick={() => setActiveTab('analytics')}
            icon={<TrendingUp size={19} />}
          />
          <DockButton
            active={false}
            label="Move"
            onClick={() => setAddModal({ mode: 'Expense' })}
            icon={<ArrowLeftRight size={19} />}
          />
          <DockButton
            active={activeTab === 'cards'}
            label="Cards"
            onClick={() => setActiveTab('cards')}
            icon={<CreditCard size={19} />}
          />
          <DockButton
            active={activeTab === 'sheets'}
            label="Sheets"
            onClick={() => setActiveTab('sheets')}
            icon={<LayoutGrid size={19} />}
          />
        </nav>
      </div>

      {/* Desktop Companion Live Panel (Hidden on Mobile Phones so Phones get pure Revolut UI) */}
      <aside className="hidden w-[360px] shrink-0 space-y-4 lg:block">
        <div className="rounded-[28px] border border-white/10 bg-[#0E1019] p-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold tracking-wider text-sky-400 uppercase">
                Revolut Budget OS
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

          {/* Quick Phone Profile Switcher */}
          <div className="mt-4">
            <p className="text-[11px] font-medium text-white/50">Active device identity</p>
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

          {/* Quick Live KPIs */}
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-black/45 p-3">
              <p className="text-[11px] text-white/45">Monthly Spending</p>
              <p className="tabular-nums mt-1 text-lg font-bold text-white">
                {formatMoney(state.summary.monthlySpending, symbol)}
              </p>
              <p className="text-[11px] text-white/45">
                of {formatCompactMoney(state.summary.budgetLimit, symbol)} limit
              </p>
            </div>
            <div className="rounded-2xl bg-black/45 p-3">
              <p className="text-[11px] text-white/45">Net Worth</p>
              <p className="tabular-nums mt-1 text-lg font-bold text-emerald-400">
                {formatMoney(state.summary.netWorth, symbol)}
              </p>
              <p className="text-[11px] text-white/45">
                {Math.round(state.summary.savingsRate * 100)}% savings rate
              </p>
            </div>
          </div>

          {/* Per-Person Settlement Box */}
          <div className="mt-3 rounded-2xl bg-gradient-to-r from-[#162666] to-[#141728] p-3.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-white/80">
                <Users size={13} className="text-sky-400" />
                Settlement ({state.settings.SplitRule})
              </span>
              <span className="font-bold text-sky-300">{state.breakdown.settlementText}</span>
            </div>
          </div>

          {/* Primary Actions */}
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
                onClick={() => setActiveTab('sheets')}
                className="flex items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-xs font-semibold text-white transition hover:bg-white/18"
              >
                <RefreshCw size={13} /> Sheet Setup
              </button>
            </div>
          </div>
        </div>

        {/* Mini Budget Breakdown Snapshot */}
        <div className="rounded-[28px] border border-white/10 bg-[#0E1019] p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wider text-white/70 uppercase">
              Budget Breakdown Snapshot
            </h3>
            <button
              onClick={() => {
                setAnalyticsInitialTab('breakdown');
                setActiveTab('analytics');
              }}
              className="text-xs font-semibold text-sky-400 hover:text-sky-300"
            >
              Full view →
            </button>
          </div>
          <div className="space-y-2.5">
            {state.budgets.slice(0, 5).map((b) => (
              <div key={b.category} className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="font-medium text-white/85">{b.category}</span>
                </div>
                <div className="tabular-nums text-right">
                  <span className="font-semibold text-white">
                    {formatCompactMoney(b.spent, symbol)}
                  </span>
                  <span className="text-white/40">
                    {' '}
                    / {formatCompactMoney(b.monthlyLimit, symbol)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Modals */}
      {addModal && (
        <AddMoveModal
          state={state}
          initialMode={addModal.mode}
          initialToAccount={addModal.toAccount}
          defaultPaidBy={activeMember}
          onClose={() => setAddModal(null)}
          onSubmit={handleAddTransaction}
        />
      )}

      {limitModal && (
        <SetLimitModal
          category={limitModal.category}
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
        />
      )}

      {ledgerModal.open && (
        <TransactionsLedgerModal
          state={state}
          initialSelected={ledgerModal.selected}
          onClose={() => setLedgerModal({ open: false })}
          onDelete={handleDeleteTransaction}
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
