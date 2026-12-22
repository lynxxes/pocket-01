import React, { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ButtonName,
  Cartridge,
  ChassisTheme,
  ConsolePhase,
  Palette2Bit,
  ScreenDisplayTypeId,
  ScreenPalette,
} from '../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../engine/types';

interface PocketConsoleProps {
  chassis: ChassisTheme;
  palette: ScreenPalette;
  screenType: ScreenDisplayTypeId;
  powerOn: boolean;
  phase: ConsolePhase;
  cartridges: Cartridge[];
  activeCartridge: Cartridge | null;
  cartAnim: 'idle' | 'inserting' | 'ejecting';
  flipped: boolean;
  hasFlippedOnce: boolean;
  pressedButtons: Record<ButtonName, boolean>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onButtonChange: (btn: ButtonName, pressed: boolean, source?: 'touch' | 'key') => void;
  onCanvasTap: (x: number, y: number) => void;
  onTogglePower: () => void;
  onOpenSys: () => void;
  onFlipDevice: (toBack: boolean) => void;
  onSelectCartridge: (cartId: string) => void;
  onPullOutCartridge: () => void;
  onCartFrictionTick: () => void;
  sysOpen: boolean;
}

const TEXTURE_CLASS: Record<ChassisTheme['texture'], string> = {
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

// Concentric circular precision-drilled acoustic speaker grille coordinates (SVG 56x56)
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

const TorxScrewWell: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    aria-hidden="true"
    className={`screw-well pointer-events-none flex h-[15px] w-[15px] items-center justify-center rounded-full ${className}`}
  >
    <span className="screw-head-metal relative flex h-[9px] w-[9px] items-center justify-center rounded-full">
      {/* Recessed Torx / Phillips cross drive */}
      <span className="absolute h-[5px] w-[1.4px] rounded-full bg-black/85" />
      <span className="absolute h-[1.4px] w-[5px] rounded-full bg-black/85" />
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

const ChassisSurfaceOverlays: React.FC<{ chassis: ChassisTheme }> = ({ chassis }) => (
  <>
    <div className={`pointer-events-none absolute inset-0 ${TEXTURE_CLASS[chassis.texture]}`} />
    {chassis.texture === 'translucent-pcb' && (
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-50"
        viewBox="0 0 400 720"
        preserveAspectRatio="none"
        fill="none"
      >
        <g stroke={chassis.pcbTint ?? 'rgba(120,220,170,0.24)'} strokeWidth="1.5">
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
  chassis,
  palette,
  screenType,
  powerOn,
  phase,
  cartridges,
  activeCartridge,
  cartAnim,
  flipped,
  hasFlippedOnce,
  pressedButtons,
  canvasRef,
  onButtonChange,
  onCanvasTap,
  onTogglePower,
  onOpenSys,
  onFlipDevice,
  onSelectCartridge,
  onPullOutCartridge,
  onCartFrictionTick,
  sysOpen,
}) => {
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const activeDpadDirRef = useRef<'up' | 'down' | 'left' | 'right' | null>(null);
  const [dpadTracking, setDpadTracking] = useState(false);

  // Interactive upward drag-to-pull-out gesture on the top-loading rear cartridge channel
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

  const computeDpadDir = useCallback(
    (clientX: number, clientY: number): 'up' | 'down' | 'left' | 'right' | null => {
      const el = dpadRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist < rect.width * 0.1) return null;
      if (Math.abs(dx) > Math.abs(dy)) {
        return dx > 0 ? 'right' : 'left';
      }
      return dy > 0 ? 'down' : 'up';
    },
    [],
  );

  const handleDpadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDpadTracking(true);
    setDpadDirection(computeDpadDir(e.clientX, e.clientY));
  };

  const handleDpadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dpadTracking) return;
    e.preventDefault();
    setDpadDirection(computeDpadDir(e.clientX, e.clientY));
  };

  const handleDpadPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dpadTracking) return;
    e.preventDefault();
    setDpadTracking(false);
    setDpadDirection(null);
  };

  const bindButtonPointer = (btn: ButtonName) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      onButtonChange(btn, true, 'touch');
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      onButtonChange(btn, false, 'touch');
    },
    onPointerCancel: () => {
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

  // Top-loading rear cartridge drag-up handlers with plastic friction audio ticks
  const handleRearCartPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeCartridge) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pullStartYRef.current = e.clientY;
    lastFrictionStepRef.current = 0;
    isPullingRef.current = true;
    setPullOffsetY(0);
  };

  const handleRearCartPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPullingRef.current || pullStartYRef.current === null) return;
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

  // True 3D rocker-pivot tilt & dynamic shadow for the oversized D-Pad
  const dpadRockerStyle = (): React.CSSProperties => {
    if (pressedButtons.up) {
      return {
        transform: 'perspective(220px) rotateX(14deg) translateY(1px)',
        filter: 'drop-shadow(0 8px 6px rgba(0,0,0,0.58))',
      };
    }
    if (pressedButtons.down) {
      return {
        transform: 'perspective(220px) rotateX(-14deg) translateY(1.5px)',
        filter: 'drop-shadow(0 -3px 6px rgba(0,0,0,0.5))',
      };
    }
    if (pressedButtons.left) {
      return {
        transform: 'perspective(220px) rotateY(-14deg) translateY(1px)',
        filter: 'drop-shadow(7px 4px 6px rgba(0,0,0,0.56))',
      };
    }
    if (pressedButtons.right) {
      return {
        transform: 'perspective(220px) rotateY(14deg) translateY(1px)',
        filter: 'drop-shadow(-7px 4px 6px rgba(0,0,0,0.56))',
      };
    }
    return {
      transform: 'perspective(220px) rotateX(0deg) rotateY(0deg)',
      filter: 'drop-shadow(0 5px 8px rgba(0,0,0,0.5))',
    };
  };

  const chassisStyle: React.CSSProperties = {
    backgroundColor: chassis.bodyBg,
    backgroundImage: `linear-gradient(172deg, ${chassis.bodyGradientTop} 0%, ${chassis.bodyBg} 44%, ${chassis.bodyGradientBottom} 100%)`,
  };

  const flipClass = !hasFlippedOnce
    ? ''
    : flipped
      ? 'pocket-flip-to-back'
      : 'pocket-flip-to-front';

  const rearCartAnimClass =
    cartAnim === 'inserting'
      ? 'animate-rear-cart-insert'
      : cartAnim === 'ejecting'
        ? 'animate-rear-cart-eject'
        : '';

  const pwrLedActive = powerOn && phase !== 'off';

  return (
    <div className="pocket-flip-stage relative h-[100dvh] w-[100vw] overflow-hidden bg-[#0B0C0E]">
      <div className={`pocket-flip-card relative h-full w-full ${flipClass}`}>
        {/* ============================================================
            FRONT FACE — ORIGINAL POCKET-01 EDGE-TO-EDGE SILHOUETTE
           ============================================================ */}
        <div
          aria-hidden={flipped}
          className={`pocket-face pocket-fullbleed-edge absolute inset-0 flex h-full w-full flex-col overflow-hidden ${
            flipped ? 'pointer-events-none z-0' : 'pointer-events-auto z-20'
          }`}
          style={chassisStyle}
        >
          <ChassisSurfaceOverlays chassis={chassis} />

          {/* Molded Ergonomic Side Grip Rails (Lower-Left & Lower-Right Edges) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-[12%] left-0 z-10 flex h-[34%] w-[10px] flex-col justify-center rounded-r-[7px] border-y border-r border-black/35 bg-black/14 shadow-[inset_-2px_0_4px_rgba(0,0,0,0.45),1px_0_0_rgba(255,255,255,0.14)]"
          >
            <div className="grip-rail-ridges mx-auto h-[84%] w-[6px] rounded-full opacity-90" />
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-[12%] z-10 flex h-[34%] w-[10px] flex-col justify-center rounded-l-[7px] border-y border-l border-black/35 bg-black/14 shadow-[inset_2px_0_4px_rgba(0,0,0,0.45),-1px_0_0_rgba(255,255,255,0.14)]"
          >
            <div className="grip-rail-ridges mx-auto h-[84%] w-[6px] rounded-full opacity-90" />
          </div>

          {/* TOP EDGE — Integrated Protruding Cartridge Lip & Sole Flip Trigger (↻ FLIP) */}
          <div
            className="relative z-20 flex w-full justify-center"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            <button
              type="button"
              onClick={() => onFlipDevice(true)}
              aria-label="Flip console to rear cartridge bay"
              className="group flex h-[24px] w-[76%] max-w-[356px] cursor-pointer items-center justify-between rounded-b-[11px] border-x border-b border-black/80 px-3 shadow-[inset_0_3px_7px_rgba(0,0,0,0.88),0_1.5px_0_rgba(255,255,255,0.18)] transition-all hover:brightness-110 focus:outline-none"
              style={{ backgroundColor: activeCartridge?.shellColor ?? chassis.slotBg }}
            >
              <span className="cartridge-ribs h-[10px] w-8 rounded-sm opacity-80" />
              <span className="truncate px-2 text-[8.5px] font-extrabold tracking-[0.16em] text-[#E8ECF2]/92 uppercase">
                {activeCartridge
                  ? `${activeCartridge.code} // ${activeCartridge.title}`
                  : 'EMPTY BAY // LOAD CART'}
              </span>
              <span className="shrink-0 rounded bg-black/45 px-1.5 py-[1px] text-[8px] font-black tracking-[0.14em] text-amber-300 group-hover:bg-amber-400 group-hover:text-black">
                ↻ FLIP
              </span>
            </button>
          </div>

          {/* Main Full-Bleed Interior Stack (Zero Middle Status Bar — Maximum Screen + Oversized Controls) */}
          <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[540px] flex-1 flex-col justify-between px-4 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-7 sm:pt-3 sm:pb-5">
            {/* HEADER STRIP: Brand (Left) | SYS Button + Mechanical Power Switch (Right) */}
            <div className="flex shrink-0 items-center justify-between gap-2">
              <div className="flex flex-col leading-none">
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-[8px] w-[11px] rounded-[1px]"
                    style={{
                      backgroundColor: chassis.textColor,
                      clipPath:
                        'polygon(0% 15%, 100% 15%, 82% 55%, 68% 55%, 82% 100%, 18% 100%, 32% 55%, 18% 55%)',
                    }}
                  />
                  <span
                    className="text-[14px] font-black tracking-[0.17em] uppercase sm:text-[15px]"
                    style={{
                      color: chassis.textColor,
                      textShadow: `0 1px 0 ${chassis.textShadow}`,
                    }}
                  >
                    POCKET-01
                  </span>
                </div>
                <span
                  className="mt-[3px] text-[7.5px] font-bold tracking-[0.19em] uppercase opacity-72"
                  style={{ color: chassis.textColor, textShadow: `0 1px 0 ${chassis.textShadow}` }}
                >
                  ANVIL &amp; ALTAR // 2-BIT
                </span>
              </div>

              {/* Right Header Controls: SYS + Heavy Mechanical Slide Power Switch */}
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onOpenSys}
                  aria-label="Open System Menu"
                  className={`flex h-[26px] cursor-pointer touch-none items-center gap-1.5 rounded-[7px] border px-2.5 transition-all focus:outline-none ${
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
                  <span className="text-[8.5px] font-extrabold tracking-[0.16em] text-[#E6E9EF] uppercase">
                    SYS
                  </span>
                </button>

                <div className="flex items-center gap-1.5">
                  <span
                    className="text-[7px] font-extrabold tracking-[0.12em] uppercase opacity-65"
                    style={{ color: chassis.textColor }}
                  >
                    OFF
                  </span>
                  <button
                    type="button"
                    onClick={onTogglePower}
                    role="switch"
                    aria-checked={powerOn}
                    aria-label="Console Power Switch"
                    className="relative flex h-[24px] w-[48px] cursor-pointer touch-none items-center rounded-full border border-black/85 p-[2px] shadow-[inset_0_3px_6px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-150 focus:outline-none"
                    style={{
                      background: powerOn
                        ? 'linear-gradient(90deg, #E65D14 0%, #FF7F24 58%, #181A1E 66%)'
                        : '#16181C',
                    }}
                  >
                    <span
                      className={`relative z-10 flex h-[18px] w-[23px] items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#4A4F5A] to-[#1E2128] shadow-[0_2px_4px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,255,255,0.3)] transition-transform duration-150 ${
                        powerOn ? 'translate-x-[19px]' : 'translate-x-0'
                      }`}
                    >
                      <span className="flex gap-[2px]">
                        <span className="h-[9px] w-[1px] bg-white/35" />
                        <span className="h-[9px] w-[1px] bg-white/35" />
                        <span className="h-[9px] w-[1px] bg-white/35" />
                        <span className="h-[9px] w-[1px] bg-white/35" />
                      </span>
                    </span>
                  </button>
                  <span
                    className="text-[7px] font-extrabold tracking-[0.12em] uppercase"
                    style={{
                      color: powerOn ? '#FF7A24' : chassis.textColor,
                      opacity: powerOn ? 1 : 0.65,
                    }}
                  >
                    ON
                  </span>
                </div>
              </div>
            </div>

            {/* THICK STEPPED DARK-GRAPHITE PROTECTIVE LENS BEZEL WITH INTEGRATED LEFT PWR LED */}
            <div className="my-2 flex min-h-0 flex-1 items-center justify-center">
              <div
                className="bezel-stepped-outer relative flex max-h-full w-full items-center rounded-[20px] rounded-br-[30px] border-2 border-[#0E0F12] bg-gradient-to-b from-[#25282E] via-[#1B1D22] to-[#131519] py-2.5 pr-3 pl-2.5 sm:py-3 sm:pr-4 sm:pl-3"
                style={{
                  maxWidth: 'min(100%, calc((100dvh - 300px) * 1.58))',
                }}
              >
                {/* Left Bezel Wing: Integrated Recessed PWR LED Indicator */}
                <div className="mr-2 flex shrink-0 flex-col items-center justify-center gap-1.5 self-stretch sm:mr-2.5">
                  <div className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-black/85 shadow-[inset_0_2px_4px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.08)]">
                    <span
                      className="block h-[9px] w-[9px] rounded-full border border-black/75 transition-all duration-200"
                      style={{
                        backgroundColor: pwrLedActive ? chassis.ledColor : '#27292D',
                        boxShadow: pwrLedActive
                          ? `0 0 10px 2.5px ${chassis.ledGlow}, inset 0 1.5px 2px rgba(255,255,255,0.8)`
                          : 'inset 0 2px 3px rgba(0,0,0,0.92)',
                      }}
                    />
                  </div>
                  <span className="text-[6.5px] font-black tracking-[0.14em] text-white/45 uppercase">
                    PWR
                  </span>
                  {/* Tiny etched power wave arcs */}
                  <span className="flex flex-col items-center gap-[2px] opacity-30">
                    <span className="h-[1px] w-[6px] rounded-full bg-white/70" />
                    <span className="h-[1px] w-[9px] rounded-full bg-white/50" />
                    <span className="h-[1px] w-[5px] rounded-full bg-white/35" />
                  </span>
                </div>

                {/* Stepped Inner Recessed Screen Well + Protective Glass Sheen */}
                <div className="bezel-stepped-inner relative flex-1 overflow-hidden rounded-[10px] border border-black bg-[#101214] p-[4px]">
                  <div
                    className="relative aspect-[3/2] w-full overflow-hidden rounded-[6px] border border-black"
                    style={{
                      backgroundColor: pwrLedActive ? palette.colors[0] : '#1A1E18',
                    }}
                  >
                    {/* Optical 480x320 Canvas (renders 240x160 2-bit pixels with reflective 1px cast shadow) */}
                    <canvas
                      ref={canvasRef}
                      width={SCREEN_WIDTH * 2}
                      height={SCREEN_HEIGHT * 2}
                      onPointerDown={handleCanvasPointerDown}
                      className={`pixel-canvas block h-full w-full ${
                        phase === 'powering-off'
                          ? 'animate-lcd-poweroff'
                          : powerOn
                            ? 'opacity-100 transition-opacity duration-150'
                            : 'opacity-0'
                      }`}
                    />

                    {/* Powered-off subtle reflective dark glass */}
                    {!powerOn && phase === 'off' && (
                      <div
                        className="pointer-events-none absolute inset-0 flex items-center justify-center"
                        style={{
                          background:
                            'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.28) 100%)',
                        }}
                      >
                        <span className="text-[9px] font-bold tracking-[0.22em] text-white/15 uppercase">
                          POWER OFF
                        </span>
                      </div>
                    )}

                    {/* Physical Screen Display Type Overlay */}
                    <div
                      className={`pointer-events-none absolute inset-0 ${SCREEN_OVERLAY_CLASS[screenType]}`}
                    />

                    {/* Subtle Protective Glass Reflection Sheen */}
                    <div className="lens-glass-sheen pointer-events-none absolute inset-0" />
                  </div>
                </div>
              </div>
            </div>

            {/* LOWER CONTROL DECK — ~35% OVERSIZED TACTILE CONTROLS + CIRCULAR MICRO-PERF SPEAKER */}
            <div className="mt-1 flex shrink-0 flex-col gap-3 sm:mt-2 sm:gap-4">
              {/* Primary Thumb Row: Oversized Rocker-Pivot D-Pad (Left) + Oversized B / A (Right) */}
              <div className="flex items-center justify-between px-1 sm:px-2">
                {/* LEFT: ~35% Oversized Cross-Recessed Rocker-Pivot D-Pad */}
                <div className="relative flex h-[146px] w-[146px] items-center justify-center sm:h-[156px] sm:w-[156px]">
                  {/* Tight cross-shaped recessed housing well */}
                  <div className="pointer-events-none absolute top-0 left-1/2 h-[146px] w-[54px] -translate-x-1/2 rounded-[11px] bg-black/62 shadow-[inset_0_3px_7px_rgba(0,0,0,0.95),0_1.5px_0_rgba(255,255,255,0.18)] sm:h-[156px] sm:w-[58px]" />
                  <div className="pointer-events-none absolute top-1/2 left-0 h-[54px] w-[146px] -translate-y-1/2 rounded-[11px] bg-black/62 shadow-[inset_0_3px_7px_rgba(0,0,0,0.95),0_1.5px_0_rgba(255,255,255,0.18)] sm:h-[58px] sm:w-[156px]" />

                  <div
                    ref={dpadRef}
                    role="group"
                    aria-label="Directional Pad"
                    onPointerDown={handleDpadPointerDown}
                    onPointerMove={handleDpadPointerMove}
                    onPointerUp={handleDpadPointerEnd}
                    onPointerCancel={handleDpadPointerEnd}
                    className="relative h-[136px] w-[136px] cursor-pointer touch-none select-none transition-transform duration-75 sm:h-[146px] sm:w-[146px]"
                    style={dpadRockerStyle()}
                  >
                    {/* Vertical Arm */}
                    <div
                      className="absolute top-[1px] left-1/2 h-[134px] w-[46px] -translate-x-1/2 rounded-[8px] border sm:h-[144px] sm:w-[48px]"
                      style={{
                        backgroundColor: chassis.dpadBg,
                        backgroundImage:
                          'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, transparent 25%, rgba(0,0,0,0.38) 100%)',
                        borderColor: chassis.dpadBorder,
                        boxShadow:
                          'inset 0 2px 2px rgba(255,255,255,0.2), inset 0 -3px 4px rgba(0,0,0,0.7)',
                      }}
                    />
                    {/* Horizontal Arm */}
                    <div
                      className="absolute top-1/2 left-[1px] h-[46px] w-[134px] -translate-y-1/2 rounded-[8px] border sm:h-[48px] sm:w-[144px]"
                      style={{
                        backgroundColor: chassis.dpadBg,
                        backgroundImage:
                          'linear-gradient(180deg, rgba(255,255,255,0.14) 0%, transparent 40%, rgba(0,0,0,0.38) 100%)',
                        borderColor: chassis.dpadBorder,
                        boxShadow:
                          'inset 0 2px 2px rgba(255,255,255,0.2), inset 0 -3px 4px rgba(0,0,0,0.7)',
                      }}
                    />
                    {/* Seamless Center Fill */}
                    <div
                      className="absolute top-1/2 left-1/2 h-[44px] w-[44px] -translate-x-1/2 -translate-y-1/2 sm:h-[46px] sm:w-[46px]"
                      style={{ backgroundColor: chassis.dpadBg }}
                    />
                    {/* Deep Concave Pivot Dimple */}
                    <div
                      className="pointer-events-none absolute top-1/2 left-1/2 h-[30px] w-[30px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle at 64% 68%, rgba(255,255,255,0.15), rgba(0,0,0,0.75))',
                        boxShadow:
                          'inset 0 3px 6px rgba(0,0,0,0.92), 0 1px 0 rgba(255,255,255,0.12)',
                      }}
                    />

                    {/* Molded Grip Ridges + Recessed Micro Arrows */}
                    <div
                      className={`pointer-events-none absolute top-[8px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[3.5px] transition-opacity ${
                        pressedButtons.up ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="h-[2px] w-[20px] rounded-full bg-white/30" />
                      <span className="h-[2px] w-[20px] rounded-full bg-white/24" />
                      <span className="h-[2px] w-[20px] rounded-full bg-white/18" />
                      <span className="mt-[2px] text-[7px] leading-none text-white/55">▲</span>
                    </div>
                    <div
                      className={`pointer-events-none absolute bottom-[8px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[3.5px] transition-opacity ${
                        pressedButtons.down ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="mb-[2px] text-[7px] leading-none text-white/55">▼</span>
                      <span className="h-[2px] w-[20px] rounded-full bg-white/18" />
                      <span className="h-[2px] w-[20px] rounded-full bg-white/24" />
                      <span className="h-[2px] w-[20px] rounded-full bg-white/30" />
                    </div>
                    <div
                      className={`pointer-events-none absolute top-1/2 left-[8px] flex -translate-y-1/2 items-center gap-[3.5px] transition-opacity ${
                        pressedButtons.left ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="h-[20px] w-[2px] rounded-full bg-white/30" />
                      <span className="h-[20px] w-[2px] rounded-full bg-white/24" />
                      <span className="h-[20px] w-[2px] rounded-full bg-white/18" />
                      <span className="ml-[2px] text-[7px] leading-none text-white/55">◄</span>
                    </div>
                    <div
                      className={`pointer-events-none absolute top-1/2 right-[8px] flex -translate-y-1/2 items-center gap-[3.5px] transition-opacity ${
                        pressedButtons.right ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="mr-[2px] text-[7px] leading-none text-white/55">►</span>
                      <span className="h-[20px] w-[2px] rounded-full bg-white/18" />
                      <span className="h-[20px] w-[2px] rounded-full bg-white/24" />
                      <span className="h-[20px] w-[2px] rounded-full bg-white/30" />
                    </div>
                  </div>
                </div>

                {/* RIGHT: ~35% Oversized Offset Domed/Concave B & A Action Buttons */}
                <div className="relative flex h-[150px] w-[178px] items-center justify-center sm:h-[160px] sm:w-[192px]">
                  {/* B Button (Lower-Left) */}
                  <div className="absolute bottom-[2px] left-[2px] flex flex-col items-center">
                    <div
                      className={`button-socket rounded-full bg-black/80 p-[5px] ${
                        pressedButtons.b ? 'button-socket-pressed' : ''
                      }`}
                    >
                      <button
                        type="button"
                        aria-label="B Button"
                        {...bindButtonPointer('b')}
                        className={`tactile-ab-btn flex h-[64px] w-[64px] cursor-pointer touch-none select-none items-center justify-center rounded-full border border-black/65 focus:outline-none sm:h-[70px] sm:w-[70px] ${
                          pressedButtons.b ? 'tactile-ab-btn-pressed' : ''
                        }`}
                        style={{
                          background: `radial-gradient(circle at 36% 26%, rgba(255,255,255,0.36), rgba(255,255,255,0.04) 44%, rgba(0,0,0,0.34) 100%), ${chassis.btnBBg}`,
                        }}
                      >
                        {/* Subtle recessed concave cap + crisp engraved B */}
                        <span
                          className="flex h-[46px] w-[46px] items-center justify-center rounded-full text-[15px] font-black tracking-wider opacity-85 sm:h-[50px] sm:w-[50px]"
                          style={{
                            color: chassis.btnBText,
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
                      className="mt-1 text-[7px] font-extrabold tracking-[0.16em] uppercase opacity-65"
                      style={{ color: chassis.textColor }}
                    >
                      BURST
                    </span>
                  </div>

                  {/* A Button (Upper-Right) */}
                  <div className="absolute top-[2px] right-[2px] flex flex-col items-center">
                    <div
                      className={`button-socket rounded-full bg-black/80 p-[5px] ${
                        pressedButtons.a ? 'button-socket-pressed' : ''
                      }`}
                    >
                      <button
                        type="button"
                        aria-label="A Button"
                        {...bindButtonPointer('a')}
                        className={`tactile-ab-btn flex h-[64px] w-[64px] cursor-pointer touch-none select-none items-center justify-center rounded-full border border-black/65 focus:outline-none sm:h-[70px] sm:w-[70px] ${
                          pressedButtons.a ? 'tactile-ab-btn-pressed' : ''
                        }`}
                        style={{
                          background: `radial-gradient(circle at 36% 26%, rgba(255,255,255,0.38), rgba(255,255,255,0.05) 44%, rgba(0,0,0,0.34) 100%), ${chassis.btnABg}`,
                        }}
                      >
                        <span
                          className="flex h-[46px] w-[46px] items-center justify-center rounded-full text-[15px] font-black tracking-wider opacity-90 sm:h-[50px] sm:w-[50px]"
                          style={{
                            color: chassis.btnAText,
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
                      className="mt-1 text-[7px] font-extrabold tracking-[0.16em] uppercase opacity-65"
                      style={{ color: chassis.textColor }}
                    >
                      ACTION
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Deck Row: Angled Matte-Silicone SELECT / START Pills + Precision-Drilled Circular Speaker Grille */}
              <div className="relative flex items-end justify-between px-2 pt-1">
                <div className="w-[54px]" />

                {/* Angled Rubberized SELECT & START Pill Buttons */}
                <div className="flex items-center gap-7 pb-1">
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
                          className={`silicone-pill block h-[16px] w-[48px] cursor-pointer touch-none select-none rounded-full border border-black/75 focus:outline-none ${
                            pressedButtons[btn] ? 'silicone-pill-pressed' : ''
                          }`}
                          style={{ backgroundColor: chassis.pillBg }}
                        />
                      </div>
                      <span
                        className="text-[7px] font-extrabold tracking-[0.18em] uppercase"
                        style={{
                          color: chassis.pillText,
                          textShadow: `0 1px 0 ${chassis.textShadow}`,
                        }}
                      >
                        {label}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Precision-Drilled Circular Micro-Perforation Speaker Grille */}
                <div
                  aria-hidden="true"
                  className="flex h-[56px] w-[56px] items-center justify-center rounded-full bg-black/10 p-0.5 shadow-[inset_0_2px_5px_rgba(0,0,0,0.35),0_1px_0_rgba(255,255,255,0.14)]"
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
                        <circle cx={d.cx} cy={d.cy} r={d.r} fill={chassis.speakerBg} />
                      </g>
                    ))}
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================
            BACK FACE — TOP-LOADING OPEN-TOP REAR BAY + SEPARATE DOCKED TRAY
           ============================================================ */}
        <div
          aria-hidden={!flipped}
          className={`pocket-face pocket-face-back absolute inset-0 flex h-full w-full flex-col overflow-hidden bg-[#0E1014] ${
            flipped ? 'pointer-events-auto z-20' : 'pointer-events-none z-0'
          }`}
        >
          {/* UPPER SECTION: Molded POCKET-01 Rear ABS Casing with Open-Top Game Boy-Style Channel */}
          <div
            className="pocket-fullbleed-edge relative flex flex-1 flex-col justify-between overflow-hidden rounded-b-[26px] border-b-2 border-black/85 shadow-[0_14px_32px_rgba(0,0,0,0.85)]"
            style={chassisStyle}
          >
            <ChassisSurfaceOverlays chassis={chassis} />

            {/* Recessed Torx Screw Wells */}
            <TorxScrewWell className="absolute top-3.5 left-3.5 z-20" />
            <TorxScrewWell className="absolute top-3.5 right-3.5 z-20" />
            <TorxScrewWell className="absolute bottom-3.5 left-3.5 z-20" />
            <TorxScrewWell className="absolute right-3.5 bottom-3.5 z-20" />

            {/* TOP-LOADING OPEN-TOP RECESSED CARTRIDGE CHANNEL (Flush with VERY TOP EDGE: top: 0!) */}
            <div className="relative z-10 mx-auto flex w-full max-w-[540px] flex-col items-center px-4">
              <div className="flex w-full items-start justify-between">
                {/* Left Rear Label */}
                <div className="pt-3 pl-5">
                  <div
                    className="text-[10px] font-black tracking-[0.18em] uppercase"
                    style={{
                      color: chassis.textColor,
                      textShadow: `0 1px 0 ${chassis.textShadow}`,
                    }}
                  >
                    REAR BAY
                  </div>
                  <div
                    className="mt-0.5 text-[7px] font-bold tracking-[0.14em] uppercase opacity-65"
                    style={{ color: chassis.textColor }}
                  >
                    TOP-LOAD 32P
                  </div>
                </div>

                {/* OPEN-TOP RECESSED CARTRIDGE CHANNEL FLUSH AT TOP EDGE (NO TOP BORDER!) */}
                <div
                  className="relative flex w-[238px] flex-col items-center rounded-b-[14px] border-x-2 border-b-2 border-black/90 px-2.5 pt-0 pb-2.5 shadow-[inset_0_10px_22px_rgba(0,0,0,0.95),0_2px_0_rgba(255,255,255,0.16)] sm:w-[266px]"
                  style={{ backgroundColor: chassis.slotBg }}
                >
                  {/* Molded left/right vertical plastic guide rails */}
                  <span className="pointer-events-none absolute top-0 bottom-3 left-[4px] w-[3px] rounded-b-full bg-white/8" />
                  <span className="pointer-events-none absolute top-0 right-[4px] bottom-3 w-[3px] rounded-b-full bg-white/8" />

                  {/* Inner Open-Top Cavity */}
                  <div className="relative flex h-[174px] w-full flex-col items-center justify-end overflow-visible rounded-b-[9px] border-x border-b border-white/8 bg-[#0C0D10] px-2 pt-1 pb-2 shadow-[inset_0_8px_16px_rgba(0,0,0,0.96)] sm:h-[186px]">
                    {/* Gold 32-Pin Edge Connector at bottom of open-top channel */}
                    <div className="pointer-events-none absolute inset-x-3 bottom-2 flex flex-col items-center gap-1">
                      <span className="text-[6.5px] font-bold tracking-[0.18em] text-amber-300/45 uppercase">
                        32-PIN GOLD BUS
                      </span>
                      <div className="brass-pins h-[16px] w-full rounded-[3px] border border-black opacity-85" />
                    </div>

                    {/* Seated Physical Cartridge sliding straight from TOP EDGE */}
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

                        {/* Top Grip Ribs Flush with Top Edge */}
                        <div className="cartridge-ribs relative z-10 flex h-[18px] w-full items-center justify-between rounded-[3px] border border-white/10 px-2">
                          <span className="text-[7.5px] font-black tracking-[0.14em] text-white/85">
                            {activeCartridge.code}
                          </span>
                          <span className="text-[7px] font-bold tracking-[0.12em] text-amber-300">
                            {pullOffsetY < -24 ? '▲ RELEASE!' : '▲ SLIDE UP'}
                          </span>
                        </div>

                        {/* Recessed 2-Bit Sticker Label */}
                        <div className="relative z-10 my-1 flex items-center justify-center rounded-[5px] bg-black/60 p-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.9)]">
                          <MiniLabelCanvas
                            cartridge={activeCartridge}
                            palette={palette.colors}
                            className="aspect-[120/76] max-h-[96px] w-full"
                          />
                        </div>

                        {/* Bottom Cartridge Eject Action */}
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
                      <div className="relative z-10 mb-8 flex flex-col items-center text-center">
                        <span className="text-[9.5px] font-extrabold tracking-[0.18em] text-white/60 uppercase">
                          CHANNEL EMPTY
                        </span>
                        <span className="mt-1 text-[7.5px] tracking-[0.12em] text-white/35 uppercase">
                          TAP A ROM BELOW TO LOAD
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Rear Flip Button */}
                <div className="pt-2.5 pr-5">
                  <button
                    type="button"
                    onClick={() => onFlipDevice(false)}
                    aria-label="Flip console back to front screen"
                    className="flex h-[28px] cursor-pointer touch-none items-center rounded-[7px] border border-black/85 bg-gradient-to-b from-[#3C4049] to-[#1D2026] px-2.5 text-[8.5px] font-extrabold tracking-[0.14em] text-amber-300 uppercase shadow-[0_3px_8px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110 focus:outline-none"
                  >
                    ↻ FRONT
                  </button>
                </div>
              </div>
            </div>

            {/* MOLDED REAR HARDWARE DETAILS: Embossed Serial Plate + Battery Compartment Seam & Thumb Latch */}
            <div className="relative z-10 mx-auto my-auto flex w-full max-w-[480px] flex-col gap-2.5 px-7 py-2">
              {/* Embossed Anvil & Altar Model / Serial Plate */}
              <div className="flex items-center justify-between rounded-[8px] border border-black/45 bg-black/18 px-3 py-2 shadow-[inset_0_2px_5px_rgba(0,0,0,0.45),0_1px_0_rgba(255,255,255,0.16)]">
                <div>
                  <div
                    className="text-[8.5px] font-black tracking-[0.18em] uppercase"
                    style={{ color: chassis.textColor }}
                  >
                    ANVIL &amp; ALTAR // MODEL POCKET-01
                  </div>
                  <div
                    className="mt-0.5 text-[6.5px] font-bold tracking-[0.15em] uppercase opacity-70"
                    style={{ color: chassis.textColor }}
                  >
                    2-BIT DOT-MATRIX CARTRIDGE SYSTEM • MADE IN THE ARCHIVE
                  </div>
                </div>
                <div
                  className="text-right text-[7px] font-extrabold tracking-[0.14em] uppercase opacity-80"
                  style={{ color: chassis.textColor }}
                >
                  <div>S/N AA-P01-0089</div>
                  <div className="opacity-65">DC 3.0V ⎓ 0.4W</div>
                </div>
              </div>

              {/* Molded Battery Compartment Door Seam with Ridged Thumb Latch */}
              <div className="relative flex items-center justify-between rounded-[12px] border border-black/40 bg-black/10 px-4 py-2.5 shadow-[inset_0_2px_4px_rgba(0,0,0,0.35),0_1px_0_rgba(255,255,255,0.16)]">
                <div className="flex items-center gap-2.5">
                  {/* Ridged Battery Cover Thumb Latch */}
                  <div className="flex h-[26px] w-[16px] flex-col items-center justify-center gap-[2.5px] rounded-[4px] border border-black/55 bg-black/22 shadow-[inset_0_1px_3px_rgba(0,0,0,0.65),0_1px_0_rgba(255,255,255,0.15)]">
                    <span className="h-[1.5px] w-[9px] rounded-full bg-white/25" />
                    <span className="h-[1.5px] w-[9px] rounded-full bg-white/25" />
                    <span className="h-[1.5px] w-[9px] rounded-full bg-white/25" />
                    <span className="h-[1.5px] w-[9px] rounded-full bg-white/25" />
                  </div>
                  <div className="leading-tight">
                    <div
                      className="text-[7.5px] font-extrabold tracking-[0.16em] uppercase opacity-80"
                      style={{ color: chassis.textColor }}
                    >
                      BATTERY COVER // 2× AA (LR6)
                    </div>
                    <div
                      className="text-[6.5px] font-bold tracking-[0.14em] uppercase opacity-55"
                      style={{ color: chassis.textColor }}
                    >
                      ◄ SLIDE LATCH TO OPEN CELL BAY
                    </div>
                  </div>
                </div>
                <span
                  className="text-[7px] font-black tracking-[0.16em] uppercase opacity-55"
                  style={{ color: chassis.textColor }}
                >
                  OPEN ▼
                </span>
              </div>
            </div>
          </div>

          {/* LOWER SECTION: Distinct Docked Dark ROM Cartridge Case Tray Beneath Console */}
          <div className="relative z-10 shrink-0 bg-[#0E1014] px-3 pt-2.5 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-5">
            <div className="mx-auto w-full max-w-[540px] rounded-[14px] border border-white/10 bg-[#15181E] p-2.5 shadow-[inset_0_3px_10px_rgba(0,0,0,0.75)]">
              <div className="mb-2 flex items-center justify-between px-1">
                <span className="text-[8px] font-extrabold tracking-[0.2em] text-amber-300/90 uppercase">
                  DOCKED CARTRIDGE CASE // TAP TO LOAD TOP BAY
                </span>
                <span className="text-[7px] font-bold tracking-[0.14em] text-white/45 uppercase">
                  {cartridges.length} ROM CARTS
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
                      className={`group flex cursor-pointer touch-none flex-col gap-1.5 rounded-[10px] border p-1.5 text-left transition-all hover:-translate-y-[2px] focus:outline-none ${
                        isSlotted
                          ? 'border-amber-400/80 bg-[#252932] shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                          : 'border-white/12 bg-[#1D2027] hover:border-white/35'
                      }`}
                    >
                      <div
                        className="cartridge-ribs flex h-[12px] w-full items-center justify-between rounded-[3px] px-1.5"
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
                          palette={palette.colors}
                          className="aspect-[120/76] w-full"
                        />
                      </div>

                      <div>
                        <div className="truncate text-[8.5px] font-extrabold tracking-[0.08em] text-white uppercase">
                          {cart.title}
                        </div>
                        <div className="truncate text-[6.5px] font-semibold tracking-[0.06em] text-white/50 uppercase">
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
  );
};
