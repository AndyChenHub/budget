import React, { useMemo, useState } from 'react';
import {
  Search,
  BarChart2,
  CreditCard,
  Plus,
  ArrowDownLeft,
  ArrowLeftRight,
  SlidersHorizontal,
  Smartphone,
  ChevronRight,
  X,
  Users,
  CheckCircle2,
} from 'lucide-react';
import type { AppState, Perspective, PresenceClient, Transaction } from '../types';
import {
  formatCompactMoney,
  formatMoney,
  formatShortDate,
  getCategoryColor,
  renderCategoryIcon,
  splitMoneyParts,
} from '../utils/format';

interface HomeScreenProps {
  state: AppState;
  activeMember: string;
  perspective: Perspective;
  presence: PresenceClient[];
  onChangePerspective: (p: Perspective) => void;
  onSwitchActiveMember: () => void;
  onOpenAdd: (mode: 'Expense' | 'Income' | 'Transfer') => void;
  onOpenLimit: (category: string, currentLimit: number, spent: number) => void;
  onOpenPair: () => void;
  onOpenLedger: () => void;
  onSelectTransaction: (tx: Transaction) => void;
  onGoAnalytics: (subTab?: 'breakdown' | 'people' | 'spending' | 'assets' | 'liabilities') => void;
  onGoCards: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  activeMember,
  perspective,
  presence,
  onChangePerspective,
  onSwitchActiveMember,
  onOpenAdd,
  onOpenLimit,
  onOpenPair,
  onOpenLedger,
  onSelectTransaction,
  onGoAnalytics,
  onGoCards,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroSlide, setHeroSlide] = useState<0 | 1 | 2>(0);
  const [showAccountsSheet, setShowAccountsSheet] = useState(false);

  const symbol = state.settings.CurrencySymbol || '$';
  const currentMemberObj = state.members.find((m) => m.name === activeMember) || state.members[0];

  // Calculate hero metrics based on active perspective (Household vs Individual Person)
  const heroData = useMemo(() => {
    const cashBalance = state.accounts
      .filter((a) => a.categoryGroup === 'Cash')
      .reduce((sum, a) => sum + a.currentBalance, 0);

    if (perspective !== 'all') {
      const m = state.members.find((x) => x.name === perspective);
      const personalCash = state.accounts
        .filter((a) => a.categoryGroup === 'Cash' && a.owner === perspective)
        .reduce((sum, a) => sum + a.currentBalance, 0);
      const trueCost = m ? m.personalSpend + m.fairShare : 0;
      const allowanceLeft = m ? m.personalAllowance - m.personalSpend : 0;

      const slides = [
        {
          label: `${perspective} · Total paid this month`,
          amount: m?.totalPaid ?? 0,
          pill: `${m ? Math.round(m.splitWeight * 100) : 50}% share`,
        },
        {
          label: `${perspective} · True cost (Personal + Share)`,
          amount: trueCost,
          pill: `Personal ${formatCompactMoney(m?.personalSpend ?? 0, symbol)}`,
        },
        {
          label: `${perspective} · Personal Cash`,
          amount: personalCash,
          pill: `Allowance left ${formatCompactMoney(allowanceLeft, symbol)}`,
        },
      ];
      return slides[heroSlide];
    }

    const budgetRemaining = state.summary.budgetLimit - state.summary.monthlySpending;
    const slides = [
      {
        label: `${state.settings.HouseholdName} · All cash accounts`,
        amount: cashBalance,
        pill: 'Accounts',
      },
      {
        label: 'Monthly Budget · Remaining',
        amount: budgetRemaining,
        pill: `Limit ${formatCompactMoney(state.summary.budgetLimit, symbol)}`,
      },
      {
        label: 'Household · Total net worth',
        amount: state.summary.netWorth,
        pill: 'Total wealth',
      },
    ];
    return slides[heroSlide];
  }, [state, perspective, heroSlide, symbol]);

  const { sign, whole, cents } = splitMoneyParts(heroData.amount, symbol);

  const filteredTransactions = useMemo(() => {
    let list = state.transactions.filter((tx) => tx.type !== 'Transfer In'); // show single clean row per transfer
    if (perspective !== 'all') {
      list = list.filter((tx) => tx.paidBy === perspective);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (tx) =>
          tx.title.toLowerCase().includes(q) ||
          tx.category.toLowerCase().includes(q) ||
          tx.account.toLowerCase().includes(q) ||
          tx.paidBy.toLowerCase().includes(q)
      );
    }
    return list.slice(0, 6);
  }, [state.transactions, perspective, searchQuery]);

  const budgetPct =
    state.summary.budgetLimit > 0
      ? Math.min(100, Math.round((state.summary.monthlySpending / state.summary.budgetLimit) * 100))
      : 0;

  const partnerOnlineCount = presence.length;
  const p1 = state.members[0];
  const p2 = state.members[1];
  const totalCoupleSpend = (p1?.totalPaid || 0) + (p2?.totalPaid || 0) || 1;

  return (
    <div className="revolut-home-bg min-h-full pb-28 text-white">
      {/* Top Revolut Navigation Bar (Screen 3) */}
      <div className="safe-top flex items-center gap-2 px-4 pb-2">
        <button
          onClick={onSwitchActiveMember}
          title={`Logged in as ${activeMember}. Tap to switch phone identity.`}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-white/30 transition active:scale-95"
          style={{ backgroundColor: currentMemberObj?.accentColor || '#38BDF8' }}
        >
          {currentMemberObj?.initials || 'AL'}
          <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#163FE0] bg-emerald-400" />
        </button>

        {/* Translucent Search Pill */}
        <div className="flex flex-1 items-center gap-2 rounded-full bg-white/18 px-3.5 py-2 backdrop-blur-md transition focus-within:bg-white/25">
          <Search size={15} className="shrink-0 text-white/75" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-sm font-medium text-white placeholder-white/70 outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-white/70 hover:text-white">
              <X size={14} />
            </button>
          )}
        </div>

        <button
          onClick={onOpenPair}
          aria-label="Pair second phone"
          title="Connect partner phone via QR code"
          className="relative flex h-9 items-center gap-1.5 rounded-full bg-white/18 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          <Smartphone size={14} />
          <span>Pair</span>
          {partnerOnlineCount > 1 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-bold text-black">
              {partnerOnlineCount}
            </span>
          )}
        </button>

        <button
          onClick={() => onGoAnalytics('breakdown')}
          aria-label="Analytics & Breakdown"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          <BarChart2 size={16} />
        </button>

        <button
          onClick={onGoCards}
          aria-label="Cards & Pockets"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          <CreditCard size={16} />
        </button>
      </div>

      {/* Household vs Person Perspective Switcher */}
      <div className="mt-2 flex items-center justify-center gap-1.5 px-4">
        <button
          onClick={() => onChangePerspective('all')}
          className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
            perspective === 'all'
              ? 'bg-white text-black shadow-sm'
              : 'bg-white/15 text-white/85 hover:bg-white/22'
          }`}
        >
          All · {state.settings.HouseholdName}
        </button>
        {state.members.map((m) => (
          <button
            key={m.id}
            onClick={() => onChangePerspective(m.name)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition ${
              perspective === m.name
                ? 'bg-white text-black shadow-sm'
                : 'bg-white/15 text-white/85 hover:bg-white/22'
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

      {/* Centered Revolut Hero Balance Block (Screen 3) */}
      <div className="mt-6 flex flex-col items-center px-4 text-center">
        <p className="text-[13px] font-medium tracking-tight text-white/80">
          {heroData.label}
        </p>

        <button
          onClick={() => setHeroSlide(((heroSlide + 1) % 3) as 0 | 1 | 2)}
          className="mt-1.5 flex items-baseline justify-center tracking-tight transition active:scale-[0.98]"
          title="Tap to cycle Cash / Budget Remaining / Net Worth"
        >
          <span className="tabular-nums text-[46px] leading-none font-bold text-white">
            {sign}
            {whole}
          </span>
          <span className="tabular-nums text-[26px] leading-none font-bold text-white/95">
            {cents}
          </span>
        </button>

        <button
          onClick={() =>
            heroSlide === 1 && perspective === 'all'
              ? onOpenLimit('__OVERALL__', state.summary.budgetLimit, state.summary.monthlySpending)
              : setShowAccountsSheet(true)
          }
          className="mt-3.5 rounded-full bg-white/18 px-5 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md transition hover:bg-white/26 active:scale-95"
        >
          {heroData.pill}
        </button>

        {/* Carousel Indicator Dots (Screen 3) */}
        <div className="mt-4 flex items-center gap-1.5">
          {[0, 1, 2].map((idx) => (
            <button
              key={idx}
              onClick={() => setHeroSlide(idx as 0 | 1 | 2)}
              aria-label={`Slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                heroSlide === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/40'
              }`}
            />
          ))}
        </div>
      </div>

      {/* 4 Frosted Circular Quick Action Buttons (Screen 3) */}
      <div className="mt-6 grid grid-cols-4 gap-2 px-5">
        <QuickAction
          icon={<Plus size={22} strokeWidth={2.3} />}
          label="Expense"
          onClick={() => onOpenAdd('Expense')}
        />
        <QuickAction
          icon={<ArrowDownLeft size={21} strokeWidth={2.3} />}
          label="Income"
          onClick={() => onOpenAdd('Income')}
        />
        <QuickAction
          icon={<ArrowLeftRight size={20} strokeWidth={2.2} />}
          label="Move"
          onClick={() => onOpenAdd('Transfer')}
        />
        <QuickAction
          icon={<SlidersHorizontal size={19} strokeWidth={2.2} />}
          label="Set limit"
          onClick={() =>
            onOpenLimit('__OVERALL__', state.summary.budgetLimit, state.summary.monthlySpending)
          }
        />
      </div>

      {/* Main Stacked Dark Glass Cards */}
      <div className="mt-6 space-y-3.5 px-4">
        {/* Per-Person Expenditure & Shared Settlement Card */}
        {p1 && p2 && (
          <div
            onClick={() => onGoAnalytics('people')}
            className="revolut-glass cursor-pointer rounded-[22px] p-4 transition hover:bg-[#1e2438]/75 active:scale-[0.99]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-sky-400" />
                <span className="text-xs font-semibold tracking-wide text-white/80 uppercase">
                  Household Expenditure · {state.settings.SplitRule}
                </span>
              </div>
              <span className="flex items-center gap-0.5 text-xs font-medium text-sky-300">
                Breakdown <ChevronRight size={14} />
              </span>
            </div>

            {/* Dual Expenditure Comparison */}
            <div className="mt-3 grid grid-cols-2 gap-3">
              {[p1, p2].map((member) => (
                <div key={member.id} className="rounded-2xl bg-black/35 p-3">
                  <div className="flex items-center gap-2">
                    <span
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[10px] font-bold text-black"
                      style={{ backgroundColor: member.accentColor }}
                    >
                      {member.initials}
                    </span>
                    <span className="text-xs font-semibold text-white">{member.name}</span>
                  </div>
                  <p className="tabular-nums mt-2 text-lg font-bold text-white">
                    {formatMoney(member.totalPaid, symbol)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Shared {formatCompactMoney(member.sharedPaid, symbol)} · Own{' '}
                    {formatCompactMoney(member.personalSpend, symbol)}
                  </p>
                </div>
              ))}
            </div>

            {/* Split Ratio Bar */}
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${Math.round((p1.totalPaid / totalCoupleSpend) * 100)}%`,
                  backgroundColor: p1.accentColor,
                }}
              />
              <div
                className="h-full transition-all duration-500"
                style={{
                  width: `${Math.round((p2.totalPaid / totalCoupleSpend) * 100)}%`,
                  backgroundColor: p2.accentColor,
                }}
              />
            </div>

            {/* Settlement Pill */}
            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-white/60">Shared settlement</span>
              <span className="font-semibold text-sky-300">
                {state.breakdown.settlementText}
              </span>
            </div>
          </div>
        )}

        {/* Monthly Budget Pulse Card */}
        <div
          onClick={() =>
            onOpenLimit('__OVERALL__', state.summary.budgetLimit, state.summary.monthlySpending)
          }
          className="revolut-glass cursor-pointer rounded-[22px] p-4 transition hover:bg-[#1e2438]/75 active:scale-[0.99]"
        >
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-medium text-white/60">Monthly budget</p>
              <p className="tabular-nums mt-0.5 text-base font-bold text-white">
                {formatMoney(state.summary.monthlySpending, symbol)}{' '}
                <span className="text-xs font-normal text-white/55">
                  of {formatCompactMoney(state.summary.budgetLimit, symbol)}
                </span>
              </p>
            </div>
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                budgetPct >= 100
                  ? 'bg-rose-500/20 text-rose-300'
                  : budgetPct >= 85
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {budgetPct}% used
            </span>
          </div>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${budgetPct}%`,
                background:
                  budgetPct >= 100
                    ? '#F43F5E'
                    : budgetPct >= 85
                    ? '#F59E0B'
                    : 'linear-gradient(90deg, #38BDF8 0%, #818CF8 100%)',
              }}
            />
          </div>
        </div>

        {/* Frosted Recent Transactions Card (Screen 3) */}
        <div className="revolut-glass rounded-[22px] p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/65">
              {perspective === 'all' ? 'Recent activity' : `${perspective}'s activity`}
            </span>
            <span className="text-[11px] text-white/45">
              {state.connection.connected ? 'Synced with Sheet' : 'Live local + Sheet'}
            </span>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="py-6 text-center text-sm text-white/50">
              No transactions matching "{searchQuery}"
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {filteredTransactions.map((tx) => {
                const isIncome = tx.type === 'Income';
                const isTransfer = tx.type.startsWith('Transfer');
                const color = getCategoryColor(tx.category);
                const payer = state.members.find((m) => m.name === tx.paidBy);

                return (
                  <button
                    key={tx.id}
                    onClick={() => onSelectTransaction(tx)}
                    className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90 active:scale-[0.99]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
                        style={{ backgroundColor: `${color}28`, color }}
                      >
                        {renderCategoryIcon(tx.category, 18)}
                        {payer && (
                          <span
                            className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#121521] text-[8px] font-bold text-black"
                            style={{ backgroundColor: payer.accentColor }}
                            title={`Paid by ${payer.name}`}
                          >
                            {payer.initials[0]}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-white">
                          {tx.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-white/50">
                          <span>{formatShortDate(tx.date)}</span>
                          <span>·</span>
                          <span>{tx.paidBy}</span>
                          <span
                            className={`rounded px-1.5 py-0.2 text-[10px] font-medium ${
                              tx.scope === 'Shared'
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-white/10 text-white/65'
                            }`}
                          >
                            {tx.scope}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="ml-3 shrink-0 text-right">
                      <p
                        className={`tabular-nums text-[14px] font-semibold ${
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
                      <p className="mt-0.5 text-[11px] text-white/45">{tx.account}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <button
            onClick={onOpenLedger}
            className="mt-2 w-full rounded-xl py-2 text-center text-[13px] font-semibold text-white/85 transition hover:bg-white/8"
          >
            See all
          </button>
        </div>

        {/* Bottom Shortcut Strip (Screen 3 "Products for you >") */}
        <button
          onClick={() => onGoAnalytics('breakdown')}
          className="revolut-glass flex w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left transition hover:bg-[#1e2438]/75"
        >
          <div>
            <p className="text-[14px] font-semibold text-white">Budget Sheet Breakdown</p>
            <p className="text-[12px] text-white/55">
              50/30/20 rule · Category × Person matrix
            </p>
          </div>
          <ChevronRight size={18} className="text-white/55" />
        </button>
      </div>

      {/* Accounts Quick Switcher Drawer (Screen 3 "Accounts" Pill) */}
      {showAccountsSheet && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center"
          onClick={() => setShowAccountsSheet(false)}
        >
          <div
            className="w-full max-w-md rounded-t-[28px] bg-[#141418] p-5 pb-8 text-white shadow-2xl sm:rounded-[28px]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">Household Accounts</h3>
              <button
                onClick={() => setShowAccountsSheet(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-2">
              {state.accounts.map((acc) => (
                <div
                  key={acc.id}
                  className="flex items-center justify-between rounded-2xl bg-[#1E1E24] px-4 py-3"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full"
                      style={{ backgroundColor: `${acc.accentColor}26`, color: acc.accentColor }}
                    >
                      {renderCategoryIcon(acc.categoryGroup, 18)}
                    </div>
                    <div>
                      <p className="text-sm font-semibold">{acc.name}</p>
                      <p className="text-xs text-white/50">
                        {acc.owner} · {acc.categoryGroup} · ••{acc.last4}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p
                      className={`tabular-nums text-sm font-bold ${
                        acc.categoryGroup === 'Liability' ? 'text-rose-400' : 'text-white'
                      }`}
                    >
                      {acc.categoryGroup === 'Liability' ? '-' : ''}
                      {formatMoney(acc.currentBalance, symbol)}
                    </p>
                    <p className="text-[11px] text-white/45">{acc.currency}</p>
                  </div>
                </div>
              ))}
            </div>
            <button
              onClick={() => {
                setShowAccountsSheet(false);
                onOpenAdd('Transfer');
              }}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-bold text-black transition active:scale-[0.98]"
            >
              <CheckCircle2 size={16} /> Move money between accounts
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const QuickAction: React.FC<{
  icon: React.ReactNode;
  label: string;
  badge?: string;
  onClick: () => void;
}> = ({ icon, label, badge, onClick }) => (
  <button
    onClick={onClick}
    className="group flex flex-col items-center gap-1.5 transition active:scale-95"
  >
    <div className="relative flex h-13 w-13 items-center justify-center rounded-full bg-white/16 text-white backdrop-blur-md transition group-hover:bg-white/24">
      {icon}
      {badge && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-bold text-black">
          {badge}
        </span>
      )}
    </div>
    <span className="text-[11.5px] font-medium text-white/90">{label}</span>
  </button>
);
