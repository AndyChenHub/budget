import React, { useState } from 'react';
import { Plus, ArrowRight, Sparkles, X, PiggyBank } from 'lucide-react';
import type { AppState } from '../types';
import { formatCompactMoney, formatMoney } from '../utils/format';

interface CardsPocketsScreenProps {
  state: AppState;
  onChangeTheme: (theme: string) => Promise<void>;
  onOpenMoveToPocket: (pocketName: string) => void;
  onCreateAccount: (payload: {
    name: string;
    categoryGroup: string;
    owner: string;
    startingBalance: number;
    goalAmount?: number;
    accentColor?: string;
  }) => Promise<void>;
}

const CARD_THEMES: {
  id: string;
  name: string;
  desc: string;
  swatch: string;
  gradient: string;
  textColor: string;
}[] = [
  {
    id: 'space-grey',
    name: 'Premium · Space Grey',
    desc: 'Brushed metallic finish synced to your shared household budget card.',
    swatch: '#6B7280',
    gradient: 'linear-gradient(155deg, #747882 0%, #52555E 48%, #383A42 100%)',
    textColor: '#F3F4F6',
  },
  {
    id: 'rose',
    name: 'Metal · Rose Gold',
    desc: 'Warm satin rose metallic finish for effortless everyday spending.',
    swatch: '#E5B4AC',
    gradient: 'linear-gradient(155deg, #F0C4BC 0%, #D99B91 52%, #AD7167 100%)',
    textColor: '#1F1412',
  },
  {
    id: 'lavender',
    name: 'Metal · Lavender',
    desc: 'Soft anodized violet-silver finish inspired by Revolut Metal.',
    swatch: '#9FA8DA',
    gradient: 'linear-gradient(155deg, #B8C0F0 0%, #8E97CE 52%, #6069A3 100%)',
    textColor: '#121426',
  },
  {
    id: 'midnight',
    name: 'Ultra · Midnight',
    desc: 'Deep obsidian carbon finish with stealth high-contrast lettering.',
    swatch: '#1F2433',
    gradient: 'linear-gradient(155deg, #2B3247 0%, #161A26 52%, #090B12 100%)',
    textColor: '#F9FAFB',
  },
];

