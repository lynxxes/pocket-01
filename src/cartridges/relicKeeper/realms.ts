import type { BgmTrackId } from '../../engine/types';
import type { EnemyTemplate } from './data';

export type CutsceneMood =
  | 'REALM'
  | 'HAPPY'
  | 'SURPRISE'
  | 'SUSPENSE'
  | 'SADNESS'
  | 'REVEAL'
  | 'TRIUMPH';

export type VignetteKind =
  | 'landscape-intact'
  | 'landscape-decayed'
  | 'landscape-healing'
  | 'warden'
  | 'blight-boss'
  | 'relic-claim'
  | 'relic-return'
  | 'reveal-blight'
  | 'true-ending';

export type BorderMotif =
  | 'vale'
  | 'coast'
  | 'steppes'
  | 'forest'
  | 'cinder'
  | 'frost'
  | 'wastes'
  | 'hollow';

export interface CutsceneBeat {
  speaker: string;
  lines: string[];
  mood: CutsceneMood;
  vignette: VignetteKind;
  /** Optional screen flash + instant decay/heal flip on entering this beat */
  flash?: 'decay' | 'heal' | 'shock';
  /** Pitch for 2-bit RPG speech blip */
  voicePitch?: number;
}

export interface RealmRelicDef {
  id: string;
  realmId: string;
  realmIndex: number;
  name: string;
  spriteKey: string;
  pedestalX: number;
  pedestalY: number;
  bonusLabel: string;
  atkBonus: number;
  defBonus: number;
  hpBonus: number;
  act1Lore: string;
  act2Lore: string;
}

export interface RealmDefinition {
  index: number; // 0..7
  id: string;
  name: string;
  shortName: string;
  mapX: number;
  mapY: number;
  iconKey: string;
  borderMotif: BorderMotif;
  bgmTrack: BgmTrackId;
  relic: RealmRelicDef;
  /** 2 themed Vanguard encounters before the Warden / Blight Boss */
  vanguards: [EnemyTemplate, EnemyTemplate];
  /** Act I Warden Boss */
  warden: EnemyTemplate;
  /** Act II Blight Manifestation Boss */
  blightBoss: EnemyTemplate;
  /** Act I 3-beat narrative cutscenes */
  act1Arrival: CutsceneBeat[];
  act1WardenIntro: CutsceneBeat[];
  act1Aftermath: CutsceneBeat[];
  /** Act II: Return the Seals 3-beat narrative cutscenes */
  act2Arrival: CutsceneBeat[];
  act2BossIntro: CutsceneBeat[];
  act2Aftermath: CutsceneBeat[];
}

export const WORLD_STATUS_LABELS: string[] = [
  'SERENE',       // 0 decay
  'HUSHED',       // 1 decay
  'STILL WATERS', // 2 decay
  'DEAD WINDS',   // 3 decay
  'ROOT ROT',     // 4 decay
  'ASHFALL',      // 5 decay
  'SKY FRACTURE', // 6 decay
  'COLLAPSING',   // 7 decay
  'BLIGHT UNBOUND', // 8 decay
];

