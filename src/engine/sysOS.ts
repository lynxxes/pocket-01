import {
  clearScreen,
  drawBox,
  drawMiniText,
  drawRect,
} from './pixelFont';
import { UNIFIED_THEMES, getUnifiedTheme } from './themes';
import type { AudioSettings, AudioSynth, ConsoleConfig, InputState, Palette2Bit } from './types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from './types';

export type SysOSView = 'root' | 'themes' | 'audio' | 'display' | 'system';

export interface SysOSActions {
  onPreviewTheme: (themeId: string) => void;
  onCommitConfig: (patch: Partial<ConsoleConfig>) => void;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onResumeGame: () => void;
  onResetCartridge: () => void;
  onFlipRearBay: () => void;
  onExportSav: () => void;
  onImportSav: () => void;
  onWipeSave: () => void;
}

export interface SysOSState {
  open: boolean;
  view: SysOSView;
  rootCursor: number;
  themeCursor: number;
  themeOriginalId: string;
  audioCursor: number;
  displayCursor: number;
  systemCursor: number;
  confirmWipe: boolean;
  toast: string | null;
  toastTimer: number;
  elapsed: number;
}

const ROOT_ITEMS: Array<{ view: Exclude<SysOSView, 'root'>; label: string }> = [
  { view: 'themes', label: 'THEMES' },
  { view: 'audio', label: 'AUDIO' },
  { view: 'display', label: 'DISPLAY' },
  { view: 'system', label: 'SYSTEM' },
];

const AUDIO_ROW_COUNT = 5;
const DISPLAY_ROW_COUNT = 2;
const SYSTEM_ROW_COUNT = 6;
const VISIBLE_THEME_ROWS = 6;

export function createSysOSState(currentThemeId: string): SysOSState {
  const idx = Math.max(
    0,
    UNIFIED_THEMES.findIndex((t) => t.id === currentThemeId),
  );
  return {
    open: false,
    view: 'root',
    rootCursor: 0,
    themeCursor: idx,
    themeOriginalId: currentThemeId,
    audioCursor: 0,
    displayCursor: 0,
    systemCursor: 0,
    confirmWipe: false,
    toast: null,
    toastTimer: 0,
    elapsed: 0,
  };
}

export function openSysOS(state: SysOSState, config: ConsoleConfig): void {
  const idx = Math.max(
    0,
    UNIFIED_THEMES.findIndex((t) => t.id === config.themeId),
  );
  state.open = true;
  state.view = 'root';
  state.themeCursor = idx;
  state.themeOriginalId = config.themeId;
  state.confirmWipe = false;
  state.toast = null;
  state.toastTimer = 0;
}

export function setSysOSToast(state: SysOSState, msg: string, sec = 1.6): void {
  state.toast = msg;
  state.toastTimer = sec;
}

