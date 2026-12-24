export type TalismanType = 'combat' | 'skilling';

export type Grade = 1 | 2 | 3 | 4 | 5 | 6;

export type OrbId =
  | 'reshaping'
  | 'reforging'
  | 'focus'
  | 'mutation'
  | 'exchange'
  | 'attunement'
  | 'binding';

export type CoreId = 'basicCore' | 'advancedCore' | 'expertCore';

export type CurrencyId = CoreId | OrbId;

export type ModifierCategory =
  | 'Offense'
  | 'Accuracy & Style'
  | 'Defense & Utility'
  | 'Combat Rewards & XP'
  | 'Unique'
  | 'Speed'
  | 'Efficiency'
  | 'Experience'
  | 'Skilling Utility';

export interface ModifierDef {
  id: string;
  name: string;
  type: TalismanType;
  category: ModifierCategory;
  g1Value: number; // signed numeric base value at G1 (e.g. -0.5 for Damage Taken)
  unit: '%' | '';
  weight: number; // 1 for normal, 0.1 for unique
  isUnique: boolean;
  description?: string;
}

export interface TalismanSlot {
  id: string;
  modId: string;
  grade: Grade;
  locked: boolean;
}

export interface Talisman {
  id: string;
  name: string;
  type: TalismanType;
  group: string;
  slots: TalismanSlot[];
}

export interface OrbDef {
  id: OrbId;
  name: string;
  shortName: string;
  maxGrade: Grade | null;
  summary: string;
  detail: string;
  accent: string;
}

export interface BeltDef {
  id: 'talisman_belt' | 'dragon_belt' | 'orions_belt';
  name: string;
  slots: 1 | 2 | 3;
  defaultPower: number;
  note: string;
}

export const GRADE_MULTIPLIERS: Record<Grade, number> = {
  1: 1,
  2: 1.5,
  3: 2,
  4: 2.5,
  5: 3,
  6: 4,
};

export const GRADES: Grade[] = [1, 2, 3, 4, 5, 6];

/**
 * Exact rational grade probabilities from the MWI Game Guide:
 * Each grade is half as likely as the grade below it; grades above maxGrade are omitted.
 */
export const GRADE_CHANCES: Record<'create_upgrade' | 'reshaping' | 'reforging_mutation', Record<Grade, number>> = {
  create_upgrade: {
    1: 4 / 7,
    2: 2 / 7,
    3: 1 / 7,
    4: 0,
    5: 0,
    6: 0,
  },
  reshaping: {
    1: 8 / 15,
    2: 4 / 15,
    3: 2 / 15,
    4: 1 / 15,
    5: 0,
    6: 0,
  },
  reforging_mutation: {
    1: 32 / 63,
    2: 16 / 63,
    3: 8 / 63,
    4: 4 / 63,
    5: 2 / 63,
    6: 1 / 63,
  },
};

export const CORE_UPGRADE_COSTS: Record<1 | 2 | 3 | 4, { coreId: CoreId; count: number; label: string; ribbonName: string; ribbonColor: string }> = {
  1: {
    coreId: 'basicCore',
    count: 1,
    label: 'Create Talisman (1 mod)',
    ribbonName: 'Gray Ribbon',
    ribbonColor: '#94A3B8',
  },
  2: {
    coreId: 'basicCore',
    count: 5,
    label: 'Upgrade to 2 Modifiers',
    ribbonName: 'Green Ribbon',
    ribbonColor: '#22C55E',
  },
  3: {
    coreId: 'advancedCore',
    count: 1,
    label: 'Upgrade to 3 Modifiers',
    ribbonName: 'Blue Ribbon',
    ribbonColor: '#3B82F6',
  },
  4: {
    coreId: 'expertCore',
    count: 1,
    label: 'Upgrade to 4 Modifiers',
    ribbonName: 'Red Ribbon',
    ribbonColor: '#EF4444',
  },
};