export const CardsPocketsScreen: React.FC<CardsPocketsScreenProps> = ({
  state,
  onChangeTheme,
  onOpenMoveToPocket,
  onCreateAccount,
}) => {
  const [showNewPocket, setShowNewPocket] = useState(false);
  const [pocketName, setPocketName] = useState('');
  const [pocketOwner, setPocketOwner] = useState('Shared');
  const [pocketStart, setPocketStart] = useState('0');
  const [pocketGoal, setPocketGoal] = useState('2500');
  const [busy, setBusy] = useState(false);
  const [localTheme, setLocalTheme] = useState<string | null>(null);

  const symbol = state.settings.CurrencySymbol || '$';
  const currentThemeId = localTheme ?? state.settings.CardTheme;
  const activeTheme =
    CARD_THEMES.find((t) => t.id === currentThemeId) || CARD_THEMES[0];

  const pockets = state.accounts.filter((a) => a.categoryGroup === 'Pocket');

  async function handleCreatePocket(e: React.FormEvent) {
    e.preventDefault();
    if (!pocketName.trim()) return;
    setBusy(true);
    try {
      const palette = ['#34D399', '#FB923C', '#38BDF8', '#C084FC', '#F472B6'];
      await onCreateAccount({
        name: pocketName.trim(),
        categoryGroup: 'Pocket',
        owner: pocketOwner,
        startingBalance: Number(pocketStart) || 0,
        goalAmount: Number(pocketGoal) || 0,
        accentColor: palette[pockets.length % palette.length],
      });
      setPocketName('');
      setShowNewPocket(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="revolut-card-bg min-h-full px-4 pt-5 pb-28 text-white">
      {/* Screen 2 Customisable Badge */}
      <div className="flex flex-col items-center">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-white/85 backdrop-blur-md">
          <Sparkles size={12} className="text-amber-300" />
          Customisable
        </div>

        {/* Vertical Brushed Metallic Revolut Card (Screen 2) */}
        <div
          className="revolut-metal-sheen relative mt-5 flex h-[288px] w-[184px] flex-col justify-between rounded-[18px] p-4 shadow-[0_24px_60px_rgba(0,0,0,0.75)] ring-1 ring-white/20 transition-all duration-500"
          style={{ background: activeTheme.gradient, color: activeTheme.textColor }}
        >
          {/* Top row: EMV Chip + Vertical Revolut Wordmark */}
          <div className="flex items-start justify-between">
            <div className="mt-14 flex flex-col gap-1">
              <span className="origin-top-left rotate-90 text-[9px] font-semibold tracking-[0.2em] uppercase opacity-75">
                {state.settings.HouseholdName}
              </span>
            </div>

            <div className="flex flex-col items-end gap-4">
              {/* Realistic Metallic EMV Chip */}
              <div className="grid h-8 w-10 grid-cols-3 gap-[1px] overflow-hidden rounded-[6px] border border-black/25 bg-gradient-to-br from-white/75 via-zinc-300/80 to-zinc-400/75 p-1">
                <div className="rounded-[1px] border border-black/20" />
                <div className="rounded-[1px] border border-black/20" />
                <div className="rounded-[1px] border border-black/20" />
                <div className="rounded-[1px] border border-black/20" />
                <div className="rounded-[1px] border border-black/20" />
                <div className="rounded-[1px] border border-black/20" />
              </div>

              <span
                className="text-lg font-extrabold tracking-tight"
                style={{ writingMode: 'vertical-rl' }}
              >
                Revolut
              </span>
            </div>
          </div>

          {/* Bottom row: VISA rotated + live monthly spend */}
          <div className="flex items-end justify-between">
            <span
              className="text-base font-black tracking-wider italic opacity-90"
              style={{ writingMode: 'vertical-rl' }}
            >
              VISA
            </span>
            <div className="text-right">
              <p className="text-[9px] font-semibold uppercase opacity-65">Month spend</p>
              <p className="tabular-nums text-xs font-bold">
                {formatCompactMoney(state.summary.monthlySpending, symbol)}
              </p>
            </div>
          </div>
        </div>

        {/* Title & Subtitle (Screen 2) */}
        <h2 className="mt-5 text-[18px] font-bold tracking-tight">{activeTheme.name}</h2>
        <p className="mt-1 max-w-[270px] text-center text-xs leading-relaxed text-white/55">
          {activeTheme.desc}
        </p>

        {/* Interactive Metallic Swatches (Screen 2) */}
        <div className="mt-4 flex items-center gap-3.5">
          {CARD_THEMES.map((t) => {
            const selected = t.id === activeTheme.id;
            return (
              <button
                key={t.id}
                onClick={() => {
                  setLocalTheme(t.id);
                  onChangeTheme(t.id).finally(() => setLocalTheme(null));
                }}
                aria-label={t.name}
                className={`h-8 w-8 rounded-full transition-transform ${
                  selected ? 'scale-110 ring-2 ring-white ring-offset-2 ring-offset-black' : 'opacity-70 hover:opacity-100'
                }`}
                style={{ backgroundColor: t.swatch }}
              />
            );
          })}
        </div>

        {/* Crisp White Pill CTA (Screen 2) */}
        <button
          onClick={() => setShowNewPocket(true)}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-white py-3.5 text-sm font-bold text-black transition hover:bg-white/90 active:scale-[0.98]"
        >
          <Plus size={16} strokeWidth={2.5} /> Create shared pocket
        </button>
      </div>

      {/* Shared Savings Pockets & Vault Goals */}
      <div className="mt-7">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold">Pockets & Goals</h3>
          <span className="text-xs text-white/50">{pockets.length} active</span>
        </div>

        <div className="space-y-3">
          {pockets.map((p) => {
            const pct =
              p.goalAmount > 0 ? Math.min(100, Math.round((p.currentBalance / p.goalAmount) * 100)) : 100;
            return (
              <div
                key={p.id}
                className="rounded-[22px] bg-[#14151C] p-4 ring-1 ring-white/8"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-full"
                      style={{ backgroundColor: `${p.accentColor}28`, color: p.accentColor }}
                    >
                      <PiggyBank size={19} />
                    </div>
                    <div>
                      <p className="text-[15px] font-bold text-white">{p.name}</p>
                      <p className="text-xs text-white/50">
                        {p.owner} pocket · Goal {formatCompactMoney(p.goalAmount, symbol)}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => onOpenMoveToPocket(p.name)}
                    className="flex items-center gap-1 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
                  >
                    Top up <ArrowRight size={12} />
                  </button>
                </div>

                <div className="mt-3.5 flex items-baseline justify-between">
                  <span className="tabular-nums text-lg font-bold text-white">
                    {formatMoney(p.currentBalance, symbol)}
                  </span>
                  <span className="tabular-nums text-xs font-semibold text-white/60">
                    {pct}% of goal
                  </span>
                </div>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${pct}%`, backgroundColor: p.accentColor }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Create New Pocket Modal */}
      {showNewPocket && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
          onClick={() => setShowNewPocket(false)}
        >
          <form
            onSubmit={handleCreatePocket}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-[28px] bg-[#16161A] p-5 pb-8 sm:rounded-[28px]"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold">New Savings Pocket</h3>
              <button
                type="button"
                onClick={() => setShowNewPocket(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X size={16} />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs text-white/60">Pocket Name</label>
                <input
                  required
                  value={pocketName}
                  onChange={(e) => setPocketName(e.target.value)}
                  placeholder="e.g., House Deposit, Wedding Fund"
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-white/60">Owner</label>
                <select
                  value={pocketOwner}
                  onChange={(e) => setPocketOwner(e.target.value)}
                  className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                >
                  <option value="Shared">Shared ({state.settings.HouseholdName})</option>
                  {state.members.map((m) => (
                    <option key={m.id} value={m.name}>
                      {m.name} (Personal)
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-white/60">Starting Balance ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    value={pocketStart}
                    onChange={(e) => setPocketStart(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs text-white/60">Target Goal ({symbol})</label>
                  <input
                    type="number"
                    min="0"
                    value={pocketGoal}
                    onChange={(e) => setPocketGoal(e.target.value)}
                    className="mt-1 w-full rounded-2xl bg-[#222228] px-4 py-3 text-sm text-white outline-none"
                  />
                </div>
              </div>
            </div>
            <button
              disabled={busy}
              className="mt-5 w-full rounded-full bg-white py-3.5 text-sm font-bold text-black disabled:opacity-50"
            >
              {busy ? 'Creating...' : 'Create Pocket'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
