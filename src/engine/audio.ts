import type { AudioSettings, AudioSynth } from './types';

type BgmTrack = 'title' | 'expedition' | 'room';

/**
 * Tiny 0.1s silent 8kHz 8-bit mono PCM WAV (valid RIFF/WAVE header + silence bytes).
 * Playing this via an unmuted HTML5 <audio playsinline loop> element on first user
 * gesture locks iOS Safari into the Media/Playback audio session so all Web Audio API
 * sound effects & chiptunes bypass the physical iPhone silent/ringer switch.
 */
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

const NOTE_FREQ: Record<string, number> = {
  C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196.0, A3: 220.0, B3: 246.94,
  C4: 261.63, D4: 293.66, Eb4: 311.13, E4: 329.63, F4: 349.23, Fs4: 369.99, G4: 392.0, Ab4: 415.3, A4: 440.0, Bb4: 466.16, B4: 493.88,
  C5: 523.25, D5: 587.33, Eb5: 622.25, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.0, B5: 987.77,
  C6: 1046.5, D6: 1174.66, E6: 1318.51, G6: 1567.98, B6: 1975.53,
};

const BGM_PATTERNS: Record<
  BgmTrack,
  { tempoMs: number; lead: (string | null)[]; bass: (string | null)[] }
> = {
  title: {
    tempoMs: 240,
    lead: [
      'E5', null, 'G5', 'A5', 'B5', null, 'A5', 'G5',
      'E5', null, 'D5', 'E5', 'G5', null, null, null,
      'A5', null, 'G5', 'E5', 'D5', null, 'E5', 'G5',
      'E5', null, 'D5', 'B4', 'C5', null, null, null,
    ],
    bass: [
      'C3', null, 'G3', null, 'A3', null, 'E3', null,
      'F3', null, 'C3', null, 'G3', null, 'D3', null,
      'A3', null, 'E3', null, 'F3', null, 'C3', null,
      'G3', null, 'G3', null, 'C3', null, null, null,
    ],
  },
  expedition: {
    tempoMs: 185,
    lead: [
      'D5', 'F5', 'A5', null, 'G5', 'F5', 'E5', 'D5',
      'C5', 'E5', 'G5', null, 'F5', 'E5', 'D5', null,
      'Bb4', 'D5', 'F5', 'A5', 'G5', null, 'E5', 'C5',
      'D5', null, 'A4', 'C5', 'D5', null, null, null,
    ],
    bass: [
      'D3', null, 'A3', null, 'D3', null, 'A3', null,
      'C3', null, 'G3', null, 'C3', null, 'G3', null,
      'F3', null, 'C3', null, 'G3', null, 'A3', null,
      'D3', null, 'A3', null, 'D3', null, null, null,
    ],
  },
  room: {
    tempoMs: 310,
    lead: [
      'G4', null, 'B4', 'D5', 'E5', null, 'D5', null,
      'C5', null, 'B4', 'A4', 'G4', null, null, null,
      'E5', null, 'D5', 'B4', 'A4', null, 'B4', 'D5',
      'C5', null, 'A4', 'G4', 'G4', null, null, null,
    ],
    bass: [
      'G3', null, 'D3', null, 'E3', null, 'B3', null,
      'C3', null, 'G3', null, 'D3', null, 'G3', null,
      'C3', null, 'G3', null, 'D3', null, 'G3', null,
      'A3', null, 'D3', null, 'G3', null, null, null,
    ],
  },
};

export class PocketAudioEngine implements AudioSynth {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private silentLoopEl: HTMLAudioElement | null = null;
  private playbackSessionLocked = false;

  private humOsc1: OscillatorNode | null = null;
  private humOsc2: OscillatorNode | null = null;
  private humGain: GainNode | null = null;
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private currentTrack: BgmTrack | null = null;

  private settings: AudioSettings = {
    masterVolume: 0.72,
    sfxEnabled: true,
    bgmEnabled: true,
    lcdHumEnabled: false,
  };

  /**
   * Forces iOS Safari / standalone PWA into the Media/Playback audio session so
   * Web Audio API sounds bypass the physical ringer/silent switch.
   */
  private activateIOSPlaybackSession(): void {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') return;

    // 1. Modern Safari Audio Session API (iOS 17+)
    try {
      const nav = navigator as Navigator & { audioSession?: { type: string } };
      if ('audioSession' in nav && nav.audioSession) {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // ignore unsupported
    }

    // 2. HTML5 <audio playsinline loop> silent WAV carrier for universal iOS silent-switch bypass
    if (!this.silentLoopEl && typeof document !== 'undefined') {
      const el = document.createElement('audio');
      el.src = SILENT_WAV_DATA_URI;
      el.loop = true;
      el.muted = false;
      el.volume = 1.0;
      el.preload = 'auto';
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
      el.setAttribute('aria-hidden', 'true');
      el.style.display = 'none';
      document.body?.appendChild(el);
      this.silentLoopEl = el;
    }

    if (this.silentLoopEl && (!this.playbackSessionLocked || this.silentLoopEl.paused)) {
      const p = this.silentLoopEl.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          this.playbackSessionLocked = true;
        }).catch(() => {
          // Will retry on next synchronous user gesture
        });
      }
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      this.ctx = new Ctx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.masterVolume;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      if (this.settings.lcdHumEnabled) {
        this.startHumNodes();
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 0.6;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public unlock(): void {
    this.activateIOSPlaybackSession();
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume();
    }
  }

