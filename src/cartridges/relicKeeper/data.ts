import type { TileKind } from './sprites';

export type BossAbility = 'none' | 'petrify' | 'curse' | 'vault_crush' | 'blight_surge';

export interface EnemyTemplate {
  id: string;
  name: string;
  spriteKey: string;
  baseHp: number;
  baseAtk: number;
  attackTurns: number;
  xpReward: number;
  goldReward: number;
  shardReward: number;
  weakness: TileKind;
  weaknessLabel: string;
  ability: BossAbility;
  traitDesc: string;
  isBoss?: boolean;
}

export const ENEMY_ROSTER: EnemyTemplate[] = [
  {
    id: 'slime',
    name: 'MIRE SLIME',
    spriteKey: 'slime',
    baseHp: 28,
    baseAtk: 5,
    attackTurns: 3,
    xpReward: 18,
    goldReward: 14,
    shardReward: 2,
    weakness: 0,
    weaknessLabel: 'BLADE +35%',
    ability: 'none',
    traitDesc: 'OOZING VAULT PEST',
  },
  {
    id: 'wraith',
    name: 'DUST WRAITH',
    spriteKey: 'wraith',
    baseHp: 38,
    baseAtk: 7,
    attackTurns: 3,
    xpReward: 26,
    goldReward: 20,
    shardReward: 3,
    weakness: 4,
    weaknessLabel: 'TOME +40%',
    ability: 'curse',
    traitDesc: 'WHISPERS BOARD CURSES',
  },
  {
    id: 'golem',
    name: 'STONE GOLEM',
    spriteKey: 'golem',
    baseHp: 52,
    baseAtk: 9,
    attackTurns: 4,
    xpReward: 36,
    goldReward: 28,
    shardReward: 4,
    weakness: 0,
    weaknessLabel: 'BLADE +35%',
    ability: 'petrify',
    traitDesc: 'LOCKS TILES IN STONE',
  },
  {
    id: 'mimic',
    name: 'CRYPT MIMIC',
    spriteKey: 'mimic',
    baseHp: 62,
    baseAtk: 11,
    attackTurns: 3,
    xpReward: 46,
    goldReward: 42,
    shardReward: 5,
    weakness: 3,
    weaknessLabel: 'RELIC +40%',
    ability: 'curse',
    traitDesc: 'GREEDY CURSED CHEST',
  },
  {
    id: 'gargoyle',
    name: 'IRON GARGOYLE',
    spriteKey: 'gargoyle',
    baseHp: 78,
    baseAtk: 13,
    attackTurns: 3,
    xpReward: 58,
    goldReward: 50,
    shardReward: 6,
    weakness: 0,
    weaknessLabel: 'BLADE +35%',
    ability: 'petrify',
    traitDesc: 'STONE-WINGED SENTRY',
  },
  {
    id: 'knight',
    name: 'CINDER KNIGHT',
    spriteKey: 'knight',
    baseHp: 96,
    baseAtk: 15,
    attackTurns: 3,
    xpReward: 74,
    goldReward: 64,
    shardReward: 8,
    weakness: 4,
    weaknessLabel: 'TOME +40%',
    ability: 'curse',
    traitDesc: 'HEAVY ARMORED DUELIST',
  },
  {
    id: 'sentinel',
    name: 'ANCIENT SENTINEL',
    spriteKey: 'sentinel',
    baseHp: 118,
    baseAtk: 17,
    attackTurns: 3,
    xpReward: 95,
    goldReward: 82,
    shardReward: 10,
    weakness: 3,
    weaknessLabel: 'RELIC +40%',
    ability: 'petrify',
    traitDesc: 'RELIC VAULT GUARDIAN',
  },
];

// Named Boss Encounters appearing on every 5th floor (Floor 5, 10, 15, ...)
export const BOSS_ROSTER: EnemyTemplate[] = [
  {
    id: 'boss-malakor',
    name: 'WARDEN MALAKOR',
    spriteKey: 'boss_malakor',
    baseHp: 98,
    baseAtk: 13,
    attackTurns: 3,
    xpReward: 95,
    goldReward: 85,
    shardReward: 10,
    weakness: 0,
    weaknessLabel: 'BLADE +35%',
    ability: 'petrify',
    traitDesc: 'PETRIFY: STONE-LOCKS 2',
    isBoss: true,
  },
  {
    id: 'boss-curator',
    name: 'THE ASH CURATOR',
    spriteKey: 'boss_curator',
    baseHp: 145,
    baseAtk: 16,
    attackTurns: 3,
    xpReward: 140,
    goldReward: 120,
    shardReward: 14,
    weakness: 4,
    weaknessLabel: 'TOME +40%',
    ability: 'curse',
    traitDesc: 'HEX SEAL: CURSES 2',
    isBoss: true,
  },
  {
    id: 'boss-sovereign',
    name: 'OBSIDIAN KING',
    spriteKey: 'boss_sovereign',
    baseHp: 195,
    baseAtk: 20,
    attackTurns: 3,
    xpReward: 210,
    goldReward: 170,
    shardReward: 18,
    weakness: 3,
    weaknessLabel: 'RELIC +40%',
    ability: 'vault_crush',
    traitDesc: 'CRUSH: STONE + CURSE',
    isBoss: true,
  },
];

