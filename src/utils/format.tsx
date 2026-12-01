import React from 'react';
import {
  ShoppingBag,
  Coffee,
  Home,
  Car,
  Tag,
  Sparkles,
  Heart,
  Film,
  Plane,
  Zap,
  Wifi,
  Wrench,
  Shield,
  PiggyBank,
  Folder,
  Gift,
  Wallet,
} from 'lucide-react';

export const COLOR_PALETTE = [
  '#38BDF8',
  '#818CF8',
  '#34D399',
  '#F472B6',
  '#FB923C',
  '#C084FC',
  '#2DD4BF',
  '#FBBF24',
  '#F43F5E',
  '#60A5FA',
];

export const CATEGORY_COLOR_SWATCHES = COLOR_PALETTE;

export const CATEGORY_ICON_CHOICES = [
  'home',
  'zap',
  'wifi',
  'wrench',
  'shield',
  'shopping-bag',
  'plane',
  'coffee',
  'tag',
  'heart',
  'film',
  'car',
  'piggy-bank',
  'gift',
];

export function formatMoney(amount: number, symbol = '$', showSign = false): string {
  const abs = Math.abs(amount || 0);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (amount < 0) return `-${symbol}${formatted}`;
  if (showSign && amount > 0) return `+${symbol}${formatted}`;
  return `${symbol}${formatted}`;
}

export function formatCompactMoney(amount: number, symbol = '$'): string {
  const abs = Math.abs(amount || 0);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: abs % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return amount < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function splitMoneyParts(
  amount: number,
  symbol = '$'
): { sign: string; whole: string; cents: string } {
  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount || 0);
  const fixed = abs.toFixed(2);
  const [w, c] = fixed.split('.');
  const whole = `${symbol}${Number(w).toLocaleString('en-US')}`;
  return { sign, whole, cents: `.${c}` };
}

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3) return isoDate;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatPeriodLabel(isoStart: string): string {
  if (!isoStart) return 'Active Month';
  const [y, m] = isoStart.split('-').map(Number);
  if (!y || !m) return isoStart;
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function renderCategoryIcon(iconOrName: string, size = 18): React.ReactNode {
  const key = (iconOrName || '').toLowerCase();
  if (key.includes('home') || key.includes('mort')) return <Home size={size} />;
  if (key.includes('zap') || key.includes('util') || key.includes('electr')) return <Zap size={size} />;
  if (key.includes('wifi') || key.includes('net')) return <Wifi size={size} />;
  if (key.includes('wrench') || key.includes('maint')) return <Wrench size={size} />;
  if (key.includes('shield') || key.includes('insur')) return <Shield size={size} />;
  if (key.includes('plane') || key.includes('travel') || key.includes('flight')) return <Plane size={size} />;
  if (key.includes('grocer') || key === 'shopping-bag') return <ShoppingBag size={size} />;
  if (key.includes('coffee') || key.includes('dining')) return <Coffee size={size} />;
  if (key.includes('car') || key.includes('trans')) return <Car size={size} />;
  if (key.includes('heart') || key.includes('health') || key.includes('gym')) return <Heart size={size} />;
  if (key.includes('film') || key.includes('entertain')) return <Film size={size} />;
  if (key.includes('piggy') || key.includes('offset')) return <PiggyBank size={size} />;
  if (key.includes('gift')) return <Gift size={size} />;
  if (key.includes('sparkle') || key.includes('sub')) return <Sparkles size={size} />;
  if (key.includes('folder')) return <Folder size={size} />;
  if (key.includes('tag') || key.includes('shop')) return <Tag size={size} />;
  return <Wallet size={size} />;
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Browser';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Android/i.test(ua)) return 'Android Phone';
  if (/Macintosh/i.test(ua)) return 'Mac';
  if (/Windows/i.test(ua)) return 'Windows PC';
  return 'Web Device';
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to iOS WKWebView textarea fallback
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
