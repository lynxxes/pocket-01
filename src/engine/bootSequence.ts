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

// Compact 2-bit shaded Anvil & Altar Crest (16x12)
const ANVIL_MINI_CREST: string[] = [
  '.......33.......',
  '......3013......',
  '......3123......',
  '..333333333333..',
  '3300011122223333',
  '.3322222222333..',
  '....3322233.....',
  '.....31223......',
  '...330122233....',
  '..30011222233...',
  '..33333333333...',
  '....22222222....',
];

export const BOOT_LOCK_TIME_SEC = 0.88;
export const BOOT_DURATION_SEC = 2.28; // ~0.88s drop-in + ~1.40s clean hold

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
  const eased = 1 - Math.pow(1 - tScroll, 2.3);
  const titleY = Math.round(-28 + eased * (56 - -28));

  // Bold 2-bit POCKET-01 wordmark dropping smoothly into center screen
  drawText(ctx, 'POCKET-01', SCREEN_WIDTH / 2 + 1, titleY + 1, palette, 1, 2, 'center');
  drawText(ctx, 'POCKET-01', SCREEN_WIDTH / 2, titleY, palette, 3, 2, 'center');

  // Gleam sweep right as the rising 2-tone boot chime locks in
  if (elapsedSec >= BOOT_LOCK_TIME_SEC && elapsedSec <= BOOT_LOCK_TIME_SEC + 0.36) {
    const gleamP = (elapsedSec - BOOT_LOCK_TIME_SEC) / 0.36;
    const gx = Math.floor(46 + gleamP * 148);
    drawRect(ctx, gx, titleY - 1, 4, 16, palette, 0);
  }

  // Subtitle GAMING CONSOLE + Anvil & Altar micro-mark appear cleanly on lock-in
  if (elapsedSec >= BOOT_LOCK_TIME_SEC) {
    const afterLock = elapsedSec - BOOT_LOCK_TIME_SEC;

    // Crisp horizontal divider rule
    drawRect(ctx, 54, titleY + 19, 132, 1, palette, 2);
    drawRect(ctx, 54, titleY + 20, 132, 1, palette, 1);

    // GAMING CONSOLE subtitle
    drawText(ctx, 'GAMING CONSOLE', SCREEN_WIDTH / 2, titleY + 26, palette, 3, 1, 'center');

    // Compact Anvil & Altar micro-mark beneath
    if (afterLock >= 0.14) {
      drawSprite(ctx, ANVIL_MINI_CREST, SCREEN_WIDTH / 2 - 8, titleY + 42, palette, 1);
      drawMiniText(ctx, 'ANVIL & ALTAR', SCREEN_WIDTH / 2, titleY + 58, palette, 2, 'center');
    }

    // Subtle bottom cartridge detection line
    const romLine = cartCode ? `CARTRIDGE: ${cartCode}` : 'NO CARTRIDGE INSERTED';
    drawMiniText(ctx, romLine, SCREEN_WIDTH / 2, SCREEN_HEIGHT - 12, palette, 1, 'center');
  }
}

export function renderEmptySlotOS(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  timeSec: number,
): void {
  clearScreen(ctx, palette, 0);

  drawDitherRect(ctx, 0, 0, SCREEN_WIDTH, 18, palette, 0, 1);
  drawRect(ctx, 0, 18, SCREEN_WIDTH, 2, palette, 3);
  drawText(ctx, 'POCKET-01 // OS TRAY', SCREEN_WIDTH / 2, 5, palette, 3, 1, 'center');

  drawBox(ctx, 26, 30, 188, 74, palette, 0, 3, 1);
  drawBox(ctx, 38, 40, 164, 26, palette, 1, 2);

  const bob = Math.round(Math.sin(timeSec * 3.8) * 2);
  drawBox(ctx, 94, 44 + bob, 52, 18, palette, 0, 3);
  drawRect(ctx, 100, 47 + bob, 40, 3, palette, 2);
  drawMiniText(ctx, 'NO CART', 120, 53 + bob, palette, 3, 'center');

  drawText(ctx, 'NO CARTRIDGE INSERTED', SCREEN_WIDTH / 2, 74, palette, 3, 1, 'center');
  drawMiniText(ctx, 'PRESS A/START OR FLIP REAR BAY', SCREEN_WIDTH / 2, 88, palette, 2, 'center');

  const pulse = Math.floor(timeSec * 2.5) % 2 === 0;
  drawBox(ctx, 38, 114, 164, 20, palette, pulse ? 3 : 1, 3);
  drawText(
    ctx,
    'FLIP TO REAR BAY',
    SCREEN_WIDTH / 2,
    121,
    palette,
    pulse ? 0 : 3,
    1,
    'center',
  );

  drawRect(ctx, 0, SCREEN_HEIGHT - 13, SCREEN_WIDTH, 13, palette, 3);
  drawMiniText(ctx, 'A/START:REAR BAY  SYS:BIOS OS', SCREEN_WIDTH / 2, SCREEN_HEIGHT - 9, palette, 0, 'center');
}
