import {
  CurrencyId,
  GRADE_CHANCES,
  Grade,
  MODIFIER_MAP,
  ModifierDef,
  TalismanType,
  getModifiersByType,
} from '../data/talismans';

export type CalcMethod =
  | 'reforging'
  | 'reshaping'
  | 'focus'
  | 'mutation'
  | 'upgrade'
  | 'attunement';

export type GroupMode = 'and' | 'count' | 'not';

export interface TargetModRequirement {
  modId: string;
  minGrade: Grade;
}

export interface TargetGroup {
  id: string;
  label: string;
  mode: GroupMode;
  minCount: number; // used when mode === 'count'
  mods: TargetModRequirement[];
}

export interface CalcConfig {
  talismanType: TalismanType;
  totalSlots: 1 | 2 | 3 | 4;
  method: CalcMethod;
  lockedSlot: { modId: string; grade: Grade } | null;
  /** For Focus Orb: existing grades of the unlocked slots */
  focusSlotGrades: Grade[];
  /** For Focus Orb: up to 10 focused non-unique modifier IDs */
  focusedModIds: string[];
  /** For Mutation Orb: fixed unlocked modifiers that are NOT rerolled (if user already has e.g. 1–2 good mods) */
  mutationKeptModIds: string[];
  /** For Attunement Orb: current unlocked grades -> target grades */
  attunementCurrentGrades: Grade[];
  attunementTargetGrades: Grade[];
  groups: TargetGroup[];
}

export interface ConfidenceEntry {
  confidence: number; // e.g. 0.5, 0.63, 0.8, 0.9, 0.95, 0.99
  label: string;
  attempts: number;
  cost: number;
}

export interface CalcResult {
  probability: number;
  expectedAttempts: number;
  expectedCost: number;
  currencyUsed: CurrencyId;
  computationMode: 'exact' | 'monte_carlo';
  trials?: number;
  confidenceTable: ConfidenceEntry[];
  warnings: string[];
  impossibleReason?: string;
}

export interface MethodComparisonRow {
  method: CalcMethod;
  label: string;
  currencyId: CurrencyId;
  probability: number;
  expectedAttempts: number;
  expectedCost: number;
  note: string;
}

export interface MonteCarloRun {
  trials: number;
  hits: number;
  empiricalProb: number;
  meanAttempts: number;
  medianAttempts: number;
  p90Attempts: number;
  histogram: { label: string; min: number; max: number; count: number; pct: number }[];
}

export interface AttunementAnalysis {
  singleRollExactHitProb: number;
  singleRollImproveProb: number;
  optimalExpectedOrbs: number;
  optimalExpectedCost: number;
  stepBreakdown: { fromGrades: Grade[]; expectedOrbs: number }[];
  alreadyMet: boolean;
}

/**
 * Evaluates whether a concrete set of rolled slots satisfies all target requirement groups.
 */
export function evaluateRequirements(
  slots: { modId: string; grade: Grade }[],
  groups: TargetGroup[]
): boolean {
  if (groups.length === 0) return true;

  for (const group of groups) {
    if (group.mods.length === 0) continue;

    if (group.mode === 'and') {
      for (const req of group.mods) {
        const match = slots.find((s) => s.modId === req.modId && s.grade >= req.minGrade);
        if (!match) return false;
      }
    } else if (group.mode === 'count') {
      let matched = 0;
      for (const req of group.mods) {
        const match = slots.find((s) => s.modId === req.modId && s.grade >= req.minGrade);
        if (match) matched++;
      }
      const needed = Math.min(group.minCount, group.mods.length);
      if (matched < needed) return false;
    } else if (group.mode === 'not') {
      for (const req of group.mods) {
        const match = slots.find((s) => s.modId === req.modId && s.grade >= req.minGrade);
        if (match) return false;
      }
    }
  }
  return true;
}

/**
 * Probability of rolling grade >= minGrade under a given grade distribution.
 */
