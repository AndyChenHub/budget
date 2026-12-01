import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  SlidersHorizontal,
  Smartphone,
  FolderTree,
  ChevronRight,
  X,
  Users,
  BarChart2,
} from 'lucide-react';
import type { AppState, Expenditure, Perspective, PresenceClient } from '../types';
import {
  formatCompactMoney,
  formatMoney,
  formatPeriodLabel,
  formatShortDate,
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
  onOpenAdd: (defaultCategoryPath?: string) => void;
  onOpenEdit: (exp: Expenditure) => void;
  onOpenLimit: (targetId: string, title: string, currentLimit: number, spent: number) => void;
  onOpenPair: () => void;
  onOpenLedger: () => void;
  onGoBreakdown: (tab?: 'categories' | 'subcategories' | 'people') => void;
  onGoCategories: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  state,
  activeMember,
  perspective,
  presence,
  onChangePerspective,
  onSwitchActiveMember,
  onOpenAdd,
  onOpenEdit,
  onOpenLimit,
  onOpenPair,
  onOpenLedger,
  onGoBreakdown,
  onGoCategories,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroSlide, setHeroSlide] = useState<0 | 1 | 2>(0);

  const symbol = state.settings.CurrencySymbol || '$';
  const currentMemberObj = state.members.find((m) => m.name === activeMember) || state.members[0];
  const mainCategories = useMemo(
    () => state.categories.filter((c) => c.kind === 'Main'),
    [state.categories]
  );

  const categoryColorMap = useMemo(() => {
    const map = new Map<string, { color: string; icon: string }>();
    for (const c of state.categories) {
      map.set(c.fullPath, { color: c.color, icon: c.icon });
      if (c.kind === 'Main') map.set(c.mainCategory, { color: c.color, icon: c.icon });
    }
    return map;
  }, [state.categories]);

  const heroData = useMemo(() => {
    const periodLabel = formatPeriodLabel(state.settings.ActiveMonthStart);
    if (perspective !== 'all') {
      const m = state.members.find((x) => x.name === perspective);
      const trueCost = m ? m.personalSpend + m.fairShare : 0;
      const allowanceLeft = m ? m.personalAllowance - m.personalSpend : 0;
      const slides = [
        {
          label: `${perspective} · Total spent (${periodLabel})`,
          amount: m?.totalPaid ?? 0,
          pill: `${m ? Math.round(m.splitWeight * 100) : 50}% share`,
        },
        {
          label: `${perspective} · True cost (Own + Shared share)`,
          amount: trueCost,
          pill: `Own ${formatCompactMoney(m?.personalSpend ?? 0, symbol)}`,
        },
        {
          label: `${perspective} · Personal allowance left`,
          amount: allowanceLeft,
          pill: `Cap ${formatCompactMoney(m?.personalAllowance ?? 0, symbol)}`,
        },
      ];
      return slides[heroSlide];
    }

    const slides = [
      {
        label: `${state.settings.HouseholdName} · Spent (${periodLabel})`,
        amount: state.summary.totalSpent,
        pill: `${Math.round(state.summary.pctUsed * 100)}% of ${formatCompactMoney(state.summary.budgetLimit, symbol)}`,
      },
      {
        label: `Monthly budget · Remaining`,
        amount: state.summary.budgetRemaining,
        pill: `Limit ${formatCompactMoney(state.summary.budgetLimit, symbol)}`,
      },
      {
        label: `Shared household pool`,
        amount: state.summary.sharedSpend,
        pill: `Personal ${formatCompactMoney(state.summary.personalSpend, symbol)}`,
      },
    ];
    return slides[heroSlide];
  }, [state, perspective, heroSlide, symbol]);

  const { sign, whole, cents } = splitMoneyParts(heroData.amount, symbol);

  const filteredExpenditures = useMemo(() => {
    let list = state.expenditures;
    if (perspective !== 'all') {
      list = list.filter((e) => e.paidBy === perspective);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.fullPath.toLowerCase().includes(q) ||
          e.mainCategory.toLowerCase().includes(q) ||
          e.subcategory.toLowerCase().includes(q) ||
          e.paidBy.toLowerCase().includes(q) ||
          e.note.toLowerCase().includes(q)
      );
    }
    return list.slice(0, 7);
  }, [state.expenditures, perspective, searchQuery]);

  const budgetPct = Math.min(100, Math.round(state.summary.pctUsed * 100));
  const partnerOnlineCount = presence.length;
  const p1 = state.members[0];
  const p2 = state.members[1];
  const totalCoupleSpend = (p1?.totalPaid || 0) + (p2?.totalPaid || 0) || 1;

  return (
    <div className="revolut-home-bg min-h-full pb-28 text-white">
      {/* Top Revolut Navigation Bar */}
      <div className="safe-top flex items-center gap-2 px-4 pb-2">
        <button
          onClick={onSwitchActiveMember}
          title={`Logged in as ${activeMember}. Tap to switch phone profile.`}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-white/30 transition active:scale-95"
          style={{ backgroundColor: currentMemberObj?.accentColor || '#38BDF8' }}
        >
          {currentMemberObj?.initials || 'AL'}
          <span className="absolute -right-0.5 -bottom-0.5 h-3 w-3 rounded-full border-2 border-[#163FE0] bg-emerald-400" />
        </button>

        <div className="flex flex-1 items-center gap-2 rounded-full bg-white/18 px-3.5 py-2 backdrop-blur-md transition focus-within:bg-white/25">
          <Search size={15} className="shrink-0 text-white/75" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search spend or category..."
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
          onClick={() => onGoBreakdown('categories')}
          aria-label="Breakdown"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/18 text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95"
        >
          <BarChart2 size={16} />
        </button>
      </div>

      {/* Perspective Toggle (All / Person 1 / Person 2) */}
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
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.accentColor }} />
            {m.name}
          </button>
        ))}
      </div>

      {/* Centered Revolut Hero Expenditure Figure */}
      <div className="mt-5 flex flex-col items-center px-4 text-center">
        <p className="text-[13px] font-medium tracking-tight text-white/80">{heroData.label}</p>

        <button
          onClick={() => setHeroSlide(((heroSlide + 1) % 3) as 0 | 1 | 2)}
          className="mt-1.5 flex items-baseline justify-center tracking-tight transition active:scale-[0.98]"
          title="Tap to cycle Total Spent / Budget Remaining / Shared Pool"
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
            onOpenLimit(
              '__OVERALL__',
              'Set a monthly limit',
              state.summary.budgetLimit,
              state.summary.totalSpent
            )
          }
          className="mt-3 rounded-full bg-white/18 px-5 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md transition hover:bg-white/26 active:scale-95"
        >
          {heroData.pill}
        </button>

        <div className="mt-3.5 flex items-center gap-1.5">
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

      {/* 3 Focused Revolut Quick Actions (No Banking / Cards Clutter!) */}
      <div className="mt-5 grid grid-cols-3 gap-3 px-8">
        <QuickAction
          icon={<Plus size={22} strokeWidth={2.4} />}
          label="Add spend"
          onClick={() => onOpenAdd()}
        />
        <QuickAction
          icon={<SlidersHorizontal size={19} strokeWidth={2.2} />}
          label="Set limit"
          onClick={() =>
            onOpenLimit(
              '__OVERALL__',
              'Set a monthly limit',
              state.summary.budgetLimit,
              state.summary.totalSpent
            )
          }
        />
        <QuickAction
          icon={<FolderTree size={19} strokeWidth={2.2} />}
          label="Categories"
          onClick={onGoCategories}
        />
      </div>

      {/* Stacked Dark Glass Expenditure Cards */}
      <div className="mt-6 space-y-3.5 px-4">
        {/* Per-Person Expenditure & Settlement Card */}
        {p1 && p2 && (
          <div
            onClick={() => onGoBreakdown('people')}
            className="revolut-glass cursor-pointer rounded-[22px] p-4 transition hover:bg-[#1e2438]/75 active:scale-[0.99]"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users size={15} className="text-sky-400" />
                <span className="text-xs font-semibold tracking-wide text-white/80 uppercase">
                  Who Spent What · {state.settings.SplitRule}
                </span>
              </div>
              <span className="flex items-center gap-0.5 text-xs font-medium text-sky-300">
                People <ChevronRight size={14} />
              </span>
            </div>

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

            <div className="mt-2.5 flex items-center justify-between text-xs">
              <span className="text-white/60">Shared settlement</span>
              <span className="font-semibold text-sky-300">{state.summary.settlementText}</span>
            </div>
          </div>
        )}

        {/* Main Categories Summary Card (Mortgage, House, Expenditure, etc.) */}
        <div className="revolut-glass rounded-[22px] p-4">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-white/75">Main Categories</p>
              <p className="text-[11px] text-white/45">
                {formatMoney(state.summary.totalSpent, symbol)} of{' '}
                {formatCompactMoney(state.summary.budgetLimit, symbol)} ({budgetPct}%)
              </p>
            </div>
            <button
              onClick={() => onGoBreakdown('categories')}
              className="flex items-center gap-0.5 text-xs font-semibold text-sky-300 hover:text-sky-200"
            >
              Breakdown <ChevronRight size={14} />
            </button>
          </div>

          <div className="space-y-2.5">
            {mainCategories.map((cat) => {
              const pct = Math.min(100, Math.round(cat.pctUsed * 100));
              const subCount = state.categories.filter(
                (c) => c.kind === 'Sub' && c.mainCategory === cat.mainCategory
              ).length;
              return (
                <button
                  key={cat.id}
                  onClick={() => onGoBreakdown('categories')}
                  className="w-full rounded-2xl bg-black/30 p-3 text-left transition hover:bg-black/45"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div
                        className="flex h-8 w-8 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${cat.color}28`, color: cat.color }}
                      >
                        {renderCategoryIcon(cat.icon, 15)}
                      </div>
                      <div>
                        <p className="text-sm font-bold text-white">{cat.mainCategory}</p>
                        <p className="text-[11px] text-white/45">
                          {subCount} {subCount === 1 ? 'subcategory' : 'subcategories'} · {cat.txCount}{' '}
                          {cat.txCount === 1 ? 'item' : 'items'}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="tabular-nums text-sm font-bold text-white">
                        {formatCompactMoney(cat.totalSpent, symbol)}
                        {cat.monthlyLimit > 0 && (
                          <span className="text-xs font-normal text-white/45">
                            {' '}
                            / {formatCompactMoney(cat.monthlyLimit, symbol)}
                          </span>
                        )}
                      </p>
                      <p
                        className={`text-[11px] font-semibold ${
                          cat.status === 'Over Budget'
                            ? 'text-rose-400'
                            : cat.status === 'Near Limit'
                            ? 'text-amber-400'
                            : 'text-emerald-400'
                        }`}
                      >
                        {cat.monthlyLimit > 0
                          ? cat.remaining >= 0
                            ? `${formatCompactMoney(cat.remaining, symbol)} left`
                            : `${formatCompactMoney(Math.abs(cat.remaining), symbol)} over`
                          : 'No limit'}
                      </p>
                    </div>
                  </div>
                  {cat.monthlyLimit > 0 && (
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            cat.status === 'Over Budget'
                              ? '#F43F5E'
                              : cat.status === 'Near Limit'
                              ? '#F59E0B'
                              : cat.color,
                        }}
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Expenditures Card */}
        <div className="revolut-glass rounded-[22px] p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-white/70">
              {perspective === 'all' ? 'Recent expenditures' : `${perspective}'s expenditures`}
            </span>
            <span className="text-[11px] text-white/45">Tap any row to edit</span>
          </div>

          {filteredExpenditures.length === 0 ? (
            <div className="py-6 text-center text-sm text-white/50">
              {searchQuery ? `No expenditures matching "${searchQuery}"` : 'No expenditures logged yet'}
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {filteredExpenditures.map((exp) => {
                const style =
                  categoryColorMap.get(exp.fullPath) ||
                  categoryColorMap.get(exp.mainCategory) || { color: '#38BDF8', icon: 'tag' };
                const payer = state.members.find((m) => m.name === exp.paidBy);

                return (
                  <button
                    key={exp.id}
                    onClick={() => onOpenEdit(exp)}
                    className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90 active:scale-[0.99]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${style.color}28`, color: style.color }}
                      >
                        {renderCategoryIcon(style.icon, 18)}
                        {payer && (
                          <span
                            className="absolute -right-0.5 -bottom-0.5 flex h-4 w-4 items-center justify-center rounded-full border border-[#121521] text-[8px] font-bold text-black"
                            style={{ backgroundColor: payer.accentColor }}
                          >
                            {payer.initials[0]}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-semibold text-white">{exp.title}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-white/50">
                          <span
                            className="rounded px-1.5 py-0.2 font-semibold"
                            style={{ backgroundColor: `${style.color}24`, color: style.color }}
                          >
                            {exp.fullPath}
                          </span>
                          <span>· {formatShortDate(exp.date)}</span>
                          <span>· {exp.paidBy}</span>
                        </div>
                      </div>
                    </div>

                    <div className="ml-3 shrink-0 text-right">
                      <p className="tabular-nums text-[14px] font-semibold text-white">
                        -{formatMoney(exp.amount, symbol)}
                      </p>
                      <p className="mt-0.5 text-[10px] text-white/45">{exp.scope}</p>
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
            See all ({state.expenditures.length})
          </button>
        </div>
      </div>
    </div>
  );
};

const QuickAction: React.FC<{
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}> = ({ icon, label, onClick }) => (
  <button
    onClick={onClick}
    className="group flex flex-col items-center gap-1.5 transition active:scale-95"
  >
    <div className="flex h-13 w-13 items-center justify-center rounded-full bg-white/16 text-white backdrop-blur-md transition group-hover:bg-white/24">
      {icon}
    </div>
    <span className="text-[12px] font-medium text-white/90">{label}</span>
  </button>
);