export const BELTS: BeltDef[] = [
  {
    id: 'talisman_belt',
    name: 'Talisman Belt',
    slots: 1,
    defaultPower: 10,
    note: 'Tailoring · Unlocks 1 talisman slot',
  },
  {
    id: 'dragon_belt',
    name: 'Dragon Belt',
    slots: 2,
    defaultPower: 25,
    note: 'Tailoring · Unlocks 2 talisman slots',
  },
  {
    id: 'orions_belt',
    name: "Orion's Belt",
    slots: 3,
    defaultPower: 40,
    note: 'Tailoring · Unlocks 3 talisman slots',
  },
];

export const ORBS: OrbDef[] = [
  {
    id: 'reshaping',
    name: 'Reshaping Orb',
    shortName: 'Reshaping',
    maxGrade: 4,
    summary: 'Rerolls all unlocked modifiers up to G4',
    detail: 'Rerolls every unlocked modifier type and grade on a talisman, up to Grade 4.',
    accent: '#38BDF8',
  },
  {
    id: 'reforging',
    name: 'Reforging Orb',
    shortName: 'Reforging',
    maxGrade: 6,
    summary: 'Rerolls all unlocked modifiers up to G6',
    detail: 'Rerolls every unlocked modifier type and grade on a talisman, up to Grade 6.',
    accent: '#F59E0B',
  },
  {
    id: 'focus',
    name: 'Focus Orb',
    shortName: 'Focus',
    maxGrade: null,
    summary: 'Rerolls types (5× weight on up to 10 picks), keeps grades',
    detail:
      'Rerolls the type of every unlocked modifier while keeping existing grades. Up to 10 chosen non-unique modifiers receive 5× weight. Unique modifiers cannot be focused but can still roll.',
    accent: '#A78BFA',
  },
  {
    id: 'mutation',
    name: 'Mutation Orb',
    shortName: 'Mutation',
    maxGrade: 6,
    summary: 'Rerolls exactly 2 random unlocked modifiers up to G6',
    detail: 'Randomly selects 2 unlocked modifiers and rerolls both their type and grade up to Grade 6.',
    accent: '#34D399',
  },
  {
    id: 'exchange',
    name: 'Exchange Orb',
    shortName: 'Exchange',
    maxGrade: null,
    summary: 'Shuffles grades among unlocked modifiers',
    detail: 'Randomly shuffles the grades among a talisman’s unlocked modifiers without changing their types.',
    accent: '#2DD4BF',
  },
  {
    id: 'attunement',
    name: 'Attunement Orb',
    shortName: 'Attunement',
    maxGrade: 6,
    summary: 'Shifts each grade: 65% down, 20% same, 15% up',
    detail:
      'Changes only the grade of each unlocked modifier independently (65% -1, 20% same, 15% +1; clamped to G1–G6). Keep current roll on downgrade.',
    accent: '#FB7185',
  },
  {
    id: 'binding',
    name: 'Binding Orb',
    shortName: 'Binding',
    maxGrade: null,
    summary: 'Locks 1 modifier against all other orbs',
    detail:
      'Locks a single modifier on a talisman so other orbs cannot alter it. Max 1 locked modifier per talisman. Unlocking is free; re-locking consumes another Binding Orb.',
    accent: '#E2E8F0',
  },
];

export const ORB_MAP: Record<OrbId, OrbDef> = ORBS.reduce(
  (acc, orb) => {
    acc[orb.id] = orb;
    return acc;
  },
  {} as Record<OrbId, OrbDef>
);

export const CURRENCY_LABELS: Record<CurrencyId, string> = {
  basicCore: 'Basic Talisman Core',
  advancedCore: 'Advanced Talisman Core',
  expertCore: 'Expert Talisman Core',
  reshaping: 'Reshaping Orb',
  reforging: 'Reforging Orb',
  focus: 'Focus Orb',
  mutation: 'Mutation Orb',
  exchange: 'Exchange Orb',
  attunement: 'Attunement Orb',
  binding: 'Binding Orb',
};

