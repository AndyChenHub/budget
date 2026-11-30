import React, { useEffect, useState } from 'react';
import { X, Delete } from 'lucide-react';
import { formatCompactMoney } from '../utils/format';

interface SetLimitModalProps {
  category: string; // '__OVERALL__' or category name
  currentLimit: number;
  spentThisMonth: number;
  symbol: string;
  onClose: () => void;
  onSave: (limit: number) => Promise<void>;
}

const KEY_ROWS: { key: string; sub?: string }[][] = [
  [
    { key: '1', sub: '' },
    { key: '2', sub: 'ABC' },
    { key: '3', sub: 'DEF' },
  ],
  [
    { key: '4', sub: 'GHI' },
    { key: '5', sub: 'JKL' },
    { key: '6', sub: 'MNO' },
  ],
  [
    { key: '7', sub: 'PQRS' },
    { key: '8', sub: 'TUV' },
    { key: '9', sub: 'WXYZ' },
  ],
];

function evaluateExpression(expr: string): number | null {
  const sanitized = expr.replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if (!sanitized) return 0;
  // Safe simple arithmetic parser (+, -, *, /)
  if (!/^[0-9.+\-*/\s]+$/.test(sanitized)) return null;
  try {
    const tokens = sanitized.match(/(\d+\.?\d*|\.\d+|[+\-*/])/g);
    if (!tokens || tokens.length === 0) return null;
    // Handle * and / first
    const stack: (number | string)[] = [];
    let i = 0;
    while (i < tokens.length) {
      const tok = tokens[i];
      if ((tok === '*' || tok === '/') && stack.length > 0 && i + 1 < tokens.length) {
        const left = Number(stack.pop());
        const right = Number(tokens[i + 1]);
        if (Number.isNaN(left) || Number.isNaN(right)) return null;
        if (tok === '/' && right === 0) return null;
        stack.push(tok === '*' ? left * right : left / right);
        i += 2;
      } else {
        stack.push(tok);
        i += 1;
      }
    }
    let result = Number(stack[0]);
    if (Number.isNaN(result)) return null;
    for (let j = 1; j < stack.length; j += 2) {
      const op = stack[j];
      const next = Number(stack[j + 1]);
      if (Number.isNaN(next)) break;
      if (op === '+') result += next;
      if (op === '-') result -= next;
    }
    return Math.max(0, Math.round(result * 100) / 100);
  } catch {
    return null;
  }
}

