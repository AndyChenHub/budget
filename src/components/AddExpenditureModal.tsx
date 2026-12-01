import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Search,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { AppState, Expenditure } from '../types';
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
  const mainCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Main'),
    [state.categories]
  );
  const subCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Sub'),
    [state.categories]
  );

  // Resolve initial main + sub selection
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
  const [paidBy, setPaidBy] = useState(editing?.paidBy || defaultPaidBy || state.members[0]?.name || 'Alex');
  const [scope, setScope] = useState<'Shared' | 'Personal'>(
    editing?.scope === 'Personal' ? 'Personal' : 'Shared'
  );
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
  const numAmount = Number(amount) || 0;
  const fullPath = subcategory ? `${mainCategory}.${subcategory}` : mainCategory;

  const selectedCatObj =
    state.categories.find((c) => c.fullPath === fullPath) ||
    state.categories.find((c) => c.kind === 'Main' && c.mainCategory === mainCategory);

  const parentCatObj = state.categories.find(
    (c) => c.kind === 'Main' && c.mainCategory === mainCategory
  );

  // Smart instant filter: search by subcategory name (e.g. "travel"), dot path ("expenditure.travel"), or main category!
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
        scope,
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

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black text-white">
      <div className="mx-auto flex h-full w-full max-w-md flex-col justify-between overflow-y-auto px-4 pt-5 pb-6">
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
            {/* Amount Card */}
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
                    onChange={(e) => setAmount(e.target.value)}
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
                    onClick={() => setAmount(String(preset))}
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

            {/* Smart Category & Subcategory Linker Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4">
              {/* Live Auto-Route Breadcrumb */}
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded-full"
                    style={{ backgroundColor: `${accentColor}28`, color: accentColor }}
                  >
                    {renderCategoryIcon(selectedCatObj?.icon || 'tag', 16)}
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold tracking-wide text-white/45 uppercase">
                      Auto-linked category
                    </p>
                    <div className="flex items-center gap-1 text-sm font-bold text-white">
                      <span>{mainCategory}</span>
                      {subcategory && (
                        <>
                          <ArrowRight size={12} className="text-white/45" />
                          <span style={{ color: accentColor }}>{subcategory}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <span
                  className="rounded-full px-2.5 py-1 font-mono text-[11px] font-bold"
                  style={{ backgroundColor: `${accentColor}24`, color: accentColor }}
                >
                  {fullPath}
                </span>
              </div>

              {/* Instant Subcategory Search (type "travel" -> links to Expenditure.Travel!) */}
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

              {/* Inline Create Brand-New Subcategory if not found */}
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

              {/* Grouped Quick-Link Subcategories (1 Tap -> Auto-Routes to Main.Sub!) */}
              <div className="mt-3 max-h-44 space-y-2.5 overflow-y-auto pr-1">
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

            {/* Paid By & Shared/Personal Scope Card */}
            <div className="rounded-[22px] bg-[#18181C] p-4 space-y-3">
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

              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white/55">Split</span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => setScope('Shared')}
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      scope === 'Shared'
                        ? 'bg-sky-500 text-black'
                        : 'bg-[#26262C] text-white/75 hover:bg-[#33333C]'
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
                        : 'bg-[#26262C] text-white/75 hover:bg-[#33333C]'
                    }`}
                  >
                    <User size={12} /> Personal
                  </button>
                </div>
              </div>

              {numAmount > 0 && state.members.length >= 2 && (
                <div className="rounded-xl bg-black/45 px-3 py-2 text-[11px] text-white/65">
                  {scope === 'Shared' ? (
                    (() => {
                      const other =
                        state.members.find((m) => m.name !== paidBy) || state.members[1];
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
                      Personal expenditure for <strong className="text-white">{paidBy}</strong>{' '}
                      (not split with partner).
                    </span>
                  )}
                </div>
              )}
            </div>

            {/* Title, Date & Note Card */}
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
          disabled={submitting || numAmount <= 0}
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
