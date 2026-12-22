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
import { RELIC_ROOM_SPRITES } from './sprites';

function drawCathedralWindowViewport(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  decay: number,
  trueEnding: boolean,
  timeSec: number,
): void {
  // Large Arched Cathedral Window (x=82..158, y=17..58) showing the live state of the outside world!
  const wx = 82;
  const wy = 17;
  const ww = 76;
  const wh = 40;

  drawBox(ctx, wx - 2, wy - 2, ww + 4, wh + 4, palette, 3, 3);

  // Sky tone shifts progressively from bright (0) to pitch-black Blight (8)
  if (trueEnding || decay <= 1) {
    drawRect(ctx, wx, wy, ww, wh, palette, 0);
    // Warm sunlit sky + drifting pixel clouds
    const c1 = ((Math.floor(timeSec * 6) + 8) % (ww - 16)) + wx + 2;
    drawRect(ctx, c1, wy + 7, 14, 3, palette, 1);
    drawRect(ctx, wx + ww - 18, wy + 6, 9, 9, palette, 1);
    drawRect(ctx, wx + ww - 16, wy + 8, 5, 5, palette, 0);
    // Green horizon hills
    drawRect(ctx, wx, wy + 29, ww, 11, palette, 1);
    drawRect(ctx, wx + 6, wy + 26, 26, 4, palette, 1);
    drawRect(ctx, wx + 42, wy + 27, 28, 4, palette, 2);
  } else if (decay <= 3) {
    // Dimming sky & still horizon
    drawDitherRect(ctx, wx, wy, ww, wh, palette, 0, 1);
    drawRect(ctx, wx, wy + 28, ww, 12, palette, 2);
    drawRect(ctx, wx + 10, wy + 10, 22, 3, palette, 2);
  } else if (decay <= 5) {
    // Dark storm sky + falling ash outside the glass
    drawDitherRect(ctx, wx, wy, ww, wh, palette, 1, 2);
    drawRect(ctx, wx, wy + 28, ww, 12, palette, 3);
    for (let a = 0; a < 10; a++) {
      const ax = wx + ((a * 11 + Math.floor(timeSec * 9)) % (ww - 2));
      const ay = wy + ((a * 7 + Math.floor(timeSec * 14)) % (wh - 4));
      drawRect(ctx, ax, ay, 2, 2, palette, a % 2 === 0 ? 0 : 3);
    }
  } else if (decay <= 7) {
    // Cracked dark sky, jagged rift fissures, heavy ashfall
    drawDitherRect(ctx, wx, wy, ww, wh, palette, 2, 3);
    drawRect(ctx, wx, wy + 29, ww, 11, palette, 3);
    // Jagged white/dark horizon crack
    for (let k = 0; k < 10; k++) {
      drawRect(ctx, wx + 14 + k * 5, wy + 6 + ((k * 3) % 10) + k, 4, 2, palette, 0);
    }
    for (let a = 0; a < 14; a++) {
      const ax = wx + ((a * 13 + Math.floor(timeSec * 15)) % (ww - 2));
      const ay = wy + ((a * 9 + Math.floor(timeSec * 20)) % (wh - 4));
      drawRect(ctx, ax, ay, 2, 2, palette, 0);
    }
  } else {
    // 8/8 BLIGHT UNBOUND: Pitch-black void sky with pulsing hollow eclipse & static tears
    drawRect(ctx, wx, wy, ww, wh, palette, 3);
    const pulse = Math.floor(timeSec * 4) % 2 === 0;
    drawBox(ctx, wx + 29, wy + 8, 18, 18, palette, 0, 3);
    drawRect(ctx, wx + 32, wy + 11, 12, 12, palette, 3);
    drawRect(ctx, wx + 37, wy + 13, 2, 8, palette, pulse ? 0 : 1);
    // Static tears across the glass
    for (let s = 0; s < 12; s++) {
      const sx = wx + ((s * 17 + Math.floor(timeSec * 36)) % (ww - 6));
      const sy = wy + ((s * 13) % (wh - 2));
      drawRect(ctx, sx, sy, 5, 1, palette, s % 2 === 0 ? 0 : 2);
    }
  }

  // Cathedral Window Mullions & Arched Top Corners
  drawRect(ctx, wx + ww / 2 - 1, wy, 2, wh, palette, 3);
  drawRect(ctx, wx, wy + 21, ww, 2, palette, 3);
  drawRect(ctx, wx, wy, 5, 5, palette, 3);
  drawRect(ctx, wx + ww - 5, wy, 5, 5, palette, 3);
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

  // --- Sanctuary Back Wall (y=13..63) — darkens slightly with outside decay ---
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

  // Left & Right Archive Bookshelves
  drawBox(ctx, 10, 20, 24, 36, palette, 2, 3);
  drawRect(ctx, 12, 30, 20, 2, palette, 3);
  drawRect(ctx, 12, 42, 20, 2, palette, 3);
  drawBox(ctx, 206, 20, 24, 36, palette, 2, 3);
  drawRect(ctx, 208, 30, 20, 2, palette, 3);
  drawRect(ctx, 208, 42, 20, 2, palette, 3);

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

  // Enlarged Cathedral Window World-Decay Viewport
  drawCathedralWindowViewport(ctx, palette, decay, trueEnding, timeSec);

  // --- Sanctuary Floorboards (y=65..124) ---
  drawRect(ctx, 0, 65, SCREEN_WIDTH, 60, palette, decay >= 6 ? 2 : 1);
  for (let fy = 73; fy < 124; fy += 8) {
    drawRect(ctx, 0, fy, SCREEN_WIDTH, 1, palette, decay >= 6 ? 3 : 2);
  }

  // Sunlight Shaft / Rug under Window (narrows & dims as world decays, floods bright in True Ending!)
  if (trueEnding || decay <= 3) {
    const shaftW = trueEnding ? 112 : 84 - decay * 10;
    const shaftX = Math.round((SCREEN_WIDTH - shaftW) / 2);
    drawDitherRect(ctx, shaftX, 66, shaftW, 56, palette, 0, 1);
  }

  // --- TRUE ENDING PAYOFF: Empty Sanctuary + Single Engraved Plaque ---
  if (trueEnding) {
    // 8 cleanly emptied stone pedestals standing peacefully in the sunlight
    for (const relic of REALM_RELICS) {
      drawBox(ctx, relic.pedestalX - 1, relic.pedestalY + 9, 14, 5, palette, 1, 3);
      drawRect(ctx, relic.pedestalX + 1, relic.pedestalY + 11, 10, 1, palette, 0);
    }

    // Center Engraved Stone Plaque ("NOTHING KEPT. EVERYTHING SAVED.")
    drawBox(ctx, 32, 74, SCREEN_WIDTH - 64, 42, palette, 0, 3, 2);
    drawBox(ctx, 36, 78, SCREEN_WIDTH - 72, 34, palette, 1, 3);
    drawText(ctx, 'NOTHING KEPT.', SCREEN_WIDTH / 2, 84, palette, 3, 1, 'center');
    drawText(ctx, 'EVERYTHING SAVED.', SCREEN_WIDTH / 2, 97, palette, 3, 1, 'center');

    // Bottom Status Plaque
    drawBox(ctx, 2, 126, SCREEN_WIDTH - 4, SCREEN_HEIGHT - 128, palette, 0, 3);
    drawMiniText(ctx, 'THE GRAND ARCHIVE // TRUE ENDING', 8, 132, palette, 3);
    drawMiniText(
      ctx,
      'ALL 8 WARDS RESTORED TO THEIR SHRINES.',
      8,
      142,
      palette,
      2,
    );
    drawMiniText(ctx, 'B:BACK TO TITLE', SCREEN_WIDTH - 8, 150, palette, 3, 'right');
    return;
  }

  // --- Render All 8 Legendary Realm Ward Pedestals ---
  REALM_RELICS.forEach((relic, idx) => {
    const claimed = save.claimedRelicIds.includes(relic.id);
    const returned = save.returnedRelicIds.includes(relic.id);
    const onPedestal = claimed && !returned;
    const isSelected = idx === selectedIndex;

    // Pedestal base
    drawBox(ctx, relic.pedestalX - 2, relic.pedestalY + 9, 16, 6, palette, onPedestal ? 0 : 2, 3);
    drawRect(ctx, relic.pedestalX, relic.pedestalY + 11, 12, 2, palette, onPedestal ? 0 : 1);

    if (onPedestal) {
      // Gleaming stolen Relic safe inside the Curator's Room!
      const sprite = RELIC_ROOM_SPRITES[relic.spriteKey] ?? RELIC_ROOM_SPRITES.seed_dawn;
      const bob = isSelected ? Math.round(Math.sin(timeSec * 5) * 1) : 0;
      drawSprite(ctx, sprite, relic.pedestalX, relic.pedestalY - 3 + bob, palette, 1);
      // Pristine museum sparkle contrast
      if (Math.floor(timeSec * 3.5 + idx) % 3 === 0) {
        drawRect(ctx, relic.pedestalX + 11, relic.pedestalY - 3, 2, 2, palette, 0);
      }
    } else if (returned) {
      // Returned in Act II: cleanly emptied pedestal with quiet peace mark
      drawMiniText(ctx, 'OK', relic.pedestalX + 6, relic.pedestalY + 1, palette, 0, 'center');
    } else {
      // Unclaimed empty museum slot
      drawDitherRect(ctx, relic.pedestalX + 1, relic.pedestalY - 1, 10, 9, palette, 1, 2);
      drawMiniText(ctx, '?', relic.pedestalX + 6, relic.pedestalY + 1, palette, 3, 'center');
    }

    // Blinking cursor bracket around selected pedestal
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
