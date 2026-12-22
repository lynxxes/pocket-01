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
  pressedButtons: Record<ButtonName, boolean>;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  onButtonChange: (btn: ButtonName, pressed: boolean, source?: 'touch' | 'key') => void;
  onCanvasTap: (x: number, y: number) => void;
  onTogglePower: () => void;
  onOpenSys: () => void;
  onFlipDevice: (toBack: boolean) => void;
  onSelectCartridge: (cartId: string) => void;
  onPullOutCartridge: () => void;
  sysOpen: boolean;
  odometerValue?: number;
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
  pressedButtons,
  canvasRef,
  onButtonChange,
  onCanvasTap,
  onTogglePower,
  onOpenSys,
  onFlipDevice,
  onSelectCartridge,
  onPullOutCartridge,
  sysOpen,
  odometerValue = 1,
}) => {
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const activeDpadDirRef = useRef<'up' | 'down' | 'left' | 'right' | null>(null);
  const [dpadTracking, setDpadTracking] = useState(false);

  // Interactive upward drag-to-pull-out gesture on the rear cartridge bay
  const [pullOffsetY, setPullOffsetY] = useState(0);
  const pullStartYRef = useRef<number | null>(null);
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
      if (dist < rect.width * 0.11) return null;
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

  // Rear cartridge physical pull-out drag handlers
  const handleRearCartPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeCartridge) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pullStartYRef.current = e.clientY;
    isPullingRef.current = true;
    setPullOffsetY(0);
  };

  const handleRearCartPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPullingRef.current || pullStartYRef.current === null) return;
    const dy = e.clientY - pullStartYRef.current;
    // Allow upward pull with realistic rail travel up to -90px
    setPullOffsetY(Math.max(-92, Math.min(8, dy)));
  };

  const handleRearCartPointerEnd = () => {
    if (!isPullingRef.current) return;
    isPullingRef.current = false;
    const pulledEnough = pullOffsetY <= -42;
    pullStartYRef.current = null;
    setPullOffsetY(0);
    if (pulledEnough) {
      onPullOutCartridge();
    }
  };

  const dpadTiltStyle = (): React.CSSProperties => {
    if (pressedButtons.up) return { transform: 'perspective(180px) rotateX(9deg) translateY(0.5px)' };
    if (pressedButtons.down) return { transform: 'perspective(180px) rotateX(-9deg) translateY(1px)' };
    if (pressedButtons.left) return { transform: 'perspective(180px) rotateY(-9deg) translateY(0.5px)' };
    if (pressedButtons.right) return { transform: 'perspective(180px) rotateY(9deg) translateY(0.5px)' };
    return {};
  };

  const odoDigits = String(Math.max(0, Math.min(9999, odometerValue)))
    .padStart(4, '0')
    .split('');

  const chassisStyle: React.CSSProperties = {
    backgroundColor: chassis.bodyBg,
    backgroundImage: `linear-gradient(172deg, ${chassis.bodyGradientTop} 0%, ${chassis.bodyBg} 44%, ${chassis.bodyGradientBottom} 100%)`,
  };

  const rearCartAnimClass =
    cartAnim === 'inserting'
      ? 'animate-rear-cart-insert'
      : cartAnim === 'ejecting'
        ? 'animate-rear-cart-eject'
        : '';

  return (
    <div className="pocket-flip-stage relative h-[100dvh] w-[100vw] overflow-hidden bg-[#0D0E11]">
      <div
        className={`pocket-flip-card relative h-full w-full ${
          flipped ? 'pocket-flip-card-flipped' : ''
        }`}
      >
        {/* ============================================================
            FRONT FACE — EDGE-TO-EDGE POCKET-01 CONSOLE FACEPLATE
           ============================================================ */}
        <div
          aria-hidden={flipped}
          className={`pocket-face pocket-fullbleed-edge absolute inset-0 flex h-full w-full flex-col overflow-hidden ${
            flipped ? 'pointer-events-none z-0' : 'pointer-events-auto z-20'
          }`}
          style={chassisStyle}
        >
          <ChassisSurfaceOverlays chassis={chassis} />

          {/* Top Edge Recessed Cartridge Lip Cue (Tap to Flip to Rear Cartridge Bay) */}
          <div className="relative z-10 flex w-full justify-center">
            <button
              type="button"
              onClick={() => onFlipDevice(true)}
              aria-label="Flip console to rear cartridge bay"
              className="group flex h-[22px] w-[74%] max-w-[340px] cursor-pointer items-center justify-between rounded-b-[10px] border-x border-b border-black/75 px-3 shadow-[inset_0_3px_6px_rgba(0,0,0,0.85),0_1px_0_rgba(255,255,255,0.16)] transition-all hover:brightness-110 focus:outline-none"
              style={{ backgroundColor: activeCartridge?.shellColor ?? chassis.slotBg }}
            >
              <span className="cartridge-ribs h-[10px] w-7 rounded-sm opacity-75" />
              <span className="truncate px-2 text-[8px] font-extrabold tracking-[0.16em] text-[#E6EAEF]/90 uppercase">
                {activeCartridge
                  ? `${activeCartridge.code} // ${activeCartridge.title}`
                  : 'SLOT EMPTY // INSERT CART'}
              </span>
              <span className="shrink-0 text-[8px] font-black tracking-wider text-amber-300/90 group-hover:text-amber-200">
                ↻ BACK
              </span>
            </button>
          </div>

          {/* Full-Bleed Responsive Console Interior Container */}
          <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[560px] flex-1 flex-col justify-between px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))] sm:px-6 sm:pt-3 sm:pb-4">
            {/* HEADER STRIP: Left Brand | Right SYS + PWR LED + Orange-Backed OFF/ON Switch */}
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
                    className="text-[14px] font-black tracking-[0.16em] uppercase sm:text-[15px]"
                    style={{
                      color: chassis.textColor,
                      textShadow: `0 1px 0 ${chassis.textShadow}`,
                    }}
                  >
                    POCKET-01
                  </span>
                </div>
                <span
                  className="mt-[3px] text-[7.5px] font-bold tracking-[0.18em] uppercase opacity-75"
                  style={{ color: chassis.textColor, textShadow: `0 1px 0 ${chassis.textShadow}` }}
                >
                  ANVIL &amp; ALTAR // 2-BIT CONSOLE
                </span>
              </div>

              {/* Right Hardware Cluster */}
              <div className="flex items-center gap-2">
                {/* Brushed Recessed SYS Button */}
                <button
                  type="button"
                  onClick={onOpenSys}
                  aria-label="Open System Menu"
                  className={`flex h-[25px] cursor-pointer items-center gap-1.5 rounded-[7px] border px-2.5 transition-all focus:outline-none ${
                    sysOpen
                      ? 'translate-y-[1px] border-amber-400/50 bg-[#1B1D22] shadow-[inset_0_2px_4px_rgba(0,0,0,0.9)]'
                      : 'border-black/75 bg-gradient-to-b from-[#3A3E46] to-[#23262C] shadow-[0_2px_4px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.22)] hover:brightness-110'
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

                {/* PWR LED */}
                <div className="flex items-center gap-1">
                  <span
                    className="block h-[9px] w-[9px] rounded-full border border-black/70 transition-all duration-200"
                    style={{
                      backgroundColor: powerOn ? chassis.ledColor : '#2B2B2D',
                      boxShadow: powerOn
                        ? `0 0 9px 2px ${chassis.ledGlow}, inset 0 1px 1.5px rgba(255,255,255,0.75)`
                        : 'inset 0 2px 3px rgba(0,0,0,0.9)',
                    }}
                  />
                  <span
                    className="hidden text-[7px] font-extrabold tracking-[0.12em] uppercase opacity-70 sm:inline"
                    style={{ color: chassis.textColor }}
                  >
                    OFF
                  </span>
                </div>

                {/* Iconic Orange-Slotted OFF/ON Toggle */}
                <button
                  type="button"
                  onClick={onTogglePower}
                  role="switch"
                  aria-checked={powerOn}
                  aria-label="Console Power Switch"
                  className="relative flex h-[23px] w-[46px] cursor-pointer items-center rounded-full border border-black/80 p-[2px] shadow-[inset_0_2px_5px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-150 focus:outline-none"
                  style={{
                    background: powerOn
                      ? 'linear-gradient(90deg, #F06818 0%, #FF8224 58%, #1C1E22 65%)'
                      : '#181A1E',
                  }}
                >
                  <span
                    className={`relative z-10 flex h-[17px] w-[22px] items-center justify-center rounded-full border border-white/15 bg-gradient-to-b from-[#444852] to-[#1D2026] shadow-[0_2px_4px_rgba(0,0,0,0.8),inset_0_1px_1px_rgba(255,255,255,0.28)] transition-transform duration-150 ${
                      powerOn ? 'translate-x-[18px]' : 'translate-x-0'
                    }`}
                  >
                    <span className="flex gap-[2px]">
                      <span className="h-[8px] w-[1px] bg-white/35" />
                      <span className="h-[8px] w-[1px] bg-white/35" />
                      <span className="h-[8px] w-[1px] bg-white/35" />
                      <span className="h-[8px] w-[1px] bg-white/35" />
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

            {/* DEEPLY RECESSED 2-BIT LCD SCREEN BEZEL (Flexible height, strict 3:2 ratio) */}
            <div className="my-2 flex min-h-0 flex-1 items-center justify-center">
              <div
                className="bezel-recess relative flex max-h-full w-full items-center justify-center rounded-[18px] border-2 p-[8px] sm:p-[10px]"
                style={{
                  backgroundColor: chassis.bezelBg,
                  borderColor: chassis.bezelBorder,
                  maxWidth: 'min(100%, calc((100dvh - 305px) * 1.5))',
                }}
              >
                <div
                  className="relative aspect-[3/2] w-full overflow-hidden rounded-[8px] border border-black"
                  style={{
                    backgroundColor: powerOn ? palette.colors[0] : '#1B1F19',
                    boxShadow:
                      'inset 0 4px 12px rgba(0,0,0,0.78), 0 1px 0 rgba(255,255,255,0.08)',
                  }}
                >
                  <canvas
                    ref={canvasRef}
                    width={SCREEN_WIDTH}
                    height={SCREEN_HEIGHT}
                    onPointerDown={handleCanvasPointerDown}
                    className={`pixel-canvas block h-full w-full transition-opacity duration-200 ${
                      powerOn ? 'opacity-100' : 'opacity-0'
                    }`}
                  />

                  {!powerOn && (
                    <div
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255,255,255,0.05) 0%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.24) 100%)',
                      }}
                    >
                      <span className="text-[9px] font-bold tracking-[0.22em] text-white/15 uppercase">
                        STANDBY // POWER OFF
                      </span>
                    </div>
                  )}

                  <div
                    className={`pointer-events-none absolute inset-0 ${SCREEN_OVERLAY_CLASS[screenType]}`}
                  />
                </div>
              </div>
            </div>

            {/* SIGNATURE ANVIL & ALTAR INSTRUMENT STRIP (Cart Bus + Flip Button + Rolling Mechanical Odometer) */}
            <div className="flex shrink-0 items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() => onFlipDevice(true)}
                className="group flex flex-1 cursor-pointer items-center justify-between overflow-hidden rounded-[8px] border border-black/80 bg-[#121317] px-3 py-[7px] shadow-[inset_0_2px_6px_rgba(0,0,0,0.92),0_1px_0_rgba(255,255,255,0.18)] focus:outline-none"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-[12px] w-[3px] shrink-0 rounded-full transition-all"
                    style={{
                      backgroundColor: activeCartridge && powerOn ? '#FF6A1A' : '#3A3D45',
                      boxShadow:
                        activeCartridge && powerOn ? '0 0 8px rgba(255, 106, 26, 0.9)' : 'none',
                    }}
                  />
                  <div className="min-w-0 text-left">
                    <div className="truncate text-[9px] font-extrabold tracking-[0.14em] text-[#E4E8EE] uppercase">
                      {activeCartridge
                        ? `${activeCartridge.code} // ${activeCartridge.title}`
                        : 'CARTRIDGE BAY EMPTY'}
                    </div>
                    <div className="truncate text-[7px] font-bold tracking-[0.14em] text-white/45 uppercase">
                      {palette.name} • {screenType.replace('-', ' ')}
                    </div>
                  </div>
                </div>
                <span className="ml-2 shrink-0 rounded border border-amber-400/35 bg-amber-400/12 px-2 py-0.5 text-[7.5px] font-extrabold tracking-[0.14em] text-amber-300 uppercase group-hover:bg-amber-400/22">
                  ↻ FLIP CART
                </span>
              </button>

              {/* Mechanical 4-Digit Odometer */}
              <div className="flex flex-col items-center">
                <div className="odometer-drum flex items-center gap-[3px] rounded-[7px] border border-black/85 px-2 py-[5px]">
                  {odoDigits.map((d, idx) => (
                    <span
                      key={idx}
                      className="flex h-[17px] w-[13px] items-center justify-center rounded-[2px] bg-black/45 text-[10px] font-extrabold text-[#F0F2F5] shadow-[inset_0_1px_2px_rgba(0,0,0,0.9)]"
                    >
                      {d}
                    </span>
                  ))}
                </div>
                <span
                  className="mt-[2px] text-[6.5px] font-bold tracking-[0.16em] uppercase opacity-65"
                  style={{ color: chassis.textColor }}
                >
                  FL // RUN
                </span>
              </div>
            </div>

            {/* LOWER CONTROL DECK */}
            <div className="mt-3 flex shrink-0 flex-col gap-3 sm:mt-4 sm:gap-4">
              {/* Primary Row: Cross-Recessed Concave D-Pad + Individual-Socket Domed B & A */}
              <div className="flex items-center justify-between px-1 sm:px-3">
                {/* LEFT: Cross-Recessed Tactile D-Pad */}
                <div className="relative flex h-[118px] w-[118px] items-center justify-center sm:h-[126px] sm:w-[126px]">
                  <div className="pointer-events-none absolute top-[1px] left-1/2 h-[116px] w-[42px] -translate-x-1/2 rounded-[9px] bg-black/60 shadow-[inset_0_2px_5px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.18)] sm:h-[124px] sm:w-[44px]" />
                  <div className="pointer-events-none absolute top-1/2 left-[1px] h-[42px] w-[116px] -translate-y-1/2 rounded-[9px] bg-black/60 shadow-[inset_0_2px_5px_rgba(0,0,0,0.95),0_1px_0_rgba(255,255,255,0.18)] sm:h-[44px] sm:w-[124px]" />

                  <div
                    ref={dpadRef}
                    role="group"
                    aria-label="Directional Pad"
                    onPointerDown={handleDpadPointerDown}
                    onPointerMove={handleDpadPointerMove}
                    onPointerUp={handleDpadPointerEnd}
                    onPointerCancel={handleDpadPointerEnd}
                    className="relative h-[108px] w-[108px] cursor-pointer touch-none sm:h-[114px] sm:w-[114px]"
                    style={dpadTiltStyle()}
                  >
                    <div
                      className="absolute top-[1px] left-1/2 h-[106px] w-[35px] -translate-x-1/2 rounded-[6px] border sm:h-[112px] sm:w-[37px]"
                      style={{
                        backgroundColor: chassis.dpadBg,
                        backgroundImage:
                          'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, transparent 25%, rgba(0,0,0,0.35) 100%)',
                        borderColor: chassis.dpadBorder,
                        boxShadow:
                          '0 4px 8px rgba(0,0,0,0.6), inset 0 1.5px 1.5px rgba(255,255,255,0.18), inset 0 -2px 3px rgba(0,0,0,0.65)',
                      }}
                    />
                    <div
                      className="absolute top-1/2 left-[1px] h-[35px] w-[106px] -translate-y-1/2 rounded-[6px] border sm:h-[37px] sm:w-[112px]"
                      style={{
                        backgroundColor: chassis.dpadBg,
                        backgroundImage:
                          'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, transparent 40%, rgba(0,0,0,0.35) 100%)',
                        borderColor: chassis.dpadBorder,
                        boxShadow:
                          '0 4px 8px rgba(0,0,0,0.6), inset 0 1.5px 1.5px rgba(255,255,255,0.18), inset 0 -2px 3px rgba(0,0,0,0.65)',
                      }}
                    />
                    <div
                      className="absolute top-1/2 left-1/2 h-[33px] w-[33px] -translate-x-1/2 -translate-y-1/2 sm:h-[35px] sm:w-[35px]"
                      style={{ backgroundColor: chassis.dpadBg }}
                    />
                    <div
                      className="pointer-events-none absolute top-1/2 left-1/2 h-[23px] w-[23px] -translate-x-1/2 -translate-y-1/2 rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle at 62% 68%, rgba(255,255,255,0.14), rgba(0,0,0,0.68))',
                        boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.85)',
                      }}
                    />

                    {/* Ridges & Arrows */}
                    <div
                      className={`pointer-events-none absolute top-[6px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[3px] transition-opacity ${
                        pressedButtons.up ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="h-[1.5px] w-[15px] rounded-full bg-white/30" />
                      <span className="h-[1.5px] w-[15px] rounded-full bg-white/25" />
                      <span className="mt-[2px] text-[6px] leading-none text-white/55">▲</span>
                    </div>
                    <div
                      className={`pointer-events-none absolute bottom-[6px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[3px] transition-opacity ${
                        pressedButtons.down ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="mb-[2px] text-[6px] leading-none text-white/55">▼</span>
                      <span className="h-[1.5px] w-[15px] rounded-full bg-white/25" />
                      <span className="h-[1.5px] w-[15px] rounded-full bg-white/30" />
                    </div>
                    <div
                      className={`pointer-events-none absolute top-1/2 left-[6px] flex -translate-y-1/2 items-center gap-[3px] transition-opacity ${
                        pressedButtons.left ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="h-[15px] w-[1.5px] rounded-full bg-white/30" />
                      <span className="h-[15px] w-[1.5px] rounded-full bg-white/25" />
                      <span className="ml-[2px] text-[6px] leading-none text-white/55">◄</span>
                    </div>
                    <div
                      className={`pointer-events-none absolute top-1/2 right-[6px] flex -translate-y-1/2 items-center gap-[3px] transition-opacity ${
                        pressedButtons.right ? 'opacity-100' : 'opacity-50'
                      }`}
                    >
                      <span className="mr-[2px] text-[6px] leading-none text-white/55">►</span>
                      <span className="h-[15px] w-[1.5px] rounded-full bg-white/25" />
                      <span className="h-[15px] w-[1.5px] rounded-full bg-white/30" />
                    </div>
                  </div>
                </div>

                {/* RIGHT: Individual-Socket Domed Matte B & A Buttons */}
                <div className="relative flex h-[120px] w-[158px] items-center justify-center sm:h-[126px] sm:w-[168px]">
                  <div className="absolute bottom-[0px] left-[6px] flex flex-col items-center">
                    <div className="button-socket rounded-full bg-black/75 p-[4px]">
                      <button
                        type="button"
                        aria-label="B Button"
                        {...bindButtonPointer('b')}
                        className={`domed-btn block h-[52px] w-[52px] cursor-pointer rounded-full border border-black/60 focus:outline-none sm:h-[56px] sm:w-[56px] ${
                          pressedButtons.b ? 'domed-btn-pressed' : ''
                        }`}
                        style={{
                          background: `radial-gradient(circle at 36% 28%, rgba(255,255,255,0.34), rgba(255,255,255,0.04) 44%, rgba(0,0,0,0.28) 100%), ${chassis.btnBBg}`,
                        }}
                      />
                    </div>
                    <span
                      className="mt-1.5 text-[11px] font-black leading-none tracking-[0.12em]"
                      style={{
                        color: chassis.textColor,
                        textShadow: `0 1px 0 ${chassis.textShadow}`,
                      }}
                    >
                      B
                    </span>
                    <span
                      className="mt-[2px] text-[6.5px] font-bold tracking-[0.14em] uppercase opacity-65"
                      style={{ color: chassis.textColor }}
                    >
                      BURST
                    </span>
                  </div>

                  <div className="absolute top-[0px] right-[4px] flex flex-col items-center">
                    <div className="button-socket rounded-full bg-black/75 p-[4px]">
                      <button
                        type="button"
                        aria-label="A Button"
                        {...bindButtonPointer('a')}
                        className={`domed-btn block h-[52px] w-[52px] cursor-pointer rounded-full border border-black/60 focus:outline-none sm:h-[56px] sm:w-[56px] ${
                          pressedButtons.a ? 'domed-btn-pressed' : ''
                        }`}
                        style={{
                          background: `radial-gradient(circle at 36% 28%, rgba(255,255,255,0.36), rgba(255,255,255,0.05) 44%, rgba(0,0,0,0.28) 100%), ${chassis.btnABg}`,
                        }}
                      />
                    </div>
                    <span
                      className="mt-1.5 text-[11px] font-black leading-none tracking-[0.12em]"
                      style={{
                        color: chassis.textColor,
                        textShadow: `0 1px 0 ${chassis.textShadow}`,
                      }}
                    >
                      A
                    </span>
                    <span
                      className="mt-[2px] text-[6.5px] font-bold tracking-[0.14em] uppercase opacity-65"
                      style={{ color: chassis.textColor }}
                    >
                      ACT
                    </span>
                  </div>
                </div>
              </div>

              {/* Bottom Row: Angled SELECT / START Pills + Milled Acoustic Speaker Grille */}
              <div className="relative flex items-end justify-between px-2 pt-0.5">
                <div className="w-[46px]" />

                <div className="flex items-center gap-7">
                  {(
                    [
                      ['select', 'SELECT • GEAR'],
                      ['start', 'START • MENU'],
                    ] as const
                  ).map(([btn, caption]) => (
                    <div key={btn} className="flex -rotate-[22deg] flex-col items-center gap-1.5">
                      <div className="rounded-full bg-black/55 p-[3px] shadow-[inset_0_2px_4px_rgba(0,0,0,0.9),0_1px_0_rgba(255,255,255,0.18)]">
                        <button
                          type="button"
                          aria-label={`${btn.toUpperCase()} Button`}
                          {...bindButtonPointer(btn)}
                          className={`block h-[14px] w-[44px] cursor-pointer rounded-full border border-black/70 transition-transform duration-75 focus:outline-none ${
                            pressedButtons[btn]
                              ? 'translate-y-[1px] scale-95 shadow-[inset_0_2px_4px_rgba(0,0,0,0.85)]'
                              : 'shadow-[0_2px_3px_rgba(0,0,0,0.6),inset_0_2px_2px_rgba(255,255,255,0.26),inset_0_-2px_2px_rgba(0,0,0,0.45)]'
                          }`}
                          style={{ backgroundColor: chassis.pillBg }}
                        />
                      </div>
                      <span
                        className="text-[6.5px] font-extrabold tracking-[0.14em] uppercase"
                        style={{
                          color: chassis.pillText,
                          textShadow: `0 1px 0 ${chassis.textShadow}`,
                        }}
                      >
                        {caption}
                      </span>
                    </div>
                  ))}
                </div>

                <div
                  aria-hidden="true"
                  className="flex -rotate-[28deg] items-center gap-[5px] pr-1 pb-1"
                >
                  {[22, 32, 38, 38, 30, 20].map((h, i) => (
                    <span
                      key={i}
                      className="speaker-slot-mesh block w-[5px] rounded-full"
                      style={{
                        height: `${h}px`,
                        backgroundColor: chassis.speakerBg,
                        boxShadow:
                          'inset 0 2px 4px rgba(0,0,0,0.95), 1px 1px 0 rgba(255,255,255,0.18)',
                      }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================
            BACK FACE — EDGE-TO-EDGE REAR HOUSING & PHYSICAL CARTRIDGE BAY
           ============================================================ */}
        <div
          aria-hidden={!flipped}
          className={`pocket-face pocket-face-back pocket-fullbleed-edge absolute inset-0 flex h-full w-full flex-col overflow-hidden ${
            flipped ? 'pointer-events-auto z-20' : 'pointer-events-none z-0'
          }`}
          style={chassisStyle}
        >
          <ChassisSurfaceOverlays chassis={chassis} />

          {/* Corner Molded Tri-Wing Housing Screws */}
          <span className="screw-head pointer-events-none absolute top-3 left-3 z-20 h-3 w-3 rounded-full" />
          <span className="screw-head pointer-events-none absolute top-3 right-3 z-20 h-3 w-3 rounded-full" />
          <span className="screw-head pointer-events-none absolute bottom-3 left-3 z-20 h-3 w-3 rounded-full" />
          <span className="screw-head pointer-events-none absolute bottom-3 right-3 z-20 h-3 w-3 rounded-full" />

          <div className="relative z-10 mx-auto flex h-full w-full max-w-[560px] flex-col justify-between px-4 pt-3 pb-[max(14px,env(safe-area-inset-bottom))] sm:px-6 sm:pt-4">
            {/* Back Header Bar */}
            <div className="flex shrink-0 items-center justify-between gap-2 pl-4 pr-4">
              <div className="leading-none">
                <div
                  className="text-[12px] font-black tracking-[0.18em] uppercase"
                  style={{ color: chassis.textColor, textShadow: `0 1px 0 ${chassis.textShadow}` }}
                >
                  REAR CARTRIDGE BAY
                </div>
                <div
                  className="mt-1 text-[7.5px] font-bold tracking-[0.16em] uppercase opacity-70"
                  style={{ color: chassis.textColor }}
                >
                  PULL UP TO EJECT • TAP BELOW TO INSERT
                </div>
              </div>

              <button
                type="button"
                onClick={() => onFlipDevice(false)}
                aria-label="Flip console back to front screen"
                className="flex h-[30px] cursor-pointer items-center gap-1.5 rounded-[8px] border border-black/80 bg-gradient-to-b from-[#3A3E46] to-[#1E2127] px-3 text-[9px] font-extrabold tracking-[0.16em] text-amber-300 uppercase shadow-[0_3px_8px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.2)] hover:brightness-110 focus:outline-none"
              >
                <span>↻ FLIP TO FRONT</span>
              </button>
            </div>

            {/* PHYSICAL RECESSED REAR CARTRIDGE BAY (Game Boy / GBA Rear Slot) */}
            <div className="my-2 flex flex-col items-center">
              <div
                className="relative flex w-full max-w-[300px] flex-col items-center rounded-[14px] border-2 border-black/85 p-3 shadow-[inset_0_8px_20px_rgba(0,0,0,0.92),0_1.5px_0_rgba(255,255,255,0.18)]"
                style={{ backgroundColor: chassis.slotBg }}
              >
                {/* Top entry lip notch */}
                <div className="mb-2 flex w-full items-center justify-between text-[7px] font-bold tracking-[0.18em] text-white/35 uppercase">
                  <span>32-PIN BUS BAY</span>
                  <span>{activeCartridge ? 'SEATED • LOCKED' : 'OPEN • EMPTY'}</span>
                </div>

                {/* Inner Cartridge Cavity with Brass Pin Strip */}
                <div className="relative flex h-[182px] w-full flex-col items-center justify-end overflow-visible rounded-[10px] border border-white/8 bg-[#0D0E11] p-2.5 shadow-[inset_0_6px_14px_rgba(0,0,0,0.95)]">
                  {/* Exposed Gold Brass 32-Pin Edge Connector at bottom of cavity */}
                  <div className="pointer-events-none absolute inset-x-4 bottom-2.5 flex flex-col items-center gap-1.5">
                    <span className="text-[7px] font-bold tracking-[0.2em] text-amber-300/45 uppercase">
                      ANVIL &amp; ALTAR 32-PIN CONNECTOR
                    </span>
                    <div className="brass-pins h-[18px] w-full rounded-[3px] border border-black opacity-85 shadow-inner" />
                  </div>

                  {/* Seated Physical Cartridge (Interactive Drag-Up to Pull Out OR Tap Button) */}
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
                      className={`relative z-10 flex h-full w-full cursor-grab flex-col justify-between rounded-[9px] border border-white/15 p-2.5 active:cursor-grabbing ${rearCartAnimClass}`}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 rounded-[9px]"
                        style={{
                          backgroundColor: activeCartridge.shellColor ?? '#2A2D33',
                          boxShadow:
                            '0 10px 24px rgba(0,0,0,0.75), inset 0 2px 1px rgba(255,255,255,0.2)',
                        }}
                      />

                      {/* Molded Cartridge Grip Ribs & Code */}
                      <div className="cartridge-ribs relative z-10 flex h-[18px] w-full items-center justify-between rounded-[4px] border border-white/10 px-2">
                        <span className="text-[8px] font-black tracking-[0.16em] text-white/85">
                          {activeCartridge.code}
                        </span>
                        <span className="text-[7.5px] font-bold tracking-[0.14em] text-amber-300">
                          {pullOffsetY < -20 ? '▲ RELEASE TO PULL!' : '▲ DRAG UP TO PULL'}
                        </span>
                      </div>

                      {/* Recessed Programmatic 2-Bit Sticker Label */}
                      <div className="relative z-10 my-1.5 flex items-center justify-center rounded-[6px] bg-black/60 p-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.9)]">
                        <MiniLabelCanvas
                          cartridge={activeCartridge}
                          palette={palette.colors}
                          className="aspect-[120/76] w-full max-h-[96px]"
                        />
                      </div>

                      {/* Bottom Cartridge Pull Button + Embossed Arrow */}
                      <div className="relative z-10 flex items-center justify-between">
                        <span className="text-[8px] font-extrabold tracking-[0.14em] text-white/75 uppercase">
                          {activeCartridge.title}
                        </span>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={onPullOutCartridge}
                          className="cursor-pointer rounded border border-rose-400/40 bg-rose-500/20 px-2 py-0.5 text-[7.5px] font-extrabold tracking-[0.14em] text-rose-200 uppercase hover:bg-rose-500/35"
                        >
                          ▲ PULL OUT
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="relative z-10 mb-8 flex flex-col items-center text-center">
                      <span className="text-[10px] font-extrabold tracking-[0.18em] text-white/60 uppercase">
                        CARTRIDGE SLOT EMPTY
                      </span>
                      <span className="mt-1 text-[8px] tracking-[0.12em] text-white/35 uppercase">
                        SELECT A CARTRIDGE BELOW TO SLIDE IN
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* CARTRIDGE CARRY TRAY (Slide any cartridge straight into the rear bay) */}
            <div className="flex shrink-0 flex-col overflow-hidden rounded-[14px] border border-black/65 bg-black/32 p-2.5 shadow-[inset_0_3px_10px_rgba(0,0,0,0.55),0_1px_0_rgba(255,255,255,0.14)]">
              <div className="mb-2 flex items-center justify-between px-1">
                <span
                  className="text-[8.5px] font-extrabold tracking-[0.18em] uppercase"
                  style={{ color: chassis.textColor, textShadow: `0 1px 0 ${chassis.textShadow}` }}
                >
                  CARTRIDGE CASE // TAP TO SLIDE IN
                </span>
                <span className="text-[7.5px] font-bold tracking-[0.14em] text-white/60 uppercase">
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
                      className={`group flex cursor-pointer flex-col gap-1.5 rounded-[10px] border p-1.5 text-left transition-all hover:-translate-y-[2px] focus:outline-none ${
                        isSlotted
                          ? 'border-amber-400/80 bg-[#262A32] shadow-[0_0_0_1px_rgba(251,191,36,0.35)]'
                          : 'border-white/12 bg-[#1D2026]/95 hover:border-white/35'
                      }`}
                    >
                      <div
                        className="cartridge-ribs flex h-[12px] w-full items-center justify-between rounded-[3px] px-1.5"
                        style={{ backgroundColor: cart.shellColor ?? '#2E3138' }}
                      >
                        <span className="text-[6.5px] font-bold tracking-[0.12em] text-white/80">
                          {cart.code}
                        </span>
                        {isSlotted && (
                          <span className="h-[5px] w-[5px] rounded-full bg-amber-400" />
                        )}
                      </div>

                      <div className="rounded-[4px] bg-black/60 p-0.5">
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

            {/* Molded Rear Spec Plate & Battery Door Detail */}
            <div className="mt-2 flex shrink-0 items-center justify-between rounded-[8px] border border-black/35 bg-black/14 px-3 py-1.5 text-[7px] font-bold tracking-[0.16em] uppercase opacity-75">
              <span style={{ color: chassis.textColor }}>
                ANVIL &amp; ALTAR • MODEL POCKET-01
              </span>
              <span style={{ color: chassis.textColor }}>S/N AA-P01-0089 // 2-BIT</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
