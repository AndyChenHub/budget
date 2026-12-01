import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Minus,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { AppState, Expenditure, SplitMode } from '../types';
import {
  CATEGORY_COLOR_SWATCHES,
  formatCompactMoney,
  formatMoney,
  renderCategoryIcon,
} from '../utils/format';

interface AddExpenditureModalProps {
  state: AppState;
  editing?: Expenditure | null;
  defaultPaidBy: string;
  initialFullPath?: string;
  onClose: () => void;
  onSave: (payload: {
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
  }) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
  onQuickCreateSubcategory: (payload: {
    kind: 'Sub';
    mainCategory: string;
    subcategory: string;
    monthlyLimit: number;
    color: string;
    icon: string;
  }) => Promise<void>;
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

export const AddExpenditureModal: React.FC<AddExpenditureModalProps> = ({
  state,
  editing,
  defaultPaidBy,
  initialFullPath,
  onClose,
  onSave,
  onDelete,
  onQuickCreateSubcategory,
}) => {
  const p1 = state.members[0];
  const p2 = state.members[1];
  const p1Name = p1?.name || 'Alex';
  const p2Name = p2?.name || 'Sam';
  const p1Color = p1?.accentColor || '#38BDF8';
  const p2Color = p2?.accentColor || '#C084FC';

  const incomeTotal = (p1?.monthlyIncome || 0) + (p2?.monthlyIncome || 0);
  const incomeP1Pct =
    incomeTotal > 0 ? Math.round(((p1?.monthlyIncome || 0) / incomeTotal) * 100) : 50;

  const mainCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Main'),
    [state.categories]
  );
  const subCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Sub'),
    [state.categories]
  );

  const initialCat = useMemo(() => {
    if (editing) {
      return { main: editing.mainCategory, sub: editing.subcategory };
    }
    if (initialFullPath) {
      const found = state.categories.find((c) => c.fullPath === initialFullPath);
      if (found) return { main: found.mainCategory, sub: found.subcategory };
    }
    const defaultSub = subCategories.find((s) => s.subcategory === 'Groceries') || subCategories[0];
    if (defaultSub) return { main: defaultSub.mainCategory, sub: defaultSub.subcategory };
    return { main: mainCategories[0]?.mainCategory || 'Expenditure', sub: '' };
  }, [editing, initialFullPath, state.categories, subCategories, mainCategories]);

  // Initial split state from editing expense OR household default split rule
  const initialSplitState = useMemo(() => {
    const initPaidBy = editing?.paidBy || defaultPaidBy || p1Name;
    if (editing) {
      const mode: SplitMode =
        editing.splitMode || (editing.scope === 'Personal' ? 'full' : 'equal');
      const s1 = editing.splits?.[p1Name] ?? (editing.scope === 'Personal' && editing.paidBy === p1Name ? editing.amount : round2(editing.amount / 2));
      const s2 = editing.splits?.[p2Name] ?? round2(Math.max(0, editing.amount - s1));
      const pct1 =
        editing.splitMode === 'percent' && editing.splitValues?.[p1Name] !== undefined
          ? Math.round(editing.splitValues[p1Name])
          : editing.amount > 0
          ? Math.round((s1 / editing.amount) * 100)
          : 50;
      const sh1 =
        editing.splitMode === 'shares' && editing.splitValues?.[p1Name] !== undefined
          ? Math.max(0, Math.round(editing.splitValues[p1Name]))
          : 1;
      const sh2 =
        editing.splitMode === 'shares' && editing.splitValues?.[p2Name] !== undefined
          ? Math.max(0, Math.round(editing.splitValues[p2Name]))
          : 1;
      const fullWho = s2 <= 0.005 ? p1Name : s1 <= 0.005 ? p2Name : initPaidBy;

      return {
        mode,
        exact1: s1.toFixed(2),
        exact2: s2.toFixed(2),
        pct1,
        sh1,
        sh2,
        fullWho,
      };
    }

    if (state.settings.SplitRule === 'Proportional') {
      return {
        mode: 'percent' as SplitMode,
        exact1: '',
        exact2: '',
        pct1: incomeP1Pct,
        sh1: 1,
        sh2: 1,
        fullWho: initPaidBy,
      };
    }

    if (state.settings.SplitRule === 'Custom') {
      const customPct = Math.max(
        0,
        Math.min(100, Math.round(Number(state.settings.DefaultSplitP1Pct ?? 50)))
      );
      return {
        mode: 'percent' as SplitMode,
        exact1: '',
        exact2: '',
        pct1: customPct,
        sh1: 1,
        sh2: 1,
        fullWho: initPaidBy,
      };
    }

    return {
      mode: 'equal' as SplitMode,
      exact1: '',
      exact2: '',
      pct1: 50,
      sh1: 1,
      sh2: 1,
      fullWho: initPaidBy,
    };
  }, [editing, defaultPaidBy, p1Name, p2Name, state.settings.SplitRule, state.settings.DefaultSplitP1Pct, incomeP1Pct]);

  const [amount, setAmount] = useState(editing ? String(editing.amount) : '');
  const [title, setTitle] = useState(editing ? editing.title : '');
  const [mainCategory, setMainCategory] = useState(initialCat.main);
  const [subcategory, setSubcategory] = useState(initialCat.sub);
  const [catQuery, setCatQuery] = useState('');
  const [newSubParent, setNewSubParent] = useState(
    mainCategories.find((m) => m.mainCategory === 'Expenditure')?.mainCategory ||
      mainCategories[0]?.mainCategory ||
      'Expenditure'
  );
  const [paidBy, setPaidBy] = useState(editing?.paidBy || defaultPaidBy || p1Name);

  // Beem-style per-expense split state
  const [splitMode, setSplitMode] = useState<SplitMode>(initialSplitState.mode);
  const [exact1, setExact1] = useState(initialSplitState.exact1);
  const [exact2, setExact2] = useState(initialSplitState.exact2);
  const [pct1, setPct1] = useState<number>(initialSplitState.pct1);
  const [shares1, setShares1] = useState<number>(initialSplitState.sh1);
  const [shares2, setShares2] = useState<number>(initialSplitState.sh2);
  const [fullAssignee, setFullAssignee] = useState<string>(initialSplitState.fullWho);

  const [date, setDate] = useState(
    editing?.date ||
      (state.settings.ActiveMonthStart?.slice(0, 7) === new Date().toISOString().slice(0, 7)
        ? new Date().toISOString().slice(0, 10)
        : state.settings.ActiveMonthStart || '2026-12-01')
  );
  const [note, setNote] = useState(editing?.note || '');
  const [submitting, setSubmitting] = useState(false);
  const [creatingSub, setCreatingSub] = useState(false);
  const [error, setError] = useState('');

  const symbol = state.settings.CurrencySymbol || '$';
  const numAmount = round2(Math.max(0, Number(amount) || 0));
  const fullPath = subcategory ? `${mainCategory}.${subcategory}` : mainCategory;

  // Live computed dollar split for both members across all 5 Beem modes
  const computedSplit = useMemo(() => {
    if (splitMode === 'equal') {
      const s1 = round2(numAmount / 2);
      const s2 = round2(numAmount - s1);
      return { s1, s2, balanced: true, diff: 0, ratio1: 50 };
    }

    if (splitMode === 'percent') {
      const clamped = Math.max(0, Math.min(100, pct1));
      const s1 = round2((numAmount * clamped) / 100);
      const s2 = round2(numAmount - s1);
      return { s1, s2, balanced: true, diff: 0, ratio1: clamped };
    }

    if (splitMode === 'shares') {
      const totalSh = shares1 + shares2;
      if (totalSh <= 0) {
        return { s1: 0, s2: 0, balanced: false, diff: numAmount, ratio1: 50 };
      }
      const s1 = round2((numAmount * shares1) / totalSh);
      const s2 = round2(numAmount - s1);
      return { s1, s2, balanced: true, diff: 0, ratio1: Math.round((shares1 / totalSh) * 100) };
    }

    if (splitMode === 'full') {
      const isP1 = fullAssignee === p1Name;
      return {
        s1: isP1 ? numAmount : 0,
        s2: isP1 ? 0 : numAmount,
        balanced: true,
        diff: 0,
        ratio1: isP1 ? 100 : 0,
      };
    }

    // Exact '$' mode
    const s1 = round2(Math.max(0, Number(exact1) || 0));
    const s2 = round2(Math.max(0, Number(exact2) || 0));
    const diff = round2(numAmount - (s1 + s2));
    const balanced = numAmount > 0 && Math.abs(diff) <= 0.01;
    const ratio1 =
      s1 + s2 > 0 ? Math.max(0, Math.min(100, Math.round((s1 / (s1 + s2)) * 100))) : 50;
    return { s1, s2, balanced, diff, ratio1 };
  }, [splitMode, numAmount, pct1, shares1, shares2, fullAssignee, p1Name, exact1, exact2]);

  function handleSelectSplitMode(nextMode: SplitMode) {
    if (nextMode === 'amount') {
      // Seed exact '$' inputs cleanly from current computed split!
      const s1 = numAmount > 0 ? computedSplit.s1 : 0;
      const s2 = numAmount > 0 ? computedSplit.s2 : 0;
      setExact1(numAmount > 0 ? s1.toFixed(2) : '');
      setExact2(numAmount > 0 ? s2.toFixed(2) : '');
    } else if (nextMode === 'percent' && splitMode !== 'percent') {
      setPct1(computedSplit.ratio1);
    } else if (nextMode === 'full' && splitMode !== 'full') {
      setFullAssignee(paidBy);
    }
    setSplitMode(nextMode);
    setError('');
  }

  function handleAmountChange(rawVal: string) {
    setAmount(rawVal);
    if (splitMode === 'amount') {
      const nextNum = round2(Math.max(0, Number(rawVal) || 0));
      if (nextNum <= 0) {
        setExact1('');
        setExact2('');
      } else {
        const cur1 = Number(exact1);
        const cur2 = Number(exact2);
        const curSum = (Number.isNaN(cur1) ? 0 : cur1) + (Number.isNaN(cur2) ? 0 : cur2);
        if (curSum <= 0) {
          const half = round2(nextNum / 2);
          setExact1(half.toFixed(2));
          setExact2(round2(nextNum - half).toFixed(2));
        } else if (Math.abs(curSum - numAmount) <= 0.02 && numAmount > 0) {
          // Keep existing ratio automatically while typing top total!
          const next1 = round2((cur1 / curSum) * nextNum);
          setExact1(next1.toFixed(2));
          setExact2(round2(nextNum - next1).toFixed(2));
        }
      }
    }
  }

  function handleExact1Change(val: string) {
    setExact1(val);
    const n = Number(val);
    if (!Number.isNaN(n) && n >= 0 && numAmount > 0 && n <= numAmount) {
      setExact2(round2(numAmount - n).toFixed(2));
    }
  }

  function handleExact2Change(val: string) {
    setExact2(val);
    const n = Number(val);
    if (!Number.isNaN(n) && n >= 0 && numAmount > 0 && n <= numAmount) {
      setExact1(round2(numAmount - n).toFixed(2));
    }
  }

  function handleAutoBalanceExact() {
    const n1 = Math.max(0, Math.min(numAmount, Number(exact1) || 0));
    setExact1(round2(n1).toFixed(2));
    setExact2(round2(numAmount - n1).toFixed(2));
    setError('');
  }

  const selectedCatObj =
    state.categories.find((c) => c.fullPath === fullPath) ||
    state.categories.find((c) => c.kind === 'Main' && c.mainCategory === mainCategory);

  const parentCatObj = state.categories.find(
    (c) => c.kind === 'Main' && c.mainCategory === mainCategory
  );

  const filteredSubcategories = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return subCategories;
    return subCategories.filter(
      (s) =>
        s.subcategory.toLowerCase().includes(q) ||
        s.mainCategory.toLowerCase().includes(q) ||
        s.fullPath.toLowerCase().includes(q)
    );
  }, [subCategories, catQuery]);

  const filteredMains = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return mainCategories;
    return mainCategories.filter((m) => m.mainCategory.toLowerCase().includes(q));
  }, [mainCategories, catQuery]);

  const exactSubExists = useMemo(() => {
    const q = catQuery.trim().toLowerCase();
    if (!q) return true;
    return state.categories.some(
      (c) =>
        c.fullPath.toLowerCase() === q ||
        (c.kind === 'Sub' && c.subcategory.toLowerCase() === q)
    );
  }, [state.categories, catQuery]);

  async function handleQuickAddSub() {
    const clean = catQuery.trim();
    if (!clean) return;
    setCreatingSub(true);
    setError('');
    try {
      const parent = mainCategories.find((m) => m.mainCategory === newSubParent);
      await onQuickCreateSubcategory({
        kind: 'Sub',
        mainCategory: newSubParent,
        subcategory: clean,
        monthlyLimit: 0,
        color:
          parent?.color ||
          CATEGORY_COLOR_SWATCHES[state.categories.length % CATEGORY_COLOR_SWATCHES.length],
        icon: 'tag',
      });
      setMainCategory(newSubParent);
      setSubcategory(clean);
      setCatQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create subcategory');
    } finally {
      setCreatingSub(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (numAmount <= 0) {
      setError('Enter an amount greater than 0');
      return;
    }
    if (!computedSplit.balanced) {
      setError(
        splitMode === 'shares'
          ? 'Give at least one person 1 or more shares'
          : `Split amounts must add up to ${formatMoney(numAmount, symbol)}`
      );
      return;
    }

    const s1 = computedSplit.s1;
    const s2 = round2(numAmount - s1);
    const isPersonal =
      (paidBy === p1Name && s2 <= 0.005) || (paidBy === p2Name && s1 <= 0.005);

    const splitValues =
      splitMode === 'percent'
        ? { [p1Name]: pct1, [p2Name]: 100 - pct1 }
        : splitMode === 'shares'
        ? { [p1Name]: shares1, [p2Name]: shares2 }
        : undefined;

    setSubmitting(true);
    try {
      await onSave({
        id: editing?.id,
        title: title.trim() || subcategory || mainCategory,
        mainCategory,
        subcategory,
        amount: numAmount,
        date,
        paidBy,
        scope: isPersonal ? 'Personal' : 'Shared',
        splitMode,
        splits: { [p1Name]: s1, [p2Name]: s2 },
        splitValues,
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save expenditure');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!editing || !onDelete) return;
    setSubmitting(true);
    try {
      await onDelete(editing.id);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  const accentColor = selectedCatObj?.color || parentCatObj?.color || '#38BDF8';

  // Live concise split summary label for header badge
  const splitBadgeText = useMemo(() => {
    if (splitMode === 'equal') return '50 / 50';
    if (splitMode === 'percent') return `${pct1}% / ${100 - pct1}%`;
    if (splitMode === 'shares') return `${shares1} : ${shares2}`;
    if (splitMode === 'full') {
      return fullAssignee === paidBy ? `Personal (${fullAssignee})` : `100% ${fullAssignee}`;
    }
    return numAmount > 0
      ? `${formatCompactMoney(computedSplit.s1, symbol)} / ${formatCompactMoney(computedSplit.s2, symbol)}`
      : 'Custom $';
  }, [splitMode, pct1, shares1, shares2, fullAssignee, paidBy, numAmount, computedSplit, symbol]);

  // Live Beem-style settlement impact preview
  const settlementLine = useMemo(() => {
    if (numAmount <= 0 || state.members.length < 2) return null;
    if (!computedSplit.balanced) return null;
    const otherName = paidBy === p1Name ? p2Name : p1Name;
    const otherShare = paidBy === p1Name ? computedSplit.s2 : computedSplit.s1;

    if (otherShare <= 0.005) {
      return (
        <span>
          Personal expense for <strong className="text-white">{paidBy}</strong> ·{' '}
          <span className="text-white/55">{symbol}0 owed</span>
        </span>
      );
    }
    if (Math.abs(otherShare - numAmount) <= 0.01) {
      return (
        <span>
          <strong className="text-sky-300">
            {otherName} owes {paidBy} {formatMoney(otherShare, symbol)}
          </strong>{' '}
          <span className="text-white/50">(100% covered)</span>
        </span>
      );
    }
    return (
      <span>
        <strong className="text-white">{paidBy}</strong> pays {formatMoney(numAmount, symbol)} ·{' '}
        <strong className="text-sky-300">
          {otherName} owes {formatMoney(otherShare, symbol)}
        </strong>
      </span>
    );
  }, [numAmount, state.members.length, computedSplit, paidBy, p1Name, p2Name, symbol]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="safe-top safe-bottom mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-y-auto px-4">
        <div>
          {/* Top Bar */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/18"
            >
              <ArrowLeft size={18} />
            </button>

            <span className="text-sm font-bold text-white/85">
              {editing ? 'Edit expenditure' : 'Add expenditure'}
            </span>

            {editing && onDelete ? (
              <button
                type="button"
                onClick={handleDelete}
                disabled={submitting}
                aria-label="Delete expenditure"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-500/20 text-rose-400 transition hover:bg-rose-500/30"
              >
                <Trash2 size={16} />
              </button>
            ) : (
              <div className="w-9" />
            )}
          </div>

          <form id="expenditure-form" onSubmit={handleSubmit} className="mt-4 space-y-3">
            {/* 1. Amount Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/50">Amount</span>
                <div className="flex items-baseline">
                  <span className="text-2xl font-bold text-white/60">{symbol}</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    inputMode="decimal"
                    autoFocus={!editing}
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => handleAmountChange(e.target.value)}
                    className="tabular-nums w-36 bg-transparent text-right text-[34px] leading-none font-bold text-white placeholder-white/25 outline-none"
                  />
                </div>
              </div>

              {/* 1-Tap Quick Amount Chips */}
              <div className="mt-3.5 flex items-center gap-1.5">
                {[15, 25, 50, 100, 250].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAmountChange(String(preset))}
                    className={`flex-1 rounded-full py-1.5 text-[11px] font-semibold transition ${
                      amount === String(preset)
                        ? 'bg-white text-black'
                        : 'bg-[#26262C] text-white/75 hover:bg-[#32323A]'
                    }`}
                  >
                    {symbol}
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Beem-Style Paid By & Flexible Split Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4 space-y-3.5">
              {/* Paid By */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/55">Paid by</span>
                <div className="flex gap-1.5">
                  {state.members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaidBy(m.name)}
                      className={`flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        paidBy === m.name
                          ? 'bg-white text-black'
                          : 'bg-[#26262C] text-white/75 hover:bg-[#33333C]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: m.accentColor }}
                      />
                      {m.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="h-px bg-white/6" />

              {/* Split Header + Live Pill */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white/70">Split how you like</span>
                <span className="tabular-nums rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
                  {splitBadgeText}
                </span>
              </div>

              {/* 5 Beem Split Mode Tabs */}
              <div
                role="tablist"
                aria-label="Split mode"
                className="grid grid-cols-5 gap-1 rounded-full bg-black/50 p-1"
              >
                {(
                  [
                    ['equal', 'Equal'],
                    ['amount', symbol],
                    ['percent', '%'],
                    ['shares', 'Shares'],
                    ['full', '100%'],
                  ] as [SplitMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={splitMode === mode}
                    onClick={() => handleSelectSplitMode(mode)}
                    className={`rounded-full py-1.5 text-[11.5px] font-bold transition ${
                      splitMode === mode
                        ? 'bg-white text-black shadow-sm'
                        : 'text-white/60 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Dual-Color Live Visual Split Bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10 flex">
                <div
                  className="h-full transition-all duration-200"
                  style={{ width: `${computedSplit.ratio1}%`, backgroundColor: p1Color }}
                />
                <div
                  className="h-full transition-all duration-200"
                  style={{ width: `${100 - computedSplit.ratio1}%`, backgroundColor: p2Color }}
                />
              </div>

              {/* MODE 1: EQUAL (50/50) */}
              {splitMode === 'equal' && (
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-2xl bg-black/40 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[11px] text-white/55">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p1Color }} />
                      {p1Name} · 50%
                    </p>
                    <p className="tabular-nums mt-1 text-base font-bold text-white">
                      {formatMoney(computedSplit.s1, symbol)}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-black/40 px-3 py-2.5">
                    <p className="flex items-center gap-1.5 text-[11px] text-white/55">
                      <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p2Color }} />
                      {p2Name} · 50%
                    </p>
                    <p className="tabular-nums mt-1 text-base font-bold text-white">
                      {formatMoney(computedSplit.s2, symbol)}
                    </p>
                  </div>
                </div>
              )}

              {/* MODE 2: EXACT DOLLAR AMOUNTS (BEEM CUSTOM $) */}
              {splitMode === 'amount' && (
                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-black/45 px-3 py-2.5 ring-1 ring-white/8 focus-within:ring-sky-400">
                      <label className="flex items-center gap-1.5 text-[11px] text-white/55">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p1Color }} />
                        {p1Name} ({symbol})
                      </label>
                      <div className="mt-1 flex items-baseline">
                        <span className="text-sm font-bold text-white/45">{symbol}</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          inputMode="decimal"
                          aria-label={`${p1Name} dollar amount`}
                          value={exact1}
                          onChange={(e) => handleExact1Change(e.target.value)}
                          placeholder="0.00"
                          className="tabular-nums ml-1 w-full bg-transparent text-base font-bold text-white outline-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-black/45 px-3 py-2.5 ring-1 ring-white/8 focus-within:ring-purple-400">
                      <label className="flex items-center gap-1.5 text-[11px] text-white/55">
                        <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p2Color }} />
                        {p2Name} ({symbol})
                      </label>
                      <div className="mt-1 flex items-baseline">
                        <span className="text-sm font-bold text-white/45">{symbol}</span>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          inputMode="decimal"
                          aria-label={`${p2Name} dollar amount`}
                          value={exact2}
                          onChange={(e) => handleExact2Change(e.target.value)}
                          placeholder="0.00"
                          className="tabular-nums ml-1 w-full bg-transparent text-base font-bold text-white outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {numAmount > 0 && !computedSplit.balanced && (
                    <div className="flex items-center justify-between rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] text-rose-300">
                      <span className="tabular-nums">
                        {computedSplit.diff > 0
                          ? `${formatMoney(computedSplit.diff, symbol)} left to assign`
                          : `Over total by ${formatMoney(Math.abs(computedSplit.diff), symbol)}`}
                      </span>
                      <button
                        type="button"
                        onClick={handleAutoBalanceExact}
                        className="rounded-full bg-white/15 px-2.5 py-0.5 font-bold text-white hover:bg-white/25"
                      >
                        Balance
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* MODE 3: CUSTOM PERCENTAGE + INTERACTIVE SLIDER */}
              {splitMode === 'percent' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-2xl bg-black/45 px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] text-white/55">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p1Color }} />
                          {p1Name}
                        </span>
                        <div className="flex items-baseline">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            aria-label={`${p1Name} percentage`}
                            value={pct1}
                            onChange={(e) =>
                              setPct1(Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0))))
                            }
                            className="tabular-nums w-11 bg-transparent text-right text-sm font-bold text-white outline-none"
                          />
                          <span className="text-xs text-white/50">%</span>
                        </div>
                      </div>
                      <p className="tabular-nums mt-1 text-sm font-bold text-sky-300">
                        {formatMoney(computedSplit.s1, symbol)}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-black/45 px-3 py-2.5">
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[11px] text-white/55">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p2Color }} />
                          {p2Name}
                        </span>
                        <div className="flex items-baseline">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            aria-label={`${p2Name} percentage`}
                            value={100 - pct1}
                            onChange={(e) => {
                              const p2Val = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
                              setPct1(100 - p2Val);
                            }}
                            className="tabular-nums w-11 bg-transparent text-right text-sm font-bold text-white outline-none"
                          />
                          <span className="text-xs text-white/50">%</span>
                        </div>
                      </div>
                      <p className="tabular-nums mt-1 text-sm font-bold text-purple-300">
                        {formatMoney(computedSplit.s2, symbol)}
                      </p>
                    </div>
                  </div>

                  {/* Interactive Beem Split Slider */}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    aria-label="Split percentage slider"
                    value={pct1}
                    onChange={(e) => setPct1(Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
                  />

                  {/* 1-Tap Quick Ratio Presets */}
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: '50/50', val: 50 },
                      { label: '60/40', val: 60 },
                      { label: '70/30', val: 70 },
                      { label: '80/20', val: 80 },
                      ...(incomeP1Pct !== 50
                        ? [{ label: `Income (${incomeP1Pct}/${100 - incomeP1Pct})`, val: incomeP1Pct }]
                        : []),
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setPct1(preset.val)}
                        className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          pct1 === preset.val
                            ? 'bg-white text-black'
                            : 'bg-[#26262D] text-white/70 hover:bg-[#32323B]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* MODE 4: SHARES / PARTS (E.G. 2 : 1) */}
              {splitMode === 'shares' && (
                <div className="space-y-2">
                  {[
                    {
                      name: p1Name,
                      color: p1Color,
                      count: shares1,
                      setCount: setShares1,
                      shareAmt: computedSplit.s1,
                    },
                    {
                      name: p2Name,
                      color: p2Color,
                      count: shares2,
                      setCount: setShares2,
                      shareAmt: computedSplit.s2,
                    },
                  ].map((row) => (
                    <div
                      key={row.name}
                      className="flex items-center justify-between rounded-2xl bg-black/45 px-3 py-2"
                    >
                      <div>
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-white">
                          <span className="h-2 w-2 rounded-full" style={{ backgroundColor: row.color }} />
                          {row.name}
                        </p>
                        <p className="tabular-nums mt-0.5 text-[11px] text-white/50">
                          {formatMoney(row.shareAmt, symbol)}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Decrease ${row.name} shares`}
                          onClick={() => row.setCount(Math.max(0, row.count - 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                        >
                          <Minus size={13} />
                        </button>
                        <span className="tabular-nums w-6 text-center text-sm font-bold text-white">
                          {row.count}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${row.name} shares`}
                          onClick={() => row.setCount(Math.min(20, row.count + 1))}
                          className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
                        >
                          <Plus size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* MODE 5: 100% FULL TO ONE PERSON (PERSONAL OR PAID FOR PARTNER!) */}
              {splitMode === 'full' && (
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { name: p1Name, color: p1Color },
                    { name: p2Name, color: p2Color },
                  ].map((person) => {
                    const selected = fullAssignee === person.name;
                    const isSelf = person.name === paidBy;
                    return (
                      <button
                        key={person.name}
                        type="button"
                        onClick={() => setFullAssignee(person.name)}
                        className={`rounded-2xl p-3 text-left transition ${
                          selected
                            ? 'bg-white text-black'
                            : 'bg-black/45 text-white/80 hover:bg-black/60'
                        }`}
                      >
                        <p className="flex items-center gap-1.5 text-xs font-bold">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: person.color }}
                          />
                          100% {person.name}
                        </p>
                        <p
                          className={`mt-1 text-[11px] ${
                            selected ? 'text-black/65' : 'text-white/45'
                          }`}
                        >
                          {isSelf ? 'Personal · no split' : `${person.name} owes full amount`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Live Settlement Preview Line */}
              {settlementLine && (
                <div className="rounded-xl bg-black/45 px-3 py-2 text-[11.5px] text-white/70">
                  {settlementLine}
                </div>
              )}
            </div>

            {/* 3. Smart Category & Subcategory Linker Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${accentColor}26`, color: accentColor }}
                  >
                    {renderCategoryIcon(selectedCatObj?.icon || 'tag', 16)}
                  </div>
                  <div>
                    <p className="text-[11px] font-medium text-white/45">Category</p>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-white">
                      <span>{mainCategory}</span>
                      {subcategory && (
                        <>
                          <ArrowRight size={12} className="text-white/40" />
                          <span style={{ color: accentColor }}>{subcategory}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 rounded-full bg-[#24242A] px-3.5 py-2">
                <Search size={14} className="text-white/50" />
                <input
                  type="text"
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                  placeholder="Pick or type subcategory (e.g. Travel, Groceries)..."
                  className="w-full bg-transparent text-xs text-white placeholder-white/45 outline-none"
                />
                {catQuery && (
                  <button
                    type="button"
                    onClick={() => setCatQuery('')}
                    className="text-xs text-white/50 hover:text-white"
                  >
                    Clear
                  </button>
                )}
              </div>

              {catQuery.trim() && !exactSubExists && (
                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-2xl bg-blue-500/15 p-2.5 ring-1 ring-blue-500/30">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold text-white">
                      Create &ldquo;{catQuery.trim()}&rdquo;
                    </p>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-white/65">
                      <span>under</span>
                      <select
                        value={newSubParent}
                        onChange={(e) => setNewSubParent(e.target.value)}
                        className="rounded-lg bg-black/50 px-2 py-0.5 text-xs font-semibold text-sky-300 outline-none"
                      >
                        {mainCategories.map((m) => (
                          <option key={m.id} value={m.mainCategory}>
                            {m.mainCategory}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={creatingSub}
                    onClick={handleQuickAddSub}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-black"
                  >
                    <Plus size={13} /> {creatingSub ? '...' : 'Add & Link'}
                  </button>
                </div>
              )}

              <div className="mt-3.5 space-y-3">
                {mainCategories.map((m) => {
                  const children = filteredSubcategories.filter(
                    (s) => s.mainCategory === m.mainCategory
                  );
                  const showMainDirect = filteredMains.some((fm) => fm.id === m.id);
                  if (children.length === 0 && !showMainDirect) return null;

                  return (
                    <div key={m.id}>
                      <div className="mb-1.5 flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setMainCategory(m.mainCategory);
                            setSubcategory('');
                          }}
                          className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide uppercase transition hover:opacity-80"
                          style={{ color: m.color }}
                        >
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: m.color }}
                          />
                          {m.mainCategory}
                        </button>
                        {m.monthlyLimit > 0 && (
                          <span className="tabular-nums text-[10px] text-white/40">
                            {formatCompactMoney(m.remaining, symbol)} left
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {children.map((sub) => {
                          const isSelected =
                            mainCategory === sub.mainCategory && subcategory === sub.subcategory;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => {
                                setMainCategory(sub.mainCategory);
                                setSubcategory(sub.subcategory);
                                setCatQuery('');
                              }}
                              className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                isSelected
                                  ? 'bg-white text-black shadow-sm'
                                  : 'bg-[#26262D] text-white/80 hover:bg-[#32323B]'
                              }`}
                            >
                              <span>{sub.subcategory}</span>
                            </button>
                          );
                        })}
                        {children.length === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setMainCategory(m.mainCategory);
                              setSubcategory('');
                            }}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                              mainCategory === m.mainCategory && !subcategory
                                ? 'bg-white text-black'
                                : 'bg-[#26262D] text-white/75'
                            }`}
                          >
                            General {m.mainCategory}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 4. Title, Date & Note Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4 space-y-2.5">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`Description (defaults to "${subcategory || mainCategory}")`}
                className="w-full bg-transparent text-sm font-medium text-white placeholder-white/40 outline-none"
              />
              <div className="h-px bg-white/8" />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="bg-transparent text-xs text-white/80 outline-none"
                />
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional note..."
                  className="bg-transparent text-right text-xs text-white/80 placeholder-white/35 outline-none"
                />
              </div>
            </div>

            {error && (
              <p className="rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs font-medium text-rose-300">
                {error}
              </p>
            )}
          </form>
        </div>

        {/* Pinned Full-Width White Pill Submit CTA */}
        <button
          form="expenditure-form"
          type="submit"
          disabled={submitting || numAmount <= 0 || !computedSplit.balanced}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:bg-white/25 disabled:text-white/50"
        >
          <Check size={17} strokeWidth={2.5} />
          {submitting
            ? 'Saving...'
            : editing
            ? `Save changes · ${formatCompactMoney(numAmount, symbol)}`
            : `Add expenditure · ${formatCompactMoney(numAmount, symbol)}`}
        </button>
      </div>
    </div>
  );
};
