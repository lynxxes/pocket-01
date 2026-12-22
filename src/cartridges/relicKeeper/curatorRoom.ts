import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../../engine/pixelFont';
import type { Palette2Bit } from '../../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../engine/types';
import { getWorldDecayLevel, type RelicKeeperSave } from './data';
import { REALM_RELICS, WORLD_STATUS_LABELS } from './realms';
import {
  ASH_FLAKE_3,
  CLOUD_MINI_14,
  CRACK_SKY_26,
  MINI_COTTAGE_14,
  MINI_PINE_9,
  SPARKLE_5,
  SUN_MINI_11,
  VOID_ECLIPSE_MINI_18,
  drawBayerSky,
  drawLightShafts,
  drawPixelTerrain,
  drawSpriteFlippedX,
} from './sceneArt';
import { RELIC_ROOM_SPRITES } from './sprites';

function drawCathedralWindowViewport(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  decay: number,
  trueEnding: boolean,
  timeSec: number,
): void {
  // Large Arched Cathedral Window (x=82..158, y=17..57) showing hand-crafted pixel-art outside vista!
  const wx = 82;
  const wy = 17;
  const ww = 76;
  const wh = 40;

  drawBox(ctx, wx - 2, wy - 2, ww + 4, wh + 4, palette, 3, 3);

  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();

  if (trueEnding || decay <= 1) {
    // Serene Sunlit Outside World: Bayer sunlit sky, pixel sun, drifting clouds, hills, village cottage & pines
    drawBayerSky(ctx, wx, wy, ww, wh, palette, 0, 0, 1);
    drawSprite(ctx, SUN_MINI_11, wx + ww - 17, wy + 3, palette, 1);
    const cShift = Math.floor(timeSec * 4);
    drawSprite(ctx, CLOUD_MINI_14, wx + ((6 + cShift) % (ww - 12)), wy + 5, palette, 1);
    drawPixelTerrain(
      ctx,
      wx,
      wy,
      ww,
      wh,
      palette,
      (x) => 13 + Math.sin(x * 0.085) * 4,
      1,
      0,
      3,
      2,
    );
    drawSprite(ctx, MINI_PINE_9, wx + 8, wy + 20, palette, 1);
    drawSprite(ctx, MINI_COTTAGE_14, wx + 22, wy + 22, palette, 1);
    drawSprite(ctx, MINI_PINE_9, wx + 54, wy + 21, palette, 1);
    if (trueEnding) {
      drawLightShafts(ctx, wx, wy, ww, wh, palette, 3, timeSec, 0);
      drawSprite(ctx, SPARKLE_5, wx + 18, wy + 12, palette, 1);
    }
  } else if (decay <= 3) {
    // Dimming sky & hushed shadowed hills
    drawBayerSky(ctx, wx, wy, ww, wh, palette, 1, 1, 2);
    drawSprite(ctx, CLOUD_MINI_14, wx + 10, wy + 6, palette, 1);
    drawSpriteFlippedX(ctx, CLOUD_MINI_14, wx + 46, wy + 8, palette, 1);
    drawPixelTerrain(
      ctx,
      wx,
      wy,
      ww,
      wh,
      palette,
      (x) => 13 + Math.sin(x * 0.085) * 4,
      2,
      1,
      3,
      3,
    );
    drawSprite(ctx, MINI_COTTAGE_14, wx + 22, wy + 22, palette, 1);
  } else if (decay <= 5) {
    // Dark storm sky + falling ash flakes outside the arched glass
    drawBayerSky(ctx, wx, wy, ww, wh, palette, 2, 2, 3);
    drawPixelTerrain(
      ctx,
      wx,
      wy,
      ww,
      wh,
      palette,
      (x) => 12 + Math.sin(x * 0.085) * 3,
      3,
      2,
      3,
    );
    drawSprite(ctx, MINI_COTTAGE_14, wx + 22, wy + 23, palette, 1);
    for (let a = 0; a < 7; a++) {
      const ax = wx + ((a * 13 + Math.floor(timeSec * 9)) % (ww - 4));
      const ay = wy + ((a * 9 + Math.floor(timeSec * 14)) % (wh - 4));
      drawSprite(ctx, ASH_FLAKE_3, ax, ay, palette, 1);
    }
  } else if (decay <= 7) {
    // Cracked dark sky, jagged pixel-art rift & heavy ashfall
    drawBayerSky(ctx, wx, wy, ww, wh, palette, 3, 2, 3);
    drawPixelTerrain(
      ctx,
      wx,
      wy,
      ww,
      wh,
      palette,
      (x) => 11 + Math.sin(x * 0.085) * 3,
      3,
      2,
      3,
    );
    drawSprite(ctx, CRACK_SKY_26, wx + 18, wy + 3, palette, 1);
    drawSpriteFlippedX(ctx, CRACK_SKY_26, wx + 42, wy + 6, palette, 1);
    for (let a = 0; a < 9; a++) {
      const ax = wx + ((a * 11 + Math.floor(timeSec * 14)) % (ww - 4));
      const ay = wy + ((a * 7 + Math.floor(timeSec * 18)) % (wh - 4));
      drawSprite(ctx, ASH_FLAKE_3, ax, ay, palette, 1);
    }
  } else {
    // 8/8 BLIGHT UNBOUND: Void eclipse bitmap + fractured sky rifts + falling ash
    drawBayerSky(ctx, wx, wy, ww, wh, palette, 3, 3, 2);
    const pulseY = Math.round(Math.sin(timeSec * 3.2) * 1);
    drawSprite(ctx, VOID_ECLIPSE_MINI_18, wx + 29, wy + 7 + pulseY, palette, 1);
    drawSprite(ctx, CRACK_SKY_26, wx + 4, wy + 2, palette, 1);
    drawSpriteFlippedX(ctx, CRACK_SKY_26, wx + 46, wy + 4, palette, 1);
    for (let a = 0; a < 10; a++) {
      const ax = wx + ((a * 13 + Math.floor(timeSec * 18)) % (ww - 4));
      const ay = wy + ((a * 9 + Math.floor(timeSec * 20)) % (wh - 4));
      drawSprite(ctx, ASH_FLAKE_3, ax, ay, palette, 1);
    }
  }

  // Cathedral Window Gothic Pointed Arch Corners & Mullions
  ctx.fillStyle = palette[3];
  ctx.fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
  ctx.fillRect(wx, wy + 21, ww, 2);
  // Stepped Gothic stone arch corners (not chunky squares)
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(wx, wy + i, 6 - i, 1);
    ctx.fillRect(wx + ww - (6 - i), wy + i, 6 - i, 1);
  }

  ctx.restore();
}

