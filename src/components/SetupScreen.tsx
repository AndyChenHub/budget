import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Smartphone,
  Sparkles,
  Users,
} from 'lucide-react';
import type { AppState } from '../types';
import { fetchAppsScriptCode, fetchNetworkInfo, isNativeApp } from '../api';
import {
  CATEGORY_COLOR_SWATCHES,
  copyToClipboard,
  formatCompactMoney,
  renderCategoryIcon,
} from '../utils/format';

interface SetupScreenProps {
  state: AppState;
  activeMember: string;
  onComplete: (selectedMember: string) => void;
  onUpdateMember: (
    id: string,
    payload: { name?: string; monthlyIncome?: number; personalAllowance?: number }
  ) => Promise<void>;
  onUpdateSettings: (updates: Record<string, string | number>) => Promise<void>;
  onSaveOverallLimit: (limit: number) => Promise<void>;
  onCreateCategory: (payload: {
    kind: 'Main' | 'Sub';
    mainCategory: string;
    subcategory?: string;
    monthlyLimit: number;
    color: string;
    icon: string;
  }) => Promise<void>;
  onConnectWebApp: (url: string) => Promise<void>;
}

const CURRENCIES = [
  { code: 'USD', symbol: '$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'SGD', symbol: 'S$' },
  { code: 'GBP', symbol: '£' },
  { code: 'EUR', symbol: '€' },
];

export const SetupScreen: React.FC<SetupScreenProps> = ({
  state,
  activeMember,
  onComplete,
  onUpdateMember,
  onUpdateSettings,
  onSaveOverallLimit,
  onCreateCategory,
  onConnectWebApp,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Household & People
  const p1 = state.members[0];
  const p2 = state.members[1];
  const [p1Name, setP1Name] = useState(p1?.name || 'Alex');
  const [p2Name, setP2Name] = useState(p2?.name || 'Sam');
  const [p1Income, setP1Income] = useState(String(p1?.monthlyIncome ?? 5600));
  const [p2Income, setP2Income] = useState(String(p2?.monthlyIncome ?? 4400));
  const [selectedSlot, setSelectedSlot] = useState<0 | 1>(
    p2 && activeMember === p2.name ? 1 : 0
  );
  const [currencyCode, setCurrencyCode] = useState(state.settings.Currency || 'USD');
  const [currencySymbol, setCurrencySymbol] = useState(state.settings.CurrencySymbol || '$');
  const [splitRule, setSplitRule] = useState<'50/50' | 'Proportional' | 'Custom'>(
    state.settings.SplitRule === 'Proportional'
      ? 'Proportional'
      : state.settings.SplitRule === 'Custom'
      ? 'Custom'
      : '50/50'
  );
  const [customSplitPct, setCustomSplitPct] = useState<number>(
    Number(state.settings.DefaultSplitP1Pct ?? 60)
  );

  // Step 2: Monthly Budget Limit
  const [monthlyLimit, setMonthlyLimit] = useState(
    String(state.settings.MonthlyBudgetLimit || 4800)
  );

  // Step 3: Categories
  const [newMainName, setNewMainName] = useState('');
  const [addingCat, setAddingCat] = useState(false);

  // Step 4: Sheets & Pair Phone
  const [webAppUrl, setWebAppUrl] = useState(state.connection.webAppUrl || '');
  const [scriptCode, setScriptCode] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);
  const [sheetStatus, setSheetStatus] = useState<string>('');
  const [qrUrl, setQrUrl] = useState('');
  const [pairLink, setPairLink] = useState('');

  const mainCategories = state.categories.filter((c) => c.kind === 'Main');
  const chosenMemberName = selectedSlot === 0 ? p1Name.trim() || 'Alex' : p2Name.trim() || 'Sam';
  const partnerName = selectedSlot === 0 ? p2Name.trim() || 'Sam' : p1Name.trim() || 'Alex';

  useEffect(() => {
    if (step !== 4) return;
    fetchAppsScriptCode()
      .then((res) => setScriptCode(res.code))
      .catch(() => {});

    fetchNetworkInfo()
      .then((net) => {
        const useDeepLink = isNativeApp() || window.location.protocol === 'capacitor:';
        const u = useDeepLink
          ? new URL('revolutbudget://pair')
          : new URL(
              net.primaryIp && net.primaryIp !== 'localhost'
                ? `http://${net.primaryIp}:${window.location.port || net.webPort}`
                : window.location.origin
            );
        u.searchParams.set('member', partnerName);
        if (state.settings.PairCode) u.searchParams.set('pair', state.settings.PairCode);
        if (webAppUrl.trim()) u.searchParams.set('webapp', webAppUrl.trim());
        const full = u.toString();
        setPairLink(full);
        return QRCode.toDataURL(full, {
          width: 210,
          margin: 2,
          color: { dark: '#0B1226', light: '#FFFFFF' },
        });
      })
      .then((dataUrl) => {
        if (dataUrl) setQrUrl(dataUrl);
      })
      .catch(() => {});
  }, [step, partnerName, state.settings.PairCode, webAppUrl]);

  async function handleNextFromStep1() {
    const clean1 = p1Name.trim();
    const clean2 = p2Name.trim();
    if (!clean1 || !clean2) {
      setError('Enter names for both people');
      return;
    }
    if (clean1.toLowerCase() === clean2.toLowerCase()) {
      setError('Use two different names so each person is tracked separately');
      return;
    }
    setError('');
    setBusy(true);
    try {
      if (p1) {
        await onUpdateMember(p1.id, {
          name: clean1,
          monthlyIncome: Number(p1Income) || 0,
        });
      }
      if (p2) {
        await onUpdateMember(p2.id, {
          name: clean2,
          monthlyIncome: Number(p2Income) || 0,
        });
      }
      await onUpdateSettings({
        Currency: currencyCode,
        CurrencySymbol: currencySymbol,
        SplitRule: splitRule,
        DefaultSplitP1Pct: customSplitPct,
        HouseholdName: `${clean1} & ${clean2}`,
      });
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save household setup');
    } finally {
      setBusy(false);
    }
  }

  async function handleNextFromStep2() {
    const num = Number(monthlyLimit);
    if (Number.isNaN(num) || num <= 0) {
      setError('Enter a monthly budget greater than 0');
      return;
    }
    setError('');
    setBusy(true);
    try {
      await onSaveOverallLimit(num);
      setStep(3);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save monthly limit');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickAddMain(e: React.FormEvent) {
    e.preventDefault();
    const clean = newMainName.trim();
    if (!clean) return;
    setAddingCat(true);
    setError('');
    try {
      await onCreateCategory({
        kind: 'Main',
        mainCategory: clean,
        monthlyLimit: 0,
        color: CATEGORY_COLOR_SWATCHES[mainCategories.length % CATEGORY_COLOR_SWATCHES.length],
        icon: 'folder',
      });
      setNewMainName('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add category');
    } finally {
      setAddingCat(false);
    }
  }

  async function handleTestSheetConnect() {
    if (!webAppUrl.trim()) return;
    setBusy(true);
    setError('');
    setSheetStatus('');
    try {
      await onConnectWebApp(webAppUrl.trim());
      setSheetStatus('Connected & synced live with Google Sheets!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection failed');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyScript() {
    if (!scriptCode) return;
    const ok = await copyToClipboard(scriptCode);
    if (ok) {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2000);
    }
  }

  const numLimit = Number(monthlyLimit) || 0;
  const totalInc = (Number(p1Income) || 0) + (Number(p2Income) || 0);
  const p1SharePct =
    splitRule === 'Proportional' && totalInc > 0
      ? (Number(p1Income) || 0) / totalInc
      : splitRule === 'Custom'
      ? customSplitPct / 100
      : 0.5;
  const p2SharePct = 1 - p1SharePct;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col text-white ${
        step === 1 ? 'revolut-home-bg' : 'bg-black'
      }`}
    >
      <div className="safe-top safe-bottom mx-auto flex h-full w-full max-w-[430px] flex-col justify-between overflow-y-auto px-5">
        {/* Top Progress Header */}
        <div>
          <div className="flex items-center justify-between pt-2">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => {
                  setError('');
                  setStep((step - 1) as 1 | 2 | 3 | 4);
                }}
                aria-label="Previous step"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/20"
              >
                <ArrowLeft size={17} />
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-sm font-black text-black">
                  R
                </span>
                <span className="text-sm font-bold tracking-tight">Setup</span>
              </div>
            )}

            {/* 4-Step Progress Pills */}
            <div className="flex items-center gap-1.5">
              {[1, 2, 3, 4].map((s) => (
                <span
                  key={s}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    s === step
                      ? 'w-7 bg-white'
                      : s < step
                      ? 'w-3 bg-sky-400'
                      : 'w-3 bg-white/20'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() => onComplete(chosenMemberName)}
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-white/65 transition hover:text-white"
            >
              Skip
            </button>
          </div>

          {/* STEP 1: HOUSEHOLD & PEOPLE */}
          {step === 1 && (
            <div className="mt-7 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold text-white/90">
                  <Sparkles size={12} className="text-sky-300" /> Step 1 of 4
                </span>
                <h1 className="mt-3 text-[30px] leading-tight font-bold tracking-tight">
                  Who&apos;s sharing this budget?
                </h1>
                <p className="mt-1.5 text-sm text-white/70">
                  Set both names so you can track overall and individual spend effortlessly.
                </p>
              </div>

              <div className="revolut-glass rounded-[22px] p-4 space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-semibold text-white/60">Person 1</label>
                    <input
                      value={p1Name}
                      onChange={(e) => setP1Name(e.target.value)}
                      placeholder="Alex"
                      className="mt-1 w-full rounded-2xl bg-black/45 px-3.5 py-3 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-sky-400"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-semibold text-white/60">Person 2</label>
                    <input
                      value={p2Name}
                      onChange={(e) => setP2Name(e.target.value)}
                      placeholder="Sam"
                      className="mt-1 w-full rounded-2xl bg-black/45 px-3.5 py-3 text-sm font-semibold text-white outline-none focus:ring-2 focus:ring-purple-400"
                    />
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-white/60">This phone belongs to</p>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    {[
                      { idx: 0 as const, name: p1Name.trim() || 'Person 1', color: '#38BDF8' },
                      { idx: 1 as const, name: p2Name.trim() || 'Person 2', color: '#C084FC' },
                    ].map((opt) => (
                      <button
                        key={opt.idx}
                        type="button"
                        onClick={() => setSelectedSlot(opt.idx)}
                        className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                          selectedSlot === opt.idx
                            ? 'bg-white text-black'
                            : 'bg-black/40 text-white/75 hover:bg-black/55'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: opt.color }}
                        />
                        {opt.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Currency & Split Rule */}
              <div className="revolut-glass rounded-[22px] p-4 space-y-3.5">
                <div>
                  <p className="text-[11px] font-semibold text-white/60">Currency</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {CURRENCIES.map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => {
                          setCurrencyCode(c.code);
                          setCurrencySymbol(c.symbol);
                        }}
                        className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                          currencyCode === c.code
                            ? 'bg-white text-black'
                            : 'bg-black/40 text-white/75 hover:bg-black/60'
                        }`}
                      >
                        {c.code} ({c.symbol})
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[11px] font-semibold text-white/60">
                    Default split for new expenses
                  </p>
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        ['50/50', '50 / 50'],
                        ['Proportional', 'By income'],
                        ['Custom', 'Custom %'],
                      ] as const
                    ).map(([r, label]) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setSplitRule(r)}
                        className={`rounded-xl py-2.5 text-xs font-bold transition ${
                          splitRule === r
                            ? 'bg-white text-black'
                            : 'bg-black/40 text-white/75 hover:bg-black/60'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-[11px] text-white/50">
                    You can also split any individual expense however you like ({currencySymbol}, %, shares, or 100%).
                  </p>
                </div>

                {splitRule === 'Custom' && (
                  <div className="rounded-xl bg-black/40 p-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-sky-300">
                        {p1Name || 'Person 1'} · {customSplitPct}%
                      </span>
                      <span className="text-purple-300">
                        {p2Name || 'Person 2'} · {100 - customSplitPct}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="5"
                      value={customSplitPct}
                      onChange={(e) => setCustomSplitPct(Number(e.target.value))}
                      className="mt-2 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-white"
                    />
                  </div>
                )}

                {splitRule === 'Proportional' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <label className="text-[11px] text-white/55">
                        {p1Name || 'Person 1'} income ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={p1Income}
                        onChange={(e) => setP1Income(e.target.value)}
                        className="tabular-nums mt-1 w-full rounded-xl bg-black/50 px-3 py-2 text-sm text-white outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-white/55">
                        {p2Name || 'Person 2'} income ({currencySymbol})
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={p2Income}
                        onChange={(e) => setP2Income(e.target.value)}
                        className="tabular-nums mt-1 w-full rounded-xl bg-black/50 px-3 py-2 text-sm text-white outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: MONTHLY BUDGET LIMIT */}
          {step === 2 && (
            <div className="mt-7 space-y-6">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80">
                  Step 2 of 4
                </span>
                <h1 className="mt-3 text-[30px] leading-tight font-bold tracking-tight">
                  Set your monthly budget
                </h1>
                <p className="mt-1.5 text-sm text-white/55">
                  Your target household spend limit each month. You can change it anytime.
                </p>
              </div>

              <div className="rounded-[24px] bg-[#141418] p-6 text-center ring-1 ring-white/8">
                <p className="text-xs font-medium text-white/50">Monthly limit</p>
                <div className="mt-3 flex items-baseline justify-center">
                  <span className="text-3xl font-bold text-white/60">{currencySymbol}</span>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    inputMode="decimal"
                    autoFocus
                    value={monthlyLimit}
                    onChange={(e) => setMonthlyLimit(e.target.value)}
                    className="tabular-nums w-44 bg-transparent text-center text-[46px] leading-none font-bold text-white outline-none"
                  />
                </div>

                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {[2500, 3500, 4800, 6500, 8000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setMonthlyLimit(String(preset))}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        monthlyLimit === String(preset)
                          ? 'bg-white text-black'
                          : 'bg-[#222229] text-white/75 hover:bg-[#2E2E38]'
                      }`}
                    >
                      {currencySymbol}
                      {preset.toLocaleString()}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clean Split Share Preview */}
              <div className="rounded-[22px] bg-[#141418] p-4 ring-1 ring-white/6">
                <div className="flex items-center gap-2 text-xs font-semibold text-white/65">
                  <Users size={14} className="text-sky-400" />
                  <span>
                    Target monthly split (
                    {splitRule === 'Custom'
                      ? `${customSplitPct}/${100 - customSplitPct}%`
                      : splitRule}
                    )
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-black/45 p-3">
                    <p className="text-xs text-white/55">{p1Name || 'Person 1'}</p>
                    <p className="tabular-nums mt-1 text-lg font-bold text-sky-300">
                      {formatCompactMoney(Math.round(numLimit * p1SharePct), currencySymbol)}
                    </p>
                    <p className="text-[11px] text-white/40">{Math.round(p1SharePct * 100)}% share</p>
                  </div>
                  <div className="rounded-2xl bg-black/45 p-3">
                    <p className="text-xs text-white/55">{p2Name || 'Person 2'}</p>
                    <p className="tabular-nums mt-1 text-lg font-bold text-purple-300">
                      {formatCompactMoney(Math.round(numLimit * p2SharePct), currencySymbol)}
                    </p>
                    <p className="text-[11px] text-white/40">{Math.round(p2SharePct * 100)}% share</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* STEP 3: CUSTOM MAIN CATEGORIES & SUBCATEGORIES */}
          {step === 3 && (
            <div className="mt-7 space-y-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80">
                  Step 3 of 4
                </span>
                <h1 className="mt-3 text-[30px] leading-tight font-bold tracking-tight">
                  Your spending groups
                </h1>
                <p className="mt-1.5 text-sm text-white/55">
                  Subcategories like Travel or Groceries automatically roll up into their main group.
                </p>
              </div>

              {/* Add Custom Main Category Inline */}
              <form onSubmit={handleQuickAddMain} className="flex gap-2">
                <input
                  value={newMainName}
                  onChange={(e) => setNewMainName(e.target.value)}
                  placeholder="Add custom group (e.g., Car, Kids, Pets)..."
                  className="flex-1 rounded-full bg-[#1C1C22] px-4 py-3 text-sm text-white placeholder-white/40 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <button
                  type="submit"
                  disabled={addingCat || !newMainName.trim()}
                  className="flex items-center gap-1 rounded-full bg-white px-4 py-3 text-xs font-bold text-black transition disabled:opacity-35"
                >
                  <Plus size={15} /> Add
                </button>
              </form>

              <div className="space-y-2.5">
                {mainCategories.map((main) => {
                  const subs = state.categories.filter(
                    (c) => c.kind === 'Sub' && c.mainCategory === main.mainCategory
                  );
                  return (
                    <div
                      key={main.id}
                      className="rounded-[20px] bg-[#141418] p-3.5 ring-1 ring-white/6"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
                          style={{ backgroundColor: main.color, color: '#05070E' }}
                        >
                          {renderCategoryIcon(main.icon, 16)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-white">{main.mainCategory}</p>
                          <p className="truncate text-xs text-white/45">
                            {subs.length > 0
                              ? subs.map((s) => s.subcategory).join(' · ')
                              : 'Ready for subcategories'}
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <p className="flex items-center gap-1.5 text-xs text-white/45">
                <FolderPlus size={13} /> You can add, rename, or regroup subcategories anytime in Categories.
              </p>
            </div>
          )}

          {/* STEP 4: CONNECT GOOGLE SHEET & PAIR SECOND PHONE */}
          {step === 4 && (
            <div className="mt-7 space-y-4">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-white/80">
                  Step 4 of 4 · Optional
                </span>
                <h1 className="mt-3 text-[28px] leading-tight font-bold tracking-tight">
                  Connect Sheet &amp; Partner
                </h1>
                <p className="mt-1 text-sm text-white/55">
                  Sync live to Google Sheets and scan the QR code on {partnerName}&apos;s phone.
                </p>
              </div>

              {/* Pair Partner QR Card */}
              <div className="flex items-center gap-4 rounded-[22px] bg-gradient-to-br from-[#162666] to-[#12141E] p-4 ring-1 ring-white/10">
                {qrUrl ? (
                  <div className="shrink-0 rounded-xl bg-white p-1.5">
                    <img src={qrUrl} alt="Setup partner QR code" className="h-24 w-24 rounded" />
                  </div>
                ) : (
                  <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-xl bg-white/10">
                    <Smartphone size={24} className="text-white/50" />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-bold text-white">Pair {partnerName}&apos;s Phone</p>
                  <p className="mt-1 text-xs leading-relaxed text-white/65">
                    Point {partnerName}&apos;s camera at this QR code to open the synced budget immediately.
                  </p>
                  {pairLink && (
                    <p className="mt-1.5 truncate font-mono text-[10px] text-sky-300">{pairLink}</p>
                  )}
                </div>
              </div>

              {/* Google Sheets Live Sync Card */}
              <div className="rounded-[22px] bg-[#141418] p-4 ring-1 ring-white/8 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileSpreadsheet size={16} className="text-emerald-400" />
                    <span className="text-sm font-bold">Google Sheet Backend</span>
                  </div>
                  <a
                    href={state.connection.spreadsheetUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1 text-xs font-semibold text-emerald-300"
                  >
                    Open <ExternalLink size={12} />
                  </a>
                </div>

                <div className="flex items-center justify-between gap-2 rounded-xl bg-black/40 px-3 py-2 text-xs text-white/65">
                  <span>Paste Apps Script into your Sheet</span>
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="flex shrink-0 items-center gap-1 rounded-full bg-sky-500/20 px-2.5 py-1 text-[11px] font-bold text-sky-300"
                  >
                    {copiedScript ? <Check size={11} /> : <Copy size={11} />}
                    {copiedScript ? 'Copied' : 'Copy Code.gs'}
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={webAppUrl}
                    onChange={(e) => setWebAppUrl(e.target.value)}
                    placeholder="Paste /exec Web App URL (optional)"
                    className="min-w-0 flex-1 rounded-xl bg-[#1F2028] px-3 py-2.5 font-mono text-[11px] text-white placeholder-white/35 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  {webAppUrl.trim() && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleTestSheetConnect}
                      className="rounded-xl bg-emerald-500 px-3.5 text-xs font-bold text-black"
                    >
                      Test
                    </button>
                  )}
                </div>

                {sheetStatus && (
                  <p className="text-xs font-semibold text-emerald-400">{sheetStatus}</p>
                )}
              </div>
            </div>
          )}

          {error && (
            <p className="mt-4 rounded-xl bg-rose-500/20 px-3 py-2 text-center text-xs font-medium text-rose-300">
              {error}
            </p>
          )}
        </div>

        {/* Bottom Pinned Primary CTA */}
        <div className="mt-6">
          {step === 1 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleNextFromStep1}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Continue'} <ArrowRight size={17} strokeWidth={2.5} />
            </button>
          )}

          {step === 2 && (
            <button
              type="button"
              disabled={busy}
              onClick={handleNextFromStep2}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Continue'} <ArrowRight size={17} strokeWidth={2.5} />
            </button>
          )}

          {step === 3 && (
            <button
              type="button"
              onClick={() => setStep(4)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98]"
            >
              Continue <ArrowRight size={17} strokeWidth={2.5} />
            </button>
          )}

          {step === 4 && (
            <button
              type="button"
              onClick={() => onComplete(chosenMemberName)}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-4 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98]"
            >
              <Check size={17} strokeWidth={2.5} /> Start Budgeting
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
