import React, { useEffect, useRef, useState } from 'react';
import { triggerHaptic, unlockHaptics } from '../engine/haptics';

interface KnurledJogWheelProps {
  /** 'right' on Front faceplate, 'left' mirrored on Rear backplate */
  side: 'right' | 'left';
  knurlOffset: number;
  onKnurlScroll: (deltaPx: number) => void;
  onJogTick: (delta: 1 | -1) => void;
  onJogPress: () => void;
  onJogPressStart?: () => void;
  onJogPressEnd?: () => void;
  className?: string;
}

const DETENT_PX = 14;
const PRESS_MAX_DURATION_MS = 180;
const PRESS_MAX_MOVE_PX = 6;

export const KnurledJogWheel: React.FC<KnurledJogWheelProps> = ({
  side,
  knurlOffset,
  onKnurlScroll,
  onJogTick,
  onJogPress,
  onJogPressStart,
  onJogPressEnd,
  className = '',
}) => {
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastYRef = useRef<number>(0);
  const totalMoveRef = useRef<number>(0);
  const detentAccumRef = useRef<number>(0);
  const pressFlashTimerRef = useRef<number | null>(null);

  const [depressed, setDepressed] = useState(false);

  useEffect(() => {
    return () => {
      if (pressFlashTimerRef.current !== null) {
        window.clearTimeout(pressFlashTimerRef.current);
      }
    };
  }, []);

  // Desktop mouse-wheel scrolling over the jog wheel
  useEffect(() => {
    const el = wheelRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (Math.abs(e.deltaY) < 1) return;
      const dir: 1 | -1 = e.deltaY < 0 ? 1 : -1;
      onKnurlScroll(dir > 0 ? -DETENT_PX : DETENT_PX);
      onJogTick(dir);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [onJogTick, onKnurlScroll]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic events
    }

    // Immediate synchronous haptic grab tick on pointerdown
    unlockHaptics();
    triggerHaptic('tick');

    startTimeRef.current = performance.now();
    lastYRef.current = e.clientY;
    totalMoveRef.current = 0;
    detentAccumRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const dy = e.clientY - lastYRef.current;
    if (dy === 0) return;
    lastYRef.current = e.clientY;
    totalMoveRef.current += Math.abs(dy);
    detentAccumRef.current += dy;

    // 1:1 visual knurl texture scroll synced directly to thumb movement
    onKnurlScroll(dy);

    // Fire discrete mechanical detent ticks + haptics every 14px of vertical travel
    while (detentAccumRef.current <= -DETENT_PX) {
      detentAccumRef.current += DETENT_PX;
      triggerHaptic('tick');
      onJogTick(1); // Rolling UP -> +1
    }
    while (detentAccumRef.current >= DETENT_PX) {
      detentAccumRef.current -= DETENT_PX;
      triggerHaptic('tick');
      onJogTick(-1); // Rolling DOWN -> -1
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    pointerIdRef.current = null;

    const elapsed = performance.now() - startTimeRef.current;
    if (elapsed < PRESS_MAX_DURATION_MS && totalMoveRef.current < PRESS_MAX_MOVE_PX) {
      // Crisp inward metallic press (JOG_PRESS) with synchronous haptic pulse
      setDepressed(true);
      triggerHaptic('medium');
      onJogPressStart?.();
      onJogPress();
      if (pressFlashTimerRef.current !== null) {
        window.clearTimeout(pressFlashTimerRef.current);
      }
      pressFlashTimerRef.current = window.setTimeout(() => {
        setDepressed(false);
        onJogPressEnd?.();
        pressFlashTimerRef.current = null;
      }, 115);
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
  };

  const isRight = side === 'right';
  const inwardShift = depressed
    ? isRight
      ? 'translateX(-2.5px)'
      : 'translateX(2.5px)'
    : 'translateX(0px)';

  return (
    <div
      ref={wheelRef}
      role="slider"
      aria-label="Knurled Jog Wheel"
      aria-orientation="vertical"
      aria-valuenow={Math.round(knurlOffset)}
      tabIndex={0}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerCancel}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          unlockHaptics();
          triggerHaptic('tick');
          onKnurlScroll(-DETENT_PX);
          onJogTick(1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          unlockHaptics();
          triggerHaptic('tick');
          onKnurlScroll(DETENT_PX);
          onJogTick(-1);
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          unlockHaptics();
          triggerHaptic('medium');
          onJogPressStart?.();
          onJogPress();
          window.setTimeout(() => onJogPressEnd?.(), 100);
        }
      }}
      className={`group cursor-ns-resize touch-none select-none py-[14px] ${
        isRight ? 'pr-[10px] pl-[14px]' : 'pr-[14px] pl-[10px]'
      } focus:outline-none ${className}`}
    >
      {/* Deep Dark Machined Recessed Cutout Pocket */}
      <div
        className={`relative flex h-[66px] w-[22px] items-center overflow-visible border border-black/90 bg-[#0A0B0D] py-[3px] shadow-[inset_0_7px_12px_rgba(0,0,0,0.98),inset_0_-7px_12px_rgba(0,0,0,0.98)] ${
          isRight
            ? 'justify-end rounded-l-[8px] border-r-0 pl-[4px] shadow-[inset_4px_0_9px_rgba(0,0,0,0.95),inset_0_6px_10px_rgba(0,0,0,0.95),-1px_0_0_rgba(255,255,255,0.16)]'
            : 'justify-start rounded-r-[8px] border-l-0 pr-[4px] shadow-[inset_-4px_0_9px_rgba(0,0,0,0.95),inset_0_6px_10px_rgba(0,0,0,0.95),1px_0_0_rgba(255,255,255,0.16)]'
        }`}
      >
        {/* Protruding Precision-Machined Brushed Steel Knurled Cylinder */}
        <div
          style={{ transform: inwardShift }}
          className={`relative h-[58px] w-[19px] overflow-hidden border border-black/80 transition-transform duration-75 ${
            isRight ? '-mr-[3.5px] rounded-[4px]' : '-ml-[3.5px] rounded-[4px]'
          } ${
            depressed
              ? 'shadow-[0_0_3px_rgba(0,0,0,0.95),inset_0_0_4px_rgba(0,0,0,0.75)]'
              : isRight
                ? 'shadow-[-2px_3px_7px_rgba(0,0,0,0.85),2px_0_4px_rgba(0,0,0,0.55)]'
                : 'shadow-[2px_3px_7px_rgba(0,0,0,0.85),-2px_0_4px_rgba(0,0,0,0.55)]'
          }`}
        >
          <div className="jog-metal-cylinder absolute inset-0" />
          <div
            className="jog-knurl-pattern absolute inset-0"
            style={{ backgroundPositionY: `${knurlOffset}px` }}
          />
          <div className="jog-cylinder-shading pointer-events-none absolute inset-0" />
          <div
            className={`pointer-events-none absolute inset-y-0 w-[2px] bg-white/25 ${
              isRight ? 'right-0' : 'left-0'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
