import React from 'react';
import { RefreshCw, RotateCcw, X } from 'lucide-react';
import {
  CURRENCY_LABELS,
  CurrencyId,
  DEFAULT_MARKET_PRICES,
  formatCoins,
} from '../data/talismans';
import {
  LiveMarketSnapshot,
  OFFICIAL_MARKET_URL,
  PriceBasis,
  formatMarketTimestamp,
  resolveLivePrice,
} from '../engine/market';

interface MarketPricesModalProps {
  open: boolean;
  onClose: () => void;
  prices: Record<CurrencyId, number>;
  overrides: Partial<Record<CurrencyId, number>>;
  setOverrides: React.Dispatch<React.SetStateAction<Partial<Record<CurrencyId, number>>>>;
  priceBasis: PriceBasis;
  setPriceBasis: React.Dispatch<React.SetStateAction<PriceBasis>>;
  liveSnapshot: LiveMarketSnapshot | null;
  loading: boolean;
  error: string | null;
  onRefreshLive: () => void;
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

const BASIS_OPTIONS: { id: PriceBasis; label: string; hint: string }[] = [
  { id: 'ask', label: 'Ask', hint: 'Instant buy (sell order)' },
  { id: 'mid', label: 'Mid', hint: 'Average of Ask & Bid' },
  { id: 'bid', label: 'Bid', hint: 'Highest buy order' },
  { id: 'traded', label: 'Traded', hint: 'Recent traded average' },
];

export const MarketPricesModal: React.FC<MarketPricesModalProps> = ({
  open,
  onClose,
  prices,
  overrides,
  setOverrides,
  priceBasis,
  setPriceBasis,
  liveSnapshot,
  loading,
  error,
  onRefreshLive,
}) => {
  if (!open) return null;

  const handleManualEdit = (id: CurrencyId, raw: string) => {
    const val = Math.max(0, Number(raw.replace(/,/g, '')) || 0);
    setOverrides((prev) => ({ ...prev, [id]: val }));
  };

  const handleClearItemOverride = (id: CurrencyId) => {
    setOverrides((prev) => {
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const overrideCount = Object.keys(overrides).length;

  const renderRow = (id: CurrencyId) => {
    const quote = liveSnapshot?.quotes[id];
    const isCustom = typeof overrides[id] === 'number';
    const resolved = resolveLivePrice(quote, priceBasis, DEFAULT_MARKET_PRICES[id]);

    return (
      <div key={id} className="space-y-1 py-2">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <label htmlFor={`price-${id}`} className="block text-xs font-medium text-slate-200">
              {CURRENCY_LABELS[id]}
            </label>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
              {quote ? (
                <>
                  <span>Ask {quote.ask ? formatCoins(quote.ask) : '—'}</span>
                  <span aria-hidden="true">·</span>
                  <span>Bid {quote.bid ? formatCoins(quote.bid) : '—'}</span>
                  {quote.traded !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Last {formatCoins(quote.traded)}</span>
                    </>
                  )}
                </>
              ) : (
                <span>No live quote loaded</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              id={`price-${id}`}
              type="number"
              min={0}
              step={100000}
              value={prices[id]}
              onChange={(e) => handleManualEdit(id, e.target.value)}
              className={`w-32 rounded border bg-[#0B0F17] px-2.5 py-1.5 text-right font-mono text-xs tabular-nums focus:border-amber-500 focus:outline-none ${
                isCustom
                  ? 'border-amber-500/60 text-amber-200'
                  : 'border-slate-700 text-slate-100'
              }`}
            />
            <span className="w-12 text-right font-mono text-[11px] text-slate-400 tabular-nums">
              {formatCoins(prices[id])}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className={isCustom ? 'text-amber-400' : 'text-slate-500'}>
            {isCustom ? 'Custom override' : `Using ${resolved.sourceLabel}`}
          </span>
          {isCustom && (
            <button
              type="button"
              onClick={() => handleClearItemOverride(id)}
              className="text-slate-400 hover:text-slate-200"
            >
              Revert to live
            </button>
          )}
        </div>
      </div>
    );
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
        className="flex h-full w-full max-w-lg flex-col border-l border-slate-800 bg-[#0F1521] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-100">Market Prices (Coins)</h2>
            <p className="text-xs text-slate-400">
              Live data from{' '}
              <a
                href={OFFICIAL_MARKET_URL}
                target="_blank"
                rel="noreferrer"
                className="text-slate-300 underline decoration-slate-600 underline-offset-2 hover:text-amber-300"
              >
                milkywayidle.com/game_data/marketplace.json
              </a>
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

        {/* Live Sync & Basis Controls */}
        <div className="space-y-3 border-b border-slate-800 bg-[#0B0F17]/70 px-6 py-4">
          <div className="flex items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              {loading
                ? 'Fetching official market data...'
                : liveSnapshot
                  ? `Snapshot updated ${formatMarketTimestamp(liveSnapshot.timestamp)}`
                  : 'Using fallback defaults'}
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={onRefreshLive}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Live
            </button>
          </div>

          {error && (
            <div className="rounded border border-rose-500/35 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
              Could not reach official market feed ({error}). Showing cached or manual prices.
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-300">Live Price Basis</span>
              <span className="text-[11px] text-slate-500">
                {BASIS_OPTIONS.find((b) => b.id === priceBasis)?.hint}
              </span>
            </div>
            <div className="mt-1.5 grid grid-cols-4 rounded-md border border-slate-800 bg-[#0B0F17] p-0.5">
              {BASIS_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPriceBasis(opt.id)}
                  className={`rounded py-1.5 text-xs font-medium transition-colors ${
                    priceBasis === opt.id
                      ? 'bg-slate-800 text-amber-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Item Price Rows */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
          <div>
            <h3 className="text-xs font-semibold text-slate-400">Talisman Cores</h3>
            <div className="mt-1 divide-y divide-slate-800/70">
              {CORE_KEYS.map((id) => renderRow(id))}
            </div>
          </div>

          <div className="border-t border-slate-800 pt-4">
            <h3 className="text-xs font-semibold text-slate-400">Crafting Orbs</h3>
            <div className="mt-1 divide-y divide-slate-800/70">
              {ORB_KEYS.map((id) => renderRow(id))}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-800 px-6 py-4">
          <button
            type="button"
            disabled={overrideCount === 0}
            onClick={() => setOverrides({})}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-200 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Clear {overrideCount > 0 ? `${overrideCount} ` : ''}Custom Overrides
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