  public setSettings(next: AudioSettings): void {
    this.settings = { ...next };
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        Math.max(0, Math.min(1, next.masterVolume)),
        this.ctx.currentTime,
        0.02,
      );
    }
    if (next.lcdHumEnabled) {
      this.startHumNodes();
    } else {
      this.stopHumNodes();
    }
    if (!next.bgmEnabled) {
      this.clearBgmTimer();
    } else if (this.currentTrack && this.bgmTimer === null) {
      this.scheduleBgmLoop();
    }
  }

  public getSettings(): AudioSettings {
    return { ...this.settings };
  }

  private startHumNodes(): void {
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || this.humGain) return;
    const gain = ctx.createGain();
    gain.gain.value = 0.008;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 180;
    filter.Q.value = 2.4;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.value = 60;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 120.4;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    osc1.start();
    osc2.start();
    this.humOsc1 = osc1;
    this.humOsc2 = osc2;
    this.humGain = gain;
  }

  private stopHumNodes(): void {
    try {
      this.humOsc1?.stop();
      this.humOsc2?.stop();
      this.humGain?.disconnect();
    } catch {
      // ignore
    }
    this.humOsc1 = null;
    this.humOsc2 = null;
    this.humGain = null;
  }

  private playNoiseBurst(
    duration: number,
    filterFreq: number,
    filterType: BiquadFilterType,
    volume: number,
    delay = 0,
    q = 1.5,
    endFreq?: number,
  ): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    if (endFreq !== undefined) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    filter.Q.value = q;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start(now);
    src.stop(now + duration + 0.015);
  }

  public playTone(
    freq: number,
    duration: number,
    wave: OscillatorType = 'square',
    volume = 0.14,
    slideTo?: number,
    delay = 0,
  ): void {
    if (!this.settings.sfxEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);

    osc.start(now);
    osc.stop(now + duration + 0.015);
  }

  // --- Mechanical Hardware Foley (Distinct Press-Down & Release-Up) ---

  public playButtonClick(kind: 'action' | 'dpad' | 'pill' | 'sys'): void {
    if (!this.settings.sfxEnabled) return;
    if (kind === 'action') {
      // A / B: Snappy, higher-pitched micro-switch click on press-down
      this.playNoiseBurst(0.018, 3900, 'bandpass', 0.2, 0, 2.8);
      this.playTone(1720, 0.016, 'triangle', 0.09, 760);
      this.playTone(320, 0.015, 'sine', 0.065, 150);
    } else if (kind === 'dpad') {
      // D-Pad: Crisp, low-pitched conductive rubber membrane thump on press-down
      this.playNoiseBurst(0.028, 620, 'lowpass', 0.17, 0, 1.1);
      this.playTone(168, 0.028, 'sine', 0.135, 74);
      this.playNoiseBurst(0.012, 1900, 'bandpass', 0.065, 0, 1.8);
    } else if (kind === 'pill') {
      // Select / Start: Muted, soft matte-silicone press
      this.playNoiseBurst(0.024, 780, 'lowpass', 0.11, 0, 1.0);
      this.playTone(215, 0.024, 'sine', 0.09, 118);
    } else {
      // Recessed metallic SYS tack switch
      this.playNoiseBurst(0.016, 4400, 'highpass', 0.16, 0, 2.2);
      this.playTone(2250, 0.014, 'square', 0.05, 1300);
    }
  }

  public playButtonRelease(kind: 'action' | 'dpad' | 'pill' | 'sys'): void {
    if (!this.settings.sfxEnabled) return;
    if (kind === 'action') {
      this.playNoiseBurst(0.014, 2850, 'bandpass', 0.08, 0, 2.4);
      this.playTone(980, 0.014, 'triangle', 0.045, 1420);
    } else if (kind === 'dpad') {
      this.playNoiseBurst(0.016, 1150, 'bandpass', 0.06, 0, 1.6);
      this.playTone(280, 0.014, 'sine', 0.045, 200);
    } else if (kind === 'pill') {
      this.playNoiseBurst(0.014, 900, 'lowpass', 0.045, 0, 1.0);
    } else {
      this.playNoiseBurst(0.012, 3200, 'highpass', 0.055, 0, 2.0);
    }
  }

  public playJogTick(delta: 1 | -1): void {
    if (!this.settings.sfxEnabled) return;
    // Sharp, low-latency directional metallic rotary encoder detent tick
    const pitchBase = delta > 0 ? 2950 : 2280;
    const pingEnd = delta > 0 ? 1920 : 1420;
    const filterFreq = delta > 0 ? 4600 : 3500;
    this.playNoiseBurst(0.01, filterFreq, 'bandpass', 0.18, 0, 3.8);
    this.playTone(pitchBase, 0.012, 'triangle', 0.09, pingEnd);
    this.playTone(delta > 0 ? 520 : 410, 0.011, 'sine', 0.065, delta > 0 ? 310 : 220);
  }

  public playJogPress(down: boolean): void {
    if (!this.settings.sfxEnabled) return;
    if (down) {
      this.playNoiseBurst(0.02, 4100, 'bandpass', 0.23, 0, 3.0);
      this.playTone(1580, 0.018, 'triangle', 0.11, 640);
      this.playTone(260, 0.024, 'sine', 0.14, 108);
    } else {
      this.playNoiseBurst(0.014, 3100, 'bandpass', 0.09, 0, 2.6);
      this.playTone(1120, 0.014, 'triangle', 0.05, 1540);
    }
  }

  public playPowerSwitch(on: boolean): void {
    if (!this.settings.sfxEnabled) return;
    // Heavy mechanical slide-switch CLACK
    this.playNoiseBurst(0.028, on ? 2900 : 2100, 'bandpass', 0.26, 0, 2.6);
    this.playTone(on ? 460 : 350, 0.032, 'triangle', 0.16, on ? 920 : 165);
    this.playTone(125, 0.04, 'sine', 0.19, 62, 0.008);

    if (on) {
      // Warm capacitor charge hum swell leading into 2-bit boot
      this.playTone(105, 0.28, 'sine', 0.075, 230, 0.045);
      this.playTone(210, 0.24, 'triangle', 0.035, 460, 0.055);
    } else {
      // Soft power-down capacitor discharge tone
      this.playTone(340, 0.28, 'sine', 0.095, 42, 0.025);
      this.playNoiseBurst(0.16, 950, 'lowpass', 0.06, 0.02, 1.2, 120);
    }
  }

  public playPowerThump(): void {
    if (!this.settings.sfxEnabled) return;
    this.playTone(88, 0.14, 'sine', 0.2, 38);
    this.playNoiseBurst(0.045, 220, 'lowpass', 0.09, 0, 0.8);
  }

  public playCartFrictionTick(): void {
    if (!this.settings.sfxEnabled) return;
    this.playNoiseBurst(0.04, 1550, 'bandpass', 0.06, 0, 1.8, 1250);
  }

  public playCartEject(): void {
    if (!this.settings.sfxEnabled) return;
    this.playNoiseBurst(0.024, 3100, 'bandpass', 0.2, 0, 2.6);
    this.playTone(620, 0.026, 'triangle', 0.1, 310);
    this.playNoiseBurst(0.18, 1200, 'bandpass', 0.14, 0.03, 1.5, 2100);
    this.playTone(210, 0.15, 'triangle', 0.06, 480, 0.035);
  }

  public playCartInsert(): void {
    if (!this.settings.sfxEnabled) return;
    this.playNoiseBurst(0.15, 1650, 'bandpass', 0.13, 0, 1.5, 920);
    this.playTone(340, 0.12, 'triangle', 0.055, 160, 0);
    this.playNoiseBurst(0.022, 2700, 'bandpass', 0.21, 0.135, 2.8);
    this.playTone(540, 0.022, 'triangle', 0.12, 240, 0.135);
    this.playNoiseBurst(0.055, 480, 'lowpass', 0.28, 0.165, 1.0);
    this.playTone(132, 0.11, 'sine', 0.3, 44, 0.165);
    this.playNoiseBurst(0.018, 3600, 'bandpass', 0.19, 0.185, 3.2);
  }

  public playBootChime(): void {
    if (!this.settings.sfxEnabled) return;
    // Original crisp rising two-tone harmonic 2-bit startup jingle (A5 -> E6 + octave sparkle)
    this.playTone(NOTE_FREQ.A5, 0.11, 'square', 0.16, undefined, 0);
    this.playTone(NOTE_FREQ.E6, 0.46, 'square', 0.15, undefined, 0.105);
    this.playTone(NOTE_FREQ.E6 * 1.5, 0.22, 'triangle', 0.065, undefined, 0.115);
  }

  // --- 8-Bit Game Audio ---

  public playMoveCursor(): void {
    this.playTone(540, 0.032, 'square', 0.06, 610);
  }

  public playSelect(): void {
    this.playTone(660, 0.05, 'square', 0.09, undefined, 0);
    this.playTone(880, 0.07, 'square', 0.09, undefined, 0.045);
  }

  public playCancel(): void {
    this.playTone(440, 0.05, 'square', 0.08, 280);
  }

  public playInvalid(): void {
    this.playTone(170, 0.08, 'sawtooth', 0.1, 130, 0);
    this.playTone(140, 0.1, 'sawtooth', 0.09, 110, 0.085);
  }

  public playCombo(combo: number): void {
    const scale = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66];
    const idx = Math.min(scale.length - 1, Math.max(0, combo - 1));
    const root = scale[idx];
    this.playTone(root, 0.08, 'square', 0.12, undefined, 0);
    this.playTone(root * 1.25, 0.09, 'square', 0.11, undefined, 0.055);
    this.playTone(root * 1.5, 0.14, 'triangle', 0.12, undefined, 0.11);
  }

  public playHit(heavy = false): void {
    this.playNoiseBurst(heavy ? 0.15 : 0.09, heavy ? 420 : 880, 'lowpass', heavy ? 0.22 : 0.16, 0, 1.0);
    this.playTone(heavy ? 140 : 210, heavy ? 0.14 : 0.08, 'square', 0.13, 52);
  }

  public playHeal(): void {
    this.playTone(523.25, 0.07, 'triangle', 0.13, undefined, 0);
    this.playTone(659.25, 0.07, 'triangle', 0.13, undefined, 0.06);
    this.playTone(783.99, 0.14, 'triangle', 0.13, undefined, 0.12);
  }

  public playShield(): void {
    this.playTone(330, 0.06, 'square', 0.1, 495, 0);
    this.playTone(495, 0.1, 'triangle', 0.11, undefined, 0.055);
  }

  public playRelicSparkle(): void {
    const notes = [659.25, 783.99, 987.77, 1318.51];
    notes.forEach((n, i) => {
      this.playTone(n, 0.11, 'square', 0.09, undefined, i * 0.055);
    });
  }

  public playLevelUp(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 987.77, 1046.5];
    const times = [0, 0.08, 0.16, 0.24, 0.36, 0.44];
    notes.forEach((n, i) => {
      this.playTone(n, i === notes.length - 1 ? 0.28 : 0.09, 'square', 0.13, undefined, times[i]);
    });
  }

  public playVictory(): void {
    const notes = [587.33, 659.25, 783.99, 1174.66];
    notes.forEach((n, i) => {
      this.playTone(n, i === 3 ? 0.26 : 0.08, 'square', 0.12, undefined, i * 0.075);
    });
  }

  public playGameOver(): void {
    const notes = [392.0, 349.23, 329.63, 261.63];
    notes.forEach((n, i) => {
      this.playTone(n, i === 3 ? 0.36 : 0.14, 'square', 0.11, undefined, i * 0.14);
    });
  }

  // --- Cozy Chiptune BGM Sequencer ---

  public startBgm(track: BgmTrack): void {
    if (this.currentTrack === track && this.bgmTimer !== null) return;
    this.currentTrack = track;
    this.bgmStep = 0;
    this.clearBgmTimer();
    if (!this.settings.bgmEnabled) return;
    this.scheduleBgmLoop();
  }

  public stopBgm(): void {
    this.currentTrack = null;
    this.clearBgmTimer();
  }

  private clearBgmTimer(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private scheduleBgmLoop(): void {
    if (!this.currentTrack) return;
    const pattern = BGM_PATTERNS[this.currentTrack];
    this.clearBgmTimer();
    this.bgmTimer = window.setInterval(() => {
      if (!this.settings.bgmEnabled || !this.currentTrack) return;
      if (!this.ctx || this.ctx.state !== 'running' || !this.masterGain) return;
      const p = BGM_PATTERNS[this.currentTrack];
      const idx = this.bgmStep % p.lead.length;
      const leadNote = p.lead[idx];
      const bassNote = p.bass[idx];
      const now = this.ctx.currentTime;

      if (leadNote && NOTE_FREQ[leadNote]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(NOTE_FREQ[leadNote], now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.032, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (p.tempoMs / 1000) * 0.85);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + (p.tempoMs / 1000) * 0.9);
      }

      if (bassNote && NOTE_FREQ[bassNote]) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(NOTE_FREQ[bassNote], now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.048, now + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, now + (p.tempoMs / 1000) * 0.9);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now);
        osc.stop(now + (p.tempoMs / 1000) * 0.95);
      }

      this.bgmStep = (this.bgmStep + 1) % p.lead.length;
    }, pattern.tempoMs);
  }
}

export const audioEngine = new PocketAudioEngine();
