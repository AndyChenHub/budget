import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search } from 'lucide-react';
import type { AppState, Expenditure } from '../types';
import { formatMoney, formatShortDate, renderCategoryIcon } from '../utils/format';
import { formatSplitLabel } from '../utils/sheetEngine';

interface ExpendituresLedgerModalProps {
  state: AppState;
  onClose: () => void;
  onEditExpenditure: (exp: Expenditure) => void;
}

export const ExpendituresLedgerModal: React.FC<ExpendituresLedgerModalProps> = ({
  state,
  onClose,
  onEditExpenditure,
}) => {
  const [query, setQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState('All');
  const [mainFilter, setMainFilter] = useState('All');
  const [scopeFilter, setScopeFilter] = useState('All');

  const symbol = state.settings.CurrencySymbol || '$';
  const mainNames = useMemo(
    () => state.categories.filter((c) => c.kind === 'Main').map((c) => c.mainCategory),
    [state.categories]
  );

  const styleMap = useMemo(() => {
    const map = new Map<string, { color: string; icon: string }>();
    for (const c of state.categories) {
      map.set(c.fullPath, { color: c.color, icon: c.icon });
      if (c.kind === 'Main') map.set(c.mainCategory, { color: c.color, icon: c.icon });
    }
    return map;
  }, [state.categories]);

  const list = useMemo(() => {
    return state.expenditures
      .filter((e) => memberFilter === 'All' || e.paidBy === memberFilter)
      .filter((e) => mainFilter === 'All' || e.mainCategory === mainFilter)
      .filter((e) => scopeFilter === 'All' || e.scope === scopeFilter)
      .filter((e) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          e.title.toLowerCase().includes(q) ||
          e.fullPath.toLowerCase().includes(q) ||
          e.mainCategory.toLowerCase().includes(q) ||
          e.subcategory.toLowerCase().includes(q) ||
          e.note.toLowerCase().includes(q)
        );
      });
  }, [state.expenditures, memberFilter, mainFilter, scopeFilter, query]);

  const filteredTotal = list.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div className="safe-top safe-bottom mx-auto flex h-full w-full max-w-md flex-col px-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <h1 className="text-xl font-bold">All expenditures</h1>
              <p className="tabular-nums text-xs text-white/50">
                {list.length} items · {formatMoney(filteredTotal, symbol)}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-full bg-[#1C1C20] px-3.5 py-2.5">
          <Search size={15} className="text-white/50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, category, subcategory..."
            className="w-full bg-transparent text-sm text-white placeholder-white/45 outline-none"
          />
        </div>

        {/* Filter Chips */}
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {['All', ...mainNames].map((m) => (
            <button
              key={m}
              onClick={() => setMainFilter(m)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                mainFilter === m ? 'bg-white text-black' : 'bg-[#1E1E24] text-white/65'
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        <div className="no-scrollbar mt-1.5 flex gap-1.5 overflow-x-auto pb-1">
          {['All', ...state.members.map((m) => m.name)].map((m) => (
            <button
              key={m}
              onClick={() => setMemberFilter(m)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                memberFilter === m ? 'bg-sky-500 text-black' : 'bg-[#1E1E24] text-white/65'
              }`}
            >
              {m === 'All' ? 'Everyone' : m}
            </button>
          ))}
          <span className="mx-1 self-center text-white/20">|</span>
          {['All', 'Shared', 'Personal'].map((sc) => (
            <button
              key={sc}
              onClick={() => setScopeFilter(sc)}
              className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${
                scopeFilter === sc ? 'bg-purple-400 text-black' : 'bg-[#1E1E24] text-white/65'
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="mt-3 flex-1 overflow-y-auto rounded-[22px] bg-[#141418] px-3">
          {list.length === 0 ? (
            <p className="py-10 text-center text-sm text-white/45">No matching expenditures</p>
          ) : (
            <div className="divide-y divide-white/6">
              {list.map((exp) => {
                const st = styleMap.get(exp.fullPath) ||
                  styleMap.get(exp.mainCategory) || { color: '#38BDF8', icon: 'tag' };
                return (
                  <button
                    key={exp.id}
                    onClick={() => {
                      onClose();
                      onEditExpenditure(exp);
                    }}
                    className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${st.color}28`, color: st.color }}
                      >
                        {renderCategoryIcon(st.icon, 16)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-white">{exp.title}</p>
                        <p className="mt-0.5 truncate text-[11.5px] text-white/50">
                          <span style={{ color: st.color }} className="font-medium">
                            {exp.subcategory || exp.mainCategory}
                          </span>{' '}
                          · {exp.mainCategory} · {exp.paidBy} · {formatShortDate(exp.date)}
                        </p>
                      </div>
                    </div>
                    <div className="ml-3 shrink-0 text-right">
                      <p className="tabular-nums text-sm font-semibold text-white">
                        -{formatMoney(exp.amount, symbol)}
                      </p>
                      <p className="tabular-nums text-[10px] text-white/45">
                        {formatSplitLabel(exp, state.members, symbol)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
