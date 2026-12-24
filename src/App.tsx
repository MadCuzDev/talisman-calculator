/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import {
  BeltDef,
  CurrencyId,
  DEFAULT_MARKET_PRICES,
  Talisman,
  TalismanType,
} from './data/talismans';
import { CalcConfig } from './engine/probability';
import { nextUid } from './engine/simulator';
import { BeltLoadoutView } from './components/BeltLoadoutView';
import { CalculatorView } from './components/CalculatorView';
import { CodexView } from './components/CodexView';
import { MarketPricesModal } from './components/MarketPricesModal';
import { SimulatorView } from './components/SimulatorView';

type ActiveTab = 'calculator' | 'simulator' | 'belt' | 'codex';

const STORAGE_KEYS = {
  prices: 'starforge_mwi_prices_v1',
  vault: 'starforge_mwi_vault_v1',
  equipped: 'starforge_mwi_equipped_v1',
  belt: 'starforge_mwi_belt_v1',
  power: 'starforge_mwi_power_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const DEFAULT_VAULT: Talisman[] = [
  {
    id: 'starter_combat_1',
    name: 'Apex Crit Talisman',
    type: 'combat',
    group: 'Combat',
    slots: [
      { id: 'sc1_1', modId: 'critical_rate', grade: 5, locked: true },
      { id: 'sc1_2', modId: 'critical_damage', grade: 4, locked: false },
      { id: 'sc1_3', modId: 'auto_attack_damage', grade: 3, locked: false },
      { id: 'sc1_4', modId: 'unique_shatter', grade: 4, locked: false },
    ],
  },
  {
    id: 'starter_combat_2',
    name: 'Ability Haste Talisman',
    type: 'combat',
    group: 'Combat',
    slots: [
      { id: 'sc2_1', modId: 'ability_damage', grade: 4, locked: false },
      { id: 'sc2_2', modId: 'ability_haste', grade: 4, locked: false },
      { id: 'sc2_3', modId: 'unique_echo', grade: 3, locked: false },
    ],
  },
];

const INITIAL_CALC_CONFIG: CalcConfig = {
  talismanType: 'combat',
  totalSlots: 4,
  method: 'reforging',
  lockedSlot: null,
  focusSlotGrades: [5, 4, 3, 2],
  focusedModIds: ['critical_rate', 'critical_damage', 'auto_attack_damage'],
  mutationKeptModIds: [],
  attunementCurrentGrades: [4, 4, 3, 3],
  attunementTargetGrades: [6, 5, 4, 3],
  groups: [
    {
      id: 'initial_group_1',
      label: 'Core DPS Target',
      mode: 'and',
      minCount: 2,
      mods: [
        { modId: 'critical_rate', minGrade: 3 },
        { modId: 'critical_damage', minGrade: 3 },
      ],
    },
  ],
};

