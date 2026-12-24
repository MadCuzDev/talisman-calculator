import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy, Plus, Trash2 } from 'lucide-react';
import {
  BELTS,
  BeltDef,
  GRADES,
  GRADE_TEXT_CLASSES,
  Grade,
  MODIFIER_MAP,
  Talisman,
  TalismanType,
  formatModDisplayName,
  formatModifierValue,
  getModifierValue,
  getModifiersByType,
} from '../data/talismans';
import { formatTalismanChatLink, nextUid } from '../engine/simulator';
import { TalismanRibbon } from './OrbGlyph';

interface BeltLoadoutViewProps {
  vault: Talisman[];
  setVault: React.Dispatch<React.SetStateAction<Talisman[]>>;
  equippedIds: (string | null)[];
  setEquippedIds: React.Dispatch<React.SetStateAction<(string | null)[]>>;
  beltId: BeltDef['id'];
  setBeltId: React.Dispatch<React.SetStateAction<BeltDef['id']>>;
  talismanPower: number;
  setTalismanPower: React.Dispatch<React.SetStateAction<number>>;
}

interface AggregatedStat {
  modId: string;
  baseTotal: number;
  boostedTotal: number;
  sources: { talismanName: string; grade: Grade; effective: boolean }[];
  isUnique: boolean;
  hasDuplicateUnique: boolean;
}

