import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ButtonName,
  Cartridge,
  ConsolePhase,
  Palette2Bit,
  ScreenDisplayTypeId,
  UnifiedHardwareTheme,
} from '../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/types';
import { KnurledJogWheel } from './KnurledJogWheel';

interface PocketConsoleProps {
  theme: UnifiedHardwareTheme;
  displayContrast: number;
  powerOn: boolean;
  phase: ConsolePhase;
  cartridges: Cartridge[];
  activeCartridge: Cartridge | null;
  cartAnim: 'idle' | 'inserting' | 'ejecting';
  flipped: boolean;
  isFlipping: boolean;
  pressedButtons: Record<ButtonName, boolean>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onButtonChange: (btn: ButtonName, pressed: boolean, source?: 'touch' | 'key') => void;
  onCanvasTap: (x: number, y: number) => void;
  onJogTick: (delta: 1 | -1) => void;
  onJogPress: () => void;
  onJogPressStart: () => void;
  onJogPressEnd: () => void;
  onTogglePower: () => void;
  onOpenSys: () => void;
  onFlipDevice: (toBack: boolean) => void;
  onSelectCartridge: (cartId: string) => void;
  onPullOutCartridge: () => void;
  onCartFrictionTick: () => void;
  sysOpen: boolean;
}

const TEXTURE_CLASS: Record<UnifiedHardwareTheme['texture'], string> = {
  'matte-grain': 'chassis-texture-matte-grain',
  'brushed-metal': 'chassis-texture-brushed-metal',
  'translucent-pcb': 'chassis-texture-translucent-pcb',
  woodgrain: 'chassis-texture-woodgrain',
  'carbon-weave': 'chassis-texture-carbon-weave',
};

const SCREEN_OVERLAY_CLASS: Record<ScreenDisplayTypeId, string> = {
  'dot-matrix': 'screen-overlay-dot-matrix',
  'matte-eink': 'screen-overlay-matte-eink',
  'pocket-oled': 'screen-overlay-pocket-oled',
  'micro-crt': 'screen-overlay-micro-crt',
  'clean-tft': 'screen-overlay-clean-tft',
};

// Concentric circular precision-drilled acoustic speaker matrix (SVG 56x56)
const SPEAKER_DOTS: Array<{ cx: number; cy: number; r: number }> = (() => {
  const dots: Array<{ cx: number; cy: number; r: number }> = [{ cx: 28, cy: 28, r: 2.1 }];
  const rings = [
    { radius: 8.5, count: 6, r: 1.9 },
    { radius: 16.5, count: 12, r: 1.8 },
    { radius: 24, count: 18, r: 1.55 },
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2;
      dots.push({
        cx: Number((28 + Math.cos(a) * ring.radius).toFixed(2)),
        cy: Number((28 + Math.sin(a) * ring.radius).toFixed(2)),
        r: ring.r,
      });
    }
  }
  return dots;
})();

const HexBoltWell: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    aria-hidden="true"
    className={`screw-well pointer-events-none flex h-[14px] w-[14px] items-center justify-center rounded-full ${className}`}
  >
    <span className="screw-head-metal relative flex h-[8.5px] w-[8.5px] items-center justify-center rounded-full">
      {/* Precision recessed hex/Torx socket */}
      <span
        className="block h-[4.5px] w-[4.5px] bg-black/88"
        style={{ clipPath: 'polygon(25% 5%, 75% 5%, 100% 50%, 75% 95%, 25% 95%, 0% 50%)' }}
      />
    </span>
  </span>
);

const MiniLabelCanvas: React.FC<{
  cartridge: Cartridge;
  palette: Palette2Bit;
  width?: number;
  height?: number;
  className?: string;
}> = ({ cartridge, palette, width = 120, height = 76, className = '' }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    cartridge.renderLabelArt(ctx, canvas.width, canvas.height, palette);
  }, [cartridge, palette]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={`pixel-canvas block rounded-[4px] border border-black/80 ${className}`}
    />
  );
};

const ChassisSurfaceOverlays: React.FC<{ theme: UnifiedHardwareTheme }> = ({ theme }) => (
  <>
    <div className={`pointer-events-none absolute inset-0 ${TEXTURE_CLASS[theme.texture]}`} />
    {theme.texture === 'translucent-pcb' && (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
        viewBox="0 0 400 720"
        preserveAspectRatio="none"
        fill="none"
      >
        <g stroke={theme.pcbTint ?? 'rgba(120,220,170,0.24)'} strokeWidth="1.5">
          <path d="M24 440 H120 V495 H170" />
          <path d="M36 462 H108 V530 H142" />
          <path d="M230 475 H305 V445 H376" />
          <path d="M248 528 H326 V590 H376" />
          <path d="M168 590 V660 H232 V590" />
          <rect x="155" y="485" width="90" height="62" rx="4" fill="rgba(0,0,0,0.22)" />
          <circle cx="24" cy="440" r="3" />
          <circle cx="376" cy="445" r="3" />
          <circle cx="376" cy="590" r="3" />
          <circle cx="96" cy="632" r="5" />
          <circle cx="304" cy="632" r="5" />
        </g>
      </svg>
    )}
  </>
);