export const REALMS: RealmDefinition[] = [
  // ==========================================================================
  // REALM 1: SUNLIT VALE — Relic: SEED OF DAWN
  // ==========================================================================
  {
    index: 0,
    id: 'sunlit-vale',
    name: 'SUNLIT VALE',
    shortName: 'VALE',
    mapX: 26,
    mapY: 96,
    iconKey: 'icon_vale',
    borderMotif: 'vale',
    bgmTrack: 'realm-1',
    relic: {
      id: 'relic-seed-dawn',
      realmId: 'sunlit-vale',
      realmIndex: 0,
      name: 'SEED OF DAWN',
      spriteKey: 'seed_dawn',
      pedestalX: 24,
      pedestalY: 74,
      bonusLabel: '+2 ATK +6 HP',
      atkBonus: 2,
      defBonus: 0,
      hpBonus: 6,
      act1Lore: 'FIRST WARD OF THE GREEN VALE.',
      act2Lore: 'RETURNED TO THE SUNLIT SHRINE.',
    },
    vanguards: [
      {
        id: 'vale-slime',
        name: 'MEADOW SLIME',
        spriteKey: 'slime',
        baseHp: 24,
        baseAtk: 4,
        attackTurns: 3,
        xpReward: 18,
        goldReward: 16,
        shardReward: 2,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'none',
        traitDesc: 'SUN-WARMED MOSS OOZE',
      },
      {
        id: 'vale-wisp',
        name: 'BRIAR SPRITE',
        spriteKey: 'wraith',
        baseHp: 30,
        baseAtk: 5,
        attackTurns: 3,
        xpReward: 22,
        goldReward: 20,
        shardReward: 2,
        weakness: 4,
        weaknessLabel: 'TOME +40%',
        ability: 'none',
        traitDesc: 'DANCES AROUND THE SHRINE',
      },
    ],
    warden: {
      id: 'warden-vale',
      name: 'BRAMBLE STAG',
      spriteKey: 'warden_stag',
      baseHp: 56,
      baseAtk: 7,
      attackTurns: 3,
      xpReward: 50,
      goldReward: 48,
      shardReward: 5,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'none',
      traitDesc: 'WARDEN OF SUNLIT VALE',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-vale',
      name: 'WITHERED ROOT',
      spriteKey: 'blight_boss',
      baseHp: 270,
      baseAtk: 24,
      attackTurns: 3,
      xpReward: 260,
      goldReward: 240,
      shardReward: 20,
      weakness: 3,
      weaknessLabel: 'RELIC +40%',
      ability: 'blight_surge',
      traitDesc: 'FINAL BLIGHT HEART',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['SUNLIT VALE... GOLDEN FIELDS', 'STRETCHING TO THE HORIZON.', 'MY GRAND EXPEDITION BEGINS!'],
        mood: 'HAPPY',
        vignette: 'landscape-intact',
        voicePitch: 610,
      },
      {
        speaker: 'CURATOR',
        lines: ['THE SEED OF DAWN RESTS HERE,', 'HOARDED BY A WILD BEAST.', 'IT BELONGS IN MY ARCHIVE!'],
        mood: 'REALM',
        vignette: 'landscape-intact',
        voicePitch: 610,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'BRAMBLE STAG',
        lines: ['HALT, GLASS-CARRIER! STEP NO', 'CLOSER TO THE SUNLIT ALTAR.'],
        mood: 'SURPRISE',
        vignette: 'warden',
        voicePitch: 360,
      },
      {
        speaker: 'CURATOR',
        lines: ['A TERRITORIAL MONSTER!', 'STAND ASIDE—THE SEED OF DAWN', 'WILL GLEAM IN MY HALL!'],
        mood: 'SUSPENSE',
        vignette: 'warden',
        voicePitch: 610,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU LIFT THE SEED OF DAWN', 'FROM ITS MOSSY SOCKET...'],
        mood: 'HAPPY',
        vignette: 'relic-claim',
        voicePitch: 520,
      },
      {
        speaker: 'NARRATOR',
        lines: ['A SHARP SNAP ECHOES. THE', 'MEADOW HUSHES; BLOSSOMS', 'BEND UNDER A PALE HAZE.'],
        mood: 'SUSPENSE',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 460,
      },
      {
        speaker: 'CURATOR',
        lines: ['MERELY A PASSING CLOUD.', 'ONE RELIC DOWN, SEVEN TO GO!'],
        mood: 'HAPPY',
        vignette: 'landscape-decayed',
        voicePitch: 610,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['HOME AT LAST... SUNLIT VALE.', 'THE GRASS I ONCE CALLED GOLD', 'IS ONLY GREY STALK AND ASH.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        voicePitch: 560,
      },
      {
        speaker: 'CURATOR',
        lines: ['ONE LAST RELIC IN MY PACK:', 'THE SEED OF DAWN. LET US', 'END WHAT I BEGAN.'],
        mood: 'REALM',
        vignette: 'landscape-decayed',
        voicePitch: 580,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'WITHERED ROOT',
        lines: ['THE LAST SEAL WILL NOT', 'RETURN! THE BLIGHT CLAIMS', 'EVEN THE DAWN ITSELF!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 250,
      },
      {
        speaker: 'CURATOR',
        lines: ['NOT TODAY! TAKE MY GEAR,', 'MY PRIDE—EVERYTHING! THE', 'VALE WILL SEE SUNLIGHT AGAIN!'],
        mood: 'REALM',
        vignette: 'blight-boss',
        voicePitch: 620,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU PRESS THE SEED OF DAWN', 'BACK INTO THE CRACKED ALTAR.'],
        mood: 'TRIUMPH',
        vignette: 'relic-return',
        voicePitch: 540,
      },
      {
        speaker: 'NARRATOR',
        lines: ['GOLDEN LIGHT FLOODS THE SKY!', 'THE EIGHTH WARD LOCKS SHUT.', 'THE BLIGHT VANISHES IN WARMTH.'],
        mood: 'TRIUMPH',
        vignette: 'true-ending',
        flash: 'heal',
        voicePitch: 560,
      },
      {
        speaker: 'CURATOR',
        lines: ['MY ARCHIVE HALL STANDS EMPTY', 'NOW... AND FOR THE FIRST TIME,', 'IT FEELS TRULY WHOLE.'],
        mood: 'TRIUMPH',
        vignette: 'true-ending',
        voicePitch: 600,
      },
    ],
  },

  // ==========================================================================
  // REALM 2: TIDEGLASS COAST — Relic: TIDE BELL
  // ==========================================================================
  {
    index: 1,
    id: 'tideglass-coast',
    name: 'TIDEGLASS COAST',
    shortName: 'COAST',
    mapX: 54,
    mapY: 114,
    iconKey: 'icon_coast',
    borderMotif: 'coast',
    bgmTrack: 'realm-2',
    relic: {
      id: 'relic-tide-bell',
      realmId: 'tideglass-coast',
      realmIndex: 1,
      name: 'TIDE BELL',
      spriteKey: 'tide_bell',
      pedestalX: 56,
      pedestalY: 74,
      bonusLabel: '+2 DEF +6 HP',
      atkBonus: 0,
      defBonus: 2,
      hpBonus: 6,
      act1Lore: 'CHIMES WITH THE OCEAN TIDE.',
      act2Lore: 'WAVES SING ONCE MORE.',
    },
    vanguards: [
      {
        id: 'coast-crab',
        name: 'SHELL GOLEM',
        spriteKey: 'golem',
        baseHp: 34,
        baseAtk: 6,
        attackTurns: 3,
        xpReward: 26,
        goldReward: 24,
        shardReward: 3,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'none',
        traitDesc: 'SALT-CRUSTED RUIN GUARD',
      },
      {
        id: 'coast-mimic',
        name: 'BARNACLE CHEST',
        spriteKey: 'mimic',
        baseHp: 40,
        baseAtk: 7,
        attackTurns: 3,
        xpReward: 30,
        goldReward: 32,
        shardReward: 3,
        weakness: 3,
        weaknessLabel: 'RELIC +40%',
        ability: 'none',
        traitDesc: 'SUNKEN RELIC HOARDER',
      },
    ],
    warden: {
      id: 'warden-coast',
      name: 'CORAL SENTINEL',
      spriteKey: 'warden_coral',
      baseHp: 74,
      baseAtk: 9,
      attackTurns: 3,
      xpReward: 65,
      goldReward: 60,
      shardReward: 6,
      weakness: 4,
      weaknessLabel: 'TOME +40%',
      ability: 'none',
      traitDesc: 'KEEPER OF THE TIDE BELL',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-coast',
      name: 'DEAD TIDE MAW',
      spriteKey: 'blight_boss',
      baseHp: 240,
      baseAtk: 22,
      attackTurns: 3,
      xpReward: 230,
      goldReward: 205,
      shardReward: 18,
      weakness: 4,
      weaknessLabel: 'TOME +40%',
      ability: 'blight_surge',
      traitDesc: 'DROWNED BLIGHT HORROR',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['SALT SPRAY AND CRASHING', 'SURF! THE TIDEGLASS RUINS', 'RING WITH SEA-CHIMES.'],
        mood: 'HAPPY',
        vignette: 'landscape-intact',
        voicePitch: 610,
      },
      {
        speaker: 'INSCRIPTION',
        lines: ['"WHILE THE TIDE BELL SWINGS,', 'THE DEEP STAYS BOUND."', 'CURATOR: QUAINT FOLKLORE!'],
        mood: 'REALM',
        vignette: 'landscape-intact',
        voicePitch: 470,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'CORAL SENTINEL',
        lines: ['THIEF OF THE VALE! YOU', 'ALREADY SILENCED THE GRASS.', 'LEAVE THE SEA ITS VOICE!'],
        mood: 'SURPRISE',
        vignette: 'warden',
        voicePitch: 340,
      },
      {
        speaker: 'CURATOR',
        lines: ['SILENCED? NONSENSE! YOUR', 'BELL WILL BE PRESERVED', 'SAFELY UNDER GLASS!'],
        mood: 'SUSPENSE',
        vignette: 'warden',
        voicePitch: 610,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE TIDE BELL FALLS SILENT', 'IN YOUR LEATHER SATCHEL.'],
        mood: 'HAPPY',
        vignette: 'relic-claim',
        voicePitch: 520,
      },
      {
        speaker: 'NARRATOR',
        lines: ['INSTANTLY, EVERY WAVE STOPS.', 'THE OCEAN TURNS TO DEAD,', 'UNMOVING BLACK GLASS.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 450,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['TIDEGLASS COAST... STILL AS', 'A TOMB. NOT A SINGLE WAVE', 'HAS BROKEN SINCE I LEFT.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        voicePitch: 560,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'DEAD TIDE MAW',
        lines: ['THE STAGNANT SEA ANSWERS', 'ONLY THE BLIGHT NOW!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 270,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU HANG THE TIDE BELL HIGH.', 'A CLEAR BRONZE NOTE RINGS—', 'AND THE SURF ROARS BACK!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },

  // ==========================================================================
  // REALM 3: AMBER STEPPES — Relic: GALE COMPASS
  // ==========================================================================
  {
    index: 2,
    id: 'amber-steppes',
    name: 'AMBER STEPPES',
    shortName: 'STEPPE',
    mapX: 84,
    mapY: 74,
    iconKey: 'icon_steppes',
    borderMotif: 'steppes',
    bgmTrack: 'realm-3',
    relic: {
      id: 'relic-gale-compass',
      realmId: 'amber-steppes',
      realmIndex: 2,
      name: 'GALE COMPASS',
      spriteKey: 'gale_compass',
      pedestalX: 88,
      pedestalY: 74,
      bonusLabel: '+3 ATK +1 DEF',
      atkBonus: 3,
      defBonus: 1,
      hpBonus: 0,
      act1Lore: 'STEERED THE HIGH PLAINS WIND.',
      act2Lore: 'WEST WINDS SWEEP AGAIN.',
    },
    vanguards: [
      {
        id: 'steppe-gargoyle',
        name: 'SAND GARGOYLE',
        spriteKey: 'gargoyle',
        baseHp: 46,
        baseAtk: 8,
        attackTurns: 3,
        xpReward: 36,
        goldReward: 34,
        shardReward: 4,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'petrify',
        traitDesc: 'LOCKS TILES IN SANDSTONE',
      },
      {
        id: 'steppe-knight',
        name: 'STEPPE OUTRIDER',
        spriteKey: 'knight',
        baseHp: 52,
        baseAtk: 9,
        attackTurns: 3,
        xpReward: 42,
        goldReward: 38,
        shardReward: 4,
        weakness: 3,
        weaknessLabel: 'RELIC +40%',
        ability: 'none',
        traitDesc: 'SWORN TO THE MONOLITHS',
      },
    ],
    warden: {
      id: 'warden-steppes',
      name: 'ZEPHYR LION',
      spriteKey: 'warden_lion',
      baseHp: 94,
      baseAtk: 11,
      attackTurns: 3,
      xpReward: 82,
      goldReward: 74,
      shardReward: 7,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'petrify',
      traitDesc: 'PETRIFIES WIND-CARVED STONE',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-steppes',
      name: 'DEADWIND SHADE',
      spriteKey: 'blight_boss',
      baseHp: 215,
      baseAtk: 20,
      attackTurns: 3,
      xpReward: 205,
      goldReward: 185,
      shardReward: 16,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'blight_surge',
      traitDesc: 'SUFFOCATING DUST BLIGHT',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'TRAVELER',
        lines: ['STRANGER? THE COAST WENT', 'DEAD STILL YESTERDAY. EVEN', 'THE BIRDS FLED THE STEPPES.'],
        mood: 'SUSPENSE',
        vignette: 'landscape-intact',
        voicePitch: 490,
      },
      {
        speaker: 'CURATOR',
        lines: ['STRANGE WEATHER, NOTHING', 'MORE. THE GALE COMPASS ATOP', 'THOSE MONOLITHS IS MINE!'],
        mood: 'REALM',
        vignette: 'landscape-intact',
        voicePitch: 610,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'ZEPHYR LION',
        lines: ['TWO PILLARS ALREADY GONE...', 'DO YOU NOT FEEL THE AIR', 'GROWING HEAVY, SCHOLAR?'],
        mood: 'SUSPENSE',
        vignette: 'warden',
        voicePitch: 320,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU PRY THE GALE COMPASS', 'LOOSE. THE WIND DIES INSTANTLY.'],
        mood: 'SURPRISE',
        vignette: 'relic-claim',
        voicePitch: 510,
      },
      {
        speaker: 'NARRATOR',
        lines: ['DUST HANGS FROZEN IN MIDAIR.', 'A FAINT STATIC SMEAR CUTS', 'ACROSS THE AMBER HORIZON.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 440,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['THE STEPPES CHOKE IN STALE', 'DUST. HOLD ON—I BROUGHT THE', 'GALE COMPASS BACK.'],
        mood: 'REALM',
        vignette: 'landscape-decayed',
        voicePitch: 570,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'DEADWIND SHADE',
        lines: ['NO BREATH SHALL CROSS THESE', 'PLAINS AGAIN!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 280,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE COMPASS NEEDLE SPINS!', 'A FRESH GALE SWEEPS AWAY', 'THE CHOKING GREY STATIC!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },

  // ==========================================================================
  // REALM 4: IRONROOT FOREST — Relic: HEARTWOOD CROWN (First Warden Pleads!)
  // ==========================================================================
  {
    index: 3,
    id: 'ironroot-forest',
    name: 'IRONROOT FOREST',
    shortName: 'FOREST',
    mapX: 112,
    mapY: 102,
    iconKey: 'icon_forest',
    borderMotif: 'forest',
    bgmTrack: 'realm-4',
    relic: {
      id: 'relic-heartwood-crown',
      realmId: 'ironroot-forest',
      realmIndex: 3,
      name: 'HEARTWOOD CROWN',
      spriteKey: 'heartwood_crown',
      pedestalX: 120,
      pedestalY: 74,
      bonusLabel: '+2 ATK +10 HP',
      atkBonus: 2,
      defBonus: 0,
      hpBonus: 10,
      act1Lore: 'BOUND THE DEEP ROOTS SHUT.',
      act2Lore: 'NEW SHOOTS PIERCE THE BARK.',
    },
    vanguards: [
      {
        id: 'forest-wraith',
        name: 'HOLLOW DRYAD',
        spriteKey: 'wraith',
        baseHp: 58,
        baseAtk: 10,
        attackTurns: 3,
        xpReward: 48,
        goldReward: 44,
        shardReward: 5,
        weakness: 4,
        weaknessLabel: 'TOME +40%',
        ability: 'curse',
        traitDesc: 'WEEPS CURSED SAP',
      },
      {
        id: 'forest-golem',
        name: 'ROOT GUARDIAN',
        spriteKey: 'golem',
        baseHp: 66,
        baseAtk: 11,
        attackTurns: 3,
        xpReward: 54,
        goldReward: 48,
        shardReward: 5,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'petrify',
        traitDesc: 'BINDS TILES IN IRONBARK',
      },
    ],
    warden: {
      id: 'warden-forest',
      name: 'ELDER IRONROOT',
      spriteKey: 'warden_ironroot',
      baseHp: 118,
      baseAtk: 13,
      attackTurns: 3,
      xpReward: 105,
      goldReward: 92,
      shardReward: 9,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'petrify',
      traitDesc: 'PLEADING FOREST WARDEN',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-forest',
      name: 'ROT-CROWN FIEND',
      spriteKey: 'blight_boss',
      baseHp: 195,
      baseAtk: 19,
      attackTurns: 3,
      xpReward: 185,
      goldReward: 165,
      shardReward: 15,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'blight_surge',
      traitDesc: 'SPREADS CORRUPTED BLIGHT',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'CARVED BARK',
        lines: ['"CURATOR—TURN BACK. THREE', 'SEALS BROKEN. THE SOIL', 'TREMBLES BENEATH US."'],
        mood: 'SUSPENSE',
        vignette: 'landscape-intact',
        voicePitch: 430,
      },
      {
        speaker: 'CURATOR',
        lines: ['SUPERSTITION! I AM HALFWAY', 'TO COMPLETING THE ARCHIVE.', 'I WILL NOT STOP NOW!'],
        mood: 'REALM',
        vignette: 'landscape-intact',
        voicePitch: 600,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'ELDER IRONROOT',
        lines: ['PLEASE... I DO NOT FIGHT', 'FROM PRIDE. DO NOT TAKE THE', 'HEARTWOOD CROWN.'],
        mood: 'SADNESS',
        vignette: 'warden',
        voicePitch: 310,
      },
      {
        speaker: 'ELDER IRONROOT',
        lines: ['OUR ROOTS HOLD SOMETHING', 'TERRIBLE BELOW. I BEG YOU,', 'LEAVE THIS WARD UNBROKEN!'],
        mood: 'SADNESS',
        vignette: 'warden',
        voicePitch: 310,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'ELDER IRONROOT',
        lines: ['NO... FORGIVE US... THE', 'CANOPY... IS DYING...'],
        mood: 'SADNESS',
        vignette: 'relic-claim',
        voicePitch: 290,
      },
      {
        speaker: 'NARRATOR',
        lines: ['ANCIENT TRUNKS CRACK OPEN.', 'LEAVES TURN TO BLACK STATIC.', 'YOUR HANDS TREMBLE SLIGHTLY.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 430,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['ELDER IRONROOT... I SHOULD', 'HAVE LISTENED. YOUR CROWN', 'IS COMING HOME.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        voicePitch: 560,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'ROT-CROWN FIEND',
        lines: ['THESE ROTTED ROOTS BELONG', 'TO THE BLIGHT FOREVER!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 280,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE HEARTWOOD CROWN TAKES', 'ROOT. EMERALD LEAVES UNFURL', 'ACROSS THE HEALED CANOPY!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },

  // ==========================================================================
  // REALM 5: CINDER PEAKS — Relic: EMBER PRISM (Ash Begins Falling!)
  // ==========================================================================
  {
    index: 4,
    id: 'cinder-peaks',
    name: 'CINDER PEAKS',
    shortName: 'CINDER',
    mapX: 138,
    mapY: 62,
    iconKey: 'icon_cinder',
    borderMotif: 'cinder',
    bgmTrack: 'realm-5',
    relic: {
      id: 'relic-ember-prism',
      realmId: 'cinder-peaks',
      realmIndex: 4,
      name: 'EMBER PRISM',
      spriteKey: 'ember_prism',
      pedestalX: 152,
      pedestalY: 74,
      bonusLabel: '+4 ATK +2 DEF',
      atkBonus: 4,
      defBonus: 2,
      hpBonus: 0,
      act1Lore: 'TEMPERED THE VOLCANIC CALDERA.',
      act2Lore: 'ASH CLOUDS PART IN WARMTH.',
    },
    vanguards: [
      {
        id: 'cinder-knight',
        name: 'BASALT KNIGHT',
        spriteKey: 'knight',
        baseHp: 74,
        baseAtk: 12,
        attackTurns: 3,
        xpReward: 62,
        goldReward: 56,
        shardReward: 6,
        weakness: 4,
        weaknessLabel: 'TOME +40%',
        ability: 'curse',
        traitDesc: 'SCORCHES CURSED TILES',
      },
      {
        id: 'cinder-gargoyle',
        name: 'MAGMA GARGOYLE',
        spriteKey: 'gargoyle',
        baseHp: 82,
        baseAtk: 13,
        attackTurns: 3,
        xpReward: 68,
        goldReward: 62,
        shardReward: 7,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'petrify',
        traitDesc: 'LOCKS TILES IN BASALT',
      },
    ],
    warden: {
      id: 'warden-cinder',
      name: 'ASHEN WARDEN',
      spriteKey: 'warden_cinder',
      baseHp: 142,
      baseAtk: 15,
      attackTurns: 3,
      xpReward: 130,
      goldReward: 115,
      shardReward: 11,
      weakness: 3,
      weaknessLabel: 'RELIC +40%',
      ability: 'curse',
      traitDesc: 'CURSES 2 TILES PER STRIKE',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-cinder',
      name: 'ASH-TITAN MAW',
      spriteKey: 'blight_boss',
      baseHp: 180,
      baseAtk: 18,
      attackTurns: 3,
      xpReward: 168,
      goldReward: 152,
      shardReward: 14,
      weakness: 3,
      weaknessLabel: 'RELIC +40%',
      ability: 'blight_surge',
      traitDesc: 'ERUPTS BLIGHT & STONE',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'REFUGEE',
        lines: ['ARE YOU THE COLLECTOR?!', 'THE FOREST ROTTED OVERNIGHT!', 'WHY DO YOU KEEP TAKING THEM?'],
        mood: 'SURPRISE',
        vignette: 'landscape-intact',
        voicePitch: 520,
      },
      {
        speaker: 'CURATOR',
        lines: ['IF THE WORLD IS FALLING,', 'ALL THE MORE REASON TO SAVE', 'ITS TREASURES IN MY ARCHIVE!'],
        mood: 'SUSPENSE',
        vignette: 'landscape-intact',
        voicePitch: 590,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'ASHEN WARDEN',
        lines: ['THE SKY ALREADY BLEEDS ASH!', 'WHAT TROPHY ROOM IS WORTH', 'A BURNING WORLD?!'],
        mood: 'SURPRISE',
        vignette: 'warden',
        voicePitch: 300,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE EMBER PRISM CHILLS AS', 'YOU CLAIM IT. THE CRATER', 'ERUPTS IN SILENT GREY ASH.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 430,
      },
      {
        speaker: 'NARRATOR',
        lines: ['ASH NOW DRIFTS ACROSS THE', 'ENTIRE WORLD MAP...'],
        mood: 'SUSPENSE',
        vignette: 'landscape-decayed',
        voicePitch: 420,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['THE CALDERA BELCHES BLIGHT', 'ASH. TIME TO PUT THE EMBER', 'PRISM BACK WHERE IT BELONGS.'],
        mood: 'REALM',
        vignette: 'landscape-decayed',
        voicePitch: 580,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'ASH-TITAN MAW',
        lines: ['YOU BROKE THE FURNACE SEAL!', 'NOW BURN WITH ITS ASH!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 270,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE PRISM IGNITES A STEADY', 'FLAME. FALLING ASH THINS', 'AND THE RIDGE GROWS CALM!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },

  // ==========================================================================
  // REALM 6: FROSTVEIL SPIRE — Relic: GLACIER LENS
  // ==========================================================================
  {
    index: 5,
    id: 'frostveil-spire',
    name: 'FROSTVEIL SPIRE',
    shortName: 'SPIRE',
    mapX: 164,
    mapY: 42,
    iconKey: 'icon_frost',
    borderMotif: 'frost',
    bgmTrack: 'realm-6',
    relic: {
      id: 'relic-glacier-lens',
      realmId: 'frostveil-spire',
      realmIndex: 5,
      name: 'GLACIER LENS',
      spriteKey: 'glacier_lens',
      pedestalX: 184,
      pedestalY: 74,
      bonusLabel: '+3 DEF +12 HP',
      atkBonus: 0,
      defBonus: 3,
      hpBonus: 12,
      act1Lore: 'KEPT THE HIGH SKY UNBROKEN.',
      act2Lore: 'THE FROZEN HORIZON MENDS.',
    },
    vanguards: [
      {
        id: 'frost-sentinel',
        name: 'RIME SENTINEL',
        spriteKey: 'sentinel',
        baseHp: 90,
        baseAtk: 14,
        attackTurns: 3,
        xpReward: 78,
        goldReward: 70,
        shardReward: 8,
        weakness: 3,
        weaknessLabel: 'RELIC +40%',
        ability: 'petrify',
        traitDesc: 'FREEZES TILES IN STONE',
      },
      {
        id: 'frost-wraith',
        name: 'CHOIR PHANTOM',
        spriteKey: 'wraith',
        baseHp: 96,
        baseAtk: 15,
        attackTurns: 3,
        xpReward: 86,
        goldReward: 76,
        shardReward: 8,
        weakness: 4,
        weaknessLabel: 'TOME +40%',
        ability: 'curse',
        traitDesc: 'MOURNFUL CURSED HYMN',
      },
    ],
    warden: {
      id: 'warden-frost',
      name: 'ABBESS FROSTVEIL',
      spriteKey: 'warden_frostveil',
      baseHp: 168,
      baseAtk: 17,
      attackTurns: 3,
      xpReward: 155,
      goldReward: 138,
      shardReward: 13,
      weakness: 4,
      weaknessLabel: 'TOME +40%',
      ability: 'vault_crush',
      traitDesc: 'STONE + CURSE WARD',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-frost',
      name: 'RIFT-FROST WRAITH',
      spriteKey: 'blight_boss',
      baseHp: 168,
      baseAtk: 17,
      attackTurns: 3,
      xpReward: 155,
      goldReward: 140,
      shardReward: 13,
      weakness: 4,
      weaknessLabel: 'TOME +40%',
      ability: 'blight_surge',
      traitDesc: 'FRACTURED SKY BLIGHT',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'NARRATOR',
        lines: ['THE FROZEN ABBEY STANDS', 'EMPTY. EVEN THE STARS LOOK', 'SPLINTERED THROUGH THE ICE.'],
        mood: 'SADNESS',
        vignette: 'landscape-intact',
        voicePitch: 450,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'ABBESS FROSTVEIL',
        lines: ['FIVE WARDS BROKEN...', 'YOU HEAR THE SKY CRACKING', 'OVERHEAD, DO YOU NOT?'],
        mood: 'SADNESS',
        vignette: 'warden',
        voicePitch: 420,
      },
      {
        speaker: 'ABBESS FROSTVEIL',
        lines: ['STOP NOW, CURATOR. WE STILL', 'HAVE THREE LOCKS LEFT TO', 'HOLD THE NIGHT AT BAY...'],
        mood: 'SADNESS',
        vignette: 'warden',
        voicePitch: 420,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU TAKE THE GLACIER LENS.', 'A THUNDEROUS RIFT SPLITS', 'THE FROZEN HORIZON IN TWO!'],
        mood: 'SURPRISE',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 410,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['FORGIVE ME, ABBESS...', 'THE GLACIER LENS RETURNS TO', 'YOUR SPIRE TONIGHT.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        voicePitch: 560,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'RIFT-FROST WRAITH',
        lines: ['THE CRACKED SKY WILL NEVER', 'SEAL AGAIN!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 290,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE LENS CATCHES STARLIGHT.', 'THE GREAT RIFT STITCHES SHUT', 'ACROSS THE CLEAR WINTER SKY!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },

  // ==========================================================================
  // REALM 7: ASHEN WASTES — Relic: AEGIS SHARD
  // ==========================================================================
  {
    index: 6,
    id: 'ashen-wastes',
    name: 'ASHEN WASTES',
    shortName: 'WASTES',
    mapX: 186,
    mapY: 84,
    iconKey: 'icon_wastes',
    borderMotif: 'wastes',
    bgmTrack: 'realm-7',
    relic: {
      id: 'relic-aegis-shard',
      realmId: 'ashen-wastes',
      realmIndex: 6,
      name: 'AEGIS SHARD',
      spriteKey: 'aegis_shard',
      pedestalX: 60,
      pedestalY: 102,
      bonusLabel: '+4 ATK +4 DEF',
      atkBonus: 4,
      defBonus: 4,
      hpBonus: 6,
      act1Lore: 'LAST BASTION OF THE KINGDOM.',
      act2Lore: 'THE BASTION STANDS FIRM.',
    },
    vanguards: [
      {
        id: 'wastes-knight',
        name: 'FALLEN PALADIN',
        spriteKey: 'knight',
        baseHp: 112,
        baseAtk: 16,
        attackTurns: 3,
        xpReward: 98,
        goldReward: 88,
        shardReward: 9,
        weakness: 0,
        weaknessLabel: 'BLADE +35%',
        ability: 'vault_crush',
        traitDesc: 'DESPERATE CRUSHING STRIKE',
      },
      {
        id: 'wastes-sentinel',
        name: 'ASH SENTINEL',
        spriteKey: 'sentinel',
        baseHp: 122,
        baseAtk: 17,
        attackTurns: 3,
        xpReward: 108,
        goldReward: 96,
        shardReward: 10,
        weakness: 3,
        weaknessLabel: 'RELIC +40%',
        ability: 'curse',
        traitDesc: 'CORRUPTED BOARD CURSES',
      },
    ],
    warden: {
      id: 'warden-wastes',
      name: 'WARDEN MALAKOR',
      spriteKey: 'boss_malakor',
      baseHp: 196,
      baseAtk: 19,
      attackTurns: 3,
      xpReward: 185,
      goldReward: 165,
      shardReward: 15,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'vault_crush',
      traitDesc: 'STONE + CURSE BARRAGE',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-wastes',
      name: 'BLIGHT SOVEREIGN',
      spriteKey: 'boss_sovereign',
      baseHp: 156,
      baseAtk: 16,
      attackTurns: 3,
      xpReward: 145,
      goldReward: 132,
      shardReward: 12,
      weakness: 0,
      weaknessLabel: 'BLADE +35%',
      ability: 'blight_surge',
      traitDesc: 'BLIGHT + STONE CRUSH',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'NARRATOR',
        lines: ['THE KINGDOM CRUMBLES INTO', 'STATIC FISSURES. CORRUPTED', 'HAZARDS SWARM THE BOARD!'],
        mood: 'SUSPENSE',
        vignette: 'landscape-intact',
        voicePitch: 420,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'WARDEN MALAKOR',
        lines: ['STOP, CURATOR! ONLY ONE', 'SEAL REMAINS BEYOND ME!', 'LOOK AT WHAT YOU HAVE DONE!'],
        mood: 'SURPRISE',
        vignette: 'warden',
        voicePitch: 290,
      },
      {
        speaker: 'CURATOR',
        lines: ['I HAVE COME TOO FAR TO', 'LEAVE ONE PEDESTAL EMPTY!', 'GIVE ME THE AEGIS SHARD!'],
        mood: 'SUSPENSE',
        vignette: 'warden',
        voicePitch: 580,
      },
    ],
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE AEGIS SHARD SNAPS FREE.', 'THE LAST WALLS COLLAPSE.', 'ONLY THE THRESHOLD REMAINS.'],
        mood: 'SADNESS',
        vignette: 'landscape-decayed',
        flash: 'decay',
        voicePitch: 400,
      },
    ],
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['SEVEN WARDS TO GO... THE', 'AEGIS SHARD STILL BURNS WARM', 'IN MY HANDS.'],
        mood: 'REALM',
        vignette: 'landscape-decayed',
        voicePitch: 570,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'BLIGHT SOVEREIGN',
        lines: ['YOU GAVE US THIS KINGDOM,', 'CURATOR! WE WILL NOT YIELD!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 260,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE AEGIS SHARD LOCKS INTO', 'THE KEEP. FISSURES CLOSE AND', 'THE ASH STORM SUBSIDES!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 540,
      },
    ],
  },

  // ==========================================================================
  // REALM 8: THE HOLLOW THRESHOLD — Relic: THE FINAL SEAL (THE TWIST REVEAL!)
  // ==========================================================================
  {
    index: 7,
    id: 'hollow-threshold',
    name: 'HOLLOW THRESHOLD',
    shortName: 'HOLLOW',
    mapX: 214,
    mapY: 56,
    iconKey: 'icon_hollow',
    borderMotif: 'hollow',
    bgmTrack: 'realm-8',
    relic: {
      id: 'relic-final-seal',
      realmId: 'hollow-threshold',
      realmIndex: 7,
      name: 'THE FINAL SEAL',
      spriteKey: 'final_seal',
      pedestalX: 168,
      pedestalY: 102,
      bonusLabel: '+6 ATK +16 HP',
      atkBonus: 6,
      defBonus: 2,
      hpBonus: 16,
      act1Lore: 'THE EIGHTH LOCK ON THE BLIGHT.',
      act2Lore: 'THE VOID GATE IS BARRED.',
    },
    vanguards: [
      {
        id: 'hollow-shade',
        name: 'THRESHOLD ECHO',
        spriteKey: 'boss_curator',
        baseHp: 132,
        baseAtk: 18,
        attackTurns: 3,
        xpReward: 120,
        goldReward: 110,
        shardReward: 12,
        weakness: 4,
        weaknessLabel: 'TOME +40%',
        ability: 'curse',
        traitDesc: 'FRACTURED ARCHIVE ECHO',
      },
      {
        id: 'hollow-guard',
        name: 'SEAL BEARER',
        spriteKey: 'sentinel',
        baseHp: 144,
        baseAtk: 19,
        attackTurns: 3,
        xpReward: 132,
        goldReward: 120,
        shardReward: 12,
        weakness: 3,
        weaknessLabel: 'RELIC +40%',
        ability: 'vault_crush',
        traitDesc: 'WEARY GATE GUARDIAN',
      },
    ],
    warden: {
      id: 'warden-hollow',
      name: 'THE LAST KEEPER',
      spriteKey: 'warden_keeper',
      baseHp: 225,
      baseAtk: 21,
      attackTurns: 3,
      xpReward: 240,
      goldReward: 210,
      shardReward: 20,
      weakness: 3,
      weaknessLabel: 'RELIC +40%',
      ability: 'vault_crush',
      traitDesc: 'LAST WARDEN OF THE GATE',
      isBoss: true,
    },
    blightBoss: {
      id: 'blight-hollow',
      name: 'UNBOUND BLIGHT',
      spriteKey: 'blight_boss',
      baseHp: 150,
      baseAtk: 16,
      attackTurns: 3,
      xpReward: 140,
      goldReward: 128,
      shardReward: 12,
      weakness: 3,
      weaknessLabel: 'RELIC +40%',
      ability: 'blight_surge',
      traitDesc: 'SPREADS VOID BLIGHT TILES',
      isBoss: true,
    },
    act1Arrival: [
      {
        speaker: 'NARRATOR',
        lines: ['THE EDGE OF THE WORLD.', 'A SHATTERED GATE FLOATS IN', 'SILENT, CRACKLING STATIC.'],
        mood: 'SUSPENSE',
        vignette: 'landscape-intact',
        voicePitch: 400,
      },
      {
        speaker: 'CURATOR',
        lines: ['THE EIGHTH AND FINAL RELIC.', 'MY GRAND ARCHIVE WILL BE', 'IMMORTAL...'],
        mood: 'REALM',
        vignette: 'landscape-intact',
        voicePitch: 570,
      },
    ],
    act1WardenIntro: [
      {
        speaker: 'THE LAST KEEPER',
        lines: ['SO... YOU CAME ALL THIS WAY', 'FOR A TROPHY CASE.'],
        mood: 'SADNESS',
        vignette: 'warden',
        voicePitch: 360,
      },
      {
        speaker: 'THE LAST KEEPER',
        lines: ['I CANNOT STOP YOU ALONE...', 'YET MY OATH FORBIDS ME TO', 'STEP ASIDE. FORGIVE US.'],
        mood: 'SUSPENSE',
        vignette: 'warden',
        voicePitch: 360,
      },
    ],
    // THE FINALE REVEAL — CHILLING INVERTED REPRISE OF REALM 1'S THEME!
    act1Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['THE LAST KEEPER COLLAPSES', 'WITHOUT ANGER. YOU DRAW THE', 'FINAL SEAL FROM THE GATE...'],
        mood: 'REVEAL',
        vignette: 'relic-claim',
        flash: 'decay',
        voicePitch: 410,
      },
      {
        speaker: 'THE LAST KEEPER',
        lines: ['DO NOT FEAR ME, CURATOR...', 'I HAVE NO RAGE LEFT. ONLY', 'SORROW FOR WHAT YOU UNLOCKED.'],
        mood: 'REVEAL',
        vignette: 'reveal-blight',
        voicePitch: 340,
      },
      {
        speaker: 'THE LAST KEEPER',
        lines: ['THESE EIGHT WERE NEVER', 'MUSEUM ARTIFACTS. THEY WERE', 'THE WARDS BINDING THE BLIGHT.'],
        mood: 'REVEAL',
        vignette: 'reveal-blight',
        flash: 'shock',
        voicePitch: 340,
      },
      {
        speaker: 'THE LAST KEEPER',
        lines: ['EACH TROPHY ON YOUR PEDESTAL', 'UNBARRED ANOTHER GATE. YOU', 'WERE THE VILLAIN ALL ALONG.'],
        mood: 'REVEAL',
        vignette: 'reveal-blight',
        voicePitch: 340,
      },
      {
        speaker: 'CURATOR',
        lines: ['NO... MY ARCHIVE WINDOW...', 'THE SKY IS TORN WIDE OPEN.', 'WHAT HAVE I DONE?!'],
        mood: 'REVEAL',
        vignette: 'landscape-decayed',
        voicePitch: 540,
      },
    ],
    // ACT II BEGINS HERE (REALM 8 -> REALM 1 REVERSE JOURNEY!)
    act2Arrival: [
      {
        speaker: 'CURATOR',
        lines: ['ACT II: RETURN THE SEALS.', 'I TOOK ALL EIGHT OUT OF MY', 'ARCHIVE. I WILL UNDO MY RUIN!'],
        mood: 'REALM',
        vignette: 'landscape-decayed',
        voicePitch: 590,
      },
      {
        speaker: 'CURATOR',
        lines: ['THE WARDENS ARE GONE. ONLY', 'THE BLIGHT REMAINS. STARTING', 'HERE—AT THE HOLLOW THRESHOLD!'],
        mood: 'SUSPENSE',
        vignette: 'landscape-decayed',
        voicePitch: 590,
      },
    ],
    act2BossIntro: [
      {
        speaker: 'UNBOUND BLIGHT',
        lines: ['THANK YOU, CURATOR... YOUR', 'GREED SET ME FREE! NOW DIE', 'BESIDE YOUR BROKEN SEALS!'],
        mood: 'SURPRISE',
        vignette: 'blight-boss',
        flash: 'shock',
        voicePitch: 250,
      },
    ],
    act2Aftermath: [
      {
        speaker: 'NARRATOR',
        lines: ['YOU DRIVE THE FINAL SEAL', 'INTO THE SHATTERED GATE!'],
        mood: 'HAPPY',
        vignette: 'relic-return',
        voicePitch: 540,
      },
      {
        speaker: 'NARRATOR',
        lines: ['THE VOID RECOILS! STATIC', 'RECEDES FROM THE THRESHOLD.', 'SEVEN SHRINES STILL CALL!'],
        mood: 'HAPPY',
        vignette: 'landscape-healing',
        flash: 'heal',
        voicePitch: 550,
      },
    ],
  },
];

export const REALM_RELICS: RealmRelicDef[] = REALMS.map((r) => r.relic);

export function getRealmByIndex(idx: number): RealmDefinition {
  const clamped = Math.max(0, Math.min(REALMS.length - 1, idx));
  return REALMS[clamped];
}
