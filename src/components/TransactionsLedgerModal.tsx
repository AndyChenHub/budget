import React, { useMemo, useState } from 'react';
import { ArrowLeft, Search, Trash2, X } from 'lucide-react';
import type { AppState, Transaction } from '../types';
import {
  formatMoney,
  formatShortDate,
  getCategoryColor,
  renderCategoryIcon,
} from '../utils/format';

interface TransactionsLedgerModalProps {
  state: AppState;
  initialSelected?: Transaction | null;
  onClose: () => void;
  onDelete: (id: string) => Promise<void>;
}

export const TransactionsLedgerModal: React.FC<TransactionsLedgerModalProps> = ({
  state,
  initialSelected = null,
  onClose,
  onDelete,
}) => {
  const [query, setQuery] = useState('');
  const [memberFilter, setMemberFilter] = useState<string>('All');
  const [scopeFilter, setScopeFilter] = useState<string>('All');
  const [selected, setSelected] = useState<Transaction | null>(initialSelected);
  const [deleting, setDeleting] = useState(false);

  const symbol = state.settings.CurrencySymbol || '$';

  const list = useMemo(() => {
    return state.transactions
      .filter((tx) => tx.type !== 'Transfer In')
      .filter((tx) => memberFilter === 'All' || tx.paidBy === memberFilter)
      .filter((tx) => scopeFilter === 'All' || tx.scope === scopeFilter)
      .filter((tx) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.account.toLowerCase().includes(q) ||
          tx.note.toLowerCase().includes(q)
        );
      });
  }, [state.transactions, memberFilter, scopeFilter, query]);

  async function handleDelete(id: string) {
    setDeleting(true);
    try {
      await onDelete(id);
      setSelected(null);
      if (initialSelected) onClose();
    } finally {
      setDeleting(false);
    }
  }

  // Single Transaction Detail Drawer Mode
  if (selected) {
    const isIncome = selected.type === 'Income';
    const color = getCategoryColor(selected.category);
    return (
      <div
        className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center"
        onClick={() => (initialSelected ? onClose() : setSelected(null))}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-md rounded-t-[28px] bg-[#141418] p-5 pb-8 text-white shadow-2xl sm:rounded-[28px]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/50">Transaction details</span>
            <button
              onClick={() => (initialSelected ? onClose() : setSelected(null))}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
            >
              <X size={16} />
            </button>
          </div>

          <div className="mt-4 flex flex-col items-center text-center">
            <div
              className="flex h-14 w-14 items-center justify-center rounded-full"
              style={{ backgroundColor: `${color}28`, color }}
            >
              {renderCategoryIcon(selected.category, 26)}
            </div>
            <h3 className="mt-3 text-lg font-bold">{selected.title}</h3>
            <p
              className={`tabular-nums mt-1 text-3xl font-bold ${
                isIncome ? 'text-emerald-400' : 'text-white'
              }`}
            >
              {isIncome ? '+' : selected.type.startsWith('Transfer') ? '' : '-'}
              {formatMoney(selected.amount, symbol)}
            </p>
            <span className="mt-1.5 rounded-full bg-white/10 px-3 py-0.5 text-xs font-semibold text-white/75">
              {selected.status} · {formatShortDate(selected.date)}
            </span>
          </div>

          <div className="mt-5 divide-y divide-white/6 rounded-2xl bg-[#1D1E25] px-4 text-sm">
            <DetailRow label="Category" value={selected.category} />
            <DetailRow label="Account" value={selected.account} />
            <DetailRow label="Paid by" value={selected.paidBy} />
            <DetailRow label="Scope" value={`${selected.scope} (${selected.splitMode})`} />
            {selected.note && <DetailRow label="Note" value={selected.note} />}
          </div>

          <button
            onClick={() => handleDelete(selected.id)}
            disabled={deleting}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-rose-500/18 py-3.5 text-sm font-bold text-rose-400 transition hover:bg-rose-500/28 disabled:opacity-50"
          >
            <Trash2 size={16} />
            {deleting ? 'Removing from Sheet...' : 'Delete transaction'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <div className="mx-auto flex h-full w-full max-w-md flex-col px-4 pt-5 pb-6">
        <div className="flex items-center gap-3">
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 className="text-xl font-bold">All transactions</h1>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-full bg-[#1C1C20] px-3.5 py-2.5">
          <Search size={15} className="text-white/50" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search merchant, category, note..."
            className="w-full bg-transparent text-sm text-white placeholder-white/45 outline-none"
          />
        </div>

        {/* Member & Scope Filter Pills */}
        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {['All', ...state.members.map((m) => m.name)].map((m) => (
            <button
              key={m}
              onClick={() => setMemberFilter(m)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                memberFilter === m ? 'bg-white text-black' : 'bg-[#1E1E24] text-white/65'
              }`}
            >
              {m}
            </button>
          ))}
          <span className="mx-1 self-center text-white/20">|</span>
          {['All', 'Shared', 'Personal'].map((sc) => (
            <button
              key={sc}
              onClick={() => setScopeFilter(sc)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold ${
                scopeFilter === sc ? 'bg-sky-500 text-black' : 'bg-[#1E1E24] text-white/65'
              }`}
            >
              {sc}
            </button>
          ))}
        </div>

        <div className="mt-3 flex-1 overflow-y-auto rounded-[22px] bg-[#141418] px-3">
          <div className="divide-y divide-white/6">
            {list.map((tx) => {
              const isIncome = tx.type === 'Income';
              const isTransfer = tx.type.startsWith('Transfer');
              const color = getCategoryColor(tx.category);
              return (
                <button
                  key={tx.id}
                  onClick={() => setSelected(tx)}
                  className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <div
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                      style={{ backgroundColor: `${color}28`, color }}
                    >
                      {renderCategoryIcon(tx.category, 17)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-white">{tx.title}</p>
                      <p className="text-xs text-white/50">
                        {formatShortDate(tx.date)} · {tx.paidBy} · {tx.scope}
                      </p>
                    </div>
                  </div>
                  <div className="ml-3 shrink-0 text-right">
                    <p
                      className={`tabular-nums text-sm font-semibold ${
                        isIncome
                          ? 'text-emerald-400'
                          : isTransfer
                          ? 'text-sky-300'
                          : 'text-white'
                      }`}
                    >
                      {isIncome ? '+' : isTransfer ? '' : '-'}
                      {formatMoney(tx.amount, symbol)}
                    </p>
                    <p className="text-[11px] text-white/45">{tx.account}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

const DetailRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex items-center justify-between py-3">
    <span className="text-white/50">{label}</span>
    <span className="font-semibold text-white">{value}</span>
  </div>
);