export type GearSlot = 'weapon' | 'armor' | 'talisman';

export interface GearItem {
  id: string;
  slot: GearSlot;
  name: string;
  atkBonus: number;
  defBonus: number;
  hpBonus: number;
  goldCost: number;
  shardCost: number;
  desc: string;
}

export const GEAR_CATALOG: GearItem[] = [
  // Weapons
  {
    id: 'w-trowel',
    slot: 'weapon',
    name: 'IRON TROWEL',
    atkBonus: 1,
    defBonus: 0,
    hpBonus: 0,
    goldCost: 0,
    shardCost: 0,
    desc: 'STARTER DIGGING BLADE',
  },
  {
    id: 'w-blade',
    slot: 'weapon',
    name: 'RUNIC BLADE',
    atkBonus: 4,
    defBonus: 0,
    hpBonus: 0,
    goldCost: 35,
    shardCost: 3,
    desc: 'ETCHED WITH ANVIL RUNES',
  },
  {
    id: 'w-hammer',
    slot: 'weapon',
    name: 'OBSIDIAN MAUL',
    atkBonus: 8,
    defBonus: 1,
    hpBonus: 0,
    goldCost: 85,
    shardCost: 8,
    desc: 'CRUSHES STONE & WARD',
  },
  {
    id: 'w-scepter',
    slot: 'weapon',
    name: 'ALTAR GLAIVE',
    atkBonus: 14,
    defBonus: 2,
    hpBonus: 6,
    goldCost: 170,
    shardCost: 15,
    desc: 'RELIC KEEPER MASTERWORK',
  },

  // Armor
  {
    id: 'a-cloak',
    slot: 'armor',
    name: 'LINEN CLOAK',
    atkBonus: 0,
    defBonus: 1,
    hpBonus: 4,
    goldCost: 0,
    shardCost: 0,
    desc: 'DUSTY ARCHIVIST MANTLE',
  },
  {
    id: 'a-vest',
    slot: 'armor',
    name: 'SCALE VEST',
    atkBonus: 0,
    defBonus: 3,
    hpBonus: 12,
    goldCost: 40,
    shardCost: 3,
    desc: 'LINKED BRONZE PLATES',
  },
  {
    id: 'a-plate',
    slot: 'armor',
    name: 'AEGIS PLATE',
    atkBonus: 1,
    defBonus: 6,
    hpBonus: 22,
    goldCost: 95,
    shardCost: 9,
    desc: 'FORGED IN DEEP VAULTS',
  },
  {
    id: 'a-warden',
    slot: 'armor',
    name: 'WARDEN MAIL',
    atkBonus: 2,
    defBonus: 10,
    hpBonus: 36,
    goldCost: 180,
    shardCost: 16,
    desc: 'UNYIELDING SANCTUM ARMOR',
  },

  // Talismans
  {
    id: 't-lens',
    slot: 'talisman',
    name: 'AMBER LENS',
    atkBonus: 1,
    defBonus: 0,
    hpBonus: 4,
    goldCost: 0,
    shardCost: 0,
    desc: 'SPOTS BURIED SHARDS',
  },
  {
    id: 't-compass',
    slot: 'talisman',
    name: 'BRASS COMPASS',
    atkBonus: 2,
    defBonus: 2,
    hpBonus: 8,
    goldCost: 45,
    shardCost: 4,
    desc: 'GUIDES DEEP EXPEDITIONS',
  },
  {
    id: 't-sigil',
    slot: 'talisman',
    name: 'ANVIL SIGIL',
    atkBonus: 5,
    defBonus: 4,
    hpBonus: 14,
    goldCost: 110,
    shardCost: 10,
    desc: 'RESONATES WITH COMBOS',
  },
  {
    id: 't-heart',
    slot: 'talisman',
    name: 'HEART OF ALTAR',
    atkBonus: 9,
    defBonus: 6,
    hpBonus: 26,
    goldCost: 210,
    shardCost: 20,
    desc: 'APEX CURATOR RELIC',
  },
];

