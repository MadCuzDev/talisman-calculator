import React, { useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Bookmark,
  Check,
  Copy,
  History,
  Lock,
  Play,
  RotateCcw,
  Save,
  Unlock,
} from 'lucide-react';
import {
  CORE_UPGRADE_COSTS,
  CURRENCY_LABELS,
  CurrencyId,
  GRADE_TEXT_CLASSES,
  MODIFIER_MAP,
  ORBS,
  OrbId,
  Talisman,
  TalismanSlot,
  TalismanType,
  formatCoins,
  formatModDisplayName,
  formatModifierValue,
  getModifiersByType,
} from '../data/talismans';
import { CalcConfig, evaluateRequirements } from '../engine/probability';
import {
  autoRollUntilTarget,
  createNewTalisman,
  formatTalismanChatLink,
  nextUid,
  rollOrbOnTalisman,
  upgradeTalisman,
} from '../engine/simulator';
import { OrbGlyph, TalismanRibbon } from './OrbGlyph';

interface SimulatorViewProps {
  calcConfig: CalcConfig;
  marketPrices: Record<CurrencyId, number>;
  onSaveToVault: (talisman: Talisman) => void;
  vaultCount: number;
}

interface PendingDecision {
  orbId: Exclude<OrbId, 'binding'>;
  proposedSlots: TalismanSlot[];
  summary: string;
}

interface Snapshot {
  id: string;
  label: string;
  talisman: Talisman;
  timestamp: string;
}

interface LogEntry {
  id: string;
  action: string;
  detail: string;
}