export function updateSysOS(
  state: SysOSState,
  dt: number,
  input: InputState,
  config: ConsoleConfig,
  audio: AudioSynth,
  actions: SysOSActions,
): void {
  state.elapsed += dt;
  if (state.toastTimer > 0) {
    state.toastTimer = Math.max(0, state.toastTimer - dt);
    if (state.toastTimer === 0) state.toast = null;
  }

  const navUp = input.justPressed.up || input.jogDelta > 0;
  const navDown = input.justPressed.down || input.jogDelta < 0;
  const navLeft = input.justPressed.left;
  const navRight = input.justPressed.right;
  const confirm = input.justPressed.a || input.jogPressed;
  const back = input.justPressed.b;

  // --- ROOT CATEGORY MENU ---
  if (state.view === 'root') {
    if (navUp) {
      state.rootCursor = (state.rootCursor + ROOT_ITEMS.length - 1) % ROOT_ITEMS.length;
      audio.playMoveCursor();
    } else if (navDown) {
      state.rootCursor = (state.rootCursor + 1) % ROOT_ITEMS.length;
      audio.playMoveCursor();
    } else if (confirm || navRight) {
      const target = ROOT_ITEMS[state.rootCursor].view;
      state.view = target;
      state.confirmWipe = false;
      if (target === 'themes') {
        state.themeOriginalId = config.themeId;
        const idx = UNIFIED_THEMES.findIndex((t) => t.id === config.themeId);
        state.themeCursor = idx >= 0 ? idx : 0;
      }
      audio.playSelect();
    } else if (back) {
      audio.playCancel();
      actions.onResumeGame();
    }
    return;
  }

  // --- 1. THEMES (01/20 - 20/20) WITH INSTANT LIVE HARDWARE PREVIEW ---
  if (state.view === 'themes') {
    if (navUp) {
      state.themeCursor = (state.themeCursor + UNIFIED_THEMES.length - 1) % UNIFIED_THEMES.length;
      actions.onPreviewTheme(UNIFIED_THEMES[state.themeCursor].id);
      audio.playMoveCursor();
    } else if (navDown) {
      state.themeCursor = (state.themeCursor + 1) % UNIFIED_THEMES.length;
      actions.onPreviewTheme(UNIFIED_THEMES[state.themeCursor].id);
      audio.playMoveCursor();
    } else if (confirm) {
      const picked = UNIFIED_THEMES[state.themeCursor];
      state.themeOriginalId = picked.id;
      actions.onCommitConfig({ themeId: picked.id });
      setSysOSToast(state, `SAVED: ${picked.name.toUpperCase()}`, 1.4);
      audio.playSelect();
      state.view = 'root';
    } else if (back) {
      // Revert live preview back to the original saved theme
      if (config.themeId !== state.themeOriginalId) {
        actions.onPreviewTheme(state.themeOriginalId);
      }
      audio.playCancel();
      state.view = 'root';
    }
    return;
  }

  // --- 2. AUDIO ---
  if (state.view === 'audio') {
    // When on BGM VOL row, allow Jog Wheel roll to step volume smoothly too!
    const onVolRow = state.audioCursor === 1;
    const stepUp = input.justPressed.up || (!onVolRow && input.jogDelta > 0);
    const stepDown = input.justPressed.down || (!onVolRow && input.jogDelta < 0);

    if (stepUp) {
      state.audioCursor = (state.audioCursor + AUDIO_ROW_COUNT - 1) % AUDIO_ROW_COUNT;
      audio.playMoveCursor();
    } else if (stepDown) {
      state.audioCursor = (state.audioCursor + 1) % AUDIO_ROW_COUNT;
      audio.playMoveCursor();
    } else if (back) {
      audio.playCancel();
      state.view = 'root';
      return;
    }

    const row = state.audioCursor;
    if (row === 0 && (navLeft || navRight || confirm)) {
      actions.onUpdateAudio({ bgmEnabled: !config.audio.bgmEnabled });
      audio.playSelect();
    } else if (row === 1 && (navLeft || navRight || input.jogDelta !== 0)) {
      const dir = navRight || input.jogDelta > 0 ? 1 : -1;
      const cur = config.audio.bgmVolume ?? 0.78;
      const next = Math.round(Math.max(0, Math.min(1, cur + dir * 0.1)) * 10) / 10;
      actions.onUpdateAudio({
        bgmVolume: next,
        bgmEnabled: next > 0 ? true : config.audio.bgmEnabled,
      });
      audio.playMoveCursor();
    } else if (row === 2 && (navLeft || navRight || confirm)) {
      const nextSfx = !config.audio.sfxEnabled;
      actions.onUpdateAudio({ sfxEnabled: nextSfx });
      if (nextSfx) audio.playSelect();
    } else if (row === 3 && (navLeft || navRight || confirm)) {
      actions.onCommitConfig({ hapticsEnabled: !config.hapticsEnabled });
      audio.playSelect();
    } else if (row === 4 && (navLeft || navRight || confirm)) {
      actions.onUpdateAudio({ lcdHumEnabled: !config.audio.lcdHumEnabled });
      audio.playSelect();
    }
    return;
  }

  // --- 3. DISPLAY ---
  if (state.view === 'display') {
    const onContrastRow = state.displayCursor === 0;
    const stepUp = input.justPressed.up || (!onContrastRow && input.jogDelta > 0);
    const stepDown = input.justPressed.down || (!onContrastRow && input.jogDelta < 0);

    if (stepUp) {
      state.displayCursor = (state.displayCursor + DISPLAY_ROW_COUNT - 1) % DISPLAY_ROW_COUNT;
      audio.playMoveCursor();
    } else if (stepDown) {
      state.displayCursor = (state.displayCursor + 1) % DISPLAY_ROW_COUNT;
      audio.playMoveCursor();
    } else if (back) {
      audio.playCancel();
      state.view = 'root';
      return;
    }

    if (state.displayCursor === 0 && (navLeft || navRight || input.jogDelta !== 0)) {
      const dir = navRight || input.jogDelta > 0 ? 1 : -1;
      const next = Math.max(-4, Math.min(4, config.displayContrast + dir));
      if (next !== config.displayContrast) {
        actions.onCommitConfig({ displayContrast: next });
        audio.playMoveCursor();
      }
    } else if (state.displayCursor === 1 && (navLeft || navRight || confirm)) {
      actions.onCommitConfig({ pixelGridEnabled: !config.pixelGridEnabled });
      audio.playSelect();
    }
    return;
  }

  // --- 4. SYSTEM ---
  if (state.view === 'system') {
    if (navUp) {
      state.systemCursor = (state.systemCursor + SYSTEM_ROW_COUNT - 1) % SYSTEM_ROW_COUNT;
      state.confirmWipe = false;
      audio.playMoveCursor();
    } else if (navDown) {
      state.systemCursor = (state.systemCursor + 1) % SYSTEM_ROW_COUNT;
      state.confirmWipe = false;
      audio.playMoveCursor();
    } else if (back) {
      state.confirmWipe = false;
      audio.playCancel();
      state.view = 'root';
    } else if (confirm) {
      switch (state.systemCursor) {
        case 0: // RESUME GAME
          audio.playSelect();
          actions.onResumeGame();
          break;
        case 1: // RESET CART
          audio.playSelect();
          actions.onResetCartridge();
          break;
        case 2: // REAR BAY
          audio.playSelect();
          actions.onFlipRearBay();
          break;
        case 3: // EXPORT .SAV
          audio.playSelect();
          actions.onExportSav();
          setSysOSToast(state, 'EXPORTED .SAV BACKUP', 1.6);
          break;
        case 4: // IMPORT .SAV
          audio.playSelect();
          actions.onImportSav();
          break;
        case 5: // WIPE SAVE
          if (!state.confirmWipe) {
            state.confirmWipe = true;
            audio.playInvalid();
          } else {
            state.confirmWipe = false;
            actions.onWipeSave();
            setSysOSToast(state, 'SAVE RAM WIPED!', 1.6);
            audio.playSelect();
          }
          break;
      }
    }
  }
}