export interface RoomCollectible {
  id: string;
  name: string;
  spriteKey: string;
  x: number;
  y: number;
  shardCost: number;
  bonusLabel: string;
  atkBonus: number;
  defBonus: number;
  hpBonus: number;
  lore: string;
}

export const CURATOR_COLLECTIBLES: RoomCollectible[] = [
  {
    id: 'anvil',
    name: 'STONE ANVIL',
    spriteKey: 'anvil',
    x: 112,
    y: 78,
    shardCost: 0,
    bonusLabel: '+1 ATK',
    atkBonus: 1,
    defBonus: 0,
    hpBonus: 0,
    lore: 'FOUNDATION OF THE ARCHIVE.',
  },
  {
    id: 'altar',
    name: 'SUN ALTAR',
    spriteKey: 'altar',
    x: 112,
    y: 44,
    shardCost: 3,
    bonusLabel: '+6 MAX HP',
    atkBonus: 0,
    defBonus: 0,
    hpBonus: 6,
    lore: 'WARMS THE SANCTUM FLOOR.',
  },
  {
    id: 'lantern',
    name: 'CRYSTAL LANTERN',
    spriteKey: 'lantern',
    x: 42,
    y: 46,
    shardCost: 4,
    bonusLabel: '+1 DEF',
    atkBonus: 0,
    defBonus: 1,
    hpBonus: 2,
    lore: 'BURNS WITHOUT OIL OR WICK.',
  },
  {
    id: 'chalice',
    name: 'GILDED CHALICE',
    spriteKey: 'chalice',
    x: 76,
    y: 52,
    shardCost: 5,
    bonusLabel: '+8 MAX HP',
    atkBonus: 0,
    defBonus: 0,
    hpBonus: 8,
    lore: 'BOOSTS POTION VITALITY.',
  },
  {
    id: 'grimoire',
    name: 'ANCIENT GRIMOIRE',
    spriteKey: 'grimoire',
    x: 148,
    y: 52,
    shardCost: 6,
    bonusLabel: '+2 ATK',
    atkBonus: 2,
    defBonus: 0,
    hpBonus: 0,
    lore: 'INDEX OF FORGOTTEN RUNES.',
  },
  {
    id: 'tapestry',
    name: 'DAWN TAPESTRY',
    spriteKey: 'tapestry',
    x: 184,
    y: 42,
    shardCost: 7,
    bonusLabel: '+2 DEF',
    atkBonus: 0,
    defBonus: 2,
    hpBonus: 4,
    lore: 'WOVEN IN FOUR MONO THREADS.',
  },
  {
    id: 'astrolabe',
    name: 'BRASS ASTROLABE',
    spriteKey: 'astrolabe',
    x: 34,
    y: 80,
    shardCost: 9,
    bonusLabel: '+2 ATK +1 DEF',
    atkBonus: 2,
    defBonus: 1,
    hpBonus: 0,
    lore: 'CHARTS THE DEEPEST VAULTS.',
  },
  {
    id: 'bust',
    name: 'IRON KNIGHT BUST',
    spriteKey: 'bust',
    x: 72,
    y: 82,
    shardCost: 11,
    bonusLabel: '+3 DEF',
    atkBonus: 0,
    defBonus: 3,
    hpBonus: 6,
    lore: 'WATCHES OVER THE CURATOR.',
  },
  {
    id: 'hourglass',
    name: 'OBSIDIAN GLASS',
    spriteKey: 'hourglass',
    x: 154,
    y: 82,
    shardCost: 13,
    bonusLabel: '+3 ATK',
    atkBonus: 3,
    defBonus: 0,
    hpBonus: 4,
    lore: 'SAND FALLS UPWARD AT DUSK.',
  },
  {
    id: 'orrery',
    name: 'CLOCKWORK ORRERY',
    spriteKey: 'orrery',
    x: 192,
    y: 80,
    shardCost: 16,
    bonusLabel: '+3 ATK +2 DEF',
    atkBonus: 3,
    defBonus: 2,
    hpBonus: 6,
    lore: 'TICKS IN 8-BIT HARMONY.',
  },
  {
    id: 'wyrm',
    name: 'FOSSILIZED WYRM',
    spriteKey: 'wyrm',
    x: 56,
    y: 106,
    shardCost: 20,
    bonusLabel: '+4 ATK +12 HP',
    atkBonus: 4,
    defBonus: 1,
    hpBonus: 12,
    lore: 'CARVED FROM VOLCANIC ASH.',
  },
  {
    id: 'crown',
    name: 'CROWN OF ECHOES',
    spriteKey: 'crown',
    x: 170,
    y: 106,
    shardCost: 26,
    bonusLabel: '+5 ATK +4 DEF',
    atkBonus: 5,
    defBonus: 4,
    hpBonus: 18,
    lore: 'APEX CROWN OF POCKET-01.',
  },
];

