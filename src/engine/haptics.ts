/**
 * Cross-platform tactile haptic engine for POCKET-01.
 * - iOS / Safari (including standalone PWA): programmatically toggles a hidden
 *   <input type="checkbox" switch> inside a <label> on synchronous user gestures
 *   to invoke native iOS Taptic Engine feedback.
 * - Android & other browsers: uses navigator.vibrate() with crisp press/release pulses.
 */

class DualHapticEngine {
  private iosLabel: HTMLLabelElement | null = null;
  private iosInput: HTMLInputElement | null = null;
  private isIOS = false;
  private unlocked = false;

  constructor() {
    if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
      const ua = navigator.userAgent || '';
      const touchMac = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
      this.isIOS = /iPad|iPhone|iPod/.test(ua) || touchMac;
    }
  }

  private ensureIOSSwitch(): void {
    if (this.iosLabel || typeof document === 'undefined') return;
    const label = document.createElement('label');
    label.setAttribute('aria-hidden', 'true');
    label.style.position = 'fixed';
    label.style.top = '-9999px';
    label.style.left = '-9999px';
    label.style.width = '1px';
    label.style.height = '1px';
    label.style.opacity = '0.001';
    label.style.pointerEvents = 'none';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.setAttribute('switch', '');
    input.tabIndex = -1;

    label.appendChild(input);
    document.body.appendChild(label);
    this.iosLabel = label;
    this.iosInput = input;
  }

  private triggerIOSTaptic(): void {
    this.ensureIOSSwitch();
    if (!this.iosLabel) return;
    try {
      this.iosLabel.click();
    } catch {
      // ignore restricted environments
    }
  }

  public unlock(): void {
    this.unlocked = true;
    if (this.isIOS) {
      this.ensureIOSSwitch();
    }
  }

  /** Trigger on tactile press-down */
  public press(): void {
    if (!this.unlocked) return;
    if (this.isIOS) {
      this.triggerIOSTaptic();
      return;
    }
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore unsupported
    }
  }

  /** Trigger on tactile release-up */
  public release(): void {
    if (!this.unlocked) return;
    if (this.isIOS) {
      // Subtle single switch toggle on release for iOS Taptic rebound
      this.triggerIOSTaptic();
      return;
    }
    try {
      navigator.vibrate?.(5);
    } catch {
      // ignore unsupported
    }
  }

  /** Trigger custom pattern (e.g., cartridge ka-chunk lock or game impact) */
  public pulse(pattern: number | number[]): void {
    if (!this.unlocked) return;
    if (this.isIOS) {
      this.triggerIOSTaptic();
      return;
    }
    try {
      navigator.vibrate?.(pattern);
    } catch {
      // ignore unsupported
    }
  }
}

export const hapticEngine = new DualHapticEngine();
