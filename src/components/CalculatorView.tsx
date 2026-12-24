import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  CURRENCY_LABELS,
  CurrencyId,
  GRADES,
  GRADE_TEXT_CLASSES,
  Grade,
  MODIFIER_MAP,
  ModifierCategory,
  TalismanType,
  formatAttempts,
  formatCoins,
  formatModDisplayName,
  formatModifierValue,
  formatProbability,
  getModifiersByType,
} from '../data/talismans';
import {
  CalcConfig,
  CalcMethod,
  GroupMode,
  TargetGroup,
  calculateSingleRollProbability,
  compareMethods,
  runAttemptDistributionSim,
  solveAttunementMDP,
} from '../engine/probability';
import { nextUid } from '../engine/simulator';
import { OrbGlyph } from './OrbGlyph';

interface CalculatorViewProps {
  config: CalcConfig;
  setConfig: React.Dispatch<React.SetStateAction<CalcConfig>>;
  marketPrices: Record<CurrencyId, number>;
  onSendToSimulator: () => void;
}

const METHODS: { id: CalcMethod; label: string; sub: string }[] = [
  { id: 'reforging', label: 'Reforging Orb', sub: 'All unlocked · Max G6' },
  { id: 'reshaping', label: 'Reshaping Orb', sub: 'All unlocked · Max G4' },
  { id: 'focus', label: 'Focus Orb', sub: '5× weight · Keeps grades' },
  { id: 'mutation', label: 'Mutation Orb', sub: '2 unlocked · Max G6' },
  { id: 'upgrade', label: 'Create / Upgrade', sub: 'Next core slot · Max G3' },
  { id: 'attunement', label: 'Attunement Plan', sub: 'Grade upgrade MDP' },
];