const NAV_ITEMS: { id: ActiveTab; label: string }[] = [
  { id: 'calculator', label: 'Calculator' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'belt', label: 'Belt Loadout' },
  { id: 'codex', label: 'Modifier Codex' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('calculator');
  const [pricesOpen, setPricesOpen] = useState(false);

  const [marketPrices, setMarketPrices] = useState<Record<CurrencyId, number>>(() => ({
    ...DEFAULT_MARKET_PRICES,
    ...loadJson<Partial<Record<CurrencyId, number>>>(STORAGE_KEYS.prices, {}),
  }));

  const [calcConfig, setCalcConfig] = useState<CalcConfig>(INITIAL_CALC_CONFIG);

  const [vault, setVault] = useState<Talisman[]>(() =>
    loadJson<Talisman[]>(STORAGE_KEYS.vault, DEFAULT_VAULT)
  );
  const [equippedIds, setEquippedIds] = useState<(string | null)[]>(() =>
    loadJson<(string | null)[]>(STORAGE_KEYS.equipped, ['starter_combat_1', 'starter_combat_2', null])
  );
  const [beltId, setBeltId] = useState<BeltDef['id']>(() =>
    loadJson<BeltDef['id']>(STORAGE_KEYS.belt, 'orions_belt')
  );
  const [talismanPower, setTalismanPower] = useState<number>(() =>
    loadJson<number>(STORAGE_KEYS.power, 40)
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.prices, JSON.stringify(marketPrices));
    } catch {
      // ignore storage quota errors
    }
  }, [marketPrices]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.vault, JSON.stringify(vault));
    } catch {
      // ignore
    }
  }, [vault]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.equipped, JSON.stringify(equippedIds));
    } catch {
      // ignore
    }
  }, [equippedIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.belt, JSON.stringify(beltId));
      localStorage.setItem(STORAGE_KEYS.power, JSON.stringify(talismanPower));
    } catch {
      // ignore
    }
  }, [beltId, talismanPower]);

  const handleSaveToVault = (talisman: Talisman) => {
    setVault((prev) => (prev.length >= 60 ? prev : [talisman, ...prev]));
  };

  const handleAddModFromCodex = (modId: string, type: TalismanType) => {
    setCalcConfig((prev) => {
      if (prev.talismanType !== type) {
        return {
          ...prev,
          talismanType: type,
          lockedSlot: null,
          focusedModIds: [],
          mutationKeptModIds: [],
          groups: [
            {
              id: nextUid('grp'),
              label: 'Required Modifiers',
              mode: 'and',
              minCount: 1,
              mods: [{ modId, minGrade: 1 }],
            },
          ],
        };
      }
      const firstGroup = prev.groups[0];
      if (!firstGroup) {
        return {
          ...prev,
          groups: [
            {
              id: nextUid('grp'),
              label: 'Required Modifiers',
              mode: 'and',
              minCount: 1,
              mods: [{ modId, minGrade: 1 }],
            },
          ],
        };
      }
      if (firstGroup.mods.some((m) => m.modId === modId)) return prev;
      return {
        ...prev,
        groups: prev.groups.map((g, idx) =>
          idx === 0 ? { ...g, mods: [...g.mods, { modId, minGrade: 1 }] } : g
        ),
      };
    });
    setActiveTab('calculator');
  };

  return (
    <div className="min-h-screen bg-[#0B0F17] text-slate-100">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('calculator')}
            className="font-display text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0 hover:text-amber-300 transition-colors"
          >
            Starforge
          </button>

          {/* Zone 2: 4 Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                    active
                      ? 'border-amber-400 text-slate-100'
                      : 'border-transparent text-slate-400 hover:border-slate-700 hover:text-slate-200'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setPricesOpen(true)}
              className="whitespace-nowrap shrink-0 rounded-md bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
            >
              Market Prices
            </button>
          </div>
        </div>

        {/* Mobile navigation row */}
        <nav
          aria-label="Mobile navigation"
          className="flex items-center gap-1 overflow-x-auto border-t border-slate-800/70 px-4 py-1.5 md:hidden"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`whitespace-nowrap shrink-0 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? 'bg-slate-800 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:py-8">
        {activeTab === 'calculator' && (
          <CalculatorView
            config={calcConfig}
            setConfig={setCalcConfig}
            marketPrices={marketPrices}
            onSendToSimulator={() => setActiveTab('simulator')}
          />
        )}

        {activeTab === 'simulator' && (
          <SimulatorView
            calcConfig={calcConfig}
            marketPrices={marketPrices}
            onSaveToVault={handleSaveToVault}
            vaultCount={vault.length}
          />
        )}

        {activeTab === 'belt' && (
          <BeltLoadoutView
            vault={vault}
            setVault={setVault}
            equippedIds={equippedIds}
            setEquippedIds={setEquippedIds}
            beltId={beltId}
            setBeltId={setBeltId}
            talismanPower={talismanPower}
            setTalismanPower={setTalismanPower}
          />
        )}

        {activeTab === 'codex' && <CodexView onAddModToCalculator={handleAddModFromCodex} />}
      </main>

      <footer className="mt-12 border-t border-slate-800/80 py-6">
        <div className="mx-auto flex max-w-[1440px] flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>Starforge · Milky Way Idle Talisman Crafting Calculator & Simulator</span>
          <span>48 Combat · 40 Skilling · Exact Weighted Roll Math</span>
        </div>
      </footer>

      <MarketPricesModal
        open={pricesOpen}
        onClose={() => setPricesOpen(false)}
        prices={marketPrices}
        setPrices={setMarketPrices}
      />
    </div>
  );
}
