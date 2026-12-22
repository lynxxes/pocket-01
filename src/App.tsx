import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CARTRIDGES, getCartridgeById } from './cartridges';
import { PocketConsole } from './components/PocketConsole';
import { audioEngine } from './engine/audio';
import {
  BOOT_DURATION_SEC,
  BOOT_LOCK_TIME_SEC,
  renderBootSequence,
  renderEmptySlotOS,
} from './engine/bootSequence';
import {
  ensureHapticBridge,
  hapticEngine,
  setHapticsEnabled,
  triggerHaptic,
  unlockHaptics,
} from './engine/haptics';
import { drawBox, drawMiniText, drawRect } from './engine/pixelFont';
import {
  DEFAULT_CONSOLE_CONFIG,
  buildSavBlob,
  clearCartridgeSave,
  loadCartridgeSave,
  loadConsoleConfig,
  parseSavFile,
  requestDurableStorage,
  saveCartridgeSave,
  saveConsoleConfig,
} from './engine/storage';
import {
  createSysOSState,
  openSysOS,
  renderSysOS,
  setSysOSToast,
  updateSysOS,
  type SysOSState,
} from './engine/sysOS';
import { getUnifiedTheme } from './engine/themes';
import {
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  type AudioSettings,
  type ButtonName,
  type CartridgeContext,
  type ConsoleConfig,
  type ConsolePhase,
  type InputState,
  type Palette2Bit,
} from './engine/types';

const ALL_BUTTONS: ButtonName[] = ['up', 'down', 'left', 'right', 'a', 'b', 'select', 'start'];
const DPAD_BUTTONS: ButtonName[] = ['up', 'down', 'left', 'right'];

// Tuned D-pad repeat timing: immediate tap, 220ms initial delay, 110ms repeat rate
const REPEAT_INITIAL_DELAY_SEC = 0.22;
const REPEAT_INTERVAL_SEC = 0.11;
const FLIP_DURATION_MS = 650;

function emptyButtonMap(): Record<ButtonName, boolean> {
  return {
    up: false,
    down: false,
    left: false,
    right: false,
    a: false,
    b: false,
    select: false,
    start: false,
  };
}

function emptyRepeatTimers(): Record<'up' | 'down' | 'left' | 'right', number> {
  return { up: 0, down: 0, left: 0, right: 0 };
}

const KEY_TO_BUTTON: Record<string, ButtonName> = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  KeyX: 'a',
  Enter: 'a',
  KeyZ: 'b',
  Backspace: 'b',
  ShiftLeft: 'select',
  ShiftRight: 'select',
  Space: 'start',
};

function buttonAudioKind(btn: ButtonName): 'action' | 'dpad' | 'pill' {
  if (btn === 'a' || btn === 'b') return 'action';
  if (btn === 'select' || btn === 'start') return 'pill';
  return 'dpad';
}

function renderContrastOSD(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  level: number,
  isDarkEmissive?: boolean,
): void {
  const x = 40;
  const y = SCREEN_HEIGHT - 26;
  const w = 160;
  const h = 18;
  drawBox(ctx, x, y, w, h, palette, 0, 3, 2);
  drawRect(ctx, x + 2, y + 2, w - 4, h - 4, palette, 1);

  const label = isDarkEmissive ? 'BACKLIGHT' : 'CONTRAST';
  drawMiniText(ctx, label, x + 6, y + 6, palette, 3);

  const filled = Math.max(1, Math.min(9, level + 5));
  const barX = x + 58;
  for (let i = 0; i < 9; i++) {
    drawRect(ctx, barX + i * 8, y + 5, 6, 8, palette, i < filled ? 3 : 0);
  }

  const sign = level > 0 ? `+${level}` : `${level}`;
  drawMiniText(ctx, sign, x + w - 6, y + 6, palette, 3, 'right');
}

