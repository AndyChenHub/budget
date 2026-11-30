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
  ArrowLeftRight,
  Briefcase,
  Wallet,
  TrendingUp,
  Coins,
  CreditCard,
  PiggyBank,
} from 'lucide-react';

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

export function splitMoneyParts(amount: number, symbol = '$'): { sign: string; whole: string; cents: string } {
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

export function getCategoryColor(category: string): string {
  const map: Record<string, string> = {
    'Housing & Bills': '#818CF8',
    Groceries: '#38BDF8',
    'Dining & Coffee': '#FB923C',
    Transport: '#34D399',
    Shopping: '#C084FC',
    Subscriptions: '#F472B6',
    'Health & Fitness': '#2DD4BF',
    Entertainment: '#FBBF24',
    Salary: '#34D399',
    Freelance: '#38BDF8',
    Transfer: '#60A5FA',
  };
  return map[category] || '#38BDF8';
}

export function renderCategoryIcon(iconOrCategory: string, size = 18): React.ReactNode {
  const key = (iconOrCategory || '').toLowerCase();
  if (key.includes('grocer') || key === 'shopping-bag') return <ShoppingBag size={size} />;
  if (key.includes('dining') || key.includes('coffee')) return <Coffee size={size} />;
  if (key.includes('hous') || key.includes('bill') || key === 'home') return <Home size={size} />;
  if (key.includes('trans') || key === 'car') return <Car size={size} />;
  if (key.includes('shop') || key === 'tag') return <Tag size={size} />;
  if (key.includes('sub') || key === 'sparkles') return <Sparkles size={size} />;
  if (key.includes('health') || key.includes('fit') || key === 'heart') return <Heart size={size} />;
  if (key.includes('entertain') || key === 'film') return <Film size={size} />;
  if (key.includes('transfer')) return <ArrowLeftRight size={size} />;
  if (key.includes('salary') || key.includes('free') || key.includes('income')) return <Briefcase size={size} />;
  if (key === 'pocket') return <PiggyBank size={size} />;
  if (key === 'invest') return <TrendingUp size={size} />;
  if (key === 'crypto') return <Coins size={size} />;
  if (key === 'liability') return <CreditCard size={size} />;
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