export const CURRENCY_HRIDS: Record<CurrencyId, string> = {
  basicCore: '/items/basic_talisman_core',
  advancedCore: '/items/advanced_talisman_core',
  expertCore: '/items/expert_talisman_core',
  reshaping: '/items/reshaping_orb',
  reforging: '/items/reforging_orb',
  focus: '/items/focus_orb',
  mutation: '/items/mutation_orb',
  exchange: '/items/exchange_orb',
  attunement: '/items/attunement_orb',
  binding: '/items/binding_orb',
};

export const DEFAULT_MARKET_PRICES: Record<CurrencyId, number> = {
  basicCore: 500_000,
  advancedCore: 5_000_000,
  expertCore: 25_000_000,
  reshaping: 1_500_000,
  reforging: 6_000_000,
  focus: 8_000_000,
  mutation: 7_500_000,
  exchange: 4_000_000,
  attunement: 5_000_000,
  binding: 35_000_000,
};

export const COMBAT_MODIFIERS: ModifierDef[] = [
  // Offense
  { id: 'auto_attack_damage', name: 'Auto Attack Damage', type: 'combat', category: 'Offense', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'ability_damage', name: 'Ability Damage', type: 'combat', category: 'Offense', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'attack_speed', name: 'Attack Speed', type: 'combat', category: 'Offense', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'cast_speed', name: 'Cast Speed', type: 'combat', category: 'Offense', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'ability_haste', name: 'Ability Haste', type: 'combat', category: 'Offense', g1Value: 1, unit: '', weight: 1, isUnique: false },
  { id: 'critical_rate', name: 'Critical Rate', type: 'combat', category: 'Offense', g1Value: 0.6, unit: '%', weight: 1, isUnique: false },
  { id: 'critical_damage', name: 'Critical Damage', type: 'combat', category: 'Offense', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'physical_amplify', name: 'Physical Amplify', type: 'combat', category: 'Offense', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'elemental_amplify', name: 'Elemental Amplify', type: 'combat', category: 'Offense', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'healing_amplify', name: 'Healing Amplify', type: 'combat', category: 'Offense', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'armor_penetration', name: 'Armor Penetration', type: 'combat', category: 'Offense', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'elemental_penetration', name: 'Elemental Penetration', type: 'combat', category: 'Offense', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'thorns', name: 'Thorns', type: 'combat', category: 'Offense', g1Value: 0.5, unit: '%', weight: 1, isUnique: false },

  // Accuracy & Style
  { id: 'melee_accuracy', name: 'Melee Accuracy', type: 'combat', category: 'Accuracy & Style', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'ranged_accuracy', name: 'Ranged Accuracy', type: 'combat', category: 'Accuracy & Style', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'magic_accuracy', name: 'Magic Accuracy', type: 'combat', category: 'Accuracy & Style', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'melee_damage', name: 'Melee Damage', type: 'combat', category: 'Accuracy & Style', g1Value: 3, unit: '%', weight: 1, isUnique: false },
  { id: 'ranged_damage', name: 'Ranged Damage', type: 'combat', category: 'Accuracy & Style', g1Value: 3, unit: '%', weight: 1, isUnique: false },
  { id: 'magic_damage', name: 'Magic Damage', type: 'combat', category: 'Accuracy & Style', g1Value: 3, unit: '%', weight: 1, isUnique: false },
  { id: 'defensive_damage', name: 'Defensive Damage', type: 'combat', category: 'Accuracy & Style', g1Value: 3, unit: '%', weight: 1, isUnique: false },

  // Defense & Utility
  { id: 'max_hitpoints', name: 'Max Hitpoints', type: 'combat', category: 'Defense & Utility', g1Value: 20, unit: '', weight: 1, isUnique: false },
  { id: 'max_manapoints', name: 'Max Manapoints', type: 'combat', category: 'Defense & Utility', g1Value: 20, unit: '', weight: 1, isUnique: false },
  { id: 'melee_evasion', name: 'Melee Evasion', type: 'combat', category: 'Defense & Utility', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'ranged_evasion', name: 'Ranged Evasion', type: 'combat', category: 'Defense & Utility', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'magic_evasion', name: 'Magic Evasion', type: 'combat', category: 'Defense & Utility', g1Value: 8, unit: '%', weight: 1, isUnique: false },
  { id: 'armor', name: 'Armor', type: 'combat', category: 'Defense & Utility', g1Value: 3, unit: '', weight: 1, isUnique: false },
  { id: 'elemental_resistance', name: 'Elemental Resistance', type: 'combat', category: 'Defense & Utility', g1Value: 3, unit: '', weight: 1, isUnique: false },
  { id: 'damage_taken', name: 'Damage Taken', type: 'combat', category: 'Defense & Utility', g1Value: -0.5, unit: '%', weight: 1, isUnique: false },
  { id: 'tenacity', name: 'Tenacity', type: 'combat', category: 'Defense & Utility', g1Value: 6, unit: '', weight: 1, isUnique: false },
  { id: 'threat', name: 'Threat', type: 'combat', category: 'Defense & Utility', g1Value: 4, unit: '', weight: 1, isUnique: false },
  { id: 'hp_regen', name: 'HP Regen', type: 'combat', category: 'Defense & Utility', g1Value: 0.03, unit: '%', weight: 1, isUnique: false },
  { id: 'mp_regen', name: 'MP Regen', type: 'combat', category: 'Defense & Utility', g1Value: 0.03, unit: '%', weight: 1, isUnique: false },

  // Combat Rewards & XP
  { id: 'combat_drop_rate', name: 'Combat Drop Rate', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'combat_rare_find', name: 'Combat Rare Find', type: 'combat', category: 'Combat Rewards & XP', g1Value: 3, unit: '%', weight: 1, isUnique: false },
  { id: 'combat_experience', name: 'Combat Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'stamina_experience', name: 'Stamina Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'intelligence_experience', name: 'Intelligence Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'attack_experience', name: 'Attack Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'defense_experience', name: 'Defense Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'melee_experience', name: 'Melee Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'ranged_experience', name: 'Ranged Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },
  { id: 'magic_experience', name: 'Magic Experience', type: 'combat', category: 'Combat Rewards & XP', g1Value: 1.5, unit: '%', weight: 1, isUnique: false },

  // Unique Combat Modifiers (6)
  {
    id: 'unique_smite',
    name: 'Smite',
    type: 'combat',
    category: 'Unique',
    g1Value: 2,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: 'Deals more damage proportional to enemy max HP, up to 2%–8% against enemies with 10,000 or more max HP.',
  },
  {
    id: 'unique_overkill',
    name: 'Overkill',
    type: 'combat',
    category: 'Unique',
    g1Value: 10,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description:
      'On a killing blow, stores 10%–40% of the excess damage and adds it as true damage to the first target of your next successful direct attack.',
  },
  {
    id: 'unique_echo',
    name: 'Echo',
    type: 'combat',
    category: 'Unique',
    g1Value: 3,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: "On ability cast, 3%–12% chance to repeat the ability's damage or healing at half strength.",
  },
  {
    id: 'unique_shatter',
    name: 'Shatter',
    type: 'combat',
    category: 'Unique',
    g1Value: 4,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: 'Critical hits gain 4%–16% armor and resistance penetration.',
  },
  {
    id: 'unique_fortify',
    name: 'Fortify',
    type: 'combat',
    category: 'Unique',
    g1Value: 1,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: 'When attacked by enemy, gain 1%–4% armor and resistances for 5s, stacking up to 3 times.',
  },
  {
    id: 'unique_consistency',
    name: 'Consistency',
    type: 'combat',
    category: 'Unique',
    g1Value: 3,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: 'Auto attacks roll at least 3%–12% of their maximum damage.',
  },
];

export const SKILLING_MODIFIERS: ModifierDef[] = [
  // Speed (11)
  { id: 'skilling_speed', name: 'Skilling Speed', type: 'skilling', category: 'Speed', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'milking_speed', name: 'Milking Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'foraging_speed', name: 'Foraging Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'woodcutting_speed', name: 'Woodcutting Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cheesesmithing_speed', name: 'Cheesesmithing Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'crafting_speed', name: 'Crafting Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'tailoring_speed', name: 'Tailoring Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cooking_speed', name: 'Cooking Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'brewing_speed', name: 'Brewing Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'alchemy_speed', name: 'Alchemy Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'enhancing_speed', name: 'Enhancing Speed', type: 'skilling', category: 'Speed', g1Value: 2, unit: '%', weight: 1, isUnique: false },

  // Efficiency (10 - note Enhancing does not have an Efficiency modifier)
  { id: 'skilling_efficiency', name: 'Skilling Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'milking_efficiency', name: 'Milking Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'foraging_efficiency', name: 'Foraging Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'woodcutting_efficiency', name: 'Woodcutting Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cheesesmithing_efficiency', name: 'Cheesesmithing Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'crafting_efficiency', name: 'Crafting Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'tailoring_efficiency', name: 'Tailoring Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cooking_efficiency', name: 'Cooking Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'brewing_efficiency', name: 'Brewing Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'alchemy_efficiency', name: 'Alchemy Efficiency', type: 'skilling', category: 'Efficiency', g1Value: 2, unit: '%', weight: 1, isUnique: false },

  // Experience (11)
  { id: 'skilling_experience', name: 'Skilling Experience', type: 'skilling', category: 'Experience', g1Value: 1, unit: '%', weight: 1, isUnique: false },
  { id: 'milking_experience', name: 'Milking Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'foraging_experience', name: 'Foraging Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'woodcutting_experience', name: 'Woodcutting Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cheesesmithing_experience', name: 'Cheesesmithing Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'crafting_experience', name: 'Crafting Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'tailoring_experience', name: 'Tailoring Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'cooking_experience', name: 'Cooking Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'brewing_experience', name: 'Brewing Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'alchemy_experience', name: 'Alchemy Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },
  { id: 'enhancing_experience', name: 'Enhancing Experience', type: 'skilling', category: 'Experience', g1Value: 2, unit: '%', weight: 1, isUnique: false },

  // Skilling Utility (3)
  { id: 'skilling_rare_find', name: 'Skilling Rare Find', type: 'skilling', category: 'Skilling Utility', g1Value: 3, unit: '%', weight: 1, isUnique: false },
  { id: 'skilling_essence_find', name: 'Skilling Essence Find', type: 'skilling', category: 'Skilling Utility', g1Value: 5, unit: '%', weight: 1, isUnique: false },
  { id: 'skilling_challenge_success', name: 'Skilling Challenge Success', type: 'skilling', category: 'Skilling Utility', g1Value: 1, unit: '%', weight: 1, isUnique: false },

  // Unique Skilling Modifiers (5)
  {
    id: 'unique_abundance',
    name: 'Abundance',
    type: 'skilling',
    category: 'Unique',
    g1Value: 1,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: '1%–4% chance to triple the resources gathered by an action.',
  },
  {
    id: 'unique_prosperity',
    name: 'Prosperity',
    type: 'skilling',
    category: 'Unique',
    g1Value: 3,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description:
      '3%–12% chance to also receive coins equal to the vendor value of the items produced by an action (Cheesesmithing, Crafting, and Tailoring only).',
  },
  {
    id: 'unique_invigoration',
    name: 'Invigoration',
    type: 'skilling',
    category: 'Unique',
    g1Value: 3,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: '3%–12% chance to double the effects of active drinks for a cooking or brewing action.',
  },
  {
    id: 'unique_conservation',
    name: 'Conservation',
    type: 'skilling',
    category: 'Unique',
    g1Value: 2,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: "2%–8% chance to keep a catalyst or protection item that would be consumed (excludes Philosopher's Mirror).",
  },
  {
    id: 'unique_epiphany',
    name: 'Epiphany',
    type: 'skilling',
    category: 'Unique',
    g1Value: 1,
    unit: '%',
    weight: 0.1,
    isUnique: true,
    description: 'Gain 1%–4% chance to receive double XP on skilling actions.',
  },
];

export const ALL_MODIFIERS: ModifierDef[] = [...COMBAT_MODIFIERS, ...SKILLING_MODIFIERS];

export const MODIFIER_MAP: Record<string, ModifierDef> = ALL_MODIFIERS.reduce(
  (acc, mod) => {
    acc[mod.id] = mod;
    return acc;
  },
  {} as Record<string, ModifierDef>
);

export function getModifiersByType(type: TalismanType): ModifierDef[] {
  return type === 'combat' ? COMBAT_MODIFIERS : SKILLING_MODIFIERS;
}

export function getTotalWeight(type: TalismanType): number {
  return type === 'combat' ? 42.6 : 35.5;
}

export function getModifierValue(mod: ModifierDef, grade: Grade, talismanPowerPct = 0): number {
  const base = mod.g1Value * GRADE_MULTIPLIERS[grade];
  return base * (1 + talismanPowerPct / 100);
}

export function formatModifierValue(mod: ModifierDef, grade: Grade, talismanPowerPct = 0): string {
  const val = getModifierValue(mod, grade, talismanPowerPct);
  const abs = Math.abs(val);
  const sign = val < 0 ? '-' : '+';
  let formatted: string;
  if (Math.abs(abs - Math.round(abs)) < 1e-6) {
    formatted = Math.round(abs).toString();
  } else if (Math.abs(abs * 10 - Math.round(abs * 10)) < 1e-6) {
    formatted = abs.toFixed(1);
  } else if (Math.abs(abs * 100 - Math.round(abs * 100)) < 1e-6) {
    formatted = abs.toFixed(2);
  } else {
    formatted = abs.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
  }
  return `${sign}${formatted}${mod.unit}`;
}

export function formatModDisplayName(mod: ModifierDef): string {
  return mod.isUnique ? `✦ ${mod.name}` : mod.name;
}

export function formatCoins(value: number): string {
  if (!Number.isFinite(value)) return '∞';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) return `${(value / 1_000_000_000_000).toFixed(2)}T`;
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return Math.round(value).toLocaleString();
}

export function formatProbability(p: number): string {
  if (p <= 0) return '0%';
  if (p >= 1) return '100%';
  const pct = p * 100;
  if (pct >= 10) return `${pct.toFixed(2)}%`;
  if (pct >= 1) return `${pct.toFixed(3)}%`;
  if (pct >= 0.01) return `${pct.toFixed(4)}%`;
  if (pct >= 0.0001) return `${pct.toFixed(5)}%`;
  return `${pct.toExponential(2)}%`;
}

export function formatAttempts(n: number): string {
  if (!Number.isFinite(n)) return 'Impossible';
  if (n < 10) return n.toFixed(2);
  if (n < 100) return n.toFixed(1);
  if (n < 1_000_000) return Math.round(n).toLocaleString();
  if (n < 1_000_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  return `${(n / 1_000_000_000).toFixed(2)}B`;
}

export const GRADE_TEXT_CLASSES: Record<Grade, string> = {
  1: 'text-slate-400',
  2: 'text-emerald-400',
  3: 'text-sky-400',
  4: 'text-indigo-400',
  5: 'text-amber-400',
  6: 'text-rose-400',
};
