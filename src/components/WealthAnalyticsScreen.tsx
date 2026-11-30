import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  ChevronRight,
  SlidersHorizontal,
  Users,
  Check,
  Sparkles,
  Edit3,
  X,
} from 'lucide-react';
import type { AppState, Budget } from '../types';
import {
  formatCompactMoney,
  formatMoney,
  renderCategoryIcon,
} from '../utils/format';

export type AnalyticsSubTab = 'breakdown' | 'people' | 'spending' | 'assets' | 'liabilities';

interface WealthAnalyticsScreenProps {
  state: AppState;
  initialTab?: AnalyticsSubTab;
  onOpenLimit: (category: string, currentLimit: number, spent: number) => void;
  onAddCategory: (payload: {
    category: string;
    bucket: 'Needs' | 'Wants';
    limit: number;
    icon: string;
    color: string;
  }) => Promise<void>;
  onChangeSplitRule: (rule: '50/50' | 'Proportional') => Promise<void>;
  onUpdateMember: (
    id: string,
    payload: { name?: string; monthlyIncome?: number; personalAllowance?: number }
  ) => Promise<void>;
  onSettleUp: () => Promise<void>;
}

interface DonutSlice {
  id: string;
  label: string;
  sublabel: string;
  value: number;
  color: string;
  iconKey: string;
  extra?: string;
}

