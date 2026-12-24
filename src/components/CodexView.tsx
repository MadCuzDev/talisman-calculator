import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import {
  COMBAT_MODIFIERS,
  CORE_UPGRADE_COSTS,
  CURRENCY_LABELS,
  GRADES,
  GRADE_CHANCES,
  GRADE_MULTIPLIERS,
  ORBS,
  SKILLING_MODIFIERS,
  TalismanType,
  formatModDisplayName,
  formatModifierValue,
  getTotalWeight,
} from '../data/talismans';
import { OrbGlyph } from './OrbGlyph';

interface CodexViewProps {
  onAddModToCalculator: (modId: string, type: TalismanType) => void;
}

export const CodexView: React.FC<CodexViewProps> = ({ onAddModToCalculator }) => {
  const [tab, setTab] = useState<TalismanType>('combat');
  const [search, setSearch] = useState('');
  const [onlyUniques, setOnlyUniques] = useState(false);

  const modifiers = tab === 'combat' ? COMBAT_MODIFIERS : SKILLING_MODIFIERS;
  const totalWeight = getTotalWeight(tab);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modifiers.filter((m) => {
      if (onlyUniques && !m.isUnique) return false;
      if (q && !m.name.toLowerCase().includes(q) && !(m.description?.toLowerCase().includes(q))) {
        return false;
      }
      return true;
    });
  }, [modifiers, search, onlyUniques]);

  return (
    <div className="space-y-8">
      <div className="border-b border-slate-800/90 pb-5">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-100">
          Modifier Codex & Game Reference
        </h1>
        <p className="mt-1.5 text-base text-slate-400">
          Complete G1–G6 scaling tables, exact weights, grade roll probabilities, Core upgrade costs, and Orb mechanics.
        </p>
      </div>

      {/* Reference Mechanics Grid: Grade Chances + Core Upgrade Costs */}
      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        <section className="rounded-lg border border-slate-800 bg-[#111824] p-6 lg:col-span-7">
          <h2 className="text-base font-semibold text-slate-100">Grade Roll Probabilities</h2>
          <p className="mt-1 text-sm text-slate-400">
            Each grade is half as likely as the grade below it. Scaling multipliers from G1: 1×, 1.5×, 2×, 2.5×, 3×, 4×.
          </p>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-800 text-slate-500">
                  <th className="py-2.5 text-left font-medium">Roll Source</th>
                  {GRADES.map((g) => (
                    <th key={g} className="py-2.5 text-right font-mono font-medium">
                      G{g} ({GRADE_MULTIPLIERS[g]}×)
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60 font-mono tabular-nums">
                <tr>
                  <td className="py-2.5 font-sans text-slate-200">Create / Upgrade</td>
                  {GRADES.map((g) => (
                    <td key={g} className="py-2.5 text-right text-slate-300">
                      {GRADE_CHANCES.create_upgrade[g] > 0
                        ? `${(GRADE_CHANCES.create_upgrade[g] * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 font-sans text-slate-200">Reshaping Orb</td>
                  {GRADES.map((g) => (
                    <td key={g} className="py-2.5 text-right text-slate-300">
                      {GRADE_CHANCES.reshaping[g] > 0
                        ? `${(GRADE_CHANCES.reshaping[g] * 100).toFixed(1)}%`
                        : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 font-sans text-slate-200">Reforging / Mutation Orb</td>
                  {GRADES.map((g) => (
                    <td key={g} className="py-2.5 text-right text-slate-300">
                      {`${(GRADE_CHANCES.reforging_mutation[g] * 100).toFixed(1)}%`}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-lg border border-slate-800 bg-[#111824] p-6 lg:col-span-5">
          <h2 className="text-base font-semibold text-slate-100">Core Upgrade Costs & Ribbons</h2>
          <p className="mt-1 text-sm text-slate-400">
            Upgrading adds 1 new random modifier (max G3) while keeping existing modifiers intact.
          </p>

          <table className="mt-4 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-500">
                <th className="py-2.5 text-left font-medium">Tier</th>
                <th className="py-2.5 text-left font-medium">Ribbon</th>
                <th className="py-2.5 text-right font-medium">Core Cost</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {([1, 2, 3, 4] as const).map((tier) => {
                const info = CORE_UPGRADE_COSTS[tier];
                return (
                  <tr key={tier}>
                    <td className="py-2.5 font-mono text-slate-200">{'★'.repeat(tier)}</td>
                    <td className="py-2.5 text-slate-300">{info.ribbonName}</td>
                    <td className="py-2.5 text-right font-mono text-slate-200 tabular-nums">
                      {info.count}× {CURRENCY_LABELS[info.coreId].replace(' Talisman', '')}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>

      {/* Full Modifier Table */}
      <section className="rounded-lg border border-slate-800 bg-[#111824] p-6">
        <div className="flex flex-col gap-3 border-b border-slate-800/80 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="grid grid-cols-2 rounded-md border border-slate-800 bg-[#0B0F17] p-1">
              <button
                type="button"
                onClick={() => setTab('combat')}
                className={`whitespace-nowrap rounded px-3.5 py-2 text-sm font-medium transition-colors ${
                  tab === 'combat' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Combat (48)
              </button>
              <button
                type="button"
                onClick={() => setTab('skilling')}
                className={`whitespace-nowrap rounded px-3.5 py-2 text-sm font-medium transition-colors ${
                  tab === 'skilling' ? 'bg-slate-800 text-slate-100' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                Skilling (40)
              </button>
            </div>

            <span className="hidden text-sm text-slate-400 sm:inline tabular-nums">
              Total Weight: {totalWeight}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={onlyUniques}
                onChange={(e) => setOnlyUniques(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              Uniques only (✦)
            </label>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search modifier or effect..."
                className="w-full rounded-md border border-slate-800 bg-[#0B0F17] py-2 pl-9 pr-3 text-sm text-slate-200 placeholder:text-slate-500 focus:border-amber-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-slate-500">
                <th className="py-2.5 text-left font-medium">Modifier</th>
                {GRADES.map((g) => (
                  <th key={g} className="py-2.5 text-right font-mono font-medium">
                    G{g}
                  </th>
                ))}
                <th className="py-2.5 text-right font-medium">Weight</th>
                <th className="py-2.5 text-right font-medium">Base %</th>
                <th className="py-2.5 text-right font-medium">Calc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {filtered.map((mod) => {
                const basePct = (mod.weight / totalWeight) * 100;
                return (
                  <tr key={mod.id} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3">
                      <div className={mod.isUnique ? 'font-medium text-amber-300' : 'font-medium text-slate-100'}>
                        {formatModDisplayName(mod)}
                      </div>
                      {mod.description && (
                        <div className="mt-0.5 max-w-lg text-xs text-slate-500">
                          {mod.description}
                        </div>
                      )}
                    </td>
                    {GRADES.map((g) => (
                      <td
                        key={g}
                        className={`py-3 text-right font-mono tabular-nums ${
                          g === 6 ? 'font-medium text-slate-100' : 'text-slate-400'
                        }`}
                      >
                        {formatModifierValue(mod, g)}
                      </td>
                    ))}
                    <td className="py-3 text-right font-mono text-slate-400 tabular-nums">
                      {mod.weight}
                    </td>
                    <td className="py-3 text-right font-mono text-slate-300 tabular-nums">
                      {basePct.toFixed(2)}%
                    </td>
                    <td className="py-3 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onAddModToCalculator(mod.id, mod.type)}
                        title="Add to Calculator target"
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Target
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 7 Orbs Reference */}
      <section className="rounded-lg border border-slate-800 bg-[#111824] p-6">
        <h2 className="border-b border-slate-800/80 pb-3.5 text-base font-semibold text-slate-100">
          Orb Reference Guide
        </h2>
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {ORBS.map((orb) => (
            <div key={orb.id} className="rounded-md border border-slate-800 bg-[#0B0F17] p-4.5">
              <div className="flex items-center gap-2.5">
                <OrbGlyph orbId={orb.id} size={22} />
                <h3 className="text-base font-semibold text-slate-100">{orb.name}</h3>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{orb.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
