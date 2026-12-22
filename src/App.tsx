import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CARTRIDGES, getCartridgeById } from './cartridges';
import { RelicKeeperCartridge } from './cartridges/relicKeeper';
import { PocketConsole } from './components/PocketConsole';
import { SysOverlay } from './components/SysOverlay';
import { audioEngine } from './engine/audio';
import {
  BOOT_DURATION_SEC,
  BOOT_LOCK_TIME_SEC,
  renderBootSequence,
  renderEmptySlotOS,
} from './engine/bootSequence';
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
import type {
  AudioSettings,
  ButtonName,
  CartridgeContext,
  ConsoleConfig,
  ConsolePhase,
  InputState,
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

export const App: React.FC = () => {
  const [config, setConfig] = useState<ConsoleConfig>(DEFAULT_CONSOLE_CONFIG);
  const [hydrated, setHydrated] = useState(false);
  const [powerOn, setPowerOn] = useState(true);
  const [phase, setPhase] = useState<ConsolePhase>('booting');
  const [sysOpen, setSysOpen] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [cartAnim, setCartAnim] = useState<'idle' | 'inserting' | 'ejecting'>('idle');
  const [pressedButtons, setPressedButtons] = useState<Record<ButtonName, boolean>>(emptyButtonMap);
  const [storagePersisted, setStoragePersisted] = useState<boolean | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [odometerValue, setOdometerValue] = useState<number>(1);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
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
  const userInteractedRef = useRef<boolean>(false);
  const swapTimerRef = useRef<number | null>(null);

  configRef.current = config;
  phaseRef.current = phase;
  powerRef.current = powerOn;
  overlayOpenRef.current = sysOpen || flipped;

  const haptics = useCallback((pattern: number | number[]) => {
    if (!userInteractedRef.current) return;
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // ignore unsupported
    }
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

      if (!cartId) {
        setOdometerValue(0);
        return;
      }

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
          if (nextCart instanceof RelicKeeperCartridge) {
            setOdometerValue(nextCart.getFloor());
          }
        },
      };

      nextCart.init(ctx);
      mountedCartIdRef.current = nextCart.id;
      if (nextCart instanceof RelicKeeperCartridge) {
        setOdometerValue(nextCart.getFloor());
      } else {
        setOdometerValue(0);
      }
    },
    [haptics, persistActiveCart],
  );

  const startBootSequence = useCallback(() => {
    bootElapsedRef.current = 0;
    bootChimePlayedRef.current = false;
    setPhase('booting');
    audioEngine.stopBgm();
    audioEngine.playPowerThump();
  }, []);

  // Hydrate config, durable storage, and boot on mount
  useEffect(() => {
    let alive = true;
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
      audioEngine.stopBgm();
      if (mountedCartIdRef.current) {
        getCartridgeById(mountedCartIdRef.current)?.destroy();
        mountedCartIdRef.current = null;
      }
    };
  }, []);

  // Unlock Web Audio and haptics on very first user gesture anywhere
  useEffect(() => {
    const unlockOnce = () => {
      userInteractedRef.current = true;
      audioEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockOnce, { passive: true });
    window.addEventListener('keydown', unlockOnce, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlockOnce);
      window.removeEventListener('keydown', unlockOnce);
    };
  }, []);

  // Button Press Handler with Hardware Foley
  const handleButtonChange = useCallback(
    (btn: ButtonName, pressed: boolean) => {
      userInteractedRef.current = true;
      audioEngine.unlock();
      const wasPressed = heldRef.current[btn];
      if (wasPressed === pressed) return;
      heldRef.current[btn] = pressed;
      setPressedButtons((prev) => ({ ...prev, [btn]: pressed }));

      if (pressed) {
        if (btn === 'a' || btn === 'b') {
          audioEngine.playButtonClick('action');
          haptics(8);
        } else if (btn === 'select' || btn === 'start') {
          audioEngine.playButtonClick('pill');
          haptics(6);
        } else {
          audioEngine.playButtonClick('dpad');
          haptics(5);
        }
      }
    },
    [haptics],
  );

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        userInteractedRef.current = true;
        audioEngine.unlock();
        audioEngine.playButtonClick('sys');
        if (flipped) setFlipped(false);
        else setSysOpen((v) => !v);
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

  // Main 60fps Fixed-Canvas Engine Loop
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

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      const pal = getScreenPalette(configRef.current.paletteId).colors;

      if (ctx && powerRef.current) {
        ctx.imageSmoothingEnabled = false;
        const currentPhase = phaseRef.current;

        if (currentPhase === 'booting') {
          bootElapsedRef.current += dt;
          if (!bootChimePlayedRef.current && bootElapsedRef.current >= BOOT_LOCK_TIME_SEC) {
            bootChimePlayedRef.current = true;
            audioEngine.playBootChime();
            haptics(10);
          }

          const activeCart = getCartridgeById(configRef.current.activeCartId);
          renderBootSequence(ctx, pal, bootElapsedRef.current, activeCart?.code ?? null);

          if (bootElapsedRef.current >= BOOT_DURATION_SEC) {
            if (activeCart) {
              setPhase('running');
              phaseRef.current = 'running';
              void mountCartridge(activeCart.id);
            } else {
              setPhase('empty-slot');
              phaseRef.current = 'empty-slot';
              setOdometerValue(0);
            }
          }
        } else if (currentPhase === 'empty-slot') {
          osTimeRef.current += dt;
          if (!overlayOpenRef.current && (justPressed.a || justPressed.start || tap)) {
            setFlipped(true);
          }
          renderEmptySlotOS(ctx, pal, osTimeRef.current);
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
            activeCart.render(ctx, pal);
          }
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [hydrated, haptics, mountCartridge]);

  // --- Console Hardware Actions ---

  const handleTogglePower = () => {
    userInteractedRef.current = true;
    audioEngine.unlock();
    const nextPower = !powerOn;
    audioEngine.playPowerSwitch(nextPower);
    haptics(14);
    setPowerOn(nextPower);

    if (nextPower) {
      setSysOpen(false);
      startBootSequence();
    } else {
      void persistActiveCart();
      audioEngine.stopBgm();
      if (mountedCartIdRef.current) {
        getCartridgeById(mountedCartIdRef.current)?.destroy();
        mountedCartIdRef.current = null;
      }
      setPhase('off');
    }
  };

  const handleOpenSys = () => {
    userInteractedRef.current = true;
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    haptics(10);
    setFlipped(false);
    setSysOpen((prev) => !prev);
  };

  const handleFlipDevice = (toBack: boolean) => {
    userInteractedRef.current = true;
    audioEngine.unlock();
    audioEngine.playButtonClick('sys');
    haptics(10);
    if (toBack) {
      setSysOpen(false);
    }
    setFlipped(toBack);
  };

  const handlePullOutCartridge = async () => {
    if (!configRef.current.activeCartId) return;
    userInteractedRef.current = true;
    audioEngine.unlock();
    await persistActiveCart();
    audioEngine.playCartEject();
    haptics([12, 18]);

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
      setOdometerValue(0);
      setCartAnim('idle');

      if (powerRef.current) {
        setPhase('empty-slot');
      }
    }, 220);
  };

  const handleSelectCartridge = async (cartId: string) => {
    userInteractedRef.current = true;
    audioEngine.unlock();

    // If user clicks the already-seated cartridge, simply flip back to front
    if (cartId === configRef.current.activeCartId && phaseRef.current === 'running') {
      handleFlipDevice(false);
      return;
    }

    await persistActiveCart();
    if (swapTimerRef.current !== null) window.clearTimeout(swapTimerRef.current);

    // Physical downward slide into the rear cartridge bay + weighty thunk + haptic pulse
    audioEngine.playCartInsert();
    haptics([15, 25, 10]);

    const nextConfig: ConsoleConfig = { ...configRef.current, activeCartId: cartId };
    setConfig(nextConfig);
    configRef.current = nextConfig;
    await saveConsoleConfig(nextConfig);

    setCartAnim('inserting');
    swapTimerRef.current = window.setTimeout(() => {
      setCartAnim('idle');
      setFlipped(false);
      if (!powerRef.current) {
        setPowerOn(true);
      }
      startBootSequence();
    }, 520);
  };

  const handleUpdateConfig = (patch: Partial<ConsoleConfig>) => {
    userInteractedRef.current = true;
    audioEngine.unlock();
    audioEngine.playButtonClick('pill');
    const nextConfig: ConsoleConfig = { ...configRef.current, ...patch };
    setConfig(nextConfig);
    configRef.current = nextConfig;
    void saveConsoleConfig(nextConfig);
  };

  const handleUpdateAudio = (patch: Partial<AudioSettings>) => {
    userInteractedRef.current = true;
    audioEngine.unlock();
    const nextAudio: AudioSettings = { ...configRef.current.audio, ...patch };
    const nextConfig: ConsoleConfig = { ...configRef.current, audio: nextAudio };
    audioEngine.setSettings(nextAudio);
    audioEngine.playButtonClick('pill');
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
      if (cart instanceof RelicKeeperCartridge) {
        setOdometerValue(cart.getFloor());
      }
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
        pressedButtons={pressedButtons}
        canvasRef={canvasRef}
        onButtonChange={handleButtonChange}
        onCanvasTap={(x, y) => {
          userInteractedRef.current = true;
          audioEngine.unlock();
          pendingTapRef.current = { x, y };
        }}
        onTogglePower={handleTogglePower}
        onOpenSys={handleOpenSys}
        onFlipDevice={handleFlipDevice}
        onSelectCartridge={(id) => void handleSelectCartridge(id)}
        onPullOutCartridge={() => void handlePullOutCartridge()}
        sysOpen={sysOpen}
        odometerValue={odometerValue}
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
