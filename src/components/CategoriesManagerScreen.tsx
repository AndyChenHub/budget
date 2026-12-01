import React, { useMemo, useState } from 'react';
import {
  Plus,
  Edit3,
  Trash2,
  X,
  FolderPlus,
  CornerDownRight,
  Check,
} from 'lucide-react';
import type { AppState, CategoryItem } from '../types';
import {
  CATEGORY_COLOR_SWATCHES,
  CATEGORY_ICON_CHOICES,
  formatCompactMoney,
  renderCategoryIcon,
} from '../utils/format';

interface CategoriesManagerScreenProps {
  state: AppState;
  onCreateCategory: (payload: {
    kind: 'Main' | 'Sub';
    mainCategory: string;
    subcategory?: string;
    monthlyLimit: number;
    color: string;
    icon: string;
  }) => Promise<void>;
  onUpdateCategory: (
    id: string,
    payload: {
      mainCategory?: string;
      subcategory?: string;
      monthlyLimit?: number;
      color?: string;
      icon?: string;
    }
  ) => Promise<void>;
  onDeleteCategory: (id: string) => Promise<void>;
  onOpenAddWithCategory: (fullPath: string) => void;
}

type ModalMode =
  | { type: 'create-main' }
  | { type: 'create-sub'; parentMain: string; parentColor: string }
  | { type: 'edit'; item: CategoryItem };