export function probGradeAtLeast(
  distKey: 'create_upgrade' | 'reshaping' | 'reforging_mutation',
  minGrade: Grade
): number {
  const dist = GRADE_CHANCES[distKey];
  let sum = 0;
  for (let g = minGrade; g <= 6; g++) {
    sum += dist[g as Grade] ?? 0;
  }
  return sum;
}

export function buildConfidenceTable(
  probability: number,
  unitPrice: number
): ConfidenceEntry[] {
  const levels = [
    { confidence: 0.5, label: '50% (Median)' },
    { confidence: 0.6321, label: '63% (Average)' },
    { confidence: 0.8, label: '80%' },
    { confidence: 0.9, label: '90%' },
    { confidence: 0.95, label: '95%' },
    { confidence: 0.99, label: '99%' },
  ];
  return levels.map(({ confidence, label }) => {
    if (probability <= 0) {
      return { confidence, label, attempts: Infinity, cost: Infinity };
    }
    if (probability >= 1) {
      return { confidence, label, attempts: 1, cost: unitPrice };
    }
    const attempts = Math.max(1, Math.ceil(Math.log(1 - confidence) / Math.log(1 - probability)));
    return {
      confidence,
      label,
      attempts,
      cost: attempts * unitPrice,
    };
  });
}

interface PoolBucket {
  kind: 'specific' | 'filler_focused' | 'filler_normal' | 'filler_unique';
  modId?: string;
  weight: number;
  count: number;
}

/**
 * Computes exact probability of satisfying `groups` in a single roll of `unlockedCount` slots
 * without replacement, using equivalence-class bucket collapse for instant exactness.
 * Falls back to 120,000-trial Monte Carlo only if the search tree exceeds 45,000 states.
 */