export function renderCuratorRoom(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  save: RelicKeeperSave,
  selectedIndex: number,
  timeSec: number,
  toast: string | null,
): void {
  const decay = getWorldDecayLevel(save);
  const trueEnding = save.trueEndingReached;
  const heldOnPedestalCount = REALM_RELICS.filter(
    (r) => save.claimedRelicIds.includes(r.id) && !save.returnedRelicIds.includes(r.id),
  ).length;

  clearScreen(ctx, palette, 0);

  // --- Top HUD Strip ---
  drawRect(ctx, 0, 0, SCREEN_WIDTH, 13, palette, 3);
  drawMiniText(ctx, "CURATOR'S ROOM", 5, 4, palette, 0);
  drawMiniText(
    ctx,
    trueEnding
      ? 'WARDS: 8/8 RESTORED'
      : save.act === 2
        ? `RETURNED ${save.returnedRelicIds.length}/8`
        : `RELICS ${heldOnPedestalCount}/8`,
    SCREEN_WIDTH - 5,
    4,
    palette,
    0,
    'right',
  );

  // --- Sanctuary Back Wall (y=13..63) ---
  drawDitherRect(
    ctx,
    0,
    13,
    SCREEN_WIDTH,
    50,
    palette,
    decay >= 6 ? 2 : 1,
    decay >= 6 ? 3 : 2,
  );
  for (let wy = 23; wy < 62; wy += 10) {
    drawRect(ctx, 0, wy, SCREEN_WIDTH, 1, palette, 2);
  }
  drawRect(ctx, 0, 61, SCREEN_WIDTH, 3, palette, 3);
  drawRect(ctx, 0, 64, SCREEN_WIDTH, 1, palette, 0);

  // Left & Right Archive Bookshelves with Pixel Book Spines
  const drawBookshelf = (bx: number) => {
    drawBox(ctx, bx, 20, 24, 36, palette, 2, 3);
    for (const sy of [23, 34, 45]) {
      drawRect(ctx, bx + 2, sy + 7, 20, 2, palette, 3);
      for (let b = 0; b < 6; b++) {
        const bh = 5 + ((b * 3 + sy) % 3);
        drawRect(ctx, bx + 3 + b * 3, sy + 7 - bh, 2, bh, palette, b % 2 === 0 ? 0 : 1);
      }
    }
  };
  drawBookshelf(10);
  drawBookshelf(206);

  // World-Status Readout Badges flanking the Arched Window
  const worldLabel = trueEnding ? 'RESTORED' : WORLD_STATUS_LABELS[decay] ?? 'SERENE';
  drawBox(ctx, 38, 22, 38, 18, palette, decay >= 5 ? 3 : 0, 3);
  drawMiniText(ctx, 'WORLD:', 57, 25, palette, decay >= 5 ? 1 : 2, 'center');
  drawMiniText(ctx, worldLabel.slice(0, 9), 57, 32, palette, decay >= 5 ? 0 : 3, 'center');

  drawBox(ctx, 164, 22, 38, 18, palette, decay >= 5 ? 3 : 0, 3);
  drawMiniText(ctx, 'DECAY:', 183, 25, palette, decay >= 5 ? 1 : 2, 'center');
  drawMiniText(
    ctx,
    trueEnding ? '0/8 OK' : `${decay}/8`,
    183,
    32,
    palette,
    decay >= 5 ? 0 : 3,
    'center',
  );

  // Enlarged Cathedral Window Pixel-Art World-Decay Viewport
  drawCathedralWindowViewport(ctx, palette, decay, trueEnding, timeSec);

  // --- Sanctuary Floorboards (y=65..124) ---
  drawRect(ctx, 0, 65, SCREEN_WIDTH, 60, palette, decay >= 6 ? 2 : 1);
  for (let fy = 73; fy < 124; fy += 8) {
    drawRect(ctx, 0, fy, SCREEN_WIDTH, 1, palette, decay >= 6 ? 3 : 2);
  }

  // Sunlight Shaft / Rug under Window
  if (trueEnding || decay <= 3) {
    const shaftW = trueEnding ? 112 : 84 - decay * 10;
    const shaftX = Math.round((SCREEN_WIDTH - shaftW) / 2);
    drawDitherRect(ctx, shaftX, 66, shaftW, 56, palette, 0, 1);
  }

  // --- TRUE ENDING PAYOFF: Empty Sanctuary + Single Engraved Plaque ---
  if (trueEnding) {
    for (const relic of REALM_RELICS) {
      drawBox(ctx, relic.pedestalX - 1, relic.pedestalY + 9, 14, 5, palette, 1, 3);
      drawRect(ctx, relic.pedestalX + 1, relic.pedestalY + 11, 10, 1, palette, 0);
    }

    drawBox(ctx, 32, 74, SCREEN_WIDTH - 64, 42, palette, 0, 3, 2);
    drawBox(ctx, 36, 78, SCREEN_WIDTH - 72, 34, palette, 1, 3);
    drawText(ctx, 'NOTHING KEPT.', SCREEN_WIDTH / 2, 84, palette, 3, 1, 'center');
    drawText(ctx, 'EVERYTHING SAVED.', SCREEN_WIDTH / 2, 97, palette, 3, 1, 'center');

    drawBox(ctx, 2, 126, SCREEN_WIDTH - 4, SCREEN_HEIGHT - 128, palette, 0, 3);
    drawMiniText(ctx, 'THE GRAND ARCHIVE // TRUE ENDING', 8, 132, palette, 3);
    drawMiniText(ctx, 'ALL 8 WARDS RESTORED TO THEIR SHRINES.', 8, 142, palette, 2);
    drawMiniText(ctx, 'B:BACK TO TITLE', SCREEN_WIDTH - 8, 150, palette, 3, 'right');
    return;
  }

  // --- Render All 8 Legendary Realm Ward Pedestals ---
  REALM_RELICS.forEach((relic, idx) => {
    const claimed = save.claimedRelicIds.includes(relic.id);
    const returned = save.returnedRelicIds.includes(relic.id);
    const onPedestal = claimed && !returned;
    const isSelected = idx === selectedIndex;

    drawBox(ctx, relic.pedestalX - 2, relic.pedestalY + 9, 16, 6, palette, onPedestal ? 0 : 2, 3);
    drawRect(ctx, relic.pedestalX, relic.pedestalY + 11, 12, 2, palette, onPedestal ? 0 : 1);

    if (onPedestal) {
      const sprite = RELIC_ROOM_SPRITES[relic.spriteKey] ?? RELIC_ROOM_SPRITES.seed_dawn;
      const bob = isSelected ? Math.round(Math.sin(timeSec * 5) * 1) : 0;
      drawSprite(ctx, sprite, relic.pedestalX, relic.pedestalY - 3 + bob, palette, 1);
      if (Math.floor(timeSec * 3.5 + idx) % 3 === 0) {
        drawSprite(ctx, SPARKLE_5, relic.pedestalX + 9, relic.pedestalY - 5, palette, 1);
      }
    } else if (returned) {
      drawMiniText(ctx, 'OK', relic.pedestalX + 6, relic.pedestalY + 1, palette, 0, 'center');
    } else {
      drawDitherRect(ctx, relic.pedestalX + 1, relic.pedestalY - 1, 10, 9, palette, 1, 2);
      drawMiniText(ctx, '?', relic.pedestalX + 6, relic.pedestalY + 1, palette, 3, 'center');
    }

    if (isSelected) {
      const blink = Math.floor(timeSec * 6) % 2 === 0;
      const cShade = blink ? 3 : 0;
      drawRect(ctx, relic.pedestalX - 4, relic.pedestalY - 5, 4, 1, palette, cShade);
      drawRect(ctx, relic.pedestalX - 4, relic.pedestalY - 5, 1, 4, palette, cShade);
      drawRect(ctx, relic.pedestalX + 12, relic.pedestalY - 5, 4, 1, palette, cShade);
      drawRect(ctx, relic.pedestalX + 15, relic.pedestalY - 5, 1, 4, palette, cShade);
      drawRect(ctx, relic.pedestalX - 4, relic.pedestalY + 15, 4, 1, palette, cShade);
      drawRect(ctx, relic.pedestalX - 4, relic.pedestalY + 12, 1, 4, palette, cShade);
      drawRect(ctx, relic.pedestalX + 12, relic.pedestalY + 15, 4, 1, palette, cShade);
      drawRect(ctx, relic.pedestalX + 15, relic.pedestalY + 12, 1, 4, palette, cShade);
    }
  });

  // --- Bottom Inspection Plaque (y=126..160) ---
  drawBox(ctx, 2, 126, SCREEN_WIDTH - 4, SCREEN_HEIGHT - 128, palette, 0, 3);
  const current = REALM_RELICS[selectedIndex % REALM_RELICS.length];
  const claimed = save.claimedRelicIds.includes(current.id);
  const returned = save.returnedRelicIds.includes(current.id);

  drawText(
    ctx,
    claimed ? current.name : `WARD 0${current.realmIndex + 1} (LOCKED)`,
    8,
    130,
    palette,
    3,
    1,
    'left',
  );
  drawMiniText(ctx, current.bonusLabel, SCREEN_WIDTH - 8, 131, palette, 2, 'right');

  if (toast) {
    drawRect(ctx, 6, 140, SCREEN_WIDTH - 12, 14, palette, 3);
    drawMiniText(ctx, toast, SCREEN_WIDTH / 2, 144, palette, 0, 'center');
  } else {
    const lore = returned
      ? current.act2Lore
      : claimed
        ? current.act1Lore
        : `CLAIM IN REALM ${current.realmIndex + 1} EXPEDITION.`;
    drawMiniText(ctx, lore, 8, 141, palette, 2, 'left');

    const statusLine = returned
      ? 'RETURNED TO SHRINE // HEALED'
      : claimed
        ? 'ON PEDESTAL // RESOLVE ACTIVE'
        : 'PEDESTAL EMPTY';
    drawMiniText(ctx, statusLine, 8, 150, palette, 3, 'left');
    drawMiniText(ctx, 'L/R/JOG  B:BACK', SCREEN_WIDTH - 8, 150, palette, 2, 'right');
  }
}
