import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../../engine/pixelFont';
import type {
  Cartridge,
  CartridgeContext,
  InputState,
  MusicIntensity,
  Palette2Bit,
} from '../../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../engine/types';
import { renderCuratorRoom } from './curatorRoom';
import {
  createCutscene,
  renderCutscene,
  updateCutscene,
  type ActiveCutscene,
} from './cutscene';
import {
  GEAR_CATALOG,
  computePlayerStats,
  createDefaultSave,
  getWorldDecayLevel,
  xpForNextLevel,
  type BossAbility,
  type EnemyTemplate,
  type GearSlot,
  type RelicKeeperSave,
} from './data';
import {
  GRID_SIZE,
  analyzeMatches,
  canTriggerSpecialSwap,
  cellKey,
  collapseAndRefill,
  expandMatchEffects,
  findValidMovePair,
  generatePlayableGrid,
  isSwappable,
  shuffleNonLockedTiles,
  spreadBlightTiles,
  swapInPlace,
  type SpecialSpawn,
  type TileCell,
  type ValidMoveHint,
} from './match3';
import {
  REALMS,
  REALM_RELICS,
  WORLD_STATUS_LABELS,
  getRealmByIndex,
  type BorderMotif,
  type RealmDefinition,
} from './realms';
import {
  MONSTER_SPRITES,
  REALM_ICON_SPRITES,
  SPECIAL_SPRITES,
  TILE_SPRITES,
  type TileKind,
} from './sprites';

type ScreenMode =
  | 'title'
  | 'map'
  | 'cutscene'
  | 'expedition'
  | 'pause'
  | 'gear'
  | 'room'
  | 'credits';
type BoardState = 'idle' | 'swapping' | 'reverting' | 'flashing' | 'falling' | 'shuffling';
type TacticalTab = 'status' | 'inspect' | 'skill-tonic' | 'skill-shatter';

interface FloatingPop {
  text: string;
  x: number;
  y: number;
  ttl: number;
  inverted?: boolean;
}

interface BoardFlashFx {
  beamRows: number[];
  beamCols: number[];
  bombCenters: Array<{ r: number; c: number }>;
  ttl: number;
}

const BOARD_X = 6;
const BOARD_Y = 18;
const CELL_SIZE = 20;
const IDLE_HINT_DELAY_SEC = 5.0;
const TACTICAL_TABS: TacticalTab[] = ['status', 'inspect', 'skill-tonic', 'skill-shatter'];

const CREDITS_LINES: string[] = [
  'RELIC KEEPER',
  'ACT I: THE ARCHIVE',
  '',
  'THE EIGHT WARDS ARE BROKEN.',
  'THE BLIGHT NOW WALKS FREE.',
  '',
  'ANVIL & ALTAR STUDIO',
  'POCKET-01 // CARTRIDGE AA-001',
  '',
  'DESIGN & 2-BIT ENGINE',
  'ANVIL & ALTAR',
  '',
  '16-BIT SYNTH SOUNDTRACK',
  'POCKET-01 AUDIO CHIP',
  '',
  'BUT THE STORY IS NOT OVER...',
  '',
  'ACT II UNLOCKED:',
  'RETURN THE SEALS',
  '',
  'PRESS A OR START',
];

export class RelicKeeperCartridge implements Cartridge {
  public readonly id = 'aa-001-relic-keeper';
  public readonly code = 'AA-001';
  public readonly title = 'RELIC KEEPER';
  public readonly subtitle = '2-BIT MATCH-3 RPG';
  public readonly playable = true;
  public readonly shellColor = '#34363C';

  private ctx: CartridgeContext | null = null;
  private save: RelicKeeperSave = createDefaultSave();

  private mode: ScreenMode = 'title';
  private titleIndex = 0;
  private pauseCursor = 0;
  private gearReturnMode: 'map' | 'expedition' | 'title' = 'map';
  private elapsed = 0;

  // World Map State
  private mapCursor = 0;
  private mapToast: string | null = null;
  private mapToastTimer = 0;

  // Active 2-Bit RPG Cutscene
  private activeCutscene: ActiveCutscene | null = null;

  // Credits Roll State
  private creditsScrollY = SCREEN_HEIGHT + 12;

  // Match-3 Expedition State
  private grid: TileCell[][] = generatePlayableGrid();
  private cursorR = 2;
  private cursorC = 2;
  private selectedCell: { r: number; c: number } | null = null;
  private boardState: BoardState = 'idle';
  private stateTimer = 0;
  private pendingSwap: { r1: number; c1: number; r2: number; c2: number } | null = null;
  private pendingSpawns: SpecialSpawn[] = [];
  private comboCount = 0;

  // Quality of Life: Idle Hint & Deadlock Shuffle
  private idleTimer = 0;
  private hintPair: ValidMoveHint | null = null;
  private shuffleBannerTimer = 0;

  // 2-Bit Juice: 40ms Hit-Stop, 2px Screen-Shake, Special Blast Beams & Banners
  private hitStopTimer = 0;
  private screenShakeTimer = 0;
  private flashFx: BoardFlashFx | null = null;
  private comboBannerText: string | null = null;
  private comboBannerTimer = 0;
  private bannerTitle: string | null = null;
  private bannerSub: string | null = null;
  private bannerTimer = 0;

  // Tactical Combat & Realm Boss State
  private enemyHp = 24;
  private enemyMaxHp = 24;
  private enemyAtk = 4;
  private enemyTurnCountdown = 3;
  private enemyMaxTurns = 3;
  private enemyName = 'MEADOW SLIME';
  private enemySpriteKey = 'slime';
  private enemyWeakness: TileKind = 0;
  private enemyWeaknessLabel = 'BLADE +35%';
  private enemyAbility: BossAbility = 'none';
  private enemyTraitDesc = 'SUN-WARMED MOSS OOZE';
  private enemyIsBoss = false;
  private activeEnemyTpl: EnemyTemplate | null = null;
  private bossPhase2Triggered = false;
  private enemyShakeTimer = 0;
  private playerShakeTimer = 0;
  private playerBlock = 0;
  private relicCharge = 0; // 0..100
  private battleLog = 'MATCH 3 TILES! A:SWAP';
  private pops: FloatingPop[] = [];

  // Tactical Jog Wheel Panel
  private tacticalTabIndex = 0;

  // Gear Screen State
  private gearSlotIndex = 0;
  private gearItemIndex = 0;
  private gearToast: string | null = null;
  private gearToastTimer = 0;

  // Curator's Room State
  private roomIndex = 0;
  private roomToast: string | null = null;
  private roomToastTimer = 0;

  public renderLabelArt(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    palette: Palette2Bit,
  ): void {
    clearScreen(ctx, palette, 0);
    drawDitherRect(ctx, 0, 0, w, h, palette, 0, 1);
    drawBox(ctx, 3, 3, w - 6, h - 6, palette, 0, 3);

    drawRect(ctx, 3, 3, w - 6, 14, palette, 3);
    drawMiniText(ctx, 'AA-001 // 8-REALM RPG', w / 2, 7, palette, 0, 'center');

    drawSprite(ctx, TILE_SPRITES[0], 18, 22, palette, 2);
    drawSprite(ctx, TILE_SPRITES[3], w / 2 - 12, 19, palette, 2);
    drawSprite(ctx, TILE_SPRITES[1], w - 42, 22, palette, 2);

    drawRect(ctx, 7, h - 22, w - 14, 15, palette, 3);
    drawText(ctx, 'RELIC KEEPER', w / 2, h - 18, palette, 0, 1, 'center');
  }

  public init(ctx: CartridgeContext): void {
    this.ctx = ctx;
    this.elapsed = 0;
    this.mode = 'title';
    this.titleIndex = 0;
    this.mapCursor = this.save.currentRealmIndex;
    this.activeCutscene = null;
    this.grid = generatePlayableGrid();
    this.boardState = 'idle';
    this.selectedCell = null;
    this.playerBlock = 0;
    this.idleTimer = 0;
    this.hintPair = null;
    this.tacticalTabIndex = 0;
    this.spawnEncounterForCurrentStage();
    ctx.audio.startBgm('title', 'normal');
  }

  public destroy(): void {
    this.ctx?.audio.stopBgm();
    this.ctx = null;
  }

  public serializeSave(): RelicKeeperSave {
    return {
      ...this.save,
      ownedGearIds: [...this.save.ownedGearIds],
      equipped: { ...this.save.equipped },
      restoredRelicIds: [...this.save.restoredRelicIds],
      claimedRelicIds: [...this.save.claimedRelicIds],
      returnedRelicIds: [...this.save.returnedRelicIds],
      seenArrivalRealms: [...this.save.seenArrivalRealms],
      seenAct2Arrivals: [...this.save.seenAct2Arrivals],
    };
  }

  public loadSave(data: unknown): void {
    const def = createDefaultSave();
    if (!data || typeof data !== 'object') {
      this.save = def;
    } else {
      const raw = data as Partial<RelicKeeperSave>;
      this.save = {
        version: 2,
        floor: Math.max(1, Number(raw.floor) || def.floor),
        bestFloor: Math.max(1, Number(raw.bestFloor) || def.bestFloor),
        level: Math.max(1, Number(raw.level) || def.level),
        xp: Math.max(0, Number(raw.xp) || 0),
        hp: Math.max(1, Number(raw.hp) || def.hp),
        gold: Math.max(0, Number(raw.gold) || 0),
        shards: Math.max(0, Number(raw.shards) || 0),
        defeatedCount: Math.max(0, Number(raw.defeatedCount) || 0),
        ownedGearIds: Array.isArray(raw.ownedGearIds) ? raw.ownedGearIds : def.ownedGearIds,
        equipped: {
          weapon: raw.equipped?.weapon || def.equipped.weapon,
          armor: raw.equipped?.armor || def.equipped.armor,
          talisman: raw.equipped?.talisman || def.equipped.talisman,
        },
        restoredRelicIds: Array.isArray(raw.restoredRelicIds)
          ? raw.restoredRelicIds
          : def.restoredRelicIds,
        act: raw.act === 2 ? 2 : 1,
        currentRealmIndex: Math.max(0, Math.min(7, Number(raw.currentRealmIndex) || 0)),
        realmStage: Math.max(0, Math.min(2, Number(raw.realmStage) || 0)),
        claimedRelicIds: Array.isArray(raw.claimedRelicIds) ? raw.claimedRelicIds : [],
        returnedRelicIds: Array.isArray(raw.returnedRelicIds) ? raw.returnedRelicIds : [],
        seenArrivalRealms: Array.isArray(raw.seenArrivalRealms) ? raw.seenArrivalRealms : [],
        seenAct2Arrivals: Array.isArray(raw.seenAct2Arrivals) ? raw.seenAct2Arrivals : [],
        act2Unlocked: Boolean(raw.act2Unlocked),
        trueEndingReached: Boolean(raw.trueEndingReached),
      };
    }
    const stats = computePlayerStats(this.save);
    this.save.hp = Math.min(this.save.hp, stats.maxHp);
    this.mapCursor = this.save.currentRealmIndex;
    this.spawnEncounterForCurrentStage();
  }

  private getCurrentRealm(): RealmDefinition {
    return getRealmByIndex(this.save.currentRealmIndex);
  }

  private isRealmUnlocked(realmIdx: number): boolean {
    if (this.save.act === 1) {
      const maxUnlocked = Math.min(7, this.save.claimedRelicIds.length);
      return realmIdx <= maxUnlocked;
    }
    // Act II: Reverse progression from Realm 8 (idx 7) back down to Realm 1 (idx 0)!
    const minUnlocked = Math.max(0, 7 - this.save.returnedRelicIds.length);
    return realmIdx >= minUnlocked;
  }

  private getTitleMenuItems(): Array<{ id: string; label: string }> {
    if (this.save.act2Unlocked && !this.save.trueEndingReached) {
      return [
        { id: 'act2', label: 'ACT II: RETURN SEALS' },
        { id: 'act1', label: 'ACT I: WORLD MAP' },
        { id: 'room', label: "CURATOR'S ROOM" },
        { id: 'gear', label: 'FORGE & GEAR' },
      ];
    }
    return [
      {
        id: 'campaign',
        label: this.save.trueEndingReached ? 'WORLD MAP (CLEAR)' : 'CAMPAIGN MAP',
      },
      { id: 'room', label: "CURATOR'S ROOM" },
      { id: 'gear', label: 'FORGE & GEAR' },
    ];
  }

  private musicIntensityForCurrentCombat(): MusicIntensity {
    if (this.save.act === 2) {
      return this.enemyIsBoss ? 'act2-boss' : 'act2';
    }
    return this.enemyIsBoss ? 'boss' : 'normal';
  }

