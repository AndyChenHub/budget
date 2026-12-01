import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  X,
  Smartphone,
  Copy,
  Check,
  Wifi,
  ExternalLink,
  Users,
  Cloud,
  Link2,
} from 'lucide-react';
import type { AppState, NetworkInfo, PresenceClient } from '../types';
import { fetchNetworkInfo, isNativeApp } from '../api';
import { copyToClipboard } from '../utils/format';

interface PairPhoneModalProps {
  state: AppState;
  activeMember: string;
  presence: PresenceClient[];
  onClose: () => void;
  onSelectLocalMember: (name: string) => void;
  onImportPairLink?: (rawLink: string) => Promise<void>;
}

export const PairPhoneModal: React.FC<PairPhoneModalProps> = ({
  state,
  activeMember,
  presence,
  onClose,
  onSelectLocalMember,
  onImportPairLink,
}) => {
  const [network, setNetwork] = useState<NetworkInfo | null>(null);
  const partnerDefault =
    state.members.find((m) => m.name !== activeMember)?.name || state.members[1]?.name || 'Sam';
  const [targetPartner, setTargetPartner] = useState(partnerDefault);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [importLink, setImportLink] = useState('');
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');

  const nativeIos = isNativeApp();

  useEffect(() => {
    fetchNetworkInfo()
      .then(setNetwork)
      .catch(() => setNetwork(null));
  }, []);

  const pairUrl = (() => {
    const u = nativeIos
      ? new URL('revolutbudget://pair')
      : new URL(
          network && network.primaryIp !== 'localhost'
            ? `http://${network.primaryIp}:${window.location.port || network.webPort}`
            : window.location.origin
        );
    u.searchParams.set('member', targetPartner);
    if (state.settings.PairCode) u.searchParams.set('pair', state.settings.PairCode);
    if (state.connection.webAppUrl) u.searchParams.set('webapp', state.connection.webAppUrl);
    return u.toString();
  })();

  const localPreviewUrl = (() => {
    if (nativeIos) return '';
    const u = new URL(window.location.origin);
    u.searchParams.set('member', targetPartner);
    return u.toString();
  })();

  useEffect(() => {
    QRCode.toDataURL(pairUrl, {
      width: 240,
      margin: 2,
      color: { dark: '#0B1226', light: '#FFFFFF' },
    })
      .then(setQrDataUrl)
      .catch(() => setQrDataUrl(''));
  }, [pairUrl]);

  async function handleCopy() {
    const ok = await copyToClipboard(pairUrl);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }

  async function handleImport(e: React.FormEvent) {
    e.preventDefault();
    if (!importLink.trim() || !onImportPairLink) return;
    setImporting(true);
    setImportMsg('');
    try {
      await onImportPairLink(importLink.trim());
      setImportLink('');
      setImportMsg('Paired & synced!');
    } catch (err) {
      setImportMsg(err instanceof Error ? err.message : 'Invalid pair link');
    } finally {
      setImporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="safe-bottom max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-[#141418] p-5 text-white shadow-2xl sm:rounded-[28px]"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-500/20 text-sky-400">
              <Smartphone size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold">Connect Partner Phone</h2>
              <p className="text-xs text-white/50">
                Real-time two-phone budget & expenditure sync
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/80"
          >
            <X size={16} />
          </button>
        </div>

        {/* Who is using THIS device? */}
        <div className="mt-4 rounded-2xl bg-[#1D1E26] p-3.5">
          <p className="text-[11px] font-semibold text-white/55 uppercase">
            This device is logged in as
          </p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {state.members.map((m) => (
              <button
                key={m.id}
                onClick={() => {
                  onSelectLocalMember(m.name);
                  const other = state.members.find((x) => x.name !== m.name);
                  if (other) setTargetPartner(other.name);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold transition ${
                  activeMember === m.name
                    ? 'bg-white text-black'
                    : 'bg-white/8 text-white/75 hover:bg-white/14'
                }`}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: m.accentColor }}
                />
                {m.name}
              </button>
            ))}
          </div>
        </div>

        {/* Scannable QR Code for Phone 2 */}
        <div className="mt-4 flex flex-col items-center rounded-[22px] bg-gradient-to-b from-[#17286A] to-[#12141E] p-5 text-center ring-1 ring-white/10">
          <div className="mb-3 flex items-center gap-2">
            <span className="text-xs font-semibold text-white/75">Pair phone as:</span>
            {state.members.map((m) => (
              <button
                key={m.id}
                onClick={() => setTargetPartner(m.name)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  targetPartner === m.name
                    ? 'bg-white text-black'
                    : 'bg-white/15 text-white/80'
                }`}
              >
                {m.name}
              </button>
            ))}
          </div>

          {qrDataUrl ? (
            <div className="rounded-2xl bg-white p-2.5 shadow-xl">
              <img src={qrDataUrl} alt="Pair phone QR code" className="h-44 w-44 rounded-lg" />
            </div>
          ) : (
            <div className="flex h-48 w-48 items-center justify-center rounded-2xl bg-white/10 text-xs text-white/60">
              Generating QR...
            </div>
          )}

          <p className="mt-3 text-xs font-medium text-white/85">
            {nativeIos
              ? `Scan or share this link with ${targetPartner}'s iPhone`
              : `Scan with ${targetPartner}'s iPhone or Android camera`}
          </p>
          <p className="mt-1 break-all font-mono text-[11px] text-sky-300">{pairUrl}</p>

          <div className={`mt-3.5 grid w-full gap-2 ${localPreviewUrl ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <button
              onClick={handleCopy}
              className="flex items-center justify-center gap-1.5 rounded-full bg-white py-2.5 text-xs font-bold text-black transition active:scale-95"
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Link Copied' : 'Copy Pair Link'}
            </button>
            {localPreviewUrl && (
              <a
                href={localPreviewUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-full bg-white/15 py-2.5 text-xs font-bold text-white transition hover:bg-white/22"
              >
                <ExternalLink size={14} />
                Test {targetPartner}&apos;s View
              </a>
            )}
          </div>
        </div>

        {/* Paste Partner Pair Link (ideal for two standalone iOS IPAs) */}
        {onImportPairLink && (
          <form onSubmit={handleImport} className="mt-3.5 rounded-2xl bg-[#1C1D24] p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
              <Link2 size={13} className="text-sky-400" />
              <span>Have a pair link from your partner?</span>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={importLink}
                onChange={(e) => setImportLink(e.target.value)}
                placeholder="Paste revolutbudget://pair or Sheet link"
                className="min-w-0 flex-1 rounded-xl bg-black/45 px-3 py-2 font-mono text-[11px] text-white placeholder-white/35 outline-none focus:ring-2 focus:ring-blue-500"
              />
              <button
                type="submit"
                disabled={importing || !importLink.trim()}
                className="rounded-xl bg-white px-3.5 text-xs font-bold text-black disabled:opacity-35"
              >
                {importing ? '...' : 'Pair'}
              </button>
            </div>
            {importMsg && (
              <p className="mt-1.5 text-[11px] font-medium text-sky-300">{importMsg}</p>
            )}
          </form>
        )}

        {/* Live Connected Devices */}
        <div className="mt-3.5 rounded-2xl bg-[#1C1D24] p-3.5">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-white/80">
              <Users size={14} className="text-emerald-400" />
              Live Connected Devices ({presence.length})
            </span>
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              Pair Code: {state.settings.PairCode}
            </span>
          </div>
          <div className="mt-2.5 space-y-1.5">
            {presence.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl bg-black/35 px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  <span className="font-semibold text-white">{p.member}</span>
                  <span className="text-white/45">· {p.device}</span>
                </div>
                <span className="text-[10px] text-emerald-300">Live</span>
              </div>
            ))}
          </div>
        </div>

        {/* Dual Sync Explanation */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl bg-[#1A1B22] p-3">
            <Wifi size={14} className="mb-1 text-sky-400" />
            <p className="font-semibold text-white">Same Wi-Fi Instant</p>
            <p className="mt-0.5 text-white/50">
              Changes push between phones in under 100ms via SSE.
            </p>
          </div>
          <div className="rounded-xl bg-[#1A1B22] p-3">
            <Cloud size={14} className="mb-1 text-purple-400" />
            <p className="font-semibold text-white">Google Sheet Cloud</p>
            <p className="mt-0.5 text-white/50">
              Both phones write to the same Google Sheet backend.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