export const CalculatorView: React.FC<CalculatorViewProps> = ({
  config,
  setConfig,
  marketPrices,
  onSendToSimulator,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [activeGroupId, setActiveGroupId] = useState<string>(config.groups[0]?.id ?? '');
  const [simSeed, setSimSeed] = useState(0);

  const allMods = useMemo(() => getModifiersByType(config.talismanType), [config.talismanType]);

  const categories = useMemo(() => {
    const set = new Set<ModifierCategory>();
    allMods.forEach((m) => set.add(m.category));
    return ['All', ...Array.from(set)];
  }, [allMods]);

  const filteredMods = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMods.filter((m) => {
      if (categoryFilter !== 'All' && m.category !== categoryFilter) return false;
      if (q && !m.name.toLowerCase().includes(q) && !(m.description?.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [allMods, search, categoryFilter]);

  const effectiveActiveGroupId =
    config.groups.find((g) => g.id === activeGroupId)?.id ?? config.groups[0]?.id ?? '';

  const calcResult = useMemo(
    () => calculateSingleRollProbability(config, marketPrices),
    [config, marketPrices]
  );

  const methodComparison = useMemo(() => {
    if (config.method === 'attunement') return [];
    return compareMethods(config, marketPrices);
  }, [config, marketPrices]);

  const lowestCostMethod = useMemo(() => {
    const viable = methodComparison.filter((r) => Number.isFinite(r.expectedCost) && r.probability > 0);
    if (viable.length === 0) return null;
    return viable.reduce((best, cur) => (cur.expectedCost < best.expectedCost ? cur : best), viable[0]);
  }, [methodComparison]);

  const attunementAnalysis = useMemo(() => {
    if (config.method !== 'attunement') return null;
    const unlockedCount = Math.max(1, config.totalSlots - (config.lockedSlot ? 1 : 0));
    return solveAttunementMDP(
      config.attunementCurrentGrades.slice(0, unlockedCount),
      config.attunementTargetGrades.slice(0, unlockedCount),
      marketPrices.attunement
    );
  }, [config, marketPrices.attunement]);

  const simDistribution = useMemo(() => {
    // simSeed forces manual re-simulation on click
    void simSeed;
    if (config.method === 'attunement') return null;
    if (calcResult.probability <= 0 || calcResult.probability >= 1) return null;
    return runAttemptDistributionSim(calcResult.probability, 15_000);
  }, [calcResult.probability, config.method, simSeed]);

  const unlockedCount = Math.max(0, config.totalSlots - (config.lockedSlot ? 1 : 0));

  // Total pool weight for live per-mod single-roll % display
  const currentPoolStats = useMemo(() => {
    const lockedId = config.lockedSlot?.modId;
    const focusSet = new Set(config.method === 'focus' ? config.focusedModIds : []);
    let totalW = 0;
    for (const m of allMods) {
      if (m.id === lockedId) continue;
      totalW += config.method === 'focus' && !m.isUnique && focusSet.has(m.id) ? m.weight * 5 : m.weight;
    }
    return { totalW, focusSet, lockedId };
  }, [allMods, config.lockedSlot, config.method, config.focusedModIds]);

  const handleTypeSwitch = (nextType: TalismanType) => {
    if (nextType === config.talismanType) return;
    const defaultGroupId = nextUid('grp');
    setActiveGroupId(defaultGroupId);
    setCategoryFilter('All');
    setSearch('');
    setConfig((prev) => ({
      ...prev,
      talismanType: nextType,
      lockedSlot: null,
      focusedModIds: [],
      mutationKeptModIds: [],
      groups: [
        {
          id: defaultGroupId,
          label: 'Required Modifiers',
          mode: 'and',
          minCount: 1,
          mods: [],
        },
      ],
    }));
  };

  const handleAddGroup = () => {
    const id = nextUid('grp');
    setConfig((prev) => ({
      ...prev,
      groups: [
        ...prev.groups,
        {
          id,
          label: `Group ${prev.groups.length + 1}`,
          mode: 'count',
          minCount: 1,
          mods: [],
        },
      ],
    }));
    setActiveGroupId(id);
  };

  const handleRemoveGroup = (groupId: string) => {
    setConfig((prev) => {
      const remaining = prev.groups.filter((g) => g.id !== groupId);
      if (remaining.length === 0) {
        const freshId = nextUid('grp');
        return {
          ...prev,
          groups: [{ id: freshId, label: 'Required Modifiers', mode: 'and', minCount: 1, mods: [] }],
        };
      }
      return { ...prev, groups: remaining };
    });
  };

  const handleUpdateGroup = (groupId: string, patch: Partial<TargetGroup>) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => (g.id === groupId ? { ...g, ...patch } : g)),
    }));
  };

  const handleAddModToGroup = (modId: string) => {
    const targetGroupId = effectiveActiveGroupId;
    if (!targetGroupId) return;
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== targetGroupId) return g;
        if (g.mods.some((m) => m.modId === modId)) return g;
        return {
          ...g,
          mods: [...g.mods, { modId, minGrade: 1 }],
        };
      }),
    }));
  };

  const handleRemoveModFromGroup = (groupId: string, modId: string) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, mods: g.mods.filter((m) => m.modId !== modId) } : g
      ),
    }));
  };

  const handleModGradeChange = (groupId: string, modId: string, minGrade: Grade) => {
    setConfig((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? { ...g, mods: g.mods.map((m) => (m.modId === modId ? { ...m, minGrade } : m)) }
          : g
      ),
    }));
  };

  const handleToggleFocusMod = (modId: string) => {
    const def = MODIFIER_MAP[modId];
    if (!def || def.isUnique) return;
    setConfig((prev) => {
      const exists = prev.focusedModIds.includes(modId);
      if (exists) {
        return { ...prev, focusedModIds: prev.focusedModIds.filter((id) => id !== modId) };
      }
      if (prev.focusedModIds.length >= 10) return prev;
      return { ...prev, focusedModIds: [...prev.focusedModIds, modId] };
    });
  };

  const handleAutoFocusDesired = () => {
    const picked: string[] = [];
    for (const g of config.groups) {
      if (g.mode === 'not') continue;
      for (const req of g.mods) {
        const def = MODIFIER_MAP[req.modId];
        if (def && !def.isUnique && !picked.includes(req.modId) && picked.length < 10) {
          picked.push(req.modId);
        }
      }
    }
    setConfig((prev) => ({ ...prev, focusedModIds: picked }));
  };

  const handleApplyPreset = (preset: 'combat_crit' | 'combat_unique' | 'skilling_speed') => {
    const gid = nextUid('grp');
    setActiveGroupId(gid);
    setCategoryFilter('All');
    if (preset === 'combat_crit') {
      setConfig((prev) => ({
        ...prev,
        talismanType: 'combat',
        totalSlots: 4,
        method: 'reforging',
        lockedSlot: null,
        focusedModIds: ['critical_rate', 'critical_damage', 'auto_attack_damage'],
        groups: [
          {
            id: gid,
            label: 'Crit DPS Core',
            mode: 'and',
            minCount: 2,
            mods: [
              { modId: 'critical_rate', minGrade: 3 },
              { modId: 'critical_damage', minGrade: 3 },
            ],
          },
        ],
      }));
    } else if (preset === 'combat_unique') {
      setConfig((prev) => ({
        ...prev,
        talismanType: 'combat',
        totalSlots: 4,
        method: 'reforging',
        lockedSlot: null,
        focusedModIds: [],
        groups: [
          {
            id: gid,
            label: 'Any High-Grade Unique',
            mode: 'count',
            minCount: 1,
            mods: [
              { modId: 'unique_smite', minGrade: 4 },
              { modId: 'unique_echo', minGrade: 4 },
              { modId: 'unique_shatter', minGrade: 4 },
            ],
          },
        ],
      }));
    } else {
      setConfig((prev) => ({
        ...prev,
        talismanType: 'skilling',
        totalSlots: 4,
        method: 'focus',
        lockedSlot: null,
        focusSlotGrades: [5, 4, 3, 2],
        focusedModIds: ['skilling_speed', 'skilling_efficiency', 'crafting_speed', 'crafting_efficiency'],
        groups: [
          {
            id: gid,
            label: 'Crafting Speed + Efficiency',
            mode: 'and',
            minCount: 2,
            mods: [
              { modId: 'crafting_speed', minGrade: 4 },
              { modId: 'crafting_efficiency', minGrade: 3 },
            ],
          },
        ],
      }));
    }
  };

  const maxHistogramCount = simDistribution
    ? Math.max(...simDistribution.histogram.map((b) => b.count), 1)
    : 1;

  return (
    <div className="space-y-6">
      {/* Workspace intro bar */}
      <div className="flex flex-col gap-4 border-b border-slate-800/90 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Talisman Probability Calculator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Exact weighted roll odds without replacement, Focus 5× optimization, and Attunement grade planning.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500">Presets:</span>
          <button
            type="button"
            onClick={() => handleApplyPreset('combat_crit')}
            className="whitespace-nowrap rounded-md border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
          >
            Crit DPS (G3+)
          </button>
          <button
            type="button"
            onClick={() => handleApplyPreset('combat_unique')}
            className="whitespace-nowrap rounded-md border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
          >
            Unique Hunt (G4+)
          </button>
          <button
            type="button"
            onClick={() => handleApplyPreset('skilling_speed')}
            className="whitespace-nowrap rounded-md border border-slate-800 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
          >
            Focus Skilling
          </button>
          <button
            type="button"
            onClick={onSendToSimulator}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
          >
            Test in Simulator
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 2-column Craft of Exile layout */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Configuration & Target Groups */}
        <div className="space-y-6 xl:col-span-5">
          {/* Step 1: Talisman Setup */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h2 className="text-sm font-semibold text-slate-100">1. Talisman Base</h2>
              <span className="text-xs text-slate-400 tabular-nums">
                {config.talismanType === 'combat' ? '48 mods · Weight 42.6' : '40 mods · Weight 35.5'}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400">Type</label>
                <div className="mt-1.5 grid grid-cols-2 rounded-md border border-slate-800 bg-[#0B0F17] p-0.5">
                  <button
                    type="button"
                    onClick={() => handleTypeSwitch('combat')}
                    className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      config.talismanType === 'combat'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Combat
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTypeSwitch('skilling')}
                    className={`rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      config.talismanType === 'skilling'
                        ? 'bg-slate-800 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Skilling
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400">Modifier Slots</label>
                <div className="mt-1.5 grid grid-cols-4 rounded-md border border-slate-800 bg-[#0B0F17] p-0.5">
                  {([1, 2, 3, 4] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, totalSlots: n }))}
                      className={`rounded py-1.5 text-xs font-medium tabular-nums transition-colors ${
                        config.totalSlots === n
                          ? 'bg-slate-800 text-amber-300'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {n}★
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Locked Modifier (Binding Orb) */}
            <div className="mt-4 border-t border-slate-800/80 pt-4">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-300">
                  {config.lockedSlot ? <Lock className="h-3.5 w-3.5 text-amber-400" /> : <Unlock className="h-3.5 w-3.5 text-slate-500" />}
                  Binding Orb Lock (Max 1)
                </span>
                {config.lockedSlot && (
                  <button
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, lockedSlot: null }))}
                    className="text-xs text-slate-400 hover:text-rose-400"
                  >
                    Remove Lock
                  </button>
                )}
              </div>

              <div className="mt-2 flex gap-2">
                <select
                  aria-label="Locked modifier"
                  value={config.lockedSlot?.modId ?? ''}
                  onChange={(e) => {
                    const modId = e.target.value;
                    if (!modId) {
                      setConfig((prev) => ({ ...prev, lockedSlot: null }));
                    } else {
                      setConfig((prev) => ({
                        ...prev,
                        lockedSlot: { modId, grade: prev.lockedSlot?.grade ?? 6 },
                      }));
                    }
                  }}
                  className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">No locked modifier</option>
                  {allMods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {formatModDisplayName(m)}
                    </option>
                  ))}
                </select>

                {config.lockedSlot && (
                  <select
                    aria-label="Locked modifier grade"
                    value={config.lockedSlot.grade}
                    onChange={(e) =>
                      setConfig((prev) =>
                        prev.lockedSlot
                          ? { ...prev, lockedSlot: { ...prev.lockedSlot, grade: Number(e.target.value) as Grade } }
                          : prev
                      )
                    }
                    className="w-20 rounded-md border border-slate-800 bg-[#0B0F17] px-2 py-1.5 font-mono text-xs text-amber-300 focus:border-amber-500 focus:outline-none"
                  >
                    {GRADES.map((g) => (
                      <option key={g} value={g}>
                        G{g}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </section>

          {/* Step 2: Crafting Method */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <h2 className="border-b border-slate-800/80 pb-3 text-sm font-semibold text-slate-100">
              2. Crafting Method
            </h2>

            <div className="mt-3 grid grid-cols-2 gap-2">
              {METHODS.map((m) => {
                const active = config.method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, method: m.id }))}
                    className={`flex flex-col items-start rounded-md border px-3 py-2 text-left transition-colors ${
                      active
                        ? 'border-amber-500/70 bg-amber-500/10 text-slate-100'
                        : 'border-slate-800 bg-[#0B0F17] text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {m.id !== 'upgrade' && <OrbGlyph orbId={m.id} size={15} />}
                      <span className="text-xs font-semibold whitespace-nowrap">{m.label}</span>
                    </div>
                    <span className="mt-0.5 text-[11px] text-slate-400">{m.sub}</span>
                  </button>
                );
              })}
            </div>

            {/* Method-specific options: Focus Orb */}
            {config.method === 'focus' && (
              <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-4">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">
                      Existing Unlocked Slot Grades ({unlockedCount} slots)
                    </span>
                    <span className="text-[11px] text-slate-500">Focus keeps grades</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Array.from({ length: unlockedCount }, (_, idx) => (
                      <div key={idx} className="flex items-center gap-1.5 rounded border border-slate-800 bg-[#0B0F17] px-2 py-1">
                        <span className="text-[11px] text-slate-400">Slot {idx + 1}</span>
                        <select
                          aria-label={`Focus slot ${idx + 1} grade`}
                          value={config.focusSlotGrades[idx] ?? 1}
                          onChange={(e) => {
                            const g = Number(e.target.value) as Grade;
                            setConfig((prev) => {
                              const next = [...prev.focusSlotGrades];
                              next[idx] = g;
                              return { ...prev, focusSlotGrades: next };
                            });
                          }}
                          className="bg-transparent font-mono text-xs text-slate-100 focus:outline-none"
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g} className="bg-slate-900">
                              G{g}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-300">
                      Focused Modifiers ({config.focusedModIds.length}/10 · 5× weight)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAutoFocusDesired}
                        className="text-xs font-medium text-amber-400 hover:text-amber-300"
                      >
                        Auto-Focus Desired
                      </button>
                      {config.focusedModIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setConfig((prev) => ({ ...prev, focusedModIds: [] }))}
                          className="text-xs text-slate-400 hover:text-slate-200"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  {config.focusedModIds.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Select up to 10 non-unique modifiers from the Modifier Table below, or click Auto-Focus Desired.
                    </p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs">
                      {config.focusedModIds.map((id) => {
                        const mod = MODIFIER_MAP[id];
                        if (!mod) return null;
                        return (
                          <span key={id} className="inline-flex items-center gap-1 text-violet-300">
                            {mod.name}
                            <button
                              type="button"
                              onClick={() => handleToggleFocusMod(id)}
                              aria-label={`Remove ${mod.name} from focus`}
                              className="text-slate-500 hover:text-slate-200"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Method-specific options: Mutation Orb */}
            {config.method === 'mutation' && unlockedCount > 2 && (
              <div className="mt-4 border-t border-slate-800/80 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">
                    Un-Mutated Kept Modifiers (max {unlockedCount - 2})
                  </span>
                  <span className="text-[11px] text-slate-500">Assumes remaining 2 slots roll</span>
                </div>
                <div className="mt-2 flex gap-2">
                  <select
                    aria-label="Add kept modifier for mutation"
                    value=""
                    onChange={(e) => {
                      const modId = e.target.value;
                      if (!modId) return;
                      setConfig((prev) => {
                        if (prev.mutationKeptModIds.includes(modId)) return prev;
                        return {
                          ...prev,
                          mutationKeptModIds: [...prev.mutationKeptModIds, modId].slice(0, unlockedCount - 2),
                        };
                      });
                    }}
                    className="min-w-0 flex-1 rounded-md border border-slate-800 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200"
                  >
                    <option value="">Add existing modifier staying on talisman...</option>
                    {allMods
                      .filter(
                        (m) =>
                          m.id !== config.lockedSlot?.modId &&
                          !config.mutationKeptModIds.includes(m.id)
                      )
                      .map((m) => (
                        <option key={m.id} value={m.id}>
                          {formatModDisplayName(m)}
                        </option>
                      ))}
                  </select>
                </div>
                {config.mutationKeptModIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {config.mutationKeptModIds.map((id) => (
                      <span key={id} className="inline-flex items-center gap-1 text-emerald-300">
                        {MODIFIER_MAP[id]?.name}
                        <button
                          type="button"
                          onClick={() =>
                            setConfig((prev) => ({
                              ...prev,
                              mutationKeptModIds: prev.mutationKeptModIds.filter((x) => x !== id),
                            }))
                          }
                          className="text-slate-500 hover:text-slate-200"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Method-specific options: Attunement Planner */}
            {config.method === 'attunement' && (
              <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-4">
                <p className="text-xs text-slate-400">
                  Models exact optimal expected Attunement Orbs when you use MWI&apos;s Keep-or-Take rule to reject downgrades (65% -1, 20% same, 15% +1 per unlocked slot).
                </p>
                <div className="space-y-2">
                  {Array.from({ length: Math.max(1, unlockedCount) }, (_, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded border border-slate-800 bg-[#0B0F17] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-slate-300">Unlocked Slot {idx + 1}</span>
                      <div className="flex items-center gap-2">
                        <label className="text-slate-500">From</label>
                        <select
                          aria-label={`Slot ${idx + 1} current grade`}
                          value={config.attunementCurrentGrades[idx] ?? 4}
                          onChange={(e) => {
                            const g = Number(e.target.value) as Grade;
                            setConfig((prev) => {
                              const next = [...prev.attunementCurrentGrades];
                              next[idx] = g;
                              return { ...prev, attunementCurrentGrades: next };
                            });
                          }}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-slate-100"
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              G{g}
                            </option>
                          ))}
                        </select>
                        <span className="text-slate-500">→</span>
                        <label className="text-slate-500">Target</label>
                        <select
                          aria-label={`Slot ${idx + 1} target grade`}
                          value={config.attunementTargetGrades[idx] ?? 6}
                          onChange={(e) => {
                            const g = Number(e.target.value) as Grade;
                            setConfig((prev) => {
                              const next = [...prev.attunementTargetGrades];
                              next[idx] = g;
                              return { ...prev, attunementTargetGrades: next };
                            });
                          }}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-amber-300"
                        >
                          {GRADES.map((g) => (
                            <option key={g} value={g}>
                              G{g}+
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Step 3: Target Modifier Groups (hidden in Attunement mode) */}
          {config.method !== 'attunement' && (
            <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <h2 className="text-sm font-semibold text-slate-100">3. Target Modifier Groups</h2>
                <button
                  type="button"
                  onClick={handleAddGroup}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Group
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {config.groups.map((group) => {
                  const isActive = group.id === effectiveActiveGroupId;
                  return (
                    <div
                      key={group.id}
                      onClick={() => setActiveGroupId(group.id)}
                      className={`rounded-md border p-3.5 transition-colors ${
                        isActive
                          ? 'border-amber-500/60 bg-[#0D1320]'
                          : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Group match mode"
                            value={group.mode}
                            onChange={(e) =>
                              handleUpdateGroup(group.id, { mode: e.target.value as GroupMode })
                            }
                            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-medium text-slate-100 focus:border-amber-500 focus:outline-none"
                          >
                            <option value="and">All of these (AND)</option>
                            <option value="count">At least K of these (COUNT)</option>
                            <option value="not">None of these (NOT)</option>
                          </select>

                          {group.mode === 'count' && (
                            <div className="flex items-center gap-1 text-xs text-slate-300">
                              <span>K =</span>
                              <input
                                type="number"
                                min={1}
                                max={Math.max(1, group.mods.length, 4)}
                                value={group.minCount}
                                onChange={(e) =>
                                  handleUpdateGroup(group.id, {
                                    minCount: Math.max(1, Math.min(4, Number(e.target.value) || 1)),
                                  })
                                }
                                className="w-12 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-center font-mono text-xs text-slate-100"
                              />
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {isActive && (
                            <span className="text-[11px] font-medium text-amber-400">
                              Adding here
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveGroup(group.id);
                            }}
                            aria-label="Delete group"
                            className="text-slate-500 hover:text-rose-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {group.mods.length === 0 ? (
                        <p className="mt-3 text-xs text-slate-500">
                          Click any modifier in the Modifier Pool table on the right to add it to this group.
                        </p>
                      ) : (
                        <div className="mt-3 divide-y divide-slate-800/70">
                          {group.mods.map((req) => {
                            const def = MODIFIER_MAP[req.modId];
                            if (!def) return null;
                            return (
                              <div
                                key={req.modId}
                                className="flex items-center justify-between gap-2 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <span
                                    className={`font-medium ${
                                      def.isUnique ? 'text-amber-300' : 'text-slate-200'
                                    }`}
                                  >
                                    {formatModDisplayName(def)}
                                  </span>
                                  <span className="ml-2 font-mono text-[11px] text-slate-400 tabular-nums">
                                    {formatModifierValue(def, req.minGrade)}
                                  </span>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <select
                                    aria-label={`Minimum grade for ${def.name}`}
                                    value={req.minGrade}
                                    onChange={(e) =>
                                      handleModGradeChange(
                                        group.id,
                                        req.modId,
                                        Number(e.target.value) as Grade
                                      )
                                    }
                                    className={`rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-xs ${GRADE_TEXT_CLASSES[req.minGrade]}`}
                                  >
                                    {GRADES.map((g) => (
                                      <option key={g} value={g} className="bg-slate-900 text-slate-100">
                                        G{g}+
                                      </option>
                                    ))}
                                  </select>

                                  <button
                                    type="button"
                                    onClick={() => handleRemoveModFromGroup(group.id, req.modId)}
                                    aria-label={`Remove ${def.name}`}
                                    className="text-slate-500 hover:text-rose-400"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        {/* RIGHT COLUMN: Results, Method Comparison, Histogram & Modifier Pool */}
        <div className="space-y-6 xl:col-span-7">
          {/* KPI Summary Strip */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-100">
                  {config.method === 'attunement' ? 'Attunement Optimal Strategy' : 'Calculated Roll Odds'}
                </h2>
                <span className="text-xs text-slate-500">
                  · {calcResult.computationMode === 'exact' ? 'Exact Analytical' : `Monte Carlo (${calcResult.trials?.toLocaleString()} trials)`}
                </span>
              </div>
              <span className="text-xs text-slate-400">
                Unit Cost: <span className="font-mono text-slate-200 tabular-nums">{formatCoins(marketPrices[calcResult.currencyUsed])}</span> / {CURRENCY_LABELS[calcResult.currencyUsed]}
              </span>
            </div>

            {calcResult.impossibleReason && (
              <div className="mt-4 rounded-md border border-rose-500/30 bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-200">
                {calcResult.impossibleReason}
              </div>
            )}

            {calcResult.warnings.length > 0 && (
              <div className="mt-4 rounded-md border border-amber-500/30 bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-200">
                {calcResult.warnings[0]}
              </div>
            )}

            {config.method === 'attunement' && attunementAnalysis ? (
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-400">Optimal Expected Orbs</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
                    {attunementAnalysis.alreadyMet
                      ? '0'
                      : formatAttempts(attunementAnalysis.optimalExpectedOrbs)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">With Keep-or-Take</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Expected Coin Cost</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                    {formatCoins(attunementAnalysis.optimalExpectedCost)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">At current orb price</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Single-Roll Improve %</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
                    {formatProbability(attunementAnalysis.singleRollImproveProb)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Accept new roll odds</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">1-Orb Direct Goal Hit</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-sky-400 tabular-nums">
                    {formatProbability(attunementAnalysis.singleRollExactHitProb)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Immediate finish</div>
                </div>
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-400">Hit Chance</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-amber-400 tabular-nums">
                    {formatProbability(calcResult.probability)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    {calcResult.probability > 0 ? `1 in ${formatAttempts(1 / calcResult.probability)}` : 'Impossible'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Average Attempts</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                    {formatAttempts(calcResult.expectedAttempts)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Expected mean</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Expected Cost</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                    {formatCoins(calcResult.expectedCost)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">Coins (mean)</div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">90% Confidence</div>
                  <div className="mt-1 font-mono text-2xl font-semibold text-slate-100 tabular-nums">
                    {formatAttempts(calcResult.confidenceTable[3]?.attempts ?? Infinity)}
                  </div>
                  <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
                    {formatCoins(calcResult.confidenceTable[3]?.cost ?? Infinity)} coins
                  </div>
                </div>
              </div>
            )}

            {/* Confidence Table + Histogram */}
            {config.method !== 'attunement' && calcResult.probability > 0 && (
              <div className="mt-6 grid grid-cols-1 gap-6 border-t border-slate-800/80 pt-5 lg:grid-cols-12">
                {/* Confidence Table */}
                <div className="lg:col-span-5">
                  <h3 className="text-xs font-semibold text-slate-300">Confidence Intervals</h3>
                  <table className="mt-2 w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-500">
                        <th className="py-1.5 text-left font-medium">Chance</th>
                        <th className="py-1.5 text-right font-medium">Orbs</th>
                        <th className="py-1.5 text-right font-medium">Est. Coins</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                      {calcResult.confidenceTable.map((row) => (
                        <tr key={row.label} className="hover:bg-slate-800/30">
                          <td className="py-1.5 font-sans text-slate-300">{row.label}</td>
                          <td className="py-1.5 text-right text-slate-100">
                            {formatAttempts(row.attempts)}
                          </td>
                          <td className="py-1.5 text-right text-slate-400">
                            {formatCoins(row.cost)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Monte Carlo Distribution Histogram */}
                <div className="lg:col-span-7">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-semibold text-slate-300">
                      Simulated Attempts Distribution (15,000 crafts)
                    </h3>
                    <button
                      type="button"
                      onClick={() => setSimSeed((s) => s + 1)}
                      className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-300"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Re-sample
                    </button>
                  </div>

                  {simDistribution ? (
                    <div className="mt-3">
                      <div className="flex h-36 items-end gap-1.5 border-b border-slate-800 pb-1">
                        {simDistribution.histogram.map((bucket) => {
                          const heightPct = Math.max(3, (bucket.count / maxHistogramCount) * 100);
                          return (
                            <div
                              key={bucket.label}
                              className="group relative flex h-full flex-1 flex-col justify-end"
                              title={`${bucket.label} orbs: ${bucket.pct.toFixed(1)}% of crafts`}
                            >
                              <div
                                className="w-full rounded-t bg-amber-500/75 transition-opacity group-hover:bg-amber-400"
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                          );
                        })}
                      </div>
                      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                        <span>{simDistribution.histogram[0]?.label}</span>
                        <span>
                          Median {formatAttempts(simDistribution.medianAttempts)} · P90{' '}
                          {formatAttempts(simDistribution.p90Attempts)}
                        </span>
                        <span>{simDistribution.histogram[simDistribution.histogram.length - 1]?.label}</span>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-4 text-xs text-slate-500">
                      Guaranteed on first attempt (100% chance).
                    </p>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Method Comparison Table */}
          {config.method !== 'attunement' && methodComparison.length > 0 && (
            <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
                <h2 className="text-sm font-semibold text-slate-100">Method Comparison</h2>
                <span className="text-xs text-slate-400">
                  Click any row to switch active method
                </span>
              </div>

              <div className="mt-2 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-500">
                      <th className="py-2 text-left font-medium">Orb Method</th>
                      <th className="py-2 text-right font-medium">Hit Chance</th>
                      <th className="py-2 text-right font-medium">Avg Orbs</th>
                      <th className="py-2 text-right font-medium">Avg Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {methodComparison.map((row) => {
                      const isSelected = config.method === row.method;
                      const isCheapest = lowestCostMethod?.method === row.method;
                      return (
                        <tr
                          key={row.method}
                          onClick={() => setConfig((prev) => ({ ...prev, method: row.method }))}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-amber-500/10' : 'hover:bg-slate-800/40'
                          }`}
                        >
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-2">
                              <OrbGlyph orbId={row.currencyId as any} size={16} />
                              <div>
                                <div className="font-medium text-slate-100">
                                  {row.label}
                                  {isCheapest && (
                                    <span className="ml-2 text-[11px] font-semibold text-emerald-400">
                                      · Lowest Cost
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500">{row.note}</div>
                              </div>
                            </div>
                          </td>
                          <td className="py-2.5 text-right font-mono text-slate-200 tabular-nums">
                            {formatProbability(row.probability)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-slate-200 tabular-nums">
                            {formatAttempts(row.expectedAttempts)}
                          </td>
                          <td className="py-2.5 text-right font-mono font-medium text-amber-300 tabular-nums">
                            {formatCoins(row.expectedCost)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Interactive Modifier Pool Table */}
          {config.method !== 'attunement' && (
            <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
              <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-100">
                    Modifier Pool ({filteredMods.length})
                  </h2>
                  <p className="text-xs text-slate-400">
                    Click Add to include in active target group
                    {config.method === 'focus' ? ' · Toggle Focus for 5× weight' : ''}
                  </p>
                </div>

                <div className="relative w-full sm:w-56">
                  <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter modifiers..."
                    className="w-full rounded-md border border-slate-800 bg-[#0B0F17] py-1.5 pl-8 pr-3 text-xs text-slate-200 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Category segmented filter */}
              <div className="mt-3 flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategoryFilter(cat)}
                    className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                      categoryFilter === cat
                        ? 'bg-slate-800 text-amber-300'
                        : 'text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="mt-3 max-h-[420px] overflow-y-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-[#111824] text-slate-500">
                    <tr className="border-b border-slate-800">
                      <th className="py-2 text-left font-medium">Modifier</th>
                      <th className="py-2 text-right font-medium">G1</th>
                      <th className="py-2 text-right font-medium">G6</th>
                      <th className="py-2 text-right font-medium">Weight</th>
                      <th className="py-2 text-right font-medium">1-Roll %</th>
                      <th className="py-2 text-right font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {filteredMods.map((mod) => {
                      const isLocked = currentPoolStats.lockedId === mod.id;
                      const isFocused =
                        config.method === 'focus' && currentPoolStats.focusSet.has(mod.id);
                      const effWeight = isLocked
                        ? 0
                        : isFocused && !mod.isUnique
                          ? mod.weight * 5
                          : mod.weight;
                      const singlePct =
                        currentPoolStats.totalW > 0 ? (effWeight / currentPoolStats.totalW) * 100 : 0;

                      const inActiveGroup = config.groups
                        .find((g) => g.id === effectiveActiveGroupId)
                        ?.mods.some((m) => m.modId === mod.id);

                      return (
                        <tr key={mod.id} className="hover:bg-slate-800/35">
                          <td className="py-2 pr-2">
                            <div
                              className={`font-medium ${
                                mod.isUnique ? 'text-amber-300' : 'text-slate-200'
                              }`}
                            >
                              {formatModDisplayName(mod)}
                              {isLocked && (
                                <span className="ml-1.5 text-[11px] text-slate-400">· Locked</span>
                              )}
                            </div>
                            {mod.description && (
                              <div className="mt-0.5 max-w-md text-[11px] text-slate-500">
                                {mod.description}
                              </div>
                            )}
                          </td>
                          <td className="py-2 text-right font-mono text-slate-400 tabular-nums">
                            {formatModifierValue(mod, 1)}
                          </td>
                          <td className="py-2 text-right font-mono text-slate-200 tabular-nums">
                            {formatModifierValue(mod, 6)}
                          </td>
                          <td className="py-2 text-right font-mono tabular-nums">
                            <span className={isFocused ? 'text-violet-300 font-semibold' : 'text-slate-400'}>
                              {effWeight}
                            </span>
                          </td>
                          <td className="py-2 text-right font-mono text-slate-300 tabular-nums">
                            {isLocked ? '—' : `${singlePct.toFixed(2)}%`}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {config.method === 'focus' && !mod.isUnique && !isLocked && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleFocusMod(mod.id)}
                                  className={`whitespace-nowrap rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                                    isFocused
                                      ? 'border-violet-500/60 bg-violet-500/20 text-violet-200'
                                      : 'border-slate-700 bg-slate-900 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {isFocused ? 'Focused 5×' : 'Focus'}
                                </button>
                              )}

                              <button
                                type="button"
                                disabled={Boolean(inActiveGroup)}
                                onClick={() => handleAddModToGroup(mod.id)}
                                className={`whitespace-nowrap rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                                  inActiveGroup
                                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300 cursor-default'
                                    : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-amber-500/60 hover:text-amber-300'
                                }`}
                              >
                                {inActiveGroup ? 'Added' : '+ Target'}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {filteredMods.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-500">
                          No modifiers match &ldquo;{search}&rdquo;.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
