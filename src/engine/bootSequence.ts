import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from './pixelFont';
import type { Palette2Bit } from './types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './types';

// Shaded 2-bit Anvil & Altar Crest (20x16)
const ANVIL_ALTAR_CREST: string[] = [
  '.........33.........',
  '........3013........',
  '.......301213.......',
  '.......312213.......',
  '........3223........',
  '....333333333333....',
  '..3300001111222333..',
  '.300111112222222333.',
  '..333222222222333...',
  '.....332222233......',
  '......3122233.......',
  '.....331222333......',
  '...3300112222333....',
  '..300111222222233...',
  '..333333333333333...',
  '....222222222222....',
];

export const BOOT_DURATION_SEC = 2.25;
export const BOOT_LOCK_TIME_SEC = 0.95;

export function renderBootSequence(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  elapsedSec: number,
  cartCode: string | null,
): void {
  clearScreen(ctx, palette, 0);

  // Subtle corner registration marks
  drawRect(ctx, 6, 6, 6, 1, palette, 1);
  drawRect(ctx, 6, 6, 1, 6, palette, 1);
  drawRect(ctx, SCREEN_WIDTH - 12, 6, 6, 1, palette, 1);
  drawRect(ctx, SCREEN_WIDTH - 7, 6, 1, 6, palette, 1);
  drawRect(ctx, 6, SCREEN_HEIGHT - 7, 6, 1, palette, 1);
  drawRect(ctx, 6, SCREEN_HEIGHT - 12, 1, 6, palette, 1);
  drawRect(ctx, SCREEN_WIDTH - 12, SCREEN_HEIGHT - 7, 6, 1, palette, 1);
  drawRect(ctx, SCREEN_WIDTH - 7, SCREEN_HEIGHT - 12, 1, 6, palette, 1);

  const tScroll = Math.min(1, elapsedSec / BOOT_LOCK_TIME_SEC);
  // Smooth cubic ease-out for nostalgic crisp drop-in
  const eased = 1 - Math.pow(1 - tScroll, 2.2);
  const logoY = Math.round(-44 + eased * (42 - -44));

  // Draw shaded crest centered above wordmark
  drawSprite(ctx, ANVIL_ALTAR_CREST, SCREEN_WIDTH / 2 - 20, logoY, palette, 2);

  // Wordmark with crisp 2-bit drop shadow
  const wordY = logoY + 37;
  drawText(ctx, 'ANVIL & ALTAR', SCREEN_WIDTH / 2 + 1, wordY + 1, palette, 1, 2, 'center');
  drawText(ctx, 'ANVIL & ALTAR', SCREEN_WIDTH / 2, wordY, palette, 3, 2, 'center');

  // Gleam sweep right after chime lock-in
  if (elapsedSec >= BOOT_LOCK_TIME_SEC && elapsedSec <= BOOT_LOCK_TIME_SEC + 0.42) {
    const gleamP = (elapsedSec - BOOT_LOCK_TIME_SEC) / 0.42;
    const gx = Math.floor(32 + gleamP * 176);
    drawRect(ctx, gx, wordY - 1, 4, 16, palette, 0);
  }

  // Post-lock system verification readout
  if (elapsedSec >= BOOT_LOCK_TIME_SEC) {
    const afterLock = elapsedSec - BOOT_LOCK_TIME_SEC;
    const blinkOn = Math.floor(afterLock * 7) % 2 === 0 || afterLock > 0.65;

    // Decorative divider rule
    drawRect(ctx, 44, wordY + 18, 152, 1, palette, 2);
    drawRect(ctx, 44, wordY + 19, 152, 1, palette, 1);

    if (blinkOn) {
      drawText(ctx, 'POCKET-01 // SYSTEM OK', SCREEN_WIDTH / 2, wordY + 25, palette, 3, 1, 'center');
    }

    const romLine = cartCode ? `ROM DETECTED: ${cartCode}` : 'NO CARTRIDGE INSERTED';
    drawMiniText(ctx, romLine, SCREEN_WIDTH / 2, wordY + 38, palette, 2, 'center');

    // Bottom tiny copyright line
    drawMiniText(ctx, '2-BIT HANDHELD OS V1.0', SCREEN_WIDTH / 2, SCREEN_HEIGHT - 13, palette, 1, 'center');
  }
}

export function renderEmptySlotOS(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  timeSec: number,
): void {
  clearScreen(ctx, palette, 0);

  // Subtle dithered header banner
  drawDitherRect(ctx, 0, 0, SCREEN_WIDTH, 18, palette, 0, 1);
  drawRect(ctx, 0, 18, SCREEN_WIDTH, 2, palette, 3);
  drawText(ctx, 'POCKET-01 // OS TRAY', SCREEN_WIDTH / 2, 5, palette, 3, 1, 'center');

  // Cartridge slot illustration box
  drawBox(ctx, 30, 30, 180, 74, palette, 0, 3, 1);
  drawBox(ctx, 42, 40, 156, 26, palette, 1, 2);

  // Animated cartridge icon bobbing above empty slot
  const bob = Math.round(Math.sin(timeSec * 3.8) * 2);
  drawBox(ctx, 96, 44 + bob, 48, 18, palette, 0, 3);
  drawRect(ctx, 102, 47 + bob, 36, 3, palette, 2);
  drawMiniText(ctx, 'NO CART', 120, 53 + bob, palette, 3, 'center');

  drawText(ctx, 'CARTRIDGE SLOT EMPTY', SCREEN_WIDTH / 2, 74, palette, 3, 1, 'center');
  drawMiniText(ctx, 'TAP TOP LIP OR PRESS A', SCREEN_WIDTH / 2, 88, palette, 2, 'center');

  // Blinking prompt bar
  const pulse = Math.floor(timeSec * 2.5) % 2 === 0;
  drawBox(ctx, 38, 114, 164, 20, palette, pulse ? 3 : 1, 3);
  drawText(
    ctx,
    'OPEN CARTRIDGE CASE',
    SCREEN_WIDTH / 2,
    121,
    palette,
    pulse ? 0 : 3,
    1,
    'center',
  );

  drawMiniText(ctx, 'SYS: HARDWARE  |  A: CASE', SCREEN_WIDTH / 2, 147, palette, 2, 'center');
}
