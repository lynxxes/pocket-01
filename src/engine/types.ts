export type Palette2Bit = [string, string, string, string]; // [Lightest, Light, Dark, Darkest]

export type ButtonName = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'select' | 'start';

export interface InputState {
  held: Record<ButtonName, boolean>;
  justPressed: Record<ButtonName, boolean>;
  justReleased: Record<ButtonName, boolean>;
  /** Discrete knurled jog wheel detent ticks this frame (+1 up, -1 down) */
  jogDelta: number;
  /** True on the frame the jog wheel is clicked inward */
  jogPressed: boolean;
}

export type BossThemeVariant = 'warden' | 'blight' | 'standard';

export type BgmTrackId =
  | 'title'
  | 'expedition'
  | 'room'
  | 'room-dark'
  | 'credits'
  | 'realm-1'
  | 'realm-2'
  | 'realm-3'
  | 'realm-4'
  | 'realm-5'
  | 'realm-6'
  | 'realm-7'
  | 'realm-8'
  | 'boss-warden'
  | 'boss-blight'
  | 'boss-standard'
  | 'scene-happy'
  | 'scene-surprise'
  | 'scene-suspense'
  | 'scene-sadness'
  | 'scene-reveal'
  | 'scene-true-ending';

export type MusicIntensity = 'normal' | 'boss' | 'act2' | 'act2-boss';

export interface AudioSynth {
  unlock: () => void;
  playButtonClick: (kind: 'action' | 'dpad' | 'pill' | 'sys') => void;
  playButtonRelease: (kind: 'action' | 'dpad' | 'pill' | 'sys') => void;
  playJogTick: (delta: 1 | -1) => void;
  playJogPress: (down: boolean) => void;
  playPowerSwitch: (on: boolean) => void;
  playPowerThump: () => void;
  playCartFrictionTick: () => void;
  playCartEject: () => void;
  playCartInsert: () => void;
  playBootChime: () => void;
  playTone: (
    freq: number,
    duration: number,
    wave?: OscillatorType,
    volume?: number,
    slideTo?: number,
  ) => void;
  playSpeechBlip: (pitch?: number) => void;
  playMoveCursor: () => void;
  playSelect: () => void;
  playCancel: () => void;
  playInvalid: () => void;
  playCombo: (combo: number) => void;
  playHit: (heavy?: boolean) => void;
  playHeal: () => void;
  playShield: () => void;
  playRelicSparkle: () => void;
  playLevelUp: () => void;
  playVictory: () => void;
  playVictoryFanfare: () => void;
  playGameOver: () => void;
  playBossTheme: (variant: BossThemeVariant) => void;
  startBgm: (track: BgmTrackId, intensity?: MusicIntensity) => void;
  setMusicIntensity: (intensity: MusicIntensity) => void;
  stopBgm: () => void;
  setSettings: (settings: AudioSettings) => void;
  getSettings: () => AudioSettings;
}

export interface CartridgeContext {
  palette: Palette2Bit;
  audio: AudioSynth;
  haptics: (pattern: number | number[]) => void;
  requestSave: () => void;
}

export interface Cartridge {
  id: string;
  code: string; // e.g., "AA-001"
  title: string;
  subtitle: string;
  playable: boolean;
  shellColor?: string;
  labelAccent?: string;
  renderLabelArt: (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    palette: Palette2Bit,
  ) => void;
  init: (ctx: CartridgeContext) => void;
  update: (dt: number, input: InputState) => void;
  render: (ctx: CanvasRenderingContext2D, palette: Palette2Bit) => void;
  serializeSave: () => unknown;
  loadSave: (data: unknown) => void;
  destroy: () => void;
}

export type ChassisTexture =
  | 'matte-grain'
  | 'brushed-metal'
  | 'translucent-pcb'
  | 'woodgrain'
  | 'carbon-weave';

export type ScreenDisplayTypeId =
  | 'dot-matrix'
  | 'matte-eink'
  | 'pocket-oled'
  | 'micro-crt'
  | 'clean-tft';

export interface UnifiedHardwareTheme {
  id: string;
  name: string;
  opticLabel: string;
  screenTypeId: ScreenDisplayTypeId;
  paletteName: string;
  colors: Palette2Bit;
  isDarkEmissive?: boolean;
  bodyBg: string;
  bodyGradientTop: string;
  bodyGradientBottom: string;
  bodyBorder: string;
  bezelBg: string;
  bezelBorder: string;
  textColor: string;
  textShadow: string;
  dpadBg: string;
  dpadBorder: string;
  btnABg: string;
  btnAText: string;
  btnBBg: string;
  btnBText: string;
  pillBg: string;
  pillText: string;
  slotBg: string;
  ledColor: string;
  ledGlow: string;
  speakerBg: string;
  texture: ChassisTexture;
  pcbTint?: string;
  swatch: string;
}

export interface AudioSettings {
  masterVolume: number; // 0 to 1
  bgmVolume: number; // 0 to 1 (independent music gain; never mutes mechanical Foley)
  sfxEnabled: boolean;
  bgmEnabled: boolean;
  lcdHumEnabled: boolean;
}

export interface ConsoleConfig {
  themeId: string;
  activeCartId: string | null;
  displayContrast: number; // -4..+4 hardware contrast / backlight trim
  pixelGridEnabled: boolean;
  hapticsEnabled: boolean;
  audio: AudioSettings;
}

export type ConsolePhase = 'off' | 'powering-off' | 'booting' | 'running' | 'empty-slot';

export const SCREEN_WIDTH = 240;
export const SCREEN_HEIGHT = 160;