  private openWorldMap(toast?: string): void {
    this.mode = 'map';
    this.mapCursor = this.save.currentRealmIndex;
    this.mapToast = toast ?? null;
    this.mapToastTimer = toast ? 2.4 : 0;
    const realm = this.getCurrentRealm();
    this.ctx?.audio.startBgm(realm.bgmTrack, this.save.act === 2 ? 'act2' : 'normal');
  }

  private openCuratorRoom(): void {
    this.mode = 'room';
    this.roomIndex = Math.min(REALM_RELICS.length - 1, this.save.currentRealmIndex);
    this.roomToast = null;
    const decay = getWorldDecayLevel(this.save);
    if (this.save.trueEndingReached) {
      this.ctx?.audio.startBgm('scene-true-ending', 'normal');
    } else if (decay >= 5) {
      this.ctx?.audio.startBgm('room-dark', 'normal');
    } else {
      this.ctx?.audio.startBgm('room', 'normal');
    }
  }

  private enterRealm(realmIdx: number): void {
    const realm = getRealmByIndex(realmIdx);
    this.save.currentRealmIndex = realmIdx;
    this.save.realmStage = 0;
    this.save.floor = realmIdx * 3 + 1;
    this.ctx?.requestSave();

    const startExpeditionNow = () => {
      this.mode = 'expedition';
      this.grid = generatePlayableGrid();
      this.boardState = 'idle';
      this.selectedCell = null;
      this.playerBlock = 0;
      this.idleTimer = 0;
      this.hintPair = null;
      this.tacticalTabIndex = 0;
      this.spawnEncounterForCurrentStage();
      this.seedInitialRealmHazards();
      this.ctx?.audio.startBgm(realm.bgmTrack, this.musicIntensityForCurrentCombat());
    };

    if (this.save.act === 1 && !this.save.seenArrivalRealms.includes(realm.id)) {
      this.save.seenArrivalRealms.push(realm.id);
      this.ctx?.requestSave();
      this.activeCutscene = createCutscene(
        realm,
        1,
        'ARRIVAL',
        realm.act1Arrival,
        this.ctx?.audio ?? null,
        startExpeditionNow,
      );
      this.mode = 'cutscene';
      return;
    }

    if (this.save.act === 2 && !this.save.seenAct2Arrivals.includes(realm.id)) {
      this.save.seenAct2Arrivals.push(realm.id);
      this.ctx?.requestSave();
      this.activeCutscene = createCutscene(
        realm,
        2,
        'RETURN',
        realm.act2Arrival,
        this.ctx?.audio ?? null,
        startExpeditionNow,
      );
      this.mode = 'cutscene';
      return;
    }

    startExpeditionNow();
  }

  private spawnEncounterForCurrentStage(): void {
    const realm = this.getCurrentRealm();
    const stage = this.save.realmStage;
    const isAct2 = this.save.act === 2;

    let tpl: EnemyTemplate;
    if (stage >= 2) {
      tpl = isAct2 ? realm.blightBoss : realm.warden;
    } else {
      const base = realm.vanguards[stage % 2];
      if (isAct2) {
        // Act II Corrupted Blight Vanguard scaling
        const reverseSteps = 7 - realm.index;
        const scale = 1.65 + reverseSteps * 0.18;
        tpl = {
          ...base,
          name: `BLIGHT ${base.name.split(' ')[1] ?? base.name}`.slice(0, 14),
          baseHp: Math.round(base.baseHp * scale),
          baseAtk: Math.round(base.baseAtk * (1.28 + reverseSteps * 0.05)),
          ability: stage === 1 ? 'blight_surge' : 'curse',
          traitDesc: 'CORRUPTED BLIGHT SPAWN',
        };
      } else {
        tpl = base;
      }
    }

    this.activeEnemyTpl = tpl;
    this.enemyIsBoss = Boolean(tpl.isBoss);
    this.bossPhase2Triggered = false;
    this.enemyName = tpl.name;
    this.enemySpriteKey = tpl.spriteKey;
    this.enemyMaxHp = tpl.baseHp;
    this.enemyHp = this.enemyMaxHp;
    this.enemyAtk = tpl.baseAtk;
    this.enemyMaxTurns = tpl.attackTurns;
    this.enemyTurnCountdown = tpl.attackTurns;
    this.enemyWeakness = tpl.weakness;
    this.enemyWeaknessLabel = tpl.weaknessLabel;
    this.enemyAbility = tpl.ability;
    this.enemyTraitDesc = tpl.traitDesc;
    this.battleLog = this.enemyIsBoss
      ? `${isAct2 ? 'BLIGHT' : 'WARDEN'}: ${this.enemyName}!`
      : `R${realm.index + 1} ${stage + 1}/3: ${this.enemyName}`;
  }

  private seedInitialRealmHazards(): void {
    const realmIdx = this.save.currentRealmIndex;
    const isAct2 = this.save.act === 2;

    if (isAct2) {
      // Act II: Blight corruption tiles + stone locks right on entry!
      this.applyBoardHazard('blight', this.enemyIsBoss ? 2 : 1);
      if (this.enemyIsBoss) {
        this.applyBoardHazard('stone', 2);
      }
      return;
    }

    // Act I: Progressive hazard ramp across the 8 Realms
    if (realmIdx >= 6) {
      // Realm 7 (Ashen Wastes) & Realm 8 (Hollow Threshold): intensified corruption hazards!
      this.applyBoardHazard('stone', 2);
      this.applyBoardHazard('curse', 2);
    } else if (realmIdx >= 4) {
      // Realm 5 & 6: Stone + Curse hazards
      this.applyBoardHazard('stone', 1);
      this.applyBoardHazard('curse', 1);
    } else if (realmIdx >= 2) {
      // Realm 3 & 4: Stone-Locked tiles
      this.applyBoardHazard('stone', 1);
    }
  }

  private resetIdleHint(): void {
    this.idleTimer = 0;
    this.hintPair = null;
  }

