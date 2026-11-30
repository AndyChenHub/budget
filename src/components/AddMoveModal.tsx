import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowDown, ShieldCheck, Check, Users, User } from 'lucide-react';
import type { AppState } from '../types';
import { formatCompactMoney, formatMoney, renderCategoryIcon } from '../utils/format';

interface AddMoveModalProps {
  state: AppState;
  initialMode: 'Expense' | 'Income' | 'Transfer';
  initialToAccount?: string;
  defaultPaidBy: string;
  onClose: () => void;
  onSubmit: (payload: {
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
  }) => Promise<void>;
}

export const AddMoveModal: React.FC<AddMoveModalProps> = ({
  state,
  initialMode,
  initialToAccount,
  defaultPaidBy,
  onClose,
  onSubmit,
}) => {
  const [mode, setMode] = useState<'Expense' | 'Income' | 'Transfer'>(initialMode);
  const [account, setAccount] = useState(state.accounts[0]?.name || 'Joint Account');
  const [toAccount, setToAccount] = useState(
    initialToAccount ||
      state.accounts.find((a) => a.categoryGroup === 'Pocket')?.name ||
      state.accounts[1]?.name ||
      'Japan Trip Pocket'
  );
  const [category, setCategory] = useState(
    initialMode === 'Income' ? 'Salary' : state.budgets[1]?.category || state.budgets[0]?.category || 'Groceries'
  );
  const [amount, setAmount] = useState('');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [date, setDate] = useState(state.settings.ActiveMonthStart?.slice(0, 7) === new Date().toISOString().slice(0, 7)
    ? new Date().toISOString().slice(0, 10)
    : '2026-11-30');
  const [paidBy, setPaidBy] = useState(defaultPaidBy || state.members[0]?.name || 'Alex');
  const [scope, setScope] = useState<'Shared' | 'Personal'>('Shared');
  const [picker, setPicker] = useState<'account' | 'category' | 'toAccount' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const symbol = state.settings.CurrencySymbol || '$';
  const numAmount = Number(amount) || 0;

  const selectedAccountObj = state.accounts.find((a) => a.name === account);
  const selectedBudgetObj = state.budgets.find((b) => b.category === category);

  const budgetFeedback = useMemo(() => {
    if (mode !== 'Expense' || !selectedBudgetObj) return 'No fee · Syncs to Sheet';
    const remainingAfter = selectedBudgetObj.remaining - numAmount;
    if (remainingAfter < 0) {
      return `Over ${category} limit by ${formatCompactMoney(Math.abs(remainingAfter), symbol)}`;
    }
    return `${formatCompactMoney(remainingAfter, symbol)} left in ${category}`;
  }, [mode, selectedBudgetObj, numAmount, category, symbol]);

  const incomeCategories = ['Salary', 'Freelance', 'Dividend', 'Gift', 'Refund'];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (numAmount <= 0) {
      setError('Enter an amount greater than 0');
      return;
    }
    if (mode === 'Transfer' && account === toAccount) {
      setError('Choose two different accounts for a transfer');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        type: mode,
        title:
          title.trim() ||
          (mode === 'Transfer' ? `${account} -> ${toAccount}` : category),
        category: mode === 'Transfer' ? 'Transfer' : category,
        account,
        fromAccount: account,
        toAccount: mode === 'Transfer' ? toAccount : undefined,
        amount: numAmount,
        date,
        paidBy,
        scope,
        splitMode: scope === 'Personal' ? 'Personal' : state.settings.SplitRule || '50/50',
        note: note.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transaction');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-between bg-black text-white">
      <div className="mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-y-auto px-4 pt-5 pb-6">
        <div>
          {/* Top Bar (Screen 4) */}
          <div className="flex items-center justify-between">
            <button
              onClick={onClose}
              aria-label="Back"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/18"
            >
              <ArrowLeft size={18} />
            </button>

            <div className="flex items-center gap-1 rounded-full bg-[#1C1C1E] p-1 text-xs font-semibold">
              {(['Expense', 'Income', 'Transfer'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    if (m === 'Income') setCategory('Salary');
                    if (m === 'Expense' && !state.budgets.some((b) => b.category === category)) {
                      setCategory(state.budgets[0]?.category || 'Groceries');
                    }
                  }}
                  className={`rounded-full px-3 py-1 transition ${
                    mode === m ? 'bg-white text-black' : 'text-white/60 hover:text-white'
                  }`}
                >
                  {m === 'Transfer' ? 'Move' : m}
                </button>
              ))}
            </div>

            <div className="flex h-9 w-9 items-center justify-center text-sky-400">
              <ShieldCheck size={20} />
            </div>
          </div>

          {/* Big Bold Screen 4 Title */}
          <h1 className="mt-5 text-[30px] font-bold tracking-tight">
            {mode === 'Expense'
              ? 'Add expense'
              : mode === 'Income'
              ? 'Add money'
              : 'Move money'}
          </h1>

          {/* Stacked Revolut Screen 4 Cards with Centered Seam ↓ Arrow */}
          <form id="add-move-form" onSubmit={handleSubmit} className="mt-5 space-y-3">
            <div className="flex flex-col">
              {/* Top Card: Source Account */}
              <div className="flex items-center justify-between rounded-[20px] bg-[#1C1C1E] px-4 py-4">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-white"
                    style={{
                      backgroundColor: `${selectedAccountObj?.accentColor || '#38BDF8'}28`,
                      color: selectedAccountObj?.accentColor || '#38BDF8',
                    }}
                  >
                    {renderCategoryIcon(selectedAccountObj?.categoryGroup || 'Cash', 18)}
                  </div>
                  <div>
                    <p className="text-sm font-bold tracking-tight text-white">
                      {account}
                    </p>
                    <p className="tabular-nums text-xs text-white/50">
                      Balance: {formatMoney(selectedAccountObj?.currentBalance || 0, symbol)} · ••
                      {selectedAccountObj?.last4 || '0000'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPicker(picker === 'account' ? null : 'account')}
                  className="rounded-full bg-[#2C2C2E] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#3A3A3D]"
                >
                  Change
                </button>
              </div>

              {/* Iconic Centered Circular ↓ Connector Badge pinned dead-center on the seam */}
              <div className="pointer-events-none relative z-10 -my-2.5 flex justify-center">
                <div className="flex h-8 w-8 items-center justify-center rounded-full border-[3px] border-black bg-[#1C1C1E] text-white/90">
                  <ArrowDown size={15} strokeWidth={2.5} />
                </div>
              </div>

              {/* Bottom Card: Category / Destination + Bold Amount Input */}
              <div className="rounded-[20px] bg-[#1C1C1E] px-4 py-4">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setPicker(
                        mode === 'Transfer'
                          ? picker === 'toAccount'
                            ? null
                            : 'toAccount'
                          : picker === 'category'
                          ? null
                          : 'category'
                      )
                    }
                    className="flex items-center gap-2 rounded-full bg-[#2C2C2E] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#3A3A3D]"
                  >
                    <span>{mode === 'Transfer' ? toAccount : category}</span>
                    <span className="text-white/55">▾</span>
                  </button>

                  <div className="flex items-baseline justify-end">
                    <span className="text-xl font-bold text-white/70">{symbol}</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      inputMode="decimal"
                      autoFocus
                      placeholder="0.00"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="tabular-nums w-32 bg-transparent text-right text-[26px] font-bold text-white placeholder-white/25 outline-none"
                    />
                  </div>
                </div>

                <div className="mt-2 flex items-center justify-between text-[11px]">
                  <span className="text-white/45">
                    {mode === 'Transfer' ? 'Destination pocket/account' : 'Category budget'}
                  </span>
                  <span
                    className={
                      budgetFeedback.startsWith('Over') ? 'font-semibold text-rose-400' : 'text-white/50'
                    }
                  >
                    {budgetFeedback}
                  </span>
                </div>

                {/* One-Tap Quick Amount Chips for Effortless Entry */}
                <div className="mt-3 flex items-center gap-1.5">
                  {[15, 25, 50, 100, 200].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setAmount(String(preset))}
                      className={`flex-1 rounded-full py-1 text-[11px] font-semibold transition ${
                        amount === String(preset)
                          ? 'bg-white text-black'
                          : 'bg-[#2A2A2E] text-white/75 hover:bg-[#35353B]'
                      }`}
                    >
                      {symbol}
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Always-Visible Quick Category Chips (zero extra tap hunting!) */}
            {mode !== 'Transfer' && !picker && (
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto py-0.5">
                {(mode === 'Income' ? incomeCategories : state.budgets.map((b) => b.category)).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        category === cat
                          ? 'bg-white text-black'
                          : 'bg-[#1C1C1E] text-white/70 hover:bg-[#2A2A2E]'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>
            )}

            {/* Inline Picker Drawer when Change is tapped */}
            {picker && (
              <div className="rounded-[20px] bg-[#151518] p-3 ring-1 ring-white/10">
                <p className="mb-2 text-[11px] font-semibold text-white/50 uppercase">
                  Select {picker === 'category' ? 'Category' : 'Account'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {picker === 'category'
                    ? (mode === 'Income'
                        ? incomeCategories
                        : state.budgets.map((b) => b.category)
                      ).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setCategory(cat);
                            setPicker(null);
                          }}
                          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                            category === cat
                              ? 'bg-white text-black'
                              : 'bg-[#26262C] text-white/80 hover:bg-[#32323A]'
                          }`}
                        >
                          {cat}
                        </button>
                      ))
                    : state.accounts.map((acc) => {
                        const selected =
                          picker === 'account' ? account === acc.name : toAccount === acc.name;
                        return (
                          <button
                            key={acc.id}
                            type="button"
                            onClick={() => {
                              if (picker === 'account') setAccount(acc.name);
                              else setToAccount(acc.name);
                              setPicker(null);
                            }}
                            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                              selected
                                ? 'bg-white text-black'
                                : 'bg-[#26262C] text-white/80 hover:bg-[#32323A]'
                            }`}
                          >
                            {acc.name}
                          </button>
                        );
                      })}
                </div>
              </div>
            )}

            {/* Paid By & Shared vs Personal Scope Card (Couples Budgeting Core!) */}
            <div className="rounded-[20px] bg-[#1C1C1E] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/55">Paid by</span>
                <div className="flex gap-1.5">
                  {state.members.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaidBy(m.name)}
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        paidBy === m.name
                          ? 'bg-white text-black'
                          : 'bg-[#2C2C2E] text-white/75 hover:bg-[#38383C]'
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

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/55">Expense scope</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScope('Shared')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      scope === 'Shared'
                        ? 'bg-sky-500 text-black'
                        : 'bg-[#2C2C2E] text-white/75 hover:bg-[#38383C]'
                    }`}
                  >
                    <Users size={12} /> Shared ({state.settings.SplitRule})
                  </button>
                  <button
                    type="button"
                    onClick={() => setScope('Personal')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      scope === 'Personal'
                        ? 'bg-white text-black'
                        : 'bg-[#2C2C2E] text-white/75 hover:bg-[#38383C]'
                    }`}
                  >
                    <User size={12} /> Personal
                  </button>
                </div>
              </div>

              {mode === 'Expense' && numAmount > 0 && state.members.length >= 2 && (
                <div className="rounded-xl bg-black/40 px-3 py-2 text-[11px] text-white/65">
                  {scope === 'Shared' ? (
                    (() => {
                      const other = state.members.find((m) => m.name !== paidBy) || state.members[1];
                      const otherShare = numAmount * (other?.splitWeight || 0.5);
                      return (
                        <span>
                          <strong className="text-white">{paidBy}</strong> pays{' '}
                          {formatMoney(numAmount, symbol)} ·{' '}
                          <strong className="text-sky-300">
                            {other.name}&apos;s share: {formatMoney(otherShare, symbol)}
                          </strong>
                        </span>
                      );
                    })()
                  ) : (
                    <span>
                      Counts only toward <strong className="text-white">{paidBy}&apos;s</strong>{' '}
                      personal allowance (excluded from shared settlement).
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Merchant / Title, Date & Note Card */}
            <div className="rounded-[20px] bg-[#1C1C1E] p-4 space-y-3">
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  mode === 'Transfer'
                    ? `${account} -> ${toAccount}`
                    : `Merchant or description (e.g., Trader Joe's)`
                }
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

        {/* Pinned Full-Width Revolut White Pill Submit CTA (Screen 4) */}
        <button
          form="add-move-form"
          type="submit"
          disabled={submitting || numAmount <= 0}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:bg-white/25 disabled:text-white/50"
        >
          {submitting ? (
            'Syncing to Sheet...'
          ) : (
            <>
              <Check size={17} strokeWidth={2.5} />
              {mode === 'Expense'
                ? `Add expense · ${formatCompactMoney(numAmount, symbol)}`
                : mode === 'Income'
                ? `Add income · ${formatCompactMoney(numAmount, symbol)}`
                : `Move ${formatCompactMoney(numAmount, symbol)}`}
            </>
          )}
        </button>
      </div>
    </div>
  );
};
