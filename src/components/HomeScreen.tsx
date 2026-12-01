import React, { useMemo, useState } from 'react';
import {
  Search,
  Plus,
  SlidersHorizontal,
  Smartphone,
  ChevronRight,
  X,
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
import { formatSplitLabel } from '../utils/sheetEngine';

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
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroSlide, setHeroSlide] = useState<0 | 1>(0);

  const symbol = state.settings.CurrencySymbol || '$';
  const currentMemberObj = state.members.find((m) => m.name === activeMember) || state.members[0];

  const categoryStyleMap = useMemo(() => {
    const map = new Map<string, { color: string; icon: string }>();
    for (const c of state.categories) {
      map.set(c.fullPath, { color: c.color, icon: c.icon });
      if (c.kind === 'Main') map.set(c.mainCategory, { color: c.color, icon: c.icon });
    }
    return map;
  }, [state.categories]);

  const heroData = useMemo(() => {
    const period = formatPeriodLabel(state.settings.ActiveMonthStart);
    if (perspective !== 'all') {
      const m = state.members.find((x) => x.name === perspective);
      const trueCost = m ? m.trueShare ?? m.personalSpend + m.fairShare : 0;
      const slides = [
        {
          label: `${perspective} · Paid (${period})`,
          amount: m?.totalPaid ?? 0,
          pill: `Your share ${formatCompactMoney(trueCost, symbol)} · Own ${formatCompactMoney(m?.personalSpend ?? 0, symbol)}`,
        },
        {
          label: `${perspective} · Your share (${period})`,
          amount: trueCost,
          pill: `Shared ${formatCompactMoney(m?.fairShare ?? 0, symbol)} · Own ${formatCompactMoney(m?.personalSpend ?? 0, symbol)}`,
        },
      ];
      return slides[heroSlide];
    }

    const slides = [
      {
        label: `Spent · ${period}`,
        amount: state.summary.totalSpent,
        pill: `${formatCompactMoney(Math.max(0, state.summary.budgetRemaining), symbol)} left of ${formatCompactMoney(state.summary.budgetLimit, symbol)}`,
      },
      {
        label: `Remaining · ${period}`,
        amount: state.summary.budgetRemaining,
        pill: `Limit ${formatCompactMoney(state.summary.budgetLimit, symbol)}`,
      },
    ];
    return slides[heroSlide];
  }, [state, perspective, heroSlide, symbol]);

  const { sign, whole, cents } = splitMoneyParts(heroData.amount, symbol);

  const recentExpenditures = useMemo(() => {
    let list = state.expenditures;
    if (perspective !== 'all') {
      list = list.filter((e) => e.paidBy === perspective);
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (e) =>
          e.title.toLowerCase().includes(q) ||
          e.mainCategory.toLowerCase().includes(q) ||
          e.subcategory.toLowerCase().includes(q) ||
          e.paidBy.toLowerCase().includes(q)
      );
    }
    return list.slice(0, 6);
  }, [state.expenditures, perspective, searchQuery]);

  const p1 = state.members[0];
  const p2 = state.members[1];
  const partnerOnlineCount = presence.length;

  return (
    <div className="revolut-home-bg min-h-full pb-28 text-white">
      {/* Minimal Revolut Top Bar */}
      <div className="safe-top flex items-center gap-2.5 px-4 pb-2">
        <button
          onClick={onSwitchActiveMember}
          title={`Logged in as ${activeMember}. Tap to switch profile.`}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-white/25 transition active:scale-95"
          style={{ backgroundColor: currentMemberObj?.accentColor || '#38BDF8' }}
        >
          {currentMemberObj?.initials || 'AL'}
          <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#163FE0] bg-emerald-400" />
        </button>

        <div className="flex flex-1 items-center gap-2 rounded-full bg-white/16 px-3.5 py-2 backdrop-blur-md transition focus-within:bg-white/24">
          <Search size={15} className="shrink-0 text-white/70" />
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
          className="relative flex h-9 items-center gap-1.5 rounded-full bg-white/16 px-3 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/24 active:scale-95"
        >
          <Smartphone size={14} />
          <span>Pair</span>
          {partnerOnlineCount > 1 && (
            <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-400 px-1 text-[10px] font-bold text-black">
              {partnerOnlineCount}
            </span>
          )}
        </button>
      </div>

      {/* Calm Perspective Pills */}
      <div className="mt-3 flex items-center justify-center gap-1.5 px-4">
        <button
          onClick={() => onChangePerspective('all')}
          className={`rounded-full px-3.5 py-1 text-xs font-semibold transition ${
            perspective === 'all'
              ? 'bg-white text-black'
              : 'bg-white/14 text-white/85 hover:bg-white/22'
          }`}
        >
          All
        </button>
        {state.members.map((m) => (
          <button
            key={m.id}
            onClick={() => onChangePerspective(m.name)}
            className={`flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-semibold transition ${
              perspective === m.name
                ? 'bg-white text-black'
                : 'bg-white/14 text-white/85 hover:bg-white/22'
            }`}
          >
            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: m.accentColor }} />
            {m.name}
          </button>
        ))}
      </div>

      {/* Revolut Centered Hero Amount */}
      <div className="mt-7 flex flex-col items-center px-4 text-center">
        <p className="text-[13px] font-medium text-white/75">{heroData.label}</p>

        <button
          onClick={() => setHeroSlide((heroSlide === 0 ? 1 : 0) as 0 | 1)}
          className="mt-1.5 flex items-baseline justify-center tracking-tight transition active:scale-[0.98]"
        >
          <span className="tabular-nums text-[48px] leading-none font-bold text-white">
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
          className="mt-3.5 rounded-full bg-white/16 px-4 py-1.5 text-[12.5px] font-semibold text-white backdrop-blur-md transition hover:bg-white/24 active:scale-95"
        >
          {heroData.pill}
        </button>

        <div className="mt-3.5 flex items-center gap-1.5">
          {[0, 1].map((idx) => (
            <button
              key={idx}
              onClick={() => setHeroSlide(idx as 0 | 1)}
              aria-label={`Hero slide ${idx + 1}`}
              className={`h-1.5 rounded-full transition-all ${
                heroSlide === idx ? 'w-4 bg-white' : 'w-1.5 bg-white/35'
              }`}
            />
          ))}
        </div>
      </div>

      {/* 3 Calm Revolut Quick Actions */}
      <div className="mt-6 grid grid-cols-3 gap-4 px-10">
        <QuickAction
          icon={<Plus size={22} strokeWidth={2.4} />}
          label="Add"
          onClick={() => onOpenAdd()}
        />
        <QuickAction
          icon={<SlidersHorizontal size={19} strokeWidth={2.2} />}
          label="Limit"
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
          icon={<Smartphone size={19} strokeWidth={2.2} />}
          label="Pair"
          onClick={onOpenPair}
        />
      </div>

      {/* Minimal Stacked Cards: 1 Compact Split Strip + 1 Clean Recent List */}
      <div className="mt-7 space-y-3.5 px-4">
        {/* Compact Partner Summary Strip */}
        {p1 && p2 && (
          <button
            onClick={() => onGoBreakdown('people')}
            className="revolut-glass flex w-full items-center justify-between rounded-[22px] px-4 py-3.5 text-left transition hover:bg-[#1e2438]/75 active:scale-[0.99]"
          >
            <div className="flex items-center gap-4">
              <div>
                <p className="flex items-center gap-1.5 text-[11px] text-white/55">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p1.accentColor }} />
                  {p1.name}
                </p>
                <p className="tabular-nums mt-0.5 text-[15px] font-bold text-white">
                  {formatCompactMoney(p1.totalPaid, symbol)}
                </p>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <p className="flex items-center gap-1.5 text-[11px] text-white/55">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: p2.accentColor }} />
                  {p2.name}
                </p>
                <p className="tabular-nums mt-0.5 text-[15px] font-bold text-white">
                  {formatCompactMoney(p2.totalPaid, symbol)}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 text-right">
              <div>
                <p className="text-[10px] text-white/45">Split balance</p>
                <p className="text-xs font-semibold text-sky-300">
                  {state.summary.settlementText}
                </p>
              </div>
              <ChevronRight size={15} className="text-white/40" />
            </div>
          </button>
        )}

        {/* Clean Recent Expenditures Card (Revolut Screen 3) */}
        <div className="revolut-glass rounded-[22px] px-4 pt-3.5 pb-2">
          {recentExpenditures.length === 0 ? (
            <div className="py-8 text-center text-sm text-white/50">
              {searchQuery ? `No results for "${searchQuery}"` : 'No expenditures yet'}
            </div>
          ) : (
            <div className="divide-y divide-white/6">
              {recentExpenditures.map((exp) => {
                const st =
                  categoryStyleMap.get(exp.fullPath) ||
                  categoryStyleMap.get(exp.mainCategory) || { color: '#38BDF8', icon: 'tag' };
                const label = exp.subcategory || exp.mainCategory;

                return (
                  <button
                    key={exp.id}
                    onClick={() => onOpenEdit(exp)}
                    className="flex w-full items-center justify-between py-3 text-left transition hover:opacity-90 active:scale-[0.99]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                        style={{ backgroundColor: `${st.color}26`, color: st.color }}
                      >
                        {renderCategoryIcon(st.icon, 18)}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-[14.5px] font-semibold text-white">
                          {exp.title}
                        </p>
                        <p className="mt-0.5 truncate text-[12px] text-white/50">
                          {label} · {exp.paidBy} · {formatShortDate(exp.date)}
                        </p>
                      </div>
                    </div>

                    <div className="ml-3 shrink-0 text-right">
                      <p className="tabular-nums text-[14.5px] font-semibold text-white">
                        -{formatMoney(exp.amount, symbol)}
                      </p>
                      <p className="tabular-nums text-[10.5px] text-white/45">
                        {formatSplitLabel(exp, state.members, symbol)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <button
            onClick={onOpenLedger}
            className="mt-1 w-full rounded-xl py-2.5 text-center text-[13px] font-semibold text-white/80 transition hover:bg-white/6"
          >
            See all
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