export const CategoriesManagerScreen: React.FC<CategoriesManagerScreenProps> = ({
  state,
  onCreateCategory,
  onUpdateCategory,
  onDeleteCategory,
  onOpenAddWithCategory,
}) => {
  const [modal, setModal] = useState<ModalMode | null>(null);
  const [mainName, setMainName] = useState('');
  const [subName, setSubName] = useState('');
  const [limit, setLimit] = useState('300');
  const [color, setColor] = useState(CATEGORY_COLOR_SWATCHES[0]);
  const [icon, setIcon] = useState('tag');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const symbol = state.settings.CurrencySymbol || '$';

  const mainCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Main'),
    [state.categories]
  );

  function openCreateMain() {
    setError('');
    setMainName('');
    setSubName('');
    setLimit('500');
    setColor(CATEGORY_COLOR_SWATCHES[mainCategories.length % CATEGORY_COLOR_SWATCHES.length]);
    setIcon('folder');
    setModal({ type: 'create-main' });
  }

  function openCreateSub(parent: CategoryItem) {
    setError('');
    setMainName(parent.mainCategory);
    setSubName('');
    setLimit('200');
    setColor(parent.color);
    setIcon('tag');
    setModal({ type: 'create-sub', parentMain: parent.mainCategory, parentColor: parent.color });
  }

  function openEdit(item: CategoryItem) {
    setError('');
    setMainName(item.mainCategory);
    setSubName(item.subcategory);
    setLimit(String(item.monthlyLimit || 0));
    setColor(item.color);
    setIcon(item.icon || 'tag');
    setModal({ type: 'edit', item });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!modal) return;
    setError('');
    setBusy(true);
    try {
      if (modal.type === 'create-main') {
        if (!mainName.trim()) throw new Error('Enter a main category name');
        await onCreateCategory({
          kind: 'Main',
          mainCategory: mainName.trim(),
          monthlyLimit: Number(limit) || 0,
          color,
          icon,
        });
      } else if (modal.type === 'create-sub') {
        if (!subName.trim()) throw new Error('Enter a subcategory name');
        await onCreateCategory({
          kind: 'Sub',
          mainCategory: mainName.trim() || modal.parentMain,
          subcategory: subName.trim(),
          monthlyLimit: Number(limit) || 0,
          color,
          icon,
        });
      } else {
        await onUpdateCategory(modal.item.id, {
          mainCategory: mainName.trim(),
          subcategory: modal.item.kind === 'Sub' ? subName.trim() : '',
          monthlyLimit: Number(limit) || 0,
          color,
          icon,
        });
      }
      setModal(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save category');
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(item: CategoryItem) {
    setBusy(true);
    try {
      await onDeleteCategory(item.id);
      setModal(null);
    } finally {
      setBusy(false);
    }
  }

  const livePathPreview =
    modal?.type === 'create-main'
      ? mainName.trim() || 'Category'
      : modal?.type === 'create-sub'
      ? `${mainName || modal.parentMain}.${subName.trim() || 'Subcategory'}`
      : modal?.item.kind === 'Sub'
      ? `${mainName.trim() || modal.item.mainCategory}.${subName.trim() || modal.item.subcategory}`
      : mainName.trim() || modal?.item.mainCategory || '';

  return (
    <div className="safe-top min-h-full bg-black px-4 pb-28 text-white">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight">Categories</h1>
          <p className="text-xs text-white/50">
            Custom main categories &amp; Main.Sub subcategories
          </p>
        </div>
        <button
          onClick={openCreateMain}
          className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3.5 py-2 text-xs font-bold text-black transition hover:bg-white/90 active:scale-95"
        >
          <FolderPlus size={14} /> New Main
        </button>
      </div>

      {/* Explainer Tip Banner */}
      <div className="mt-4 rounded-2xl bg-[#13192D] px-4 py-3 text-xs text-sky-200/90 ring-1 ring-sky-500/25">
        Link any expenditure to a subcategory like{' '}
        <span className="font-mono font-bold text-white">Travel</span> and it automatically rolls up
        into <span className="font-mono font-bold text-sky-300">Expenditure.Travel</span> and{' '}
        <span className="font-bold text-white">Expenditure</span>.
      </div>

      {/* Main Category Cards + Nested Subcategories */}
      <div className="mt-4 space-y-4">
        {mainCategories.map((main) => {
          const subs = state.categories.filter(
            (c) => c.kind === 'Sub' && c.mainCategory === main.mainCategory
          );
          return (
            <div
              key={main.id}
              className="overflow-hidden rounded-[22px] bg-[#151519] ring-1 ring-white/8"
            >
              {/* Main Header */}
              <div className="flex items-center justify-between p-4">
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                    style={{ backgroundColor: main.color, color: '#05070E' }}
                  >
                    {renderCategoryIcon(main.icon, 18)}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[16px] font-bold text-white">{main.mainCategory}</p>
                    <p className="tabular-nums text-xs text-white/50">
                      Spent {formatCompactMoney(main.totalSpent, symbol)}
                      {main.monthlyLimit > 0
                        ? ` / ${formatCompactMoney(main.monthlyLimit, symbol)}`
                        : ' · No limit'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => openCreateSub(main)}
                    aria-label={`Add subcategory to ${main.mainCategory}`}
                    className="flex items-center gap-1 rounded-full bg-white/12 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-white/20"
                  >
                    <Plus size={12} /> Sub
                  </button>
                  <button
                    onClick={() => openEdit(main)}
                    aria-label={`Edit ${main.mainCategory}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-white/8 text-white/75 transition hover:bg-white/16"
                  >
                    <Edit3 size={14} />
                  </button>
                </div>
              </div>

              {/* Child Subcategories */}
              <div className="border-t border-white/6 bg-black/30 px-3 py-2">
                {subs.length === 0 ? (
                  <p className="px-2 py-2 text-xs text-white/40">
                    No subcategories yet — tap <strong className="text-white/70">+ Sub</strong> to
                    add one.
                  </p>
                ) : (
                  <div className="divide-y divide-white/5">
                    {subs.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between py-2.5 px-1"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <CornerDownRight size={13} className="shrink-0 text-white/30" />
                          <div
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                            style={{ backgroundColor: `${sub.color}28`, color: sub.color }}
                          >
                            {renderCategoryIcon(sub.icon, 13)}
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold text-white">
                              {sub.subcategory}
                            </p>
                            <p className="truncate font-mono text-[10px] text-white/45">
                              {sub.fullPath}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <div className="text-right">
                            <p className="tabular-nums text-xs font-semibold text-white">
                              {formatCompactMoney(sub.totalSpent, symbol)}
                            </p>
                            {sub.monthlyLimit > 0 && (
                              <p className="tabular-nums text-[10px] text-white/40">
                                / {formatCompactMoney(sub.monthlyLimit, symbol)}
                              </p>
                            )}
                          </div>
                          <button
                            onClick={() => onOpenAddWithCategory(sub.fullPath)}
                            aria-label={`Log spend to ${sub.fullPath}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-white/80 hover:bg-white/20"
                            title={`Log spend to ${sub.fullPath}`}
                          >
                            <Plus size={13} />
                          </button>
                          <button
                            onClick={() => openEdit(sub)}
                            aria-label={`Edit ${sub.fullPath}`}
                            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/6 text-white/60 hover:bg-white/14 hover:text-white"
                          >
                            <Edit3 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Create / Edit Category or Subcategory Modal */}
      {modal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center"
          onClick={() => setModal(null)}
        >
          <form
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-[#16161A] p-5 pb-8 sm:rounded-[28px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">
                  {modal.type === 'create-main'
                    ? 'New Main Category'
                    : modal.type === 'create-sub'
                    ? 'New Subcategory'
                    : modal.item.kind === 'Main'
                    ? 'Edit Main Category'
                    : 'Edit Subcategory'}
                </h3>
                <p className="mt-0.5 font-mono text-xs text-sky-300">{livePathPreview}</p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X size={16} />
              </button>
            </div>

            <div className="space-y-3.5">
              {/* Parent / Main Category Field */}
              {modal.type === 'create-main' || (modal.type === 'edit' && modal.item.kind === 'Main') ? (
                <div>
                  <label className="text-xs font-medium text-white/60">Main Category Name</label>
                  <input
                    required
                    autoFocus
                    value={mainName}
                    onChange={(e) => setMainName(e.target.value)}
                    placeholder="e.g., Mortgage, House, Pets, Car"
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="text-xs font-medium text-white/60">Parent Main Category</label>
                    <select
                      value={mainName}
                      onChange={(e) => setMainName(e.target.value)}
                      className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                    >
                      {mainCategories.map((m) => (
                        <option key={m.id} value={m.mainCategory}>
                          {m.mainCategory}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-xs font-medium text-white/60">Subcategory Name</label>
                    <input
                      required
                      autoFocus
                      value={subName}
                      onChange={(e) => setSubName(e.target.value)}
                      placeholder="e.g., Travel, Groceries, Vet, Fuel"
                      className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="text-xs font-medium text-white/60">
                  Monthly Budget Limit ({symbol}, optional — 0 for no cap)
                </label>
                <input
                  type="number"
                  min="0"
                  step="10"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Color Swatches */}
              <div>
                <label className="text-xs font-medium text-white/60">Color</label>
                <div className="mt-2 flex flex-wrap gap-2.5">
                  {CATEGORY_COLOR_SWATCHES.map((sw) => (
                    <button
                      key={sw}
                      type="button"
                      onClick={() => setColor(sw)}
                      className={`h-7 w-7 rounded-full transition ${
                        color === sw ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-[#16161A]' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: sw }}
                    />
                  ))}
                </div>
              </div>

              {/* Icon Picker */}
              <div>
                <label className="text-xs font-medium text-white/60">Icon</label>
                <div className="mt-2 grid grid-cols-7 gap-2">
                  {CATEGORY_ICON_CHOICES.map((ic) => (
                    <button
                      key={ic}
                      type="button"
                      onClick={() => setIcon(ic)}
                      className={`flex h-9 items-center justify-center rounded-xl transition ${
                        icon === ic ? 'bg-white text-black' : 'bg-[#222228] text-white/75 hover:bg-[#2E2E36]'
                      }`}
                    >
                      {renderCategoryIcon(ic, 16)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <p className="mt-3 rounded-xl bg-rose-500/15 px-3 py-2 text-center text-xs text-rose-300">
                {error}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              {modal.type === 'edit' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDelete(modal.item)}
                  className="flex items-center justify-center gap-1.5 rounded-full bg-rose-500/20 px-4 py-3.5 text-xs font-bold text-rose-400 transition hover:bg-rose-500/30"
                >
                  <Trash2 size={15} /> Delete
                </button>
              )}
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-white py-3.5 text-sm font-bold text-black transition hover:bg-white/90 disabled:opacity-50"
              >
                <Check size={16} strokeWidth={2.5} />
                {busy ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