const EMPTY_LEDGER: Record<CurrencyId, number> = {
  basicCore: 0,
  advancedCore: 0,
  expertCore: 0,
  reshaping: 0,
  reforging: 0,
  focus: 0,
  mutation: 0,
  exchange: 0,
  attunement: 0,
  binding: 0,
};

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  calcConfig,
  marketPrices,
  onSaveToVault,
  vaultCount,
}) => {
  const [talisman, setTalisman] = useState<Talisman>(() => {
    let t = createNewTalisman(calcConfig.talismanType);
    for (let i = 1; i < calcConfig.totalSlots; i++) {
      const up = upgradeTalisman(t);
      if (up) t = up.next;
    }
    return t;
  });

  const [pending, setPending] = useState<PendingDecision | null>(null);
  const [autoAccept, setAutoAccept] = useState(false);
  const [bindingMode, setBindingMode] = useState(false);
  const [focusPicks, setFocusPicks] = useState<string[]>(() =>
    calcConfig.talismanType === talisman.type ? calcConfig.focusedModIds : []
  );
  const [showFocusPicker, setShowFocusPicker] = useState(false);
  const [autoOrb, setAutoOrb] = useState<Exclude<OrbId, 'binding'>>('reforging');
  const [autoCap, setAutoCap] = useState(5000);
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [savedFeedback, setSavedFeedback] = useState(false);

  const [ledger, setLedger] = useState<Record<CurrencyId, number>>({ ...EMPTY_LEDGER });
  const [snapshots, setSnapshots] = useState<Snapshot[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: nextUid('log'), action: 'Initialized Bench', detail: 'Ready to craft talismans.' },
  ]);

  const allMods = useMemo(() => getModifiersByType(talisman.type), [talisman.type]);
  const nonUniqueMods = useMemo(() => allMods.filter((m) => !m.isUnique), [allMods]);

  const targetMatchesCurrent = useMemo(() => {
    if (calcConfig.talismanType !== talisman.type) return false;
    const activeGroups = calcConfig.groups.filter((g) => g.mods.length > 0);
    if (activeGroups.length === 0) return false;
    return evaluateRequirements(talisman.slots, activeGroups);
  }, [calcConfig, talisman]);

  const targetMatchesPending = useMemo(() => {
    if (!pending || calcConfig.talismanType !== talisman.type) return false;
    const activeGroups = calcConfig.groups.filter((g) => g.mods.length > 0);
    if (activeGroups.length === 0) return false;
    return evaluateRequirements(pending.proposedSlots, activeGroups);
  }, [calcConfig, talisman.type, pending]);

  const totalSpentCoins = useMemo(() => {
    return (Object.keys(ledger) as CurrencyId[]).reduce(
      (sum, key) => sum + ledger[key] * marketPrices[key],
      0
    );
  }, [ledger, marketPrices]);

  const addLog = (action: string, detail: string) => {
    setLogs((prev) => [{ id: nextUid('log'), action, detail }, ...prev].slice(0, 40));
  };

  const spendCurrency = (currency: CurrencyId, count = 1) => {
    setLedger((prev) => ({ ...prev, [currency]: prev[currency] + count }));
  };

  const handleCreateNew = (type: TalismanType) => {
    if (pending) {
      setNotice('Choose Keep Current or Use New Roll before creating a new talisman.');
      return;
    }
    const fresh = createNewTalisman(type);
    setTalisman(fresh);
    setFocusPicks(type === calcConfig.talismanType ? calcConfig.focusedModIds : []);
    setBindingMode(false);
    setNotice(null);
    spendCurrency('basicCore', 1);
    addLog('Create Talisman', `Created 1★ ${type === 'combat' ? 'Combat' : 'Skilling'} Talisman (1× Basic Core)`);
  };

  const handleUpgrade = () => {
    if (pending) {
      setNotice('Resolve the pending roll before upgrading.');
      return;
    }
    const res = upgradeTalisman(talisman);
    if (!res) return;
    setTalisman(res.next);
    setNotice(null);
    spendCurrency(res.costCurrency, res.costCount);
    const addedSlot = res.next.slots[res.next.slots.length - 1];
    const modDef = MODIFIER_MAP[addedSlot.modId];
    addLog(
      `Upgrade to ${res.next.slots.length}★`,
      `Added G${addedSlot.grade} ${modDef ? formatModDisplayName(modDef) : addedSlot.modId}`
    );
  };

  const handleUseOrb = (orbId: OrbId) => {
    setNotice(null);
    if (pending) {
      setNotice('Choose Keep Current or Use New Roll before applying another orb.');
      return;
    }

    if (orbId === 'binding') {
      setBindingMode((v) => !v);
      return;
    }

    setBindingMode(false);

    const outcome = rollOrbOnTalisman(talisman, orbId, focusPicks);
    if (outcome.error) {
      setNotice(outcome.error);
      return;
    }

    spendCurrency(orbId, 1);

    if (autoAccept) {
      setTalisman((prev) => ({ ...prev, slots: outcome.proposedSlots }));
      addLog(CURRENCY_LABELS[orbId], `${outcome.summary} (auto-accepted)`);
    } else {
      setPending({
        orbId,
        proposedSlots: outcome.proposedSlots,
        summary: outcome.summary,
      });
    }
  };

  const handleResolvePending = (acceptNew: boolean) => {
    if (!pending) return;
    if (acceptNew) {
      setTalisman((prev) => ({ ...prev, slots: pending.proposedSlots }));
      addLog(CURRENCY_LABELS[pending.orbId], `${pending.summary} — Used New Roll`);
    } else {
      addLog(CURRENCY_LABELS[pending.orbId], `${pending.summary} — Kept Current`);
    }
    setPending(null);
    setNotice(null);
  };

  const handleToggleLockSlot = (slotId: string) => {
    if (pending) {
      setNotice('Resolve the pending roll first.');
      return;
    }
    const slot = talisman.slots.find((s) => s.id === slotId);
    if (!slot) return;

    if (slot.locked) {
      // Unlocking is free!
      setTalisman((prev) => ({
        ...prev,
        slots: prev.slots.map((s) => (s.id === slotId ? { ...s, locked: false } : s)),
      }));
      addLog('Unlock Modifier', `Unlocked ${MODIFIER_MAP[slot.modId]?.name ?? slot.modId} (free)`);
      setBindingMode(false);
    } else {
      // Locking consumes 1 Binding Orb and replaces any previous lock
      spendCurrency('binding', 1);
      setTalisman((prev) => ({
        ...prev,
        slots: prev.slots.map((s) => ({ ...s, locked: s.id === slotId })),
      }));
      addLog(
        'Binding Orb',
        `Locked G${slot.grade} ${MODIFIER_MAP[slot.modId]?.name ?? slot.modId}`
      );
      setBindingMode(false);
    }
  };

  const handleRunAutoRoll = () => {
    setNotice(null);
    if (pending) {
      setNotice('Resolve the pending roll before running Auto-Roll.');
      return;
    }
    if (calcConfig.talismanType !== talisman.type) {
      setNotice(
        `Calculator targets are set for ${calcConfig.talismanType}, but this talisman is ${talisman.type}. Create a matching talisman or switch type in Calculator.`
      );
      return;
    }
    const result = autoRollUntilTarget(
      talisman,
      autoOrb,
      calcConfig.groups,
      focusPicks,
      autoCap
    );
    if (result.error) {
      setNotice(result.error);
      return;
    }
    if (result.attempts > 0) {
      spendCurrency(autoOrb, result.attempts);
    }
    if (result.hit) {
      setTalisman((prev) => ({ ...prev, slots: result.finalSlots }));
      addLog(
        `Auto-Roll Hit (${CURRENCY_LABELS[autoOrb]})`,
        `Matched target in ${result.attempts.toLocaleString()} orbs (${formatCoins(
          result.attempts * marketPrices[autoOrb]
        )} coins)`
      );
      setNotice(`Target hit in ${result.attempts.toLocaleString()} ${CURRENCY_LABELS[autoOrb]}s!`);
    } else {
      if (autoOrb === 'attunement') {
        setTalisman((prev) => ({ ...prev, slots: result.finalSlots }));
      }
      addLog(
        `Auto-Roll Stopped`,
        `Did not hit target within ${autoCap.toLocaleString()} ${CURRENCY_LABELS[autoOrb]}s`
      );
      setNotice(`Stopped at ${autoCap.toLocaleString()} attempts without matching target.`);
    }
  };

  const handleSaveSnapshot = () => {
    const snap: Snapshot = {
      id: nextUid('snap'),
      label: `Imprint #${snapshots.length + 1} (${talisman.slots.length}★)`,
      talisman: structuredClone(talisman),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setSnapshots((prev) => [snap, ...prev].slice(0, 6));
  };

  const handleRestoreSnapshot = (snap: Snapshot) => {
    setPending(null);
    setBindingMode(false);
    setTalisman(structuredClone(snap.talisman));
    addLog('Restored Imprint', `Loaded ${snap.label}`);
  };

  const handleCopyLink = () => {
    const text = formatTalismanChatLink(talisman, 0);
    navigator.clipboard?.writeText(text);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleSaveVaultClick = () => {
    onSaveToVault(structuredClone({ ...talisman, id: nextUid('vault') }));
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 1800);
  };

  const nextUpgradeInfo =
    talisman.slots.length < 4
      ? CORE_UPGRADE_COSTS[(talisman.slots.length + 1) as 2 | 3 | 4]
      : null;

  const toggleFocusPick = (modId: string) => {
    setFocusPicks((prev) => {
      if (prev.includes(modId)) return prev.filter((id) => id !== modId);
      if (prev.length >= 10) return prev;
      return [...prev, modId];
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-800/90 pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
            Interactive Talisman Simulator
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Test real Milky Way Idle crafting sequences with exact weights, Binding locks, and Keep-or-Take orb decisions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCreateNew('combat')}
            className="whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
          >
            New Combat (1 Core)
          </button>
          <button
            type="button"
            onClick={() => handleCreateNew('skilling')}
            className="whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
          >
            New Skilling (1 Core)
          </button>
          <button
            type="button"
            onClick={handleSaveVaultClick}
            disabled={vaultCount >= 60}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
          >
            {savedFeedback ? <Check className="h-3.5 w-3.5" /> : <Save className="h-3.5 w-3.5" />}
            {savedFeedback ? 'Saved to Vault' : `Save to Vault (${vaultCount}/60)`}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-md border border-amber-500/40 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="ml-4 text-amber-300/80 hover:text-amber-100"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* MAIN BENCH */}
        <div className="space-y-6 xl:col-span-8">
          {/* Active Talisman & Pending Keep/Use Comparison */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="text"
                  aria-label="Talisman name"
                  value={talisman.name}
                  onChange={(e) => setTalisman((prev) => ({ ...prev, name: e.target.value }))}
                  className="rounded border border-transparent bg-transparent text-base font-semibold text-slate-100 hover:border-slate-700 focus:border-amber-500 focus:bg-[#0B0F17] focus:px-2 focus:outline-none"
                />
                <span className="text-xs text-slate-500">·</span>
                <span className="text-xs font-medium text-slate-300 capitalize">
                  {talisman.type}
                </span>
                <span className="text-xs text-slate-500">·</span>
                <TalismanRibbon modCount={talisman.slots.length} />
                {targetMatchesCurrent && !pending && (
                  <span className="text-xs font-semibold text-emerald-400">
                    · Matches Calculator Target
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSaveSnapshot}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-slate-100"
                >
                  <Bookmark className="h-3.5 w-3.5" />
                  Imprint
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-600 hover:text-slate-100"
                >
                  {copiedLink ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedLink ? 'Copied' : 'Chat Link'}
                </button>
              </div>
            </div>

            {/* Side-by-side comparison when an orb roll is pending */}
            <div className={`mt-4 grid gap-4 ${pending ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
              {/* Current Modifiers */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">
                    {pending ? 'Current Modifiers' : 'Active Modifiers'}
                  </span>
                  {bindingMode && (
                    <span className="font-medium text-amber-400">
                      Click a modifier to lock (1 Binding Orb) or unlock (free)
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-800/80 rounded-md border border-slate-800 bg-[#0B0F17]">
                  {talisman.slots.map((slot) => {
                    const def = MODIFIER_MAP[slot.modId];
                    if (!def) return null;
                    return (
                      <div
                        key={slot.id}
                        className={`flex items-center justify-between px-3.5 py-3 transition-colors ${
                          bindingMode ? 'cursor-pointer hover:bg-amber-500/10' : ''
                        }`}
                        onClick={() => {
                          if (bindingMode) handleToggleLockSlot(slot.id);
                        }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-7 font-mono text-xs font-semibold tabular-nums ${GRADE_TEXT_CLASSES[slot.grade]}`}
                          >
                            G{slot.grade}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`truncate text-sm font-medium ${
                                def.isUnique ? 'text-amber-300' : 'text-slate-100'
                              }`}
                            >
                              {formatModDisplayName(def)}
                            </div>
                            {def.description && (
                              <div className="text-[11px] text-slate-500">{def.description}</div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="font-mono text-sm font-medium text-slate-200 tabular-nums">
                            {formatModifierValue(def, slot.grade)}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleLockSlot(slot.id);
                            }}
                            title={
                              slot.locked
                                ? 'Unlock modifier (free)'
                                : 'Lock modifier (consumes 1 Binding Orb)'
                            }
                            className={`rounded p-1.5 transition-colors ${
                              slot.locked
                                ? 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                                : 'text-slate-600 hover:bg-slate-800 hover:text-slate-300'
                            }`}
                          >
                            {slot.locked ? (
                              <Lock className="h-3.5 w-3.5" />
                            ) : (
                              <Unlock className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {pending && (
                  <button
                    type="button"
                    onClick={() => handleResolvePending(false)}
                    className="mt-3 w-full rounded-md border border-slate-700 bg-slate-900 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-slate-800"
                  >
                    Keep Current Modifiers
                  </button>
                )}
              </div>

              {/* Proposed New Roll */}
              {pending && (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-300">
                      New Roll ({CURRENCY_LABELS[pending.orbId]})
                    </span>
                    {targetMatchesPending && (
                      <span className="font-semibold text-emerald-400">Matches Target</span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-800/80 rounded-md border border-amber-500/50 bg-[#0D1422]">
                    {pending.proposedSlots.map((slot, idx) => {
                      const def = MODIFIER_MAP[slot.modId];
                      const prevSlot = talisman.slots[idx];
                      if (!def) return null;
                      const gradeDiff = prevSlot ? slot.grade - prevSlot.grade : 0;
                      const sameMod = prevSlot?.modId === slot.modId;
                      return (
                        <div
                          key={slot.id}
                          className="flex items-center justify-between px-3.5 py-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              className={`w-7 font-mono text-xs font-semibold tabular-nums ${GRADE_TEXT_CLASSES[slot.grade]}`}
                            >
                              G{slot.grade}
                            </span>
                            <div className="min-w-0">
                              <div
                                className={`truncate text-sm font-medium ${
                                  def.isUnique ? 'text-amber-300' : 'text-slate-100'
                                }`}
                              >
                                {formatModDisplayName(def)}
                                {slot.locked && (
                                  <span className="ml-2 text-[11px] text-slate-500">Locked</span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {sameMod && !slot.locked && gradeDiff !== 0 && (
                              <span
                                className={`font-mono text-[11px] font-medium ${
                                  gradeDiff > 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {gradeDiff > 0 ? `+${gradeDiff}` : gradeDiff}
                              </span>
                            )}
                            <span className="font-mono text-sm font-medium text-slate-100 tabular-nums">
                              {formatModifierValue(def, slot.grade)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleResolvePending(true)}
                    className="mt-3 w-full rounded-md bg-amber-500 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400"
                  >
                    Use New Roll
                  </button>
                </div>
              )}
            </div>

            {/* Core Upgrade Strip */}
            {nextUpgradeInfo && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 pt-4">
                <div className="text-xs text-slate-400">
                  Next Core Upgrade:{' '}
                  <span className="font-medium text-slate-200">{nextUpgradeInfo.label}</span> · Cost:{' '}
                  <span className="font-mono text-slate-200 tabular-nums">
                    {nextUpgradeInfo.count}× {CURRENCY_LABELS[nextUpgradeInfo.coreId]}
                  </span>{' '}
                  ({formatCoins(nextUpgradeInfo.count * marketPrices[nextUpgradeInfo.coreId])} coins)
                </div>
                <button
                  type="button"
                  disabled={Boolean(pending)}
                  onClick={handleUpgrade}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-100 transition-colors hover:border-amber-500/60 hover:text-amber-300 disabled:opacity-40"
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  Add Modifier ({talisman.slots.length + 1}★)
                </button>
              </div>
            )}
          </section>

          {/* 7-Orb Crafting Tray */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
              <h2 className="text-sm font-semibold text-slate-100">Crafting Orbs</h2>
              <div className="flex items-center gap-4">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoAccept}
                    onChange={(e) => setAutoAccept(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-700 bg-slate-900 accent-amber-500"
                  />
                  Auto-accept new roll (skip Keep/Take)
                </label>
                <button
                  type="button"
                  onClick={() => setShowFocusPicker((v) => !v)}
                  className="text-xs font-medium text-violet-300 hover:text-violet-200"
                >
                  {showFocusPicker ? 'Hide' : 'Configure'} Focus ({focusPicks.length}/10)
                </button>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ORBS.map((orb) => {
                const isBindingActive = orb.id === 'binding' && bindingMode;
                return (
                  <button
                    key={orb.id}
                    type="button"
                    disabled={Boolean(pending)}
                    onClick={() => handleUseOrb(orb.id)}
                    className={`flex flex-col items-start rounded-md border p-3 text-left transition-colors disabled:opacity-40 ${
                      isBindingActive
                        ? 'border-amber-500 bg-amber-500/15'
                        : 'border-slate-800 bg-[#0B0F17] hover:border-slate-600 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <OrbGlyph orbId={orb.id} size={18} />
                        <span className="text-xs font-semibold text-slate-100 whitespace-nowrap">
                          {orb.name}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatCoins(marketPrices[orb.id])}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11px] leading-relaxed text-slate-400">
                      {orb.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Focus Picker Drawer */}
            {showFocusPicker && (
              <div className="mt-4 border-t border-slate-800/80 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-violet-300">
                    Focus Orb Picks ({focusPicks.length}/10 · 5× weight, non-unique only)
                  </span>
                  <div className="flex items-center gap-3 text-xs">
                    {calcConfig.talismanType === talisman.type && (
                      <button
                        type="button"
                        onClick={() => setFocusPicks(calcConfig.focusedModIds.slice(0, 10))}
                        className="text-amber-400 hover:text-amber-300"
                      >
                        Sync from Calculator
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setFocusPicks([])}
                      className="text-slate-400 hover:text-slate-200"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="mt-3 grid max-h-48 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                  {nonUniqueMods.map((m) => {
                    const picked = focusPicks.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleFocusPick(m.id)}
                        className={`truncate rounded border px-2 py-1 text-left text-[11px] transition-colors ${
                          picked
                            ? 'border-violet-500/70 bg-violet-500/20 text-violet-100'
                            : 'border-slate-800 bg-[#0B0F17] text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Auto-Roll Until Calculator Target */}
            <div className="mt-5 flex flex-col gap-3 border-t border-slate-800/80 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-200">
                  Auto-Roll Until Calculator Target
                </div>
                <div className="text-[11px] text-slate-400">
                  Uses the active target groups configured in the Calculator tab.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Orb for auto-roll"
                  value={autoOrb}
                  onChange={(e) => setAutoOrb(e.target.value as Exclude<OrbId, 'binding'>)}
                  className="rounded border border-slate-700 bg-[#0B0F17] px-2.5 py-1.5 text-xs text-slate-200"
                >
                  <option value="reforging">Reforging Orb</option>
                  <option value="reshaping">Reshaping Orb</option>
                  <option value="focus">Focus Orb</option>
                  <option value="mutation">Mutation Orb</option>
                  <option value="attunement">Attunement Orb</option>
                </select>
                <select
                  aria-label="Maximum attempts"
                  value={autoCap}
                  onChange={(e) => setAutoCap(Number(e.target.value))}
                  className="rounded border border-slate-700 bg-[#0B0F17] px-2 py-1.5 font-mono text-xs text-slate-200"
                >
                  <option value={500}>Max 500</option>
                  <option value={2500}>Max 2,500</option>
                  <option value={10000}>Max 10,000</option>
                  <option value={25000}>Max 25,000</option>
                </select>
                <button
                  type="button"
                  disabled={Boolean(pending)}
                  onClick={handleRunAutoRoll}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-white disabled:opacity-40"
                >
                  <Play className="h-3.5 w-3.5" />
                  Run Auto-Roll
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Cost Ledger, Imprints & Roll History */}
        <div className="space-y-6 xl:col-span-4">
          {/* Session Cost Ledger */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h2 className="text-sm font-semibold text-slate-100">Session Cost Ledger</h2>
              <button
                type="button"
                onClick={() => setLedger({ ...EMPTY_LEDGER })}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-slate-200"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <span className="text-xs text-slate-400">Total Spent</span>
              <span className="font-mono text-xl font-semibold text-amber-400 tabular-nums">
                {formatCoins(totalSpentCoins)} coins
              </span>
            </div>

            <div className="mt-3 divide-y divide-slate-800/60 text-xs">
              {(Object.keys(ledger) as CurrencyId[])
                .filter((k) => ledger[k] > 0)
                .map((k) => (
                  <div key={k} className="flex items-center justify-between py-1.5">
                    <span className="text-slate-300">{CURRENCY_LABELS[k]}</span>
                    <span className="font-mono text-slate-200 tabular-nums">
                      {ledger[k].toLocaleString()}× · {formatCoins(ledger[k] * marketPrices[k])}
                    </span>
                  </div>
                ))}
              {totalSpentCoins === 0 && (
                <p className="py-3 text-xs text-slate-500">
                  No cores or orbs spent yet this session.
                </p>
              )}
            </div>
          </section>

          {/* Imprints / Snapshots */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex items-center justify-between border-b border-slate-800/80 pb-3">
              <h2 className="text-sm font-semibold text-slate-100">Saved Imprints</h2>
              <span className="text-xs text-slate-500">{snapshots.length}/6</span>
            </div>

            {snapshots.length === 0 ? (
              <p className="mt-3 text-xs text-slate-500">
                Click Imprint on the talisman header to checkpoint a roll before risking further orbs.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-800/70">
                {snapshots.map((snap) => (
                  <div key={snap.id} className="flex items-center justify-between py-2.5 text-xs">
                    <div>
                      <div className="font-medium text-slate-200">{snap.label}</div>
                      <div className="text-[11px] text-slate-500">
                        {snap.timestamp} ·{' '}
                        {snap.talisman.slots
                          .map((s) => `G${s.grade} ${MODIFIER_MAP[s.modId]?.name ?? ''}`)
                          .join(', ')
                          .slice(0, 44)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRestoreSnapshot(snap)}
                      className="ml-2 whitespace-nowrap rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-amber-500/60 hover:text-amber-300"
                    >
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Roll History */}
          <section className="rounded-lg border border-slate-800 bg-[#111824] p-5">
            <div className="flex items-center gap-2 border-b border-slate-800/80 pb-3">
              <History className="h-3.5 w-3.5 text-slate-400" />
              <h2 className="text-sm font-semibold text-slate-100">Crafting Log</h2>
            </div>

            <div className="mt-3 max-h-60 divide-y divide-slate-800/60 overflow-y-auto text-xs">
              {logs.map((entry) => (
                <div key={entry.id} className="py-2">
                  <div className="font-medium text-slate-200">{entry.action}</div>
                  <div className="text-[11px] text-slate-400">{entry.detail}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