export const WealthAnalyticsScreen: React.FC<WealthAnalyticsScreenProps> = ({
  state,
  initialTab = 'breakdown',
  onOpenLimit,
  onAddCategory,
  onChangeSplitRule,
  onUpdateMember,
  onSettleUp,
}) => {
  const [subTab, setSubTab] = useState<AnalyticsSubTab>(initialTab);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
    setSelectedSliceId(null);
  }, [initialTab]);
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatBucket, setNewCatBucket] = useState<'Needs' | 'Wants'>('Wants');
  const [newCatLimit, setNewCatLimit] = useState('250');
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIncome, setEditIncome] = useState('');
  const [editAllowance, setEditAllowance] = useState('');
  const [busy, setBusy] = useState(false);

  const symbol = state.settings.CurrencySymbol || '$';
  const p1 = state.members[0];
  const p2 = state.members[1];

  // Build Revolut Screen 6 Segmented Donut Data depending on active sub-tab
  const donutConfig = useMemo(() => {
    if (subTab === 'assets') {
      const groups = ['Cash', 'Pocket', 'Invest', 'Crypto'];
      const colors: Record<string, string> = {
        Cash: '#38BDF8',
        Pocket: '#34D399',
        Invest: '#818CF8',
        Crypto: '#C084FC',
      };
      const slices: DonutSlice[] = groups
        .map((grp) => {
          const accs = state.accounts.filter((a) => a.categoryGroup === grp);
          const value = accs.reduce((s, a) => s + Math.max(0, a.currentBalance), 0);
          return {
            id: grp,
            label: grp,
            sublabel: `${accs.length} ${accs.length === 1 ? 'Account' : 'Accounts'}`,
            value,
            color: colors[grp],
            iconKey: grp,
          };
        })
        .filter((s) => s.value > 0);
      return {
        centerLabel: 'Total assets',
        total: state.summary.totalAssets,
        slices,
      };
    }

    if (subTab === 'liabilities') {
      const liabs = state.accounts.filter((a) => a.categoryGroup === 'Liability');
      const slices: DonutSlice[] = liabs.map((a) => ({
        id: a.id,
        label: a.name,
        sublabel: `${a.owner} · ••${a.last4}`,
        value: Math.max(0, a.currentBalance),
        color: a.accentColor || '#F43F5E',
        iconKey: 'liability',
      }));
      return {
        centerLabel: 'Total liabilities',
        total: state.summary.totalLiabilities,
        slices,
      };
    }

    if (subTab === 'people') {
      const slices: DonutSlice[] = state.members.map((m) => ({
        id: m.id,
        label: m.name,
        sublabel: `Shared ${formatCompactMoney(m.sharedPaid, symbol)} · Own ${formatCompactMoney(m.personalSpend, symbol)}`,
        value: m.totalPaid,
        color: m.accentColor,
        iconKey: 'wallet',
      }));
      return {
        centerLabel: 'Combined spend',
        total: state.summary.monthlySpending,
        slices,
      };
    }

    // Spending or Breakdown -> categories
    const slices: DonutSlice[] = [...state.budgets]
      .sort((a, b) => b.spent - a.spent)
      .map((b) => {
        const txCount = state.transactions.filter(
          (tx) => tx.type === 'Expense' && tx.category === b.category
        ).length;
        return {
          id: b.category,
          label: b.category,
          sublabel: `${txCount} ${txCount === 1 ? 'transaction' : 'transactions'}`,
          value: b.spent,
          color: b.color,
          iconKey: b.icon,
          extra: b.status,
        };
      });

    return {
      centerLabel: 'Spent this month',
      total: state.summary.monthlySpending,
      slices,
    };
  }, [state, subTab, symbol]);

  const activeSlice = donutConfig.slices.find((s) => s.id === selectedSliceId);
  const centerTitle = activeSlice ? activeSlice.label : donutConfig.centerLabel;
  const centerAmount = activeSlice ? activeSlice.value : donutConfig.total;

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCatName.trim()) return;
    setBusy(true);
    try {
      const palette = ['#38BDF8', '#C084FC', '#34D399', '#FB923C', '#F472B6', '#FBBF24'];
      await onAddCategory({
        category: newCatName.trim(),
        bucket: newCatBucket,
        limit: Number(newCatLimit) || 200,
        icon: 'tag',
        color: palette[state.budgets.length % palette.length],
      });
      setNewCatName('');
      setShowAddCat(false);
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveMember(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMemberId) return;
    setBusy(true);
    try {
      await onUpdateMember(editingMemberId, {
        name: editName.trim(),
        monthlyIncome: Number(editIncome) || 0,
        personalAllowance: Number(editAllowance) || 0,
      });
      setEditingMemberId(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-full bg-black px-4 pt-5 pb-28 text-white">
      {/* Revolut Screen 6 Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight">Total wealth</h1>
        <button
          onClick={() =>
            onOpenLimit('__OVERALL__', state.summary.budgetLimit, state.summary.monthlySpending)
          }
          className="flex items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3.5 py-1.5 text-xs font-semibold text-white/90 transition hover:bg-[#2C2C2E]"
        >
          <SlidersHorizontal size={13} />
          Limit
        </button>
      </div>

      {/* Segmented Pill Tabs (Screen 6 Assets / Liabilities + Breakdown / People) */}
      <div className="no-scrollbar mt-3.5 flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ['breakdown', 'Breakdown'],
            ['people', 'People'],
            ['spending', 'Spending'],
            ['assets', 'Assets'],
            ['liabilities', 'Liabilities'],
          ] as [AnalyticsSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              setSubTab(key);
              setSelectedSliceId(null);
            }}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
              subTab === key
                ? 'bg-[#25262B] text-white'
                : 'bg-transparent text-white/50 hover:text-white/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Iconic Revolut Segmented Ring Donut Chart (Screen 6) */}
      <div className="mt-4 flex flex-col items-center">
        <SegmentedDonut
          slices={donutConfig.slices}
          selectedId={selectedSliceId}
          onSelect={(id) => setSelectedSliceId(selectedSliceId === id ? null : id)}
          centerLabel={centerTitle}
          centerValue={formatCompactMoney(centerAmount, symbol)}
        />
      </div>

      {/* TAB 1: FULL BUDGET SHEET BREAKDOWN (50/30/20 + Category × Person Matrix) */}
      {subTab === 'breakdown' && (
        <div className="mt-5 space-y-4">
          {/* 50/30/20 Rule Breakdown */}
          <div className="rounded-[22px] bg-[#141417] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={15} className="text-sky-400" />
                <h2 className="text-sm font-bold">50 / 30 / 20 Budget Rule</h2>
              </div>
              <span className="text-[11px] text-white/50">
                Income {formatCompactMoney(state.summary.monthlyIncome, symbol)}
              </span>
            </div>
            <div className="space-y-3">
              {state.breakdown.rule503020.map((row, idx) => {
                const colors = ['#38BDF8', '#C084FC', '#34D399'];
                const barColor = colors[idx % colors.length];
                const pctWidth = Math.min(100, Math.round(row.actualPct * 100));
                return (
                  <div key={row.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white/90">{row.label}</span>
                      <span className="tabular-nums font-semibold text-white">
                        {formatCompactMoney(row.actualAmount, symbol)}{' '}
                        <span className="font-normal text-white/45">
                          ({Math.round(row.actualPct * 100)}% / target {Math.round(row.targetPct * 100)}%)
                        </span>
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pctWidth}%`, backgroundColor: barColor }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Category × Person Expenditure Breakdown Matrix */}
          <div className="rounded-[22px] bg-[#141417] p-4">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold">Category × Person Breakdown</h2>
                <p className="text-[11px] text-white/45">
                  Tap any category to edit its monthly limit
                </p>
              </div>
              <button
                onClick={() => setShowAddCat(true)}
                className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white hover:bg-white/18"
              >
                <Plus size={13} /> Add
              </button>
            </div>

            <div className="divide-y divide-white/6">
              {state.budgets.map((b: Budget) => {
                const pct = Math.min(100, Math.round(b.pctUsed * 100));
                return (
                  <button
                    key={b.category}
                    onClick={() => onOpenLimit(b.category, b.monthlyLimit, b.spent)}
                    className="w-full py-3.5 text-left transition hover:opacity-95"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-9 w-9 items-center justify-center rounded-full"
                          style={{ backgroundColor: `${b.color}26`, color: b.color }}
                        >
                          {renderCategoryIcon(b.icon, 17)}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-white">
                              {b.category}
                            </span>
                            <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-white/55">
                              {b.bucket}
                            </span>
                          </div>
                          {/* Per-person micro pills */}
                          <div className="mt-1 flex items-center gap-2 text-[11px] text-white/60">
                            {p1 && (
                              <span className="tabular-nums flex items-center gap-1">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: p1.accentColor }}
                                />
                                {p1.name}: {formatCompactMoney(b.person1Spent, symbol)}
                              </span>
                            )}
                            {p2 && (
                              <span className="tabular-nums flex items-center gap-1">
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: p2.accentColor }}
                                />
                                {p2.name}: {formatCompactMoney(b.person2Spent, symbol)}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="tabular-nums text-sm font-bold text-white">
                          {formatCompactMoney(b.spent, symbol)}
                          <span className="text-xs font-normal text-white/45">
                            {' '}
                            / {formatCompactMoney(b.monthlyLimit, symbol)}
                          </span>
                        </p>
                        <span
                          className={`mt-0.5 inline-block text-[11px] font-semibold ${
                            b.status === 'Over Budget'
                              ? 'text-rose-400'
                              : b.status === 'Near Limit'
                              ? 'text-amber-400'
                              : 'text-emerald-400'
                          }`}
                        >
                          {b.remaining >= 0
                            ? `${formatCompactMoney(b.remaining, symbol)} left`
                            : `${formatCompactMoney(Math.abs(b.remaining), symbol)} over`}
                        </span>
                      </div>
                    </div>

                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            b.status === 'Over Budget'
                              ? '#F43F5E'
                              : b.status === 'Near Limit'
                              ? '#F59E0B'
                              : b.color,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PER-PERSON EXPENDITURE & FAIR-SHARE SETTLEMENT */}
      {subTab === 'people' && (
        <div className="mt-5 space-y-4">
          {/* Live Settlement Card */}
          <div className="rounded-[22px] bg-gradient-to-br from-[#192865] to-[#131524] p-4 ring-1 ring-white/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-sky-400" />
                <span className="text-xs font-semibold tracking-wide text-white/75 uppercase">
                  Fair-Share Settlement
                </span>
              </div>
              <div className="flex rounded-full bg-black/40 p-0.5 text-[11px] font-semibold">
                {(['50/50', 'Proportional'] as const).map((rule) => (
                  <button
                    key={rule}
                    onClick={() => onChangeSplitRule(rule)}
                    className={`rounded-full px-2.5 py-1 transition ${
                      state.settings.SplitRule === rule
                        ? 'bg-white text-black'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {rule}
                  </button>
                ))}
              </div>
            </div>

            <p className="mt-3 text-xl font-bold text-white">
              {state.breakdown.settlementText}
            </p>
            <p className="mt-1 text-xs text-white/60">
              Shared pool this month:{' '}
              <span className="font-semibold text-white">
                {formatMoney(
                  state.breakdown.totalSharedExpense ??
                    state.members.reduce((s, m) => s + m.sharedPaid, 0),
                  symbol
                )}
              </span>{' '}
              ({state.settings.SplitRule === 'Proportional'
                ? 'split proportionally by monthly income'
                : 'split evenly 50/50'})
            </p>

            {state.breakdown.settlementText !== 'All settled up!' && (
              <button
                onClick={onSettleUp}
                className="mt-3.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-white py-2.5 text-xs font-bold text-black transition active:scale-[0.98]"
              >
                <Check size={15} strokeWidth={2.5} /> Record Settlement Transfer
              </button>
            )}
          </div>

          {/* Individual Person Breakdown Cards */}
          {state.members.map((m) => {
            const trueCost = m.personalSpend + m.fairShare;
            const allowancePct =
              m.personalAllowance > 0
                ? Math.min(100, Math.round((m.personalSpend / m.personalAllowance) * 100))
                : 0;
            return (
              <div key={m.id} className="rounded-[22px] bg-[#141417] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-11 w-11 items-center justify-center rounded-full text-sm font-bold text-black"
                      style={{ backgroundColor: m.accentColor }}
                    >
                      {m.initials}
                    </div>
                    <div>
                      <p className="text-base font-bold text-white">{m.name}</p>
                      <p className="text-xs text-white/50">
                        Income {formatCompactMoney(m.monthlyIncome, symbol)} ·{' '}
                        {Math.round(m.splitWeight * 100)}% split share
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setEditingMemberId(m.id);
                      setEditName(m.name);
                      setEditIncome(String(m.monthlyIncome));
                      setEditAllowance(String(m.personalAllowance));
                    }}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/18"
                    title={`Edit ${m.name}`}
                  >
                    <Edit3 size={14} />
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2">
                  <MiniStat label="Total Paid" value={formatCompactMoney(m.totalPaid, symbol)} />
                  <MiniStat label="Shared Paid" value={formatCompactMoney(m.sharedPaid, symbol)} />
                  <MiniStat label="True Cost" value={formatCompactMoney(trueCost, symbol)} />
                </div>

                <div className="mt-3.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-white/60">Personal allowance used</span>
                    <span className="tabular-nums font-semibold">
                      {formatCompactMoney(m.personalSpend, symbol)} /{' '}
                      {formatCompactMoney(m.personalAllowance, symbol)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${allowancePct}%`, backgroundColor: m.accentColor }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* TABS 3, 4, 5: REVOLUT SCREEN 6 GROUPED BREAKDOWN LIST (Spending / Assets / Liabilities) */}
      {(subTab === 'spending' || subTab === 'assets' || subTab === 'liabilities') && (
        <div className="mt-5 rounded-[22px] bg-[#161618] p-2">
          {donutConfig.slices.length === 0 ? (
            <p className="py-8 text-center text-sm text-white/50">No items yet</p>
          ) : (
            <div className="divide-y divide-white/6">
              {donutConfig.slices.map((s) => {
                const pct =
                  donutConfig.total > 0 ? Math.round((s.value / donutConfig.total) * 100) : 0;
                const isSelected = selectedSliceId === s.id;
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      if (subTab === 'spending') {
                        const b = state.budgets.find((x) => x.category === s.id);
                        if (b) onOpenLimit(b.category, b.monthlyLimit, b.spent);
                      } else {
                        setSelectedSliceId(isSelected ? null : s.id);
                      }
                    }}
                    className={`flex w-full items-center justify-between rounded-2xl px-3 py-3 text-left transition ${
                      isSelected ? 'bg-white/10' : 'hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-10 w-10 items-center justify-center rounded-full"
                        style={{ backgroundColor: s.color, color: '#05070E' }}
                      >
                        {renderCategoryIcon(s.iconKey, 18)}
                      </div>
                      <div>
                        <p className="text-[15px] font-semibold text-white">{s.label}</p>
                        <p className="text-xs text-white/50">{s.sublabel}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="text-right">
                        <p className="tabular-nums text-[15px] font-semibold text-white">
                          {formatCompactMoney(s.value, symbol)}
                        </p>
                        <p className="tabular-nums text-xs text-white/50">{pct}%</p>
                      </div>
                      {subTab === 'spending' && (
                        <ChevronRight size={16} className="text-white/35" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add Category Modal */}
      {showAddCat && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
          onClick={() => setShowAddCat(false)}
        >
          <form
            onSubmit={handleCreateCategory}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[28px] bg-[#16161A] p-5 pb-8 sm:rounded-[28px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">New Budget Category</h3>
              <button
                type="button"
                onClick={() => setShowAddCat(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-white/60">Category Name</label>
                <input
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="e.g., Pets, Travel, Gifts"
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-white/60">50/30/20 Bucket</label>
                  <select
                    value={newCatBucket}
                    onChange={(e) => setNewCatBucket(e.target.value as 'Needs' | 'Wants')}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-3 py-3 text-sm text-white outline-none"
                  >
                    <option value="Needs">Needs (50%)</option>
                    <option value="Wants">Wants (30%)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-white/60">Monthly Limit ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="10"
                    value={newCatLimit}
                    onChange={(e) => setNewCatLimit(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </div>
            <button
              disabled={busy}
              className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-bold text-black disabled:opacity-50"
            >
              {busy ? 'Saving to Sheet...' : 'Create Category'}
            </button>
          </form>
        </div>
      )}

      {/* Edit Member Profile Modal */}
      {editingMemberId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
          onClick={() => setEditingMemberId(null)}
        >
          <form
            onSubmit={handleSaveMember}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[28px] bg-[#16161A] p-5 pb-8 sm:rounded-[28px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Edit Partner Profile</h3>
              <button
                type="button"
                onClick={() => setEditingMemberId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-medium text-white/60">Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-white/60">Monthly Income ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    value={editIncome}
                    onChange={(e) => setEditIncome(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-white/60">Personal Allowance ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    value={editAllowance}
                    onChange={(e) => setEditAllowance(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </div>
            <button
              disabled={busy}
              className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-bold text-black disabled:opacity-50"
            >
              {busy ? 'Updating...' : 'Save Partner Details'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

const MiniStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl bg-black/45 px-2.5 py-2 text-center">
    <p className="text-[10px] text-white/45">{label}</p>
    <p className="tabular-nums mt-0.5 text-xs font-bold text-white">{value}</p>
  </div>
);

const SegmentedDonut: React.FC<{
  slices: DonutSlice[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  centerLabel: string;
  centerValue: string;
}> = ({ slices, selectedId, onSelect, centerLabel, centerValue }) => {
  const size = 216;
  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2 - 6;
  const circumference = 2 * Math.PI * radius;
  const positiveSlices = slices.filter((s) => s.value > 0);
  const total = positiveSlices.reduce((sum, s) => sum + s.value, 0);
  const gap = positiveSlices.length > 1 ? 6 : 0;

  let cumulative = 0;

  return (
    <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1C1C22"
          strokeWidth={strokeWidth}
        />
        {total > 0 &&
          positiveSlices.map((slice) => {
            const rawLength = (slice.value / total) * circumference;
            const visibleLength = Math.max(3, rawLength - gap);
            const dashOffset = -cumulative;
            cumulative += rawLength;
            const isSelected = selectedId === slice.id;

            return (
              <circle
                key={slice.id}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                fill="none"
                stroke={slice.color}
                strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                strokeDasharray={`${visibleLength} ${circumference - visibleLength}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
                onClick={() => onSelect(slice.id)}
                className="cursor-pointer transition-all duration-300"
                style={{
                  opacity: selectedId && !isSelected ? 0.35 : 1,
                }}
              />
            );
          })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="max-w-[130px] truncate text-xs font-medium text-white/55">
          {centerLabel}
        </span>
        <span className="tabular-nums mt-1 text-[28px] leading-tight font-bold tracking-tight text-white">
          {centerValue}
        </span>
      </div>
    </div>
  );
};
