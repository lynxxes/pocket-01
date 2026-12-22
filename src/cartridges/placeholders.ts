import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../engine/pixelFont';
import type { Cartridge, CartridgeContext, InputState, Palette2Bit } from '../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/types';

const TOWER_SPRITE: string[] = [
  '.....33.....',
  '....3013....',
  '...3.33.3...',
  '..3..33..3..',
  '....3223....',
  '....3123....',
  '...322223...',
  '...312223...',
  '..32222223..',
  '..31222223..',
  '.3222332223.',
  '333333333333',
];

const SKULL_SPRITE: string[] = [
  '...333333...',
  '..30011223..',
  '.3000112223.',
  '.3011112223.',
  '.3033113323.',
  '.3133113323.',
  '.3111331123.',
  '..31122223..',
  '...332233...',
  '...303033...',
  '...333333...',
  '....2222....',
];

function createDevPlaceholderCartridge(opts: {
  id: string;
  code: string;
  title: string;
  subtitle: string;
  genre: string;
  shellColor: string;
  sprite: string[];
  romAddr: string;
}): Cartridge {
  let ctxRef: CartridgeContext | null = null;
  let elapsed = 0;

  return {
    id: opts.id,
    code: opts.code,
    title: opts.title,
    subtitle: opts.subtitle,
    playable: false,
    shellColor: opts.shellColor,

    renderLabelArt(ctx, w, h, palette) {
      clearScreen(ctx, palette, 0);
      drawDitherRect(ctx, 0, 0, w, h, palette, 0, 1);
      drawBox(ctx, 3, 3, w - 6, h - 6, palette, 0, 3);
      drawRect(ctx, 3, 3, w - 6, 15, palette, 3);
      drawMiniText(ctx, `${opts.code} // ${opts.genre}`, w / 2, 8, palette, 0, 'center');

      drawSprite(ctx, opts.sprite, w / 2 - 12, 22, palette, 2);

      drawRect(ctx, 8, h - 22, w - 16, 15, palette, 2);
      drawText(ctx, opts.title, w / 2, h - 18, palette, 0, 1, 'center');
    },

    init(ctx) {
      ctxRef = ctx;
      elapsed = 0;
      ctx.audio.stopBgm();
    },

    update(dt, input: InputState) {
      elapsed += dt;
      if (input.justPressed.a || input.justPressed.b || input.justPressed.start) {
        ctxRef?.audio.playInvalid();
      }
    },

    render(ctx, palette: Palette2Bit) {
      clearScreen(ctx, palette, 0);

      // Top diagnostic header bar
      drawRect(ctx, 0, 0, SCREEN_WIDTH, 18, palette, 3);
      drawText(ctx, `${opts.code} // ${opts.title}`, 8, 5, palette, 0, 1, 'left');
      drawMiniText(ctx, 'DEV ROM', SCREEN_WIDTH - 8, 6, palette, 1, 'right');

      // Warning frame
      drawBox(ctx, 14, 26, SCREEN_WIDTH - 28, 84, palette, 0, 3, 1);
      drawDitherRect(ctx, 16, 28, SCREEN_WIDTH - 32, 16, palette, 1, 2);
      drawText(ctx, 'DEV CARTRIDGE NOT FLASHED', SCREEN_WIDTH / 2, 32, palette, 3, 1, 'center');

      // Emblem & metadata
      drawSprite(ctx, opts.sprite, 26, 54, palette, 2);

      drawMiniText(ctx, `PROJECT : ${opts.title}`, 64, 54, palette, 3);
      drawMiniText(ctx, `STATUS  : ${opts.subtitle}`, 64, 64, palette, 2);
      drawMiniText(ctx, `ROM BANK: ${opts.romAddr} [FF FF]`, 64, 74, palette, 2);
      drawMiniText(ctx, `CHECKSUM: 0X0000 (EMPTY)`, 64, 84, palette, 2);

      // Animated scrolling hex diagnostics strip
      const tick = Math.floor(elapsed * 4);
      const hexLine = Array.from({ length: 8 }, (_, i) =>
        ((tick + i * 17) & 0xff).toString(16).padStart(2, '0').toUpperCase(),
      ).join(' ');
      drawBox(ctx, 14, 118, SCREEN_WIDTH - 28, 18, palette, 1, 3);
      drawMiniText(ctx, `BUS: ${hexLine}`, SCREEN_WIDTH / 2, 124, palette, 3, 'center');

      // Permanent 1-line dynamic hardware button footer
      drawRect(ctx, 0, SCREEN_HEIGHT - 12, SCREEN_WIDTH, 12, palette, 3);
      drawMiniText(
        ctx,
        'FLIP:REAR BAY  SYS:OS  PWR:REBOOT',
        SCREEN_WIDTH / 2,
        SCREEN_HEIGHT - 9,
        palette,
        0,
        'center',
      );
    },

    serializeSave() {
      return null;
    },

    loadSave() {
      // No-op for placeholder dev ROMs
    },

    destroy() {
      ctxRef = null;
    },
  };
}

export const echo01Cartridge = createDevPlaceholderCartridge({
  id: 'aa-002-echo-01',
  code: 'AA-002',
  title: 'ECHO-01',
  subtitle: 'COMING SOON // RPG',
  genre: 'RPG',
  shellColor: '#30394A',
  sprite: TOWER_SPRITE,
  romAddr: '0X0400',
});

export const crypt01Cartridge = createDevPlaceholderCartridge({
  id: 'aa-003-crypt-01',
  code: 'AA-003',
  title: 'CRYPT-01',
  subtitle: 'COMING SOON // ROGUELIKE',
  genre: 'ROGUE',
  shellColor: '#3B2C32',
  sprite: SKULL_SPRITE,
  romAddr: '0X0800',
});