export interface RelicKeeperSave {
  version: number;
  floor: number;
  bestFloor: number;
  level: number;
  xp: number;
  hp: number;
  gold: number;
  shards: number;
  defeatedCount: number;
  ownedGearIds: string[];
  equipped: {
    weapon: string;
    armor: string;
    talisman: string;
  };
  restoredRelicIds: string[];
  // 8-Realm Narrative Campaign & Act II ("Return the Seals")
  act: 1 | 2;
  currentRealmIndex: number; // 0..7
  realmStage: number; // 0 = Vanguard 1, 1 = Vanguard 2, 2 = Warden / Blight Boss
  claimedRelicIds: string[]; // Act I claimed Wards (0..8)
  returnedRelicIds: string[]; // Act II restored Wards (0..8)
  seenArrivalRealms: string[]; // Act I realm IDs whose arrival cutscene has played
  seenAct2Arrivals: string[]; // Act II realm IDs whose return arrival cutscene has played
  act2Unlocked: boolean;
  trueEndingReached: boolean;
}

export function createDefaultSave(): RelicKeeperSave {
  return {
    version: 2,
    floor: 1,
    bestFloor: 1,
    level: 1,
    xp: 0,
    hp: 40,
    gold: 20,
    shards: 5,
    defeatedCount: 0,
    ownedGearIds: ['w-trowel', 'a-cloak', 't-lens'],
    equipped: {
      weapon: 'w-trowel',
      armor: 'a-cloak',
      talisman: 't-lens',
    },
    restoredRelicIds: ['anvil'],
    act: 1,
    currentRealmIndex: 0,
    realmStage: 0,
    claimedRelicIds: [],
    returnedRelicIds: [],
    seenArrivalRealms: [],
    seenAct2Arrivals: [],
    act2Unlocked: false,
    trueEndingReached: false,
  };
}

/**
 * Returns global world decay level (0 = serene Sunlit world, 8 = Blight Unbound).
 * In Act I: rises 0 -> 8 as the Curator steals each Ward.
 * In Act II: heals 8 -> 0 as each Relic is returned to its shrine!
 */
export function getWorldDecayLevel(save: RelicKeeperSave): number {
  if (save.trueEndingReached) return 0;
  if (save.act === 2 || save.act2Unlocked) {
    return Math.max(0, Math.min(8, 8 - save.returnedRelicIds.length));
  }
  return Math.max(0, Math.min(8, save.claimedRelicIds.length));
}

export function xpForNextLevel(level: number): number {
  return Math.floor(30 + (level - 1) * 24 + Math.pow(level - 1, 1.45) * 10);
}

// Per-relic permanent Curator resolve bonuses (retained in Act II so returning relics feels heroic, not punishing)
const REALM_RELIC_BONUSES: Record<string, { atk: number; def: number; hp: number }> = {
  'relic-seed-dawn': { atk: 2, def: 0, hp: 6 },
  'relic-tide-bell': { atk: 0, def: 2, hp: 6 },
  'relic-gale-compass': { atk: 3, def: 1, hp: 0 },
  'relic-heartwood-crown': { atk: 2, def: 0, hp: 10 },
  'relic-ember-prism': { atk: 4, def: 2, hp: 0 },
  'relic-glacier-lens': { atk: 0, def: 3, hp: 12 },
  'relic-aegis-shard': { atk: 4, def: 4, hp: 6 },
  'relic-final-seal': { atk: 6, def: 2, hp: 16 },
};

export function computePlayerStats(save: RelicKeeperSave): {
  maxHp: number;
  atk: number;
  def: number;
} {
  let maxHp = 32 + (save.level - 1) * 7;
  let atk = 4 + (save.level - 1) * 2;
  let def = 1 + Math.floor((save.level - 1) * 0.8);

  const equippedIds = [save.equipped.weapon, save.equipped.armor, save.equipped.talisman];
  for (const id of equippedIds) {
    const g = GEAR_CATALOG.find((item) => item.id === id);
    if (g) {
      atk += g.atkBonus;
      def += g.defBonus;
      maxHp += g.hpBonus;
    }
  }

  for (const rid of save.restoredRelicIds) {
    const relic = CURATOR_COLLECTIBLES.find((c) => c.id === rid);
    if (relic) {
      atk += relic.atkBonus;
      def += relic.defBonus;
      maxHp += relic.hpBonus;
    }
  }

  for (const cid of save.claimedRelicIds ?? []) {
    const b = REALM_RELIC_BONUSES[cid];
    if (b) {
      atk += b.atk;
      def += b.def;
      maxHp += b.hp;
    }
  }

  return { maxHp, atk, def };
}
