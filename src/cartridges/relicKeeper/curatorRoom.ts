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
import { CURATOR_COLLECTIBLES, type RelicKeeperSave } from './data';
import { RELIC_ROOM_SPRITES } from './sprites';

export function renderCuratorRoom(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  save: RelicKeeperSave,
  selectedIndex: number,
  timeSec: number,
  toast: string | null,
): void {
  clearScreen(ctx, palette, 0);

  // --- Top HUD Strip ---
  drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
  drawMiniText(ctx, "CURATOR'S ROOM", 6, 4, palette, 0);
  drawMiniText(
    ctx,
    `RELICS ${save.restoredRelicIds.length}/${CURATOR_COLLECTIBLES.length}`,
    122,
    4,
    palette,
    1,
    'center',
  );
  drawMiniText(ctx, `SHARDS:${save.shards}`, SCREEN_WIDTH - 6, 4, palette, 0, 'right');

  // --- Back Sanctuary Wall (y=14..66) ---
  drawDitherRect(ctx, 0, 14, SCREEN_WIDTH, 50, palette, 1, 2);
  // Subtle masonry horizontal grooves
  for (let wy = 24; wy < 64; wy += 10) {
    drawRect(ctx, 0, wy, SCREEN_WIDTH, 1, palette, 2);
  }
  // Wainscoting / molding border
  drawRect(ctx, 0, 62, SCREEN_WIDTH, 3, palette, 3);
  drawRect(ctx, 0, 65, SCREEN_WIDTH, 1, palette, 0);

  // Arched Cathedral Window in center of back wall
  drawBox(ctx, 102, 18, 36, 36, palette, 0, 3);
  drawRect(ctx, 119, 19, 2, 34, palette, 2);
  drawRect(ctx, 103, 34, 34, 2, palette, 2);
  // Subtle arched corners
  drawRect(ctx, 103, 19, 4, 4, palette, 3);
  drawRect(ctx, 133, 19, 4, 4, palette, 3);

  // Left & Right wall bookshelf alcoves
  drawBox(ctx, 14, 22, 22, 34, palette, 2, 3);
  drawRect(ctx, 16, 32, 18, 2, palette, 3);
  drawRect(ctx, 16, 44, 18, 2, palette, 3);
  drawBox(ctx, 204, 22, 22, 34, palette, 2, 3);
  drawRect(ctx, 206, 32, 18, 2, palette, 3);
  drawRect(ctx, 206, 44, 18, 2, palette, 3);

  // --- Floorboards with Diagonal Sunlight Shaft (y=66..126) ---
  drawRect(ctx, 0, 66, SCREEN_WIDTH, 60, palette, 1);
  // Floor planks
  for (let fy = 74; fy < 126; fy += 8) {
    drawRect(ctx, 0, fy, SCREEN_WIDTH, 1, palette, 2);
  }
  // Sunlit bright rug/shaft under the arched window
  drawDitherRect(ctx, 84, 68, 72, 54, palette, 0, 1);
  drawBox(ctx, 92, 74, 56, 42, palette, 0, 2);

  // --- Render all 12 Progressive Collectibles & Pedestals ---
  CURATOR_COLLECTIBLES.forEach((item, idx) => {
    const owned = save.restoredRelicIds.includes(item.id);
    const isSelected = idx === selectedIndex;

    // Pedestal base
    drawBox(ctx, item.x - 2, item.y + 9, 16, 6, palette, owned ? 1 : 2, 3);
    drawRect(ctx, item.x, item.y + 11, 12, 2, palette, owned ? 0 : 1);

    if (owned) {
      const sprite = RELIC_ROOM_SPRITES[item.spriteKey];
      if (sprite) {
        // Gentle shimmer on restored relics
        const bob = isSelected ? Math.round(Math.sin(timeSec * 5) * 1) : 0;
        drawSprite(ctx, sprite, item.x, item.y - 3 + bob, palette, 1);
      }
      // Subtle sparkle pixel on alternating restored relics
      if (Math.floor(timeSec * 3 + idx) % 4 === 0) {
        drawRect(ctx, item.x + 11, item.y - 3, 1, 1, palette, 0);
      }
    } else {
      // Unrestored dusty silhouette pedestal with "?" marker
      drawDitherRect(ctx, item.x + 1, item.y - 1, 10, 9, palette, 1, 2);
      drawMiniText(ctx, '?', item.x + 6, item.y + 1, palette, 3, 'center');
    }

    // Blinking cursor bracket around selected pedestal
    if (isSelected) {
      const blink = Math.floor(timeSec * 6) % 2 === 0;
      const cShade = blink ? 3 : 0;
      drawRect(ctx, item.x - 4, item.y - 5, 4, 1, palette, cShade);
      drawRect(ctx, item.x - 4, item.y - 5, 1, 4, palette, cShade);
      drawRect(ctx, item.x + 12, item.y - 5, 4, 1, palette, cShade);
      drawRect(ctx, item.x + 15, item.y - 5, 1, 4, palette, cShade);
      drawRect(ctx, item.x - 4, item.y + 15, 4, 1, palette, cShade);
      drawRect(ctx, item.x - 4, item.y + 12, 1, 4, palette, cShade);
      drawRect(ctx, item.x + 12, item.y + 15, 4, 1, palette, cShade);
      drawRect(ctx, item.x + 15, item.y + 12, 1, 4, palette, cShade);
    }
  });

  // --- Bottom Inspection & Restoration Plaque (y=126..160) ---
  drawBox(ctx, 2, 126, SCREEN_WIDTH - 4, SCREEN_HEIGHT - 128, palette, 0, 3);
  const current = CURATOR_COLLECTIBLES[selectedIndex];
  const isOwned = save.restoredRelicIds.includes(current.id);

  drawText(ctx, current.name, 8, 130, palette, 3, 1, 'left');
  drawMiniText(ctx, current.bonusLabel, SCREEN_WIDTH - 8, 131, palette, 2, 'right');

  if (toast) {
    drawRect(ctx, 6, 140, SCREEN_WIDTH - 12, 14, palette, 3);
    drawMiniText(ctx, toast, SCREEN_WIDTH / 2, 144, palette, 0, 'center');
  } else {
    drawMiniText(ctx, current.lore, 8, 141, palette, 2, 'left');
    if (isOwned) {
      drawMiniText(ctx, 'RESTORED // PASSIVE ACTIVE', 8, 150, palette, 3, 'left');
    } else {
      const canAfford = save.shards >= current.shardCost;
      drawMiniText(
        ctx,
        canAfford
          ? `A: RESTORE (${current.shardCost} SHARDS)`
          : `NEED ${current.shardCost} SHARDS`,
        8,
        150,
        palette,
        canAfford ? 3 : 2,
        'left',
      );
    }
    drawMiniText(ctx, 'B:BACK', SCREEN_WIDTH - 8, 150, palette, 2, 'right');
  }
}
