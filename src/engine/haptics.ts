/**
 * Bulletproof cross-platform tactile haptic engine for POCKET-01.
 *
 * - iOS / Safari & Standalone PWAs: injects a persistent
 *   <input type="checkbox" switch id="haptic-switch"> paired with
 *   <label for="haptic-switch" id="haptic-label"> styled with
 *   position: fixed; opacity: 0; pointer-events: none; width: 1px; height: 1px;
 *   (NEVER display: none or visibility: hidden) and invokes label.click()
 *   synchronously inside pointerdown / touchend / detent handlers to trigger
 *   native iOS Taptic Engine feedback.
 * - Android & other browsers: triggers navigator.vibrate() with crisp pulses
 *   (12ms for button presses, 8ms for jog wheel detents, 5ms for soft release).
 */

export type HapticStyle = 'tick' | 'light' | 'medium' | 'heavy' | 'release';

const SWITCH_ID = 'haptic-switch';
const LABEL_ID = 'haptic-label';

let hasUserGesture = false;
let hapticsEnabled = true;

export function setHapticsEnabled(enabled: boolean): void {
  hapticsEnabled = enabled;
}

export function isHapticsEnabled(): boolean {
  return hapticsEnabled;
}

function detectIOS(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  return /iPad|iPhone|iPod/.test(ua) || touchMac;
}

const IS_IOS = detectIOS();

export function ensureHapticBridge(): void {
  if (typeof document === 'undefined' || !document.body) return;
  if (document.getElementById(SWITCH_ID) && document.getElementById(LABEL_ID)) return;

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = SWITCH_ID;
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');
  input.tabIndex = -1;
  Object.assign(input.style, {
    position: 'fixed',
    top: '0px',
    left: '0px',
    opacity: '0',
    pointerEvents: 'none',
    width: '1px',
    height: '1px',
    margin: '0',
    padding: '0',
    zIndex: '-1',
  });

  const label = document.createElement('label');
  label.id = LABEL_ID;
  label.htmlFor = SWITCH_ID;
  label.setAttribute('aria-hidden', 'true');
  Object.assign(label.style, {
    position: 'fixed',
    top: '0px',
    left: '0px',
    opacity: '0',
    pointerEvents: 'none',
    width: '1px',
    height: '1px',
    margin: '0',
    padding: '0',
    zIndex: '-1',
  });

  document.body.appendChild(input);
  document.body.appendChild(label);
}

export function unlockHaptics(): void {
  hasUserGesture = true;
  ensureHapticBridge();
}

function vibrateDurationFor(style: HapticStyle | number | number[]): number | number[] {
  if (typeof style === 'number' || Array.isArray(style)) return style;
  switch (style) {
    case 'tick':
      return 8;
    case 'release':
      return 5;
    case 'light':
      return 8;
    case 'medium':
      return 12;
    case 'heavy':
      return [14, 18, 10];
  }
}

/**
 * Synchronous cross-platform haptic trigger.
 * Call directly inside pointerdown / touchend / detent / click handlers.
 */
export function triggerHaptic(style: HapticStyle | number | number[] = 'medium'): void {
  if (!hapticsEnabled) return;
  ensureHapticBridge();

  // iOS Safari / Standalone PWA native Taptic Engine via switch checkbox label click
  if (IS_IOS) {
    const label = document.getElementById(LABEL_ID);
    if (label) {
      try {
        label.click();
      } catch {
        // ignore restricted environments
      }
    }
    return;
  }

  // Android / other platforms via Vibration API (guarded behind gesture so desktop Chromium never warns on wheel)
  if (!hasUserGesture) return;
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(vibrateDurationFor(style));
    }
  } catch {
    // ignore unsupported
  }
}

export const hapticEngine = {
  unlock: unlockHaptics,
  setEnabled: setHapticsEnabled,
  isEnabled: isHapticsEnabled,
  trigger: triggerHaptic,
  press: () => triggerHaptic('medium'),
  release: () => triggerHaptic('release'),
  tick: () => triggerHaptic('tick'),
  heavy: () => triggerHaptic('heavy'),
  pulse: (pattern: number | number[]) => triggerHaptic(pattern),
};
