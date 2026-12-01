import React, { useEffect, useState } from 'react';
import {
  FileSpreadsheet,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  Link2,
  Download,
  CheckCircle2,
  AlertCircle,
  Settings2,
  GitBranch,
  ArrowDownToLine,
  Smartphone,
} from 'lucide-react';
import type { AppState, UpdateStatus } from '../types';
import {
  checkAppUpdate,
  fetchAppsScriptCode,
  getBuildInfo,
  isNativeApp,
  pullAndUpdateFromGitHub,
} from '../api';
import { copyToClipboard, formatCompactMoney, formatMoney } from '../utils/format';

interface SheetsHubScreenProps {
  state: AppState;
  onSync: () => Promise<void>;
  onConnectWebApp: (url: string) => Promise<void>;
  onUpdateSettings: (updates: Record<string, string | number>) => Promise<void>;
  onOpenSetup: () => void;
}

const CURRENCIES = [
  { code: 'USD', symbol: '$' },
  { code: 'AUD', symbol: 'A$' },
  { code: 'SGD', symbol: 'S$' },
  { code: 'GBP', symbol: '£' },
  { code: 'EUR', symbol: '€' },
];

export const SheetsHubScreen: React.FC<SheetsHubScreenProps> = ({
  state,
  onSync,
  onConnectWebApp,
  onUpdateSettings,
  onOpenSetup,
}) => {
  const [webAppUrl, setWebAppUrl] = useState(state.connection.webAppUrl || '');
  const [scriptCode, setScriptCode] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewTab, setPreviewTab] = useState<'main' | 'sub' | 'members' | 'expenditures'>('main');

  // GitHub Pull & Update state
  const buildInfo = getBuildInfo();
  const [updateInfo, setUpdateInfo] = useState<UpdateStatus | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<{
    type: 'ok' | 'err';
    text: string;
    needsStash?: boolean;
    reloadedReady?: boolean;
  } | null>(null);
  const [copiedSource, setCopiedSource] = useState(false);

  const symbol = state.settings.CurrencySymbol || '$';
  const mainCats = state.categories.filter((c) => c.kind === 'Main');
  const subCats = state.categories.filter((c) => c.kind === 'Sub');

  useEffect(() => {
    setWebAppUrl(state.connection.webAppUrl || '');
  }, [state.connection.webAppUrl]);

  useEffect(() => {
    fetchAppsScriptCode()
      .then((res) => setScriptCode(res.code))
      .catch(() => {});
  }, []);

  async function handleCopyScript() {
    if (!scriptCode) return;
    const ok = await copyToClipboard(scriptCode);
    if (ok) {
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2500);
    }
  }

  async function handleCheckUpdate() {
    setCheckingUpdate(true);
    setUpdateMsg(null);
    try {
      const info = await checkAppUpdate();
      setUpdateInfo(info);
      if (info.fetchError) {
        setUpdateMsg({ type: 'err', text: info.fetchError });
      } else if (info.updateAvailable) {
        setUpdateMsg({
          type: 'ok',
          text:
            info.mode === 'git-server'
              ? `${info.commitsBehind} new commit${info.commitsBehind === 1 ? '' : 's'} ready to pull from GitHub.`
              : `Newer GitHub build${info.latestBuild ? ` (#${info.latestBuild})` : ''} is available.`,
        });
      } else {
        setUpdateMsg({
          type: 'ok',
          text: `Up to date with GitHub (${info.latestSha || info.currentSha}).`,
        });
      }
    } catch (err) {
      setUpdateMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to check GitHub for updates',
      });
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handlePullFromGitHub(autoStash = false) {
    setApplyingUpdate(true);
    setUpdateMsg(null);
    try {
      const res = await pullAndUpdateFromGitHub({ autoStash });
      setUpdateMsg({
        type: 'ok',
        text: res.message,
        reloadedReady: !res.alreadyUpToDate && res.rebuilt,
      });
      const refreshed = await checkAppUpdate().catch(() => null);
      if (refreshed) setUpdateInfo(refreshed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Pull failed';
      setUpdateMsg({
        type: 'err',
        text: msg,
        needsStash: msg.toLowerCase().includes('uncommitted'),
      });
    } finally {
      setApplyingUpdate(false);
    }
  }

  async function handleCopyAltStoreSource() {
    const src =
      updateInfo?.altstoreSourceUrl ||
      `https://github.com/${buildInfo.repo}/releases/download/ipa-latest/altstore-source.json`;
    const ok = await copyToClipboard(src);
    if (ok) {
      setCopiedSource(true);
      setTimeout(() => setCopiedSource(false), 2200);
    }
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    setConnecting(true);
    setStatusMsg(null);
    try {
      await onConnectWebApp(webAppUrl.trim());
      setStatusMsg({
        type: 'ok',
        text: webAppUrl.trim()
          ? 'Connected & synced live with Google Sheets!'
          : 'Disconnected Apps Script (using local formula mirror).',
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Connection failed',
      });
    } finally {
      setConnecting(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setStatusMsg(null);
    try {
      await onSync();
      setStatusMsg({ type: 'ok', text: 'Synced latest data from Google Sheets.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Sync failed',
      });
    } finally {
      setSyncing(false);
    }
  }

  async function handleExportCsv() {
    const p1 = state.members[0]?.name || 'Person 1';
    const p2 = state.members[1]?.name || 'Person 2';
    const headers = ['Kind', 'FullPath', 'MainCategory', 'Subcategory', 'Limit', p1, p2, 'TotalSpent', 'Remaining', 'Status'];
    const rows = state.categories.map((c) => [
      c.kind,
      c.fullPath,
      c.mainCategory,
      c.subcategory,
      c.monthlyLimit,
      c.person1Spent,
      c.person2Spent,
      c.totalSpent,
      c.remaining,
      c.status,
    ]);
    const csv = [headers, ...rows].map((r) => r.join(',')).join('\n');
    const filename = `budget-breakdown-${state.settings.ActiveMonthStart?.slice(0, 7) || 'export'}.csv`;

    if (isNativeApp()) {
      try {
        if (navigator.share) {
          await navigator.share({ title: filename, text: csv });
          return;
        }
      } catch {
        // User cancelled or share unsupported; fall back to clipboard
      }
      const copied = await copyToClipboard(csv);
      setStatusMsg({
        type: copied ? 'ok' : 'err',
        text: copied ? 'CSV copied to clipboard (paste into Notes or Sheets).' : 'Could not export CSV.',
      });
      return;
    }

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="safe-top min-h-full bg-black px-4 pb-28 text-white">
      <div className="flex items-center justify-between pt-1">
        <div>
          <h1 className="text-[28px] font-bold tracking-tight">Google Sheets</h1>
          <p className="text-xs text-white/50">Live 6-tab Main.Sub expenditure backend</p>
        </div>
        <button
          onClick={handleSyncNow}
          disabled={syncing}
          className="flex items-center gap-1.5 rounded-full bg-[#1C1C1E] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#2C2C2E]"
        >
          <RefreshCw size={13} className={syncing ? 'animate-spin' : ''} />
          Sync
        </button>
      </div>

      {/* Live Google Sheet Card */}
      <div className="mt-4 rounded-[22px] bg-gradient-to-br from-[#0F2A24] via-[#101C26] to-[#13141C] p-4 ring-1 ring-emerald-500/25">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-400">
            <FileSpreadsheet size={22} />
          </div>
          <div>
            <p className="text-sm font-bold text-white">Revolut Budget OS</p>
            <div className="mt-0.5 flex items-center gap-1.5">
              <span
                className={`h-2 w-2 rounded-full ${
                  state.connection.connected ? 'bg-emerald-400' : 'bg-sky-400'
                }`}
              />
              <span className="text-xs text-white/65">
                {state.connection.connected
                  ? 'Bi-directional Live Sync Active'
                  : 'Sheet Ready · Paste Web App URL to Sync Live'}
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-2">
          <a
            href={state.connection.spreadsheetUrl}
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-full bg-white py-2.5 text-xs font-bold text-black transition hover:bg-white/90"
          >
            Open Sheet <ExternalLink size={13} />
          </a>
          <button
            onClick={handleExportCsv}
            className="flex items-center justify-center gap-1.5 rounded-full bg-white/12 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
          >
            <Download size={13} /> Export CSV
          </button>
        </div>
      </div>

      {/* 60-Second Apps Script Bridge */}
      <div className="mt-4 rounded-[22px] bg-[#141418] p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link2 size={15} className="text-sky-400" />
            <h2 className="text-sm font-bold">Bi-Directional Live Bridge</h2>
          </div>
          <button
            onClick={handleCopyScript}
            className="flex items-center gap-1 rounded-full bg-sky-500/20 px-3 py-1 text-[11px] font-bold text-sky-300 transition hover:bg-sky-500/30"
          >
            {copiedScript ? <Check size={12} /> : <Copy size={12} />}
            {copiedScript ? 'Code.gs Copied!' : 'Copy Code.gs'}
          </button>
        </div>

        <ol className="mt-2.5 space-y-1 text-[11.5px] leading-relaxed text-white/60">
          <li>1. Open your Sheet → <span className="text-white/90">Extensions → Apps Script</span>.</li>
          <li>2. Paste <span className="font-mono text-sky-300">Code.gs</span> (tap Copy above) and save.</li>
          <li>3. Click <span className="text-white/90">Deploy → New deployment → Web app</span> (Access: Anyone) and paste the <span className="font-mono text-white/85">/exec</span> URL:</li>
        </ol>

        <form onSubmit={handleConnect} className="mt-3 space-y-2.5">
          <input
            type="url"
            value={webAppUrl}
            onChange={(e) => setWebAppUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/.../exec"
            className="w-full rounded-2xl bg-[#1F2028] px-3.5 py-3 font-mono text-xs text-white placeholder-white/30 outline-none focus:ring-2 focus:ring-blue-500"
          />
          <button
            type="submit"
            disabled={connecting}
            className="w-full rounded-full bg-white py-3 text-xs font-bold text-black transition active:scale-[0.98] disabled:opacity-50"
          >
            {connecting ? 'Testing & Syncing...' : 'Connect & Sync Live with Google Sheets'}
          </button>
        </form>

        {statusMsg && (
          <div
            className={`mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/15 text-rose-300'
            }`}
          >
            {statusMsg.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            <span>{statusMsg.text}</span>
          </div>
        )}
      </div>

      {/* Live Sheet Inspector */}
      <div className="mt-4 rounded-[22px] bg-[#141418] p-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Live Sheet Inspector</h2>
          <span className="text-[11px] text-white/45">6 active tabs</span>
        </div>

        <div className="no-scrollbar mt-3 flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ['main', 'Categories'],
              ['sub', 'Subcategories'],
              ['members', 'People'],
              ['expenditures', 'Recent'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setPreviewTab(id)}
              className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                previewTab === id ? 'bg-white text-black' : 'bg-[#222229] text-white/65'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="mt-3 overflow-x-auto rounded-xl border border-white/8">
          {previewTab === 'main' && (
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#1C1E2A] text-white/65">
                <tr>
                  <th className="px-2.5 py-2">Main</th>
                  <th className="px-2 py-2 text-right">{state.members[0]?.name}</th>
                  <th className="px-2 py-2 text-right">{state.members[1]?.name}</th>
                  <th className="px-2 py-2 text-right">Total</th>
                  <th className="px-2.5 py-2 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {mainCats.map((c) => (
                  <tr key={c.id}>
                    <td className="px-2.5 py-2 font-semibold text-white">{c.mainCategory}</td>
                    <td className="tabular-nums px-2 py-2 text-right text-sky-300">
                      {formatCompactMoney(c.person1Spent, symbol)}
                    </td>
                    <td className="tabular-nums px-2 py-2 text-right text-purple-300">
                      {formatCompactMoney(c.person2Spent, symbol)}
                    </td>
                    <td className="tabular-nums px-2 py-2 text-right font-bold text-white">
                      {formatCompactMoney(c.totalSpent, symbol)}
                    </td>
                    <td className="px-2.5 py-2 text-right">
                      <span
                        className={`inline-block whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          c.status === 'Over Budget'
                            ? 'bg-rose-500/20 text-rose-300'
                            : c.status === 'Near Limit'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {previewTab === 'sub' && (
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#1C1E2A] text-white/65">
                <tr>
                  <th className="px-2.5 py-2">Subcategory</th>
                  <th className="px-2 py-2">Group</th>
                  <th className="px-2 py-2 text-right">Spent</th>
                  <th className="px-2.5 py-2 text-right">Left</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {subCats.map((c) => (
                  <tr key={c.id}>
                    <td className="px-2.5 py-2 font-semibold text-white">{c.subcategory}</td>
                    <td className="px-2 py-2 text-white/55">{c.mainCategory}</td>
                    <td className="tabular-nums px-2 py-2 text-right font-semibold text-white">
                      {formatCompactMoney(c.totalSpent, symbol)}
                    </td>
                    <td className="tabular-nums px-2.5 py-2 text-right text-emerald-400">
                      {c.monthlyLimit > 0 ? formatCompactMoney(c.remaining, symbol) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {previewTab === 'members' && (
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#1C1E2A] text-white/65">
                <tr>
                  <th className="px-2.5 py-2">Person</th>
                  <th className="px-2 py-2 text-right">Paid</th>
                  <th className="px-2 py-2 text-right">Shared</th>
                  <th className="px-2 py-2 text-right">Fair Share</th>
                  <th className="px-2.5 py-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {state.members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-2.5 py-2 font-semibold text-white">{m.name}</td>
                    <td className="tabular-nums px-2 py-2 text-right">
                      {formatCompactMoney(m.totalPaid, symbol)}
                    </td>
                    <td className="tabular-nums px-2 py-2 text-right">
                      {formatCompactMoney(m.sharedPaid, symbol)}
                    </td>
                    <td className="tabular-nums px-2 py-2 text-right">
                      {formatCompactMoney(m.fairShare, symbol)}
                    </td>
                    <td
                      className={`tabular-nums px-2.5 py-2 text-right font-bold ${
                        m.netSettlement >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatMoney(m.netSettlement, symbol, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {previewTab === 'expenditures' && (
            <table className="w-full text-left text-[11px]">
              <thead className="bg-[#1C1E2A] text-white/65">
                <tr>
                  <th className="px-2.5 py-2">Title</th>
                  <th className="px-2 py-2">Path</th>
                  <th className="px-2 py-2">By</th>
                  <th className="px-2.5 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/6">
                {state.expenditures.slice(0, 12).map((e) => (
                  <tr key={e.id}>
                    <td className="max-w-[100px] truncate px-2.5 py-2 font-medium text-white">
                      {e.title}
                    </td>
                    <td className="max-w-[110px] truncate px-2 py-2 font-mono text-[10px] text-sky-300">
                      {e.fullPath}
                    </td>
                    <td className="px-2 py-2 text-white/70">{e.paidBy}</td>
                    <td className="tabular-nums px-2.5 py-2 text-right font-semibold text-white">
                      {formatCompactMoney(e.amount, symbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Preferences */}
      <div className="mt-4 rounded-[22px] bg-[#141418] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Settings2 size={15} className="text-sky-400" />
          <h2 className="text-sm font-bold">Household Preferences</h2>
        </div>
        <div className="space-y-3">
          <div>
            <p className="mb-1.5 text-xs text-white/55">Currency</p>
            <div className="flex flex-wrap gap-1.5">
              {CURRENCIES.map((c) => (
                <button
                  key={c.code}
                  onClick={() =>
                    onUpdateSettings({ Currency: c.code, CurrencySymbol: c.symbol })
                  }
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    state.settings.Currency === c.code
                      ? 'bg-white text-black'
                      : 'bg-[#222229] text-white/70 hover:bg-[#2E2E38]'
                  }`}
                >
                  {c.code} ({c.symbol})
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs text-white/55">Default Split for New Expenses</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  ['50/50', '50 / 50'],
                  ['Proportional', 'By income'],
                  ['Custom', 'Custom %'],
                ] as const
              ).map(([rule, label]) => (
                <button
                  key={rule}
                  onClick={() => onUpdateSettings({ SplitRule: rule })}
                  className={`rounded-xl py-2.5 text-xs font-bold transition ${
                    state.settings.SplitRule === rule
                      ? 'bg-white text-black'
                      : 'bg-[#222229] text-white/70 hover:bg-[#2E2E38]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={onOpenSetup}
            className="w-full rounded-full bg-white/10 py-3 text-xs font-bold text-white transition hover:bg-white/18"
          >
            Run Guided Setup Wizard
          </button>
        </div>
      </div>

      {/* Pull & Update from GitHub Card */}
      <div className="mt-4 rounded-[22px] bg-[#141418] p-4 ring-1 ring-white/6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch size={15} className="text-sky-400" />
            <div>
              <h2 className="text-sm font-bold text-white">App Updates (GitHub)</h2>
              <p className="font-mono text-[10.5px] text-white/45">
                v{buildInfo.version}
                {buildInfo.build !== 'local' ? ` · Build #${buildInfo.build}` : ''} ·{' '}
                {updateInfo?.currentSha || buildInfo.sha}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCheckUpdate}
            disabled={checkingUpdate || applyingUpdate}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-bold text-white transition hover:bg-white/18 disabled:opacity-50"
          >
            <RefreshCw size={12} className={checkingUpdate ? 'animate-spin' : ''} />
            {checkingUpdate ? 'Checking...' : 'Check GitHub'}
          </button>
        </div>

        {/* Status Summary & Pending Commits */}
        {updateInfo && (
          <div className="mt-3 rounded-2xl bg-black/40 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-white/55">GitHub ({updateInfo.repo})</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  updateInfo.updateAvailable
                    ? 'bg-sky-500/20 text-sky-300'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {updateInfo.updateAvailable ? 'Update Available' : 'Up to Date'}
              </span>
            </div>

            {updateInfo.latestCommitMessage && (
              <p className="mt-1.5 truncate text-[11.5px] text-white/80">
                <span className="font-mono text-sky-300">{updateInfo.latestSha}</span>{' '}
                {updateInfo.latestCommitMessage}
              </p>
            )}

            {updateInfo.latestBuild && (
              <p className="mt-1 text-[10.5px] text-white/45">
                Latest iOS IPA: Build #{updateInfo.latestBuild}
                {updateInfo.ipaSizeBytes
                  ? ` · ${(updateInfo.ipaSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                  : ''}
              </p>
            )}

            {updateInfo.pendingCommits.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-white/8 pt-2 font-mono text-[10.5px] text-white/65">
                {updateInfo.pendingCommits.slice(0, 4).map((c) => (
                  <li key={c} className="truncate">
                    • {c}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Platform Actions: Git Pull on Web/Server vs 1-Tap IPA / SideStore / AltStore on iPhone */}
        {!isNativeApp() && updateInfo?.mode !== 'ios-ipa' ? (
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => handlePullFromGitHub(false)}
              disabled={applyingUpdate || checkingUpdate}
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-50"
            >
              <ArrowDownToLine size={14} />
              {applyingUpdate ? 'Pulling & Rebuilding...' : 'Pull & Update from GitHub'}
            </button>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={
                  updateInfo?.ipaDownloadUrl ||
                  `https://github.com/${buildInfo.repo}/releases/download/ipa-latest/RevolutBudget.ipa`
                }
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-[11px] font-semibold text-white transition hover:bg-white/18"
              >
                <Smartphone size={13} /> Download iOS .ipa
              </a>
              <button
                type="button"
                onClick={handleCopyAltStoreSource}
                className="flex items-center justify-center gap-1.5 rounded-full bg-white/10 py-2.5 text-[11px] font-semibold text-white transition hover:bg-white/18"
              >
                {copiedSource ? <Check size={13} /> : <Copy size={13} />}
                {copiedSource ? 'Feed Copied' : 'SideStore Feed'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            <a
              href={
                updateInfo?.ipaDownloadUrl ||
                `https://github.com/${buildInfo.repo}/releases/download/ipa-latest/RevolutBudget.ipa`
              }
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full bg-white py-3 text-xs font-bold text-black transition hover:bg-white/90 active:scale-[0.98]"
            >
              <ArrowDownToLine size={14} />
              Download Latest .ipa from GitHub
            </a>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`sidestore://source?url=${encodeURIComponent(
                  updateInfo?.altstoreSourceUrl ||
                    `https://github.com/${buildInfo.repo}/releases/download/ipa-latest/altstore-source.json`
                )}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-sky-500/20 py-2.5 text-[11px] font-bold text-sky-300 transition hover:bg-sky-500/30"
              >
                <Smartphone size={12} /> SideStore Feed
              </a>
              <a
                href={`altstore://source?url=${encodeURIComponent(
                  updateInfo?.altstoreSourceUrl ||
                    `https://github.com/${buildInfo.repo}/releases/download/ipa-latest/altstore-source.json`
                )}`}
                className="flex items-center justify-center gap-1.5 rounded-full bg-purple-500/20 py-2.5 text-[11px] font-bold text-purple-300 transition hover:bg-purple-500/30"
              >
                <Smartphone size={12} /> AltStore Feed
              </a>
            </div>

            <button
              type="button"
              onClick={handleCopyAltStoreSource}
              className="flex w-full items-center justify-center gap-1.5 rounded-full bg-white/8 py-2 text-[11px] font-semibold text-white/80 transition hover:bg-white/14"
            >
              {copiedSource ? <Check size={12} /> : <Copy size={12} />}
              {copiedSource ? 'Auto-Update Feed URL Copied!' : 'Copy Auto-Update Source URL'}
            </button>
          </div>
        )}

        {updateMsg && (
          <div
            className={`mt-3 space-y-2 rounded-xl px-3 py-2.5 text-xs ${
              updateMsg.type === 'ok'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/15 text-rose-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {updateMsg.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
              <span>{updateMsg.text}</span>
            </div>

            {updateMsg.needsStash && (
              <button
                type="button"
                disabled={applyingUpdate}
                onClick={() => handlePullFromGitHub(true)}
                className="w-full rounded-full bg-white/15 py-1.5 text-[11px] font-bold text-white hover:bg-white/25"
              >
                Stash Local Edits &amp; Pull Update
              </button>
            )}

            {updateMsg.reloadedReady && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full rounded-full bg-white py-1.5 text-[11px] font-bold text-black"
              >
                Reload App Now
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
