import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CARTRIDGES, getCartridgeById } from './cartridges';
import { PocketConsole } from './components/PocketConsole';
import { SysOverlay } from './components/SysOverlay';
import { audioEngine } from './engine/audio';
import {
  BOOT_DURATION_SEC,
  BOOT_LOCK_TIME_SEC,
  renderBootSequence,
  renderEmptySlotOS,
} from './engine/bootSequence';
import { hapticEngine } from './engine/haptics';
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
import { getChassisTheme, getScreenPalette } from './engine/themes';
import {
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  type AudioSettings,
  type ButtonName,
  type CartridgeContext,
  type ConsoleConfig,
  type ConsolePhase,
  type InputState,
} from './engine/types';

const ALL_BUTTONS: ButtonName[] = ['up', 'down', 'left', 'right', 'a', 'b', 'select', 'start'];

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

export const App: React.FC = () => {
  const [config, setConfig] = useState<ConsoleConfig>(DEFAULT_CONSOLE_CONFIG);
  const [hydrated, setHydrated] = useState(false);
  const [powerOn, setPowerOn] = useState(true);
  const [phase, setPhase] = useState<ConsolePhase>('booting');
  const [sysOpen, setSysOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [hasFlippedOnce, setHasFlippedOnce] = useState(false);
  const [cartAnim, setCartAnim] = useState<'idle' | 'inserting' | 'ejecting'>('idle');
  const [pressedButtons, setPressedButtons] = useState<Record<ButtonName, boolean>>(emptyButtonMap);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  // Visible 480x320 optical canvas (2x crisp scale with 1px cast reflective LCD pixel shadow)
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Offscreen native 240x160 2-bit framebuffer
  const bufferCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const configRef = useRef<ConsoleConfig>(config);
  const phaseRef = useRef<ConsolePhase>(phase);
  const powerRef = useRef<boolean>(powerOn);
  const overlayOpenRef = useRef<boolean>(false);

  const heldRef = useRef<Record<ButtonName, boolean>>(emptyButtonMap());
  const prevHeldRef = useRef<Record<ButtonName, boolean>>(emptyButtonMap());
  const pendingTapRef = useRef<{ x: number; y: number } | null>(null);
  const bootElapsedRef = useRef<number>(0);
  const bootChimePlayedRef = useRef<boolean>(false);
  const osTimeRef = useRef<number>(0);
  const mountedCartIdRef = useRef<string | null>(null);
  const swapTimerRef = useRef<number | null>(null);
  const powerOffTimerRef = useRef<number | null>(null);

  configRef.current = config;
  phaseRef.current = phase;
  powerRef.current = powerOn;
  overlayOpenRef.current = sysOpen || flipped;

  const haptics = useCallback((pattern: number | number[]) => {
    hapticEngine.pulse(pattern);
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

      const pal = getScreenPalette(configRef.current.paletteId).colors;
      const ctx: CartridgeContext = {
        palette: pal,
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
    setPhase('booting');
    phaseRef.current = 'booting';
    audioEngine.stopBgm();
    audioEngine.playPowerThump();
  }, []);

  // Hydrate config, durable storage, and offscreen 240x160 buffer on mount
  useEffect(() => {
    let alive = true;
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
      audioEngine.setSettings(loadedCfg.audio);
      setStoragePersisted(durable);
      setHydrated(true);
      bootElapsedRef.current = 0;
      bootChimePlayedRef.current = false;
      setPhase('booting');
    })();

    return () => {
      alive = false;
      if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);
      if (powerOffTimerRef.current !== null) window.clearTimeout(powerOffTimerRef.current);
      audioEngine.stopBgm();
      if (mountedCartIdRef.current) {
        getCartridgeById(mountedCartIdRef.current)?.destroy();
        mountedCartIdRef.current = null;
      }
    };
  }, []);

  // Unlock Web Audio + Dual Haptics on very first user gesture anywhere
  useEffect(() => {
    const unlockOnce = () => {
      hapticEngine.unlock();
      audioEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Zero-Latency Button Handler with Distinct Press-Down & Release-Up Foley + Dual Haptics
  const handleButtonChange = useCallback((btn: ButtonName, pressed: boolean) => {
    hapticEngine.unlock();
    audioEngine.unlock();
    const wasPressed = heldRef.current[btn];
    if (wasPressed === pressed) return;
    heldRef.current[btn] = pressed;
    setPressedButtons((prev) => ({ ...prev, [btn]: pressed }));

    const kind = buttonAudioKind(btn);
    if (pressed) {
      audioEngine.playButtonClick(kind);
      hapticEngine.press();
    } else {
      audioEngine.playButtonRelease(kind);
      hapticEngine.release();
    }
  }, []);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        hapticEngine.unlock();
        audioEngine.unlock();
        audioEngine.playButtonClick('sys');
        hapticEngine.press();
        if (flipped) {
          setFlipped(false);
        } else {
          setSysOpen((v) => !v);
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
  }, [flipped, handleButtonChange]);

  // Main 60fps Engine Loop with Authentic 2-Layer Reflective LCD Cast Pixel Shadow Optics
  useEffect(() => {
    if (!hydrated) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const justPressed = emptyButtonMap();
      const justReleased = emptyButtonMap();
      for (const b of ALL_BUTTONS) {
        const cur = heldRef.current[b];
        const prev = prevHeldRef.current[b];
        justPressed[b] = cur && !prev;
        justReleased[b] = !cur && prev;
        prevHeldRef.current[b] = cur;
      }

      const tap = pendingTapRef.current;
      pendingTapRef.current = null;

      const outCanvas = canvasRef.current;
      const outCtx = outCanvas?.getContext('2d');
      const bufCanvas = bufferCanvasRef.current;
      const bufCtx = bufCanvas?.getContext('2d');
      const palObj = getScreenPalette(configRef.current.paletteId);
      const pal = palObj.colors;
      const currentPhase = phaseRef.current;

      if (outCtx && bufCtx && (powerRef.current || currentPhase === 'powering-off')) {
        bufCtx.imageSmoothingEnabled = false;
        outCtx.imageSmoothingEnabled = false;

        if (currentPhase === 'booting') {
          bootElapsedRef.current += dt;
          if (!bootChimePlayedRef.current && bootElapsedRef.current >= BOOT_LOCK_TIME_SEC) {
            bootChimePlayedRef.current = true;
            audioEngine.playBootChime();
            hapticEngine.pulse(12);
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
        } else if (currentPhase === 'empty-slot') {
          osTimeRef.current += dt;
          if (!overlayOpenRef.current && (justPressed.a || justPressed.start || tap)) {
            setHasFlippedOnce(true);
            setFlipped(true);
          }
          renderEmptySlotOS(bufCtx, pal, osTimeRef.current);
        } else if (currentPhase === 'running') {
          const activeCart = getCartridgeById(configRef.current.activeCartId);
          if (activeCart && mountedCartIdRef.current === activeCart.id) {
            if (!overlayOpenRef.current) {
              const input: InputState = {
                held: { ...heldRef.current },
                justPressed,
                justReleased,
                tap,
              };
              activeCart.update(dt, input);
            }
            activeCart.render(bufCtx, pal);
          }
        }

        // Composite 240x160 buffer onto 480x320 optical display with reflective LCD 1px cast pixel shadow
        const ow = outCanvas!.width;
        const oh = outCanvas!.height;
        outCtx.globalCompositeOperation = 'source-over';
        outCtx.globalAlpha = 1;
        outCtx.fillStyle = pal[0];
        outCtx.fillRect(0, 0, ow, oh);

        const screenType = configRef.current.screenTypeId;
        const isReflective =
          !palObj.isDarkEmissive &&
          (screenType === 'dot-matrix' || screenType === 'matte-eink' || screenType === 'clean-tft');

        if (isReflective) {
          // Draw crisp foreground frame first
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          // Cast faint 1px diagonal shadow from dark pixels onto reflective backing behind them
          outCtx.save();
          outCtx.globalCompositeOperation = 'darken';
          outCtx.globalAlpha = screenType === 'dot-matrix' ? 0.21 : 0.14;
          outCtx.drawImage(bufCanvas!, 2, 2, ow, oh);
          outCtx.restore();
          // Re-stamp sharp 2-bit pixels cleanly above the cast shadow
          outCtx.save();
          outCtx.globalCompositeOperation = 'darken';
          outCtx.globalAlpha = 1;
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          outCtx.restore();
        } else {
          outCtx.drawImage(bufCanvas!, 0, 0, ow, oh);
          if (palObj.isDarkEmissive && (screenType === 'pocket-oled' || screenType === 'micro-crt')) {
            // Subtle luminous phosphor bloom on emissive OLED / Micro-CRT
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
  }, [hydrated, mountCartridge]);

  // --- Console Hardware Actions ---

  const handleTogglePower = () => {
    hapticEngine.unlock();
    audioEngine.unlock();
    if (powerOffTimerRef.current !== null) {
      window.clearTimeout(powerOffTimerRef.current);
      powerOffTimerRef.current = null;
    }

    const turningOn = !powerOn || phase === 'powering-off';
    audioEngine.playPowerSwitch(turningOn);
    hapticEngine.pulse(turningOn ? [14, 18, 8] : 16);

    if (turningOn) {
      setPowerOn(true);
      powerRef.current = true;
      setSysOpen(false);
      startBootSequence();
    } else {
      // Trigger brief horizontal line collapse / capacitor fade-out animation before full off
      void persistActiveCart();
      audioEngine.stopBgm();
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
    hapticEngine.unlock();
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    hapticEngine.press();
    if (flipped) {
      setHasFlippedOnce(true);
      setFlipped(false);
    }
    setSysOpen((prev) => !prev);
  };

  const handleFlipDevice = (toBack: boolean) => {
    hapticEngine.unlock();
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    hapticEngine.press();
    if (toBack) {
      setSysOpen(false);
    }
    setHasFlippedOnce(true);
    setFlipped(toBack);
  };

  const handleCartFrictionTick = useCallback(() => {
    audioEngine.playCartFrictionTick();
    hapticEngine.pulse(4);
  }, []);

  const handlePullOutCartridge = async () => {
    if (!configRef.current.activeCartId) return;
    hapticEngine.unlock();
    audioEngine.unlock();
    await persistActiveCart();
    audioEngine.playCartEject();
    hapticEngine.pulse([12, 22, 8]);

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
    hapticEngine.unlock();
    audioEngine.unlock();

    if (cartId === configRef.current.activeCartId && phaseRef.current === 'running') {
      handleFlipDevice(false);
      return;
    }

    await persistActiveCart();
    if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);

    // Textured plastic friction slide + solid mechanical ka-chunk lock
    audioEngine.playCartInsert();
    hapticEngine.pulse([14, 24, 18]);

    const nextConfig: ConsoleConfig = { ...configRef.current, activeCartId: cartId };
    setConfig(nextConfig);
    configRef.current = nextConfig;
    await saveConsoleConfig(nextConfig);

    setCartAnim('inserting');
    swapTimerRef.current = window.setTimeout(() => {
      setCartAnim('idle');
      setHasFlippedOnce(true);
      setFlipped(false);
      if (!powerRef.current) {
        setPowerOn(true);
        powerRef.current = true;
      }
      startBootSequence();
    }, 540);
  };

  const handleUpdateConfig = (patch: Partial<ConsoleConfig>) => {
    hapticEngine.unlock();
    audioEngine.unlock();
    audioEngine.playButtonClick('pill');
    hapticEngine.press();
    const nextConfig: ConsoleConfig = { ...configRef.current, ...patch };
    setConfig(nextConfig);
    configRef.current = nextConfig;
    void saveConsoleConfig(nextConfig);
  };

  const handleUpdateAudio = (patch: Partial<AudioSettings>) => {
    hapticEngine.unlock();
    audioEngine.unlock();
    const nextAudio: AudioSettings = { ...configRef.current.audio, ...patch };
    const nextConfig: ConsoleConfig = { ...configRef.current, audio: nextAudio };
    audioEngine.setSettings(nextAudio);
    audioEngine.playButtonClick('pill');
    hapticEngine.press();
    setConfig(nextConfig);
    configRef.current = nextConfig;
    void saveConsoleConfig(nextConfig);
  };

  const handleExportSav = async () => {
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
    audioEngine.playSelect();
  };

  const handleImportSav = async (file: File) => {
    const parsed = await parseSavFile(file);
    setConfig(parsed.config);
    configRef.current = parsed.config;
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
  };

  const handleResetCartSave = async () => {
    const activeId = configRef.current.activeCartId;
    if (!activeId) return;
    await clearCartridgeSave(activeId);
    const cart = getCartridgeById(activeId);
    if (cart && mountedCartIdRef.current === activeId) {
      cart.loadSave(null);
    }
    audioEngine.playCancel();
    setLastSavedAt('WIPED');
  };

  const chassis = getChassisTheme(config.chassisId);
  const palette = getScreenPalette(config.paletteId);
  const activeCartridge = getCartridgeById(config.activeCartId);

  return (
    <>
      <PocketConsole
        chassis={chassis}
        palette={palette}
        screenType={config.screenTypeId}
        powerOn={powerOn}
        phase={phase}
        cartridges={CARTRIDGES}
        activeCartridge={activeCartridge}
        cartAnim={cartAnim}
        flipped={flipped}
        hasFlippedOnce={hasFlippedOnce}
        pressedButtons={pressedButtons}
        canvasRef={canvasRef}
        onButtonChange={handleButtonChange}
        onCanvasTap={(x, y) => {
          hapticEngine.unlock();
          audioEngine.unlock();
          pendingTapRef.current = { x, y };
        }}
        onTogglePower={handleTogglePower}
        onOpenSys={handleOpenSys}
        onFlipDevice={handleFlipDevice}
        onSelectCartridge={(id) => void handleSelectCartridge(id)}
        onPullOutCartridge={() => void handlePullOutCartridge()}
        onCartFrictionTick={handleCartFrictionTick}
        sysOpen={sysOpen}
      />

      <SysOverlay
        open={sysOpen}
        config={config}
        storagePersisted={storagePersisted}
        lastSavedAt={lastSavedAt}
        activeCartLabel={
          activeCartridge ? `${activeCartridge.code} // ${activeCartridge.title}` : 'EMPTY SLOT'
        }
        onUpdateConfig={handleUpdateConfig}
        onUpdateAudio={handleUpdateAudio}
        onExportSav={() => void handleExportSav()}
        onImportSav={handleImportSav}
        onResetCartSave={() => void handleResetCartSave()}
        onOpenCartDrawer={() => handleFlipDevice(true)}
        onClose={() => setSysOpen(false)}
      />
    </>
  );
};

export default App;