export function calculateSingleRollProbability(
  config: CalcConfig,
  marketPrices: Record<CurrencyId, number>
): CalcResult {
  const warnings: string[] = [];
  const currencyMap: Record<CalcMethod, CurrencyId> = {
    reforging: 'reforging',
    reshaping: 'reshaping',
    focus: 'focus',
    mutation: 'mutation',
    upgrade:
      config.totalSlots === 1
        ? 'basicCore'
        : config.totalSlots === 2
          ? 'basicCore'
          : config.totalSlots === 3
            ? 'advancedCore'
            : 'expertCore',
    attunement: 'attunement',
  };
  const currencyUsed = currencyMap[config.method];
  const unitPrice =
    config.method === 'upgrade' && config.totalSlots === 2
      ? marketPrices.basicCore * 5
      : marketPrices[currencyUsed];

  if (config.method === 'attunement') {
    const att = solveAttunementMDP(
      config.attunementCurrentGrades,
      config.attunementTargetGrades,
      marketPrices.attunement
    );
    const p = att.singleRollExactHitProb;
    return {
      probability: p,
      expectedAttempts: att.optimalExpectedOrbs,
      expectedCost: att.optimalExpectedCost,
      currencyUsed: 'attunement',
      computationMode: 'exact',
      confidenceTable: buildConfidenceTable(p, marketPrices.attunement),
      warnings,
    };
  }

  const activeGroups = config.groups.filter((g) => g.mods.length > 0);
  if (activeGroups.length === 0) {
    return {
      probability: 1,
      expectedAttempts: 1,
      expectedCost: unitPrice,
      currencyUsed,
      computationMode: 'exact',
      confidenceTable: buildConfidenceTable(1, unitPrice),
      warnings: ['Add at least one desired modifier to calculate roll odds.'],
    };
  }

  const allMods = getModifiersByType(config.talismanType);

  // Determine fixed slots and number of rolled slots
  const fixedSlots: { modId: string; grade: Grade }[] = [];
  if (config.lockedSlot && config.method !== 'upgrade') {
    fixedSlots.push({ modId: config.lockedSlot.modId, grade: config.lockedSlot.grade });
  }

  let rollCount = config.totalSlots - fixedSlots.length;

  // Validate method constraints
  if (config.method === 'mutation') {
    if (rollCount < 2) {
      return {
        probability: 0,
        expectedAttempts: Infinity,
        expectedCost: Infinity,
        currencyUsed,
        computationMode: 'exact',
        confidenceTable: buildConfidenceTable(0, unitPrice),
        warnings,
        impossibleReason: 'Mutation Orb requires at least 2 unlocked modifiers on the talisman.',
      };
    }
    // Mutation rerolls 2 random unlocked modifiers. If user specified kept mods that survived, add them as fixed.
    // Max kept non-locked slots is rollCount - 2.
    const maxKept = rollCount - 2;
    const validKept = config.mutationKeptModIds
      .filter((id) => !fixedSlots.some((f) => f.modId === id))
      .slice(0, maxKept);
    for (const id of validKept) {
      fixedSlots.push({ modId: id, grade: 6 }); // assume kept mods meet grade or user picked them
    }
    rollCount = 2;
  }

  if (config.method === 'upgrade') {
    // Rolling 1 newly added slot when upgrading from (totalSlots - 1) to totalSlots
    rollCount = 1;
    if (config.lockedSlot) {
      fixedSlots.push({ modId: config.lockedSlot.modId, grade: config.lockedSlot.grade });
    }
  }

  if (rollCount <= 0) {
    const met = evaluateRequirements(fixedSlots, activeGroups);
    return {
      probability: met ? 1 : 0,
      expectedAttempts: met ? 1 : Infinity,
      expectedCost: met ? unitPrice : Infinity,
      currencyUsed,
      computationMode: 'exact',
      confidenceTable: buildConfidenceTable(met ? 1 : 0, unitPrice),
      warnings,
      impossibleReason: met ? undefined : 'No unlocked slots remaining to roll.',
    };
  }

  // Grade distribution key
  const distKey: 'create_upgrade' | 'reshaping' | 'reforging_mutation' | 'fixed_focus' =
    config.method === 'upgrade'
      ? 'create_upgrade'
      : config.method === 'reshaping'
        ? 'reshaping'
        : config.method === 'focus'
          ? 'fixed_focus'
          : 'reforging_mutation';

  const maxAllowedGrade: Grade =
    distKey === 'create_upgrade'
      ? 3
      : distKey === 'reshaping'
        ? 4
        : distKey === 'fixed_focus'
          ? (Math.max(...config.focusSlotGrades.slice(0, rollCount), 1) as Grade)
          : 6;

  // Quick impossibility checks
  for (const g of activeGroups) {
    if (g.mode === 'and') {
      for (const req of g.mods) {
        const alreadyFixed = fixedSlots.find((s) => s.modId === req.modId);
        if (alreadyFixed) {
          if (alreadyFixed.grade < req.minGrade) {
            return {
              probability: 0,
              expectedAttempts: Infinity,
              expectedCost: Infinity,
              currencyUsed,
              computationMode: 'exact',
              confidenceTable: buildConfidenceTable(0, unitPrice),
              warnings,
              impossibleReason: `Locked modifier ${MODIFIER_MAP[req.modId]?.name ?? req.modId} is G${alreadyFixed.grade}, below required G${req.minGrade}.`,
            };
          }
        } else if (req.minGrade > maxAllowedGrade) {
          return {
            probability: 0,
            expectedAttempts: Infinity,
            expectedCost: Infinity,
            currencyUsed,
            computationMode: 'exact',
            confidenceTable: buildConfidenceTable(0, unitPrice),
            warnings,
            impossibleReason: `${MODIFIER_MAP[req.modId]?.name ?? req.modId} requires G${req.minGrade}+, but ${config.method} caps at G${maxAllowedGrade}.`,
          };
        }
      }
    }
  }

  const fixedIds = new Set(fixedSlots.map((s) => s.modId));
  const focusSet = new Set(
    config.method === 'focus'
      ? config.focusedModIds
          .filter((id) => {
            const def = MODIFIER_MAP[id];
            return def && !def.isUnique;
          })
          .slice(0, 10)
      : []
  );

  // Collect all modifier IDs referenced in active groups
  const referencedIds = new Set<string>();
  for (const g of activeGroups) {
    for (const req of g.mods) {
      if (!fixedIds.has(req.modId)) {
        referencedIds.add(req.modId);
      }
    }
  }

  // Build available pool excluding fixed slots
  const availableMods = allMods.filter((m) => !fixedIds.has(m.id));
  const getWeight = (m: ModifierDef): number => {
    if (config.method === 'focus' && focusSet.has(m.id) && !m.isUnique) {
      return m.weight * 5;
    }
    return m.weight;
  };

  // Build collapsed buckets: each referenced mod gets its own bucket; unreferenced mods collapse into up to 3 buckets
  const buckets: PoolBucket[] = [];
  let fillerFocusedCount = 0;
  let fillerNormalCount = 0;
  let fillerUniqueCount = 0;

  for (const m of availableMods) {
    if (referencedIds.has(m.id)) {
      buckets.push({
        kind: 'specific',
        modId: m.id,
        weight: getWeight(m),
        count: 1,
      });
    } else if (m.isUnique) {
      fillerUniqueCount++;
    } else if (config.method === 'focus' && focusSet.has(m.id)) {
      fillerFocusedCount++;
    } else {
      fillerNormalCount++;
    }
  }

  if (fillerFocusedCount > 0) {
    buckets.push({ kind: 'filler_focused', weight: 5, count: fillerFocusedCount });
  }
  if (fillerNormalCount > 0) {
    buckets.push({ kind: 'filler_normal', weight: 1, count: fillerNormalCount });
  }
  if (fillerUniqueCount > 0) {
    buckets.push({ kind: 'filler_unique', weight: 0.1, count: fillerUniqueCount });
  }

  // Estimate tree size: (buckets.length)^rollCount
  const estimatedLeaves = Math.pow(buckets.length, rollCount);

  let probability = 0;
  let computationMode: 'exact' | 'monte_carlo' = 'exact';
  let trials: number | undefined;

  if (estimatedLeaves <= 50_000) {
    // Exact recursive calculation
    const slotGradesForFocus: Grade[] =
      config.method === 'focus'
        ? Array.from({ length: rollCount }, (_, i) => config.focusSlotGrades[i] ?? 1)
        : [];

    const gradeOutcomes =
      distKey === 'fixed_focus'
        ? null
        : ([1, 2, 3, 4, 5, 6] as Grade[])
            .map((g) => ({ grade: g, prob: GRADE_CHANCES[distKey][g] }))
            .filter((x) => x.prob > 0);

    // Precompute per-mod minGrade needed so we only split grades for referenced mods that actually have grade constraints
    const relevantMinGrades = new Map<string, number[]>();
    for (const g of activeGroups) {
      for (const req of g.mods) {
        const list = relevantMinGrades.get(req.modId) ?? [];
        if (!list.includes(req.minGrade)) list.push(req.minGrade);
        relevantMinGrades.set(req.modId, list);
      }
    }

    const totalInitialWeight = buckets.reduce((sum, b) => sum + b.weight * b.count, 0);
    const chosenSlots: { modId: string; grade: Grade }[] = [...fixedSlots];

    const recurse = (slotIdx: number, remainingWeight: number, pathProb: number) => {
      if (pathProb === 0) return;
      if (slotIdx === rollCount) {
        if (evaluateRequirements(chosenSlots, activeGroups)) {
          probability += pathProb;
        }
        return;
      }

      for (let i = 0; i < buckets.length; i++) {
        const b = buckets[i];
        if (b.count <= 0) continue;

        const pickProb = (b.weight * b.count) / remainingWeight;
        b.count -= 1;
        const nextRemainingWeight = remainingWeight - b.weight;

        if (b.kind !== 'specific') {
          // Filler modifier never matches any requirement group
          chosenSlots.push({ modId: `__filler_${slotIdx}`, grade: 1 });
          recurse(slotIdx + 1, nextRemainingWeight, pathProb * pickProb);
          chosenSlots.pop();
        } else {
          const modId = b.modId!;
          if (distKey === 'fixed_focus') {
            chosenSlots.push({ modId, grade: slotGradesForFocus[slotIdx] });
            recurse(slotIdx + 1, nextRemainingWeight, pathProb * pickProb);
            chosenSlots.pop();
          } else {
            // Partition grades into equivalence intervals based on thresholds for this modId
            const thresholds = (relevantMinGrades.get(modId) ?? [1]).sort((a, b) => a - b);
            // If only threshold is 1 (any grade passes), no need to branch on grade at all!
            if (thresholds.length === 1 && thresholds[0] === 1) {
              chosenSlots.push({ modId, grade: 1 });
              recurse(slotIdx + 1, nextRemainingWeight, pathProb * pickProb);
              chosenSlots.pop();
            } else {
              // Group outcomes by whether they pass each threshold
              const bucketsByRepresentative = new Map<string, { grade: Grade; prob: number }>();
              for (const outcome of gradeOutcomes!) {
                const key = thresholds.map((t) => (outcome.grade >= t ? '1' : '0')).join('');
                const existing = bucketsByRepresentative.get(key);
                if (existing) {
                  existing.prob += outcome.prob;
                } else {
                  bucketsByRepresentative.set(key, { grade: outcome.grade, prob: outcome.prob });
                }
              }
              for (const rep of bucketsByRepresentative.values()) {
                chosenSlots.push({ modId, grade: rep.grade });
                recurse(slotIdx + 1, nextRemainingWeight, pathProb * pickProb * rep.prob);
                chosenSlots.pop();
              }
            }
          }
        }

        b.count += 1;
      }
    };

    recurse(0, totalInitialWeight, 1);
  } else {
    // High-precision Monte Carlo fallback for huge combinatorial group setups
    computationMode = 'monte_carlo';
    trials = 150_000;
    let hits = 0;
    const weights = availableMods.map((m) => getWeight(m));
    const slotGradesForFocus: Grade[] =
      config.method === 'focus'
        ? Array.from({ length: rollCount }, (_, i) => config.focusSlotGrades[i] ?? 1)
        : [];

    for (let t = 0; t < trials; t++) {
      const rolled = sampleUnlockedSlots(
        availableMods,
        weights,
        rollCount,
        distKey === 'fixed_focus' ? null : distKey,
        slotGradesForFocus
      );
      if (evaluateRequirements([...fixedSlots, ...rolled], activeGroups)) {
        hits++;
      }
    }
    probability = hits / trials;
  }

  // Guard floating point bounds
  probability = Math.max(0, Math.min(1, probability));
  const expectedAttempts = probability > 0 ? 1 / probability : Infinity;
  const expectedCost = probability > 0 ? expectedAttempts * unitPrice : Infinity;

  return {
    probability,
    expectedAttempts,
    expectedCost,
    currencyUsed,
    computationMode,
    trials,
    confidenceTable: buildConfidenceTable(probability, unitPrice),
    warnings,
    impossibleReason:
      probability === 0
        ? 'No valid roll can satisfy all active modifier and grade constraints.'
        : undefined,
  };
}

