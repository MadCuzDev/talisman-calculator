import {
  CURRENCY_HRIDS,
  CurrencyId,
  DEFAULT_MARKET_PRICES,
} from '../data/talismans';

export const OFFICIAL_MARKET_URL = 'https://www.milkywayidle.com/game_data/marketplace.json';

export type PriceBasis = 'ask' | 'mid' | 'bid' | 'traded';

export interface LiveItemQuote {
  ask: number | null;
  bid: number | null;
  traded: number | null;
  volume: number | null;
}

export interface LiveMarketSnapshot {
  /** Unix timestamp in seconds from MWI marketplace.json */
  timestamp: number;
  /** Client fetch timestamp in milliseconds */
  fetchedAt: number;
  quotes: Partial<Record<CurrencyId, LiveItemQuote>>;
}

interface RawMarketEntry {
  a?: number;
  b?: number;
  p?: number;
  v?: number;
}

interface RawMarketplaceJson {
  timestamp?: number;
  marketData?: Record<string, Record<string, RawMarketEntry>>;
}

function normalizePrice(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val;
  }
  return null;
}

/**
 * Fetches live marketplace prices directly from the official Milky Way Idle JSON endpoint.
 * The endpoint serves Access-Control-Allow-Origin: *, so it works directly on static GitHub Pages.
 */
export async function fetchOfficialMarketPrices(): Promise<LiveMarketSnapshot> {
  const response = await fetch(OFFICIAL_MARKET_URL, {
    method: 'GET',
    mode: 'cors',
    cache: 'no-cache',
  });

  if (!response.ok) {
    throw new Error(`Market API returned HTTP ${response.status}`);
  }

  const raw = (await response.json()) as RawMarketplaceJson;
  const marketData = raw.marketData ?? {};
  const quotes: Partial<Record<CurrencyId, LiveItemQuote>> = {};

  for (const [currencyId, hrid] of Object.entries(CURRENCY_HRIDS) as [CurrencyId, string][]) {
    const itemLevels = marketData[hrid];
    const baseEntry = itemLevels?.['0'];
    if (baseEntry) {
      quotes[currencyId] = {
        ask: normalizePrice(baseEntry.a),
        bid: normalizePrice(baseEntry.b),
        traded: normalizePrice(baseEntry.p),
        volume: normalizePrice(baseEntry.v),
      };
    }
  }

  return {
    timestamp: typeof raw.timestamp === 'number' ? raw.timestamp : Math.floor(Date.now() / 1000),
    fetchedAt: Date.now(),
    quotes,
  };
}

/**
 * Resolves a single item's coin price for the selected basis with graceful fallbacks
 * when an order book side is empty (represented as -1 in MWI marketplace.json).
 */
export function resolveLivePrice(
  quote: LiveItemQuote | undefined,
  basis: PriceBasis,
  fallbackPrice: number
): { price: number; sourceLabel: string } {
  if (!quote) {
    return { price: fallbackPrice, sourceLabel: 'Default' };
  }

  const { ask, bid, traded } = quote;

  if (basis === 'ask') {
    if (ask !== null) return { price: ask, sourceLabel: 'Ask' };
    if (traded !== null) return { price: traded, sourceLabel: 'Traded (no Ask)' };
    if (bid !== null) return { price: bid, sourceLabel: 'Bid (no Ask)' };
    return { price: fallbackPrice, sourceLabel: 'Default' };
  }

  if (basis === 'bid') {
    if (bid !== null) return { price: bid, sourceLabel: 'Bid' };
    if (traded !== null) return { price: traded, sourceLabel: 'Traded (no Bid)' };
    if (ask !== null) return { price: ask, sourceLabel: 'Ask (no Bid)' };
    return { price: fallbackPrice, sourceLabel: 'Default' };
  }

  if (basis === 'traded') {
    if (traded !== null) return { price: traded, sourceLabel: 'Traded' };
    if (ask !== null && bid !== null) {
      return { price: Math.round((ask + bid) / 2), sourceLabel: 'Mid (no Traded)' };
    }
    if (ask !== null) return { price: ask, sourceLabel: 'Ask' };
    if (bid !== null) return { price: bid, sourceLabel: 'Bid' };
    return { price: fallbackPrice, sourceLabel: 'Default' };
  }

  // basis === 'mid'
  if (ask !== null && bid !== null) {
    return { price: Math.round((ask + bid) / 2), sourceLabel: 'Mid' };
  }
  if (traded !== null) return { price: traded, sourceLabel: 'Traded' };
  if (ask !== null) return { price: ask, sourceLabel: 'Ask' };
  if (bid !== null) return { price: bid, sourceLabel: 'Bid' };
  return { price: fallbackPrice, sourceLabel: 'Default' };
}

export function computeEffectivePrices(
  snapshot: LiveMarketSnapshot | null,
  basis: PriceBasis,
  overrides: Partial<Record<CurrencyId, number>>
): Record<CurrencyId, number> {
  const result = { ...DEFAULT_MARKET_PRICES };
  for (const id of Object.keys(CURRENCY_HRIDS) as CurrencyId[]) {
    if (typeof overrides[id] === 'number' && Number.isFinite(overrides[id])) {
      result[id] = overrides[id]!;
    } else if (snapshot) {
      result[id] = resolveLivePrice(snapshot.quotes[id], basis, DEFAULT_MARKET_PRICES[id]).price;
    }
  }
  return result;
}

export function formatMarketTimestamp(unixSeconds: number): string {
  const date = new Date(unixSeconds * 1000);
  if (Number.isNaN(date.getTime())) return 'Unknown';
  const diffSec = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return date.toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