// ============================================================================
// 2-BIT LCD RENDERER FOR POCKET-01 // SYS OS (STRICT 240x160 4-SHADE PALETTE)
// ============================================================================

function drawSegmentedMeter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  segments: number,
  filled: number,
  palette: Palette2Bit,
  inverted: boolean,
): void {
  const segW = 6;
  const gap = 2;
  const totalW = segments * (segW + gap) + 2;
  drawBox(ctx, x, y, totalW, 9, palette, inverted ? 3 : 0, inverted ? 0 : 3);
  for (let i = 0; i < segments; i++) {
    const sx = x + 2 + i * (segW + gap);
    const active = i < filled;
    drawRect(
      ctx,
      sx,
      y + 2,
      segW,
      5,
      palette,
      active ? (inverted ? 0 : 3) : inverted ? 2 : 1,
    );
  }
}

export function renderSysOS(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  state: SysOSState,
  config: ConsoleConfig,
  meta: {
    activeCartLabel: string;
    storagePersisted: boolean | null;
    lastSavedAt: string | null;
  },
): void {
  clearScreen(ctx, palette, 0);

  // --- Top BIOS Header Bar (y=0..15) ---
  drawRect(ctx, 0, 0, SCREEN_WIDTH, 14, palette, 3);
  drawMiniText(ctx, 'POCKET-01 // SYS OS', 6, 4, palette, 0);

  const rightTag =
    state.view === 'themes'
      ? `THEMES ${String(state.themeCursor + 1).padStart(2, '0')}/20`
      : state.view === 'root'
        ? 'BIOS v2.0'
        : state.view.toUpperCase();
  drawMiniText(ctx, rightTag, SCREEN_WIDTH - 6, 4, palette, 1, 'right');
  // 2-bit divider line
  drawRect(ctx, 0, 14, SCREEN_WIDTH, 2, palette, 2);

  let footerLegend = 'UP/DN:NAV  L/R:ADJ  A:OK  B:EXIT';

  // --- VIEW 1: ROOT CATEGORY LIST ---
  if (state.view === 'root') {
    footerLegend = 'UP/DN/JOG:NAV  A:OPEN  B/SYS:RESUME';
    const themeIdx = Math.max(
      0,
      UNIFIED_THEMES.findIndex((t) => t.id === config.themeId),
    );
    const activeTheme = getUnifiedTheme(config.themeId);
    const rowValues = [
      `${String(themeIdx + 1).padStart(2, '0')}/20 ${activeTheme.name.toUpperCase().slice(0, 13)}`,
      `MUS:${config.audio.bgmEnabled ? 'ON' : 'OFF'} ${Math.round((config.audio.bgmVolume ?? 0.78) * 100)}%`,
      `GRID:${config.pixelGridEnabled ? 'ON' : 'OFF'} C:${config.displayContrast > 0 ? `+${config.displayContrast}` : config.displayContrast}`,
      'RESUME / CART / SAV',
    ];

    ROOT_ITEMS.forEach((item, idx) => {
      const y = 21 + idx * 17;
      const sel = idx === state.rootCursor;
      drawBox(ctx, 6, y, SCREEN_WIDTH - 12, 15, palette, sel ? 3 : 0, 3);
      drawMiniText(ctx, `${sel ? '>' : ' '} ${item.label}`, 11, y + 5, palette, sel ? 0 : 3);
      drawMiniText(
        ctx,
        rowValues[idx],
        SCREEN_WIDTH - 11,
        y + 5,
        palette,
        sel ? 1 : 2,
        'right',
      );
    });

    // Hardware Status Summary Panel (y=93..143)
    drawBox(ctx, 6, 93, SCREEN_WIDTH - 12, 49, palette, 1, 3);
    drawMiniText(ctx, `CART: ${meta.activeCartLabel.slice(0, 26)}`, 11, 99, palette, 3);
    drawMiniText(
      ctx,
      `STORAGE: ${meta.storagePersisted ? 'PERSISTENT LOCKED' : 'LOCAL IDB'}`,
      11,
      109,
      palette,
      2,
    );
    drawMiniText(
      ctx,
      `OPTIC: ${activeTheme.opticLabel.toUpperCase().slice(0, 24)}`,
      11,
      119,
      palette,
      2,
    );
    drawMiniText(
      ctx,
      state.toast ? `>> ${state.toast}` : 'PAUSED IN RAM // SEL+START:SYS',
      11,
      130,
      palette,
      3,
    );
  }

  // --- VIEW 2: THEMES (20 UNIFIED HARDWARE THEMES WITH LIVE PREVIEW) ---
  else if (state.view === 'themes') {
    footerLegend = 'JOG/UD:PREVIEW  A:APPLY  B:REVERT';
    const total = UNIFIED_THEMES.length;
    const maxOffset = Math.max(0, total - VISIBLE_THEME_ROWS);
    const scrollStart = Math.max(0, Math.min(maxOffset, state.themeCursor - 2));

    for (let i = 0; i < VISIBLE_THEME_ROWS; i++) {
      const tIdx = scrollStart + i;
      const theme = UNIFIED_THEMES[tIdx];
      if (!theme) break;
      const y = 20 + i * 16;
      const sel = tIdx === state.themeCursor;
      const isSaved = theme.id === state.themeOriginalId;

      drawBox(ctx, 6, y, SCREEN_WIDTH - 20, 14, palette, sel ? 3 : 0, sel ? 3 : 2);
      const num = String(tIdx + 1).padStart(2, '0');
      drawMiniText(
        ctx,
        `${sel ? '>' : ' '}${num} ${theme.name.toUpperCase()}`,
        10,
        y + 4,
        palette,
        sel ? 0 : 3,
      );
      if (isSaved) {
        drawMiniText(ctx, '[CUR]', SCREEN_WIDTH - 18, y + 4, palette, sel ? 1 : 2, 'right');
      }
    }

    // Crisp 2-bit vertical scrollbar track on right
    const trackX = SCREEN_WIDTH - 11;
    const trackY = 20;
    const trackH = VISIBLE_THEME_ROWS * 16 - 2;
    drawBox(ctx, trackX, trackY, 5, trackH, palette, 1, 3);
    const thumbH = Math.max(12, Math.round((VISIBLE_THEME_ROWS / total) * (trackH - 2)));
    const thumbY =
      trackY + 1 + Math.round((state.themeCursor / Math.max(1, total - 1)) * (trackH - 2 - thumbH));
    drawRect(ctx, trackX + 1, thumbY, 3, thumbH, palette, 3);

    // Selected Theme Live Hardware Spec Strip (y=118..143)
    const cur = UNIFIED_THEMES[state.themeCursor];
    drawBox(ctx, 6, 118, SCREEN_WIDTH - 12, 24, palette, 1, 3);
    drawMiniText(ctx, `OPTIC: ${cur.opticLabel.toUpperCase()}`, 11, 123, palette, 3);
    drawMiniText(ctx, `PALETTE: ${cur.paletteName.toUpperCase()}`, 11, 132, palette, 2);
    // 4-shade live calibration swatches
    for (let s = 0; s < 4; s++) {
      drawBox(ctx, SCREEN_WIDTH - 46 + s * 9, 124, 8, 12, palette, s as 0 | 1 | 2 | 3, 3);
    }
  }

  // --- VIEW 3: AUDIO ---
  else if (state.view === 'audio') {
    footerLegend = 'UP/DN:SEL  L/R/JOG:ADJ  A:TOG  B:BACK';
    const bgmVol = config.audio.bgmVolume ?? 0.78;
    const volBlocks = Math.round(bgmVol * 10);

    const rows: Array<{ label: string; value?: string; meter?: number }> = [
      { label: 'MUSIC', value: config.audio.bgmEnabled ? '< ON >' : '< OFF >' },
      { label: 'BGM VOL', meter: volBlocks, value: `${Math.round(bgmVol * 100)}%` },
      { label: 'SFX / FOLEY', value: config.audio.sfxEnabled ? '< ON >' : '< OFF >' },
      { label: 'HAPTICS', value: config.hapticsEnabled ? '< ON >' : '< OFF >' },
      { label: 'LCD HUM', value: config.audio.lcdHumEnabled ? '< ON >' : '< OFF >' },
    ];

    rows.forEach((row, idx) => {
      const y = 22 + idx * 20;
      const sel = idx === state.audioCursor;
      drawBox(ctx, 6, y, SCREEN_WIDTH - 12, 17, palette, sel ? 3 : 0, 3);
      drawMiniText(ctx, `${sel ? '>' : ' '} ${row.label}`, 11, y + 6, palette, sel ? 0 : 3);

      if (row.meter !== undefined) {
        drawSegmentedMeter(ctx, 98, y + 4, 10, row.meter, palette, sel);
        drawMiniText(ctx, row.value ?? '', SCREEN_WIDTH - 11, y + 6, palette, sel ? 0 : 3, 'right');
      } else {
        drawMiniText(ctx, row.value ?? '', SCREEN_WIDTH - 11, y + 6, palette, sel ? 0 : 3, 'right');
      }
    });

    drawMiniText(
      ctx,
      '16-BIT SYNTH SOUNDTRACK // DRY FOLEY',
      SCREEN_WIDTH / 2,
      131,
      palette,
      2,
      'center',
    );
  }

  // --- VIEW 4: DISPLAY ---
  else if (state.view === 'display') {
    footerLegend = 'UP/DN:SEL  L/R/JOG:ADJ  A:TOG  B:BACK';
    const contrastBlocks = config.displayContrast + 5; // 1..9
    const cSign = config.displayContrast > 0 ? `+${config.displayContrast}` : `${config.displayContrast}`;

    // Row 0: CONTRAST
    const sel0 = state.displayCursor === 0;
    drawBox(ctx, 6, 24, SCREEN_WIDTH - 12, 20, palette, sel0 ? 3 : 0, 3);
    drawMiniText(ctx, `${sel0 ? '>' : ' '} CONTRAST`, 11, 31, palette, sel0 ? 0 : 3);
    drawSegmentedMeter(ctx, 102, 29, 9, contrastBlocks, palette, sel0);
    drawMiniText(ctx, cSign, SCREEN_WIDTH - 11, 31, palette, sel0 ? 0 : 3, 'right');

    // Row 1: PIXEL GRID
    const sel1 = state.displayCursor === 1;
    drawBox(ctx, 6, 48, SCREEN_WIDTH - 12, 20, palette, sel1 ? 3 : 0, 3);
    drawMiniText(ctx, `${sel1 ? '>' : ' '} PIXEL GRID`, 11, 55, palette, sel1 ? 0 : 3);
    drawMiniText(
      ctx,
      config.pixelGridEnabled ? '< ON >' : '< OFF >',
      SCREEN_WIDTH - 11,
      55,
      palette,
      sel1 ? 0 : 3,
      'right',
    );

    // 4-Shade Optic Calibration Preview Box (y=76..138)
    drawBox(ctx, 6, 76, SCREEN_WIDTH - 12, 62, palette, 1, 3);
    drawMiniText(ctx, '2-BIT LCD OPTIC CALIBRATION', SCREEN_WIDTH / 2, 83, palette, 3, 'center');
    for (let s = 0; s < 4; s++) {
      const bx = 24 + s * 48;
      drawBox(ctx, bx, 95, 42, 22, palette, s as 0 | 1 | 2 | 3, 3);
      drawMiniText(ctx, `SHADE ${s}`, bx + 21, 103, palette, s >= 2 ? 0 : 3, 'center');
    }
    drawMiniText(
      ctx,
      'SHORTCUT: HOLD SELECT + ROLL JOG',
      SCREEN_WIDTH / 2,
      125,
      palette,
      2,
      'center',
    );
  }

  // --- VIEW 5: SYSTEM ---
  else if (state.view === 'system') {
    footerLegend = 'UP/DN/JOG:NAV  A:SELECT  B:BACK';
    const sysRows = [
      { label: 'RESUME GAME', right: 'RETURN' },
      { label: 'RESET CART', right: 'REBOOT' },
      { label: 'REAR BAY', right: '3D FLIP' },
      { label: 'EXPORT .SAV', right: 'BACKUP' },
      { label: 'IMPORT .SAV', right: 'RELOAD' },
      {
        label: state.confirmWipe ? 'CONFIRM WIPE RAM?' : 'WIPE SAVE RAM',
        right: state.confirmWipe ? 'A:YES!' : 'CLEAR',
      },
    ];

    sysRows.forEach((row, idx) => {
      const y = 20 + idx * 17;
      const sel = idx === state.systemCursor;
      drawBox(ctx, 6, y, SCREEN_WIDTH - 12, 15, palette, sel ? 3 : 0, 3);
      drawMiniText(ctx, `${sel ? '>' : ' '} ${row.label}`, 11, y + 5, palette, sel ? 0 : 3);
      drawMiniText(ctx, row.right, SCREEN_WIDTH - 11, y + 5, palette, sel ? 1 : 2, 'right');
    });

    drawBox(ctx, 6, 124, SCREEN_WIDTH - 12, 18, palette, 1, 3);
    drawMiniText(
      ctx,
      state.toast
        ? state.toast
        : `LAST SAVE: ${meta.lastSavedAt ?? 'READY'}`,
      SCREEN_WIDTH / 2,
      130,
      palette,
      3,
      'center',
    );
  }

  // --- Permanent Dynamic Bottom Hardware Legend (y=147..160) ---
  drawRect(ctx, 0, SCREEN_HEIGHT - 13, SCREEN_WIDTH, 13, palette, 3);
  drawMiniText(ctx, footerLegend, SCREEN_WIDTH / 2, SCREEN_HEIGHT - 9, palette, 0, 'center');
}
