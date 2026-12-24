import {
  CurrencyId,
  GRADE_CHANCES,
  Grade,
  MODIFIER_MAP,
  OrbId,
  Talisman,
  TalismanSlot,
  TalismanType,
  getModifiersByType,
} from '../data/talismans';
import { TargetGroup, evaluateRequirements } from './probability';

let idCounter = 1;
export function nextUid(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter.toString(36)}`;
}

function rollGradeFromDist(distKey: 'create_upgrade' | 'reshaping' | 'reforging_mutation'): Grade {
  const r = Math.random();
  const dist = GRADE_CHANCES[distKey];
  let acc = 0;
  for (let g = 1; g <= 6; g++) {
    acc += dist[g as Grade];
    if (r < acc) return g as Grade;
  }
  return 1;
}

function rollModId(
  type: TalismanType,
  excludeIds: Set<string>,
  focusSet?: Set<string>
): string {
  const pool = getModifiersByType(type).filter((m) => !excludeIds.has(m.id));
  if (pool.length === 0) {
    throw new Error('No available modifiers left in pool.');
  }
  let totalWeight = 0;
  const weights = pool.map((m) => {
    const w = focusSet && !m.isUnique && focusSet.has(m.id) ? m.weight * 5 : m.weight;
    totalWeight += w;
    return w;
  });
  let r = Math.random() * totalWeight;
  for (let i = 0; i < pool.length; i++) {
    r -= weights[i];
    if (r <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}

export function createNewTalisman(type: TalismanType, name?: string): Talisman {
  const modId = rollModId(type, new Set());
  const grade = rollGradeFromDist('create_upgrade');
  return {
    id: nextUid('tal'),
    name: name ?? (type === 'combat' ? 'Combat Talisman' : 'Skilling Talisman'),
    type,
    group: type === 'combat' ? 'Combat' : 'Skilling',
    slots: [
      {
        id: nextUid('slot'),
        modId,
        grade,
        locked: false,
      },
    ],
  };
}

export function upgradeTalisman(talisman: Talisman): {
  next: Talisman;
  costCurrency: CurrencyId;
  costCount: number;
} | null {
  if (talisman.slots.length >= 4) return null;
  const exclude = new Set(talisman.slots.map((s) => s.modId));
  const modId = rollModId(talisman.type, exclude);
  const grade = rollGradeFromDist('create_upgrade');
  const nextCount = talisman.slots.length + 1;

  const costCurrency: CurrencyId =
    nextCount === 2 ? 'basicCore' : nextCount === 3 ? 'advancedCore' : 'expertCore';
  const costCount = nextCount === 2 ? 5 : 1;

  return {
    next: {
      ...talisman,
      slots: [
        ...talisman.slots,
        {
          id: nextUid('slot'),
          modId,
          grade,
          locked: false,
        },
      ],
    },
    costCurrency,
    costCount,
  };
}

export interface OrbRollOutcome {
  proposedSlots: TalismanSlot[];
  summary: string;
  error?: string;
}

export function rollOrbOnTalisman(
  talisman: Talisman,
  orbId: Exclude<OrbId, 'binding'>,
  focusedModIds: string[] = []
): OrbRollOutcome {
  const lockedSlots = talisman.slots.filter((s) => s.locked);
  const unlockedIndices = talisman.slots
    .map((s, idx) => (s.locked ? -1 : idx))
    .filter((idx) => idx >= 0);

  if (unlockedIndices.length === 0) {
    return {
      proposedSlots: talisman.slots,
      summary: '',
      error: 'All modifiers are locked. Unlock a modifier before rolling.',
    };
  }

  if (orbId === 'reshaping' || orbId === 'reforging') {
    const distKey = orbId === 'reshaping' ? 'reshaping' : 'reforging_mutation';
    const exclude = new Set(lockedSlots.map((s) => s.modId));
    const nextSlots = talisman.slots.map((slot) => {
      if (slot.locked) return { ...slot };
      const modId = rollModId(talisman.type, exclude);
      exclude.add(modId);
      const grade = rollGradeFromDist(distKey);
      return { ...slot, modId, grade };
    });
    return {
      proposedSlots: nextSlots,
      summary:
        orbId === 'reshaping'
          ? `Reshaped ${unlockedIndices.length} modifier(s) (max G4)`
          : `Reforged ${unlockedIndices.length} modifier(s) (max G6)`,
    };
  }

  if (orbId === 'focus') {
    const focusSet = new Set(
      focusedModIds.filter((id) => MODIFIER_MAP[id] && !MODIFIER_MAP[id].isUnique).slice(0, 10)
    );
    const exclude = new Set(lockedSlots.map((s) => s.modId));
    const nextSlots = talisman.slots.map((slot) => {
      if (slot.locked) return { ...slot };
      const modId = rollModId(talisman.type, exclude, focusSet);
      exclude.add(modId);
      // Focus Orb keeps existing grades!
      return { ...slot, modId, grade: slot.grade };
    });
    return {
      proposedSlots: nextSlots,
      summary: `Focused ${unlockedIndices.length} modifier type(s) with ${focusSet.size} focused pick(s)`,
    };
  }

  if (orbId === 'mutation') {
    if (unlockedIndices.length < 2) {
      return {
        proposedSlots: talisman.slots,
        summary: '',
        error: 'Mutation Orb requires at least 2 unlocked modifiers.',
      };
    }
    // Choose 2 distinct random unlocked indices
    const shuffled = [...unlockedIndices];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const mutatedSet = new Set(shuffled.slice(0, 2));

    // Exclude all non-mutated modifiers so duplicates cannot appear
    const exclude = new Set<string>();
    talisman.slots.forEach((slot, idx) => {
      if (!mutatedSet.has(idx)) exclude.add(slot.modId);
    });

    const nextSlots = talisman.slots.map((slot, idx) => {
      if (!mutatedSet.has(idx)) return { ...slot };
      const modId = rollModId(talisman.type, exclude);
      exclude.add(modId);
      const grade = rollGradeFromDist('reforging_mutation');
      return { ...slot, modId, grade };
    });
    return {
      proposedSlots: nextSlots,
      summary: 'Mutated 2 random unlocked modifiers (max G6)',
    };
  }

  if (orbId === 'exchange') {
    if (unlockedIndices.length < 2) {
      return {
        proposedSlots: talisman.slots,
        summary: '',
        error: 'Exchange Orb requires at least 2 unlocked modifiers.',
      };
    }
    const grades = unlockedIndices.map((idx) => talisman.slots[idx].grade);
    const hasDistinct = new Set(grades).size > 1;
    // Fisher-Yates shuffle
    const shuffled = [...grades];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // If distinct grades exist and shuffle happened to match identity, re-shuffle once for natural feel
    if (hasDistinct && shuffled.every((g, i) => g === grades[i])) {
      const firstDiff = shuffled.findIndex((g) => g !== shuffled[0]);
      if (firstDiff > 0) {
        [shuffled[0], shuffled[firstDiff]] = [shuffled[firstDiff], shuffled[0]];
      }
    }
    const nextSlots = talisman.slots.map((slot) => ({ ...slot }));
    unlockedIndices.forEach((slotIdx, i) => {
      nextSlots[slotIdx].grade = shuffled[i];
    });
    return {
      proposedSlots: nextSlots,
      summary: 'Shuffled grades among unlocked modifiers',
    };
  }

  // Attunement Orb: 65% down 1, 20% stay, 15% up 1, clamped [1, 6]
  let ups = 0;
  let downs = 0;
  const nextSlots = talisman.slots.map((slot) => {
    if (slot.locked) return { ...slot };
    const r = Math.random();
    let nextGrade: Grade = slot.grade;
    if (r < 0.65) {
      nextGrade = Math.max(1, slot.grade - 1) as Grade;
      if (nextGrade < slot.grade) downs++;
    } else if (r < 0.85) {
      nextGrade = slot.grade;
    } else {
      nextGrade = Math.min(6, slot.grade + 1) as Grade;
      if (nextGrade > slot.grade) ups++;
    }
    return { ...slot, grade: nextGrade };
  });

  return {
    proposedSlots: nextSlots,
    summary: `Attuned grades (${ups} up, ${downs} down)`,
  };
}

export interface AutoRollResult {
  hit: boolean;
  attempts: number;
  finalSlots: TalismanSlot[];
  error?: string;
}

/**
 * Fast-forwards rolling a specific orb until the target groups are matched
 * (or maxAttempts cap is reached).
 */
export function autoRollUntilTarget(
  talisman: Talisman,
  orbId: Exclude<OrbId, 'binding'>,
  groups: TargetGroup[],
  focusedModIds: string[],
  maxAttempts = 10_000
): AutoRollResult {
  const activeGroups = groups.filter((g) => g.mods.length > 0);
  if (activeGroups.length === 0) {
    return {
      hit: false,
      attempts: 0,
      finalSlots: talisman.slots,
      error: 'Configure at least one target modifier in the Calculator tab first.',
    };
  }

  let current = talisman;
  for (let i = 1; i <= maxAttempts; i++) {
    const res = rollOrbOnTalisman(current, orbId, focusedModIds);
    if (res.error) {
      return { hit: false, attempts: i - 1, finalSlots: current.slots, error: res.error };
    }
    if (evaluateRequirements(res.proposedSlots, activeGroups)) {
      return { hit: true, attempts: i, finalSlots: res.proposedSlots };
    }
    // For Attunement auto-roll: greedily keep any roll with strictly higher total grade sum on unlocked slots
    if (orbId === 'attunement') {
      const oldSum = current.slots.reduce((s, x) => s + (x.locked ? 0 : x.grade), 0);
      const newSum = res.proposedSlots.reduce((s, x) => s + (x.locked ? 0 : x.grade), 0);
      if (newSum > oldSum) {
        current = { ...current, slots: res.proposedSlots };
      }
    }
  }
  return { hit: false, attempts: maxAttempts, finalSlots: current.slots };
}

/**
 * Generates a MWI-style copyable chat summary for a talisman.
 */
export function formatTalismanChatLink(talisman: Talisman, powerPct = 0): string {
  const stars = '★'.repeat(talisman.slots.length);
  const mods = talisman.slots
    .map((s) => {
      const def = MODIFIER_MAP[s.modId];
      if (!def) return '';
      const prefix = def.isUnique ? '✦ ' : '';
      const val = def.g1Value * [0, 1, 1.5, 2, 2.5, 3, 4][s.grade] * (1 + powerPct / 100);
      const sign = val < 0 ? '-' : '+';
      const abs = Math.abs(val);
      const num = Number.isInteger(abs) ? abs.toString() : abs.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
      return `[G${s.grade} ${prefix}${def.name} ${sign}${num}${def.unit}${s.locked ? ' 🔒' : ''}]`;
    })
    .join(' ');
  return `[${talisman.name} ${stars} (${talisman.type === 'combat' ? 'Combat' : 'Skilling'})] ${mods}`;
}