export const PocketConsole: React.FC<PocketConsoleProps> = ({
  theme,
  displayContrast,
  powerOn,
  phase,
  cartridges,
  activeCartridge,
  cartAnim,
  flipped,
  isFlipping,
  pressedButtons,
  canvasRef,
  onButtonChange,
  onCanvasTap,
  onJogTick,
  onJogPress,
  onJogPressStart,
  onJogPressEnd,
  onTogglePower,
  onOpenSys,
  onFlipDevice,
  onSelectCartridge,
  onPullOutCartridge,
  onCartFrictionTick,
  sysOpen,
}) => {
  // Unified D-Pad touch zone refs (single pointer tracking prevents touch+mouse double-fire)
  const dpadZoneRef = useRef<HTMLDivElement | null>(null);
  const dpadPointerIdRef = useRef<number | null>(null);
  const activeDpadDirRef = useRef<'up' | 'down' | 'left' | 'right' | null>(null);

  // Per-button active pointer tracking to suppress double-firing
  const buttonPointersRef = useRef<Partial<Record<ButtonName, number>>>({});

  // Shared 1:1 knurl texture scroll offset (synced across Front Right & Rear Left mirrored wheels)
  const [knurlOffset, setKnurlOffset] = useState(0);
  const handleKnurlScroll = useCallback((deltaPx: number) => {
    setKnurlOffset((prev) => prev + deltaPx);
  }, []);

  // Top-loading rear cartridge drag-up state
  const [pullOffsetY, setPullOffsetY] = useState(0);
  const pullStartYRef = useRef<number | null>(null);
  const lastFrictionStepRef = useRef<number>(0);
  const isPullingRef = useRef(false);

  const setDpadDirection = useCallback(
    (nextDir: 'up' | 'down' | 'left' | 'right' | null) => {
      const prev = activeDpadDirRef.current;
      if (prev === nextDir) return;
      if (prev) onButtonChange(prev, false, 'touch');
      if (nextDir) onButtonChange(nextDir, true, 'touch');
      activeDpadDirRef.current = nextDir;
    },
    [onButtonChange],
  );

  // Math.atan2 direction resolver with tight 12% center deadzone across unified padded touch zone
  const computeDpadDir = useCallback(
    (clientX: number, clientY: number): 'up' | 'down' | 'left' | 'right' | null => {
      const el = dpadZoneRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const radius = Math.min(rect.width, rect.height) / 2;
      if (dist < radius * 0.12) return null;

      const angle = Math.atan2(dy, dx); // -PI..PI
      if (angle >= -Math.PI / 4 && angle <= Math.PI / 4) return 'right';
      if (angle > Math.PI / 4 && angle < (3 * Math.PI) / 4) return 'down';
      if (angle < -Math.PI / 4 && angle > (-3 * Math.PI) / 4) return 'up';
      return 'left';
    },
    [],
  );

  const handleDpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (dpadPointerIdRef.current !== null) return;
    dpadPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }
    setDpadDirection(computeDpadDir(e.clientX, e.clientY));
  };

  const handleDpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    setDpadDirection(computeDpadDir(e.clientX, e.clientY));
  };

  const handleDpadPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dpadPointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    dpadPointerIdRef.current = null;
    setDpadDirection(null);
  };

  const bindButtonPointer = (btn: ButtonName) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      if (buttonPointersRef.current[btn] !== undefined) return;
      buttonPointersRef.current[btn] = e.pointerId;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore synthetic events
      }
      onButtonChange(btn, true, 'touch');
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (buttonPointersRef.current[btn] !== e.pointerId) return;
      e.preventDefault();
      delete buttonPointersRef.current[btn];
      onButtonChange(btn, false, 'touch');
    },
    onPointerCancel: (e: React.PointerEvent) => {
      if (buttonPointersRef.current[btn] !== e.pointerId) return;
      delete buttonPointersRef.current[btn];
      onButtonChange(btn, false, 'touch');
    },
  });

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!powerOn || phase !== 'running') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * SCREEN_WIDTH);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * SCREEN_HEIGHT);
    onCanvasTap(
      Math.max(0, Math.min(SCREEN_WIDTH - 1, x)),
      Math.max(0, Math.min(SCREEN_HEIGHT - 1, y)),
    );
  };

  // Top-loading rear cartridge drag-up handlers with plastic friction ticks
  const handleRearCartPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeCartridge) return;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    pullStartYRef.current = e.clientY;
    lastFrictionStepRef.current = 0;
    isPullingRef.current = true;
    setPullOffsetY(0);
  };

  const handleRearCartPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPullingRef.current || pullStartYRef.current === null) return;
    e.preventDefault();
    const dy = e.clientY - pullStartYRef.current;
    const clamped = Math.max(-135, Math.min(8, dy));
    setPullOffsetY(clamped);

    const step = Math.floor(Math.abs(clamped) / 22);
    if (step > lastFrictionStepRef.current) {
      lastFrictionStepRef.current = step;
      onCartFrictionTick();
    }
  };

  const handleRearCartPointerEnd = () => {
    if (!isPullingRef.current) return;
    isPullingRef.current = false;
    const pulledEnough = pullOffsetY <= -48;
    pullStartYRef.current = null;
    lastFrictionStepRef.current = 0;
    setPullOffsetY(0);
    if (pulledEnough) {
      onPullOutCartridge();
    }
  };

  // Pure 2D tactile press nudge + directional bevel shadow (ZERO 3D transforms -> zero iOS ghosting!)
  const dpad2DStyle = (): React.CSSProperties => {
    if (pressedButtons.up) {
      return {
        transform: 'translate(0px, -1px)',
      };
    }
    if (pressedButtons.down) {
      return {
        transform: 'translate(0px, 1px)',
      };
    }
    if (pressedButtons.left) {
      return {
        transform: 'translate(-1px, 0px)',
      };
    }
    if (pressedButtons.right) {
      return {
        transform: 'translate(1px, 0px)',
      };
    }
    return {};
  };

  const verticalArmShadow = pressedButtons.up
    ? 'inset 0 4px 7px rgba(0,0,0,0.88), inset 0 -2px 2px rgba(255,255,255,0.22)'
    : pressedButtons.down
      ? 'inset 0 2px 2px rgba(255,255,255,0.22), inset 0 -5px 8px rgba(0,0,0,0.9)'
      : '0 4px 7px rgba(0,0,0,0.52), inset 0 2px 2px rgba(255,255,255,0.18), inset 0 -3px 4px rgba(0,0,0,0.65)';

  const horizontalArmShadow = pressedButtons.left
    ? 'inset 4px 0 7px rgba(0,0,0,0.88), inset -2px 0 2px rgba(255,255,255,0.22)'
    : pressedButtons.right
      ? 'inset 2px 0 2px rgba(255,255,255,0.22), inset -5px 0 8px rgba(0,0,0,0.9)'
      : '0 4px 7px rgba(0,0,0,0.52), inset 0 2px 2px rgba(255,255,255,0.18), inset 0 -3px 4px rgba(0,0,0,0.65)';

  const chassisStyle: React.CSSProperties = {
    backgroundColor: theme.bodyBg,
    backgroundImage: `linear-gradient(172deg, ${theme.bodyGradientTop} 0%, ${theme.bodyBg} 46%, ${theme.bodyGradientBottom} 100%)`,
    borderColor: theme.bodyBorder,
  };

  const rearCartAnimClass =
    cartAnim === 'inserting'
      ? 'animate-rear-cart-insert'
      : cartAnim === 'ejecting'
        ? 'animate-rear-cart-eject'
        : '';

  const pwrLedActive = powerOn && phase !== 'off';

  // Flat at rest (prevents iOS WebKit nested-3D layer detachment); preserve-3d ONLY while flipping!
  const frontFaceVisibility = isFlipping
    ? 'pocket-face-3d-front pointer-events-none'
    : flipped
      ? 'hidden pointer-events-none'
      : 'block pointer-events-auto';

  const backFaceVisibility = isFlipping
    ? 'pocket-face-3d-back pointer-events-none'
    : flipped
      ? 'block pointer-events-auto'
      : 'hidden pointer-events-none';

  const contrastFilter =
    displayContrast === 0
      ? undefined
      : `contrast(${(1 + displayContrast * 0.085).toFixed(2)}) brightness(${(
          1 +
          displayContrast * 0.055
        ).toFixed(2)})`;

  return (
    <div className="relative flex h-[100dvh] w-[100vw] items-center justify-center overflow-hidden bg-[#0B0C0E] sm:py-2">
      {/* Strictly vertical portrait Playdate x Game Boy monolith (max-width 430px, 100dvh, 4px safe rail for 3.5px jog wheel protrusion) */}
      <div
        className={`relative h-full w-full max-w-[430px] px-[4px] ${
          isFlipping ? 'pocket-flip-stage-active' : ''
        }`}
      >
        <div
          className={`relative h-full w-full ${
            isFlipping
              ? `pocket-flip-card-3d ${flipped ? 'pocket-flip-to-back' : 'pocket-flip-to-front'}`
              : 'pocket-flip-card-flat'
          }`}
        >
          {/* ============================================================
              FRONT FACE — PLAYDATE x GAME BOY HYBRID (DEFAULT: FIELD GREEN)
             ============================================================ */}
          <div
            aria-hidden={flipped}
            className={`absolute inset-0 flex h-full w-full flex-col ${frontFaceVisibility}`}
          >
            {/* Clipped Machined Chassis Shell (Keeps grain/rails clipped while allowing right-edge Jog Wheel to protrude 3.5px) */}
            <div
              className="pocket-machined-shell relative flex h-full w-full flex-col overflow-hidden border-0 sm:rounded-[14px] sm:border"
              style={chassisStyle}
            >
              <ChassisSurfaceOverlays theme={theme} />

              {/* Four Signature Machined Recessed Corner Hex/Torx Bolts (Playdate-style tight corners) */}
              <HexBoltWell className="absolute top-2 left-2 z-20" />
              <HexBoltWell className="absolute top-2 right-2 z-20" />
              <HexBoltWell className="absolute right-2 bottom-2 z-20" />

              {/* Playdate-Style Recessed Corner Lanyard Eyelet (Bottom-Left) */}
              <div
                aria-hidden="true"
                className="lanyard-eyelet pointer-events-none absolute bottom-2.5 left-2.5 z-20 flex h-[18px] w-[18px] items-center justify-center rounded-full border border-black/45 bg-black/55"
              >
                <span className="h-[10px] w-[10px] rounded-full bg-[#0B0C0E] shadow-[inset_0_2px_4px_rgba(0,0,0,0.95)]" />
              </div>

              {/* Minimal Chamfered Ergonomic Side Grip Rail (Left edge; right edge hosts the signature Knurled Jog Wheel!) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-[14%] left-0 z-10 flex h-[30%] w-[8px] flex-col justify-center rounded-r-[5px] border-y border-r border-black/35 bg-black/14 shadow-[inset_-2px_0_4px_rgba(0,0,0,0.45),1px_0_0_rgba(255,255,255,0.14)]"
              >
                <div className="grip-rail-ridges mx-auto h-[84%] w-[4.5px] rounded-full opacity-90" />
              </div>

              {/* TOP EDGE — Integrated Protruding Cartridge Lip & Flip Trigger (↻ FLIP) */}
              <div
                className="relative z-20 flex w-full justify-center"
                style={{ paddingTop: 'env(safe-area-inset-top)' }}
              >
                <button
                  type="button"
                  onClick={() => onFlipDevice(true)}
                  aria-label="Flip console to rear cartridge bay"
                  className="group flex h-[24px] w-[76%] max-w-[320px] cursor-pointer touch-none items-center justify-between rounded-b-[8px] border-x border-b border-black/80 px-2.5 shadow-[inset_0_3px_7px_rgba(0,0,0,0.88),0_1.5px_0_rgba(255,255,255,0.18)] transition-all hover:brightness-110 focus:outline-none"
                  style={{ backgroundColor: activeCartridge?.shellColor ?? theme.slotBg }}
                >
                  <span className="cartridge-ribs h-[10px] w-7 rounded-sm opacity-80" />
                  <span className="truncate px-1.5 text-[8px] font-extrabold tracking-[0.15em] text-[#E8ECF2]/92 uppercase">
                    {activeCartridge
                      ? `${activeCartridge.code} // ${activeCartridge.title}`
                      : 'EMPTY BAY // LOAD CART'}
                  </span>
                  <span className="shrink-0 rounded bg-black/45 px-1.5 py-[1px] text-[7.5px] font-black tracking-[0.14em] text-amber-300 group-hover:bg-amber-400 group-hover:text-black">
                    ↻ FLIP
                  </span>
                </button>
              </div>

              {/* Main Vertical Interior Layout */}
              <div className="relative z-10 flex min-h-0 flex-1 flex-col justify-between px-4 pt-2 pb-[max(16px,env(safe-area-inset-bottom))]">
                {/* HEADER STRIP: Micro-Engineered Brand (Left) | SYS + Slide Power Switch (Right) */}
                <div className="flex shrink-0 items-center justify-between gap-2 px-1">
                  <div className="flex flex-col leading-none">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="inline-block h-[8px] w-[11px] rounded-[1px]"
                        style={{
                          backgroundColor: theme.textColor,
                          clipPath:
                            'polygon(0% 15%, 100% 15%, 82% 55%, 68% 55%, 82% 100%, 18% 100%, 32% 55%, 18% 55%)',
                        }}
                      />
                      <span
                        className="text-[13.5px] font-black tracking-[0.18em] uppercase"
                        style={{
                          color: theme.textColor,
                          textShadow: `0 1px 0 ${theme.textShadow}`,
                        }}
                      >
                        POCKET-01
                      </span>
                    </div>
                    <span
                      className="mt-[3px] text-[7px] font-bold tracking-[0.2em] uppercase opacity-72"
                      style={{
                        color: theme.textColor,
                        textShadow: `0 1px 0 ${theme.textShadow}`,
                      }}
                    >
                      ANVIL &amp; ALTAR // 2-BIT
                    </span>
                  </div>

                  {/* Right Controls: SYS + Heavy Mechanical Slide Power Switch */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onOpenSys}
                      aria-label="Open System Menu"
                      className={`flex h-[25px] cursor-pointer touch-none items-center gap-1.5 rounded-[5px] border px-2.5 transition-all focus:outline-none ${
                        sysOpen
                          ? 'translate-y-[1px] border-amber-400/50 bg-[#181A1F] shadow-[inset_0_2px_5px_rgba(0,0,0,0.92)]'
                          : 'border-black/80 bg-gradient-to-b from-[#3C4049] to-[#21242B] shadow-[0_2px_5px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110'
                      }`}
                    >
                      <span
                        className={`h-[4px] w-[4px] rounded-full ${
                          sysOpen
                            ? 'bg-amber-400 shadow-[0_0_5px_rgba(251,191,36,0.95)]'
                            : 'bg-white/40'
                        }`}
                      />
                      <span className="text-[8px] font-extrabold tracking-[0.16em] text-[#E6E9EF] uppercase">
                        SYS
                      </span>
                    </button>

                    <div className="flex items-center gap-1">
                      <span
                        className="text-[6.5px] font-extrabold tracking-[0.12em] uppercase opacity-65"
                        style={{ color: theme.textColor }}
                      >
                        OFF
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.currentTarget.blur();
                          onTogglePower();
                        }}
                        role="switch"
                        aria-checked={powerOn}
                        aria-label="Console Power Switch"
                        className="relative flex h-[23px] w-[44px] cursor-pointer touch-none items-center rounded-full border border-black/85 p-[2px] shadow-[inset_0_3px_6px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-150 focus:outline-none"
                        style={{
                          background: powerOn
                            ? 'linear-gradient(90deg, #E65D14 0%, #FF7F24 58%, #181A1E 66%)'
                            : '#16181C',
                        }}
                      >
                        <span
                          className={`relative z-10 flex h-[17px] w-[21px] items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#4A4F5A] to-[#1E2128] shadow-[0_2px_4px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.3)] transition-transform duration-150 ${
                            powerOn ? 'translate-x-[17px]' : 'translate-x-0'
                          }`}
                        >
                          <span className="flex gap-[2px]">
                            <span className="h-[8px] w-[1px] bg-white/35" />
                            <span className="h-[8px] w-[1px] bg-white/35" />
                            <span className="h-[8px] w-[1px] bg-white/35" />
                          </span>
                        </span>
                      </button>
                      <span
                        className="text-[6.5px] font-extrabold tracking-[0.12em] uppercase"
                        style={{
                          color: powerOn ? '#FF8A2B' : theme.textColor,
                          opacity: powerOn ? 1 : 0.65,
                        }}
                      >
                        ON
                      </span>
                    </div>
                  </div>
                </div>

                {/* THICK STEPPED DARK-GRAPHITE PROTECTIVE LENS BEZEL (Playdate tight radius + integrated left PWR LED) */}
                <div className="my-2 flex min-h-0 flex-1 items-center justify-center">
                  <div
                    className="bezel-stepped-outer relative flex max-h-full w-full items-center rounded-[12px] rounded-br-[22px] border-2 border-[#0D0F11] bg-gradient-to-b from-[#25292E] via-[#1A1D21] to-[#131518] py-2.5 pr-3 pl-2"
                    style={{
                      maxWidth: 'min(100%, calc((100dvh - 335px) * 1.56))',
                    }}
                  >
                    {/* Integrated Recessed PWR LED inside Left Bezel */}
                    <div className="mr-2 flex shrink-0 flex-col items-center justify-center gap-1.5 self-stretch">
                      <div className="flex h-[17px] w-[17px] items-center justify-center rounded-full bg-black/85 shadow-[inset_0_2px_4px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.08)]">
                        <span
                          className="block h-[8.5px] w-[8.5px] rounded-full border border-black/75 transition-all duration-200"
                          style={{
                            backgroundColor: pwrLedActive ? theme.ledColor : '#27292D',
                            boxShadow: pwrLedActive
                              ? `0 0 10px 2.5px ${theme.ledGlow}, inset 0 1.5px 2px rgba(255,255,255,0.8)`
                              : 'inset 0 2px 3px rgba(0,0,0,0.92)',
                          }}
                        />
                      </div>
                      <span className="text-[6px] font-black tracking-[0.15em] text-white/45 uppercase">
                        PWR
                      </span>
                      <span className="flex flex-col items-center gap-[2px] opacity-30">
                        <span className="h-[1px] w-[5px] rounded-full bg-white/70" />
                        <span className="h-[1px] w-[8px] rounded-full bg-white/50" />
                        <span className="h-[1px] w-[4px] rounded-full bg-white/35" />
                      </span>
                    </div>

                    {/* Inner Recessed 2-Bit Glass Screen Well */}
                    <div className="bezel-stepped-inner relative flex-1 overflow-hidden rounded-[7px] border border-black bg-[#101214] p-[3.5px]">
                        <div
                          className="relative aspect-[3/2] w-full overflow-hidden rounded-[4px] border border-black"
                          style={{
                            backgroundColor: pwrLedActive
                              ? theme.colors[0]
                              : theme.isDarkEmissive
                                ? '#15171A'
                                : '#353C2E',
                          }}
                        >
                          <canvas
                            ref={canvasRef}
                            width={SCREEN_WIDTH * 2}
                            height={SCREEN_HEIGHT * 2}
                            onPointerDown={handleCanvasPointerDown}
                            style={{ filter: contrastFilter }}
                            className={`pixel-canvas block h-full w-full ${
                              phase === 'powering-off'
                                ? 'animate-lcd-poweroff'
                                : powerOn
                                  ? 'opacity-100 transition-opacity duration-150'
                                  : 'opacity-0'
                            }`}
                          />

                          {/* Authentic unlit matte LCD glass tint when powered off */}
                          {!powerOn && phase === 'off' && (
                            <div
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0"
                              style={{
                                background:
                                  'radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.04) 0%, rgba(0,0,0,0.22) 100%)',
                              }}
                            />
                          )}

                          <div
                            className={`pointer-events-none absolute inset-0 ${SCREEN_OVERLAY_CLASS[theme.screenTypeId]}`}
                          />
                          <div className="lens-glass-sheen pointer-events-none absolute inset-0" />
                        </div>
                    </div>
                  </div>
                </div>

              {/* LOWER CONTROL DECK — +20% OVERSIZED UNIFIED D-PAD, ETCHED A/B, PILLS & CIRCULAR SPEAKER */}
              <div className="mt-1 flex shrink-0 flex-col gap-3">
                {/* Primary Thumb Row */}
                <div className="flex items-center justify-between px-0.5">
                  {/* LEFT: +20% Enlarged Unified D-Pad Touch Zone (+14px Invisible Outer Touch Padding, 100% 2D Feedback) */}
                  <div
                    ref={dpadZoneRef}
                    role="group"
                    aria-label="Directional Pad"
                    onPointerDown={handleDpadPointerDown}
                    onPointerMove={handleDpadPointerMove}
                    onPointerUp={handleDpadPointerEnd}
                    onPointerCancel={handleDpadPointerEnd}
                    className="relative -m-[14px] flex h-[200px] w-[200px] cursor-pointer touch-none select-none items-center justify-center p-[14px]"
                  >
                    {/* Visual Cross Housing Well (172x172px — ~20% larger than previous 146px) */}
                    <div className="pointer-events-none relative flex h-[172px] w-[172px] items-center justify-center">
                      <div className="absolute top-0 left-1/2 h-[172px] w-[62px] -translate-x-1/2 rounded-[10px] bg-black/62 shadow-[inset_0_3px_7px_rgba(0,0,0,0.95),0_1.5px_0_rgba(255,255,255,0.18)]" />
                      <div className="absolute top-1/2 left-0 h-[62px] w-[172px] -translate-y-1/2 rounded-[10px] bg-black/62 shadow-[inset_0_3px_7px_rgba(0,0,0,0.95),0_1.5px_0_rgba(255,255,255,0.18)]" />

                      {/* Pure 2D Cross Body (Zero 3D rotateX/rotateY -> Zero iOS Ghosting!) */}
                      <div
                        className="relative h-[160px] w-[160px] transition-transform duration-50"
                        style={dpad2DStyle()}
                      >
                        {/* Vertical Cross Arm */}
                        <div
                          className="absolute top-[1px] left-1/2 h-[158px] w-[54px] -translate-x-1/2 rounded-[7px] border"
                          style={{
                            backgroundColor: theme.dpadBg,
                            backgroundImage:
                              'linear-gradient(180deg, rgba(255,255,255,0.13) 0%, transparent 25%, rgba(0,0,0,0.36) 100%)',
                            borderColor: theme.dpadBorder,
                            boxShadow: verticalArmShadow,
                          }}
                        />
                        {/* Horizontal Cross Arm */}
                        <div
                          className="absolute top-1/2 left-[1px] h-[54px] w-[158px] -translate-y-1/2 rounded-[7px] border"
                          style={{
                            backgroundColor: theme.dpadBg,
                            backgroundImage:
                              'linear-gradient(180deg, rgba(255,255,255,0.13) 0%, transparent 40%, rgba(0,0,0,0.36) 100%)',
                            borderColor: theme.dpadBorder,
                            boxShadow: horizontalArmShadow,
                          }}
                        />
                        {/* Seamless Center Fill */}
                        <div
                          className="absolute top-1/2 left-1/2 h-[52px] w-[52px] -translate-x-1/2 -translate-y-1/2"
                          style={{ backgroundColor: theme.dpadBg }}
                        />
                        {/* Deep Concave Center Thumb Dimple */}
                        <div
                          className="absolute top-1/2 left-1/2 h-[34px] w-[34px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                          style={{
                            background:
                              'radial-gradient(circle at 64% 68%, rgba(255,255,255,0.14), rgba(0,0,0,0.78))',
                            boxShadow:
                              'inset 0 3px 6px rgba(0,0,0,0.92), 0 1px 0 rgba(255,255,255,0.1)',
                          }}
                        />

                        {/* Up Arm Ridges + Highlighted Directional Pip */}
                        <div className="absolute top-[10px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[4px]">
                          <span
                            className="h-[3px] w-[12px] rounded-full transition-colors duration-50"
                            style={{
                              backgroundColor: pressedButtons.up
                                ? theme.ledColor
                                : 'rgba(255,255,255,0.22)',
                              boxShadow: pressedButtons.up ? `0 0 6px ${theme.ledGlow}` : 'none',
                            }}
                          />
                          <span className="h-[2px] w-[22px] rounded-full bg-white/24" />
                          <span className="h-[2px] w-[22px] rounded-full bg-white/18" />
                          <span
                            className={`mt-[1px] text-[8px] leading-none transition-colors ${
                              pressedButtons.up ? 'text-white' : 'text-white/45'
                            }`}
                          >
                            ▲
                          </span>
                        </div>

                        {/* Down Arm Ridges + Highlighted Directional Pip */}
                        <div className="absolute bottom-[10px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[4px]">
                          <span
                            className={`mb-[1px] text-[8px] leading-none transition-colors ${
                              pressedButtons.down ? 'text-white' : 'text-white/45'
                            }`}
                          >
                            ▼
                          </span>
                          <span className="h-[2px] w-[22px] rounded-full bg-white/18" />
                          <span className="h-[2px] w-[22px] rounded-full bg-white/24" />
                          <span
                            className="h-[3px] w-[12px] rounded-full transition-colors duration-50"
                            style={{
                              backgroundColor: pressedButtons.down
                                ? theme.ledColor
                                : 'rgba(255,255,255,0.22)',
                              boxShadow: pressedButtons.down ? `0 0 6px ${theme.ledGlow}` : 'none',
                            }}
                          />
                        </div>

                        {/* Left Arm Ridges + Highlighted Directional Pip */}
                        <div className="absolute top-1/2 left-[10px] flex -translate-y-1/2 items-center gap-[4px]">
                          <span
                            className="h-[12px] w-[3px] rounded-full transition-colors duration-50"
                            style={{
                              backgroundColor: pressedButtons.left
                                ? theme.ledColor
                                : 'rgba(255,255,255,0.22)',
                              boxShadow: pressedButtons.left ? `0 0 6px ${theme.ledGlow}` : 'none',
                            }}
                          />
                          <span className="h-[22px] w-[2px] rounded-full bg-white/24" />
                          <span className="h-[22px] w-[2px] rounded-full bg-white/18" />
                          <span
                            className={`ml-[1px] text-[8px] leading-none transition-colors ${
                              pressedButtons.left ? 'text-white' : 'text-white/45'
                            }`}
                          >
                            ◄
                          </span>
                        </div>

                        {/* Right Arm Ridges + Highlighted Directional Pip */}
                        <div className="absolute top-1/2 right-[10px] flex -translate-y-1/2 items-center gap-[4px]">
                          <span
                            className={`mr-[1px] text-[8px] leading-none transition-colors ${
                              pressedButtons.right ? 'text-white' : 'text-white/45'
                            }`}
                          >
                            ►
                          </span>
                          <span className="h-[22px] w-[2px] rounded-full bg-white/18" />
                          <span className="h-[22px] w-[2px] rounded-full bg-white/24" />
                          <span
                            className="h-[12px] w-[3px] rounded-full transition-colors duration-50"
                            style={{
                              backgroundColor: pressedButtons.right
                                ? theme.ledColor
                                : 'rgba(255,255,255,0.22)',
                              boxShadow: pressedButtons.right ? `0 0 6px ${theme.ledGlow}` : 'none',
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* RIGHT: Oversized Offset B & A Buttons with Permanent Hardware-Etched Labels Only */}
                  <div className="relative flex h-[156px] w-[170px] items-center justify-center">
                    {/* B Button (Lower-Left) */}
                    <div className="absolute bottom-[4px] left-[2px] flex flex-col items-center">
                      <div
                        className={`button-socket rounded-full bg-black/80 p-[5px] ${
                          pressedButtons.b ? 'button-socket-pressed' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-label="B Button"
                          {...bindButtonPointer('b')}
                          className={`tactile-ab-btn flex h-[64px] w-[64px] cursor-pointer touch-none select-none items-center justify-center rounded-full border border-black/65 focus:outline-none ${
                            pressedButtons.b ? 'tactile-ab-btn-pressed' : ''
                          }`}
                          style={{
                            background: `radial-gradient(circle at 36% 26%, rgba(255,255,255,0.34), rgba(255,255,255,0.04) 44%, rgba(0,0,0,0.34) 100%), ${theme.btnBBg}`,
                          }}
                        >
                          <span
                            className="flex h-[46px] w-[46px] items-center justify-center rounded-full text-[16px] font-black tracking-wider opacity-90"
                            style={{
                              color: theme.btnBText,
                              background:
                                'radial-gradient(circle at 62% 65%, rgba(255,255,255,0.1), rgba(0,0,0,0.22))',
                              textShadow: '0 1px 1px rgba(0,0,0,0.75)',
                            }}
                          >
                            B
                          </span>
                        </button>
                      </div>
                      <span
                        className="mt-1.5 text-[9.5px] font-black tracking-[0.18em] uppercase opacity-75"
                        style={{
                          color: theme.textColor,
                          textShadow: `0 1px 0 ${theme.textShadow}`,
                        }}
                      >
                        B
                      </span>
                    </div>

                    {/* A Button (Upper-Right) */}
                    <div className="absolute top-[4px] right-[2px] flex flex-col items-center">
                      <div
                        className={`button-socket rounded-full bg-black/80 p-[5px] ${
                          pressedButtons.a ? 'button-socket-pressed' : ''
                        }`}
                      >
                        <button
                          type="button"
                          aria-label="A Button"
                          {...bindButtonPointer('a')}
                          className={`tactile-ab-btn flex h-[64px] w-[64px] cursor-pointer touch-none select-none items-center justify-center rounded-full border border-black/65 focus:outline-none ${
                            pressedButtons.a ? 'tactile-ab-btn-pressed' : ''
                          }`}
                          style={{
                            background: `radial-gradient(circle at 36% 26%, rgba(255,255,255,0.36), rgba(255,255,255,0.05) 44%, rgba(0,0,0,0.34) 100%), ${theme.btnABg}`,
                          }}
                        >
                          <span
                            className="flex h-[46px] w-[46px] items-center justify-center rounded-full text-[16px] font-black tracking-wider opacity-95"
                            style={{
                              color: theme.btnAText,
                              background:
                                'radial-gradient(circle at 62% 65%, rgba(255,255,255,0.12), rgba(0,0,0,0.2))',
                              textShadow: '0 1px 1px rgba(0,0,0,0.7)',
                            }}
                          >
                            A
                          </span>
                        </button>
                      </div>
                      <span
                        className="mt-1.5 text-[9.5px] font-black tracking-[0.18em] uppercase opacity-75"
                        style={{
                          color: theme.textColor,
                          textShadow: `0 1px 0 ${theme.textShadow}`,
                        }}
                      >
                        A
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom Row: Angled Matte-Silicone SELECT / START Pills + Circular Micro-Drilled Speaker Matrix */}
                <div className="relative flex items-end justify-between px-2 pt-1">
                  <div className="w-[46px]" />

                  <div className="flex items-center gap-6 pb-1">
                    {(
                      [
                        ['select', 'SELECT'],
                        ['start', 'START'],
                      ] as const
                    ).map(([btn, label]) => (
                      <div key={btn} className="flex -rotate-[22deg] flex-col items-center gap-1.5">
                        <div className="rounded-full bg-black/58 p-[3px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.92),0_1px_0_rgba(255,255,255,0.18)]">
                          <button
                            type="button"
                            aria-label={`${label} Button`}
                            {...bindButtonPointer(btn)}
                            className={`silicone-pill block h-[16px] w-[46px] cursor-pointer touch-none select-none rounded-full border border-black/75 focus:outline-none ${
                              pressedButtons[btn] ? 'silicone-pill-pressed' : ''
                            }`}
                            style={{ backgroundColor: theme.pillBg }}
                          />
                        </div>
                        <span
                          className="text-[7px] font-extrabold tracking-[0.18em] uppercase"
                          style={{
                            color: theme.pillText,
                            textShadow: `0 1px 0 ${theme.textShadow}`,
                          }}
                        >
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Precision-Drilled Circular Micro-Perforation Speaker Matrix */}
                  <div
                    aria-hidden="true"
                    className="flex h-[54px] w-[54px] items-center justify-center rounded-full bg-black/10 p-0.5 shadow-[inset_0_2px_5px_rgba(0,0,0,0.35),0_1px_0_rgba(255,255,255,0.14)]"
                  >
                    <svg viewBox="0 0 56 56" className="h-full w-full">
                      {SPEAKER_DOTS.map((d, i) => (
                        <g key={i}>
                          <circle
                            cx={d.cx + 0.35}
                            cy={d.cy + 0.45}
                            r={d.r}
                            fill="rgba(255,255,255,0.15)"
                          />
                          <circle cx={d.cx} cy={d.cy} r={d.r} fill={theme.speakerBg} />
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>
              </div>
            </div>
            </div>

            {/* SIGNATURE HARDWARE MECHANISM: Right-Edge Precision-Machined Knurled Jog Wheel */}
            <KnurledJogWheel
              side="right"
              knurlOffset={knurlOffset}
              onKnurlScroll={handleKnurlScroll}
              onJogTick={onJogTick}
              onJogPress={onJogPress}
              onJogPressStart={onJogPressStart}
              onJogPressEnd={onJogPressEnd}
              className="absolute top-[57%] -right-[10px] z-50 -translate-y-1/2"
            />
          </div>

          {/* ============================================================
              BACK FACE — PRECISION-MOLDED REAR BACKPLATE + DOCKED ROM CASE
             ============================================================ */}
          <div
            aria-hidden={!flipped}
            className={`absolute inset-0 flex h-full w-full flex-col overflow-visible bg-[#0D0F12] sm:rounded-[14px] ${backFaceVisibility}`}
          >
            {/* Mirrored Left-Edge Knurled Jog Wheel for 3D Flip Physical Consistency */}
            <KnurledJogWheel
              side="left"
              knurlOffset={knurlOffset}
              onKnurlScroll={handleKnurlScroll}
              onJogTick={onJogTick}
              onJogPress={onJogPress}
              onJogPressStart={onJogPressStart}
              onJogPressEnd={onJogPressEnd}
              className="absolute top-[57%] -left-[10px] z-30 -translate-y-1/2"
            />

            {/* UPPER REAR BACKPLATE: Molded Hardware Shell with Widened Top-Load Channel & Recessed Battery/Service Bay */}
            <div
              className="pocket-machined-shell relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-b-[16px] border-b-2 border-black/85 sm:rounded-t-[14px] sm:border-x sm:border-t"
              style={chassisStyle}
            >
              <ChassisSurfaceOverlays theme={theme} />

              {/* Four Precision Machined Corner Hex Bolts */}
              <HexBoltWell className="absolute top-2.5 left-2.5 z-20" />
              <HexBoltWell className="absolute top-2.5 right-2.5 z-20" />
              <HexBoltWell className="absolute bottom-2.5 left-2.5 z-20" />
              <HexBoltWell className="absolute right-2.5 bottom-2.5 z-20" />

              {/* TOP SECTION: Widened Open-Top Recessed Cartridge Channel + Integrated Upper-Bezel ↻ FRONT Pill */}
              <div
                className="relative z-10 flex w-full flex-col items-center px-4"
                style={{ paddingTop: 'env(safe-area-inset-top)' }}
              >
                {/* Upper Bezel Control Strip flanking the widened top channel */}
                <div className="flex w-full items-start justify-between">
                  {/* Left upper bezel recessed spec mark */}
                  <div className="pt-6 pl-2 leading-tight">
                    <div
                      className="text-[8.5px] font-black tracking-[0.18em] uppercase"
                      style={{
                        color: theme.textColor,
                        textShadow: `0 1px 0 ${theme.textShadow}`,
                      }}
                    >
                      CART BAY
                    </div>
                    <div
                      className="mt-0.5 text-[6.5px] font-bold tracking-[0.15em] uppercase opacity-65"
                      style={{ color: theme.textColor }}
                    >
                      32-PIN BUS
                    </div>
                  </div>

                  {/* WIDENED OPEN-TOP RECESSED CARTRIDGE CHANNEL (Flush at VERY TOP EDGE with Finger-Scoop Notch) */}
                  <div
                    className="relative flex w-[236px] flex-col items-center rounded-b-[14px] border-x-2 border-b-2 border-black/90 px-2.5 pt-0 pb-2.5 shadow-[inset_0_10px_24px_rgba(0,0,0,0.95),0_2px_0_rgba(255,255,255,0.16)]"
                    style={{ backgroundColor: theme.slotBg }}
                  >
                    {/* Machined Left & Right Vertical Guide Rails */}
                    <span className="pointer-events-none absolute top-0 bottom-3 left-[4px] w-[3.5px] rounded-b-full bg-white/10 shadow-[inset_0_0_2px_rgba(0,0,0,0.8)]" />
                    <span className="pointer-events-none absolute top-0 right-[4px] bottom-3 w-[3.5px] rounded-b-full bg-white/10 shadow-[inset_0_0_2px_rgba(0,0,0,0.8)]" />

                    {/* Bevelled Finger-Scoop Thumb Notch at Top Entry Lip */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute -top-[1px] left-1/2 z-20 h-[9px] w-[54px] -translate-x-1/2 rounded-b-full border-x border-b border-white/14 bg-black/75 shadow-[inset_0_2px_4px_rgba(0,0,0,0.95)]"
                    />

                    {/* Inner Open-Top Bay Cavity */}
                    <div className="relative flex h-[170px] w-full flex-col items-center justify-end overflow-visible rounded-b-[9px] border-x border-b border-white/8 bg-[#0B0C0F] px-2 pt-2 pb-2 shadow-[inset_0_8px_16px_rgba(0,0,0,0.96)]">
                      {/* Metallic Gold-Plated 32-Pin Bus Contacts */}
                      <div className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-col items-center gap-1">
                        <span className="text-[6.5px] font-bold tracking-[0.18em] text-amber-300/55 uppercase">
                          GOLD 32-PIN EDGE BUS
                        </span>
                        <div className="brass-pins h-[18px] w-full rounded-[3px] border border-black opacity-95 shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]" />
                      </div>

                      {/* Seated Physical Cartridge (Drag Upward or Tap Eject) */}
                      {activeCartridge ? (
                        <div
                          key={`${activeCartridge.id}-${cartAnim}`}
                          onPointerDown={handleRearCartPointerDown}
                          onPointerMove={handleRearCartPointerMove}
                          onPointerUp={handleRearCartPointerEnd}
                          onPointerCancel={handleRearCartPointerEnd}
                          style={{
                            transform:
                              pullOffsetY !== 0 ? `translateY(${pullOffsetY}px)` : undefined,
                            transition: isPullingRef.current ? 'none' : 'transform 180ms ease-out',
                          }}
                          className={`relative z-10 flex h-full w-full cursor-grab touch-none select-none flex-col justify-between rounded-b-[8px] border-x border-b border-white/15 p-2 active:cursor-grabbing ${rearCartAnimClass}`}
                        >
                          <div
                            className="pointer-events-none absolute inset-0 rounded-b-[8px]"
                            style={{
                              backgroundColor: activeCartridge.shellColor ?? '#2A2D33',
                              boxShadow:
                                '0 10px 24px rgba(0,0,0,0.78), inset 0 2px 1px rgba(255,255,255,0.2)',
                            }}
                          />

                          {/* Top Cartridge Ribs + Drag Cue */}
                          <div className="cartridge-ribs relative z-10 flex h-[18px] w-full items-center justify-between rounded-[3px] border border-white/10 px-2">
                            <span className="text-[7.5px] font-black tracking-[0.14em] text-white/85">
                              {activeCartridge.code}
                            </span>
                            <span className="text-[7px] font-bold tracking-[0.12em] text-amber-300">
                              {pullOffsetY < -24 ? '▲ RELEASE!' : '▲ PULL UP'}
                            </span>
                          </div>

                          {/* Recessed 2-Bit Sticker Label */}
                          <div className="relative z-10 my-1 flex items-center justify-center rounded-[5px] bg-black/60 p-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.9)]">
                            <MiniLabelCanvas
                              cartridge={activeCartridge}
                              palette={theme.colors}
                              className="aspect-[120/76] max-h-[92px] w-full"
                            />
                          </div>

                          {/* Bottom Eject Action */}
                          <div className="relative z-10 flex items-center justify-between gap-1">
                            <span className="truncate text-[7.5px] font-extrabold tracking-[0.12em] text-white/75 uppercase">
                              {activeCartridge.title}
                            </span>
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={onPullOutCartridge}
                              className="shrink-0 cursor-pointer rounded border border-rose-400/45 bg-rose-500/20 px-2 py-0.5 text-[7px] font-extrabold tracking-[0.14em] text-rose-200 uppercase hover:bg-rose-500/35"
                            >
                              ▲ EJECT
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="relative z-10 mb-9 flex flex-col items-center text-center">
                          <span className="text-[9.5px] font-extrabold tracking-[0.18em] text-white/65 uppercase">
                            SLOT EMPTY
                          </span>
                          <span className="mt-1 text-[7px] tracking-[0.12em] text-white/40 uppercase">
                            SELECT ROM BELOW TO LOAD
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Upper Bezel: Clean Recessed ↻ FRONT Hardware Pill (Does Not Crowd Slot) */}
                  <div className="pt-6 pr-1">
                    <button
                      type="button"
                      onClick={() => onFlipDevice(false)}
                      aria-label="Flip console back to front screen"
                      className="flex h-[26px] cursor-pointer touch-none items-center rounded-full border border-black/85 bg-gradient-to-b from-[#3A3E47] to-[#1D2026] px-2.5 text-[8px] font-extrabold tracking-[0.14em] text-amber-300 uppercase shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_2px_6px_rgba(0,0,0,0.55)] hover:brightness-110 focus:outline-none"
                    >
                      ↻ FRONT
                    </button>
                  </div>
                </div>
              </div>

              {/* MIDDLE SECTION: Properly Proportioned Vertically Recessed Battery / Service Bay Panel */}
              <div className="relative z-10 mx-auto my-2 flex min-h-0 w-full flex-1 flex-col justify-center px-6 pb-3">
                <div className="relative flex h-full max-h-[210px] w-full flex-col justify-between rounded-[12px] border border-black/45 bg-black/14 p-3.5 shadow-[inset_0_3px_8px_rgba(0,0,0,0.42),0_1.5px_0_rgba(255,255,255,0.16)]">
                  {/* Top Recessed Battery Door Sliding Thumb-Latch */}
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="text-[6.5px] font-black tracking-[0.16em] uppercase opacity-60"
                        style={{ color: theme.textColor }}
                      >
                        ▼ PRESS &amp; SLIDE
                      </span>
                    </div>
                    <div className="battery-latch-ridges h-[14px] w-[72px] rounded-[4px] border border-black/55 bg-black/22 shadow-[inset_0_2px_4px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.16)]" />
                  </div>

                  {/* Molded Center Battery Cell Relief & Service Seam */}
                  <div className="my-2 flex flex-1 flex-col items-center justify-center rounded-[8px] border border-black/28 bg-black/8 px-3 py-2 text-center shadow-[inset_0_1px_3px_rgba(0,0,0,0.28)]">
                    <div
                      className="text-[10px] font-black tracking-[0.22em] uppercase opacity-85"
                      style={{
                        color: theme.textColor,
                        textShadow: `0 1px 0 ${theme.textShadow}`,
                      }}
                    >
                      ANVIL &amp; ALTAR LABS
                    </div>
                    <div
                      className="mt-1 text-[7.5px] font-extrabold tracking-[0.16em] uppercase opacity-72"
                      style={{ color: theme.textColor }}
                    >
                      MODEL POCKET-01 // REV 1.4
                    </div>
                    <div
                      className="mt-1.5 text-[6.5px] font-bold tracking-[0.15em] uppercase opacity-60"
                      style={{ color: theme.textColor }}
                    >
                      2-BIT DOT-MATRIX CARTRIDGE SYSTEM
                    </div>
                    <div
                      className="mt-0.5 text-[6.5px] font-bold tracking-[0.15em] uppercase opacity-55"
                      style={{ color: theme.textColor }}
                    >
                      BATTERY BAY: 2× AA (LR6) • DC 3.0V ⎓ 0.4W
                    </div>
                  </div>

                  {/* Laser-Etched Regulatory & Serial Markings Strip */}
                  <div className="flex items-center justify-between border-t border-black/25 pt-2 text-[6.5px] font-extrabold tracking-[0.14em] uppercase opacity-65">
                    <span style={{ color: theme.textColor }}>S/N AA-P01-0089</span>
                    <div className="flex items-center gap-2" style={{ color: theme.textColor }}>
                      <span className="rounded-[2px] border border-current px-1 py-[0.5px] text-[6px]">
                        CE
                      </span>
                      <span className="rounded-[2px] border border-current px-1 py-[0.5px] text-[6px]">
                        2-BIT
                      </span>
                      <span>ARCHIVE VERIFIED</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* BOTTOM SECTION: Distinct Docked Dark ROM Cartridge Case Tray */}
            <div className="relative z-10 shrink-0 bg-[#0D0F12] px-3 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))]">
              <div className="w-full rounded-[12px] border border-white/10 bg-[#15181E] p-2.5 shadow-[inset_0_3px_10px_rgba(0,0,0,0.75)]">
                <div className="mb-2 flex items-center justify-between px-0.5">
                  <span className="text-[7.5px] font-extrabold tracking-[0.18em] text-amber-300/90 uppercase">
                    CARTRIDGE CASE // TAP TO LOAD
                  </span>
                  <span className="text-[7px] font-bold tracking-[0.14em] text-white/45 uppercase">
                    {cartridges.length} ROMS
                  </span>
                </div>

                <div className="grid grid-cols-3 items-start gap-2">
                  {cartridges.map((cart) => {
                    const isSlotted = cart.id === activeCartridge?.id;
                    return (
                      <button
                        key={cart.id}
                        type="button"
                        onClick={() => onSelectCartridge(cart.id)}
                        className={`group flex cursor-pointer touch-none flex-col gap-1.5 rounded-[9px] border p-1.5 text-left transition-all hover:-translate-y-[2px] focus:outline-none ${
                          isSlotted
                            ? 'border-amber-400/80 bg-[#252932] shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                            : 'border-white/12 bg-[#1D2027] hover:border-white/35'
                        }`}
                      >
                        <div
                          className="cartridge-ribs flex h-[11px] w-full items-center justify-between rounded-[3px] px-1.5"
                          style={{ backgroundColor: cart.shellColor ?? '#2E3138' }}
                        >
                          <span className="text-[6.5px] font-bold tracking-[0.12em] text-white/85">
                            {cart.code}
                          </span>
                          {isSlotted && (
                            <span className="h-[5px] w-[5px] rounded-full bg-amber-400" />
                          )}
                        </div>

                        <div className="rounded-[4px] bg-black/65 p-0.5">
                          <MiniLabelCanvas
                            cartridge={cart}
                            palette={theme.colors}
                            className="aspect-[120/76] w-full"
                          />
                        </div>

                        <div>
                          <div className="truncate text-[8px] font-extrabold tracking-[0.07em] text-white uppercase">
                            {cart.title}
                          </div>
                          <div className="truncate text-[6.5px] font-semibold tracking-[0.05em] text-white/50 uppercase">
                            {cart.playable
                              ? 'MATCH-3 RPG'
                              : cart.subtitle.replace('COMING SOON // ', 'DEV • ')}
                          </div>
                          <div className="mt-1 rounded bg-white/8 py-0.5 text-center text-[7px] font-extrabold tracking-[0.14em] text-amber-300 uppercase group-hover:bg-amber-400 group-hover:text-black">
                            {isSlotted ? 'SEATED' : '▼ SLIDE IN'}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
