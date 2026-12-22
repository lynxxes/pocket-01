import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../../engine/pixelFont';
import type { Cartridge, CartridgeContext, InputState, Palette2Bit } from '../../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../engine/types';
import { renderCuratorRoom } from './curatorRoom';
import {
  BOSS_ROSTER,
  CURATOR_COLLECTIBLES,
  ENEMY_ROSTER,
  GEAR_CATALOG,
  computePlayerStats,
  createDefaultSave,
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
  swapInPlace,
  type SpecialSpawn,
  type TileCell,
  type ValidMoveHint,
} from './match3';
import { MONSTER_SPRITES, SPECIAL_SPRITES, TILE_SPRITES, type TileKind } from './sprites';

type ScreenMode = 'title' | 'expedition' | 'gear' | 'room';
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
  private elapsed = 0;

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

  // Tactical Combat & Named Boss State
  private enemyHp = 28;
  private enemyMaxHp = 28;
  private enemyAtk = 5;
  private enemyTurnCountdown = 3;
  private enemyMaxTurns = 3;
  private enemyName = 'MIRE SLIME';
  private enemySpriteKey = 'slime';
  private enemyWeakness: TileKind = 0;
  private enemyWeaknessLabel = 'BLADE +35%';
  private enemyAbility: BossAbility = 'none';
  private enemyTraitDesc = 'OOZING VAULT PEST';
  private enemyIsBoss = false;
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

  public getFloor(): number {
    return this.save.floor;
  }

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
    drawMiniText(ctx, 'AA-001 // MATCH-3 RPG', w / 2, 7, palette, 0, 'center');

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
    this.spawnEnemyForFloor(this.save.floor);
    this.grid = generatePlayableGrid();
    this.boardState = 'idle';
    this.selectedCell = null;
    this.playerBlock = 0;
    this.idleTimer = 0;
    this.hintPair = null;
    this.tacticalTabIndex = 0;
    ctx.audio.startBgm('title');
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
    };
  }

  public loadSave(data: unknown): void {
    if (!data || typeof data !== 'object') {
      this.save = createDefaultSave();
    } else {
      const raw = data as Partial<RelicKeeperSave>;
      const def = createDefaultSave();
      this.save = {
        version: 1,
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
      };
    }
    const stats = computePlayerStats(this.save);
    this.save.hp = Math.min(this.save.hp, stats.maxHp);
    this.spawnEnemyForFloor(this.save.floor);
  }

  private getEnemyTemplateForFloor(floor: number): { tpl: EnemyTemplate; tier: number } {
    if (floor % 5 === 0) {
      const bossNum = Math.floor(floor / 5) - 1;
      const tpl = BOSS_ROSTER[bossNum % BOSS_ROSTER.length];
      const tier = Math.floor(bossNum / BOSS_ROSTER.length);
      return { tpl, tier };
    }
    const idx = (floor - 1) % ENEMY_ROSTER.length;
    const tier = Math.floor((floor - 1) / ENEMY_ROSTER.length);
    return { tpl: ENEMY_ROSTER[idx], tier };
  }

  private spawnEnemyForFloor(floor: number): void {
    const { tpl, tier } = this.getEnemyTemplateForFloor(floor);
    const scale = 1 + tier * 0.6 + (floor - 1) * 0.065;

    this.enemyIsBoss = Boolean(tpl.isBoss);
    this.enemyName = tier > 0 ? `${tpl.name} ${tier + 1}` : tpl.name;
    this.enemySpriteKey = tpl.spriteKey;
    this.enemyMaxHp = Math.round(tpl.baseHp * scale);
    this.enemyHp = this.enemyMaxHp;
    this.enemyAtk = Math.round(tpl.baseAtk * (1 + tier * 0.45 + (floor - 1) * 0.055));
    this.enemyMaxTurns = tpl.attackTurns;
    this.enemyTurnCountdown = tpl.attackTurns;
    this.enemyWeakness = tpl.weakness;
    this.enemyWeaknessLabel = tpl.weaknessLabel;
    this.enemyAbility = tpl.ability;
    this.enemyTraitDesc = tpl.traitDesc;

    if (this.enemyIsBoss) {
      this.showBanner('BOSS ENCOUNTER!', this.enemyName.slice(0, 16), 1.35);
      this.triggerJuice(0.04, 0.22);
    }
  }

  private switchMode(next: ScreenMode): void {
    this.mode = next;
    this.resetIdleHint();
    if (next === 'title') this.ctx?.audio.startBgm('title');
    else if (next === 'expedition' || next === 'gear') this.ctx?.audio.startBgm('expedition');
    else if (next === 'room') this.ctx?.audio.startBgm('room');
  }

  private resetIdleHint(): void {
    this.idleTimer = 0;
    this.hintPair = null;
  }

  private triggerJuice(hitStopSec = 0.04, shakeSec = 0.16): void {
    this.hitStopTimer = Math.max(this.hitStopTimer, hitStopSec);
    this.screenShakeTimer = Math.max(this.screenShakeTimer, shakeSec);
  }

  private showBanner(title: string, sub: string, duration = 1.15): void {
    this.bannerTitle = title;
    this.bannerSub = sub;
    this.bannerTimer = duration;
  }

  private addPop(text: string, x: number, y: number, inverted = false): void {
    this.pops.push({ text, x, y, ttl: 0.95, inverted });
  }

  public update(dt: number, input: InputState): void {
    this.elapsed += dt;

    // 40ms Hit-Stop Freeze Frame for tactile impact juice
    if (this.hitStopTimer > 0) {
      this.hitStopTimer = Math.max(0, this.hitStopTimer - dt);
      return;
    }

    if (this.screenShakeTimer > 0) this.screenShakeTimer = Math.max(0, this.screenShakeTimer - dt);
    if (this.enemyShakeTimer > 0) this.enemyShakeTimer = Math.max(0, this.enemyShakeTimer - dt);
    if (this.playerShakeTimer > 0) this.playerShakeTimer = Math.max(0, this.playerShakeTimer - dt);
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
    if (this.flashFx) {
      this.flashFx.ttl -= dt;
      if (this.flashFx.ttl <= 0) this.flashFx = null;
    }
    if (this.gearToastTimer > 0) {
      this.gearToastTimer = Math.max(0, this.gearToastTimer - dt);
      if (this.gearToastTimer === 0) this.gearToast = null;
    }
    if (this.roomToastTimer > 0) {
      this.roomToastTimer = Math.max(0, this.roomToastTimer - dt);
      if (this.roomToastTimer === 0) this.roomToast = null;
    }

    for (let i = this.pops.length - 1; i >= 0; i--) {
      this.pops[i].ttl -= dt;
      this.pops[i].y -= dt * 16;
      if (this.pops[i].ttl <= 0) this.pops.splice(i, 1);
    }

    if (this.mode === 'title') {
      this.updateTitle(input);
    } else if (this.mode === 'expedition') {
      this.updateExpedition(dt, input);
    } else if (this.mode === 'gear') {
      this.updateGear(input);
    } else if (this.mode === 'room') {
      this.updateRoom(input);
    }
  }

  private updateTitle(input: InputState): void {
    const items = 3;
    if (input.justPressed.up || input.jogDelta > 0) {
      this.titleIndex = (this.titleIndex + items - 1) % items;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down || input.jogDelta < 0) {
      this.titleIndex = (this.titleIndex + 1) % items;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.a || input.justPressed.start || input.jogPressed) {
      this.ctx?.audio.playSelect();
      if (this.titleIndex === 0) this.switchMode('expedition');
      else if (this.titleIndex === 1) this.switchMode('room');
      else this.switchMode('gear');
    } else if (input.tap) {
      const ty = input.tap.y;
      if (ty >= 88 && ty < 104) {
        this.titleIndex = 0;
        this.ctx?.audio.playSelect();
        this.switchMode('expedition');
      } else if (ty >= 104 && ty < 120) {
        this.titleIndex = 1;
        this.ctx?.audio.playSelect();
        this.switchMode('room');
      } else if (ty >= 120 && ty < 138) {
        this.titleIndex = 2;
        this.ctx?.audio.playSelect();
        this.switchMode('gear');
      }
    }
  }

  private anyInputActive(input: InputState): boolean {
    return (
      input.justPressed.up ||
      input.justPressed.down ||
      input.justPressed.left ||
      input.justPressed.right ||
      input.justPressed.a ||
      input.justPressed.b ||
      input.justPressed.select ||
      input.justPressed.start ||
      input.jogDelta !== 0 ||
      input.jogPressed ||
      input.tap !== null
    );
  }

  private updateExpedition(dt: number, input: InputState): void {
    if (this.anyInputActive(input)) {
      this.resetIdleHint();
    }

    if (input.justPressed.select) {
      this.ctx?.audio.playSelect();
      this.switchMode('gear');
      return;
    }
    if (input.justPressed.start) {
      this.ctx?.audio.playCancel();
      this.switchMode('title');
      return;
    }

    // Knurled Jog Wheel Tactical Sidebar & Burst Trigger (available anytime board is idle!)
    if (input.jogDelta !== 0) {
      const step = input.jogDelta > 0 ? -1 : 1;
      this.tacticalTabIndex =
        (this.tacticalTabIndex + step + TACTICAL_TABS.length) % TACTICAL_TABS.length;
      const tab = TACTICAL_TABS[this.tacticalTabIndex];
      if (tab === 'inspect') this.battleLog = `WEAK: ${this.enemyWeaknessLabel}`;
      else if (tab === 'skill-tonic') this.battleLog = 'JOG CLICK: TONIC (+18 HP)';
      else if (tab === 'skill-shatter') this.battleLog = 'JOG CLICK: CLEAR HAZARDS';
      else this.battleLog = 'STATUS // MATCH 3 TILES';
    }

    if (input.jogPressed && this.boardState === 'idle') {
      if (this.relicCharge >= 100) {
        this.triggerRelicBurst();
        return;
      }
      const tab = TACTICAL_TABS[this.tacticalTabIndex];
      if (tab === 'skill-tonic') {
        this.useTonicSkill();
        return;
      }
      if (tab === 'skill-shatter') {
        this.useShatterSkill();
        return;
      }
      // Quick toggle between Status & Enemy Inspect
      this.tacticalTabIndex = this.tacticalTabIndex === 1 ? 0 : 1;
      this.ctx?.audio.playSelect();
      return;
    }

    // --- Board State Machine ---
    if (this.boardState === 'shuffling') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        shuffleNonLockedTiles(this.grid);
        this.boardState = 'idle';
        this.battleLog = 'BOARD SHUFFLED!';
      }
      return;
    }

    if (this.boardState === 'swapping' || this.boardState === 'reverting') {
      this.stateTimer -= dt;
      const p = Math.max(0, this.stateTimer / 0.13);
      if (this.pendingSwap) {
        const { r1, c1, r2, c2 } = this.pendingSwap;
        const dx = (c2 - c1) * CELL_SIZE;
        const dy = (r2 - r1) * CELL_SIZE;
        this.grid[r1][c1].offsetX = dx * p;
        this.grid[r1][c1].offsetY = dy * p;
        this.grid[r2][c2].offsetX = -dx * p;
        this.grid[r2][c2].offsetY = -dy * p;
      }

      if (this.stateTimer <= 0 && this.pendingSwap) {
        const { r1, c1, r2, c2 } = this.pendingSwap;
        this.grid[r1][c1].offsetX = 0;
        this.grid[r1][c1].offsetY = 0;
        this.grid[r2][c2].offsetX = 0;
        this.grid[r2][c2].offsetY = 0;

        if (this.boardState === 'swapping') {
          const cellA = this.grid[r1][c1];
          const cellB = this.grid[r2][c2];

          // 1. Check Special-Tile Swap Combos (Void Prism + any, or Special + Special)
          if (canTriggerSpecialSwap(cellA, cellB)) {
            this.comboCount = 1;
            this.executeSpecialSwapCombo(r1, c1, r2, c2);
            return;
          }

          // 2. Check Normal 3+ / 4 / L-T / 5 Matches
          const analysis = analyzeMatches(this.grid, [
            { r: r2, c: c2 },
            { r: r1, c: c1 },
          ]);
          if (analysis.cells.length > 0) {
            this.comboCount = 1;
            this.resolveMatchAnalysis(analysis);
          } else {
            // Invalid swap -> snap back with dull low thud + light haptic tap (NO turn cost!)
            swapInPlace(this.grid, r1, c1, r2, c2);
            this.boardState = 'reverting';
            this.stateTimer = 0.13;
            this.ctx?.audio.playInvalid();
            this.ctx?.haptics(6);
            this.battleLog = 'NO MATCH!';
          }
        } else {
          this.boardState = 'idle';
          this.pendingSwap = null;
        }
      }
      return;
    }

    if (this.boardState === 'flashing') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        // Materialize newly forged Special Power Tiles before collapsing the board!
        for (const spawn of this.pendingSpawns) {
          const cell = this.grid[spawn.r][spawn.c];
          cell.matched = false;
          cell.kind = spawn.kind;
          cell.special = spawn.special;
          cell.hazard = 'none';
          cell.curseTurns = 0;
        }
        this.pendingSpawns = [];
        collapseAndRefill(this.grid, CELL_SIZE);
        this.boardState = 'falling';
        this.stateTimer = 0.2;
      }
      return;
    }

    if (this.boardState === 'falling') {
      const speed = CELL_SIZE * 14.5 * dt;
      let anyMoving = false;
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          const cell = this.grid[r][c];
          if (cell.offsetY < 0) {
            cell.offsetY = Math.min(0, cell.offsetY + speed);
            if (cell.offsetY < 0) anyMoving = true;
          }
        }
      }

      if (!anyMoving) {
        const cascade = analyzeMatches(this.grid);
        if (cascade.cells.length > 0) {
          this.comboCount++;
          this.resolveMatchAnalysis(cascade);
        } else {
          this.boardState = 'idle';
          this.pendingSwap = null;
          this.onTurnResolved();

          // Deadlock Detection & Auto-Shuffle (no player penalty!)
          if (findValidMovePair(this.grid) === null) {
            this.triggerAutoShuffle();
          }
        }
      }
      return;
    }

    // --- Idle State: 5-Second Hint Timer & Player Input ---
    this.idleTimer += dt;
    if (this.idleTimer >= IDLE_HINT_DELAY_SEC && !this.hintPair) {
      this.hintPair = findValidMovePair(this.grid);
      if (!this.hintPair) {
        this.triggerAutoShuffle();
        return;
      }
    }

    if (input.tap) {
      const tc = Math.floor((input.tap.x - BOARD_X) / CELL_SIZE);
      const tr = Math.floor((input.tap.y - BOARD_Y) / CELL_SIZE);
      if (tr >= 0 && tr < GRID_SIZE && tc >= 0 && tc < GRID_SIZE) {
        this.cursorR = tr;
        this.cursorC = tc;
        this.handleTileSelect();
        return;
      }
    }

    let dr = 0;
    let dc = 0;
    if (input.justPressed.up) dr = -1;
    else if (input.justPressed.down) dr = 1;
    else if (input.justPressed.left) dc = -1;
    else if (input.justPressed.right) dc = 1;

    if (dr !== 0 || dc !== 0) {
      const nr = Math.max(0, Math.min(GRID_SIZE - 1, this.cursorR + dr));
      const nc = Math.max(0, Math.min(GRID_SIZE - 1, this.cursorC + dc));
      if (this.selectedCell) {
        const { r, c } = this.selectedCell;
        if (Math.abs(nr - r) + Math.abs(nc - c) === 1) {
          this.cursorR = nr;
          this.cursorC = nc;
          this.beginSwap(r, c, nr, nc);
          return;
        }
      }
      if (nr !== this.cursorR || nc !== this.cursorC) {
        this.cursorR = nr;
        this.cursorC = nc;
        this.ctx?.audio.playMoveCursor();
      }
    }

    if (input.justPressed.a) {
      this.handleTileSelect();
    } else if (input.justPressed.b) {
      if (this.selectedCell) {
        this.selectedCell = null;
        this.ctx?.audio.playCancel();
      } else if (this.relicCharge >= 100) {
        this.triggerRelicBurst();
      } else {
        this.ctx?.audio.playCancel();
      }
    }
  }

  private triggerAutoShuffle(): void {
    this.boardState = 'shuffling';
    this.stateTimer = 0.85;
    this.shuffleBannerTimer = 0.95;
    this.selectedCell = null;
    this.hintPair = null;
    this.idleTimer = 0;
    this.battleLog = 'NO MOVES // SHUFFLING';
    this.ctx?.audio.playCartFrictionTick();
    this.ctx?.audio.playMoveCursor();
    this.ctx?.haptics([8, 18, 8]);
  }

  private useTonicSkill(): void {
    const cost = 25;
    const stats = computePlayerStats(this.save);
    if (this.save.hp >= stats.maxHp) {
      this.battleLog = 'HP ALREADY FULL!';
      this.ctx?.audio.playInvalid();
      return;
    }
    if (this.save.gold < cost) {
      this.battleLog = `NEED ${cost}G FOR TONIC`;
      this.ctx?.audio.playInvalid();
      return;
    }
    this.save.gold -= cost;
    const heal = Math.min(stats.maxHp - this.save.hp, 18 + this.save.level * 2);
    this.save.hp += heal;
    this.addPop(`+${heal} HP`, 182, 100, true);
    this.battleLog = `TONIC USED! +${heal} HP`;
    this.ctx?.audio.playHeal();
    this.ctx?.haptics(12);
    this.ctx?.requestSave();
  }

  private useShatterSkill(): void {
    const cost = 2;
    let hazardCount = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (this.grid[r][c].hazard !== 'none') hazardCount++;
      }
    }
    if (hazardCount === 0) {
      this.battleLog = 'NO HAZARDS ON BOARD!';
      this.ctx?.audio.playInvalid();
      return;
    }
    if (this.save.shards < cost) {
      this.battleLog = `NEED ${cost} SHD TO SHATTER`;
      this.ctx?.audio.playInvalid();
      return;
    }
    this.save.shards -= cost;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        this.grid[r][c].hazard = 'none';
        this.grid[r][c].curseTurns = 0;
      }
    }
    this.triggerJuice(0.04, 0.16);
    this.addPop('PURGED!', 66, 76, true);
    this.battleLog = `SHATTERED ${hazardCount} HAZARDS!`;
    this.ctx?.audio.playRelicSparkle();
    this.ctx?.haptics([12, 16, 12]);
    this.ctx?.requestSave();
  }

  private handleTileSelect(): void {
    const cell = this.grid[this.cursorR][this.cursorC];
    if (!isSwappable(cell)) {
      this.ctx?.audio.playInvalid();
      this.ctx?.haptics(6);
      this.battleLog = 'STONE LOCKED! MATCH NEXT';
      return;
    }

    if (!this.selectedCell) {
      this.selectedCell = { r: this.cursorR, c: this.cursorC };
      this.ctx?.audio.playSelect();
      return;
    }

    const { r, c } = this.selectedCell;
    if (r === this.cursorR && c === this.cursorC) {
      this.selectedCell = null;
      this.ctx?.audio.playCancel();
      return;
    }

    if (Math.abs(r - this.cursorR) + Math.abs(c - this.cursorC) === 1) {
      this.beginSwap(r, c, this.cursorR, this.cursorC);
    } else {
      this.selectedCell = { r: this.cursorR, c: this.cursorC };
      this.ctx?.audio.playSelect();
    }
  }

  private beginSwap(r1: number, c1: number, r2: number, c2: number): void {
    if (!isSwappable(this.grid[r1][c1]) || !isSwappable(this.grid[r2][c2])) {
      this.selectedCell = null;
      this.ctx?.audio.playInvalid();
      this.ctx?.haptics(6);
      this.battleLog = 'STONE LOCKED! MATCH NEXT';
      return;
    }
    this.selectedCell = null;
    swapInPlace(this.grid, r1, c1, r2, c2);
    this.pendingSwap = { r1, c1, r2, c2 };
    this.boardState = 'swapping';
    this.stateTimer = 0.13;
    this.ctx?.audio.playMoveCursor();
  }

  private executeSpecialSwapCombo(r1: number, c1: number, r2: number, c2: number): void {
    const a = this.grid[r1][c1];
    const b = this.grid[r2][c2];
    const coords: Array<{ r: number; c: number }> = [
      { r: r1, c: c1 },
      { r: r2, c: c2 },
    ];
    const beamRows: number[] = [];
    const beamCols: number[] = [];
    const bombCenters: Array<{ r: number; c: number }> = [];
    let label = 'SPECIAL COMBO!';

    const isLine = (s: string) => s === 'line-h' || s === 'line-v';

    if (a.special === 'prism' && b.special === 'prism') {
      // Prism + Prism -> Full Board Obliteration!
      label = 'VOID NOVA! BOARD CLEAR!';
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) coords.push({ r, c });
      }
      bombCenters.push({ r: 2, c: 2 }, { r: 3, c: 3 });
    } else if (a.special === 'prism' || b.special === 'prism') {
      const other = a.special === 'prism' ? b : a;
      const targetKind = other.kind;
      label = other.special === 'none' ? 'VOID PRISM PURGE!' : 'PRISM OVERDRIVE!';
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          if (this.grid[r][c].kind === targetKind) {
            if (other.special === 'bomb') {
              this.grid[r][c].special = 'bomb';
            } else if (isLine(other.special)) {
              this.grid[r][c].special = (r + c) % 2 === 0 ? 'line-h' : 'line-v';
            }
            coords.push({ r, c });
          }
        }
      }
    } else if ((isLine(a.special) && b.special === 'bomb') || (a.special === 'bomb' && isLine(b.special))) {
      // Line + Bomb -> 3-Row & 3-Column Mega Cross!
      label = '3X3 CROSS DETONATION!';
      for (let dr = -1; dr <= 1; dr++) {
        const rr = r2 + dr;
        if (rr >= 0 && rr < GRID_SIZE) {
          beamRows.push(rr);
          for (let col = 0; col < GRID_SIZE; col++) coords.push({ r: rr, c: col });
        }
      }
      for (let dc = -1; dc <= 1; dc++) {
        const cc = c2 + dc;
        if (cc >= 0 && cc < GRID_SIZE) {
          beamCols.push(cc);
          for (let row = 0; row < GRID_SIZE; row++) coords.push({ r: row, c: cc });
        }
      }
      bombCenters.push({ r: r2, c: c2 });
    } else if (a.special === 'bomb' && b.special === 'bomb') {
      // Bomb + Bomb -> 5x5 Cataclysm!
      label = '5X5 RELIC CATACLYSM!';
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const rr = r2 + dr;
          const cc = c2 + dc;
          if (rr >= 0 && rr < GRID_SIZE && cc >= 0 && cc < GRID_SIZE) {
            coords.push({ r: rr, c: cc });
          }
        }
      }
      bombCenters.push({ r: r2, c: c2 });
    } else if (isLine(a.special) && isLine(b.special)) {
      // Line + Line -> Full Row + Column Cross!
      label = 'RUNE CROSS CLEAVE!';
      beamRows.push(r2);
      beamCols.push(c2);
      for (let col = 0; col < GRID_SIZE; col++) coords.push({ r: r2, c: col });
      for (let row = 0; row < GRID_SIZE; row++) coords.push({ r: row, c: c2 });
    }

    // Clear special flags on the two combined seeds so expand doesn't redundantly re-roll prism
    a.special = 'none';
    b.special = 'none';

    const expanded = expandMatchEffects(this.grid, coords);
    this.flashFx = {
      beamRows: [...beamRows, ...expanded.beamRows],
      beamCols: [...beamCols, ...expanded.beamCols],
      bombCenters: [...bombCenters, ...expanded.bombCenters],
      ttl: 0.28,
    };
    this.pendingSpawns = [];
    this.triggerJuice(0.04, 0.22);
    this.ctx?.audio.playRelicSparkle();
    this.ctx?.haptics([16, 20, 16]);
    this.applyClearedTiles(expanded.cleared, true, label, expanded.stoneCracked, expanded.cursesCleansed);
  }

  private triggerRelicBurst(): void {
    this.relicCharge = 0;
    this.comboCount = 2;
    const targets: Array<{ r: number; c: number }> = [];
    for (
      let r = Math.max(0, this.cursorR - 1);
      r <= Math.min(GRID_SIZE - 1, this.cursorR + 1);
      r++
    ) {
      for (
        let c = Math.max(0, this.cursorC - 1);
        c <= Math.min(GRID_SIZE - 1, this.cursorC + 1);
        c++
      ) {
        targets.push({ r, c });
      }
    }
    const expanded = expandMatchEffects(this.grid, targets);
    this.flashFx = {
      beamRows: expanded.beamRows,
      beamCols: expanded.beamCols,
      bombCenters: [{ r: this.cursorR, c: this.cursorC }, ...expanded.bombCenters],
      ttl: 0.28,
    };
    this.pendingSpawns = [];
    this.triggerJuice(0.04, 0.22);
    this.ctx?.audio.playRelicSparkle();
    this.ctx?.haptics([18, 22, 18]);
    this.addPop('BURST!', 66, 62, true);
    this.applyClearedTiles(
      expanded.cleared,
      true,
      'ANVIL BURST! 3X3 BLAST!',
      expanded.stoneCracked,
      expanded.cursesCleansed,
    );
  }

  private resolveMatchAnalysis(analysis: ReturnType<typeof analyzeMatches>): void {
    const expanded = expandMatchEffects(this.grid, analysis.cells);
    const spawnKeys = new Set(analysis.spawns.map((s) => cellKey(s.r, s.c)));
    this.pendingSpawns = analysis.spawns;

    if (expanded.beamRows.length || expanded.beamCols.length || expanded.bombCenters.length) {
      this.flashFx = {
        beamRows: expanded.beamRows,
        beamCols: expanded.beamCols,
        bombCenters: expanded.bombCenters,
        ttl: 0.24,
      };
    }

    // Trigger 40ms hit-stop & 2px micro screen-shake on 4+ matches or special detonations
    if (analysis.isBigMatch || expanded.triggeredSpecials > 0 || this.comboCount >= 3) {
      this.triggerJuice(0.04, 0.16);
    }

    // Announce newly forged power tiles
    for (const sp of analysis.spawns) {
      const spName =
        sp.special === 'prism'
          ? 'PRISM!'
          : sp.special === 'bomb'
            ? 'BOMB!'
            : 'CLEAVER!';
      this.addPop(spName, BOARD_X + sp.c * CELL_SIZE + 10, BOARD_Y + sp.r * CELL_SIZE + 4, true);
      this.ctx?.audio.playRelicSparkle();
    }

    const customLog =
      analysis.spawns.length > 0
        ? `FORGED ${analysis.spawns[0].special.toUpperCase()}!`
        : undefined;

    this.applyClearedTiles(
      expanded.cleared,
      false,
      customLog,
      expanded.stoneCracked,
      expanded.cursesCleansed,
      spawnKeys,
    );
  }

  private applyClearedTiles(
    cleared: Array<{ r: number; c: number; kind: TileKind }>,
    isBurst: boolean,
    overrideLog?: string,
    stoneCracked = 0,
    cursesCleansed = 0,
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
    // Cascade multiplier: x1.0, x1.5, x2.0, x2.5, x3.0...
    const mult = 1 + (this.comboCount - 1) * 0.5;
    const logs: string[] = [];

    if (this.comboCount >= 2) {
      const multLabel = `X${mult.toFixed(1)}`;
      this.comboBannerText = `${this.comboCount}X CHAIN (${multLabel})`;
      this.comboBannerTimer = 0.85;
      this.addPop(`${multLabel}!`, 66, 46, true);
    }

    // 0: Swords -> Physical Damage (with Weakness & Crit scaling)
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

    // 1: Shields -> Stack Temporary Armor / Block
    if (counts[1] > 0) {
      const blk = Math.round((counts[1] * 1.4 + stats.def * 0.85) * mult);
      this.playerBlock = Math.min(stats.maxHp, this.playerBlock + blk);
      this.addPop(`+${blk} BLK`, 182, 108);
      logs.push(`+${blk} BLK`);
      this.ctx?.audio.playShield();
    }

    // 2: Potions / Chalice -> Restore HP
    if (counts[2] > 0) {
      const heal = Math.round((counts[2] * 2.6 + this.save.level) * mult);
      this.save.hp = Math.min(stats.maxHp, this.save.hp + heal);
      this.addPop(`+${heal} HP`, 182, 96);
      logs.push(`+${heal} HP`);
      this.ctx?.audio.playHeal();
    }

    // 3: Relic Gems -> Shards + BURST Charge (+ bonus damage if enemy weak to Relic)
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

    // 4: Tomes -> XP + Arcane Strike (+ weakness bonus)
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
      const goldGain = Math.round((counts[5] * 3.2 + this.save.floor) * mult);
      this.save.gold += goldGain;
      this.addPop(`+${goldGain}G`, 66, 92);
      logs.push(`+${goldGain}G`);
    }

    if (cursesCleansed > 0) {
      this.save.shards += cursesCleansed;
      this.addPop('CLEANSED!', 66, 108, true);
    }
    if (stoneCracked > 0) {
      this.addPop('CRACKED!', 66, 118);
    }

    if (!isBurst) {
      this.relicCharge = Math.min(100, this.relicCharge + cleared.length * 4);
    }

    // Rising cascade chime pitch!
    this.ctx?.audio.playCombo(this.comboCount);
    if (this.comboCount >= 2) {
      this.ctx?.haptics(12);
    }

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
      this.ctx?.audio.playLevelUp();
      this.ctx?.haptics([20, 30, 20]);
      this.addPop(`LV ${this.save.level}!`, 182, 86, true);
      this.battleLog = `LEVEL UP! NOW LV ${this.save.level}!`;
      needed = xpForNextLevel(this.save.level);
      this.ctx?.requestSave();
    }
  }

  private spawnBoardHazards(kind: 'stone' | 'curse', count: number): number {
    const candidates: Array<{ r: number; c: number }> = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        if (cell.hazard === 'none' && cell.special === 'none') {
          candidates.push({ r, c });
        }
      }
    }

    let placed = 0;
    for (let i = 0; i < count && candidates.length > 0; i++) {
      const pick = Math.floor(Math.random() * candidates.length);
      const { r, c } = candidates.splice(pick, 1)[0];
      this.grid[r][c].hazard = kind;
      this.grid[r][c].curseTurns = kind === 'curse' ? 3 : 0;
      placed++;
    }
    return placed;
  }

  private tickCursedTiles(): void {
    let totalCurseDmg = 0;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cell = this.grid[r][c];
        if (cell.hazard === 'curse') {
          cell.curseTurns--;
          if (cell.curseTurns <= 0) {
            totalCurseDmg += 3 + Math.floor(this.save.floor * 0.7);
            cell.curseTurns = 3;
          }
        }
      }
    }
    if (totalCurseDmg > 0) {
      this.applyDamageToPlayer(totalCurseDmg, 'CURSE');
    }
  }

  private applyDamageToPlayer(rawAmount: number, label: string): void {
    const stats = computePlayerStats(this.save);
    let incoming = Math.max(1, rawAmount);
    if (this.playerBlock > 0) {
      const absorbed = Math.min(this.playerBlock, incoming);
      this.playerBlock -= absorbed;
      incoming -= absorbed;
    }

    if (incoming > 0) {
      this.save.hp = Math.max(0, this.save.hp - incoming);
      this.playerShakeTimer = 0.28;
      this.triggerJuice(0.04, 0.18);
      this.addPop(`-${incoming}`, 182, 114, true);
      this.battleLog = `${label} HIT -${incoming}!`;
      this.ctx?.audio.playHit(true);
      this.ctx?.haptics(22);
    } else {
      this.addPop('BLOCKED!', 182, 110);
      this.battleLog = `BLOCKED ${label}!`;
      this.ctx?.audio.playShield();
    }

    if (this.save.hp <= 0) {
      this.save.floor = Math.max(1, this.save.floor - 1);
      this.save.hp = stats.maxHp;
      this.playerBlock = 0;
      this.grid = generatePlayableGrid();
      this.spawnEnemyForFloor(this.save.floor);
      this.battleLog = 'RETREATED & HEALED!';
      this.ctx?.audio.playGameOver();
      this.ctx?.requestSave();
    }
  }

  private onTurnResolved(): void {
    // 1. Check Enemy / Boss Defeat
    if (this.enemyHp <= 0) {
      const { tpl } = this.getEnemyTemplateForFloor(this.save.floor);
      const wasBoss = this.enemyIsBoss;
      this.save.defeatedCount++;
      this.save.gold += tpl.goldReward;
      this.save.shards += tpl.shardReward;
      this.grantXp(tpl.xpReward);

      // Guaranteed Rare Collectible Drop for Curator's Room on every 5th-floor Boss!
      let bossDropName: string | null = null;
      if (wasBoss) {
        const lockedRelic = CURATOR_COLLECTIBLES.find(
          (c) => !this.save.restoredRelicIds.includes(c.id),
        );
        if (lockedRelic) {
          this.save.restoredRelicIds.push(lockedRelic.id);
          bossDropName = lockedRelic.name;
          this.ctx?.audio.playRelicSparkle();
        } else {
          this.save.shards += 15;
          bossDropName = '+15 BONUS SHARDS';
        }
      }

      // Clear remaining hazards cleanly when advancing floor
      for (let r = 0; r < GRID_SIZE; r++) {
        for (let c = 0; c < GRID_SIZE; c++) {
          this.grid[r][c].hazard = 'none';
          this.grid[r][c].curseTurns = 0;
        }
      }

      this.save.floor++;
      if (this.save.floor > this.save.bestFloor) {
        this.save.bestFloor = this.save.floor;
      }

      if (bossDropName) {
        this.showBanner('RARE RELIC DROP!', bossDropName.slice(0, 16), 1.85);
        this.battleLog = `BOSS SLAIN! GOT ${bossDropName}`;
      } else {
        this.showBanner('FLOOR CLEAR!', `+${tpl.goldReward}G  +${tpl.shardReward} SHD`, 1.1);
        this.battleLog = `SLAIN! +${tpl.goldReward}G +${tpl.shardReward} SHD`;
      }

      this.ctx?.audio.playVictory();
      this.ctx?.haptics([15, 25, 15]);
      this.spawnEnemyForFloor(this.save.floor);
      this.ctx?.requestSave();
      return;
    }

    // 2. Tick existing Cursed Tiles on the board
    this.tickCursedTiles();
    if (this.save.hp <= 0) return;

    // 3. Tick Enemy Attack Turn Countdown
    this.enemyTurnCountdown--;
    if (this.enemyTurnCountdown <= 0) {
      this.enemyTurnCountdown = this.enemyMaxTurns;
      const stats = computePlayerStats(this.save);
      const mitigated = Math.max(1, this.enemyAtk - Math.floor(stats.def * 0.5));
      this.applyDamageToPlayer(mitigated, this.enemyName.slice(0, 10));

      // Board Hazard Disruptions on Floor 3+ & Boss Encounters
      if (this.save.hp > 0 && (this.enemyIsBoss || this.save.floor >= 3)) {
        if (this.enemyIsBoss) {
          if (this.enemyAbility === 'petrify') {
            const n = this.spawnBoardHazards('stone', 2);
            if (n > 0) this.addPop('PETRIFY!', 66, 60, true);
          } else if (this.enemyAbility === 'curse') {
            const n = this.spawnBoardHazards('curse', 2);
            if (n > 0) this.addPop('HEX SEAL!', 66, 60, true);
          } else if (this.enemyAbility === 'vault_crush') {
            this.spawnBoardHazards('stone', 1);
            this.spawnBoardHazards('curse', 1);
            this.addPop('VAULT CRUSH!', 66, 60, true);
          }
        } else if (this.enemyAbility === 'petrify') {
          this.spawnBoardHazards('stone', 1);
        } else if (this.enemyAbility === 'curse') {
          this.spawnBoardHazards('curse', 1);
        }
      }
    }
  }

  private updateGear(input: InputState): void {
    const slots: GearSlot[] = ['weapon', 'armor', 'talisman'];
    const currentSlot = slots[this.gearSlotIndex];
    const items = GEAR_CATALOG.filter((g) => g.slot === currentSlot);

    if (input.jogDelta !== 0) {
      const step = input.jogDelta > 0 ? -1 : 1;
      const nextIdx = this.gearItemIndex + step;
      if (nextIdx < 0) {
        this.gearSlotIndex = (this.gearSlotIndex + 2) % 3;
        const prevItems = GEAR_CATALOG.filter((g) => g.slot === slots[this.gearSlotIndex]);
        this.gearItemIndex = prevItems.length - 1;
      } else if (nextIdx >= items.length) {
        this.gearSlotIndex = (this.gearSlotIndex + 1) % 3;
        this.gearItemIndex = 0;
      } else {
        this.gearItemIndex = nextIdx;
      }
      this.ctx?.audio.playMoveCursor();
      return;
    }

    if (input.justPressed.left) {
      this.gearSlotIndex = (this.gearSlotIndex + 2) % 3;
      this.gearItemIndex = 0;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.right) {
      this.gearSlotIndex = (this.gearSlotIndex + 1) % 3;
      this.gearItemIndex = 0;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.up) {
      this.gearItemIndex = (this.gearItemIndex + items.length - 1) % items.length;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.down) {
      this.gearItemIndex = (this.gearItemIndex + 1) % items.length;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.a || input.jogPressed) {
      const target = items[this.gearItemIndex];
      const owned = this.save.ownedGearIds.includes(target.id);
      if (owned) {
        this.save.equipped[currentSlot] = target.id;
        this.gearToast = `EQUIPPED ${target.name}`;
        this.gearToastTimer = 1.1;
        this.ctx?.audio.playSelect();
        this.ctx?.requestSave();
      } else if (this.save.gold >= target.goldCost && this.save.shards >= target.shardCost) {
        this.save.gold -= target.goldCost;
        this.save.shards -= target.shardCost;
        this.save.ownedGearIds.push(target.id);
        this.save.equipped[currentSlot] = target.id;
        const stats = computePlayerStats(this.save);
        this.save.hp = Math.min(stats.maxHp, this.save.hp + target.hpBonus);
        this.gearToast = `FORGED ${target.name}!`;
        this.gearToastTimer = 1.4;
        this.ctx?.audio.playLevelUp();
        this.ctx?.haptics([15, 20, 15]);
        this.ctx?.requestSave();
      } else {
        this.gearToast = 'NEED MORE GOLD / SHARDS';
        this.gearToastTimer = 1.0;
        this.ctx?.audio.playInvalid();
      }
    } else if (input.justPressed.b || input.justPressed.select) {
      this.ctx?.audio.playCancel();
      this.switchMode('expedition');
    } else if (input.justPressed.start) {
      this.ctx?.audio.playCancel();
      this.switchMode('title');
    }
  }

  private updateRoom(input: InputState): void {
    const count = CURATOR_COLLECTIBLES.length;
    if (input.justPressed.right || input.justPressed.down || input.jogDelta < 0) {
      this.roomIndex = (this.roomIndex + 1) % count;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.left || input.justPressed.up || input.jogDelta > 0) {
      this.roomIndex = (this.roomIndex + count - 1) % count;
      this.ctx?.audio.playMoveCursor();
    } else if (input.justPressed.a || input.jogPressed) {
      const target = CURATOR_COLLECTIBLES[this.roomIndex];
      const owned = this.save.restoredRelicIds.includes(target.id);
      if (owned) {
        this.roomToast = `${target.name}: ${target.bonusLabel}`;
        this.roomToastTimer = 1.2;
        this.ctx?.audio.playSelect();
      } else if (this.save.shards >= target.shardCost) {
        this.save.shards -= target.shardCost;
        this.save.restoredRelicIds.push(target.id);
        const stats = computePlayerStats(this.save);
        this.save.hp = Math.min(stats.maxHp, this.save.hp + target.hpBonus);
        this.roomToast = `RESTORED ${target.name}!`;
        this.roomToastTimer = 1.5;
        this.ctx?.audio.playRelicSparkle();
        this.ctx?.haptics([16, 22, 16]);
        this.ctx?.requestSave();
      } else {
        this.roomToast = `NEED ${target.shardCost} RELIC SHARDS`;
        this.roomToastTimer = 1.1;
        this.ctx?.audio.playInvalid();
      }
    } else if (input.justPressed.b || input.justPressed.start) {
      this.ctx?.audio.playCancel();
      this.switchMode('title');
    } else if (input.tap) {
      for (let i = 0; i < CURATOR_COLLECTIBLES.length; i++) {
        const item = CURATOR_COLLECTIBLES[i];
        if (
          input.tap.x >= item.x - 6 &&
          input.tap.x <= item.x + 18 &&
          input.tap.y >= item.y - 6 &&
          input.tap.y <= item.y + 18
        ) {
          this.roomIndex = i;
          this.ctx?.audio.playMoveCursor();
          break;
        }
      }
    }
  }

  // --- Strict 2-Bit Rendering ---

  public render(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    if (this.mode === 'title') {
      this.renderTitle(ctx, palette);
    } else if (this.mode === 'expedition') {
      this.renderExpedition(ctx, palette);
    } else if (this.mode === 'gear') {
      this.renderGear(ctx, palette);
    } else {
      renderCuratorRoom(ctx, palette, this.save, this.roomIndex, this.elapsed, this.roomToast);
    }
  }

  private renderTitle(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 0);
    drawDitherRect(ctx, 0, 0, SCREEN_WIDTH, SCREEN_HEIGHT, palette, 0, 1);

    drawBox(ctx, 10, 8, SCREEN_WIDTH - 20, SCREEN_HEIGHT - 16, palette, 0, 3, 2);
    drawRect(ctx, 12, 10, SCREEN_WIDTH - 24, 12, palette, 3);
    drawMiniText(ctx, 'ANVIL & ALTAR // CART AA-001', SCREEN_WIDTH / 2, 13, palette, 0, 'center');

    const bob = Math.round(Math.sin(this.elapsed * 3.5) * 2);
    drawSprite(ctx, TILE_SPRITES[0], 24, 34 + bob, palette, 2);
    drawSprite(ctx, TILE_SPRITES[3], SCREEN_WIDTH - 48, 34 - bob, palette, 2);

    drawText(ctx, 'RELIC', SCREEN_WIDTH / 2 + 1, 31, palette, 1, 2, 'center');
    drawText(ctx, 'RELIC', SCREEN_WIDTH / 2, 30, palette, 3, 2, 'center');
    drawText(ctx, 'KEEPER', SCREEN_WIDTH / 2 + 1, 49, palette, 1, 2, 'center');
    drawText(ctx, 'KEEPER', SCREEN_WIDTH / 2, 48, palette, 3, 2, 'center');

    drawMiniText(
      ctx,
      `LV:${this.save.level}  FL:${this.save.floor}  RELICS:${this.save.restoredRelicIds.length}/12`,
      SCREEN_WIDTH / 2,
      70,
      palette,
      2,
      'center',
    );

    const options = ['EXPEDITION', "CURATOR'S ROOM", 'FORGE & GEAR'];
    options.forEach((label, idx) => {
      const y = 86 + idx * 17;
      const selected = idx === this.titleIndex;
      if (selected) {
        drawBox(ctx, 44, y - 2, 152, 14, palette, 3, 3);
        drawText(ctx, `> ${label} <`, SCREEN_WIDTH / 2, y + 1, palette, 0, 1, 'center');
      } else {
        drawText(ctx, label, SCREEN_WIDTH / 2, y + 1, palette, 3, 1, 'center');
      }
    });

    drawMiniText(ctx, 'D-PAD/JOG:MOVE  A/START:GO', SCREEN_WIDTH / 2, 141, palette, 2, 'center');
  }

  private renderExpedition(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 0);

    // 2px Micro Screen-Shake on Big Matches, Crits, Bursts & Enemy Hits
    const shakeActive = this.screenShakeTimer > 0;
    const shakeX = shakeActive ? (Math.floor(this.elapsed * 55) % 2 === 0 ? -2 : 2) : 0;
    const shakeY = shakeActive ? (Math.floor(this.elapsed * 40) % 2 === 0 ? -1 : 1) : 0;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // --- Top Status Ribbon (y=0..14) ---
    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    drawMiniText(
      ctx,
      `${this.enemyIsBoss ? 'B' : 'F'}:${String(this.save.floor).padStart(2, '0')}`,
      5,
      4,
      palette,
      0,
    );
    drawMiniText(ctx, `LV:${this.save.level}`, 30, 4, palette, 1);
    drawMiniText(ctx, `G:${this.save.gold}`, 58, 4, palette, 0);
    drawMiniText(ctx, `S:${this.save.shards}`, 94, 4, palette, 1);
    drawMiniText(ctx, 'SEL:GEAR  JOG:TACTIC', SCREEN_WIDTH - 4, 4, palette, 0, 'right');

    // --- Left: 6x6 2-Bit Match-3 Dungeon Board (x=6..126, y=18..138) ---
    drawBox(
      ctx,
      BOARD_X - 2,
      BOARD_Y - 2,
      GRID_SIZE * CELL_SIZE + 4,
      GRID_SIZE * CELL_SIZE + 4,
      palette,
      1,
      3,
    );

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cx = BOARD_X + c * CELL_SIZE;
        const cy = BOARD_Y + r * CELL_SIZE;
        drawRect(ctx, cx, cy, CELL_SIZE, CELL_SIZE, palette, (r + c) % 2 === 0 ? 0 : 1);
      }
    }

    // Draw Tiles, Special Power Tiles, Board Hazards & Idle Hints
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

        // Idle Hint: softly pulsing/inverted 2-bit border around matchable pair
        if (isHint && pulseSlow) {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 3, 0);
        } else if (isSel) {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 2, 3);
        }

        // Special Power Tile Backing & Sprites
        if (cell.special === 'prism') {
          drawBox(
            ctx,
            px + 1,
            py + 1,
            CELL_SIZE - 2,
            CELL_SIZE - 2,
            palette,
            pulseSlow ? 3 : 2,
            0,
          );
          drawSprite(ctx, SPECIAL_SPRITES.prism, px + 4, py + 4, palette, 1);
        } else if (cell.special === 'bomb') {
          drawBox(
            ctx,
            px + 1,
            py + 1,
            CELL_SIZE - 2,
            CELL_SIZE - 2,
            palette,
            pulseSlow ? 2 : 1,
            3,
          );
          drawSprite(ctx, SPECIAL_SPRITES.bomb, px + 4, py + 4, palette, 1);
        } else {
          if (cell.special === 'line-h' || cell.special === 'line-v') {
            drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 1, 3);
          }
          drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);

          // Crisp 2-bit directional arrows for Rune Cleaver (4-in-a-row)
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

        // Board Hazards Overlay
        if (cell.hazard === 'stone') {
          // Heavy cracked 2-bit stone lock encasing the tile
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 2, 3);
          drawRect(ctx, px + 3, py + 3, CELL_SIZE - 6, 2, palette, 1);
          drawRect(ctx, px + 3, py + CELL_SIZE - 5, CELL_SIZE - 6, 2, palette, 3);
          drawRect(ctx, px + 5, py + 7, 10, 1, palette, 3);
          drawRect(ctx, px + 8, py + 8, 2, 5, palette, 3);
          drawRect(ctx, px + 10, py + 12, 4, 1, palette, 0);
        } else if (cell.hazard === 'curse') {
          // Pulsing dark cursed corner badge with countdown turns
          drawBox(
            ctx,
            px + 1,
            py + 1,
            CELL_SIZE - 2,
            CELL_SIZE - 2,
            palette,
            pulseSlow ? 3 : 2,
            3,
          );
          drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);
          drawRect(ctx, px + CELL_SIZE - 7, py + 1, 6, 7, palette, 3);
          drawMiniText(
            ctx,
            String(Math.max(1, cell.curseTurns)),
            px + CELL_SIZE - 5,
            py + 2,
            palette,
            0,
          );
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

    // 1. Enemy Encounter Card with Explicit Intent & Turn Counter (y=18..88)
    const eShake = this.enemyShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    drawBox(ctx, sx, 18, sw, 70, palette, 0, 3, 1);
    drawRect(ctx, sx + 1, 19, sw - 2, 10, palette, this.enemyIsBoss ? 3 : 2);
    drawMiniText(
      ctx,
      (this.enemyIsBoss ? `*${this.enemyName}*` : this.enemyName).slice(0, 15),
      sx + sw / 2,
      22,
      palette,
      0,
      'center',
    );

    const mSprite = MONSTER_SPRITES[this.enemySpriteKey] ?? MONSTER_SPRITES.slime;
    const idleBob = Math.round(Math.sin(this.elapsed * 4) * 1);
    drawSprite(ctx, mSprite, sx + 35 + eShake, 30 + idleBob, palette, 2);

    // Enemy HP Bar
    const ePct = Math.max(0, Math.min(1, this.enemyHp / Math.max(1, this.enemyMaxHp)));
    drawMiniText(ctx, `HP ${this.enemyHp}/${this.enemyMaxHp}`, sx + 4, 64, palette, 3);
    drawBox(ctx, sx + 4, 71, sw - 8, 6, palette, 1, 3);
    drawRect(ctx, sx + 5, 72, Math.round((sw - 10) * ePct), 4, palette, 3);

    // Explicit Enemy Intent & Turn Countdown Banner (pulses inverted when ATK IN 1!)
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

    // 2. Player Tactical Lower Card (Jog Wheel cycles STATUS / INSPECT / SKILL:TONIC / SKILL:SHATTER) (y=91..156)
    const stats = computePlayerStats(this.save);
    const pShake = this.playerShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    const activeTab = TACTICAL_TABS[this.tacticalTabIndex];
    drawBox(ctx, sx + pShake, 91, sw, 65, palette, 0, 3, 1);

    // Tiny tactical tab indicator pips at top-right of lower card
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
      drawMiniText(ctx, 'BREAKS STONE/CURSE', sx + 4, 115, palette, 2);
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

    // --- Bottom Battle Log Bar (y=142..156) ---
    drawBox(ctx, 4, 142, 124, 14, palette, 3, 3);
    drawMiniText(ctx, this.battleLog.slice(0, 28), 66, 147, palette, 0, 'center');

    // Cascade Combo Banner over board
    if (this.comboBannerText && this.comboBannerTimer > 0) {
      drawBox(ctx, 14, 22, 104, 13, palette, 3, 0);
      drawMiniText(ctx, this.comboBannerText, 66, 26, palette, 0, 'center');
    }

    // Floating Pixel Numbers
    for (const pop of this.pops) {
      const pw = Math.max(26, pop.text.length * 4 + 8);
      drawBox(ctx, pop.x - pw / 2, pop.y - 2, pw, 9, palette, pop.inverted ? 3 : 0, pop.inverted ? 0 : 3);
      drawMiniText(ctx, pop.text, pop.x, pop.y, palette, pop.inverted ? 0 : 3, 'center');
    }

    // Deadlock Auto-Shuffle Banner
    if (this.shuffleBannerTimer > 0) {
      drawBox(ctx, 12, 62, 108, 24, palette, 3, 0, 2);
      drawMiniText(ctx, 'NO MOVES // SHUFFLING', 66, 71, palette, 0, 'center');
    }

    // Floor Clear / Boss Encounter / Rare Relic Drop Banner
    if (this.bannerTitle && this.bannerTimer > 0) {
      drawBox(ctx, 14, 58, 106, 28, palette, 3, 0, 2);
      drawText(ctx, this.bannerTitle.slice(0, 15), 67, 63, palette, 0, 1, 'center');
      if (this.bannerSub) {
        drawMiniText(ctx, this.bannerSub.slice(0, 22), 67, 75, palette, 1, 'center');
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
        'L/R:TAB  U/D/JOG:ITEM  A:FORGE  B:BACK',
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