export const BeltLoadoutView: React.FC<BeltLoadoutViewProps> = ({
  vault,
  setVault,
  equippedIds,
  setEquippedIds,
  beltId,
  setBeltId,
  talismanPower,
  setTalismanPower,
}) => {
  const [creatingType, setCreatingType] = useState<TalismanType>('combat');
  const [editingTalismanId, setEditingTalismanId] = useState<string | null>(null);
  const [copiedLoadout, setCopiedLoadout] = useState(false);

  const belt = BELTS.find((b) => b.id === beltId) ?? BELTS[2];
  const activeSlotCount = belt.slots;

  const equippedTalismans = useMemo(() => {
    return Array.from({ length: activeSlotCount }, (_, idx) => {
      const id = equippedIds[idx];
      return id ? vault.find((t) => t.id === id) ?? null : null;
    });
  }, [activeSlotCount, equippedIds, vault]);

  // Aggregate total stats applying Talisman Power and Unique non-stacking rule
  const aggregatedStats = useMemo<AggregatedStat[]>(() => {
    const map = new Map<
      string,
      {
        modId: string;
        isUnique: boolean;
        entries: { talismanName: string; grade: Grade }[];
      }
    >();

    for (const tal of equippedTalismans) {
      if (!tal) continue;
      for (const slot of tal.slots) {
        const def = MODIFIER_MAP[slot.modId];
        if (!def) continue;
        const existing = map.get(slot.modId);
        if (existing) {
          existing.entries.push({ talismanName: tal.name, grade: slot.grade });
        } else {
          map.set(slot.modId, {
            modId: slot.modId,
            isUnique: def.isUnique,
            entries: [{ talismanName: tal.name, grade: slot.grade }],
          });
        }
      }
    }

    const stats: AggregatedStat[] = [];
    for (const item of map.values()) {
      const def = MODIFIER_MAP[item.modId];
      if (!def) continue;

      if (item.isUnique) {
        // Only the highest grade unique modifier is effective
        let bestIdx = 0;
        for (let i = 1; i < item.entries.length; i++) {
          if (item.entries[i].grade > item.entries[bestIdx].grade) {
            bestIdx = i;
          }
        }
        const bestGrade = item.entries[bestIdx].grade;
        stats.push({
          modId: item.modId,
          baseTotal: getModifierValue(def, bestGrade, 0),
          boostedTotal: getModifierValue(def, bestGrade, talismanPower),
          sources: item.entries.map((e, i) => ({
            ...e,
            effective: i === bestIdx,
          })),
          isUnique: true,
          hasDuplicateUnique: item.entries.length > 1,
        });
      } else {
        let baseTotal = 0;
        for (const e of item.entries) {
          baseTotal += getModifierValue(def, e.grade, 0);
        }
        stats.push({
          modId: item.modId,
          baseTotal,
          boostedTotal: baseTotal * (1 + talismanPower / 100),
          sources: item.entries.map((e) => ({ ...e, effective: true })),
          isUnique: false,
          hasDuplicateUnique: false,
        });
      }
    }

    // Sort: Uniques first, then alphabetically
    return stats.sort((a, b) => {
      if (a.isUnique !== b.isUnique) return a.isUnique ? -1 : 1;
      const nameA = MODIFIER_MAP[a.modId]?.name ?? a.modId;
      const nameB = MODIFIER_MAP[b.modId]?.name ?? b.modId;
      return nameA.localeCompare(nameB);
    });
  }, [equippedTalismans, talismanPower]);

  const duplicateUniqueWarnings = aggregatedStats.filter((s) => s.hasDuplicateUnique);

  const handleEquipSlot = (slotIdx: number, talismanId: string | null) => {
    setEquippedIds((prev) => {
      const next = [...prev];
      // Prevent equipping the exact same talisman instance in two slots
      if (talismanId) {
        for (let i = 0; i < next.length; i++) {
          if (i !== slotIdx && next[i] === talismanId) {
            next[i] = null;
          }
        }
      }
      next[slotIdx] = talismanId;
      return next;
    });
  };

  const handleAddCustomTalisman = () => {
    if (vault.length >= 60) return;
    const mods = getModifiersByType(creatingType);
    const created: Talisman = {
      id: nextUid('vault'),
      name: `${creatingType === 'combat' ? 'Combat' : 'Skilling'} Talisman #${vault.length + 1}`,
      type: creatingType,
      group: creatingType === 'combat' ? 'Combat' : 'Skilling',
      slots: [
        { id: nextUid('s'), modId: mods[0].id, grade: 4, locked: false },
        { id: nextUid('s'), modId: mods[1].id, grade: 3, locked: false },
      ],
    };
    setVault((prev) => [created, ...prev]);
    setEditingTalismanId(created.id);
  };

  const handleDeleteFromVault = (id: string) => {
    setVault((prev) => prev.filter((t) => t.id !== id));
    setEquippedIds((prev) => prev.map((eid) => (eid === id ? null : eid)));
    if (editingTalismanId === id) setEditingTalismanId(null);
  };

  const editingTalisman = vault.find((t) => t.id === editingTalismanId) ?? null;

  const updateVaultTalisman = (id: string, updater: (t: Talisman) => Talisman) => {
    setVault((prev) => prev.map((t) => (t.id === id ? updater(t) : t)));
  };

  const formatNumericStat = (val: number, unit: '%' | '') => {
    const sign = val < 0 ? '-' : '+';
    const abs = Math.abs(val);
    const num =
      Math.abs(abs - Math.round(abs)) < 1e-6
        ? Math.round(abs).toString()
        : abs.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
    return `${sign}${num}${unit}`;
  };

  const handleCopyLoadout = () => {
    const lines = [
      `${belt.name} (+${talismanPower}% Talisman Power)`,
      ...equippedTalismans.map((t, i) =>
        t ? `Slot ${i + 1}: ${formatTalismanChatLink(t, talismanPower)}` : `Slot ${i + 1}: [Empty]`
      ),
    ];
    navigator.clipboard?.writeText(lines.join('\n'));
    setCopiedLoadout(true);
    setTimeout(() => setCopiedLoadout(false), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-800/90 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Belt Loadout & Talisman Power Planner
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Equip up to 3 talismans, apply Belt Talisman Power scaling, and inspect non-stacking Unique overlaps.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopyLoadout}
          className="inline-flex items-center gap-1.5 self-start whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800 lg:self-auto"
        >
          {copiedLoadout ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
          {copiedLoadout ? 'Loadout Copied' : 'Copy Loadout Summary'}
        </button>
      </div>

      {/* Belt & Talisman Power Configuration */}
      <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="text-sm font-semibold text-slate-100">Equipped Belt</h2>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {BELTS.map((b) => {
                const selected = b.id === beltId;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBeltId(b.id);
                      setTalismanPower(b.defaultPower);
                    }}
                    className={`rounded-md border p-3 text-left transition-colors ${
                      selected
                        ? 'border-amber-500/70 bg-amber-500/10'
                        : 'border-slate-800 bg-[#0B0F17] hover:border-slate-700'
                    }`}
                  >
                    <div className="text-xs font-semibold text-slate-100">{b.name}</div>
                    <div className="mt-1 text-[11px] text-slate-400">
                      {b.slots} Talisman {b.slots === 1 ? 'Slot' : 'Slots'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="flex items-center justify-between">
              <label htmlFor="talisman-power-input" className="text-sm font-semibold text-slate-100">
                Belt Talisman Power
              </label>
              <span className="font-mono text-sm font-semibold text-amber-400 tabular-nums">
                +{talismanPower}%
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Increases every modifier on equipped talismans by this percentage (values shown on a talisman are before Talisman Power).
            </p>
            <div className="mt-3 flex items-center gap-3">
              <input
                id="talisman-power-input"
                type="range"
                min={0}
                max={150}
                step={1}
                value={talismanPower}
                onChange={(e) => setTalismanPower(Number(e.target.value))}
                className="flex-1 accent-amber-500"
              />
              <input
                type="number"
                aria-label="Talisman Power percentage"
                min={0}
                max={300}
                value={talismanPower}
                onChange={(e) => setTalismanPower(Math.max(0, Number(e.target.value) || 0))}
                className="w-20 rounded border border-slate-700 bg-[#0B0F17] px-2.5 py-1 text-right font-mono text-xs text-slate-100 tabular-nums"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Equipped Talisman Slots */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, idx) => {
          const unlocked = idx < activeSlotCount;
          const equipped = unlocked ? equippedTalismans[idx] : null;

          return (
            <section
              key={idx}
              className={`rounded-lg border p-4 ${
                unlocked
                  ? 'border-slate-800 bg-[#111824]'
                  : 'border-slate-800/50 bg-[#0D121C] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between border-b border-slate-800/80 pb-2.5">
                <span className="text-xs font-semibold text-slate-200">
                  Belt Slot {idx + 1}
                </span>
                {!unlocked && (
                  <span className="text-[11px] text-slate-500">
                    Requires {idx === 1 ? 'Dragon Belt' : "Orion's Belt"}
                  </span>
                )}
              </div>

              {unlocked ? (
                <div className="mt-3 space-y-3">
                  <select
                    aria-label={`Equip talisman in slot ${idx + 1}`}
                    value={equippedIds[idx] ?? ''}
                    onChange={(e) => handleEquipSlot(idx, e.target.value || null)}
                    className="w-full rounded border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-500 focus:outline-none"
                  >
                    <option value="">Empty slot</option>
                    {vault.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.slots.length}★ {t.type})
                      </option>
                    ))}
                  </select>

                  {equipped ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="capitalize">{equipped.type}</span>
                        <TalismanRibbon modCount={equipped.slots.length} />
                      </div>
                      <div className="divide-y divide-slate-800/60 border-t border-slate-800/60 pt-1">
                        {equipped.slots.map((s) => {
                          const def = MODIFIER_MAP[s.modId];
                          if (!def) return null;
                          return (
                            <div
                              key={s.id}
                              className="flex items-center justify-between py-1.5 text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span className={`font-mono text-[11px] font-semibold ${GRADE_TEXT_CLASSES[s.grade]}`}>
                                  G{s.grade}
                                </span>
                                <span
                                  className={`truncate ${
                                    def.isUnique ? 'text-amber-300' : 'text-slate-200'
                                  }`}
                                >
                                  {formatModDisplayName(def)}
                                </span>
                              </div>
                              <span className="ml-2 font-mono text-slate-100 tabular-nums shrink-0">
                                {formatModifierValue(def, s.grade, talismanPower)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingTalismanId(equipped.id)}
                        className="text-xs font-medium text-amber-400 hover:text-amber-300"
                      >
                        Edit Modifiers
                      </button>
                    </div>
                  ) : (
                    <p className="py-4 text-center text-xs text-slate-500">
                      Select a talisman from your Vault below or create one to equip.
                    </p>
                  )}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  Locked by current belt tier.
                </p>
              )}
            </section>
          );
        })}
      </div>

      {/* Bottom 2-column split: Total Effective Stats vs Vault & Editor */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Aggregated Stats */}
        <section className="rounded-lg border border-slate-800 bg-[#111824] p-5 xl:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
            <h2 className="text-sm font-semibold text-slate-100">
              Combined Effective Modifiers ({aggregatedStats.length})
            </h2>
            <span className="text-xs text-slate-400 tabular-nums">
              +{talismanPower}% Talisman Power applied
            </span>
          </div>

          {duplicateUniqueWarnings.length > 0 && (
            <div className="mt-3 flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-950/25 px-3 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div>
                <span className="font-semibold">Non-stacking Unique overlap detected: </span>
                {duplicateUniqueWarnings
                  .map((w) => `✦ ${MODIFIER_MAP[w.modId]?.name}`)
                  .join(', ')}
                . Only the highest grade applies.
              </div>
            </div>
          )}

          {aggregatedStats.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Equip one or more talismans above to calculate combined stats.
            </p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-500">
                    <th className="py-2 text-left font-medium">Modifier</th>
                    <th className="py-2 text-right font-medium">Base</th>
                    <th className="py-2 text-right font-medium">With Power</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {aggregatedStats.map((stat) => {
                    const def = MODIFIER_MAP[stat.modId];
                    if (!def) return null;
                    return (
                      <tr key={stat.modId} className="hover:bg-slate-800/30">
                        <td className="py-2 pr-3">
                          <div className={def.isUnique ? 'font-medium text-amber-300' : 'font-medium text-slate-200'}>
                            {formatModDisplayName(def)}
                            {stat.hasDuplicateUnique && (
                              <span className="ml-2 text-[11px] text-rose-400">
                                · Duplicate ignored
                              </span>
                            )}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500">
                            {stat.sources
                              .map((s) => `${s.talismanName} (G${s.grade}${s.effective ? '' : ' — overridden'})`)
                              .join(' · ')}
                          </div>
                        </td>
                        <td className="py-2 text-right font-mono text-slate-400 tabular-nums">
                          {formatNumericStat(stat.baseTotal, def.unit)}
                        </td>
                        <td className="py-2 text-right font-mono font-semibold text-emerald-400 tabular-nums">
                          {formatNumericStat(stat.boostedTotal, def.unit)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Talisman Vault & Manual Builder */}
        <section className="rounded-lg border border-slate-800 bg-[#111824] p-5 xl:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Talisman Vault ({vault.length}/60)
              </h2>
              <p className="text-[11px] text-slate-400">
                Saved locally · Max 60 owned talismans per MWI rules
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="New custom talisman type"
                value={creatingType}
                onChange={(e) => setCreatingType(e.target.value as TalismanType)}
                className="rounded border border-slate-700 bg-[#0B0F17] px-2 py-1 text-xs text-slate-200"
              >
                <option value="combat">Combat</option>
                <option value="skilling">Skilling</option>
              </select>
              <button
                type="button"
                disabled={vault.length >= 60}
                onClick={handleAddCustomTalisman}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded bg-amber-500 px-2.5 py-1 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" />
                Create Custom
              </button>
            </div>
          </div>

          {/* Inline Editor for selected vault talisman */}
          {editingTalisman && (
            <div className="mt-4 rounded-md border border-amber-500/40 bg-[#0B0F17] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                <input
                  type="text"
                  aria-label="Edit talisman name"
                  value={editingTalisman.name}
                  onChange={(e) =>
                    updateVaultTalisman(editingTalisman.id, (t) => ({
                      ...t,
                      name: e.target.value,
                    }))
                  }
                  className="flex-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-100 focus:border-amber-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setEditingTalismanId(null)}
                  className="text-xs text-slate-400 hover:text-slate-200"
                >
                  Done
                </button>
              </div>

              <div className="mt-3 space-y-2">
                {editingTalisman.slots.map((slot) => {
                  const pool = getModifiersByType(editingTalisman.type);
                  return (
                    <div key={slot.id} className="flex items-center gap-2">
                      <select
                        aria-label="Modifier type"
                        value={slot.modId}
                        onChange={(e) => {
                          const nextModId = e.target.value;
                          updateVaultTalisman(editingTalisman.id, (t) => ({
                            ...t,
                            slots: t.slots.map((s) =>
                              s.id === slot.id ? { ...s, modId: nextModId } : s
                            ),
                          }));
                        }}
                        className="min-w-0 flex-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                      >
                        {pool.map((m) => {
                          const takenElsewhere = editingTalisman.slots.some(
                            (other) => other.id !== slot.id && other.modId === m.id
                          );
                          return (
                            <option key={m.id} value={m.id} disabled={takenElsewhere}>
                              {formatModDisplayName(m)}
                            </option>
                          );
                        })}
                      </select>

                      <select
                        aria-label="Modifier grade"
                        value={slot.grade}
                        onChange={(e) => {
                          const g = Number(e.target.value) as Grade;
                          updateVaultTalisman(editingTalisman.id, (t) => ({
                            ...t,
                            slots: t.slots.map((s) =>
                              s.id === slot.id ? { ...s, grade: g } : s
                            ),
                          }));
                        }}
                        className="w-16 rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-xs text-slate-100"
                      >
                        {GRADES.map((g) => (
                          <option key={g} value={g}>
                            G{g}
                          </option>
                        ))}
                      </select>

                      {editingTalisman.slots.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateVaultTalisman(editingTalisman.id, (t) => ({
                              ...t,
                              slots: t.slots.filter((s) => s.id !== slot.id),
                            }))
                          }
                          aria-label="Remove modifier slot"
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {editingTalisman.slots.length < 4 && (
                <button
                  type="button"
                  onClick={() => {
                    const pool = getModifiersByType(editingTalisman.type);
                    const used = new Set(editingTalisman.slots.map((s) => s.modId));
                    const nextAvailable = pool.find((m) => !used.has(m.id));
                    if (!nextAvailable) return;
                    updateVaultTalisman(editingTalisman.id, (t) => ({
                      ...t,
                      slots: [
                        ...t.slots,
                        { id: nextUid('s'), modId: nextAvailable.id, grade: 3, locked: false },
                      ],
                    }));
                  }}
                  className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Modifier Slot ({editingTalisman.slots.length + 1}/4)
                </button>
              )}
            </div>
          )}

          {/* Vault List */}
          <div className="mt-3 max-h-80 divide-y divide-slate-800/70 overflow-y-auto">
            {vault.map((t) => {
              const equippedSlotIdx = equippedIds
                .slice(0, activeSlotCount)
                .findIndex((id) => id === t.id);
              return (
                <div key={t.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium text-slate-200">{t.name}</span>
                      <span className="text-[11px] text-slate-500 capitalize">
                        · {t.type} · {t.slots.length}★
                      </span>
                      {equippedSlotIdx >= 0 && (
                        <span className="text-[11px] font-semibold text-emerald-400">
                          · Slot {equippedSlotIdx + 1}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {t.slots
                        .map((s) => `G${s.grade} ${MODIFIER_MAP[s.modId]?.name ?? s.modId}`)
                        .join(' · ')}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingTalismanId(t.id)}
                      className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 hover:border-slate-600 hover:text-slate-100"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteFromVault(t.id)}
                      aria-label={`Delete ${t.name}`}
                      className="text-slate-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
            {vault.length === 0 && (
              <p className="py-8 text-center text-xs text-slate-500">
                Your Vault is empty. Create a custom talisman here or save one from the Simulator.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
