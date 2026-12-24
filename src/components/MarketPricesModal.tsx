import React from 'react';
import { RotateCcw, X } from 'lucide-react';
import {
  CURRENCY_LABELS,
  CurrencyId,
  DEFAULT_MARKET_PRICES,
  formatCoins,
} from '../data/talismans';

interface MarketPricesModalProps {
  open: boolean;
  onClose: () => void;
  prices: Record<CurrencyId, number>;
  setPrices: React.Dispatch<React.SetStateAction<Record<CurrencyId, number>>>;
}

const CORE_KEYS: CurrencyId[] = ['basicCore', 'advancedCore', 'expertCore'];
const ORB_KEYS: CurrencyId[] = [
  'reshaping',
  'reforging',
  'focus',
  'mutation',
  'exchange',
  'attunement',
  'binding',
];

export const MarketPricesModal: React.FC<MarketPricesModalProps> = ({
  open,
  onClose,
  prices,
  setPrices,
}) => {
  if (!open) return null;

  const handleChange = (id: CurrencyId, raw: string) => {
    const val = Math.max(0, Number(raw.replace(/,/g, '')) || 0);
    setPrices((prev) => ({ ...prev, [id]: val }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-end bg-black/65 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Market Prices"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0F1521] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Market Prices (Coins)</h2>
            <p className="text-xs text-slate-400">
              Used across Calculator expected costs and Simulator ledger. Saved in browser.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close market prices"
            className="rounded p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <div>
            <h3 className="text-xs font-semibold text-slate-300">Talisman Cores</h3>
            <div className="mt-2.5 space-y-2.5">
              {CORE_KEYS.map((id) => (
                <div key={id} className="flex items-center justify-between gap-3">
                  <label htmlFor={`price-${id}`} className="text-xs text-slate-300">
                    {CURRENCY_LABELS[id]}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`price-${id}`}
                      type="number"
                      min={0}
                      step={50000}
                      value={prices[id]}
                      onChange={(e) => handleChange(id, e.target.value)}
                      className="w-32 rounded border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-amber-500 focus:outline-none"
                    />
                    <span className="w-12 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatCoins(prices[id])}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-5">
            <h3 className="text-xs font-semibold text-slate-300">Crafting Orbs</h3>
            <div className="mt-2.5 space-y-2.5">
              {ORB_KEYS.map((id) => (
                <div key={id} className="flex items-center justify-between gap-3">
                  <label htmlFor={`price-${id}`} className="text-xs text-slate-300">
                    {CURRENCY_LABELS[id]}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id={`price-${id}`}
                      type="number"
                      min={0}
                      step={100000}
                      value={prices[id]}
                      onChange={(e) => handleChange(id, e.target.value)}
                      className="w-32 rounded border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-right font-mono text-xs text-slate-100 tabular-nums focus:border-amber-500 focus:outline-none"
                    />
                    <span className="w-12 text-right font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatCoins(prices[id])}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={() => setPrices({ ...DEFAULT_MARKET_PRICES })}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
};