export const SetLimitModal: React.FC<SetLimitModalProps> = ({
  category,
  currentLimit,
  spentThisMonth,
  symbol,
  onClose,
  onSave,
}) => {
  const [expr, setExpr] = useState(String(currentLimit || 0));
  const [saving, setSaving] = useState(false);

  const computedValue = evaluateExpression(expr);
  const displayTitle =
    category === '__OVERALL__' ? 'Set a monthly limit' : `${category} limit`;

  function appendToken(tok: string) {
    setExpr((prev) => {
      if (tok === '=') {
        const val = evaluateExpression(prev);
        return val !== null ? String(val) : prev;
      }
      if (['+', '−', '×', '÷'].includes(tok)) {
        if (!prev) return '0';
        if (['+', '−', '×', '÷'].includes(prev.slice(-1))) {
          return prev.slice(0, -1) + tok;
        }
        return prev + tok;
      }
      if (tok === '.') {
        const lastSegment = prev.split(/[+−×÷]/).pop() || '';
        if (lastSegment.includes('.')) return prev;
        return prev + '.';
      }
      if (prev === '0') return tok;
      if (prev.length > 14) return prev;
      return prev + tok;
    });
  }

  function handleBackspace() {
    setExpr((prev) => (prev.length <= 1 ? '0' : prev.slice(0, -1)));
  }

  async function handleConfirm() {
    const val = evaluateExpression(expr);
    if (val === null) return;
    setSaving(true);
    try {
      await onSave(val);
      onClose();
    } finally {
      setSaving(false);
    }
  }

  // Physical keyboard support for desktop users
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Enter') handleConfirm();
      else if (e.key === 'Backspace') handleBackspace();
      else if (/^[0-9.]$/.test(e.key)) appendToken(e.key);
      else if (e.key === '+') appendToken('+');
      else if (e.key === '-') appendToken('−');
      else if (e.key === '*') appendToken('×');
      else if (e.key === '/') {
        e.preventDefault();
        appendToken('÷');
      } else if (e.key === '=') appendToken('=');
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const isUnderSpent = computedValue !== null && computedValue < spentThisMonth;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/80 backdrop-blur-sm sm:items-center sm:justify-center"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-t-[28px] bg-[#161618] text-white shadow-2xl sm:rounded-[28px]"
      >
        {/* Top Modal Header (Screen 5) */}
        <div className="relative flex items-center justify-center px-5 pt-5 pb-2">
          <button
            onClick={onClose}
            aria-label="Close"
            className="absolute left-5 flex h-8 w-8 items-center justify-center rounded-full text-white/80 transition hover:bg-white/10"
          >
            <X size={20} />
          </button>
          <h2 className="text-[15px] font-semibold text-white">{displayTitle}</h2>
        </div>

        {/* Giant Centered Amount with Blinking Blue Caret (Screen 5) */}
        <div className="flex flex-col items-center px-6 pt-10 pb-8">
          <div className="flex items-center justify-center">
            <span className="tabular-nums text-[44px] leading-none font-bold tracking-tight text-white">
              {symbol}
              {expr}
            </span>
            <span className="revolut-caret ml-0.5 inline-block h-11 w-[3px] rounded-full bg-[#2F7CF6]" />
          </div>

          <p
            className={`mt-3 text-xs font-medium ${
              isUnderSpent ? 'text-amber-400' : 'text-white/50'
            }`}
          >
            Spent this month: {formatCompactMoney(spentThisMonth, symbol)}
            {computedValue !== null && /[+−×÷]/.test(expr)
              ? ` · = ${formatCompactMoney(computedValue, symbol)}`
              : ''}
          </p>

          {/* Quick Limit Presets */}
          <div className="mt-5 flex items-center gap-2">
            {(category === '__OVERALL__' ? [2500, 3500, 4200, 5000] : [200, 400, 650, 1000]).map(
              (preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setExpr(String(preset))}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                    expr === String(preset)
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-white/75 hover:bg-white/18'
                  }`}
                >
                  {symbol}
                  {preset.toLocaleString()}
                </button>
              )
            )}
          </div>

          {/* Crisp Full-Width White Pill CTA (Screen 5) */}
          <button
            onClick={handleConfirm}
            disabled={saving || computedValue === null}
            className="mt-6 w-full rounded-full bg-white py-3.5 text-[15px] font-bold text-black transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-40"
          >
            {saving ? 'Updating Sheet...' : 'Set limit'}
          </button>
        </div>

        {/* Revolut Calculator Operator Bar (Screen 5) */}
        <div className="grid grid-cols-5 border-y border-white/8 bg-[#1E1E22] py-2.5 text-center">
          {['+', '−', '×', '÷', '='].map((op) => (
            <button
              key={op}
              type="button"
              onClick={() => appendToken(op)}
              className="py-1 text-lg font-medium text-white/85 transition hover:text-white active:scale-90"
            >
              {op}
            </button>
          ))}
        </div>

        {/* Authentic iOS / Revolut Numeric Keypad (Screen 5) */}
        <div className="bg-[#242428] p-2 pb-5">
          <div className="grid grid-cols-3 gap-2">
            {KEY_ROWS.flat().map(({ key, sub }) => (
              <button
                key={key}
                type="button"
                onClick={() => appendToken(key)}
                className="flex h-13 flex-col items-center justify-center rounded-lg bg-[#47474C] text-white shadow-sm transition active:scale-95 active:bg-[#5E5E66]"
              >
                <span className="text-[22px] leading-none font-normal">{key}</span>
                {sub && (
                  <span className="mt-0.5 text-[9px] font-semibold tracking-widest text-white/70">
                    {sub}
                  </span>
                )}
              </button>
            ))}

            <button
              type="button"
              onClick={() => appendToken('.')}
              className="flex h-13 items-center justify-center rounded-lg bg-transparent text-2xl font-bold text-white transition active:bg-white/10"
            >
              ·
            </button>

            <button
              type="button"
              onClick={() => appendToken('0')}
              className="flex h-13 items-center justify-center rounded-lg bg-[#47474C] text-[22px] text-white shadow-sm transition active:scale-95 active:bg-[#5E5E66]"
            >
              0
            </button>

            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="flex h-13 items-center justify-center rounded-lg bg-transparent text-white/85 transition active:bg-white/10"
            >
              <Delete size={22} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