function renderVolumeOSD(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  bgmVolume: number,
  bgmEnabled: boolean,
): void {
  const x = 36;
  const y = SCREEN_HEIGHT - 26;
  const w = 168;
  const h = 18;
  drawBox(ctx, x, y, w, h, palette, 0, 3, 2);
  drawRect(ctx, x + 2, y + 2, w - 4, h - 4, palette, 1);

  drawMiniText(ctx, 'MUSIC VOL', x + 6, y + 6, palette, 3);

  const filled = bgmEnabled ? Math.round(bgmVolume * 10) : 0;
  const barX = x + 54;
  for (let i = 0; i < 10; i++) {
    drawRect(ctx, barX + i * 7, y + 5, 5, 8, palette, i < filled ? 3 : 0);
  }

  const pct = bgmEnabled ? `${Math.round(bgmVolume * 100)}%` : 'OFF';
  drawMiniText(ctx, pct, x + w - 6, y + 6, palette, 3, 'right');
}

export const App: React.FC = () => {
  const [config, setConfig] = useState<ConsoleConfig>(DEFAULT_CONSOLE_CONFIG);
  const [hydrated, setHydrated] = useState(false);

  // Powered OFF by default whenever the console loads
  const [powerOn, setPowerOn] = useState(false);
  const [phase, setPhase] = useState<ConsolePhase>('off');

  const [sysOpen, setSysOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [isFlipping, setIsFlipping] = useState(false);
  const [cartAnim, setCartAnim] = useState<'idle' | 'inserting' | 'ejecting'>('idle');
  const [pressedButtons, setPressedButtons] = useState<Record<ButtonName, boolean>>(emptyButtonMap);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Visible 480x320 optical canvas (2x integer scale with 1px reflective LCD cast pixel shadow)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Offscreen native 240x160 2-bit framebuffer
  const bufferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  // Hidden file input strictly for .sav import triggered via physical A inside SYS OS -> SYSTEM
  const savFileInputRef = useRef<HTMLInputElement | null>(null);

  const configRef = useRef<ConsoleConfig>(config);
  const phaseRef = useRef<ConsolePhase>(phase);
  const powerRef = useRef<boolean>(powerOn);
  const sysOpenRef = useRef<boolean>(sysOpen);
  const flippedRef = useRef<boolean>(flipped);
  const isFlippingRef = useRef<boolean>(isFlipping);
  const storagePersistedRef = useRef<boolean | null>(storagePersisted);
  const lastSavedAtRef = useRef<string | null>(lastSavedAt);

  // On-LCD Built-In POCKET-01 // SYS OS State
  const sysOSRef = useRef<SysOSState>(createSysOSState(DEFAULT_CONSOLE_CONFIG.themeId));

  const heldRef = useRef<Record<ButtonName, boolean>>(emptyButtonMap());
  const prevHeldRef = useRef<Record<ButtonName, boolean>>(emptyButtonMap());
  const repeatTimersRef = useRef<Record<'up' | 'down' | 'left' | 'right', number>>(
    emptyRepeatTimers(),
  );
  const repeatStageRef = useRef<Record<'up' | 'down' | 'left' | 'right', boolean>>({
    up: false,
    down: false,
    left: false,
    right: false,
  });

  const pendingJogDeltaRef = useRef<number>(0);
  const pendingJogPressRef = useRef<boolean>(false);
  const contrastOsdTimerRef = useRef<number>(0);
  const volumeOsdTimerRef = useRef<number>(0);

  const bootElapsedRef = useRef<number>(0);
  const bootChimePlayedRef = useRef<boolean>(false);
  const osTimeRef = useRef<number>(0);
  const mountedCartIdRef = useRef<string | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const flipTimerRef = useRef<number | null>(null);
  const powerOffTimerRef = useRef<number | null>(null);

  configRef.current = config;
  phaseRef.current = phase;
  powerRef.current = powerOn;
  sysOpenRef.current = sysOpen;
  flippedRef.current = flipped;
  isFlippingRef.current = isFlipping;
  storagePersistedRef.current = storagePersisted;
  lastSavedAtRef.current = lastSavedAt;

  const haptics = useCallback((pattern: number | number[]) => {
    triggerHaptic(pattern);
  }, []);

  const triggerFlip = useCallback((toBack: boolean) => {
    if (flipTimerRef.current !== null) {
      window.clearTimeout(flipTimerRef.current);
      flipTimerRef.current = null;
    }
    setFlipped(toBack);
    setIsFlipping(true);
    flipTimerRef.current = window.setTimeout(() => {
      setIsFlipping(false);
      flipTimerRef.current = null;
    }, FLIP_DURATION_MS);
  }, []);

  const persistActiveCart = useCallback(async () => {
    const cart = getCartridgeById(configRef.current.activeCartId);
    if (!cart || !cart.playable) return;
    const data = cart.serializeSave();
    if (data !== null && data !== undefined) {
      await saveCartridgeSave(cart.id, data);
      setLastSavedAt(
        new Date().toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      );
    }
  }, []);

  const mountCartridge = useCallback(
    async (cartId: string | null) => {
      if (mountedCartIdRef.current) {
        const prev = getCartridgeById(mountedCartIdRef.current);
        prev?.destroy();
        mountedCartIdRef.current = null;
      }

      if (!cartId) return;

      const nextCart = getCartridgeById(cartId);
      if (!nextCart) return;

      const saved = await loadCartridgeSave(nextCart.id);
      nextCart.loadSave(saved);

      const theme = getUnifiedTheme(configRef.current.themeId);
      const ctx: CartridgeContext = {
        palette: theme.colors,
        audio: audioEngine,
        haptics,
        requestSave: () => {
          void persistActiveCart();
        },
      };

      nextCart.init(ctx);
      mountedCartIdRef.current = nextCart.id;
    },
    [haptics, persistActiveCart],
  );

  const startBootSequence = useCallback(() => {
    bootElapsedRef.current = 0;
    bootChimePlayedRef.current = false;
    sysOSRef.current.open = false;
    setSysOpen(false);
    setPhase('booting');
    phaseRef.current = 'booting';
    audioEngine.stopBgm();
    audioEngine.playPowerThump();
  }, []);

  const closeSysOSMenu = useCallback(() => {
    const os = sysOSRef.current;
    // If exiting via SYS button while previewing a theme in THEMES submenu, revert unconfirmed preview
    if (os.view === 'themes' && configRef.current.themeId !== os.themeOriginalId) {
      const reverted: ConsoleConfig = { ...configRef.current, themeId: os.themeOriginalId };
      setConfig(reverted);
      configRef.current = reverted;
    }
    os.open = false;
    setSysOpen(false);
  }, []);

  const toggleSysOSMenu = useCallback(() => {
    if (!powerRef.current || phaseRef.current === 'off' || phaseRef.current === 'powering-off') {
      return;
    }
    if (flippedRef.current) {
      triggerFlip(false);
    }
    if (sysOSRef.current.open) {
      closeSysOSMenu();
    } else {
      openSysOS(sysOSRef.current, configRef.current);
      setSysOpen(true);
    }
  }, [closeSysOSMenu, triggerFlip]);

  const handleExportSav = useCallback(async () => {
    await persistActiveCart();
    const cartSaves: Record<string, unknown> = {};
    for (const cart of CARTRIDGES) {
      if (cart.playable) {
        const data =
          mountedCartIdRef.current === cart.id
            ? cart.serializeSave()
            : await loadCartridgeSave(cart.id);
        if (data) cartSaves[cart.id] = data;
      }
    }
    const { blob, filename } = buildSavBlob(configRef.current, cartSaves);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }, [persistActiveCart]);

  const handleImportSavFile = useCallback(
    async (file: File) => {
      try {
        const parsed = await parseSavFile(file);
        setConfig(parsed.config);
        configRef.current = parsed.config;
        setHapticsEnabled(parsed.config.hapticsEnabled);
        audioEngine.setSettings(parsed.config.audio);
        await saveConsoleConfig(parsed.config);

        for (const [cartId, saveData] of Object.entries(parsed.cartSaves)) {
          await saveCartridgeSave(cartId, saveData);
        }

        if (parsed.config.activeCartId && powerRef.current) {
          await mountCartridge(parsed.config.activeCartId);
          setPhase('running');
          phaseRef.current = 'running';
        }
        audioEngine.playLevelUp();
        setLastSavedAt('IMPORTED .SAV');
        setSysOSToast(sysOSRef.current, 'IMPORTED .SAV OK!', 1.8);
      } catch {
        audioEngine.playInvalid();
        setSysOSToast(sysOSRef.current, 'INVALID .SAV FILE', 1.8);
      }
    },
    [mountCartridge],
  );

  const handleResetCartSave = useCallback(async () => {
    const activeId = configRef.current.activeCartId;
    if (!activeId) return;
    await clearCartridgeSave(activeId);
    const cart = getCartridgeById(activeId);
    if (cart && mountedCartIdRef.current === activeId) {
      cart.loadSave(null);
    }
    setLastSavedAt('WIPED');
  }, []);

  // Hydrate config, durable storage, haptic switch DOM bridge, and offscreen 240x160 buffer on mount
  useEffect(() => {
    let alive = true;
    ensureHapticBridge();

    const offscreen = document.createElement('canvas');
    offscreen.width = SCREEN_WIDTH;
    offscreen.height = SCREEN_HEIGHT;
    bufferCanvasRef.current = offscreen;

    (async () => {
      const [loadedCfg, durable] = await Promise.all([
        loadConsoleConfig(),
        requestDurableStorage(),
      ]);
      if (!alive) return;
      setConfig(loadedCfg);
      configRef.current = loadedCfg;
      setHapticsEnabled(loadedCfg.hapticsEnabled);
      audioEngine.setSettings(loadedCfg.audio);
      setStoragePersisted(durable);
      setHydrated(true);
    })();

    return () => {
      alive = false;
      if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);
      if (flipTimerRef.current !== null) window.clearTimeout(flipTimerRef.current);
      if (powerOffTimerRef.current !== null) window.clearTimeout(powerOffTimerRef.current);
      audioEngine.stopBgm();
      if (mountedCartIdRef.current) {
        getCartridgeById(mountedCartIdRef.current)?.destroy();
        mountedCartIdRef.current = null;
      }
    };
  }, []);

  // Unlock iOS Playback Audio Session + Dual Haptics on very first user gesture
  useEffect(() => {
    const unlockOnce = () => {
      unlockHaptics();
      audioEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('touchstart', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('touchstart', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Zero-Latency Button Handler: ALWAYS fires dry mechanical Foley & haptics even while powered OFF!
  const handleButtonChange = useCallback((btn: ButtonName, pressed: boolean) => {
    unlockHaptics();
    audioEngine.unlock();
    const wasPressed = heldRef.current[btn];
    if (wasPressed === pressed) return;
    heldRef.current[btn] = pressed;
    setPressedButtons((prev) => ({ ...prev, [btn]: pressed }));

    if (btn === 'up' || btn === 'down' || btn === 'left' || btn === 'right') {
      repeatTimersRef.current[btn] = 0;
      repeatStageRef.current[btn] = false;
    }

    const kind = buttonAudioKind(btn);
    if (pressed) {
      audioEngine.playButtonClick(kind);
      triggerHaptic('medium');
    } else {
      audioEngine.playButtonRelease(kind);
      triggerHaptic('release');
    }
  }, []);

  // --- Core Hardware Bus: Knurled Jog Wheel API (onJogTick / onJogPress) ---

  const onJogTick = useCallback((delta: 1 | -1) => {
    audioEngine.unlock();
    audioEngine.playJogTick(delta);
    triggerHaptic('tick');

    // While powered OFF or flipped to rear bay, wheel still clicks physically but sends zero input to LCD
    if (!powerRef.current || flippedRef.current || isFlippingRef.current) return;

    // Hardware Contrast / Backlight Trick: holding SELECT while rolling jog wheel (works anywhere!)
    if (heldRef.current.select) {
      const nextLevel = Math.max(-4, Math.min(4, configRef.current.displayContrast + delta));
      if (nextLevel !== configRef.current.displayContrast) {
        const nextConfig: ConsoleConfig = { ...configRef.current, displayContrast: nextLevel };
        setConfig(nextConfig);
        configRef.current = nextConfig;
        void saveConsoleConfig(nextConfig);
      }
      contrastOsdTimerRef.current = 1.65;
      return;
    }

    // Forward discrete detent ticks to on-LCD SYS OS or running CartridgeAPI
    if (sysOSRef.current.open || phaseRef.current === 'running') {
      pendingJogDeltaRef.current += delta;
    }
  }, []);

  const onJogPress = useCallback(() => {
    unlockHaptics();
    audioEngine.unlock();

    if (!powerRef.current || flippedRef.current || isFlippingRef.current) return;

    if (sysOSRef.current.open) {
      pendingJogPressRef.current = true;
      return;
    }

    if (phaseRef.current === 'empty-slot') {
      triggerFlip(true);
      return;
    }

    if (phaseRef.current === 'running') {
      pendingJogPressRef.current = true;
    }
  }, [triggerFlip]);

  const handleJogPressStart = useCallback(() => {
    unlockHaptics();
    audioEngine.unlock();
    audioEngine.playJogPress(true);
    triggerHaptic('medium');
  }, []);

  const handleJogPressEnd = useCallback(() => {
    audioEngine.playJogPress(false);
    triggerHaptic('release');
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        unlockHaptics();
        audioEngine.unlock();
        audioEngine.playButtonClick('sys');
        triggerHaptic('medium');
        if (flippedRef.current) {
          triggerFlip(false);
        } else {
          toggleSysOSMenu();
        }
        return;
      }
      const btn = KEY_TO_BUTTON[e.code];
      if (!btn) return;
      e.preventDefault();
      if (!e.repeat) {
        handleButtonChange(btn, true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const btn = KEY_TO_BUTTON[e.code];
      if (!btn) return;
      e.preventDefault();
      handleButtonChange(btn, false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [handleButtonChange, toggleSysOSMenu, triggerFlip]);

  // Main 60fps Engine Loop with On-LCD SYS OS, D-Pad Repeat, Jog Wheel Bus & Reflective LCD Optics
  useEffect(() => {
    if (!hydrated) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      if (contrastOsdTimerRef.current > 0) {
        contrastOsdTimerRef.current = Math.max(0, contrastOsdTimerRef.current - dt);
      }
      if (volumeOsdTimerRef.current > 0) {
        volumeOsdTimerRef.current = Math.max(0, volumeOsdTimerRef.current - dt);
      }

      const justPressed = emptyButtonMap();
      const justReleased = emptyButtonMap();
      for (const b of ALL_BUTTONS) {
        const cur = heldRef.current[b];
        const prev = prevHeldRef.current[b];
        justPressed[b] = cur && !prev;
        justReleased[b] = !cur && prev;
        prevHeldRef.current[b] = cur;
      }

      const rearBlocked = flippedRef.current || isFlippingRef.current;

      // Tuned directional auto-repeat (works seamlessly in both SYS OS and cartridges!)
      if (powerRef.current && !rearBlocked) {
        for (const dir of DPAD_BUTTONS as Array<'up' | 'down' | 'left' | 'right'>) {
          if (heldRef.current[dir]) {
            if (!justPressed[dir]) {
              repeatTimersRef.current[dir] += dt;
              const threshold = repeatStageRef.current[dir]
                ? REPEAT_INTERVAL_SEC
                : REPEAT_INITIAL_DELAY_SEC;
              if (repeatTimersRef.current[dir] >= threshold) {
                repeatTimersRef.current[dir] = 0;
                repeatStageRef.current[dir] = true;
                justPressed[dir] = true;
              }
            }
          } else {
            repeatTimersRef.current[dir] = 0;
            repeatStageRef.current[dir] = false;
          }
        }
      }

      const jogDelta = pendingJogDeltaRef.current;
      pendingJogDeltaRef.current = 0;

      const jogPressed = pendingJogPressRef.current;
      pendingJogPressRef.current = false;

      // Hardware chord: SELECT + START toggles the built-in on-LCD SYS OS BIOS menu!
      if (
        powerRef.current &&
        !rearBlocked &&
        phaseRef.current !== 'booting' &&
        phaseRef.current !== 'powering-off' &&
        ((heldRef.current.select && justPressed.start) ||
          (heldRef.current.start && justPressed.select))
      ) {
        toggleSysOSMenu();
        justPressed.select = false;
        justPressed.start = false;
      }

      // Hardware shortcut: holding SELECT + D-Pad UP/DOWN adjusts Music Volume cleanly
      if (
        powerRef.current &&
        !rearBlocked &&
        !sysOSRef.current.open &&
        heldRef.current.select &&
        (justPressed.up || justPressed.down)
      ) {
        const delta = justPressed.up ? 0.1 : -0.1;
        const curVol = configRef.current.audio.bgmVolume ?? 0.78;
        const nextVol = Math.round(Math.max(0, Math.min(1, curVol + delta)) * 10) / 10;
        const nextAudio: AudioSettings = {
          ...configRef.current.audio,
          bgmEnabled: nextVol > 0 ? true : configRef.current.audio.bgmEnabled,
          bgmVolume: nextVol,
        };
        const nextCfg: ConsoleConfig = { ...configRef.current, audio: nextAudio };
        setConfig(nextCfg);
        configRef.current = nextCfg;
        audioEngine.setSettings(nextAudio);
        void saveConsoleConfig(nextCfg);
        volumeOsdTimerRef.current = 1.65;
        justPressed.up = false;
        justPressed.down = false;
      }

      const outCanvas = canvasRef.current;
      const outCtx = outCanvas?.getContext('2d');
      const bufCanvas = bufferCanvasRef.current;
      const bufCtx = bufCanvas?.getContext('2d');
      const theme = getUnifiedTheme(configRef.current.themeId);
      const pal = theme.colors;
      const currentPhase = phaseRef.current;

      if (outCtx && bufCtx && (powerRef.current || currentPhase === 'powering-off')) {
        bufCtx.imageSmoothingEnabled = false;
        outCtx.imageSmoothingEnabled = false;

        if (currentPhase === 'booting') {
          bootElapsedRef.current += dt;
          if (!bootChimePlayedRef.current && bootElapsedRef.current >= BOOT_LOCK_TIME_SEC) {
            bootChimePlayedRef.current = true;
            audioEngine.playBootChime();
            hapticEngine.tick();
          }

          const activeCart = getCartridgeById(configRef.current.activeCartId);
          renderBootSequence(bufCtx, pal, bootElapsedRef.current, activeCart?.code ?? null);

          if (bootElapsedRef.current >= BOOT_DURATION_SEC) {
            if (activeCart) {
              setPhase('running');
              phaseRef.current = 'running';
              void mountCartridge(activeCart.id);
            } else {
              setPhase('empty-slot');
              phaseRef.current = 'empty-slot';
            }
          }
        } else if (sysOSRef.current.open && currentPhase !== 'powering-off') {
          // Built-In On-LCD POCKET-01 // SYS OS (pauses active cartridge cleanly in memory!)
          const osInput: InputState = {
            held: { ...heldRef.current },
            justPressed,
            justReleased,
            jogDelta,
            jogPressed,
          };

          if (!rearBlocked) {
            updateSysOS(sysOSRef.current, dt, osInput, configRef.current, audioEngine, {
              onPreviewTheme: (themeId) => {
                const previewCfg: ConsoleConfig = { ...configRef.current, themeId };
                setConfig(previewCfg);
                configRef.current = previewCfg;
              },
              onCommitConfig: (patch) => {
                const nextCfg: ConsoleConfig = { ...configRef.current, ...patch };
                if (patch.hapticsEnabled !== undefined) {
                  setHapticsEnabled(patch.hapticsEnabled);
                }
                setConfig(nextCfg);
                configRef.current = nextCfg;
                void saveConsoleConfig(nextCfg);
              },
              onUpdateAudio: (patch) => {
                const nextAudio: AudioSettings = { ...configRef.current.audio, ...patch };
                const nextCfg: ConsoleConfig = { ...configRef.current, audio: nextAudio };
                audioEngine.setSettings(nextAudio);
                setConfig(nextCfg);
                configRef.current = nextCfg;
                void saveConsoleConfig(nextCfg);
              },
              onResumeGame: () => {
                closeSysOSMenu();
              },
              onResetCartridge: () => {
                closeSysOSMenu();
                startBootSequence();
              },
              onFlipRearBay: () => {
                closeSysOSMenu();
                triggerFlip(true);
              },
              onExportSav: () => {
                void handleExportSav();
              },
              onImportSav: () => {
                savFileInputRef.current?.click();
              },
              onWipeSave: () => {
                void handleResetCartSave();
              },
            });
          }

          const activeCart = getCartridgeById(configRef.current.activeCartId);
          // Re-fetch live palette in case user just previewed a new theme on this frame!
          const liveTheme = getUnifiedTheme(configRef.current.themeId);
          renderSysOS(bufCtx, liveTheme.colors, sysOSRef.current, configRef.current, {
            activeCartLabel: activeCart
              ? `${activeCart.code} // ${activeCart.title}`
              : 'EMPTY SLOT',
            storagePersisted: storagePersistedRef.current,
            lastSavedAt: lastSavedAtRef.current,
          });
        } else if (currentPhase === 'empty-slot') {
          osTimeRef.current += dt;
          if (!rearBlocked && (justPressed.a || justPressed.start)) {
            triggerFlip(true);
          }
          renderEmptySlotOS(bufCtx, pal, osTimeRef.current);
        } else if (currentPhase === 'running') {
          const activeCart = getCartridgeById(configRef.current.activeCartId);
          if (activeCart && mountedCartIdRef.current === activeCart.id) {
            if (!rearBlocked) {
              const input: InputState = {
                held: { ...heldRef.current },
                justPressed,
                justReleased,
                jogDelta,
                jogPressed,
              };
              activeCart.update(dt, input);
            }
            activeCart.render(bufCtx, pal);
          }
        }

        const liveTheme = getUnifiedTheme(configRef.current.themeId);
        const livePal = liveTheme.colors;

        if (volumeOsdTimerRef.current > 0 && currentPhase !== 'powering-off') {
          renderVolumeOSD(
            bufCtx,
            livePal,
            configRef.current.audio.bgmVolume ?? 0.78,
            configRef.current.audio.bgmEnabled,
          );
        } else if (contrastOsdTimerRef.current > 0 && currentPhase !== 'powering-off') {
          renderContrastOSD(
            bufCtx,
            livePal,
            configRef.current.displayContrast,
            liveTheme.isDarkEmissive,
          );
        }

        // Composite 240x160 buffer onto 480x320 optical canvas with 1px reflective LCD cast pixel shadow
        const ow = outCanvas!.width;
        const oh = outCanvas!.height;
        outCtx.globalCompositeOperation = 'source-over';
        outCtx.globalAlpha = 1;
        outCtx.fillStyle = livePal[0];
        outCtx.fillRect(0, 0, ow, oh);

        const screenType = liveTheme.screenTypeId;
        const isReflective =
          !liveTheme.isDarkEmissive &&
          (screenType === 'dot-matrix' || screenType === 'matte-eink' || screenType === 'clean-tft');

        if (isReflective) {
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          outCtx.save();
          outCtx.globalCompositeOperation = 'darken';
          outCtx.globalAlpha = screenType === 'dot-matrix' ? 0.21 : 0.14;
          outCtx.drawImage(bufCanvas!, 2, 2, ow, oh);
          outCtx.restore();
          outCtx.save();
          outCtx.globalCompositeOperation = 'darken';
          outCtx.globalAlpha = 1;
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          outCtx.restore();
        } else {
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          if (
            liveTheme.isDarkEmissive &&
            (screenType === 'pocket-oled' || screenType === 'micro-crt')
          ) {
            outCtx.save();
            outCtx.globalCompositeOperation = 'lighter';
            outCtx.globalAlpha = 0.08;
            outCtx.drawImage(bufCanvas!, 1, 1, ow, oh);
            outCtx.restore();
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    closeSysOSMenu,
    handleExportSav,
    handleResetCartSave,
    hydrated,
    mountCartridge,
    startBootSequence,
    toggleSysOSMenu,
    triggerFlip,
  ]);

  // --- Console Hardware Actions ---

  const handleTogglePower = () => {
    unlockHaptics();
    audioEngine.unlock();
    if (powerOffTimerRef.current !== null) {
      window.clearTimeout(powerOffTimerRef.current);
      powerOffTimerRef.current = null;
    }

    const turningOn = !powerOn || phase === 'powering-off';
    audioEngine.playPowerSwitch(turningOn);
    triggerHaptic('heavy');

    if (turningOn) {
      setPowerOn(true);
      powerRef.current = true;
      sysOSRef.current.open = false;
      setSysOpen(false);
      startBootSequence();
    } else {
      void persistActiveCart();
      audioEngine.stopBgm();
      sysOSRef.current.open = false;
      setSysOpen(false);
      setPhase('powering-off');
      phaseRef.current = 'powering-off';
      powerOffTimerRef.current = window.setTimeout(() => {
        if (mountedCartIdRef.current) {
          getCartridgeById(mountedCartIdRef.current)?.destroy();
          mountedCartIdRef.current = null;
        }
        setPowerOn(false);
        powerRef.current = false;
        setPhase('off');
        phaseRef.current = 'off';
        powerOffTimerRef.current = null;
      }, 420);
    }
  };

  const handleOpenSys = () => {
    unlockHaptics();
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    triggerHaptic('medium');
    toggleSysOSMenu();
  };

  const handleFlipDevice = (toBack: boolean) => {
    unlockHaptics();
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    triggerHaptic('medium');
    if (toBack && sysOSRef.current.open) {
      closeSysOSMenu();
    }
    triggerFlip(toBack);
  };

  const handleCartFrictionTick = useCallback(() => {
    audioEngine.playCartFrictionTick();
    triggerHaptic('tick');
  }, []);

  const handlePullOutCartridge = async () => {
    if (!configRef.current.activeCartId) return;
    unlockHaptics();
    audioEngine.unlock();
    await persistActiveCart();
    audioEngine.playCartEject();
    triggerHaptic('heavy');

    setCartAnim('ejecting');
    if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);
    swapTimerRef.current = window.setTimeout(async () => {
      if (mountedCartIdRef.current) {
        getCartridgeById(mountedCartIdRef.current)?.destroy();
        mountedCartIdRef.current = null;
      }
      audioEngine.stopBgm();

      const nextConfig: ConsoleConfig = { ...configRef.current, activeCartId: null };
      setConfig(nextConfig);
      configRef.current = nextConfig;
      await saveConsoleConfig(nextConfig);
      setCartAnim('idle');

      if (powerRef.current) {
        setPhase('empty-slot');
        phaseRef.current = 'empty-slot';
      }
    }, 250);
  };

  const handleSelectCartridge = async (cartId: string) => {
    unlockHaptics();
    audioEngine.unlock();

    if (cartId === configRef.current.activeCartId) {
      handleFlipDevice(false);
      return;
    }

    await persistActiveCart();
    if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);

    audioEngine.playCartInsert();
    triggerHaptic('heavy');

    const nextConfig: ConsoleConfig = { ...configRef.current, activeCartId: cartId };
    setConfig(nextConfig);
    configRef.current = nextConfig;
    await saveConsoleConfig(nextConfig);

    setCartAnim('inserting');
    swapTimerRef.current = window.setTimeout(() => {
      setCartAnim('idle');
      triggerFlip(false);
      if (powerRef.current) {
        startBootSequence();
      }
    }, 540);
  };

  const theme = getUnifiedTheme(config.themeId);
  const activeCartridge = getCartridgeById(config.activeCartId);

  return (
    <>
      <PocketConsole
        theme={theme}
        displayContrast={config.displayContrast}
        pixelGridEnabled={config.pixelGridEnabled}
        powerOn={powerOn}
        phase={phase}
        cartridges={CARTRIDGES}
        activeCartridge={activeCartridge}
        cartAnim={cartAnim}
        flipped={flipped}
        isFlipping={isFlipping}
        pressedButtons={pressedButtons}
        canvasRef={canvasRef}
        onButtonChange={handleButtonChange}
        onJogTick={onJogTick}
        onJogPress={onJogPress}
        onJogPressStart={handleJogPressStart}
        onJogPressEnd={handleJogPressEnd}
        onTogglePower={handleTogglePower}
        onOpenSys={handleOpenSys}
        onFlipDevice={handleFlipDevice}
        onSelectCartridge={(id) => void handleSelectCartridge(id)}
        onPullOutCartridge={() => void handlePullOutCartridge()}
        onCartFrictionTick={handleCartFrictionTick}
        sysOpen={sysOpen}
      />

      {/* Hidden native file chooser invoked strictly from on-LCD SYS OS -> SYSTEM -> IMPORT .SAV */}
      <input
        ref={savFileInputRef}
        type="file"
        accept=".sav,application/json"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportSavFile(f);
        }}
      />
    </>
  );
};

export default App;