  private triggerJuice(hitStopSec = 0.04, shakeSec = 0.14): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, hitStopSec);
    this.screenShakeTimer = Math.max(this.screenShakeTimer, shakeSec);
  }

  private addPop(text: string, x: number, y: number, inverted = false): void {
    this.pops.push({ text, x, y, ttl: 0.95, inverted });
    if (this.pops.length > 10) {
      this.pops.shift();
    }
  }

  private showBanner(title: string, sub: string, duration = 1.45): void {
    this.bannerTitle = title;
    this.bannerSub = sub;
    this.bannerTimer = duration;
  }

  // ============================================================================
  // MAIN UPDATE LOOP
  // ============================================================================

  public update(dt: number, input: InputState): void {
    this.elapsed += dt;

    if (this.mapToastTimer > 0) {
      this.mapToastTimer = Math.max(0, this.mapToastTimer - dt);
      if (this.mapToastTimer === 0) this.mapToast = null;
    }
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerTitle = null;
        this.bannerSub = null;
      }
    }
    if (this.comboBannerTimer > 0) {
      this.comboBannerTimer = Math.max(0, this.comboBannerTimer - dt);
      if (this.comboBannerTimer === 0) this.comboBannerText = null;
    }
    if (this.shuffleBannerTimer > 0) {
      this.shuffleBannerTimer = Math.max(0, this.shuffleBannerTimer - dt);
    }
    if (this.gearToastTimer > 0) {
      this.gearToastTimer = Math.max(0, this.gearToastTimer - dt);
      if (this.gearToastTimer === 0) this.gearToast = null;
    }
    if (this.roomToastTimer > 0) {
      this.roomToastTimer = Math.max(0, this.roomToastTimer - dt);
      if (this.roomToastTimer === 0) this.roomToast = null;
    }
    if (this.enemyShakeTimer > 0) this.enemyShakeTimer = Math.max(0, this.enemyShakeTimer - dt);
    if (this.playerShakeTimer > 0) this.playerShakeTimer = Math.max(0, this.playerShakeTimer - dt);
    if (this.screenShakeTimer > 0) this.screenShakeTimer = Math.max(0, this.screenShakeTimer - dt);

    if (this.flashFx) {
      this.flashFx.ttl -= dt;
      if (this.flashFx.ttl <= 0) this.flashFx = null;
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      this.pops[i].ttl -= dt;
      this.pops[i].y -= dt * 16;
      if (this.pops[i].ttl <= 0) this.pops.splice(i, 1);
    }

    if (this.mode === 'title') {
      this.updateTitle(input);
    } else if (this.mode === 'map') {
      this.updateWorldMap(input);
    } else if (this.mode === 'cutscene') {
      if (this.activeCutscene) {
        const done = updateCutscene(
          this.activeCutscene,
          dt,
          input,
          this.ctx?.audio ?? null,
          this.ctx?.haptics,
        );
        if (done) {
          this.activeCutscene = null;
        }
      }
    } else if (this.mode === 'credits') {
      this.updateCredits(dt, input);
    } else if (this.mode === 'expedition') {
      if (this.hitStopTimer > 0) {
        this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
        return;
      }
      this.updateExpedition(dt, input);
    } else if (this.mode === 'pause') {
      this.updatePause(input);
    } else if (this.mode === 'gear') {
      this.updateGear(input);
    } else if (this.mode === 'room') {
      this.updateRoom(input);
    }
  }

  private updatePause(input: InputState): void {
    const count = 5;
    if (input.justPressed.up || input.jogDelta > 0) {
      this.pauseCursor = (this.pauseCursor + count - 1) % count;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down || input.jogDelta < 0) {
      this.pauseCursor = (this.pauseCursor + 1) % count;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.b || input.justPressed.start) {
      this.ctx?.audio.playCancel();
      this.mode = 'expedition';
    } else if (input.justPressed.a || input.jogPressed) {
      this.ctx?.audio.playSelect();
      if (this.pauseCursor === 0) {
        this.mode = 'expedition';
      } else if (this.pauseCursor === 1) {
        this.gearReturnMode = 'expedition';
        this.mode = 'gear';
        this.gearToast = null;
      } else if (this.pauseCursor === 2) {
        this.openCuratorRoom();
      } else if (this.pauseCursor === 3) {
        this.openWorldMap();
      } else {
        this.mode = 'title';
        this.ctx?.audio.startBgm('title', 'normal');
      }
    }
  }

  private updateTitle(input: InputState): void {
    const items = this.getTitleMenuItems();
    const len = items.length;
    if (this.titleIndex >= len) this.titleIndex = 0;

    if (input.justPressed.up || input.jogDelta > 0) {
      this.titleIndex = (this.titleIndex + len - 1) % len;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down || input.jogDelta < 0) {
      this.titleIndex = (this.titleIndex + 1) % len;
      this.ctx?.audio.playMoveCursor();
    }

    if (input.justPressed.a || input.justPressed.start || input.jogPressed) {
      this.ctx?.audio.playSelect();
      this.ctx?.haptics(12);
      const picked = items[this.titleIndex];
      if (!picked) return;
      if (picked.id === 'act2') {
        this.save.act = 2;
        if (this.save.returnedRelicIds.length < 8) {
          this.save.currentRealmIndex = Math.max(0, 7 - this.save.returnedRelicIds.length);
        }
        this.openWorldMap('ACT II: RETURN THE SEALS');
      } else if (picked.id === 'act1' || picked.id === 'campaign') {
        if (picked.id === 'act1') this.save.act = 1;
        this.openWorldMap();
      } else if (picked.id === 'room') {
        this.openCuratorRoom();
      } else if (picked.id === 'gear') {
        this.gearReturnMode = 'title';
        this.mode = 'gear';
        this.gearToast = null;
      }
    }
  }

  private updateWorldMap(input: InputState): void {
    const stepDir =
      input.justPressed.right || input.justPressed.down || input.jogDelta < 0
        ? 1
        : input.justPressed.left || input.justPressed.up || input.jogDelta > 0
          ? -1
          : 0;

    if (stepDir !== 0) {
      this.mapCursor = (this.mapCursor + stepDir + REALMS.length) % REALMS.length;
      this.ctx?.audio.playMoveCursor();
      // Live preview of each realm's unique 16-bit theme as you browse the World Map!
      const previewRealm = getRealmByIndex(this.mapCursor);
      this.ctx?.audio.startBgm(previewRealm.bgmTrack, this.save.act === 2 ? 'act2' : 'normal');
    }

    if (input.justPressed.select) {
      this.ctx?.audio.playSelect();
      this.gearReturnMode = 'map';
      this.mode = 'gear';
      this.gearToast = null;
      return;
    }

    if (input.justPressed.start) {
      this.ctx?.audio.playSelect();
      this.openCuratorRoom();
      return;
    }

    if (input.justPressed.b) {
      this.ctx?.audio.playCancel();
      this.mode = 'title';
      this.ctx?.audio.startBgm('title', 'normal');
      return;
    }

    if (input.justPressed.a || input.jogPressed) {
      if (!this.isRealmUnlocked(this.mapCursor)) {
        this.ctx?.audio.playInvalid();
        this.ctx?.haptics([10, 15, 10]);
        this.mapToast =
          this.save.act === 2
            ? `RETURN SEAL IN REALM ${Math.max(1, 8 - this.save.returnedRelicIds.length)} FIRST`
            : `CLAIM RELIC IN REALM ${Math.min(8, this.save.claimedRelicIds.length + 1)} FIRST`;
        this.mapToastTimer = 2.0;
        return;
      }
      this.ctx?.audio.playSelect();
      this.ctx?.haptics(12);
      this.enterRealm(this.mapCursor);
    }
  }

  private updateCredits(dt: number, input: InputState): void {
    this.creditsScrollY -= dt * 19;
    const totalHeight = CREDITS_LINES.length * 13 + 30;
    const finishedScroll = this.creditsScrollY < -totalHeight;

    if (finishedScroll || input.justPressed.a || input.justPressed.start || input.jogPressed) {
      this.ctx?.audio.playSelect();
      this.ctx?.haptics(14);
      // Unlock & launch Act II: Return the Seals seamlessly with current gear and level!
      this.save.act2Unlocked = true;
      this.save.act = 2;
      this.save.currentRealmIndex = 7; // Start at Realm 8 (Hollow Threshold) -> Realm 1!
      this.save.realmStage = 0;
      const stats = computePlayerStats(this.save);
      this.save.hp = stats.maxHp;
      this.ctx?.requestSave();
      this.openWorldMap('ACT II UNLOCKED: RETURN SEALS!');
    }
  }

  private updateExpedition(dt: number, input: InputState): void {
    const anyInput =
      input.justPressed.up ||
      input.justPressed.down ||
      input.justPressed.left ||
      input.justPressed.right ||
      input.justPressed.a ||
      input.justPressed.b ||
      input.justPressed.select ||
      input.justPressed.start ||
      input.jogDelta !== 0 ||
      input.jogPressed;

    if (anyInput) {
      this.resetIdleHint();
    }

    // START opens in-LCD Pause / Camp Menu cleanly
    if (input.justPressed.start) {
      this.ctx?.audio.playSelect();
      this.pauseCursor = 0;
      this.mode = 'pause';
      return;
    }

    // SELECT toggles Quick-Info / Enemy Intel panel cleanly in battle
    if (input.justPressed.select) {
      this.tacticalTabIndex = this.tacticalTabIndex === 1 ? 0 : 1;
      this.battleLog =
        this.tacticalTabIndex === 1
          ? `WEAK: ${this.enemyWeaknessLabel}`
          : `ATK IN ${this.enemyTurnCountdown} // DMG ${this.enemyAtk}`;
      this.ctx?.audio.playMoveCursor();
      return;
    }

    // Knurled Jog Wheel in combat: cycle tactical sidebar tabs
    if (input.jogDelta !== 0) {
      const step = input.jogDelta > 0 ? -1 : 1;
      this.tacticalTabIndex =
        (this.tacticalTabIndex + step + TACTICAL_TABS.length) % TACTICAL_TABS.length;
      const activeTab = TACTICAL_TABS[this.tacticalTabIndex];
      if (activeTab === 'inspect') {
        this.battleLog = `WEAK: ${this.enemyWeaknessLabel}`;
      } else if (activeTab === 'skill-tonic') {
        this.battleLog = 'JOG PRESS: TONIC (25G)';
      } else if (activeTab === 'skill-shatter') {
        this.battleLog = 'JOG PRESS: PURGE (2 SHD)';
      } else {
        this.battleLog = `ATK IN ${this.enemyTurnCountdown} // DMG ${this.enemyAtk}`;
      }
    }

    // Inward Jog Wheel Press: fires charged BURST or active skill
    if (input.jogPressed && this.boardState === 'idle') {
      const activeTab = TACTICAL_TABS[this.tacticalTabIndex];
      if (this.relicCharge >= 100 && (activeTab === 'status' || activeTab === 'inspect')) {
        this.triggerRelicBurst();
        return;
      }
      if (activeTab === 'skill-tonic') {
        this.useArchivistTonic();
        return;
      }
      if (activeTab === 'skill-shatter') {
        this.useRunicShatter();
        return;
      }
      if (this.relicCharge >= 100) {
        this.triggerRelicBurst();
        return;
      }
      this.tacticalTabIndex = activeTab === 'inspect' ? 0 : 1;
      this.battleLog =
        this.tacticalTabIndex === 1
          ? `WEAK: ${this.enemyWeaknessLabel}`
          : `BURST ${Math.floor(this.relicCharge)}%`;
      this.ctx?.audio.playMoveCursor();
      return;
    }

    // --- Board Animation States ---
    if (this.boardState === 'swapping') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0 && this.pendingSwap) {
        const { r1, c1, r2, c2 } = this.pendingSwap;
        this.grid[r1][c1].offsetX = 0;
        this.grid[r1][c1].offsetY = 0;
        this.grid[r2][c2].offsetX = 0;
        this.grid[r2][c2].offsetY = 0;

        swapInPlace(this.grid, r1, c1, r2, c2);
        const cellA = this.grid[r1][c1];
        const cellB = this.grid[r2][c2];

        if (canTriggerSpecialSwap(cellA, cellB)) {
          this.comboCount = 1;
          this.executeSpecialSwap(r1, c1, r2, c2);
        } else {
          const analysis = analyzeMatches(this.grid, [
            { r: r2, c: c2 },
            { r: r1, c: c1 },
          ]);
          if (analysis.cells.length > 0) {
            this.comboCount = 1;
            this.resolveAnalysis(analysis);
          } else {
            swapInPlace(this.grid, r1, c1, r2, c2);
            const dx = (c2 - c1) * CELL_SIZE;
            const dy = (r2 - r1) * CELL_SIZE;
            this.grid[r1][c1].offsetX = dx * 0.65;
            this.grid[r1][c1].offsetY = dy * 0.65;
            this.grid[r2][c2].offsetX = -dx * 0.65;
            this.grid[r2][c2].offsetY = -dy * 0.65;
            this.boardState = 'reverting';
            this.stateTimer = 0.14;
            this.ctx?.audio.playInvalid();
            this.ctx?.haptics(8);
            this.battleLog = 'NO MATCH!';
          }
        }
      } else if (this.pendingSwap) {
        const p = 1 - Math.max(0, this.stateTimer / 0.12);
        const { r1, c1, r2, c2 } = this.pendingSwap;
        const dx = (c2 - c1) * CELL_SIZE * p;
        const dy = (r2 - r1) * CELL_SIZE * p;
        this.grid[r1][c1].offsetX = dx;
        this.grid[r1][c1].offsetY = dy;
        this.grid[r2][c2].offsetX = -dx;
        this.grid[r2][c2].offsetY = -dy;
      }
      return;
    }

    if (this.boardState === 'reverting') {
      this.stateTimer -= dt;
      if (this.pendingSwap) {
        const frac = Math.max(0, this.stateTimer / 0.14);
        const { r1, c1, r2, c2 } = this.pendingSwap;
        const dx = (c2 - c1) * CELL_SIZE * 0.65 * frac;
        const dy = (r2 - r1) * CELL_SIZE * 0.65 * frac;
        this.grid[r1][c1].offsetX = dx;
        this.grid[r1][c1].offsetY = dy;
        this.grid[r2][c2].offsetX = -dx;
        this.grid[r2][c2].offsetY = -dy;
      }
      if (this.stateTimer <= 0) {
        if (this.pendingSwap) {
          const { r1, c1, r2, c2 } = this.pendingSwap;
          this.grid[r1][c1].offsetX = 0;
          this.grid[r1][c1].offsetY = 0;
          this.grid[r2][c2].offsetX = 0;
          this.grid[r2][c2].offsetY = 0;
        }
        this.pendingSwap = null;
        this.boardState = 'idle';
      }
      return;
    }

    if (this.boardState === 'flashing') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        for (const sp of this.pendingSpawns) {
          const cell = this.grid[sp.r][sp.c];
          cell.matched = false;
          cell.kind = sp.kind;
          cell.special = sp.special;
          cell.hazard = 'none';
          cell.curseTurns = 0;
        }
        this.pendingSpawns = [];
        collapseAndRefill(this.grid, CELL_SIZE);
        this.boardState = 'falling';
      }
      return;
    }

    if (this.boardState === 'falling') {
      let stillMoving = false;
      const fallSpeed = 235 * dt;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const cell = this.grid[r][c];
          if (cell.offsetY < 0) {
            cell.offsetY = Math.min(0, cell.offsetY + fallSpeed);
            if (cell.offsetY < 0) stillMoving = true;
          }
        }
      }
      if (!stillMoving) {
        const cascade = analyzeMatches(this.grid);
        if (cascade.cells.length > 0) {
          this.comboCount++;
          this.resolveAnalysis(cascade);
        } else {
          this.finishPlayerTurn();
        }
      }
      return;
    }

    if (this.boardState === 'shuffling') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        shuffleNonLockedTiles(this.grid);
        this.boardState = 'idle';
        this.resetIdleHint();
        this.battleLog = 'BOARD SHUFFLED!';
        this.ctx?.audio.playSelect();
      }
      return;
    }

    // --- Idle Input & 5-Second Auto Hint ---
    this.idleTimer += dt;
    if (this.idleTimer >= IDLE_HINT_DELAY_SEC && !this.hintPair) {
      this.hintPair = findValidMovePair(this.grid);
    }

    if (input.justPressed.up) {
      this.cursorR = (this.cursorR + GRID_SIZE - 1) % GRID_SIZE;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down) {
      this.cursorR = (this.cursorR + 1) % GRID_SIZE;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.left) {
      this.cursorC = (this.cursorC + GRID_SIZE - 1) % GRID_SIZE;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.right) {
      this.cursorC = (this.cursorC + 1) % GRID_SIZE;
      this.ctx?.audio.playMoveCursor();
    }

    if (input.justPressed.a) {
      this.handleTileActivate(this.cursorR, this.cursorC);
    } else if (input.justPressed.b) {
      if (this.selectedCell) {
        this.selectedCell = null;
        this.ctx?.audio.playCancel();
      } else if (this.relicCharge >= 100) {
        this.triggerRelicBurst();
      } else {
        this.openWorldMap();
        this.ctx?.audio.playCancel();
      }
    }
  }

  private handleTileActivate(r: number, c: number): void {
    this.cursorR = r;
    this.cursorC = c;
    const target = this.grid[r][c];

    if (!isSwappable(target)) {
      this.ctx?.audio.playInvalid();
      this.ctx?.haptics(8);
      this.battleLog = 'STONE LOCKED! MATCH NEARBY';
      return;
    }

    if (!this.selectedCell) {
      this.selectedCell = { r, c };
      this.ctx?.audio.playSelect();
      return;
    }

    if (this.selectedCell.r === r && this.selectedCell.c === c) {
      this.selectedCell = null;
      this.ctx?.audio.playCancel();
      return;
    }

    const dist = Math.abs(this.selectedCell.r - r) + Math.abs(this.selectedCell.c - c);
    if (dist === 1) {
      this.pendingSwap = {
        r1: this.selectedCell.r,
        c1: this.selectedCell.c,
        r2: r,
        c2: c,
      };
      this.selectedCell = null;
      this.boardState = 'swapping';
      this.stateTimer = 0.12;
      this.ctx?.audio.playMoveCursor();
    } else {
      this.selectedCell = { r, c };
      this.ctx?.audio.playSelect();
    }
  }

  private useArchivistTonic(): void {
    const stats = computePlayerStats(this.save);
    if (this.save.gold < 25) {
      this.ctx?.audio.playInvalid();
      this.battleLog = 'NEED 25 GOLD FOR TONIC';
      return;
    }
    if (this.save.hp >= stats.maxHp) {
      this.ctx?.audio.playInvalid();
      this.battleLog = 'HP ALREADY FULL!';
      return;
    }
    this.save.gold -= 25;
    const heal = Math.min(stats.maxHp - this.save.hp, 18 + this.save.level * 2);
    this.save.hp += heal;
    this.ctx?.audio.playHeal();
    this.ctx?.haptics(12);
    this.addPop(`+${heal} HP`, 182, 108, true);
    this.battleLog = `TONIC HEALED +${heal} HP!`;
    this.ctx?.requestSave();
  }

  private useRunicShatter(): void {
    if (this.save.shards < 2) {
      this.ctx?.audio.playInvalid();
      this.battleLog = 'NEED 2 SHARDS TO PURGE';
      return;
    }
    let clearedHazards = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c].hazard !== 'none') {
          this.grid[r][c].hazard = 'none';
          this.grid[r][c].curseTurns = 0;
          clearedHazards++;
        }
      }
    }
    if (clearedHazards === 0) {
      this.ctx?.audio.playInvalid();
      this.battleLog = 'NO HAZARDS ON BOARD!';
      return;
    }
    this.save.shards -= 2;
    this.triggerJuice(0.04, 0.14);
    this.ctx?.audio.playRelicSparkle();
    this.ctx?.haptics([14, 18, 12]);
    this.addPop(`PURGED ${clearedHazards}!`, 66, 70, true);
    this.battleLog = `PURGED ${clearedHazards} HAZARDS!`;
    this.ctx?.requestSave();
  }

  private executeSpecialSwap(r1: number, c1: number, r2: number, c2: number): void {
    const a = this.grid[r1][c1];
    const b = this.grid[r2][c2];
    const seedCoords: Array<{ r: number; c: number }> = [
      { r: r1, c: c1 },
      { r: r2, c: c2 },
    ];
    const extraBeamRows: number[] = [];
    const extraBeamCols: number[] = [];
    const extraBombs: Array<{ r: number; c: number }> = [];
    let label = 'SPECIAL BLAST!';

    const isLine = (s: TileCell['special']) => s === 'line-h' || s === 'line-v';

    if (a.special === 'prism' && b.special === 'prism') {
      label = 'VOID SUPERNOVA!';
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) seedCoords.push({ r, c });
      }
    } else if (a.special === 'prism' || b.special === 'prism') {
      const other = a.special === 'prism' ? b : a;
      const targetKind = other.kind;
      const upgradeSpecial = other.special !== 'none' ? other.special : null;
      label = upgradeSpecial ? 'PRISM OVERDRIVE!' : 'VOID PRISM CLEAR!';
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (this.grid[r][c].kind === targetKind) {
            if (upgradeSpecial && this.grid[r][c].special === 'none') {
              this.grid[r][c].special = upgradeSpecial;
            }
            seedCoords.push({ r, c });
          }
        }
      }
    } else if ((isLine(a.special) && b.special === 'bomb') || (a.special === 'bomb' && isLine(b.special))) {
      label = '3-ROW CROSS BLAST!';
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r2 + dr;
        if (rr >= 0 && rr < GRID_SIZE) {
          extraBeamRows.push(rr);
          for (let cc = 0; cc < GRID_SIZE; cc++) seedCoords.push({ r: rr, c: cc });
        }
      }
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c2 + dc;
        if (cc >= 0 && cc < GRID_SIZE) {
          extraBeamCols.push(cc);
          for (let rr = 0; rr < GRID_SIZE; rr++) seedCoords.push({ r: rr, c: cc });
        }
      }
      extraBombs.push({ r: r2, c: c2 });
    } else if (a.special === 'bomb' && b.special === 'bomb') {
      label = 'MEGA RELIC BOMB!';
      extraBombs.push({ r: r2, c: c2 });
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const rr = r2 + dr;
          const cc = c2 + dc;
          if (rr >= 0 && rr < GRID_SIZE && cc >= 0 && cc < GRID_SIZE) {
            seedCoords.push({ r: rr, c: cc });
          }
        }
      }
    } else if (isLine(a.special) && isLine(b.special)) {
      label = 'CROSS CLEAVER!';
      extraBeamRows.push(r2);
      extraBeamCols.push(c2);
      for (let cc = 0; cc < GRID_SIZE; cc++) seedCoords.push({ r: r2, c: cc });
      for (let rr = 0; rr < GRID_SIZE; rr++) seedCoords.push({ r: rr, c: c2 });
    }

    const expanded = expandMatchEffects(this.grid, seedCoords);
    this.flashFx = {
      beamRows: [...new Set([...extraBeamRows, ...expanded.beamRows])],
      beamCols: [...new Set([...extraBeamCols, ...expanded.beamCols])],
      bombCenters: [...extraBombs, ...expanded.bombCenters],
      ttl: 0.24,
    };
    this.pendingSpawns = [];
    this.triggerJuice(0.045, 0.22);
    this.ctx?.haptics([16, 20, 14]);
    this.addPop(label, 66, 56, true);
    this.applyClearedTiles(
      expanded.cleared,
      false,
      label,
      expanded.stoneCracked,
      expanded.cursesCleansed,
      expanded.blightsPurged,
    );
  }

  private resolveAnalysis(analysis: ReturnType<typeof analyzeMatches>): void {
    const expanded = expandMatchEffects(this.grid, analysis.cells);

    if (
      expanded.beamRows.length > 0 ||
      expanded.beamCols.length > 0 ||
      expanded.bombCenters.length > 0
    ) {
      this.flashFx = {
        beamRows: expanded.beamRows,
        beamCols: expanded.beamCols,
        bombCenters: expanded.bombCenters,
        ttl: 0.22,
      };
    }

    const spawnKeys = new Set(analysis.spawns.map((s) => cellKey(s.r, s.c)));
    this.pendingSpawns = analysis.spawns;

    for (const sp of analysis.spawns) {
      const px = BOARD_X + sp.c * CELL_SIZE + 10;
      const py = BOARD_Y + sp.r * CELL_SIZE;
      const spName =
        sp.special === 'prism'
          ? 'VOID PRISM!'
          : sp.special === 'bomb'
            ? 'RELIC BOMB!'
            : 'CLEAVER!';
      this.addPop(spName, px, py, true);
      this.ctx?.audio.playRelicSparkle();
    }

    if (analysis.isBigMatch || expanded.triggeredSpecials > 0 || this.comboCount >= 2) {
      this.triggerJuice(0.04, 0.16);
      this.ctx?.haptics(14);
    }

    this.applyClearedTiles(
      expanded.cleared,
      false,
      undefined,
      expanded.stoneCracked,
      expanded.cursesCleansed,
      expanded.blightsPurged,
      spawnKeys,
    );
  }

  private triggerRelicBurst(): void {
    this.relicCharge = 0;
    this.comboCount = 2;
    this.selectedCell = null;
    this.resetIdleHint();

    const kindCount = [0, 0, 0, 0, 0, 0];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        kindCount[this.grid[r][c].kind]++;
      }
    }
    let bestKind: TileKind = 0;
    for (let k = 1; k < 6; k++) {
      if (kindCount[k] > kindCount[bestKind]) bestKind = k as TileKind;
    }

    const seed: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c].kind === bestKind || this.grid[r][c].hazard !== 'none') {
          seed.push({ r, c });
        }
      }
    }

    const expanded = expandMatchEffects(this.grid, seed);
    this.pendingSpawns = [];
    this.triggerJuice(0.045, 0.24);
    this.ctx?.audio.playLevelUp();
    this.ctx?.haptics([20, 24, 14]);
    this.addPop('RELIC BURST!', 66, 62, true);
    this.applyClearedTiles(
      expanded.cleared,
      true,
      'RELIC BURST UNLEASHED!',
      expanded.stoneCracked,
      expanded.cursesCleansed,
      expanded.blightsPurged,
    );
  }

  private applyClearedTiles(
    cleared: Array<{ r: number; c: number; kind: TileKind }>,
    isBurst: boolean,
    overrideLog?: string,
    stoneCracked = 0,
    cursesCleansed = 0,
    blightsPurged = 0,
    spawnKeys?: Set<string>,
  ): void {
    const counts: Record<TileKind, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const m of cleared) {
      this.grid[m.r][m.c].matched = true;
      if (!spawnKeys?.has(cellKey(m.r, m.c))) {
        this.grid[m.r][m.c].special = 'none';
      }
      this.grid[m.r][m.c].hazard = 'none';
      this.grid[m.r][m.c].curseTurns = 0;
      counts[m.kind]++;
    }

    const stats = computePlayerStats(this.save);
    const mult = 1 + (this.comboCount - 1) * 0.5;
    const logs: string[] = [];

    if (this.comboCount >= 2) {
      const multLabel = `X${mult.toFixed(1)}`;
      this.comboBannerText = `${this.comboCount}X CHAIN (${multLabel})`;
      this.comboBannerTimer = 0.85;
      this.addPop(`${multLabel}!`, 66, 46, true);
    }

    // 0: Swords -> Physical Damage
    if (counts[0] > 0 || isBurst) {
      const hitsWeak = this.enemyWeakness === 0 && counts[0] > 0;
      const isCrit = hitsWeak || counts[0] >= 4 || isBurst;
      const weakBonus = hitsWeak ? 1.35 : 1.0;
      const dmg = Math.max(
        1,
        Math.round((counts[0] * 0.58 + (isBurst ? 2.4 : 0)) * stats.atk * mult * weakBonus),
      );
      this.enemyHp = Math.max(0, this.enemyHp - dmg);
      this.enemyShakeTimer = 0.25;
      if (isCrit) {
        this.triggerJuice(0.04, 0.16);
        this.addPop(`CRIT -${dmg}`, 182, 42, true);
        logs.push(`CRIT ${dmg}!`);
      } else {
        this.addPop(`-${dmg}`, 182, 46);
        logs.push(`${dmg} DMG`);
      }
      this.ctx?.audio.playHit(isCrit || dmg >= 14);
    }

    // 1: Shields -> Armor/Block
    if (counts[1] > 0) {
      const blk = Math.round((counts[1] * 1.4 + stats.def * 0.85) * mult);
      this.playerBlock = Math.min(stats.maxHp, this.playerBlock + blk);
      this.addPop(`+${blk} BLK`, 182, 108);
      logs.push(`+${blk} BLK`);
      this.ctx?.audio.playShield();
    }

    // 2: Potions -> Restore HP
    if (counts[2] > 0) {
      const heal = Math.round((counts[2] * 2.6 + this.save.level) * mult);
      this.save.hp = Math.min(stats.maxHp, this.save.hp + heal);
      this.addPop(`+${heal} HP`, 182, 96);
      logs.push(`+${heal} HP`);
      this.ctx?.audio.playHeal();
    }

    // 3: Relic Gems -> Shards + BURST Charge (+ bonus damage if weak to Relic)
    if (counts[3] > 0) {
      const gainedShards = Math.max(1, Math.floor(counts[3] / 3) + (this.comboCount >= 2 ? 1 : 0));
      this.save.shards += gainedShards;
      this.relicCharge = Math.min(100, this.relicCharge + counts[3] * 15);
      if (this.enemyWeakness === 3) {
        const relicDmg = Math.max(2, Math.round(counts[3] * stats.atk * 0.48 * mult));
        this.enemyHp = Math.max(0, this.enemyHp - relicDmg);
        this.enemyShakeTimer = 0.2;
        this.addPop(`CRIT -${relicDmg}`, 182, 54, true);
      }
      this.addPop(`+${gainedShards} SHD`, 66, 72);
      logs.push(`+${gainedShards} SHD`);
      this.ctx?.audio.playRelicSparkle();
    }

    // 4: Tomes -> XP + Arcane Strike
    if (counts[4] > 0) {
      const xpGain = Math.round(counts[4] * 3.2 * mult);
      const weakBonus = this.enemyWeakness === 4 ? 1.45 : 1.0;
      const arcaneDmg = Math.max(1, Math.round(counts[4] * 1.6 * mult * weakBonus));
      this.enemyHp = Math.max(0, this.enemyHp - arcaneDmg);
      this.enemyShakeTimer = 0.2;
      if (this.enemyWeakness === 4) {
        this.addPop(`CRIT -${arcaneDmg}`, 182, 52, true);
      }
      this.grantXp(xpGain);
      logs.push(`+${xpGain} XP`);
    }

    // 5: Coins -> Gold
    if (counts[5] > 0) {
      const goldGain = Math.round((counts[5] * 3.2 + this.save.currentRealmIndex + 1) * mult);
      this.save.gold += goldGain;
      this.addPop(`+${goldGain}G`, 66, 92);
      logs.push(`+${goldGain}G`);
    }

    if (blightsPurged > 0) {
      this.save.shards += blightsPurged;
      this.addPop('BLIGHT PURGED!', 66, 100, true);
    }
    if (cursesCleansed > 0) {
      this.save.shards += cursesCleansed;
      this.addPop('CLEANSED!', 66, 110, true);
    }
    if (stoneCracked > 0) {
      this.addPop('CRACKED!', 66, 120);
    }

    if (!isBurst) {
      this.relicCharge = Math.min(100, this.relicCharge + cleared.length * 4);
    }

    this.ctx?.audio.playCombo(this.comboCount);
    if (this.comboCount >= 2) this.ctx?.haptics(12);

    this.battleLog =
      overrideLog ??
      (this.comboCount > 1
        ? `X${mult.toFixed(1)} CHAIN! ${logs.slice(0, 2).join(' ')}`
        : logs.slice(0, 2).join(' // ') || 'MATCHED!');

    this.boardState = 'flashing';
    this.stateTimer = 0.21;
  }

  private grantXp(amount: number): void {
    this.save.xp += amount;
    let needed = xpForNextLevel(this.save.level);
    while (this.save.xp >= needed) {
      this.save.xp -= needed;
      this.save.level++;
      const stats = computePlayerStats(this.save);
      this.save.hp = stats.maxHp;
      this.showBanner(`LEVEL UP! LV ${this.save.level}`, 'FULL HP + STATS UP!', 1.5);
      this.ctx?.audio.playLevelUp();
      this.ctx?.haptics([14, 24, 14]);
      needed = xpForNextLevel(this.save.level);
    }
  }

  private applyBoardHazard(type: 'stone' | 'curse' | 'blight', count: number): number {
    const candidates: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c].hazard === 'none' && this.grid[r][c].special === 'none') {
          candidates.push({ r, c });
        }
      }
    }
    let placed = 0;
    for (let i = 0; i < count && candidates.length > 0; i++) {
      const idx = Math.floor(Math.random() * candidates.length);
      const pick = candidates.splice(idx, 1)[0];
      this.grid[pick.r][pick.c].hazard = type;
      this.grid[pick.r][pick.c].curseTurns = type === 'curse' ? 3 : type === 'blight' ? 2 : 0;
      placed++;
    }
    return placed;
  }

  private tickBoardHazards(): void {
    let curseHits = 0;
    let blightTicked = false;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        if (cell.hazard === 'curse') {
          cell.curseTurns--;
          if (cell.curseTurns <= 0) {
            curseHits++;
            cell.curseTurns = 3;
          }
        } else if (cell.hazard === 'blight') {
          cell.curseTurns--;
          if (cell.curseTurns <= 0) {
            blightTicked = true;
            cell.curseTurns = 2;
          }
        }
      }
    }

    if (blightTicked) {
      const spread = spreadBlightTiles(this.grid, 5);
      if (spread > 0) {
        this.addPop('BLIGHT SPREAD!', 66, 78, true);
        this.battleLog = 'BLIGHT CORRUPTION SPREAD!';
      }
    }

    if (curseHits > 0) {
      const chip = curseHits * (2 + Math.floor((this.save.currentRealmIndex + 1) / 2));
      this.save.hp = Math.max(1, this.save.hp - chip);
      this.playerShakeTimer = 0.18;
      this.addPop(`CURSE -${chip}`, 182, 118, true);
      this.battleLog = `CURSE DEALT -${chip} HP!`;
      this.ctx?.audio.playInvalid();
    }
  }

  private checkDeadlockOrReturnIdle(): void {
    this.pendingSwap = null;
    if (findValidMovePair(this.grid) === null) {
      this.boardState = 'shuffling';
      this.stateTimer = 0.72;
      this.shuffleBannerTimer = 0.82;
      this.battleLog = 'NO MOVES // SHUFFLING';
      this.ctx?.audio.playCartEject();
      this.ctx?.haptics([10, 18, 10]);
    } else {
      this.boardState = 'idle';
      this.resetIdleHint();
    }
  }

  private finishPlayerTurn(): void {
    const realm = this.getCurrentRealm();
    const tpl = this.activeEnemyTpl ?? realm.vanguards[0];

    // Check Enemy Defeat!
    if (this.enemyHp <= 0) {
      this.save.defeatedCount++;
      this.save.gold += tpl.goldReward;
      this.save.shards += tpl.shardReward;
      this.grantXp(tpl.xpReward);
      this.ctx?.audio.playVictory();
      this.ctx?.haptics([12, 20, 12]);

      const stats = computePlayerStats(this.save);
      this.save.hp = Math.min(stats.maxHp, this.save.hp + Math.round(stats.maxHp * 0.25));
      this.playerBlock = 0;
      this.pendingSwap = null;

      // Stage 0 -> Stage 1 (Vanguard 2)
      if (this.save.realmStage === 0) {
        this.save.realmStage = 1;
        this.save.floor = realm.index * 3 + 2;
        this.save.bestFloor = Math.max(this.save.bestFloor, this.save.floor);
        this.spawnEncounterForCurrentStage();
        this.showBanner('VANGUARD CLEARED!', `+${tpl.goldReward}G +${tpl.shardReward} SHD`, 1.25);
        this.ctx?.requestSave();
        this.checkDeadlockOrReturnIdle();
        return;
      }

      // Stage 1 -> Stage 2 (Warden / Blight Boss Confrontation Cutscene -> Boss Fight!)
      if (this.save.realmStage === 1) {
        this.save.realmStage = 2;
        this.save.floor = realm.index * 3 + 3;
        this.save.bestFloor = Math.max(this.save.bestFloor, this.save.floor);
        this.ctx?.requestSave();

        const beats = this.save.act === 2 ? realm.act2BossIntro : realm.act1WardenIntro;
        const subtitle = this.save.act === 2 ? 'BLIGHT BOSS' : 'WARDEN';
        this.activeCutscene = createCutscene(
          realm,
          this.save.act,
          subtitle,
          beats,
          this.ctx?.audio ?? null,
          () => {
            this.mode = 'expedition';
            this.grid = generatePlayableGrid();
            this.boardState = 'idle';
            this.selectedCell = null;
            this.spawnEncounterForCurrentStage();
            this.seedInitialRealmHazards();
            // Dedicated 16-bit Boss Battle Theme via console audio bus!
            this.ctx?.audio.playBossTheme(this.save.act === 2 ? 'blight' : 'warden');
          },
        );
        this.mode = 'cutscene';
        return;
      }

      // Stage 2 Defeated -> REALM WARDEN / BLIGHT BOSS VICTORY!
      this.ctx?.audio.playVictoryFanfare();
      this.handleRealmBossDefeated(realm);
      return;
    }

    // Multi-Stage Act II Blight Boss Surge at <= 50% HP!
    if (
      this.save.act === 2 &&
      this.enemyIsBoss &&
      !this.bossPhase2Triggered &&
      this.enemyHp <= this.enemyMaxHp * 0.5
    ) {
      this.bossPhase2Triggered = true;
      this.enemyAtk += 3;
      this.triggerJuice(0.05, 0.24);
      this.applyBoardHazard('blight', 2);
      this.applyBoardHazard('stone', 1);
      this.showBanner('PHASE II: BLIGHT SURGE!', 'ATK +3 // BOARD CORRUPTED!', 1.5);
      this.addPop('PHASE II!', 182, 34, true);
      this.ctx?.audio.playHit(true);
      this.ctx?.haptics([18, 22, 18]);
    }

    // Tick Curse & Blight tiles
    this.tickBoardHazards();

    // Decrement Enemy Turn Counter
    this.enemyTurnCountdown--;
    if (this.enemyTurnCountdown <= 0) {
      this.enemyTurnCountdown = this.enemyMaxTurns;
      const stats = computePlayerStats(this.save);
      const rawDmg = Math.max(1, this.enemyAtk - Math.floor(stats.def * 0.45));
      const blocked = Math.min(this.playerBlock, rawDmg);
      this.playerBlock -= blocked;
      const finalDmg = rawDmg - blocked;

      this.save.hp = Math.max(0, this.save.hp - finalDmg);
      this.playerShakeTimer = 0.26;
      this.triggerJuice(0.04, 0.16);
      this.ctx?.audio.playHit(finalDmg >= 8);
      this.ctx?.haptics([14, 18, 12]);

      if (finalDmg > 0) {
        this.addPop(`-${finalDmg} HP`, 182, 112, true);
      } else {
        this.addPop('BLOCKED!', 182, 112);
      }

      let hazardNote = '';
      if (this.enemyAbility === 'blight_surge') {
        const b = this.applyBoardHazard('blight', this.bossPhase2Triggered ? 2 : 1);
        const s = this.applyBoardHazard('stone', 1);
        if (b + s > 0) hazardNote = ' +BLIGHT!';
      } else if (this.enemyAbility === 'vault_crush') {
        const s = this.applyBoardHazard('stone', 1);
        const c = this.applyBoardHazard('curse', 1);
        if (s + c > 0) hazardNote = ' +STONE/CURSE!';
      } else if (this.enemyAbility === 'petrify') {
        const s = this.applyBoardHazard('stone', this.enemyIsBoss ? 2 : 1);
        if (s > 0) hazardNote = ' +STONE!';
      } else if (this.enemyAbility === 'curse') {
        const c = this.applyBoardHazard('curse', this.enemyIsBoss ? 2 : 1);
        if (c > 0) hazardNote = ' +CURSE!';
      }

      this.battleLog =
        finalDmg > 0
          ? `${this.enemyName} HIT -${finalDmg}!${hazardNote}`
          : `BLOCKED ${blocked} DMG!${hazardNote}`;

      if (this.save.hp <= 0) {
        this.save.hp = stats.maxHp;
        this.playerBlock = 0;
        this.relicCharge = 0;
        this.save.realmStage = 0;
        this.ctx?.audio.playGameOver();
        this.showBanner('DEFEATED!', 'RETREATING TO CAMP...', 1.7);
        this.ctx?.requestSave();
        this.openWorldMap('RECOVERED AT CAMP');
        return;
      }
    }

    this.ctx?.requestSave();
    this.checkDeadlockOrReturnIdle();
  }

  private handleRealmBossDefeated(realm: RealmDefinition): void {
    const stats = computePlayerStats(this.save);
    this.save.hp = stats.maxHp;
    this.save.realmStage = 0;

    if (this.save.act === 1) {
      // ACT I: Claim the Realm's Relic (Ward) & Play Aftermath Cutscene!
      if (!this.save.claimedRelicIds.includes(realm.relic.id)) {
        this.save.claimedRelicIds.push(realm.relic.id);
      }
      this.ctx?.requestSave();

      const isFinalAct1Realm = realm.index === 7;
      this.activeCutscene = createCutscene(
        realm,
        1,
        isFinalAct1Realm ? 'THE TRUTH' : 'RELIC CLAIMED',
        realm.act1Aftermath,
        this.ctx?.audio ?? null,
        () => {
          if (isFinalAct1Realm) {
            // Brief 2-Bit Credits Roll -> Unlocks Act II: Return the Seals!
            this.mode = 'credits';
            this.creditsScrollY = SCREEN_HEIGHT + 12;
            this.ctx?.audio.startBgm('credits', 'normal');
          } else {
            this.save.currentRealmIndex = Math.min(7, realm.index + 1);
            this.ctx?.requestSave();
            this.openWorldMap(`CLAIMED ${realm.relic.name}!`);
          }
        },
      );
      this.mode = 'cutscene';
      return;
    }

    // ACT II: Return the Seal to its Shattered Shrine & Heal the Realm!
    if (!this.save.returnedRelicIds.includes(realm.relic.id)) {
      this.save.returnedRelicIds.push(realm.relic.id);
    }

    const isTrueEnding = realm.index === 0;
    if (isTrueEnding) {
      this.save.trueEndingReached = true;
    }
    this.ctx?.requestSave();

    this.activeCutscene = createCutscene(
      realm,
      2,
      isTrueEnding ? 'TRUE ENDING' : 'SEAL RESTORED',
      realm.act2Aftermath,
      this.ctx?.audio ?? null,
      () => {
        if (isTrueEnding) {
          // Open the empty sunlit Curator's Room with the single engraved plaque!
          this.openCuratorRoom();
        } else {
          this.save.currentRealmIndex = Math.max(0, realm.index - 1);
          this.ctx?.requestSave();
          this.openWorldMap(`${realm.shortName} HEALED!`);
        }
      },
    );
    this.mode = 'cutscene';
  }

  private updateGear(input: InputState): void {
    const slots: GearSlot[] = ['weapon', 'armor', 'talisman'];
    const currentSlot = slots[this.gearSlotIndex];
    const items = GEAR_CATALOG.filter((g) => g.slot === currentSlot);

    if (input.justPressed.left) {
      this.gearSlotIndex = (this.gearSlotIndex + 2) % 3;
      this.gearItemIndex = 0;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.right) {
      this.gearSlotIndex = (this.gearSlotIndex + 1) % 3;
      this.gearItemIndex = 0;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.up || input.jogDelta > 0) {
      this.gearItemIndex = (this.gearItemIndex + items.length - 1) % items.length;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down || input.jogDelta < 0) {
      this.gearItemIndex = (this.gearItemIndex + 1) % items.length;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.a || input.jogPressed) {
      const item = items[this.gearItemIndex];
      if (!item) return;
      const owned = this.save.ownedGearIds.includes(item.id);
      if (owned) {
        this.save.equipped[currentSlot] = item.id;
        this.gearToast = `EQUIPPED ${item.name}`;
        this.gearToastTimer = 1.4;
        this.ctx?.audio.playSelect();
        this.ctx?.requestSave();
      } else if (this.save.gold >= item.goldCost && this.save.shards >= item.shardCost) {
        this.save.gold -= item.goldCost;
        this.save.shards -= item.shardCost;
        this.save.ownedGearIds.push(item.id);
        this.save.equipped[currentSlot] = item.id;
        const stats = computePlayerStats(this.save);
        this.save.hp = Math.min(stats.maxHp, this.save.hp + item.hpBonus);
        this.gearToast = `FORGED ${item.name}!`;
        this.gearToastTimer = 1.6;
        this.ctx?.audio.playLevelUp();
        this.ctx?.haptics([12, 20, 12]);
        this.ctx?.requestSave();
      } else {
        this.gearToast = 'NEED MORE GOLD / SHARDS';
        this.gearToastTimer = 1.4;
        this.ctx?.audio.playInvalid();
      }
    } else if (input.justPressed.b || input.justPressed.select || input.justPressed.start) {
      this.ctx?.audio.playCancel();
      if (this.gearReturnMode === 'expedition') {
        this.mode = 'expedition';
      } else if (this.gearReturnMode === 'title') {
        this.mode = 'title';
      } else {
        this.openWorldMap();
      }
    }
  }

  private updateRoom(input: InputState): void {
    const count = REALM_RELICS.length;
    if (!this.save.trueEndingReached) {
      if (input.justPressed.left || input.justPressed.up || input.jogDelta > 0) {
        this.roomIndex = (this.roomIndex + count - 1) % count;
        this.ctx?.audio.playMoveCursor();
      } else if (input.justPressed.right || input.justPressed.down || input.jogDelta < 0) {
        this.roomIndex = (this.roomIndex + 1) % count;
        this.ctx?.audio.playMoveCursor();
      }
    }

    if (input.justPressed.b || input.justPressed.start) {
      this.ctx?.audio.playCancel();
      this.mode = 'title';
      this.ctx?.audio.startBgm('title', 'normal');
    }
  }

  // ============================================================================
  // 2-BIT DISPLAY RENDERER (240x160 STRICT 4-SHADE PALETTE)
  // ============================================================================

  public render(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    if (this.mode === 'title') {
      this.renderTitle(ctx, palette);
    } else if (this.mode === 'map') {
      this.renderWorldMap(ctx, palette);
    } else if (this.mode === 'cutscene' && this.activeCutscene) {
      renderCutscene(ctx, palette, this.activeCutscene);
    } else if (this.mode === 'credits') {
      this.renderCredits(ctx, palette);
    } else if (this.mode === 'expedition') {
      this.renderExpedition(ctx, palette);
    } else if (this.mode === 'pause') {
      this.renderExpedition(ctx, palette);
      this.renderPause(ctx, palette);
    } else if (this.mode === 'gear') {
      this.renderGear(ctx, palette);
    } else if (this.mode === 'room') {
      renderCuratorRoom(ctx, palette, this.save, this.roomIndex, this.elapsed, this.roomToast);
    }
  }

  private renderPause(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    drawDitherRect(ctx, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, palette, 2, 3);
    drawBox(ctx, 42, 22, SCREEN_WIDTH - 84, 114, palette, 0, 3, 2);
    drawRect(ctx, 44, 24, SCREEN_WIDTH - 88, 13, palette, 3);
    drawMiniText(ctx, 'CAMP // PAUSED', SCREEN_WIDTH / 2, 28, palette, 0, 'center');

    const pauseItems = [
      'RESUME BATTLE',
      'FORGE & GEAR',
      "CURATOR'S ROOM",
      'WORLD MAP',
      'TITLE SCREEN',
    ];
    pauseItems.forEach((label, idx) => {
      const y = 43 + idx * 17;
      const sel = idx === this.pauseCursor;
      drawBox(ctx, 52, y, SCREEN_WIDTH - 104, 14, palette, sel ? 3 : 0, sel ? 3 : 2);
      drawMiniText(
        ctx,
        sel ? `> ${label} <` : label,
        SCREEN_WIDTH / 2,
        y + 4,
        palette,
        sel ? 0 : 3,
        'center',
      );
    });

    // Dynamic 1-line micro-footer inside LCD
    drawRect(ctx, 0, SCREEN_HEIGHT - 13, SCREEN_WIDTH, 13, palette, 3);
    drawMiniText(
      ctx,
      'UP/DN/JOG:NAV  A:SELECT  B/STRT:RESUME',
      SCREEN_WIDTH / 2,
      SCREEN_HEIGHT - 9,
      palette,
      0,
      'center',
    );
  }

  private renderTitle(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    const decay = getWorldDecayLevel(this.save);
    clearScreen(ctx, palette, 0);
    drawDitherRect(
      ctx,
      0,
      0,
      SCREEN_WIDTH,
      SCREEN_HEIGHT,
      palette,
      decay >= 6 ? 1 : 0,
      decay >= 6 ? 2 : 1,
    );

    drawBox(ctx, 8, 8, SCREEN_WIDTH - 16, SCREEN_HEIGHT - 16, palette, 0, 3, 2);
    drawRect(ctx, 10, 10, SCREEN_WIDTH - 20, 13, palette, 3);
    drawMiniText(
      ctx,
      this.save.trueEndingReached
        ? 'AA-001 // TRUE ENDING'
        : this.save.act2Unlocked
          ? 'AA-001 // ACT II UNLOCKED'
          : 'AA-001 // 8-REALM CAMPAIGN',
      SCREEN_WIDTH / 2,
      14,
      palette,
      0,
      'center',
    );

    // Emblem
    const bob = Math.round(Math.sin(this.elapsed * 3) * 1.5);
    drawSprite(ctx, TILE_SPRITES[0], 26, 30 + bob, palette, 2);
    drawSprite(ctx, TILE_SPRITES[3], 108, 28 - bob, palette, 2);
    drawSprite(ctx, TILE_SPRITES[1], 190, 30 + bob, palette, 2);

    drawText(ctx, 'RELIC KEEPER', SCREEN_WIDTH / 2, 54, palette, 3, 2, 'center');
    drawMiniText(
      ctx,
      `LV.${this.save.level}  WARDS:${this.save.claimedRelicIds.length}/8  WORLD:${WORLD_STATUS_LABELS[decay]}`,
      SCREEN_WIDTH / 2,
      72,
      palette,
      2,
      'center',
    );

    const items = this.getTitleMenuItems();
    const startY = items.length >= 4 ? 83 : 90;
    const stepY = items.length >= 4 ? 14 : 16;

    items.forEach((item, idx) => {
      const y = startY + idx * stepY;
      const sel = idx === this.titleIndex;
      if (sel) {
        drawRect(ctx, 30, y - 2, SCREEN_WIDTH - 60, 12, palette, 3);
        drawMiniText(ctx, `> ${item.label} <`, SCREEN_WIDTH / 2, y + 1, palette, 0, 'center');
      } else {
        drawMiniText(ctx, item.label, SCREEN_WIDTH / 2, y + 1, palette, 3, 'center');
      }
    });

    drawMiniText(
      ctx,
      'D-PAD/JOG:MOVE  A:SELECT  SYS:OS',
      SCREEN_WIDTH / 2,
      SCREEN_HEIGHT - 16,
      palette,
      2,
      'center',
    );
  }

  private renderWorldMap(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    const decay = getWorldDecayLevel(this.save);
    clearScreen(ctx, palette, 0);

    // --- Top Map Status HUD (y=0..14) ---
    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    drawMiniText(
      ctx,
      this.save.act === 2 ? 'ACT II: RETURN SEALS' : 'ACT I: 8 REALMS',
      5,
      4,
      palette,
      0,
    );
    drawMiniText(
      ctx,
      this.save.trueEndingReached
        ? 'WORLD: RESTORED'
        : `WORLD: ${WORLD_STATUS_LABELS[decay]}`,
      SCREEN_WIDTH - 5,
      4,
      palette,
      0,
      'right',
    );

    // --- Map Canvas Area (y=14..122) with Progressive World Decay! ---
    const mx = 4;
    const my = 16;
    const mw = SCREEN_WIDTH - 8;
    const mh = 104;
    drawBox(ctx, mx, my, mw, mh, palette, decay >= 6 ? 2 : 0, 3);

    // Background sky & ocean dither darkens progressively with world decay (0 -> 8)
    if (decay <= 1) {
      drawDitherRect(ctx, mx + 2, my + 2, mw - 4, mh - 4, palette, 0, 1);
    } else if (decay <= 4) {
      drawDitherRect(ctx, mx + 2, my + 2, mw - 4, mh - 4, palette, 1, 2);
    } else {
      drawDitherRect(ctx, mx + 2, my + 2, mw - 4, mh - 4, palette, 2, 3);
    }

    // Continental landmass silhouette
    drawBox(ctx, 14, 34, 212, 76, palette, decay >= 5 ? 2 : 1, decay >= 6 ? 3 : 2);
    drawRect(ctx, 18, 42, 198, 60, palette, decay >= 6 ? 2 : 0);

    // Dotted Expedition Trail connecting Realms 1 -> 8
    for (let i = 0; i < REALMS.length - 1; i++) {
      const a = REALMS[i];
      const b = REALMS[i + 1];
      for (let step = 1; step <= 6; step++) {
        const px = Math.round(a.mapX + ((b.mapX - a.mapX) * step) / 7);
        const py = Math.round(a.mapY + ((b.mapY - a.mapY) * step) / 7);
        drawRect(ctx, px, py, 2, 2, palette, 3);
      }
    }

    // Progressive World Decay Visuals on the Map!
    // Decay >= 4: Falling volcanic/blight ash across the continent
    if (decay >= 4) {
      const ashCount = 8 + (decay - 4) * 6;
      for (let i = 0; i < ashCount; i++) {
        const ax = mx + 4 + ((i * 29 + Math.floor(this.elapsed * 12)) % (mw - 8));
        const ay = my + 4 + ((i * 19 + Math.floor(this.elapsed * 18)) % (mh - 8));
        drawRect(ctx, ax, ay, 2, 2, palette, i % 2 === 0 ? 0 : 3);
      }
    }
    // Decay >= 6: Fractured static cracks splitting across the realm map!
    if (decay >= 6) {
      const cracks = decay >= 8 ? 3 : 2;
      for (let c = 0; c < cracks; c++) {
        const sx = 46 + c * 62;
        const sy = 22 + c * 18;
        for (let k = 0; k < 12; k++) {
          drawRect(ctx, sx + k * 4, sy + k * 5 + ((k * 3) % 4), 4, 2, palette, 0);
          drawRect(ctx, sx + k * 4 + 1, sy + k * 5 + 2 + ((k * 3) % 4), 3, 2, palette, 3);
        }
      }
    }

    // Draw All 8 Realm Nodes & Custom 2-Bit Icons
    const blink = Math.floor(this.elapsed * 5) % 2 === 0;
    REALMS.forEach((realm, idx) => {
      const unlocked = this.isRealmUnlocked(idx);
      const claimed = this.save.claimedRelicIds.includes(realm.relic.id);
      const returned = this.save.returnedRelicIds.includes(realm.relic.id);
      const selected = idx === this.mapCursor;

      const nx = realm.mapX - 7;
      const ny = realm.mapY - 7;
      const fillShade = returned ? 0 : claimed ? 2 : unlocked ? 0 : 1;

      drawBox(ctx, nx, ny, 14, 14, palette, fillShade, 3);
      const icon = REALM_ICON_SPRITES[realm.iconKey] ?? REALM_ICON_SPRITES.icon_vale;
      drawSprite(ctx, icon, nx + 3, ny + 3, palette, 1);

      // Tiny status badge above node
      if (returned) {
        drawRect(ctx, nx + 9, ny - 3, 6, 5, palette, 0);
        drawMiniText(ctx, '+', nx + 11, ny - 3, palette, 3);
      } else if (claimed && this.save.act === 1) {
        drawRect(ctx, nx + 9, ny - 3, 6, 5, palette, 3);
        drawMiniText(ctx, 'X', nx + 11, ny - 3, palette, 0);
      }

      // Selection Cursor Reticle
      if (selected) {
        const cs = blink ? 3 : 0;
        drawRect(ctx, nx - 3, ny - 3, 5, 2, palette, cs);
        drawRect(ctx, nx - 3, ny - 3, 2, 5, palette, cs);
        drawRect(ctx, nx + 12, ny - 3, 5, 2, palette, cs);
        drawRect(ctx, nx + 15, ny - 3, 2, 5, palette, cs);
        drawRect(ctx, nx - 3, ny + 15, 5, 2, palette, cs);
        drawRect(ctx, nx - 3, ny + 12, 2, 5, palette, cs);
        drawRect(ctx, nx + 12, ny + 15, 5, 2, palette, cs);
        drawRect(ctx, nx + 15, ny + 12, 2, 5, palette, cs);
      }
    });

    // --- Bottom Realm Info Plaque (y=123..158) ---
    drawBox(ctx, 4, 123, SCREEN_WIDTH - 8, 34, palette, 0, 3);
    const sel = getRealmByIndex(this.mapCursor);
    const selUnlocked = this.isRealmUnlocked(this.mapCursor);
    const selClaimed = this.save.claimedRelicIds.includes(sel.relic.id);
    const selReturned = this.save.returnedRelicIds.includes(sel.relic.id);

    drawText(ctx, `R${sel.index + 1}: ${sel.name}`, 9, 127, palette, 3, 1);
    const statusBadge = selReturned
      ? 'HEALED'
      : selClaimed
        ? this.save.act === 2
          ? 'RETURN SEAL'
          : 'CLAIMED'
        : selUnlocked
          ? 'OPEN'
          : 'LOCKED';
    drawMiniText(ctx, statusBadge, SCREEN_WIDTH - 9, 128, palette, selUnlocked ? 3 : 2, 'right');

    if (this.mapToast) {
      drawRect(ctx, 8, 138, SCREEN_WIDTH - 16, 15, palette, 3);
      drawMiniText(ctx, this.mapToast, SCREEN_WIDTH / 2, 143, palette, 0, 'center');
    } else {
      drawMiniText(
        ctx,
        `RELIC: ${sel.relic.name} // ${this.save.act === 2 ? sel.blightBoss.name : sel.warden.name}`,
        9,
        138,
        palette,
        2,
      );
      drawMiniText(
        ctx,
        'A:ENTER  SEL:GEAR  STRT:ROOM  B:TITLE',
        9,
        148,
        palette,
        3,
      );
    }
  }

  private renderCredits(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 3);
    drawDitherRect(ctx, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, palette, 2, 3);
    drawBox(ctx, 8, 8, SCREEN_WIDTH - 16, SCREEN_HEIGHT - 16, palette, 3, 0);

    CREDITS_LINES.forEach((line, idx) => {
      const y = Math.round(this.creditsScrollY + idx * 13);
      if (y < 14 || y > SCREEN_HEIGHT - 18 || !line) return;
      const isHighlight =
        idx === 0 || line.startsWith('ACT II') || line.startsWith('RETURN THE');
      if (isHighlight) {
        drawText(ctx, line, SCREEN_WIDTH / 2, y, palette, 0, 1, 'center');
      } else {
        drawMiniText(ctx, line, SCREEN_WIDTH / 2, y + 1, palette, 1, 'center');
      }
    });

    drawRect(ctx, 10, SCREEN_HEIGHT - 17, SCREEN_WIDTH - 20, 8, palette, 3);
    drawMiniText(ctx, 'A / START: CONTINUE TO ACT II', SCREEN_WIDTH / 2, SCREEN_HEIGHT - 15, palette, 0, 'center');
  }

  private drawRealmBoardBorder(
    ctx: CanvasRenderingContext2D,
    palette: Palette2Bit,
    motif: BorderMotif,
  ): void {
    const bx = BOARD_X - 2;
    const by = BOARD_Y - 2;
    const bw = GRID_SIZE * CELL_SIZE + 4;
    const bh = GRID_SIZE * CELL_SIZE + 4;
    drawBox(ctx, bx, by, bw, bh, palette, 2, 3);

    // Unique 2-bit corner & edge motif per Realm!
    if (motif === 'vale') {
      // Pastoral corner blossoms
      drawRect(ctx, bx, by, 4, 4, palette, 0);
      drawRect(ctx, bx + bw - 4, by, 4, 4, palette, 0);
      drawRect(ctx, bx, by + bh - 4, 4, 4, palette, 0);
      drawRect(ctx, bx + bw - 4, by + bh - 4, 4, 4, palette, 0);
    } else if (motif === 'coast') {
      // Alternating wave pips along top & bottom frame
      for (let x = bx + 4; x < bx + bw - 4; x += 8) {
        drawRect(ctx, x, by, 4, 1, palette, 0);
        drawRect(ctx, x + 2, by + bh - 1, 4, 1, palette, 0);
      }
    } else if (motif === 'steppes') {
      // Wind chevron notches at midpoints
      drawRect(ctx, bx + bw / 2 - 8, by, 16, 2, palette, 0);
      drawRect(ctx, bx + bw / 2 - 8, by + bh - 2, 16, 2, palette, 0);
    } else if (motif === 'forest') {
      // Root corner brackets
      drawRect(ctx, bx, by, 8, 2, palette, 3);
      drawRect(ctx, bx, by, 2, 8, palette, 3);
      drawRect(ctx, bx + bw - 8, by + bh - 2, 8, 2, palette, 3);
      drawRect(ctx, bx + bw - 2, by + bh - 8, 2, 8, palette, 3);
    } else if (motif === 'cinder') {
      // Jagged ember dashes
      for (let y = by + 6; y < by + bh - 6; y += 12) {
        drawRect(ctx, bx, y, 2, 4, palette, 0);
        drawRect(ctx, bx + bw - 2, y + 4, 2, 4, palette, 0);
      }
    } else if (motif === 'frost') {
      // Crystalline icy diamond corners
      drawRect(ctx, bx + 1, by + 1, 3, 3, palette, 0);
      drawRect(ctx, bx + bw - 4, by + 1, 3, 3, palette, 0);
      drawRect(ctx, bx + 1, by + bh - 4, 3, 3, palette, 0);
      drawRect(ctx, bx + bw - 4, by + bh - 4, 3, 3, palette, 0);
    } else if (motif === 'wastes' || motif === 'hollow') {
      // Corrupted static border ticks (flicker subtly in Hollow Threshold)
      const shift = motif === 'hollow' ? Math.floor(this.elapsed * 8) % 6 : 0;
      for (let i = 0; i < 8; i++) {
        drawRect(ctx, bx + ((i * 17 + shift * 5) % (bw - 6)), by, 5, 1, palette, 0);
        drawRect(ctx, bx + ((i * 19 + shift * 3) % (bw - 6)), by + bh - 1, 5, 1, palette, 0);
      }
    }
  }

  private renderExpedition(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    const realm = this.getCurrentRealm();
    clearScreen(ctx, palette, 0);

    const shakeX =
      this.screenShakeTimer > 0 ? (Math.floor(this.elapsed * 55) % 2 === 0 ? -2 : 2) : 0;
    const shakeY =
      this.screenShakeTimer > 0 ? (Math.floor(this.elapsed * 47) % 2 === 0 ? -1 : 1) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // --- Top HUD Strip (y=0..14) ---
    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    const stageTag = this.save.realmStage >= 2 ? 'BOSS' : `${this.save.realmStage + 1}/3`;
    drawMiniText(
      ctx,
      `R${realm.index + 1}:${realm.shortName} ${stageTag} LV:${this.save.level} G:${this.save.gold}`,
      4,
      4,
      palette,
      0,
    );
    drawMiniText(
      ctx,
      this.save.act === 2 ? 'ACT2 STRT:PAUSE' : 'SEL:INFO STRT:PAUSE',
      SCREEN_WIDTH - 4,
      4,
      palette,
      1,
      'right',
    );

    // --- Left 6x6 Match-3 Board with Realm-Specific Border Motif ---
    this.drawRealmBoardBorder(ctx, palette, realm.borderMotif);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cx = BOARD_X + c * CELL_SIZE;
        const cy = BOARD_Y + r * CELL_SIZE;
        drawRect(ctx, cx, cy, CELL_SIZE, CELL_SIZE, palette, (r + c) % 2 === 0 ? 0 : 1);
      }
    }

    const flashBlink = Math.floor(this.elapsed * 22) % 2 === 0;
    const pulseSlow = Math.floor(this.elapsed * 4.5) % 2 === 0;

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        const px = BOARD_X + c * CELL_SIZE + cell.offsetX;
        const py = BOARD_Y + r * CELL_SIZE + cell.offsetY;
        if (py < BOARD_Y - CELL_SIZE) continue;

        if (cell.matched && this.boardState === 'flashing') {
          if (flashBlink) {
            drawRect(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 3);
          }
          continue;
        }

        const isSel = this.selectedCell?.r === r && this.selectedCell?.c === c;
        const isHint =
          this.boardState === 'idle' &&
          this.hintPair !== null &&
          ((this.hintPair.r1 === r && this.hintPair.c1 === c) ||
            (this.hintPair.r2 === r && this.hintPair.c2 === c));

        if (isHint && pulseSlow) {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 3, 0);
        } else if (isSel) {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 2, 3);
        }

        // Special Power Tile Backing & Sprites
        if (cell.special === 'prism') {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, pulseSlow ? 3 : 2, 0);
          drawSprite(ctx, SPECIAL_SPRITES.prism, px + 4, py + 4, palette, 1);
        } else if (cell.special === 'bomb') {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, pulseSlow ? 2 : 1, 3);
          drawSprite(ctx, SPECIAL_SPRITES.bomb, px + 4, py + 4, palette, 1);
        } else {
          if (cell.special === 'line-h' || cell.special === 'line-v') {
            drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 1, 3);
          }
          drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);

          if (cell.special === 'line-h') {
            drawRect(ctx, px + 2, py + 9, 3, 2, palette, 3);
            drawRect(ctx, px + CELL_SIZE - 5, py + 9, 3, 2, palette, 3);
            drawRect(ctx, px + 1, py + 10, 1, 1, palette, 0);
            drawRect(ctx, px + CELL_SIZE - 2, py + 10, 1, 1, palette, 0);
          } else if (cell.special === 'line-v') {
            drawRect(ctx, px + 9, py + 2, 2, 3, palette, 3);
            drawRect(ctx, px + 9, py + CELL_SIZE - 5, 2, 3, palette, 3);
            drawRect(ctx, px + 10, py + 1, 1, 1, palette, 0);
            drawRect(ctx, px + 10, py + CELL_SIZE - 2, 1, 1, palette, 0);
          }
        }

        // Board Hazards Overlay: Stone, Curse, and Act II Spreading Blight!
        if (cell.hazard === 'stone') {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 2, 3);
          drawRect(ctx, px + 3, py + 3, CELL_SIZE - 6, 2, palette, 1);
          drawRect(ctx, px + 3, py + CELL_SIZE - 5, CELL_SIZE - 6, 2, palette, 3);
          drawRect(ctx, px + 5, py + 7, 10, 1, palette, 3);
          drawRect(ctx, px + 8, py + 8, 2, 5, palette, 3);
          drawRect(ctx, px + 10, py + 12, 4, 1, palette, 0);
        } else if (cell.hazard === 'curse') {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, pulseSlow ? 3 : 2, 3);
          drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);
          drawRect(ctx, px + CELL_SIZE - 7, py + 1, 6, 7, palette, 3);
          drawMiniText(ctx, String(Math.max(1, cell.curseTurns)), px + CELL_SIZE - 5, py + 2, palette, 0);
        } else if (cell.hazard === 'blight') {
          // Spreading Blight Corruption: crackling dark static frame + countdown badge
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 3, pulseSlow ? 0 : 2);
          drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);
          drawRect(ctx, px + 2, py + 2, 4, 2, palette, pulseSlow ? 0 : 3);
          drawRect(ctx, px + CELL_SIZE - 7, py + 1, 6, 7, palette, 0);
          drawMiniText(ctx, 'B', px + CELL_SIZE - 5, py + 2, palette, 3);
        }
      }
    }

    // Special Beam / Bomb Shockwave FX
    if (this.flashFx) {
      for (const r of this.flashFx.beamRows) {
        const by = BOARD_Y + r * CELL_SIZE + 6;
        drawRect(ctx, BOARD_X, by, GRID_SIZE * CELL_SIZE, 8, palette, 3);
        drawRect(ctx, BOARD_X, by + 2, GRID_SIZE * CELL_SIZE, 4, palette, 0);
      }
      for (const c of this.flashFx.beamCols) {
        const bx = BOARD_X + c * CELL_SIZE + 6;
        drawRect(ctx, bx, BOARD_Y, 8, GRID_SIZE * CELL_SIZE, palette, 3);
        drawRect(ctx, bx + 2, BOARD_Y, 4, GRID_SIZE * CELL_SIZE, palette, 0);
      }
      for (const center of this.flashFx.bombCenters) {
        const bx = BOARD_X + Math.max(0, center.c - 1) * CELL_SIZE;
        const by = BOARD_Y + Math.max(0, center.r - 1) * CELL_SIZE;
        const bw = Math.min(GRID_SIZE - Math.max(0, center.c - 1), 3) * CELL_SIZE;
        const bh = Math.min(GRID_SIZE - Math.max(0, center.r - 1), 3) * CELL_SIZE;
        drawBox(ctx, bx, by, bw, bh, palette, 0, 3);
        drawBox(ctx, bx + 2, by + 2, bw - 4, bh - 4, palette, 3, 0);
      }
    }

    // Active Cursor Reticle
    if (this.boardState === 'idle') {
      const cx = BOARD_X + this.cursorC * CELL_SIZE;
      const cy = BOARD_Y + this.cursorR * CELL_SIZE;
      const cShade = Math.floor(this.elapsed * 6) % 2 === 0 ? 3 : 2;
      drawRect(ctx, cx, cy, 5, 2, palette, cShade);
      drawRect(ctx, cx, cy, 2, 5, palette, cShade);
      drawRect(ctx, cx + CELL_SIZE - 5, cy, 5, 2, palette, cShade);
      drawRect(ctx, cx + CELL_SIZE - 2, cy, 2, 5, palette, cShade);
      drawRect(ctx, cx, cy + CELL_SIZE - 2, 5, 2, palette, cShade);
      drawRect(ctx, cx, cy + CELL_SIZE - 5, 2, 5, palette, cShade);
      drawRect(ctx, cx + CELL_SIZE - 5, cy + CELL_SIZE - 2, 5, 2, palette, cShade);
      drawRect(ctx, cx + CELL_SIZE - 2, cy + CELL_SIZE - 5, 2, 5, palette, cShade);
    }

    // --- Right RPG Sidebar (x=132..235) ---
    const sx = 132;
    const sw = 103;

    // 1. Enemy Encounter Card with Explicit Intent & Turn Counter
    const eShake = this.enemyShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    drawBox(ctx, sx, 18, sw, 70, palette, 0, 3, 1);
    drawRect(ctx, sx + 1, 19, sw - 2, 10, palette, this.enemyIsBoss ? 3 : 2);
    drawMiniText(
      ctx,
      (this.enemyIsBoss ? `*${this.enemyName}*` : this.enemyName).slice(0, 16),
      sx + sw / 2,
      22,
      palette,
      0,
      'center',
    );

    const mSprite = MONSTER_SPRITES[this.enemySpriteKey] ?? MONSTER_SPRITES.slime;
    const idleBob = Math.round(Math.sin(this.elapsed * 4) * 1);
    drawSprite(ctx, mSprite, sx + 35 + eShake, 30 + idleBob, palette, 2);

    const ePct = Math.max(0, Math.min(1, this.enemyHp / Math.max(1, this.enemyMaxHp)));
    drawMiniText(ctx, `HP ${this.enemyHp}/${this.enemyMaxHp}`, sx + 4, 64, palette, 3);
    drawBox(ctx, sx + 4, 71, sw - 8, 6, palette, 1, 3);
    drawRect(ctx, sx + 5, 72, Math.round((sw - 10) * ePct), 4, palette, 3);

    const urgent = this.enemyTurnCountdown <= 1;
    const urgentInv = urgent && pulseSlow;
    drawRect(ctx, sx + 2, 79, sw - 4, 8, palette, urgentInv ? 3 : 1);
    drawMiniText(
      ctx,
      `ATK IN ${this.enemyTurnCountdown}  DMG:${this.enemyAtk}`,
      sx + sw / 2,
      81,
      palette,
      urgentInv ? 0 : 3,
      'center',
    );

    // 2. Player Tactical Lower Card (Jog Wheel cycles KEEPER / ENEMY INTEL / TONIC / PURGE)
    const stats = computePlayerStats(this.save);
    const pShake = this.playerShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    const activeTab = TACTICAL_TABS[this.tacticalTabIndex];
    drawBox(ctx, sx + pShake, 91, sw, 65, palette, 0, 3, 1);

    drawRect(ctx, sx + 1 + pShake, 92, sw - 2, 9, palette, 2);
    const tabTitle =
      activeTab === 'status'
        ? 'KEEPER'
        : activeTab === 'inspect'
          ? 'ENEMY INTEL'
          : activeTab === 'skill-tonic'
            ? 'SKILL:TONIC'
            : 'SKILL:PURGE';
    drawMiniText(ctx, tabTitle, sx + 4 + pShake, 94, palette, 0);
    for (let i = 0; i < TACTICAL_TABS.length; i++) {
      drawRect(
        ctx,
        sx + sw - 22 + i * 5 + pShake,
        95,
        3,
        3,
        palette,
        i === this.tacticalTabIndex ? 0 : 3,
      );
    }

    if (activeTab === 'status') {
      const pPct = Math.max(0, Math.min(1, this.save.hp / Math.max(1, stats.maxHp)));
      drawMiniText(ctx, `HP ${this.save.hp}/${stats.maxHp}`, sx + 4, 104, palette, 3);
      if (this.playerBlock > 0) {
        drawMiniText(ctx, `BLK:${this.playerBlock}`, sx + sw - 4, 104, palette, 3, 'right');
      } else {
        drawMiniText(ctx, `A${stats.atk}/D${stats.def}`, sx + sw - 4, 104, palette, 2, 'right');
      }
      drawBox(ctx, sx + 4, 111, sw - 8, 7, palette, 1, 3);
      drawRect(ctx, sx + 5, 112, Math.round((sw - 10) * pPct), 5, palette, 3);

      const xpNeed = xpForNextLevel(this.save.level);
      const xpPct = Math.max(0, Math.min(1, this.save.xp / xpNeed));
      drawMiniText(ctx, `XP ${this.save.xp}/${xpNeed}`, sx + 4, 121, palette, 2);
      drawBox(ctx, sx + 4, 127, sw - 8, 5, palette, 0, 2);
      drawRect(ctx, sx + 5, 128, Math.round((sw - 10) * xpPct), 3, palette, 2);

      const burstReady = this.relicCharge >= 100;
      const burstBlink = burstReady && Math.floor(this.elapsed * 6) % 2 === 0;
      drawMiniText(
        ctx,
        burstReady ? 'JOG/B: BURST!' : `BURST ${Math.floor(this.relicCharge)}%`,
        sx + 4,
        136,
        palette,
        burstReady ? 3 : 2,
      );
      drawBox(ctx, sx + 4, 143, sw - 8, 8, palette, burstBlink ? 3 : 1, 3);
      drawRect(
        ctx,
        sx + 5,
        144,
        Math.round((sw - 10) * (this.relicCharge / 100)),
        6,
        palette,
        burstBlink ? 0 : 3,
      );
    } else if (activeTab === 'inspect') {
      drawMiniText(ctx, 'WEAKNESS:', sx + 4, 105, palette, 2);
      drawRect(ctx, sx + 4, 112, sw - 8, 9, palette, 3);
      drawMiniText(ctx, this.enemyWeaknessLabel, sx + sw / 2, 114, palette, 0, 'center');
      drawMiniText(ctx, 'ABILITY:', sx + 4, 125, palette, 2);
      drawMiniText(ctx, this.enemyTraitDesc.slice(0, 22), sx + 4, 133, palette, 3);
      drawMiniText(ctx, `BASE ATK: ${this.enemyAtk}`, sx + 4, 144, palette, 2);
    } else if (activeTab === 'skill-tonic') {
      drawMiniText(ctx, 'ARCHIVIST TONIC', sx + 4, 105, palette, 3);
      drawMiniText(ctx, `HEALS +${18 + this.save.level * 2} HP`, sx + 4, 115, palette, 2);
      drawMiniText(ctx, 'COST: 25 GOLD', sx + 4, 125, palette, 2);
      const canUse = this.save.gold >= 25 && this.save.hp < stats.maxHp;
      drawBox(ctx, sx + 4, 136, sw - 8, 14, palette, canUse ? 3 : 1, 3);
      drawMiniText(
        ctx,
        canUse ? 'PRESS JOG TO USE' : 'NEED 25G / DMG',
        sx + sw / 2,
        141,
        palette,
        canUse ? 0 : 2,
        'center',
      );
    } else {
      drawMiniText(ctx, 'RUNIC SHATTER', sx + 4, 105, palette, 3);
      drawMiniText(ctx, 'PURGES BLIGHT/LOCK', sx + 4, 115, palette, 2);
      drawMiniText(ctx, 'COST: 2 SHARDS', sx + 4, 125, palette, 2);
      const canUse = this.save.shards >= 2;
      drawBox(ctx, sx + 4, 136, sw - 8, 14, palette, canUse ? 3 : 1, 3);
      drawMiniText(
        ctx,
        canUse ? 'PRESS JOG TO USE' : 'NEED 2 SHARDS',
        sx + sw / 2,
        141,
        palette,
        canUse ? 0 : 2,
        'center',
      );
    }

    // Bottom Battle Log Bar
    drawBox(ctx, 4, 142, 124, 14, palette, 3, 3);
    drawMiniText(ctx, this.battleLog.slice(0, 28), 66, 147, palette, 0, 'center');

    if (this.comboBannerText && this.comboBannerTimer > 0) {
      drawBox(ctx, 14, 22, 104, 13, palette, 3, 0);
      drawMiniText(ctx, this.comboBannerText, 66, 26, palette, 0, 'center');
    }

    for (const pop of this.pops) {
      const pw = Math.max(26, pop.text.length * 4 + 8);
      drawBox(ctx, pop.x - pw / 2, pop.y - 2, pw, 9, palette, pop.inverted ? 3 : 0, pop.inverted ? 0 : 3);
      drawMiniText(ctx, pop.text, pop.x, pop.y, palette, pop.inverted ? 0 : 3, 'center');
    }

    if (this.shuffleBannerTimer > 0) {
      drawBox(ctx, 12, 62, 108, 24, palette, 3, 0, 2);
      drawMiniText(ctx, 'NO MOVES // SHUFFLING', 66, 71, palette, 0, 'center');
    }

    if (this.bannerTitle && this.bannerTimer > 0) {
      drawBox(ctx, 10, 58, 112, 28, palette, 3, 0, 2);
      drawText(ctx, this.bannerTitle.slice(0, 17), 66, 63, palette, 0, 1, 'center');
      if (this.bannerSub) {
        drawMiniText(ctx, this.bannerSub.slice(0, 24), 66, 75, palette, 1, 'center');
      }
    }

    ctx.restore();
  }

  private renderGear(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 0);

    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    drawMiniText(ctx, 'FORGE & GEAR', 6, 4, palette, 0);
    drawMiniText(
      ctx,
      `G:${this.save.gold}  SHD:${this.save.shards}`,
      SCREEN_WIDTH - 6,
      4,
      palette,
      0,
      'right',
    );

    const slots: GearSlot[] = ['weapon', 'armor', 'talisman'];
    slots.forEach((slot, idx) => {
      const active = idx === this.gearSlotIndex;
      const x = 6 + idx * 76;
      drawBox(ctx, x, 18, 72, 14, palette, active ? 3 : 1, 3);
      drawMiniText(ctx, slot.toUpperCase(), x + 36, 23, palette, active ? 0 : 3, 'center');
    });

    const currentSlot = slots[this.gearSlotIndex];
    const items = GEAR_CATALOG.filter((g) => g.slot === currentSlot);

    items.forEach((item, idx) => {
      const y = 38 + idx * 21;
      const selected = idx === this.gearItemIndex;
      const owned = this.save.ownedGearIds.includes(item.id);
      const equipped = this.save.equipped[currentSlot] === item.id;

      drawBox(ctx, 6, y, SCREEN_WIDTH - 12, 18, palette, selected ? 3 : 0, 3);
      const fg = selected ? 0 : 3;
      const sub = selected ? 1 : 2;

      const prefix = equipped ? '[E] ' : owned ? '    ' : '[+] ';
      drawMiniText(ctx, `${prefix}${item.name}`, 10, y + 4, palette, fg);

      const statParts = [];
      if (item.atkBonus) statParts.push(`ATK+${item.atkBonus}`);
      if (item.defBonus) statParts.push(`DEF+${item.defBonus}`);
      if (item.hpBonus) statParts.push(`HP+${item.hpBonus}`);
      drawMiniText(ctx, statParts.join(' '), 10, y + 11, palette, sub);

      const rightLabel = equipped
        ? 'EQUIPPED'
        : owned
          ? 'A:EQUIP'
          : `${item.goldCost}G ${item.shardCost}S`;
      drawMiniText(ctx, rightLabel, SCREEN_WIDTH - 10, y + 7, palette, fg, 'right');
    });

    const stats = computePlayerStats(this.save);
    drawBox(ctx, 6, 126, SCREEN_WIDTH - 12, 28, palette, 1, 3);
    if (this.gearToast) {
      drawRect(ctx, 10, 130, SCREEN_WIDTH - 20, 18, palette, 3);
      drawMiniText(ctx, this.gearToast, SCREEN_WIDTH / 2, 137, palette, 0, 'center');
    } else {
      drawMiniText(
        ctx,
        `TOTAL  ATK:${stats.atk}  DEF:${stats.def}  MAX HP:${stats.maxHp}`,
        SCREEN_WIDTH / 2,
        132,
        palette,
        3,
        'center',
      );
      drawMiniText(
        ctx,
        'L/R:TAB  U/D/JOG:ITEM  A:FORGE  B:MAP',
        SCREEN_WIDTH / 2,
        143,
        palette,
        2,
        'center',
      );
    }
  }
}

export const relicKeeperCartridge = new RelicKeeperCartridge();
