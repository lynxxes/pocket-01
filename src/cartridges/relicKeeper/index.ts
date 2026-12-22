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
  CURATOR_COLLECTIBLES,
  ENEMY_ROSTER,
  GEAR_CATALOG,
  computePlayerStats,
  createDefaultSave,
  xpForNextLevel,
  type GearSlot,
  type RelicKeeperSave,
} from './data';
import {
  GRID_SIZE,
  collapseAndRefill,
  findMatches,
  generatePlayableGrid,
  hasAnyValidMove,
  swapInPlace,
  type TileCell,
} from './match3';
import { MONSTER_SPRITES, TILE_SPRITES, type TileKind } from './sprites';

type ScreenMode = 'title' | 'expedition' | 'gear' | 'room';
type BoardState = 'idle' | 'swapping' | 'reverting' | 'flashing' | 'falling';

interface FloatingPop {
  text: string;
  x: number;
  y: number;
  ttl: number;
}

const BOARD_X = 6;
const BOARD_Y = 18;
const CELL_SIZE = 20;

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
  private comboCount = 0;

  // Combat state
  private enemyHp = 28;
  private enemyMaxHp = 28;
  private enemyAtk = 5;
  private enemyTurnCountdown = 3;
  private enemyMaxTurns = 3;
  private enemyName = 'MIRE SLIME';
  private enemySpriteKey = 'slime';
  private enemyShakeTimer = 0;
  private playerShakeTimer = 0;
  private playerArmor = 0;
  private relicCharge = 0; // 0..100
  private battleLog = 'MATCH 3 TILES! A:SWAP';
  private pops: FloatingPop[] = [];
  private defeatedBannerTimer = 0;

  // Gear Screen state
  private gearSlotIndex = 0; // 0: weapon, 1: armor, 2: talisman
  private gearItemIndex = 0;
  private gearToast: string | null = null;
  private gearToastTimer = 0;

  // Curator's Room state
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

    // Top studio strip
    drawRect(ctx, 3, 3, w - 6, 14, palette, 3);
    drawMiniText(ctx, 'AA-001 // MATCH-3 RPG', w / 2, 7, palette, 0, 'center');

    // Center shaded emblem: Sword + Relic Gem + Shield trio
    drawSprite(ctx, TILE_SPRITES[0], 18, 22, palette, 2);
    drawSprite(ctx, TILE_SPRITES[3], w / 2 - 12, 19, palette, 2);
    drawSprite(ctx, TILE_SPRITES[1], w - 42, 22, palette, 2);

    // Title banner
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
    this.playerArmor = 0;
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

  private spawnEnemyForFloor(floor: number): void {
    const idx = (floor - 1) % ENEMY_ROSTER.length;
    const loop = Math.floor((floor - 1) / ENEMY_ROSTER.length);
    const tpl = ENEMY_ROSTER[idx];
    const scale = 1 + loop * 0.65 + (floor - 1) * 0.08;

    this.enemyName = loop > 0 ? `${tpl.name}+${loop}` : tpl.name;
    this.enemySpriteKey = tpl.spriteKey;
    this.enemyMaxHp = Math.round(tpl.baseHp * scale);
    this.enemyHp = this.enemyMaxHp;
    this.enemyAtk = Math.round(tpl.baseAtk * (1 + loop * 0.5 + (floor - 1) * 0.06));
    this.enemyMaxTurns = tpl.attackTurns;
    this.enemyTurnCountdown = tpl.attackTurns;
  }

  private switchMode(next: ScreenMode): void {
    this.mode = next;
    if (next === 'title') this.ctx?.audio.startBgm('title');
    else if (next === 'expedition' || next === 'gear') this.ctx?.audio.startBgm('expedition');
    else if (next === 'room') this.ctx?.audio.startBgm('room');
  }

  private addPop(text: string, x: number, y: number): void {
    this.pops.push({ text, x, y, ttl: 0.95 });
  }

  public update(dt: number, input: InputState): void {
    this.elapsed += dt;

    if (this.enemyShakeTimer > 0) this.enemyShakeTimer = Math.max(0, this.enemyShakeTimer - dt);
    if (this.playerShakeTimer > 0) this.playerShakeTimer = Math.max(0, this.playerShakeTimer - dt);
    if (this.defeatedBannerTimer > 0) {
      this.defeatedBannerTimer = Math.max(0, this.defeatedBannerTimer - dt);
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
      // Allow direct tap on title menu rows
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

  private updateExpedition(dt: number, input: InputState): void {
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

    // Animate board state machine
    if (this.boardState === 'swapping' || this.boardState === 'reverting') {
      this.stateTimer -= dt;
      const p = Math.max(0, this.stateTimer / 0.14);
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
          const matches = findMatches(this.grid);
          if (matches.length > 0) {
            this.comboCount = 1;
            this.triggerMatches(matches);
          } else {
            // Invalid swap — revert smoothly
            swapInPlace(this.grid, r1, c1, r2, c2);
            this.boardState = 'reverting';
            this.stateTimer = 0.13;
            this.ctx?.audio.playInvalid();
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
        collapseAndRefill(this.grid, CELL_SIZE);
        this.boardState = 'falling';
        this.stateTimer = 0.2;
      }
      return;
    }

    if (this.boardState === 'falling') {
      const speed = CELL_SIZE * 14 * dt;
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
        const cascades = findMatches(this.grid);
        if (cascades.length > 0) {
          this.comboCount++;
          this.triggerMatches(cascades);
        } else {
          this.boardState = 'idle';
          this.pendingSwap = null;
          this.onTurnResolved();
          if (!hasAnyValidMove(this.grid)) {
            this.grid = generatePlayableGrid();
            this.battleLog = 'BOARD RESHUFFLED!';
          }
        }
      }
      return;
    }

    // --- Idle Player Input ---
    // Direct canvas tap assist on 6x6 board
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

    // D-Pad Movement (if a tile is already selected, pressing a direction immediately swaps it!)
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

    // Knurled Jog Wheel: rapid cursor sweep across grid; inward press triggers Anvil Burst (if full) or selects/inspects
    if (input.jogDelta !== 0) {
      const total = GRID_SIZE * GRID_SIZE;
      const flat = (this.cursorR * GRID_SIZE + this.cursorC - input.jogDelta + total) % total;
      this.cursorR = Math.floor(flat / GRID_SIZE);
      this.cursorC = flat % GRID_SIZE;
      this.ctx?.audio.playMoveCursor();
      return;
    }

    if (input.jogPressed) {
      if (this.relicCharge >= 100) {
        this.triggerRelicBurst();
      } else {
        this.handleTileSelect();
      }
      return;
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

  private handleTileSelect(): void {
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
    this.selectedCell = null;
    swapInPlace(this.grid, r1, c1, r2, c2);
    this.pendingSwap = { r1, c1, r2, c2 };
    this.boardState = 'swapping';
    this.stateTimer = 0.14;
    this.ctx?.audio.playMoveCursor();
  }

  private triggerRelicBurst(): void {
    this.relicCharge = 0;
    this.comboCount = 2;
    const targets: Array<{ r: number; c: number; kind: TileKind }> = [];
    for (let r = Math.max(0, this.cursorR - 1); r <= Math.min(GRID_SIZE - 1, this.cursorR + 1); r++) {
      for (let c = Math.max(0, this.cursorC - 1); c <= Math.min(GRID_SIZE - 1, this.cursorC + 1); c++) {
        targets.push({ r, c, kind: this.grid[r][c].kind });
      }
    }
    this.ctx?.audio.playRelicSparkle();
    this.ctx?.haptics([18, 20, 18]);
    this.battleLog = 'ANVIL BURST! 3X3 CLEARED!';
    this.triggerMatches(targets, true);
  }

  private triggerMatches(
    matches: Array<{ r: number; c: number; kind: TileKind }>,
    isBurst = false,
  ): void {
    const counts: Record<TileKind, number> = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const m of matches) {
      this.grid[m.r][m.c].matched = true;
      counts[m.kind]++;
    }

    const stats = computePlayerStats(this.save);
    const mult = 1 + (this.comboCount - 1) * 0.45;
    const logs: string[] = [];

    // 0: Swords -> Damage
    if (counts[0] > 0 || isBurst) {
      const dmg = Math.max(
        1,
        Math.round(((counts[0] * 0.55 + (isBurst ? 2.2 : 0)) * stats.atk) * mult),
      );
      this.enemyHp = Math.max(0, this.enemyHp - dmg);
      this.enemyShakeTimer = 0.25;
      this.addPop(`-${dmg}`, 182, 46);
      logs.push(`${dmg} DMG`);
      this.ctx?.audio.playHit(dmg >= 14);
    }

    // 1: Shields -> Armor
    if (counts[1] > 0) {
      const arm = Math.round((counts[1] + stats.def * 0.7) * mult);
      this.playerArmor = Math.min(stats.maxHp, this.playerArmor + arm);
      this.addPop(`+${arm} DEF`, 182, 108);
      logs.push(`+${arm} ARM`);
      this.ctx?.audio.playShield();
    }

    // 2: Chalice -> Heal HP
    if (counts[2] > 0) {
      const heal = Math.round((counts[2] * 2.5 + this.save.level) * mult);
      this.save.hp = Math.min(stats.maxHp, this.save.hp + heal);
      this.addPop(`+${heal} HP`, 182, 98);
      logs.push(`+${heal} HP`);
      this.ctx?.audio.playHeal();
    }

    // 3: Relic Gem -> Shards + Relic Charge
    if (counts[3] > 0) {
      const gainedShards = Math.max(1, Math.floor(counts[3] / 3) + (this.comboCount >= 2 ? 1 : 0));
      this.save.shards += gainedShards;
      this.relicCharge = Math.min(100, this.relicCharge + counts[3] * 14);
      this.addPop(`+${gainedShards} SHD`, 66, 72);
      logs.push(`+${gainedShards} SHD`);
      this.ctx?.audio.playRelicSparkle();
    }

    // 4: Tome -> XP + Arcane chip damage
    if (counts[4] > 0) {
      const xpGain = Math.round(counts[4] * 3 * mult);
      const arcaneDmg = Math.max(1, Math.round(counts[4] * 1.4 * mult));
      this.enemyHp = Math.max(0, this.enemyHp - arcaneDmg);
      this.enemyShakeTimer = 0.2;
      this.grantXp(xpGain);
      logs.push(`+${xpGain} XP`);
    }

    // 5: Coin -> Gold
    if (counts[5] > 0) {
      const goldGain = Math.round((counts[5] * 3 + this.save.floor) * mult);
      this.save.gold += goldGain;
      this.addPop(`+${goldGain}G`, 66, 92);
      logs.push(`+${goldGain}G`);
    }

    // Always charge Relic Burst slightly on any match
    if (!isBurst) {
      this.relicCharge = Math.min(100, this.relicCharge + matches.length * 4);
    }

    this.ctx?.audio.playCombo(this.comboCount);
    if (this.comboCount >= 2) {
      this.ctx?.haptics(12);
    }
    this.battleLog =
      this.comboCount > 1
        ? `${this.comboCount}X COMBO! ${logs.slice(0, 2).join(' ')}`
        : logs.slice(0, 2).join(' // ') || 'MATCHED!';

    this.boardState = 'flashing';
    this.stateTimer = 0.22;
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
      this.addPop(`LV ${this.save.level}!`, 182, 86);
      this.battleLog = `LEVEL UP! NOW LV ${this.save.level}!`;
      needed = xpForNextLevel(this.save.level);
      this.ctx?.requestSave();
    }
  }

  private onTurnResolved(): void {
    // Check Enemy Defeat
    if (this.enemyHp <= 0) {
      const tpl = ENEMY_ROSTER[(this.save.floor - 1) % ENEMY_ROSTER.length];
      this.save.defeatedCount++;
      this.save.gold += tpl.goldReward;
      this.save.shards += tpl.shardReward;
      this.grantXp(tpl.xpReward);
      this.save.floor++;
      if (this.save.floor > this.save.bestFloor) {
        this.save.bestFloor = this.save.floor;
      }
      this.defeatedBannerTimer = 1.1;
      this.battleLog = `SLAIN! +${tpl.goldReward}G +${tpl.shardReward} SHD`;
      this.ctx?.audio.playVictory();
      this.ctx?.haptics([15, 25, 15]);
      this.spawnEnemyForFloor(this.save.floor);
      this.ctx?.requestSave();
      return;
    }

    // Tick Enemy Attack Turn
    this.enemyTurnCountdown--;
    if (this.enemyTurnCountdown <= 0) {
      this.enemyTurnCountdown = this.enemyMaxTurns;
      const stats = computePlayerStats(this.save);
      let incoming = Math.max(1, this.enemyAtk - Math.floor(stats.def * 0.5));
      if (this.playerArmor > 0) {
        const absorbed = Math.min(this.playerArmor, incoming);
        this.playerArmor -= absorbed;
        incoming -= absorbed;
      }
      if (incoming > 0) {
        this.save.hp = Math.max(0, this.save.hp - incoming);
        this.playerShakeTimer = 0.28;
        this.addPop(`-${incoming}`, 182, 114);
        this.battleLog = `${this.enemyName} HIT -${incoming}!`;
        this.ctx?.audio.playHit(true);
        this.ctx?.haptics(22);
      } else {
        this.battleLog = 'BLOCKED BY ARMOR!';
        this.ctx?.audio.playShield();
      }

      if (this.save.hp <= 0) {
        // Gentle roguelite recovery back to floor - 1 (keep all gear, relics, XP, gold & shards!)
        this.save.floor = Math.max(1, this.save.floor - 1);
        this.save.hp = stats.maxHp;
        this.playerArmor = 0;
        this.spawnEnemyForFloor(this.save.floor);
        this.battleLog = 'RETREATED & HEALED!';
        this.ctx?.audio.playGameOver();
        this.ctx?.requestSave();
      }
    }
  }

  private updateGear(input: InputState): void {
    const slots: GearSlot[] = ['weapon', 'armor', 'talisman'];
    const currentSlot = slots[this.gearSlotIndex];
    const items = GEAR_CATALOG.filter((g) => g.slot === currentSlot);

    if (input.jogDelta !== 0) {
      // Smoothly roll through items and wrap across Weapon -> Armor -> Talisman slots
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
      // Allow tapping directly on any pedestal in the room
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

  // --- Rendering ---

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

    // Inner bordered title card
    drawBox(ctx, 10, 8, SCREEN_WIDTH - 20, SCREEN_HEIGHT - 16, palette, 0, 3, 2);
    drawRect(ctx, 12, 10, SCREEN_WIDTH - 24, 12, palette, 3);
    drawMiniText(ctx, 'ANVIL & ALTAR // CART AA-001', SCREEN_WIDTH / 2, 13, palette, 0, 'center');

    // Animated floating 2-bit Relic Gem flanking crest
    const bob = Math.round(Math.sin(this.elapsed * 3.5) * 2);
    drawSprite(ctx, TILE_SPRITES[0], 24, 34 + bob, palette, 2);
    drawSprite(ctx, TILE_SPRITES[3], SCREEN_WIDTH - 48, 34 - bob, palette, 2);

    // Bold shaded 2-bit Title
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

    // Menu options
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

    drawMiniText(ctx, 'D-PAD:MOVE  A/START:GO', SCREEN_WIDTH / 2, 141, palette, 2, 'center');
  }

  private renderExpedition(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 0);

    // --- Top Status Ribbon (y=0..14) ---
    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    drawMiniText(ctx, `FL:${String(this.save.floor).padStart(2, '0')}`, 5, 4, palette, 0);
    drawMiniText(ctx, `LV:${this.save.level}`, 34, 4, palette, 1);
    drawMiniText(ctx, `G:${this.save.gold}`, 64, 4, palette, 0);
    drawMiniText(ctx, `SHD:${this.save.shards}`, 102, 4, palette, 1);
    drawMiniText(ctx, 'SEL:GEAR  STA:MENU', SCREEN_WIDTH - 4, 4, palette, 0, 'right');

    // --- Left: 6x6 2-Bit Match-3 Dungeon Board (x=6..126, y=18..138) ---
    drawBox(ctx, BOARD_X - 2, BOARD_Y - 2, GRID_SIZE * CELL_SIZE + 4, GRID_SIZE * CELL_SIZE + 4, palette, 1, 3);

    // Subtle checkerboard cell backing
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const cx = BOARD_X + c * CELL_SIZE;
        const cy = BOARD_Y + r * CELL_SIZE;
        drawRect(ctx, cx, cy, CELL_SIZE, CELL_SIZE, palette, (r + c) % 2 === 0 ? 0 : 1);
      }
    }

    // Draw Tiles
    const flashBlink = Math.floor(this.elapsed * 22) % 2 === 0;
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
        if (isSel) {
          drawBox(ctx, px + 1, py + 1, CELL_SIZE - 2, CELL_SIZE - 2, palette, 2, 3);
        }

        drawSprite(ctx, TILE_SPRITES[cell.kind], px + 4, py + 4, palette, 1);
      }
    }

    // Active Cursor Reticle
    if (this.boardState === 'idle') {
      const cx = BOARD_X + this.cursorC * CELL_SIZE;
      const cy = BOARD_Y + this.cursorR * CELL_SIZE;
      const cShade = Math.floor(this.elapsed * 6) % 2 === 0 ? 3 : 2;
      // 4 crisp corner brackets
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

    // 1. Enemy Encounter Card (y=18..86)
    const shakeX = this.enemyShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    drawBox(ctx, sx, 18, sw, 68, palette, 0, 3, 1);
    drawRect(ctx, sx + 1, 19, sw - 2, 10, palette, 2);
    drawMiniText(ctx, this.enemyName.slice(0, 14), sx + sw / 2, 22, palette, 0, 'center');

    // Monster 2-bit sprite (2x scale = 32x32!)
    const mSprite = MONSTER_SPRITES[this.enemySpriteKey] ?? MONSTER_SPRITES.slime;
    const idleBob = Math.round(Math.sin(this.elapsed * 4) * 1);
    drawSprite(ctx, mSprite, sx + 35 + shakeX, 31 + idleBob, palette, 2);

    // Enemy HP Bar
    const ePct = Math.max(0, Math.min(1, this.enemyHp / Math.max(1, this.enemyMaxHp)));
    drawMiniText(ctx, `HP ${this.enemyHp}/${this.enemyMaxHp}`, sx + 4, 66, palette, 3);
    drawMiniText(ctx, `T:${this.enemyTurnCountdown}`, sx + sw - 4, 66, palette, 2, 'right');
    drawBox(ctx, sx + 4, 74, sw - 8, 8, palette, 1, 3);
    drawRect(ctx, sx + 5, 75, Math.round((sw - 10) * ePct), 6, palette, 3);

    // 2. Player RPG Status Card (y=90..154)
    const stats = computePlayerStats(this.save);
    const pShake = this.playerShakeTimer > 0 ? (Math.floor(this.elapsed * 45) % 2 === 0 ? -2 : 2) : 0;
    drawBox(ctx, sx + pShake, 90, sw, 64, palette, 0, 3, 1);

    // Player HP
    const pPct = Math.max(0, Math.min(1, this.save.hp / Math.max(1, stats.maxHp)));
    drawMiniText(ctx, `HP ${this.save.hp}/${stats.maxHp}`, sx + 4, 94, palette, 3);
    if (this.playerArmor > 0) {
      drawMiniText(ctx, `SH:${this.playerArmor}`, sx + sw - 4, 94, palette, 2, 'right');
    } else {
      drawMiniText(ctx, `A${stats.atk}/D${stats.def}`, sx + sw - 4, 94, palette, 2, 'right');
    }
    drawBox(ctx, sx + 4, 101, sw - 8, 7, palette, 1, 3);
    drawRect(ctx, sx + 5, 102, Math.round((sw - 10) * pPct), 5, palette, 3);

    // XP Bar
    const xpNeed = xpForNextLevel(this.save.level);
    const xpPct = Math.max(0, Math.min(1, this.save.xp / xpNeed));
    drawMiniText(ctx, `XP ${this.save.xp}/${xpNeed}`, sx + 4, 112, palette, 2);
    drawBox(ctx, sx + 4, 119, sw - 8, 5, palette, 0, 2);
    drawRect(ctx, sx + 5, 120, Math.round((sw - 10) * xpPct), 3, palette, 2);

    // Relic Burst Gauge
    const burstReady = this.relicCharge >= 100;
    const burstBlink = burstReady && Math.floor(this.elapsed * 6) % 2 === 0;
    drawMiniText(
      ctx,
      burstReady ? 'B: ANVIL BURST!' : `RELIC ${Math.floor(this.relicCharge)}%`,
      sx + 4,
      129,
      palette,
      burstReady ? 3 : 2,
    );
    drawBox(ctx, sx + 4, 136, sw - 8, 7, palette, burstBlink ? 3 : 1, 3);
    drawRect(
      ctx,
      sx + 5,
      137,
      Math.round((sw - 10) * (this.relicCharge / 100)),
      5,
      palette,
      burstBlink ? 0 : 3,
    );

    drawMiniText(ctx, `RELICS ${this.save.restoredRelicIds.length}/12`, sx + sw / 2, 146, palette, 2, 'center');

    // --- Bottom Battle Log Bar (y=142..156, under board) ---
    drawBox(ctx, 4, 142, 124, 14, palette, 3, 3);
    drawMiniText(ctx, this.battleLog.slice(0, 28), 66, 147, palette, 0, 'center');

    // Floating Damage / Loot Numbers
    for (const pop of this.pops) {
      drawBox(ctx, pop.x - 16, pop.y - 2, 32, 9, palette, 0, 3);
      drawMiniText(ctx, pop.text, pop.x, pop.y, palette, 3, 'center');
    }

    // Brief Enemy Defeated Stamp
    if (this.defeatedBannerTimer > 0) {
      drawBox(ctx, 20, 62, 100, 22, palette, 3, 0, 2);
      drawText(ctx, 'FLOOR CLEAR!', 70, 69, palette, 0, 1, 'center');
    }
  }

  private renderGear(ctx: CanvasRenderingContext2D, palette: Palette2Bit): void {
    clearScreen(ctx, palette, 0);

    // Top bar
    drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
    drawMiniText(ctx, 'FORGE & GEAR', 6, 4, palette, 0);
    drawMiniText(ctx, `G:${this.save.gold}  SHD:${this.save.shards}`, SCREEN_WIDTH - 6, 4, palette, 0, 'right');

    // Slot Tabs
    const slots: GearSlot[] = ['weapon', 'armor', 'talisman'];
    slots.forEach((slot, idx) => {
      const active = idx === this.gearSlotIndex;
      const x = 6 + idx * 76;
      drawBox(ctx, x, 18, 72, 14, palette, active ? 3 : 1, 3);
      drawMiniText(ctx, slot.toUpperCase(), x + 36, 23, palette, active ? 0 : 3, 'center');
    });

    // Item List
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

    // Player Total Stats & Footer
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
        'L/R:TAB  U/D:ITEM  A:FORGE/EQUIP  B:BACK',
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