function sampleGrade(distKey: 'create_upgrade' | 'reshaping' | 'reforging_mutation'): Grade {
  const r = Math.random();
  const dist = GRADE_CHANCES[distKey];
  let acc = 0;
  for (let g = 1; g <= 6; g++) {
    acc += dist[g as Grade];
    if (r < acc) return g as Grade;
  }
  return 1;
}

function sampleUnlockedSlots(
  availableMods: ModifierDef[],
  weights: number[],
  count: number,
  distKey: 'create_upgrade' | 'reshaping' | 'reforging_mutation' | null,
  fixedGrades: Grade[]
): { modId: string; grade: Grade }[] {
  const usedIndices: number[] = [];
  let totalW = 0;
  for (let i = 0; i < weights.length; i++) totalW += weights[i];

  const result: { modId: string; grade: Grade }[] = [];
  for (let s = 0; s < count; s++) {
    let r = Math.random() * totalW;
    let chosenIdx = -1;
    for (let i = 0; i < availableMods.length; i++) {
      if (usedIndices.includes(i)) continue;
      r -= weights[i];
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    if (chosenIdx === -1) {
      for (let i = availableMods.length - 1; i >= 0; i--) {
        if (!usedIndices.includes(i)) {
          chosenIdx = i;
          break;
        }
      }
    }
    usedIndices.push(chosenIdx);
    totalW -= weights[chosenIdx];
    const grade = distKey ? sampleGrade(distKey) : (fixedGrades[s] ?? 1);
    result.push({ modId: availableMods[chosenIdx].id, grade });
  }
  return result;
}

/**
 * Compares Reforging, Reshaping, Focus (auto-focusing desired non-unique mods), and Mutation side-by-side.
 */
export function compareMethods(
  config: CalcConfig,
  marketPrices: Record<CurrencyId, number>
): MethodComparisonRow[] {
  const rows: MethodComparisonRow[] = [];

  // 1. Reforging Orb
  const reforge = calculateSingleRollProbability({ ...config, method: 'reforging' }, marketPrices);
  rows.push({
    method: 'reforging',
    label: 'Reforging Orb',
    currencyId: 'reforging',
    probability: reforge.probability,
    expectedAttempts: reforge.expectedAttempts,
    expectedCost: reforge.expectedCost,
    note: 'Rerolls all unlocked slots (up to G6)',
  });

  // 2. Reshaping Orb
  const reshape = calculateSingleRollProbability({ ...config, method: 'reshaping' }, marketPrices);
  rows.push({
    method: 'reshaping',
    label: 'Reshaping Orb',
    currencyId: 'reshaping',
    probability: reshape.probability,
    expectedAttempts: reshape.expectedAttempts,
    expectedCost: reshape.expectedCost,
    note: reshape.probability > 0 ? 'Rerolls all unlocked slots (up to G4)' : 'Requires grade > G4',
  });

  // 3. Focus Orb (auto-focused on desired non-unique mods, using configured slot grades)
  const autoFocused: string[] = [];
  for (const g of config.groups) {
    if (g.mode === 'not') continue;
    for (const m of g.mods) {
      const def = MODIFIER_MAP[m.modId];
      if (def && !def.isUnique && !autoFocused.includes(m.modId) && autoFocused.length < 10) {
        autoFocused.push(m.modId);
      }
    }
  }
  const focusIds = config.focusedModIds.length > 0 ? config.focusedModIds : autoFocused;
  const focus = calculateSingleRollProbability(
    { ...config, method: 'focus', focusedModIds: focusIds },
    marketPrices
  );
  rows.push({
    method: 'focus',
    label: `Focus Orb (${focusIds.length} focused)`,
    currencyId: 'focus',
    probability: focus.probability,
    expectedAttempts: focus.expectedAttempts,
    expectedCost: focus.expectedCost,
    note: `Keeps slot grades [${config.focusSlotGrades
      .slice(0, config.totalSlots - (config.lockedSlot ? 1 : 0))
      .map((g) => `G${g}`)
      .join(', ')}]`,
  });

  // 4. Mutation Orb (if >= 2 unlocked slots)
  const unlocked = config.totalSlots - (config.lockedSlot ? 1 : 0);
  if (unlocked >= 2) {
    const mutation = calculateSingleRollProbability({ ...config, method: 'mutation' }, marketPrices);
    rows.push({
      method: 'mutation',
      label: 'Mutation Orb',
      currencyId: 'mutation',
      probability: mutation.probability,
      expectedAttempts: mutation.expectedAttempts,
      expectedCost: mutation.expectedCost,
      note: 'Rerolls 2 unlocked slots (up to G6)',
    });
  }

  return rows;
}

/**
 * Runs a fast geometric-trial Monte Carlo simulation using the exact hit probability p
 * to visualize attempt count distribution (histogram + empirical median / p90).
 */
export function runAttemptDistributionSim(probability: number, trials = 20_000): MonteCarloRun {
  if (probability <= 0) {
    return {
      trials,
      hits: 0,
      empiricalProb: 0,
      meanAttempts: Infinity,
      medianAttempts: Infinity,
      p90Attempts: Infinity,
      histogram: [],
    };
  }
  if (probability >= 1) {
    return {
      trials,
      hits: trials,
      empiricalProb: 1,
      meanAttempts: 1,
      medianAttempts: 1,
      p90Attempts: 1,
      histogram: [{ label: '1', min: 1, max: 1, count: trials, pct: 100 }],
    };
  }

  // Sample exact Geometric(p) variates: ceil(ln(U) / ln(1 - p))
  const samples = new Array<number>(trials);
  const logOneMinusP = Math.log(1 - probability);
  let sum = 0;

  for (let i = 0; i < trials; i++) {
    const u = Math.max(1e-12, Math.random());
    const attempts = Math.max(1, Math.ceil(Math.log(u) / logOneMinusP));
    samples[i] = attempts;
    sum += attempts;
  }

  samples.sort((a, b) => a - b);
  const medianAttempts = samples[Math.floor(trials * 0.5)];
  const p90Attempts = samples[Math.floor(trials * 0.9)];
  const p96 = samples[Math.floor(trials * 0.96)];
  const meanAttempts = sum / trials;

  const bucketCount = 12;
  const maxDisplayed = Math.max(bucketCount, p96);
  const width = Math.max(1, Math.ceil(maxDisplayed / bucketCount));

  const histogram: { label: string; min: number; max: number; count: number; pct: number }[] = [];
  for (let b = 0; b < bucketCount; b++) {
    const min = b * width + 1;
    const max = b === bucketCount - 1 ? Infinity : (b + 1) * width;
    let count = 0;
    for (let i = 0; i < trials; i++) {
      if (samples[i] >= min && samples[i] <= max) count++;
    }
    const label =
      max === Infinity
        ? `${formatShortBucket(min)}+`
        : min === max
          ? formatShortBucket(min)
          : `${formatShortBucket(min)}–${formatShortBucket(max)}`;
    histogram.push({ label, min, max, count, pct: (count / trials) * 100 });
  }

  return {
    trials,
    hits: trials,
    empiricalProb: probability,
    meanAttempts,
    medianAttempts,
    p90Attempts,
    histogram,
  };
}

function formatShortBucket(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

/**
 * Exact Markov Decision Process solver for Attunement Orbs with MWI's
 * "Keep Current vs Use New Roll" optimal stopping strategy!
 *
 * Each unlocked modifier transitions independently:
 *  -1 grade: 0.65 (clamped at G1)
 *   0 grade: 0.20
 *  +1 grade: 0.15 (clamped at G6)
 *
 * Because the player can keep their current grades on any unfavorable roll,
 * the optimal policy satisfies: V(s) = 1 + sum_{s'} P(s->s') * min(V(s), V(s')).
 */
export function solveAttunementMDP(
  currentGrades: Grade[],
  targetGrades: Grade[],
  attunementPrice: number
): AttunementAnalysis {
  const k = Math.max(1, Math.min(4, currentGrades.length));
  const cur = currentGrades.slice(0, k);
  const tgt = Array.from({ length: k }, (_, i) => targetGrades[i] ?? 1);

  const alreadyMet = cur.every((g, i) => g >= tgt[i]);
  if (alreadyMet) {
    return {
      singleRollExactHitProb: 1,
      singleRollImproveProb: 0,
      optimalExpectedOrbs: 0,
      optimalExpectedCost: 0,
      stepBreakdown: [],
      alreadyMet: true,
    };
  }

  // Build transition table for a single grade g in 0..5 (representing G1..G6)
  const singleTransitions: { next: number; prob: number }[][] = [];
  for (let g = 0; g < 6; g++) {
    const map = new Map<number, number>();
    const add = (ng: number, p: number) => map.set(ng, (map.get(ng) ?? 0) + p);
    add(Math.max(0, g - 1), 0.65);
    add(g, 0.2);
    add(Math.min(5, g + 1), 0.15);
    singleTransitions.push(Array.from(map.entries()).map(([next, prob]) => ({ next, prob })));
  }

  const totalStates = Math.pow(6, k);
  const decode = (idx: number): number[] => {
    const arr = new Array<number>(k);
    let rem = idx;
    for (let i = k - 1; i >= 0; i--) {
      arr[i] = rem % 6;
      rem = Math.floor(rem / 6);
    }
    return arr;
  };
  const encode = (arr: number[]): number => {
    let idx = 0;
    for (let i = 0; i < k; i++) idx = idx * 6 + arr[i];
    return idx;
  };

  const isGoal = new Uint8Array(totalStates);
  for (let s = 0; s < totalStates; s++) {
    const arr = decode(s);
    isGoal[s] = arr.every((g, i) => g + 1 >= tgt[i]) ? 1 : 0;
  }

  // Value iteration with optimal keep-or-take Bellman update
  const V = new Float64Array(totalStates);
  for (let s = 0; s < totalStates; s++) {
    V[s] = isGoal[s] ? 0 : 1e6;
  }

  // Precompute neighbor lists for speed (at most 3^4 = 81 transitions per state, <= 1296 states)
  const neighbors: { next: number; prob: number }[][] = new Array(totalStates);
  for (let s = 0; s < totalStates; s++) {
    if (isGoal[s]) {
      neighbors[s] = [];
      continue;
    }
    const arr = decode(s);
    let acc: { idx: number; prob: number }[] = [{ idx: 0, prob: 1 }];
    for (let i = 0; i < k; i++) {
      const nextAcc: { idx: number; prob: number }[] = [];
      for (const item of acc) {
        for (const tr of singleTransitions[arr[i]]) {
          nextAcc.push({ idx: item.idx * 6 + tr.next, prob: item.prob * tr.prob });
        }
      }
      acc = nextAcc;
    }
    neighbors[s] = acc.map((a) => ({ next: a.idx, prob: a.prob }));
  }

  // Run exact Gauss-Seidel policy/value iteration until convergence (< 1e-8)
  for (let iter = 0; iter < 400; iter++) {
    let maxDelta = 0;
    for (let s = 0; s < totalStates; s++) {
      if (isGoal[s]) continue;
      const curV = V[s];
      let improveProb = 0;
      let weightedFuture = 0;
      for (const tr of neighbors[s]) {
        if (V[tr.next] < curV) {
          improveProb += tr.prob;
          weightedFuture += tr.prob * V[tr.next];
        }
      }
      if (improveProb > 0) {
        const newV = (1 + weightedFuture) / improveProb;
        const delta = Math.abs(newV - curV);
        if (delta > maxDelta) maxDelta = delta;
        V[s] = newV;
      }
    }
    if (maxDelta < 1e-8) break;
  }

  const startIdx = encode(cur.map((g) => g - 1));
  const optimalExpectedOrbs = V[startIdx];

  // Compute single-roll hit prob & single-roll strictly-improving prob from startIdx
  let singleRollExactHitProb = 0;
  let singleRollImproveProb = 0;
  for (const tr of neighbors[startIdx]) {
    if (isGoal[tr.next]) singleRollExactHitProb += tr.prob;
    if (V[tr.next] < optimalExpectedOrbs - 1e-9) singleRollImproveProb += tr.prob;
  }

  // Build informative progression checkpoints toward goal
  const stepBreakdown: { fromGrades: Grade[]; expectedOrbs: number }[] = [
    { fromGrades: cur, expectedOrbs: optimalExpectedOrbs },
  ];
  // Add intermediate sample if gap > 1
  const mid = cur.map((g, i) =>
    g < tgt[i] ? (Math.min(tgt[i], g + 1) as Grade) : g
  );
  const midIdx = encode(mid.map((g) => g - 1));
  if (!isGoal[midIdx] && midIdx !== startIdx) {
    stepBreakdown.push({ fromGrades: mid, expectedOrbs: V[midIdx] });
  }

  return {
    singleRollExactHitProb,
    singleRollImproveProb,
    optimalExpectedOrbs,
    optimalExpectedCost: optimalExpectedOrbs * attunementPrice,
    stepBreakdown,
    alreadyMet: false,
  };
}
