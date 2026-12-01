import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  SlidersHorizontal,
  Users,
  Edit3,
  X,
  FolderTree,
} from 'lucide-react';
import type { AppState } from '../types';
import { formatCompactMoney, formatMoney, renderCategoryIcon } from '../utils/format';

export type BreakdownSubTab = 'categories' | 'subcategories' | 'people';

interface BreakdownScreenProps {
  state: AppState;
  initialTab?: BreakdownSubTab;
  onOpenLimit: (targetId: string, title: string, currentLimit: number, spent: number) => void;
  onChangeSplitRule: (rule: '50/50' | 'Proportional' | 'Custom') => Promise<void>;
  onUpdateSettings: (updates: Record<string, string | number>) => Promise<void>;
  onUpdateMember: (
    id: string,
    payload: { name?: string; monthlyIncome?: number; personalAllowance?: number }
  ) => Promise<void>;
  onGoCategories: () => void;
}

interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

export const BreakdownScreen: React.FC<BreakdownScreenProps> = ({
  state,
  initialTab = 'categories',
  onOpenLimit,
  onChangeSplitRule,
  onUpdateSettings,
  onUpdateMember,
  onGoCategories,
}) => {
  const [subTab, setSubTab] = useState<BreakdownSubTab>(initialTab);
  const [selectedSliceId, setSelectedSliceId] = useState<string | null>(null);
  const [expandedMains, setExpandedMains] = useState<Record<string, boolean>>({});
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editIncome, setEditIncome] = useState('');
  const [editAllowance, setEditAllowance] = useState('');
  const [customPctDraft, setCustomPctDraft] = useState<number>(
    Number(state.settings.DefaultSplitP1Pct ?? 60)
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setCustomPctDraft(Number(state.settings.DefaultSplitP1Pct ?? 60));
  }, [state.settings.DefaultSplitP1Pct]);

  useEffect(() => {
    setSubTab(initialTab);
    setSelectedSliceId(null);
  }, [initialTab]);

  const symbol = state.settings.CurrencySymbol || '$';
  const p1 = state.members[0];
  const p2 = state.members[1];

  const mainCategories = useMemo(
    () =>
      state.categories
        .filter((c) => c.kind === 'Main')
        .sort((a, b) => b.totalSpent - a.totalSpent),
    [state.categories]
  );

  const subCategories = useMemo(
    () =>
      state.categories
        .filter((c) => c.kind === 'Sub')
        .sort((a, b) => b.totalSpent - a.totalSpent),
    [state.categories]
  );

  const donutConfig = useMemo(() => {
    if (subTab === 'people') {
      return {
        centerLabel: 'Total spent',
        total: state.summary.totalSpent,
        slices: state.members.map<DonutSlice>((m) => ({
          id: m.id,
          label: m.name,
          value: m.totalPaid,
          color: m.accentColor,
        })),
      };
    }

    if (subTab === 'subcategories') {
      return {
        centerLabel: 'All subcategories',
        total: state.summary.totalSpent,
        slices: subCategories
          .filter((s) => s.totalSpent > 0)
          .map<DonutSlice>((s) => ({
            id: s.id,
            label: s.subcategory,
            value: s.totalSpent,
            color: s.color,
          })),
      };
    }

    return {
      centerLabel: 'Total spent',
      total: state.summary.totalSpent,
      slices: mainCategories
        .filter((m) => m.totalSpent > 0)
        .map<DonutSlice>((m) => ({
          id: m.id,
          label: m.mainCategory,
          value: m.totalSpent,
          color: m.color,
        })),
    };
  }, [subTab, state.members, state.summary.totalSpent, mainCategories, subCategories]);

  const activeSlice = donutConfig.slices.find((s) => s.id === selectedSliceId);
  const centerLabel = activeSlice ? activeSlice.label : donutConfig.centerLabel;
  const centerValue = activeSlice ? activeSlice.value : donutConfig.total;

  function isMainOpen(name: string) {
    return expandedMains[name] ?? true;
  }

  function toggleMain(name: string) {
    setExpandedMains((prev) => ({ ...prev, [name]: !(prev[name] ?? true) }));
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
    <div className="safe-top min-h-full bg-black px-4 pb-28 text-white">
      <div className="flex items-center justify-between">
        <h1 className="text-[28px] font-bold tracking-tight">Breakdown</h1>
        <button
          onClick={onGoCategories}
          className="flex items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3.5 py-1.5 text-xs font-semibold text-white/85 transition hover:bg-[#2C2C2E]"
        >
          <FolderTree size={13} /> Categories
        </button>
      </div>

      {/* Clean Segmented Tabs */}
      <div className="mt-3.5 flex gap-1.5">
        {(
          [
            ['categories', 'By Category'],
            ['subcategories', 'Subcategories'],
            ['people', 'People'],
          ] as [BreakdownSubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            onClick={() => {
              setSubTab(key);
              setSelectedSliceId(null);
            }}
            className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
              subTab === key
                ? 'bg-[#25262B] text-white'
                : 'bg-transparent text-white/50 hover:text-white/80'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Revolut Segmented Ring Donut */}
      <div className="mt-4 flex flex-col items-center">
        <SegmentedDonut
          slices={donutConfig.slices}
          selectedId={selectedSliceId}
          onSelect={(id) => setSelectedSliceId(selectedSliceId === id ? null : id)}
          centerLabel={centerLabel}
          centerValue={formatCompactMoney(centerValue, symbol)}
        />
      </div>

      {/* TAB 1: GROUPED BY MAIN CATEGORY (e.g. Mortgage -> Repayment, Offset — ZERO dot-path noise!) */}
      {subTab === 'categories' && (
        <div className="mt-5 space-y-3">
          {mainCategories.map((main) => {
            const subs = subCategories.filter((s) => s.mainCategory === main.mainCategory);
            const open = isMainOpen(main.mainCategory);
            const pct = main.monthlyLimit > 0 ? Math.min(100, Math.round(main.pctUsed * 100)) : 0;

            return (
              <div
                key={main.id}
                className="overflow-hidden rounded-[22px] bg-[#141418] ring-1 ring-white/6"
              >
                <div className="p-4">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => toggleMain(main.mainCategory)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: main.color, color: '#05070E' }}
                      >
                        {renderCategoryIcon(main.icon, 18)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[15px] font-bold text-white">
                            {main.mainCategory}
                          </span>
                          {open ? (
                            <ChevronDown size={14} className="shrink-0 text-white/40" />
                          ) : (
                            <ChevronRight size={14} className="shrink-0 text-white/40" />
                          )}
                        </div>
                        <p className="tabular-nums mt-0.5 truncate text-[11.5px] text-white/50">
                          {p1?.name} {formatCompactMoney(main.person1Spent, symbol)} · {p2?.name}{' '}
                          {formatCompactMoney(main.person2Spent, symbol)}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-2">
                      <div className="text-right">
                        <p className="tabular-nums text-[15px] font-bold text-white">
                          {formatCompactMoney(main.totalSpent, symbol)}
                        </p>
                        {main.monthlyLimit > 0 && (
                          <p className="tabular-nums text-[11px] text-white/45">
                            of {formatCompactMoney(main.monthlyLimit, symbol)}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() =>
                          onOpenLimit(
                            main.id,
                            `${main.mainCategory} limit`,
                            main.monthlyLimit,
                            main.totalSpent
                          )
                        }
                        aria-label={`Set limit for ${main.mainCategory}`}
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/65 hover:bg-white/16"
                      >
                        <SlidersHorizontal size={13} />
                      </button>
                    </div>
                  </div>

                  {main.monthlyLimit > 0 && (
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            main.status === 'Over Budget'
                              ? '#F43F5E'
                              : main.status === 'Near Limit'
                              ? '#F59E0B'
                              : main.color,
                        }}
                      />
                    </div>
                  )}
                </div>

                {/* Clean Nested Subcategories (Just "Repayment", "Travel", etc. — grouped by parent!) */}
                {open && subs.length > 0 && (
                  <div className="border-t border-white/6 bg-black/30 px-4 py-1.5 divide-y divide-white/5">
                    {subs.map((sub) => (
                      <button
                        key={sub.id}
                        onClick={() =>
                          onOpenLimit(
                            sub.id,
                            `${sub.subcategory} limit`,
                            sub.monthlyLimit,
                            sub.totalSpent
                          )
                        }
                        className="flex w-full items-center justify-between py-2.5 text-left transition hover:opacity-90"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: sub.color }}
                          />
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-white">
                              {sub.subcategory}
                            </p>
                            <p className="tabular-nums text-[11px] text-white/45">
                              {p1?.name} {formatCompactMoney(sub.person1Spent, symbol)} · {p2?.name}{' '}
                              {formatCompactMoney(sub.person2Spent, symbol)}
                            </p>
                          </div>
                        </div>

                        <div className="ml-2 shrink-0 text-right">
                          <p className="tabular-nums text-[13.5px] font-semibold text-white">
                            {formatCompactMoney(sub.totalSpent, symbol)}
                          </p>
                          {sub.monthlyLimit > 0 && (
                            <p className="tabular-nums text-[10.5px] text-white/45">
                              of {formatCompactMoney(sub.monthlyLimit, symbol)}
                            </p>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: ALL SUBCATEGORIES RANKED CLEANLY */}
      {subTab === 'subcategories' && (
        <div className="mt-5 rounded-[22px] bg-[#141418] px-3 py-1 divide-y divide-white/6">
          {subCategories.map((sub) => {
            const sharePct =
              state.summary.totalSpent > 0
                ? Math.round((sub.totalSpent / state.summary.totalSpent) * 100)
                : 0;
            return (
              <button
                key={sub.id}
                onClick={() =>
                  onOpenLimit(sub.id, `${sub.subcategory} limit`, sub.monthlyLimit, sub.totalSpent)
                }
                className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90"
              >
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${sub.color}26`, color: sub.color }}
                  >
                    {renderCategoryIcon(sub.icon, 16)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{sub.subcategory}</p>
                    <p className="text-xs text-white/45">{sub.mainCategory}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="tabular-nums text-sm font-bold text-white">
                    {formatCompactMoney(sub.totalSpent, symbol)}
                  </p>
                  <p className="tabular-nums text-[11px] text-white/45">{sharePct}%</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* TAB 3: PER-PERSON EXPENDITURE & BEEM PER-EXPENSE SETTLEMENT */}
      {subTab === 'people' && (
        <div className="mt-5 space-y-4">
          <div className="rounded-[22px] bg-gradient-to-br from-[#192865] to-[#131524] p-4 ring-1 ring-white/10">
            <div className="flex items-center gap-2">
              <Users size={15} className="text-sky-400" />
              <span className="text-xs font-semibold text-white/75">Split balance</span>
            </div>

            <p className="mt-2.5 text-xl font-bold text-white">{state.summary.settlementText}</p>
            <p className="mt-1 text-xs text-white/60">
              Calculated from each expense&apos;s custom split · Shared total:{' '}
              {formatMoney(state.summary.sharedSpend, symbol)}
            </p>

            {/* Default Split for New Expenses */}
            <div className="mt-3.5 border-t border-white/10 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-white/55">Default for new</span>
                <div className="flex rounded-full bg-black/40 p-0.5 text-[11px] font-semibold">
                  {(
                    [
                      ['50/50', '50/50'],
                      ['Proportional', 'Income'],
                      ['Custom', 'Custom'],
                    ] as const
                  ).map(([rule, label]) => (
                    <button
                      key={rule}
                      onClick={() => {
                        if (rule === 'Custom') {
                          onUpdateSettings({ SplitRule: 'Custom', DefaultSplitP1Pct: customPctDraft });
                        } else {
                          onChangeSplitRule(rule);
                        }
                      }}
                      className={`rounded-full px-2.5 py-1 transition ${
                        state.settings.SplitRule === rule
                          ? 'bg-white text-black'
                          : 'text-white/60 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {state.settings.SplitRule === 'Custom' && p1 && p2 && (
                <div className="mt-2.5 rounded-xl bg-black/35 p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-sky-300">
                      {p1.name} {customPctDraft}%
                    </span>
                    <span className="text-purple-300">
                      {p2.name} {100 - customPctDraft}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="5"
                    value={customPctDraft}
                    onChange={(e) => setCustomPctDraft(Number(e.target.value))}
                    onMouseUp={() =>
                      onUpdateSettings({ SplitRule: 'Custom', DefaultSplitP1Pct: customPctDraft })
                    }
                    onTouchEnd={() =>
                      onUpdateSettings({ SplitRule: 'Custom', DefaultSplitP1Pct: customPctDraft })
                    }
                    className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
                  />
                </div>
              )}
            </div>
          </div>

          {state.members.map((m) => {
            const trueCost = m.trueShare ?? m.personalSpend + m.fairShare;
            const netLabel =
              m.netSettlement > 0.01
                ? `+${formatCompactMoney(m.netSettlement, symbol)}`
                : m.netSettlement < -0.01
                ? `-${formatCompactMoney(Math.abs(m.netSettlement), symbol)}`
                : 'Settled';
            return (
              <div key={m.id} className="rounded-[22px] bg-[#141418] p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold text-black"
                      style={{ backgroundColor: m.accentColor }}
                    >
                      {m.initials}
                    </div>
                    <div>
                      <p className="text-base font-bold text-white">{m.name}</p>
                      <p className="text-xs text-white/50">
                        Default {Math.round(m.splitWeight * 100)}% · Custom splits active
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
                    aria-label={`Edit ${m.name}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/75 hover:bg-white/18"
                  >
                    <Edit3 size={14} />
                  </button>
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2">
                  <MiniStat label="Paid" value={formatCompactMoney(m.totalPaid, symbol)} />
                  <MiniStat label="Your Share" value={formatCompactMoney(trueCost, symbol)} />
                  <MiniStat label="Balance" value={netLabel} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit Partner Modal */}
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
              <h3 className="text-lg font-bold">Edit Partner</h3>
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
                <label className="text-xs text-white/60">Name</label>
                <input
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-white/60">Monthly Income ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    value={editIncome}
                    onChange={(e) => setEditIncome(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/60">Personal Cap ({symbol})</label>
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
              {busy ? 'Saving...' : 'Save Partner'}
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
  const size = 204;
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
                style={{ opacity: selectedId && !isSelected ? 0.35 : 1 }}
              />
            );
          })}
      </svg>

      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
        <span className="max-w-[125px] truncate text-xs font-medium text-white/55">
          {centerLabel}
        </span>
        <span className="tabular-nums mt-1 text-[26px] leading-tight font-bold tracking-tight text-white">
          {centerValue}
        </span>
      </div>
    </div>
  );
};
