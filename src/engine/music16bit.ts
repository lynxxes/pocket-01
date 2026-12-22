import type { BgmTrackId, MusicIntensity } from './types';

type InstrumentPatch = 'flute' | 'strings' | 'harp' | 'brass' | 'bell' | 'bass';
type PercHit = 'K' | 'S' | 'H' | 'T' | 'C' | 'k' | 'h';

interface MusicalTrack {
  /** Base step duration in seconds (eighth note or 6/8 eighth note) */
  stepSec: number;
  /** Optional loop start step (allows one-shot intros like SURPRISE orchestral stinger) */
  loopStart?: number;
  /** Subtle rubato micro-timing variance for expressive ballads */
  rubato?: boolean;
  /** Lead instrument patch */
  leadPatch: InstrumentPatch;
  /** Arpeggio / counter instrument patch */
  arpPatch: InstrumentPatch;
  /** Pad chord patch */
  padPatch: InstrumentPatch;
  /** Main melody (Section A + Section B) */
  lead: (string | null)[];
  /** Counter-melody / harp arpeggio */
  arp: (string | null)[];
  /** Harmonic chord bed (array of note names triggered on chord changes) */
  chords: (string[] | null)[];
  /** FM synth bassline */
  bass: (string | null)[];
  /** Base 16-bit percussion pattern */
  perc: (PercHit | null)[];
  /** Layered boss percussion (added seamlessly on 'boss' & 'act2-boss' without resetting phrase) */
  bossPerc?: (PercHit | null)[];
  /** Act II Heroic Reprise soaring counter-melody (layered in Act II) */
  act2Counter?: (string | null)[];
  /** Act II speed multiplier (e.g. 0.90 = slightly brisker heroic tempo) */
  act2Speed?: number;
}

const NOTE_SEMITONES: Record<string, number> = {
  C: 0,
  Cs: 1,
  Db: 1,
  D: 2,
  Ds: 3,
  Eb: 3,
  E: 4,
  F: 5,
  Fs: 6,
  Gb: 6,
  G: 7,
  Gs: 8,
  Ab: 8,
  A: 9,
  As: 10,
  Bb: 10,
  B: 11,
};

function noteToFreq(note: string): number {
  const m = /^([A-G][sb]?)(\d)$/.exec(note);
  if (!m) return 440;
  const semi = NOTE_SEMITONES[m[1]] ?? 0;
  const oct = Number(m[2]);
  const midi = (oct + 1) * 12 + semi;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Expands a concise chord map `{ step: ['C4','E4','G4'] }` into a fixed-length array */
function makeChords(len: number, entries: Record<number, string[]>): (string[] | null)[] {
  const arr: (string[] | null)[] = new Array(len).fill(null);
  for (const [k, v] of Object.entries(entries)) {
    const idx = Number(k);
    if (idx >= 0 && idx < len) arr[idx] = v;
  }
  return arr;
}

/** Parses a compact percussion string (`.` = rest) into PercHit[] */
function makePerc(pattern: string): (PercHit | null)[] {
  return pattern.split('').map((ch) => (ch === '.' ? null : (ch as PercHit)));
}

/** Default driving 16-bit Boss Percussion layer (64 steps) */
const BOSS_PERC_64 = makePerc(
  'K.H.S.HKT.H.S.H.K.H.S.HKT.H.S.TSK.H.S.HKT.H.S.H.K.H.S.H.T.T.S.TS',
);
const BOSS_PERC_48 = makePerc('K.H.H.S.H.H.T.H.K.S.H.TSK.H.H.S.H.H.T.H.K.S.T.TS');

// ============================================================================
// STRUCTURED 16-BIT JRPG COMPOSITIONS (A + B SECTIONS, REAL CHORD PROGRESSIONS)
// ============================================================================

const TRACKS: Record<BgmTrackId, MusicalTrack> = {
  // --------------------------------------------------------------------------
  // REALM 1: SUNLIT VALE — Bright, Adventurous C Major Harp & Flute Main Motif
  // Progression: A: C - G - Am - Em | B: F - C - Dm - G
  // --------------------------------------------------------------------------
  'realm-1': {
    stepSec: 0.165,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    act2Speed: 0.91,
    lead: [
      // Section A (Iconic sunlit main motif)
      'G4', null, 'C5', 'D5', 'E5', null, 'G5', 'E5',
      'D5', null, 'B4', 'C5', 'D5', null, null, null,
      'C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'G5', null, 'E5', 'D5', 'E5', null, null, null,
      // Section B (Soaring lyrical lift)
      'A5', null, 'G5', 'F5', 'E5', null, 'C5', 'D5',
      'E5', null, 'G5', 'E5', 'C5', null, null, null,
      'D5', null, 'E5', 'F5', 'A5', null, 'G5', 'F5',
      'E5', null, 'D5', 'B4', 'C5', null, null, null,
    ],
    arp: [
      'C4', 'E4', 'G4', 'C5', 'G4', 'E4', 'C4', 'E4',
      'G3', 'B3', 'D4', 'G4', 'D4', 'B3', 'G3', 'B3',
      'A3', 'C4', 'E4', 'A4', 'E4', 'C4', 'A3', 'C4',
      'E3', 'G3', 'B3', 'E4', 'B3', 'G3', 'E3', 'G3',
      'F3', 'A3', 'C4', 'F4', 'C4', 'A3', 'F3', 'A3',
      'C4', 'E4', 'G4', 'C5', 'G4', 'E4', 'C4', 'E4',
      'D3', 'F3', 'A3', 'D4', 'A3', 'F3', 'D3', 'F3',
      'G3', 'B3', 'D4', 'G4', 'F4', 'D4', 'B3', 'G3',
    ],
    chords: makeChords(64, {
      0: ['C4', 'E4', 'G4'],
      8: ['G3', 'B3', 'D4'],
      16: ['A3', 'C4', 'E4'],
      24: ['E3', 'G3', 'B3'],
      32: ['F3', 'A3', 'C4'],
      40: ['C4', 'E4', 'G4'],
      48: ['D3', 'F3', 'A3'],
      56: ['G3', 'B3', 'D4'],
    }),
    bass: [
      'C2', null, null, 'G2', 'C3', null, 'G2', null,
      'G2', null, null, 'D2', 'G2', null, 'B2', null,
      'A2', null, null, 'E2', 'A2', null, 'C3', null,
      'E2', null, null, 'B2', 'E2', null, 'G2', null,
      'F2', null, null, 'C3', 'F2', null, 'A2', null,
      'C2', null, null, 'G2', 'C3', null, 'E2', null,
      'D2', null, null, 'A2', 'D3', null, 'F2', null,
      'G2', null, 'D2', null, 'G2', null, 'B2', null,
    ],
    perc: makePerc(
      'k..h..h.k..h..h.k..h..h.k..h.h..k..h..h.k..h..h.k..h..h.k..h.sh.',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      null, null, 'E5', null, 'G5', null, 'C6', null,
      'B5', null, 'G5', null, 'D5', null, 'G5', null,
      null, null, 'C6', null, 'E6', null, 'C6', null,
      'B5', null, 'G5', null, 'B5', null, null, null,
      'C6', null, 'A5', null, 'G5', null, 'E5', null,
      'G5', null, 'C6', null, 'E6', null, 'C6', null,
      'F5', null, 'A5', null, 'C6', null, 'B5', null,
      'G5', null, 'F5', null, 'E5', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 2: TIDEGLASS COAST — Breezy 6/8 Maritime G Major Shimmering Waves
  // 48 steps (8 bars of 6/8): G - D - Em - C | Am - G - C - D
  // --------------------------------------------------------------------------
  'realm-2': {
    stepSec: 0.165,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    act2Speed: 0.9,
    lead: [
      // Section A (Rolling 6/8 sea breeze)
      'D5', null, 'G5', 'A5', 'B5', 'A5',
      'G5', null, 'F5', 'Fs5', 'D5', null,
      'E5', null, 'G5', 'B5', 'A5', 'G5',
      'E5', null, 'D5', 'C5', null, null,
      // Section B (Horizon crest)
      'C5', 'D5', 'E5', 'A5', 'G5', 'E5',
      'D5', null, 'B4', 'G5', 'D5', null,
      'E5', 'Fs5', 'G5', 'C6', 'B5', 'A5',
      'A5', null, 'G5', 'Fs5', 'G5', null,
    ],
    arp: [
      'G3', 'B3', 'D4', 'G4', 'D4', 'B3',
      'D3', 'Fs3', 'A3', 'D4', 'A3', 'Fs3',
      'E3', 'G3', 'B3', 'E4', 'B3', 'G3',
      'C3', 'E3', 'G3', 'C4', 'G3', 'E3',
      'A3', 'C4', 'E4', 'A4', 'E4', 'C4',
      'G3', 'B3', 'D4', 'G4', 'D4', 'B3',
      'C3', 'E3', 'G3', 'C4', 'G3', 'E3',
      'D3', 'Fs3', 'A3', 'D4', 'C4', 'A3',
    ],
    chords: makeChords(48, {
      0: ['G3', 'B3', 'D4'],
      6: ['D3', 'Fs3', 'A3'],
      12: ['E3', 'G3', 'B3'],
      18: ['C3', 'E3', 'G3'],
      24: ['A3', 'C4', 'E4'],
      30: ['G3', 'B3', 'D4'],
      36: ['C3', 'E3', 'G3'],
      42: ['D3', 'Fs3', 'A3'],
    }),
    bass: [
      'G2', null, null, 'D2', null, null,
      'D2', null, null, 'A2', null, null,
      'E2', null, null, 'B2', null, null,
      'C2', null, null, 'G2', null, null,
      'A2', null, null, 'E2', null, null,
      'G2', null, null, 'D2', null, null,
      'C2', null, null, 'G2', null, null,
      'D2', null, 'A2', 'D2', null, null,
    ],
    perc: makePerc('k..h.hk..h.hk..h.hk..h.sk..h.hk..h.hk..h.hk..s.h'),
    bossPerc: BOSS_PERC_48,
    act2Counter: [
      'B5', null, null, 'D6', null, null,
      'A5', null, null, 'Fs5', null, null,
      'G5', null, null, 'B5', null, null,
      'G5', null, 'E5', null, null, null,
      'E5', null, 'A5', 'C6', null, null,
      'B5', null, null, 'D6', null, null,
      'C6', null, 'B5', 'A5', null, null,
      'D6', null, null, 'B5', null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 3: AMBER STEPPES — Wide, Heroic D Mixolydian Brass & Driving Bass
  // Progression: D - C - G - D | Bm - A - G - A
  // --------------------------------------------------------------------------
  'realm-3': {
    stepSec: 0.16,
    leadPatch: 'brass',
    arpPatch: 'harp',
    padPatch: 'strings',
    act2Speed: 0.9,
    lead: [
      // Section A (Open sunlit plains fanfare)
      'D5', null, 'A4', 'D5', 'E5', null, 'Fs5', null,
      'E5', 'D5', 'C5', null, 'G4', null, null, null,
      'G4', null, 'B4', 'D5', 'G5', null, 'Fs5', 'E5',
      'D5', null, 'A4', null, 'D5', null, null, null,
      // Section B (Winds across the monoliths)
      'Fs5', null, 'E5', 'D5', 'B4', null, 'D5', 'Fs5',
      'E5', null, 'Cs5', 'A4', 'E5', null, null, null,
      'G5', null, 'Fs5', 'E5', 'D5', null, 'B4', 'D5',
      'E5', null, 'Fs5', 'E5', 'D5', null, null, null,
    ],
    arp: [
      'D4', null, 'A4', 'D4', 'Fs4', null, 'A4', null,
      'C4', null, 'G4', 'C4', 'E4', null, 'G4', null,
      'G3', null, 'D4', 'G3', 'B3', null, 'D4', null,
      'D4', null, 'A4', 'D4', 'Fs4', null, 'A4', null,
      'B3', null, 'Fs4', 'B3', 'D4', null, 'Fs4', null,
      'A3', null, 'E4', 'A3', 'Cs4', null, 'E4', null,
      'G3', null, 'D4', 'G3', 'B3', null, 'D4', null,
      'A3', null, 'E4', 'G4', 'Fs4', null, 'E4', null,
    ],
    chords: makeChords(64, {
      0: ['D4', 'Fs4', 'A4'],
      8: ['C4', 'E4', 'G4'],
      16: ['G3', 'B3', 'D4'],
      24: ['D4', 'Fs4', 'A4'],
      32: ['B3', 'D4', 'Fs4'],
      40: ['A3', 'Cs4', 'E4'],
      48: ['G3', 'B3', 'D4'],
      56: ['A3', 'Cs4', 'E4'],
    }),
    bass: [
      'D2', null, 'D2', 'A2', 'D2', null, 'A2', 'D2',
      'C2', null, 'C2', 'G2', 'C2', null, 'G2', 'C2',
      'G2', null, 'G2', 'D2', 'G2', null, 'D2', 'G2',
      'D2', null, 'A2', 'D2', 'Fs2', null, 'A2', null,
      'B2', null, 'B2', 'Fs2', 'B2', null, 'Fs2', 'B2',
      'A2', null, 'A2', 'E2', 'A2', null, 'E2', 'A2',
      'G2', null, 'G2', 'D2', 'G2', null, 'B2', 'G2',
      'A2', null, 'E2', 'A2', 'D2', null, 'A2', null,
    ],
    perc: makePerc(
      'K..HK.S.K..HK.S.K..HK.S.K..H.TS.K..HK.S.K..HK.S.K..HK.S.T.T.S.TS',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'A5', null, null, 'Fs5', 'A5', null, 'D6', null,
      'C6', null, 'G5', null, 'E5', null, null, null,
      'B5', null, null, 'G5', 'B5', null, 'A5', null,
      'A5', null, 'Fs5', null, 'A5', null, null, null,
      'D6', null, 'B5', null, 'Fs5', null, 'B5', null,
      'Cs6', null, 'A5', null, 'E5', null, null, null,
      'D6', null, 'B5', null, 'G5', null, 'B5', null,
      'Cs6', null, 'E6', null, 'D6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 4: IRONROOT FOREST — Mysterious A Dorian Woodwinds & Hollow Perc
  // First hint of unease! Progression: Am - G - D - Am | Em - D - F - E
  // --------------------------------------------------------------------------
  'realm-4': {
    stepSec: 0.195,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    act2Speed: 0.88,
    lead: [
      // Section A (Shadowed ancient canopy)
      'A4', null, 'C5', 'E5', 'Fs5', null, 'E5', 'D5',
      'B4', null, 'D5', 'B4', 'G4', null, null, null,
      'A4', null, 'D5', 'Fs5', 'E5', null, 'D5', 'C5',
      'A4', null, 'E4', null, 'A4', null, null, null,
      // Section B (Whispering roots below)
      'E5', null, 'G5', 'Fs5', 'E5', null, 'B4', 'D5',
      'Fs5', null, 'E5', 'D5', 'A4', null, null, null,
      'F5', null, 'E5', 'C5', 'D5', null, 'C5', 'B4',
      'E5', null, 'Gs4', 'B4', 'A4', null, null, null,
    ],
    arp: [
      'A3', null, 'E4', null, 'C4', 'E4', null, 'A4',
      'G3', null, 'D4', null, 'B3', 'D4', null, 'G4',
      'D3', null, 'A3', null, 'Fs3', 'A3', null, 'D4',
      'A3', null, 'E4', null, 'C4', null, 'E4', null,
      'E3', null, 'B3', null, 'G3', 'B3', null, 'E4',
      'D3', null, 'A3', null, 'Fs3', 'A3', null, 'D4',
      'F3', null, 'C4', null, 'A3', 'C4', null, 'F4',
      'E3', null, 'B3', null, 'Gs3', null, 'B3', null,
    ],
    chords: makeChords(64, {
      0: ['A3', 'C4', 'E4'],
      8: ['G3', 'B3', 'D4'],
      16: ['D3', 'Fs3', 'A3'],
      24: ['A3', 'C4', 'E4'],
      32: ['E3', 'G3', 'B3'],
      40: ['D3', 'Fs3', 'A3'],
      48: ['F3', 'A3', 'C4'],
      56: ['E3', 'Gs3', 'B3'],
    }),
    bass: [
      'A2', null, null, 'E2', 'A2', null, null, null,
      'G2', null, null, 'D2', 'G2', null, null, null,
      'Fs2', null, null, 'D2', 'Fs2', null, null, null,
      'A2', null, 'E2', null, 'A2', null, null, null,
      'E2', null, null, 'B2', 'E2', null, null, null,
      'D2', null, null, 'A2', 'D2', null, null, null,
      'F2', null, null, 'C3', 'F2', null, null, null,
      'E2', null, 'B2', null, 'E2', null, null, null,
    ],
    perc: makePerc(
      'k...C..hk..CC...k...C..hk..C.C..k...C..hk..CC...k...C..hT..C.C..',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'E5', null, 'A5', null, 'C6', null, 'B5', null,
      'G5', null, 'B5', null, 'D6', null, null, null,
      'A5', null, 'Fs5', null, 'D5', null, 'A5', null,
      'C6', null, 'B5', null, 'A5', null, null, null,
      'B5', null, 'E6', null, 'D6', null, 'B5', null,
      'A5', null, 'D6', null, 'A5', null, null, null,
      'C6', null, 'A5', null, 'F5', null, 'A5', null,
      'B5', null, 'E6', null, 'C6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 5: CINDER PEAKS — Urgent Syncopated E Phrygian & Tense String Stabs
  // Progression: Em - F - G - F | Am - Em - F - B7
  // --------------------------------------------------------------------------
  'realm-5': {
    stepSec: 0.155,
    leadPatch: 'brass',
    arpPatch: 'strings',
    padPatch: 'strings',
    act2Speed: 0.92,
    lead: [
      // Section A (Volcanic urgency & syncopation)
      'E5', null, 'F5', 'E5', null, 'B4', 'E5', 'G5',
      'F5', null, 'E5', 'D5', 'C5', null, null, null,
      'G5', null, 'F5', 'E5', null, 'D5', 'C5', 'B4',
      'F5', null, 'E5', 'B4', 'E5', null, null, null,
      // Section B (Ash & ember surge)
      'A5', null, 'G5', 'F5', 'E5', null, 'C5', 'E5',
      'G5', null, 'Fs5', 'E5', 'B4', null, null, null,
      'F5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5',
      'Ds5', null, 'Fs5', 'B5', 'E5', null, null, null,
    ],
    arp: [
      'E4', null, null, 'E4', null, null, 'G4', null,
      'F4', null, null, 'F4', null, null, 'A4', null,
      'G4', null, null, 'G4', null, null, 'B4', null,
      'F4', null, 'E4', null, 'B3', null, null, null,
      'A4', null, null, 'A4', null, null, 'C5', null,
      'E4', null, null, 'E4', null, null, 'G4', null,
      'F4', null, null, 'A4', null, null, 'F4', null,
      'Ds4', null, 'Fs4', null, 'B4', null, null, null,
    ],
    chords: makeChords(64, {
      0: ['E3', 'G3', 'B3'],
      8: ['F3', 'A3', 'C4'],
      16: ['G3', 'B3', 'D4'],
      24: ['F3', 'A3', 'C4'],
      32: ['A3', 'C4', 'E4'],
      40: ['E3', 'G3', 'B3'],
      48: ['F3', 'A3', 'C4'],
      56: ['B3', 'Ds4', 'Fs4'],
    }),
    bass: [
      'E2', 'E2', null, 'B2', 'E2', null, 'G2', 'E2',
      'F2', 'F2', null, 'C3', 'F2', null, 'A2', 'F2',
      'G2', 'G2', null, 'D2', 'G2', null, 'B2', 'G2',
      'F2', null, 'E2', null, 'B2', null, 'E2', null,
      'A2', 'A2', null, 'E2', 'A2', null, 'C3', 'A2',
      'E2', 'E2', null, 'B2', 'E2', null, 'G2', 'E2',
      'F2', 'F2', null, 'C3', 'F2', null, 'A2', 'F2',
      'B2', null, 'Fs2', 'B2', 'E2', null, null, null,
    ],
    perc: makePerc(
      'K.H.S.K.T.H.S.HK.H.S.K.T.H.S.TSK.H.S.K.T.H.S.HK.H.S.K.T.T.S.TS',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'B5', null, 'C6', 'B5', null, 'G5', 'B5', null,
      'C6', null, 'A5', null, 'F5', null, null, null,
      'D6', null, 'C6', 'B5', null, 'G5', null, null,
      'A5', null, 'B5', null, 'E6', null, null, null,
      'C6', null, 'E6', null, 'C6', null, 'A5', null,
      'B5', null, 'E6', null, 'B5', null, null, null,
      'C6', null, 'F6', null, 'C6', null, 'A5', null,
      'B5', null, 'Ds6', null, 'E6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 6: FROSTVEIL SPIRE — Crystalline Sparse B Minor Bell/Harp over Pad
  // Progression: Bm - G - D - A | Em - F#m - G - F#
  // --------------------------------------------------------------------------
  'realm-6': {
    stepSec: 0.23,
    leadPatch: 'bell',
    arpPatch: 'harp',
    padPatch: 'strings',
    act2Speed: 0.85,
    lead: [
      // Section A (Lonely frozen abbey bells)
      'Fs5', null, null, 'D5', 'B4', null, null, null,
      'G5', null, null, 'Fs5', 'D5', null, null, null,
      'A5', null, 'Fs5', null, 'D5', null, 'E5', null,
      'Cs5', null, null, 'A4', 'Cs5', null, null, null,
      // Section B (Cracked crystalline horizon)
      'G5', null, null, 'E5', 'B4', null, 'E5', null,
      'Fs5', null, 'Cs5', null, 'A4', null, null, null,
      'D5', null, 'G5', null, 'Fs5', null, 'D5', null,
      'Cs5', null, 'As4', null, 'B4', null, null, null,
    ],
    arp: [
      'B4', null, 'Fs5', null, null, 'D5', null, null,
      'G4', null, 'D5', null, null, 'B4', null, null,
      'D4', null, 'A4', null, null, 'Fs4', null, null,
      'A4', null, 'E5', null, null, 'Cs5', null, null,
      'E4', null, 'B4', null, null, 'G4', null, null,
      'Fs4', null, 'Cs5', null, null, 'A4', null, null,
      'G4', null, 'D5', null, null, 'B4', null, null,
      'Fs4', null, 'Cs5', null, 'As4', null, null, null,
    ],
    chords: makeChords(64, {
      0: ['B2', 'Fs3', 'D4'],
      8: ['G2', 'D3', 'B3'],
      16: ['D3', 'A3', 'Fs4'],
      24: ['A2', 'E3', 'Cs4'],
      32: ['E2', 'B2', 'G3'],
      40: ['Fs2', 'Cs3', 'A3'],
      48: ['G2', 'D3', 'B3'],
      56: ['Fs2', 'Cs3', 'As3'],
    }),
    bass: [
      'B2', null, null, null, null, null, 'Fs2', null,
      'G2', null, null, null, null, null, 'D2', null,
      'D2', null, null, null, null, null, 'A2', null,
      'A2', null, null, null, null, null, 'E2', null,
      'E2', null, null, null, null, null, 'B2', null,
      'Fs2', null, null, null, null, null, 'Cs2', null,
      'G2', null, null, null, null, null, 'D2', null,
      'Fs2', null, null, null, 'Fs2', null, null, null,
    ],
    perc: makePerc(
      '....h.......h.......h.......h.......h.......h.......h.......h...',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'D6', null, 'B5', null, 'Fs5', null, 'B5', null,
      'B5', null, 'D6', null, 'G5', null, null, null,
      'Fs6', null, 'D6', null, 'A5', null, 'D6', null,
      'E6', null, 'Cs6', null, 'A5', null, null, null,
      'E6', null, 'B5', null, 'G5', null, 'B5', null,
      'Cs6', null, 'A5', null, 'Fs5', null, null, null,
      'D6', null, 'B5', null, 'G5', null, 'D6', null,
      'Cs6', null, 'Fs6', null, 'D6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 7: ASHEN WASTES — Heavy Tragic Slow F# Minor March & Dissonant Chords
  // Progression: F#m - D - Bm - C# | D - C# - Bm - F#m
  // --------------------------------------------------------------------------
  'realm-7': {
    stepSec: 0.215,
    leadPatch: 'strings',
    arpPatch: 'bell',
    padPatch: 'brass',
    act2Speed: 0.86,
    lead: [
      // Section A (Collapsing kingdom funeral march)
      'Fs4', null, 'A4', null, 'Cs5', null, 'B4', 'A4',
      'A4', null, 'Fs4', null, 'D4', null, null, null,
      'B4', null, 'D5', null, 'Cs5', null, 'B4', 'A4',
      'Gs4', null, 'Cs5', null, 'Gs4', null, null, null,
      // Section B (Warden's desperate plea)
      'D5', null, 'Cs5', 'B4', 'A4', null, 'Fs4', null,
      'Cs5', null, 'B4', 'Gs4', 'F4', null, null, null,
      'B4', null, 'A4', 'G4', 'Fs4', null, 'E4', 'D4',
      'Cs4', null, 'Fs4', null, 'Fs4', null, null, null,
    ],
    arp: [
      'Fs5', null, null, 'Cs5', null, null, 'A4', null,
      'D5', null, null, 'A4', null, null, 'Fs4', null,
      'B4', null, null, 'Fs4', null, null, 'D4', null,
      'Cs5', null, null, 'Gs4', null, null, 'F4', null,
      'D5', null, null, 'A4', null, null, 'Fs4', null,
      'Cs5', null, null, 'Gs4', null, null, 'Cs4', null,
      'B4', null, null, 'G4', null, null, 'D4', null,
      'Cs5', null, 'Gs4', null, 'Fs4', null, null, null,
    ],
    chords: makeChords(64, {
      0: ['Fs3', 'A3', 'Cs4'],
      8: ['D3', 'Fs3', 'A3'],
      16: ['B2', 'D3', 'Fs3'],
      24: ['Cs3', 'F3', 'Gs3'],
      32: ['D3', 'Fs3', 'A3'],
      40: ['Cs3', 'F3', 'Gs3'],
      48: ['B2', 'D3', 'G3'],
      56: ['Fs2', 'Cs3', 'Fs3'],
    }),
    bass: [
      'Fs2', null, null, 'Fs2', 'Cs2', null, null, null,
      'D2', null, null, 'D2', 'A2', null, null, null,
      'B2', null, null, 'B2', 'Fs2', null, null, null,
      'Cs2', null, null, 'Cs2', 'Gs2', null, null, null,
      'D2', null, null, 'D2', 'A2', null, null, null,
      'Cs2', null, null, 'Cs2', 'Gs2', null, null, null,
      'B2', null, null, 'G2', 'Fs2', null, null, null,
      'Cs2', null, 'Cs2', null, 'Fs2', null, null, null,
    ],
    perc: makePerc(
      'T...S...T...S..KT...S...T...S.TST...S...T...S..KT...S...T.T.S.T.',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'Cs6', null, 'A5', null, 'Fs5', null, 'A5', null,
      'D6', null, 'A5', null, 'Fs5', null, null, null,
      'D6', null, 'B5', null, 'Fs5', null, 'B5', null,
      'Cs6', null, 'Gs5', null, 'Cs6', null, null, null,
      'Fs6', null, 'D6', null, 'A5', null, null, null,
      'F6', null, 'Cs6', null, 'Gs5', null, null, null,
      'D6', null, 'B5', null, 'A5', null, 'Gs5', null,
      'Fs5', null, 'A5', null, 'Cs6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // REALM 8: THE HOLLOW THRESHOLD — Cavernous Void Drone + Fractured Main Motif
  // Progression: Cm - Ab - Fm - G | Db - Cm - Bdim - Cm
  // --------------------------------------------------------------------------
  'realm-8': {
    stepSec: 0.25,
    leadPatch: 'bell',
    arpPatch: 'flute',
    padPatch: 'strings',
    act2Speed: 0.82,
    lead: [
      // Section A (Fractured C Minor echo of Realm 1's G-C-D-E motif!)
      'G4', null, null, 'C5', 'D5', null, 'Eb5', null,
      'Ab4', null, null, null, 'G4', null, null, null,
      'F4', null, 'Ab4', null, 'C5', null, 'B4', null,
      'G4', null, null, null, null, null, null, null,
      // Section B (The Void Threshold opens)
      'Db5', null, null, 'C5', 'Ab4', null, null, null,
      'G4', null, 'Eb4', null, 'C4', null, null, null,
      'B4', null, 'Ab4', null, 'F4', null, 'D4', null,
      'C4', null, null, null, null, null, null, null,
    ],
    arp: [
      null, null, 'G5', null, null, null, 'Eb5', null,
      null, null, 'C5', null, null, null, null, null,
      null, null, 'Ab5', null, null, null, 'F5', null,
      null, null, 'D5', null, null, null, null, null,
      null, null, 'Db5', null, null, null, 'Ab4', null,
      null, null, 'G4', null, null, null, 'Eb4', null,
      null, null, 'F5', null, null, null, 'B4', null,
      null, null, 'C5', null, null, null, null, null,
    ],
    chords: makeChords(64, {
      0: ['C2', 'G2', 'Eb3'],
      8: ['Ab2', 'Eb3', 'C4'],
      16: ['F2', 'C3', 'Ab3'],
      24: ['G2', 'D3', 'B3'],
      32: ['Db2', 'Ab2', 'F3'],
      40: ['C2', 'G2', 'Eb3'],
      48: ['B2', 'D3', 'Ab3'],
      56: ['C2', 'G2', 'C3'],
    }),
    bass: [
      'C2', null, null, null, null, null, null, null,
      'Ab2', null, null, null, null, null, null, null,
      'F2', null, null, null, null, null, null, null,
      'G2', null, null, null, null, null, null, null,
      'Db2', null, null, null, null, null, null, null,
      'C2', null, null, null, null, null, null, null,
      'B2', null, null, null, 'G2', null, null, null,
      'C2', null, null, null, null, null, null, null,
    ],
    perc: makePerc(
      'T.......C.......T.......C.......T.......C.......T.......T.......',
    ),
    bossPerc: BOSS_PERC_64,
    act2Counter: [
      'G5', null, 'C6', 'D6', 'Eb6', null, 'G6', null,
      'Ab5', null, 'C6', null, 'Eb6', null, null, null,
      'F5', null, 'Ab5', null, 'C6', null, 'D6', null,
      'G5', null, 'B5', null, 'D6', null, null, null,
      'Db6', null, 'C6', null, 'Ab5', null, 'F5', null,
      'G5', null, 'C6', null, 'Eb6', null, null, null,
      'D6', null, 'B5', null, 'G5', null, 'B5', null,
      'C6', null, 'G5', null, 'C6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // --------------------------------------------------------------------------
  // BOSS BATTLE THEME 1: WARDEN BOSS (Act I — Dramatic, Tragic JRPG Boss Theme)
  // Urgent staccato string ostinato, punchy FM bass, snare/timpani & soaring tragic lead
  // Progression: Dm - Bb - C - Dm | Gm - Dm - Bb - A7 (64 steps)
  // --------------------------------------------------------------------------
  'boss-warden': {
    stepSec: 0.132,
    leadPatch: 'flute',
    arpPatch: 'strings',
    padPatch: 'strings',
    lead: [
      // Section A: Urgent heroic-tragic call
      'D5', null, 'F5', 'A5', 'Bb5', null, 'A5', 'G5',
      'F5', null, 'E5', 'D5', 'C5', null, 'D5', null,
      'E5', null, 'G5', 'A5', 'G5', null, 'F5', 'E5',
      'D5', null, 'A4', null, 'D5', null, null, null,
      // Section B: Soaring Warden's desperate plea
      'Bb5', null, 'A5', 'G5', 'G5', null, 'F5', 'E5',
      'F5', null, 'A5', 'D6', 'A5', null, null, null,
      'G5', null, 'F5', 'E5', 'D5', null, 'E5', 'F5',
      'E5', null, 'Cs5', 'A4', 'E5', null, null, null,
    ],
    arp: [
      // Driving 16-bit staccato string ostinato!
      'D4', 'A4', 'D4', 'A4', 'F4', 'A4', 'D4', 'A4',
      'Bb3', 'F4', 'Bb3', 'F4', 'D4', 'F4', 'Bb3', 'F4',
      'C4', 'G4', 'C4', 'G4', 'E4', 'G4', 'C4', 'G4',
      'D4', 'A4', 'F4', 'A4', 'D4', 'A4', 'E4', 'A4',
      'G3', 'D4', 'G3', 'D4', 'Bb3', 'D4', 'G3', 'D4',
      'D4', 'A4', 'D4', 'A4', 'F4', 'A4', 'D4', 'A4',
      'Bb3', 'F4', 'Bb3', 'F4', 'D4', 'F4', 'Bb3', 'F4',
      'A3', 'E4', 'Cs4', 'E4', 'A3', 'G4', 'E4', 'Cs4',
    ],
    chords: makeChords(64, {
      0: ['D3', 'F3', 'A3'],
      8: ['Bb2', 'D3', 'F3'],
      16: ['C3', 'E3', 'G3'],
      24: ['D3', 'F3', 'A3'],
      32: ['G2', 'Bb2', 'D3'],
      40: ['D3', 'F3', 'A3'],
      48: ['Bb2', 'D3', 'F3'],
      56: ['A2', 'Cs3', 'E3', 'G3'],
    }),
    bass: [
      'D2', 'D2', null, 'A2', 'D2', 'D2', 'F2', 'A2',
      'Bb1', 'Bb1', null, 'F2', 'Bb1', 'Bb1', 'D2', 'F2',
      'C2', 'C2', null, 'G2', 'C2', 'C2', 'E2', 'G2',
      'D2', 'D2', 'A2', 'D2', 'F2', null, 'E2', null,
      'G2', 'G2', null, 'D2', 'G2', 'G2', 'Bb2', 'D2',
      'D2', 'D2', null, 'A2', 'D2', 'D2', 'F2', 'A2',
      'Bb1', 'Bb1', null, 'F2', 'Bb1', null, 'D2', 'F2',
      'A2', 'A2', 'E2', 'A2', 'Cs2', null, 'A2', null,
    ],
    perc: makePerc(
      'K.H.S.HKT.H.S.HKK.H.S.HKT.H.S.TSK.H.S.HKT.H.S.HKK.H.S.H.T.T.S.TS',
    ),
  },

  // --------------------------------------------------------------------------
  // BOSS BATTLE THEME 2: BLIGHT BOSS (Act II & Final Boss — Relentless Double-Time)
  // Heavier, faster, darker E Phrygian / Diminished with brass/organ stabs & climactic B-bridge
  // Progression: Em - F - G - F | Bb - A - F - B7 (64 steps)
  // --------------------------------------------------------------------------
  'boss-blight': {
    stepSec: 0.118,
    leadPatch: 'brass',
    arpPatch: 'brass',
    padPatch: 'strings',
    lead: [
      // Section A: Relentless dark brass/organ assault
      'E5', 'E5', null, 'F5', 'E5', null, 'B4', 'E5',
      'F5', null, 'G5', 'F5', 'E5', 'D5', 'C5', null,
      'G5', 'G5', null, 'Ab5', 'G5', null, 'F5', 'E5',
      'F5', null, 'E5', 'Ds5', 'E5', null, null, null,
      // Section B: Climactic diminished/tritone bridge!
      'Bb5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5',
      'A5', null, 'G5', 'F5', 'E5', null, 'C5', 'E5',
      'F5', null, 'A5', 'C6', 'B5', null, 'A5', 'G5',
      'Fs5', null, 'Ds5', 'B4', 'B5', null, null, null,
    ],
    arp: [
      // Staccato minor-key organ/brass stabs
      'E4', null, 'B4', 'E4', 'G4', null, 'B4', 'E4',
      'F4', null, 'C5', 'F4', 'A4', null, 'C5', 'F4',
      'G4', null, 'D5', 'G4', 'B4', null, 'D5', 'G4',
      'F4', null, 'C5', 'E4', 'B4', null, 'Ds4', 'B4',
      'Bb4', null, 'F5', 'Bb4', 'D5', null, 'F5', 'Bb4',
      'A4', null, 'E5', 'A4', 'C5', null, 'E5', 'A4',
      'F4', null, 'C5', 'F4', 'A4', null, 'C5', 'F4',
      'B4', null, 'Fs5', 'Ds5', 'B4', 'Ds5', 'Fs5', 'B5',
    ],
    chords: makeChords(64, {
      0: ['E3', 'G3', 'B3'],
      8: ['F3', 'A3', 'C4'],
      16: ['G3', 'B3', 'D4'],
      24: ['F3', 'A3', 'B3'],
      32: ['Bb2', 'D3', 'F3'],
      40: ['A2', 'C3', 'E3'],
      48: ['F2', 'A2', 'C3'],
      56: ['B2', 'Ds3', 'Fs3', 'A3'],
    }),
    bass: [
      'E2', 'E2', 'B2', 'E2', 'E2', 'G2', 'B2', 'E2',
      'F2', 'F2', 'C3', 'F2', 'F2', 'A2', 'C3', 'F2',
      'G2', 'G2', 'D2', 'G2', 'G2', 'B2', 'D2', 'G2',
      'F2', 'F2', 'E2', 'E2', 'B2', 'B2', 'Ds2', 'B2',
      'Bb1', 'Bb1', 'F2', 'Bb1', 'Bb1', 'D2', 'F2', 'Bb1',
      'A1', 'A1', 'E2', 'A1', 'A1', 'C2', 'E2', 'A1',
      'F2', 'F2', 'C3', 'F2', 'F2', 'A2', 'C3', 'F2',
      'B1', 'B1', 'Fs2', 'B1', 'B1', 'Ds2', 'Fs2', 'B2',
    ],
    perc: makePerc(
      'KHSKSHSTKHSKSHSTKHSKSHSTKHSKSTSTKHSKSHSTKHSKSHSTKHSKSHSTTTKSSTST',
    ),
  },

  // --------------------------------------------------------------------------
  // BOSS BATTLE THEME 3: STANDARD / MINI-BOSS (Reusable across all cartridges)
  // Tense, upbeat A Minor arcade-RPG loop (Am - G - F - E | Dm - Am - F - E7)
  // --------------------------------------------------------------------------
  'boss-standard': {
    stepSec: 0.138,
    leadPatch: 'brass',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'A5', null, 'E5', 'A5', 'C6', null, 'B5', 'A5',
      'G5', null, 'D5', 'G5', 'B5', null, 'A5', 'G5',
      'F5', null, 'C5', 'F5', 'A5', null, 'G5', 'F5',
      'E5', null, 'Gs5', 'B5', 'E5', null, null, null,
      'D5', null, 'F5', 'A5', 'G5', null, 'F5', 'E5',
      'E5', null, 'A5', 'C6', 'B5', null, 'A5', null,
      'F5', null, 'A5', 'G5', 'F5', null, 'E5', 'D5',
      'E5', null, 'B4', 'Gs4', 'A4', null, null, null,
    ],
    arp: [
      'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'C5',
      'G4', 'B4', 'D5', 'B4', 'G4', 'B4', 'D5', 'B4',
      'F4', 'A4', 'C5', 'A4', 'F4', 'A4', 'C5', 'A4',
      'E4', 'Gs4', 'B4', 'Gs4', 'E4', 'B4', 'E5', 'B4',
      'D4', 'F4', 'A4', 'F4', 'D4', 'F4', 'A4', 'F4',
      'A4', 'C5', 'E5', 'C5', 'A4', 'C5', 'E5', 'C5',
      'F4', 'A4', 'C5', 'A4', 'D4', 'F4', 'A4', 'F4',
      'E4', 'Gs4', 'B4', 'D5', 'C5', 'B4', 'Gs4', 'E4',
    ],
    chords: makeChords(64, {
      0: ['A3', 'C4', 'E4'],
      8: ['G3', 'B3', 'D4'],
      16: ['F3', 'A3', 'C4'],
      24: ['E3', 'Gs3', 'B3'],
      32: ['D3', 'F3', 'A3'],
      40: ['A3', 'C4', 'E4'],
      48: ['F3', 'A3', 'C4'],
      56: ['E3', 'Gs3', 'B3', 'D4'],
    }),
    bass: [
      'A2', 'A2', null, 'E2', 'A2', null, 'C3', 'E2',
      'G2', 'G2', null, 'D2', 'G2', null, 'B2', 'D2',
      'F2', 'F2', null, 'C3', 'F2', null, 'A2', 'C3',
      'E2', 'E2', null, 'B2', 'E2', null, 'Gs2', 'B2',
      'D2', 'D2', null, 'A2', 'D2', null, 'F2', 'A2',
      'A2', 'A2', null, 'E2', 'A2', null, 'C3', 'E2',
      'F2', 'F2', null, 'C3', 'D2', null, 'A2', 'F2',
      'E2', 'E2', 'B2', 'E2', 'A2', null, null, null,
    ],
    perc: makePerc(
      'K.H.S.H.K.H.S.HKK.H.S.H.T.H.S.TSK.H.S.H.K.H.S.HKK.H.S.H.T.T.S.TS',
    ),
  },

  // --------------------------------------------------------------------------
  // EMOTIONAL CUTSCENE TRACK 1: HAPPY (Warm, joyful C Major Harp & Flute Cadence)
  // --------------------------------------------------------------------------
  'scene-happy': {
    stepSec: 0.155,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'C5', null, 'E5', 'G5', 'C6', null, 'B5', 'A5',
      'G5', null, 'E5', 'G5', 'A5', null, null, null,
      'F5', null, 'A5', 'C6', 'B5', null, 'A5', 'G5',
      'E5', null, 'G5', 'D5', 'C5', null, null, null,
    ],
    arp: [
      'C4', 'E4', 'G4', 'C5', 'E5', 'C5', 'G4', 'E4',
      'G3', 'B3', 'D4', 'G4', 'B4', 'G4', 'D4', 'B3',
      'F3', 'A3', 'C4', 'F4', 'A4', 'F4', 'C4', 'A3',
      'G3', 'B3', 'D4', 'G4', 'C4', 'E4', 'G4', 'C5',
    ],
    chords: makeChords(32, {
      0: ['C4', 'E4', 'G4'],
      8: ['G3', 'B3', 'D4'],
      16: ['F3', 'A3', 'C4'],
      24: ['G3', 'B3', 'D4'],
    }),
    bass: [
      'C3', null, 'G2', null, 'C3', null, 'E3', null,
      'G2', null, 'D2', null, 'G2', null, 'B2', null,
      'F2', null, 'C3', null, 'F2', null, 'A2', null,
      'G2', null, 'D2', null, 'C3', null, null, null,
    ],
    perc: makePerc('k..h..h.k..h..h.k..h..h.k..h.sh.'),
  },

  // --------------------------------------------------------------------------
  // EMOTIONAL CUTSCENE TRACK 2: SURPRISE (Sharp Orchestral Stinger -> Urgent Ostinato)
  // --------------------------------------------------------------------------
  'scene-surprise': {
    stepSec: 0.135,
    loopStart: 8,
    leadPatch: 'brass',
    arpPatch: 'strings',
    padPatch: 'strings',
    lead: [
      // Steps 0..7: Sharp chromatic orchestral stinger!
      'E5', 'Eb5', 'D5', 'Cs5', 'C5', null, null, null,
      // Steps 8..39: Tense pulsing rhythmic ostinato
      'C5', null, 'C5', 'Db5', 'C5', null, 'G4', null,
      'Ab4', null, 'G4', 'Fs4', 'G4', null, null, null,
      'C5', null, 'Eb5', 'D5', 'C5', null, 'B4', null,
      'Db5', null, 'C5', 'B4', 'C5', null, null, null,
    ],
    arp: [
      'C4', 'Eb4', 'Fs4', 'A4', null, null, null, null,
      'C4', 'G4', 'C4', 'G4', 'Db4', 'G4', 'C4', 'G4',
      'Ab3', 'Eb4', 'Ab3', 'Eb4', 'G3', 'D4', 'G3', 'D4',
      'C4', 'G4', 'Eb4', 'G4', 'C4', 'G4', 'B3', 'G4',
      'Db4', 'Ab4', 'C4', 'G4', 'B3', 'G4', 'C4', 'G4',
    ],
    chords: makeChords(40, {
      0: ['C3', 'Eb3', 'Fs3', 'A3'],
      8: ['C3', 'G3', 'Eb4'],
      16: ['Ab2', 'Eb3', 'G3'],
      24: ['C3', 'Eb3', 'G3'],
      32: ['Db3', 'F3', 'G3'],
    }),
    bass: [
      'C2', null, 'Fs2', null, 'C2', null, null, null,
      'C2', 'C2', null, 'C2', 'Db2', null, 'C2', null,
      'Ab2', 'Ab2', null, 'Ab2', 'G2', null, 'G2', null,
      'C2', 'C2', null, 'Eb2', 'C2', null, 'B2', null,
      'Db2', null, 'C2', null, 'G2', null, 'C2', null,
    ],
    perc: makePerc('T.S.T...K.H.S.K.K.H.S.K.K.H.S.K.T.H.S.TS'),
  },

  // --------------------------------------------------------------------------
  // EMOTIONAL CUTSCENE TRACK 3: SUSPENSE (Low Trembling Bass + Creeping High Notes)
  // --------------------------------------------------------------------------
  'scene-suspense': {
    stepSec: 0.24,
    leadPatch: 'bell',
    arpPatch: 'flute',
    padPatch: 'strings',
    lead: [
      null, null, null, 'Eb5', null, null, null, null,
      null, null, 'D5', null, null, null, 'Ab5', null,
      null, null, null, null, 'G5', null, null, null,
      null, 'Fs5', null, null, null, null, 'C5', null,
    ],
    arp: [
      null, null, null, null, null, 'B4', null, null,
      null, null, null, null, 'C5', null, null, null,
      null, null, null, 'Db5', null, null, null, null,
      null, null, null, null, 'G4', null, null, null,
    ],
    chords: makeChords(32, {
      0: ['C2', 'Fs2', 'G2'],
      16: ['C2', 'Db2', 'G2'],
    }),
    bass: [
      'C2', null, 'C2', null, 'Db2', null, 'C2', null,
      'C2', null, 'C2', null, 'B1', null, 'C2', null,
      'C2', null, 'C2', null, 'Db2', null, 'C2', null,
      'Fs2', null, 'G2', null, 'C2', null, null, null,
    ],
    perc: makePerc('C...h...C.....h.C...h...C...T...'),
  },

  // --------------------------------------------------------------------------
  // EMOTIONAL CUTSCENE TRACK 4: SADNESS (Heartbreaking Minor Bell/Harp Ballad)
  // Expressive rubato feel over warm choir/string beds (A Minor)
  // --------------------------------------------------------------------------
  'scene-sadness': {
    stepSec: 0.27,
    rubato: true,
    leadPatch: 'bell',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'E5', null, 'C5', null, 'B4', null, 'A4', null,
      'A4', null, 'G4', null, 'E4', null, null, null,
      'F5', null, 'E5', null, 'D5', null, 'C5', null,
      'B4', null, 'Gs4', null, 'E4', null, null, null,
      'C5', null, 'D5', null, 'E5', null, 'A5', null,
      'G5', null, 'F5', null, 'E5', null, null, null,
      'D5', null, 'C5', null, 'B4', null, 'G4', null,
      'A4', null, null, null, null, null, null, null,
    ],
    arp: [
      'A3', 'E4', 'C5', null, 'E4', 'A3', null, null,
      'F3', 'C4', 'A4', null, 'C4', 'F3', null, null,
      'D3', 'A3', 'F4', null, 'A3', 'D3', null, null,
      'E3', 'B3', 'Gs4', null, 'B3', 'E3', null, null,
      'A3', 'E4', 'C5', null, 'E4', 'A3', null, null,
      'G3', 'D4', 'B4', null, 'D4', 'G3', null, null,
      'F3', 'C4', 'A4', null, 'E3', 'B3', 'Gs4', null,
      'A3', 'E4', 'A4', null, null, null, null, null,
    ],
    chords: makeChords(64, {
      0: ['A2', 'E3', 'C4'],
      8: ['F2', 'C3', 'A3'],
      16: ['D2', 'A2', 'F3'],
      24: ['E2', 'B2', 'Gs3'],
      32: ['A2', 'E3', 'C4'],
      40: ['G2', 'D3', 'B3'],
      48: ['F2', 'C3', 'A3'],
      56: ['A2', 'E3', 'A3'],
    }),
    bass: [
      'A2', null, null, null, null, null, null, null,
      'F2', null, null, null, null, null, null, null,
      'D2', null, null, null, null, null, null, null,
      'E2', null, null, null, null, null, null, null,
      'A2', null, null, null, null, null, null, null,
      'G2', null, null, null, null, null, null, null,
      'F2', null, null, null, 'E2', null, null, null,
      'A2', null, null, null, null, null, null, null,
    ],
    perc: makePerc(
      '................................................................',
    ),
  },

  // --------------------------------------------------------------------------
  // EMOTIONAL CUTSCENE TRACK 5: REVEAL (Chilling Slowed Minor Inversion of Realm 1!)
  // Realm 1 motif was: G4 -> C5 -> D5 -> E5 -> G5 -> E5 -> D5 -> B4 -> C5 -> D5
  // Inverted around G4 in C Minor: G4 -> D4 -> C4 -> Bb3 -> G3 -> Bb3 -> C4 -> Eb4 -> D4 -> C4!
  // --------------------------------------------------------------------------
  'scene-reveal': {
    stepSec: 0.31,
    rubato: true,
    leadPatch: 'bell',
    arpPatch: 'flute',
    padPatch: 'strings',
    lead: [
      // Exact chilling minor-key melodic inversion of Sunlit Vale's main theme!
      'G5', null, 'D5', 'C5', 'Bb4', null, 'G4', 'Bb4',
      'C5', null, 'Eb5', 'D5', 'C5', null, null, null,
      'D5', null, 'Bb4', 'G4', 'F4', null, 'G4', 'Bb4',
      'G4', null, 'Bb4', 'C5', 'Ab4', null, null, null,
      // Hollow echoing descent
      'F4', null, 'G4', 'Ab4', 'Bb4', null, 'D5', 'C5',
      'Bb4', null, 'G4', 'Bb4', 'D5', null, null, null,
      'C5', null, 'Bb4', 'Ab4', 'F4', null, 'G4', 'Ab4',
      'G4', null, 'Fs4', 'G4', 'C4', null, null, null,
    ],
    arp: [
      null, null, null, 'G4', null, null, null, 'D4',
      null, null, null, 'Ab4', null, null, null, null,
      null, null, null, 'F4', null, null, null, 'C4',
      null, null, null, 'G4', null, null, null, null,
      null, null, null, 'Ab4', null, null, null, 'Eb4',
      null, null, null, 'G4', null, null, null, null,
      null, null, null, 'F4', null, null, null, 'D4',
      null, null, null, 'C4', null, null, null, null,
    ],
    chords: makeChords(64, {
      0: ['C2', 'G2', 'Eb3'],
      8: ['Ab2', 'Eb3', 'C4'],
      16: ['F2', 'C3', 'Ab3'],
      24: ['G2', 'D3', 'B3'],
      32: ['Ab2', 'Eb3', 'C4'],
      40: ['G2', 'D3', 'Bb3'],
      48: ['F2', 'Ab2', 'D3'],
      56: ['C2', 'G2', 'Eb3'],
    }),
    bass: [
      'C2', null, null, null, null, null, null, null,
      'Ab2', null, null, null, null, null, null, null,
      'F2', null, null, null, null, null, null, null,
      'G2', null, null, null, null, null, null, null,
      'Ab2', null, null, null, null, null, null, null,
      'G2', null, null, null, null, null, null, null,
      'F2', null, null, null, 'G2', null, null, null,
      'C2', null, null, null, null, null, null, null,
    ],
    perc: makePerc(
      'T...............T...............T...............T.......T.......',
    ),
  },

  // --------------------------------------------------------------------------
  // TRUE ENDING: FULL TRIUMPHANT 16-BIT ORCHESTRAL REPRISE OF SUNLIT VALE!
  // --------------------------------------------------------------------------
  'scene-true-ending': {
    stepSec: 0.17,
    leadPatch: 'brass',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'G4', null, 'C5', 'D5', 'E5', null, 'G5', 'E5',
      'D5', null, 'B4', 'C5', 'D5', null, 'G5', null,
      'C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'G5', null, 'A5', 'B5', 'C6', null, null, null,
      'A5', null, 'G5', 'F5', 'E5', null, 'C5', 'D5',
      'E5', null, 'G5', 'C6', 'G5', null, null, null,
      'F5', null, 'A5', 'C6', 'B5', null, 'A5', 'G5',
      'E5', null, 'G5', 'B5', 'C6', null, null, null,
    ],
    arp: [
      'C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5',
      'G3', 'B3', 'D4', 'G4', 'B4', 'D5', 'B4', 'G4',
      'A3', 'C4', 'E4', 'A4', 'C5', 'E5', 'C5', 'A4',
      'E3', 'G3', 'B3', 'E4', 'G4', 'B4', 'G4', 'E4',
      'F3', 'A3', 'C4', 'F4', 'A4', 'C5', 'A4', 'F4',
      'C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'E5', 'C5',
      'D3', 'F3', 'A3', 'D4', 'G3', 'B3', 'D4', 'G4',
      'C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6', null,
    ],
    chords: makeChords(64, {
      0: ['C3', 'G3', 'C4', 'E4'],
      8: ['G2', 'D3', 'G3', 'B3'],
      16: ['A2', 'E3', 'A3', 'C4'],
      24: ['E2', 'B2', 'E3', 'G3'],
      32: ['F2', 'C3', 'F3', 'A3'],
      40: ['C3', 'G3', 'C4', 'E4'],
      48: ['D3', 'A3', 'F4'],
      56: ['G2', 'D3', 'G3', 'B3'],
    }),
    bass: [
      'C2', null, 'G2', null, 'C3', null, 'G2', null,
      'G2', null, 'D2', null, 'G2', null, 'B2', null,
      'A2', null, 'E2', null, 'A2', null, 'C3', null,
      'E2', null, 'B2', null, 'E2', null, 'G2', null,
      'F2', null, 'C3', null, 'F2', null, 'A2', null,
      'C2', null, 'G2', null, 'C3', null, 'E2', null,
      'D2', null, 'A2', null, 'G2', null, 'D2', null,
      'G2', null, 'B2', null, 'C2', null, null, null,
    ],
    perc: makePerc(
      'T..H..S.T..H..S.T..H..S.T..H.TS.T..H..S.T..H..S.T..H..S.T.T.T...',
    ),
    act2Counter: [
      'C6', null, 'E6', null, 'G6', null, 'E6', null,
      'D6', null, 'B5', null, 'G5', null, null, null,
      'E6', null, 'C6', null, 'A5', null, 'C6', null,
      'B5', null, 'G5', null, 'E6', null, null, null,
      'C6', null, 'A5', null, 'G5', null, 'E5', null,
      'G5', null, 'C6', null, 'E6', null, null, null,
      'A5', null, 'C6', null, 'D6', null, 'B5', null,
      'C6', null, 'E6', null, 'G6', null, null, null,
    ],
  },

  // --------------------------------------------------------------------------
  // TITLE SCREEN / GRAND ARCHIVE OVERTURE
  // --------------------------------------------------------------------------
  title: {
    stepSec: 0.21,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'E5', null, 'G5', 'A5', 'B5', null, 'A5', 'G5',
      'E5', null, 'D5', 'E5', 'G5', null, null, null,
      'A5', null, 'G5', 'E5', 'D5', null, 'E5', 'G5',
      'E5', null, 'D5', 'B4', 'C5', null, null, null,
    ],
    arp: [
      'C4', 'G4', 'E4', 'G4', 'A3', 'E4', 'C4', 'E4',
      'F3', 'C4', 'A3', 'C4', 'G3', 'D4', 'B3', 'D4',
      'A3', 'E4', 'C4', 'E4', 'F3', 'C4', 'A3', 'C4',
      'G3', 'D4', 'B3', 'D4', 'C4', 'G4', 'E4', 'C4',
    ],
    chords: makeChords(32, {
      0: ['C3', 'E3', 'G3'],
      4: ['A2', 'C3', 'E3'],
      8: ['F2', 'A2', 'C3'],
      12: ['G2', 'B2', 'D3'],
      16: ['A2', 'C3', 'E3'],
      20: ['F2', 'A2', 'C3'],
      24: ['G2', 'B2', 'D3'],
      28: ['C3', 'E3', 'G3'],
    }),
    bass: [
      'C2', null, null, null, 'A2', null, null, null,
      'F2', null, null, null, 'G2', null, null, null,
      'A2', null, null, null, 'F2', null, null, null,
      'G2', null, 'D2', null, 'C2', null, null, null,
    ],
    perc: makePerc('k...h...k...h...k...h...k...h...'),
  },

  // Alias for backwards compatibility with any expedition call
  expedition: {
    stepSec: 0.165,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'G4', null, 'C5', 'D5', 'E5', null, 'G5', 'E5',
      'D5', null, 'B4', 'C5', 'D5', null, null, null,
      'C5', null, 'E5', 'G5', 'A5', null, 'G5', 'E5',
      'G5', null, 'E5', 'D5', 'E5', null, null, null,
    ],
    arp: [
      'C4', 'E4', 'G4', 'C5', 'G4', 'E4', 'C4', 'E4',
      'G3', 'B3', 'D4', 'G4', 'D4', 'B3', 'G3', 'B3',
      'A3', 'C4', 'E4', 'A4', 'E4', 'C4', 'A3', 'C4',
      'E3', 'G3', 'B3', 'E4', 'B3', 'G3', 'E3', 'G3',
    ],
    chords: makeChords(32, {
      0: ['C4', 'E4', 'G4'],
      8: ['G3', 'B3', 'D4'],
      16: ['A3', 'C4', 'E4'],
      24: ['E3', 'G3', 'B3'],
    }),
    bass: [
      'C2', null, null, 'G2', 'C3', null, 'G2', null,
      'G2', null, null, 'D2', 'G2', null, 'B2', null,
      'A2', null, null, 'E2', 'A2', null, 'C3', null,
      'E2', null, null, 'B2', 'E2', null, 'G2', null,
    ],
    perc: makePerc('k..h..h.k..h..h.k..h..h.k..h.sh.'),
    bossPerc: BOSS_PERC_64,
  },

  // --------------------------------------------------------------------------
  // CURATOR'S ROOM (Warm Peaceful Harp & Strings Sanctuary)
  // --------------------------------------------------------------------------
  room: {
    stepSec: 0.26,
    leadPatch: 'harp',
    arpPatch: 'flute',
    padPatch: 'strings',
    lead: [
      'G4', null, 'B4', 'D5', 'E5', null, 'D5', null,
      'C5', null, 'B4', 'A4', 'G4', null, null, null,
      'E5', null, 'D5', 'B4', 'A4', null, 'B4', 'D5',
      'C5', null, 'A4', 'G4', 'G4', null, null, null,
    ],
    arp: [
      null, 'D5', null, null, 'G5', null, 'Fs5', null,
      null, 'E5', null, null, 'D5', null, null, null,
      null, 'G5', null, null, 'Fs5', null, 'D5', null,
      null, 'E5', null, 'Fs5', 'G5', null, null, null,
    ],
    chords: makeChords(32, {
      0: ['G3', 'B3', 'D4'],
      8: ['C3', 'E3', 'G3'],
      16: ['E3', 'G3', 'B3'],
      24: ['D3', 'Fs3', 'A3'],
    }),
    bass: [
      'G2', null, null, 'D2', 'G2', null, null, null,
      'C2', null, null, 'G2', 'C2', null, null, null,
      'E2', null, null, 'B2', 'E2', null, null, null,
      'D2', null, null, 'A2', 'G2', null, null, null,
    ],
    perc: makePerc('................................'),
  },

  // --------------------------------------------------------------------------
  // CURATOR'S ROOM (DARK / HIGH DECAY — Eerie Minor Archive Mirror)
  // --------------------------------------------------------------------------
  'room-dark': {
    stepSec: 0.29,
    rubato: true,
    leadPatch: 'bell',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'G4', null, 'Bb4', 'D5', 'Eb5', null, 'D5', null,
      'C5', null, 'Bb4', 'A4', 'G4', null, null, null,
      'Eb5', null, 'D5', 'Bb4', 'A4', null, 'Fs4', 'A4',
      'G4', null, null, null, null, null, null, null,
    ],
    arp: [
      'G3', null, 'D4', null, 'Bb3', null, 'D4', null,
      'C3', null, 'G3', null, 'Eb3', null, 'G3', null,
      'Eb3', null, 'Bb3', null, 'D3', null, 'Fs3', null,
      'G3', null, 'D4', null, 'G3', null, null, null,
    ],
    chords: makeChords(32, {
      0: ['G2', 'Bb2', 'D3'],
      8: ['C2', 'Eb2', 'G2'],
      16: ['Eb2', 'G2', 'Bb2'],
      24: ['D2', 'Fs2', 'A2'],
    }),
    bass: [
      'G2', null, null, null, null, null, null, null,
      'C2', null, null, null, null, null, null, null,
      'Eb2', null, null, null, 'D2', null, null, null,
      'G2', null, null, null, null, null, null, null,
    ],
    perc: makePerc('................................'),
  },

  // --------------------------------------------------------------------------
  // ACT I CREDITS ROLL (Haunting Reflective Elegy)
  // --------------------------------------------------------------------------
  credits: {
    stepSec: 0.25,
    rubato: true,
    leadPatch: 'flute',
    arpPatch: 'harp',
    padPatch: 'strings',
    lead: [
      'C5', null, 'Eb5', 'G5', 'F5', null, 'Eb5', 'D5',
      'Eb5', null, 'C5', null, 'G4', null, null, null,
      'Ab4', null, 'C5', 'Eb5', 'D5', null, 'C5', 'B4',
      'C5', null, 'G4', null, 'C5', null, null, null,
    ],
    arp: [
      'C4', 'Eb4', 'G4', 'C5', 'F4', 'Ab4', 'C5', 'F4',
      'Eb4', 'G4', 'Bb4', 'G4', 'C4', 'Eb4', 'G4', 'C4',
      'Ab3', 'C4', 'Eb4', 'Ab4', 'G3', 'B3', 'D4', 'G4',
      'C4', 'Eb4', 'G4', 'C5', 'G4', 'Eb4', 'C4', null,
    ],
    chords: makeChords(32, {
      0: ['C3', 'Eb3', 'G3'],
      8: ['Eb3', 'G3', 'Bb3'],
      16: ['Ab2', 'C3', 'Eb3'],
      24: ['G2', 'B2', 'D3'],
    }),
    bass: [
      'C2', null, null, null, 'F2', null, null, null,
      'Eb2', null, null, null, 'C2', null, null, null,
      'Ab2', null, null, null, 'G2', null, null, null,
      'C2', null, null, null, 'C2', null, null, null,
    ],
    perc: makePerc('................T...............'),
  },
};

/**
 * Studio-Grade 16-Bit SNES/JRPG Procedural Web Audio Synthesizer.
 * Routes all music voices through an algorithmic stereo reverb (ConvolverNode),
 * light stereo ping-pong delay (DelayNode), and a master DynamicsCompressorNode.
 * Hardware Foley stays completely dry and bypasses this engine!
 */
export class Music16BitEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private musicMixBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;
  private delaySend: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private crossfadeGain: GainNode | null = null;
  private bgmVolumeGain: GainNode | null = null;

  private schedulerTimer: number | null = null;
  private fadeSwapTimer: number | null = null;

  private currentTrack: BgmTrackId | null = null;
  private intensity: MusicIntensity = 'normal';
  private enabled = true;
  private bgmVolume = 0.78;

  private stepIndex = 0;
  private nextStepTime = 0;

  public attach(
    ctx: AudioContext,
    masterDest: AudioNode,
    noiseBuffer: AudioBuffer,
    bgmEnabled: boolean,
    bgmVolume: number,
  ): void {
    if (this.ctx === ctx && this.bgmVolumeGain) return;
    this.ctx = ctx;
    this.noiseBuffer = noiseBuffer;
    this.enabled = bgmEnabled;
    this.bgmVolume = bgmVolume;

    // 1. Master Music Output Bus -> Compressor -> Crossfade -> Music Volume -> Master Destination
    const musicMixBus = ctx.createGain();
    musicMixBus.gain.value = 0.92;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -16;
    compressor.knee.value = 18;
    compressor.ratio.value = 3.5;
    compressor.attack.value = 0.008;
    compressor.release.value = 0.18;

    const crossfadeGain = ctx.createGain();
    crossfadeGain.gain.value = 1.0;

    const bgmVolumeGain = ctx.createGain();
    bgmVolumeGain.gain.value = bgmEnabled ? Math.max(0, Math.min(1, bgmVolume)) : 0;

    musicMixBus.connect(compressor);
    compressor.connect(crossfadeGain);
    crossfadeGain.connect(bgmVolumeGain);
    bgmVolumeGain.connect(masterDest);

    // 2. Algorithmic Stereo Hall Reverb (ConvolverNode)
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.34;
    const convolver = ctx.createConvolver();
    convolver.buffer = this.createHallImpulse(ctx, 1.65, 2.7);
    const reverbTone = ctx.createBiquadFilter();
    reverbTone.type = 'lowpass';
    reverbTone.frequency.value = 3400;
    const reverbReturn = ctx.createGain();
    reverbReturn.gain.value = 0.55;

    reverbSend.connect(convolver);
    convolver.connect(reverbTone);
    reverbTone.connect(reverbReturn);
    reverbReturn.connect(compressor);

    // 3. Light Stereo Ping-Pong Delay for Leads, Harps & Bells
    const delaySend = ctx.createGain();
    delaySend.gain.value = 0.22;

    const delayL = ctx.createDelay(1.0);
    delayL.delayTime.value = 0.22;
    const delayR = ctx.createDelay(1.0);
    delayR.delayTime.value = 0.33;

    const fbL = ctx.createGain();
    fbL.gain.value = 0.25;
    const fbR = ctx.createGain();
    fbR.gain.value = 0.22;

    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2600;

    const delayReturn = ctx.createGain();
    delayReturn.gain.value = 0.36;

    delaySend.connect(delayFilter);
    delayFilter.connect(delayL);
    delayFilter.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);

    if (typeof ctx.createStereoPanner === 'function') {
      const panL = ctx.createStereoPanner();
      panL.pan.value = -0.45;
      const panR = ctx.createStereoPanner();
      panR.pan.value = 0.45;
      delayL.connect(panL);
      delayR.connect(panR);
      panL.connect(delayReturn);
      panR.connect(delayReturn);
    } else {
      delayL.connect(delayReturn);
      delayR.connect(delayReturn);
    }
    delayReturn.connect(compressor);

    this.musicMixBus = musicMixBus;
    this.reverbSend = reverbSend;
    this.delaySend = delaySend;
    this.compressor = compressor;
    this.crossfadeGain = crossfadeGain;
    this.bgmVolumeGain = bgmVolumeGain;

    if (this.currentTrack && this.enabled && this.schedulerTimer === null) {
      this.startScheduler();
    }
  }

  private createHallImpulse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const raw = (Math.random() * 2 - 1) * env;
        // One-pole low-pass damping so tail sounds warm like SNES SPC700 echo/hall
        lp = lp * 0.62 + raw * 0.38;
        data[i] = lp * 0.65;
      }
    }
    return impulse;
  }

  public setConfig(bgmEnabled: boolean, bgmVolume: number): void {
    this.enabled = bgmEnabled;
    this.bgmVolume = Math.max(0, Math.min(1, bgmVolume));

    if (this.ctx && this.bgmVolumeGain) {
      const target = bgmEnabled ? this.bgmVolume : 0;
      this.bgmVolumeGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.035);
    }

    if (!bgmEnabled) {
      this.stopScheduler();
    } else if (this.currentTrack && this.schedulerTimer === null) {
      this.startScheduler();
    }
  }

  public setIntensity(next: MusicIntensity): void {
    // Seamlessly layer boss percussion or Act II heroic counter-melodies WITHOUT resetting phrase!
    this.intensity = next;
  }

  public startTrack(track: BgmTrackId, intensity?: MusicIntensity): void {
    if (intensity !== undefined) {
      this.intensity = intensity;
    }

    if (this.currentTrack === track && this.schedulerTimer !== null) {
      return;
    }

    if (this.fadeSwapTimer !== null) {
      window.clearTimeout(this.fadeSwapTimer);
      this.fadeSwapTimer = null;
    }

    const switching = this.currentTrack !== null && this.currentTrack !== track && this.ctx && this.crossfadeGain;
    if (switching && this.ctx && this.crossfadeGain) {
      const now = this.ctx.currentTime;
      this.crossfadeGain.gain.cancelScheduledValues(now);
      this.crossfadeGain.gain.setValueAtTime(this.crossfadeGain.gain.value, now);
      this.crossfadeGain.gain.linearRampToValueAtTime(0.001, now + 0.14);

      this.fadeSwapTimer = window.setTimeout(() => {
        this.fadeSwapTimer = null;
        this.currentTrack = track;
        this.stepIndex = 0;
        this.stopScheduler();
        if (this.ctx && this.crossfadeGain) {
          const t = this.ctx.currentTime;
          this.crossfadeGain.gain.cancelScheduledValues(t);
          this.crossfadeGain.gain.setValueAtTime(0.001, t);
          this.crossfadeGain.gain.linearRampToValueAtTime(1.0, t + 0.22);
        }
        if (this.enabled) {
          this.startScheduler();
        }
      }, 145);
      return;
    }

    this.currentTrack = track;
    this.stepIndex = 0;
    this.stopScheduler();
    if (this.ctx && this.crossfadeGain) {
      const t = this.ctx.currentTime;
      this.crossfadeGain.gain.cancelScheduledValues(t);
      this.crossfadeGain.gain.setValueAtTime(0.001, t);
      this.crossfadeGain.gain.linearRampToValueAtTime(1.0, t + 0.18);
    }
    if (this.enabled) {
      this.startScheduler();
    }
  }

  public stop(): void {
    if (this.fadeSwapTimer !== null) {
      window.clearTimeout(this.fadeSwapTimer);
      this.fadeSwapTimer = null;
    }
    this.currentTrack = null;
    this.stopScheduler();
  }

  private startScheduler(): void {
    if (!this.ctx || !this.currentTrack) return;
    this.stopScheduler();
    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.schedulerTimer = window.setInterval(() => this.pumpScheduler(), 25);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null) {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private pumpScheduler(): void {
    if (!this.ctx || !this.enabled || !this.currentTrack || this.ctx.state !== 'running') {
      return;
    }
    const track = TRACKS[this.currentTrack];
    if (!track) return;

    const now = this.ctx.currentTime;
    // Catch up cleanly if tab was backgrounded
    if (this.nextStepTime < now - 0.25) {
      this.nextStepTime = now + 0.03;
    }

    const isAct2 = this.intensity === 'act2' || this.intensity === 'act2-boss';
    const isBoss = this.intensity === 'boss' || this.intensity === 'act2-boss';
    const speedFactor = isAct2 && track.act2Speed ? track.act2Speed : 1.0;

    while (this.nextStepTime < now + 0.13) {
      const len = track.lead.length;
      const idx = this.stepIndex % len;
      const baseStep = track.stepSec * speedFactor;
      const rubatoJitter = track.rubato ? Math.sin(idx * 0.45) * 0.018 : 0;
      const stepDur = Math.max(0.08, baseStep + rubatoJitter);

      this.triggerStep(track, idx, this.nextStepTime, stepDur, isBoss, isAct2);

      this.nextStepTime += stepDur;
      this.stepIndex++;
      if (this.stepIndex >= len) {
        this.stepIndex = track.loopStart ?? 0;
      }
    }
  }

  private triggerStep(
    track: MusicalTrack,
    idx: number,
    time: number,
    stepDur: number,
    isBoss: boolean,
    isAct2: boolean,
  ): void {
    // 1. Lead Voice
    const leadNote = track.lead[idx];
    if (leadNote) {
      // Look ahead for sustained rests to calculate natural phrasing duration
      let hold = 1;
      for (let k = 1; k <= 3; k++) {
        if (track.lead[(idx + k) % track.lead.length] === null) hold++;
        else break;
      }
      const dur = stepDur * Math.min(hold, 2.8) * 0.92;
      this.playPatch(track.leadPatch, noteToFreq(leadNote), time, dur, 0.17, true, -0.08);
    }

    // 2. Arpeggio / Counter Voice
    const arpNote = track.arp[idx % track.arp.length];
    if (arpNote) {
      this.playPatch(track.arpPatch, noteToFreq(arpNote), time, stepDur * 1.4, 0.105, true, 0.22);
    }

    // 3. Lush Chord Pad
    const chord = track.chords[idx % track.chords.length];
    if (chord && chord.length > 0) {
      const padDur = stepDur * 7.6;
      const perVoice = 0.085 / Math.sqrt(chord.length);
      for (let i = 0; i < chord.length; i++) {
        const pan = chord.length > 1 ? -0.3 + (i / (chord.length - 1)) * 0.6 : 0;
        this.playPatch(track.padPatch, noteToFreq(chord[i]), time, padDur, perVoice, false, pan);
      }
    }

    // 4. FM Synth Bass (boosted subtly during Boss / Act II escalation)
    const bassNote = track.bass[idx % track.bass.length];
    if (bassNote) {
      const bassVol = isBoss || isAct2 ? 0.24 : 0.19;
      this.playPatch('bass', noteToFreq(bassNote), time, stepDur * 1.65, bassVol, false, 0);
    }

    // 5. Act II Heroic Reprise Counter-Melody (Soaring Brass / Flute layer!)
    if (isAct2 && track.act2Counter) {
      const counterNote = track.act2Counter[idx % track.act2Counter.length];
      if (counterNote) {
        const counterPatch: InstrumentPatch =
          track.leadPatch === 'brass' ? 'flute' : 'brass';
        this.playPatch(
          counterPatch,
          noteToFreq(counterNote),
          time,
          stepDur * 1.85,
          0.115,
          true,
          -0.28,
        );
      }
    }

    // 6. 16-Bit Percussion Kit (Seamless Boss & Act II Driving Percussion Layering!)
    const baseHit = track.perc[idx % track.perc.length];
    const bossHit =
      (isBoss || isAct2) && track.bossPerc
        ? track.bossPerc[idx % track.bossPerc.length]
        : null;

    if (bossHit) {
      this.playPerc(bossHit, time, isBoss ? 1.05 : 0.82);
    } else if (baseHit) {
      this.playPerc(baseHit, time, 0.85);
    }
  }

  private connectVoice(node: AudioNode, sendDelay: boolean, panValue: number, reverbAmt = 0.34): void {
    if (!this.ctx || !this.musicMixBus || !this.reverbSend || !this.delaySend) return;

    let out: AudioNode = node;
    if (typeof this.ctx.createStereoPanner === 'function' && panValue !== 0) {
      const panner = this.ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, panValue));
      node.connect(panner);
      out = panner;
    }

    out.connect(this.musicMixBus);

    if (reverbAmt > 0) {
      const rev = this.ctx.createGain();
      rev.gain.value = reverbAmt;
      out.connect(rev);
      rev.connect(this.reverbSend);
    }

    if (sendDelay) {
      out.connect(this.delaySend);
    }
  }

  private playPatch(
    patch: InstrumentPatch,
    freq: number,
    time: number,
    dur: number,
    vol: number,
    sendDelay: boolean,
    pan: number,
  ): void {
    const ctx = this.ctx;
    if (!ctx) return;

    if (patch === 'flute') {
      // Heroic 16-Bit Flute / Ocarina: Filtered triangle + sine with delayed vibrato LFO
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      osc1.type = 'triangle';
      osc2.type = 'sine';
      osc1.frequency.setValueAtTime(freq, time);
      osc2.frequency.setValueAtTime(freq * 2, time);

      // Delayed LFO pitch vibrato (warms up after 120ms like real breath)
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(5.3, time);
      lfoGain.gain.setValueAtTime(0.01, time);
      lfoGain.gain.linearRampToValueAtTime(freq * 0.0085, time + Math.min(0.18, dur * 0.55));
      lfo.connect(lfoGain);
      lfoGain.connect(osc1.frequency);

      const g2 = ctx.createGain();
      g2.gain.value = 0.16;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, time);
      filter.Q.value = 1.1;

      const env = ctx.createGain();
      const atk = Math.min(0.045, dur * 0.25);
      const rel = 0.14;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol, time + atk);
      env.gain.setValueAtTime(vol * 0.88, time + dur);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur + rel);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(env);
      this.connectVoice(env, sendDelay, pan, 0.42);

      osc1.start(time);
      osc2.start(time);
      lfo.start(time);
      const stopAt = time + dur + rel + 0.03;
      osc1.stop(stopAt);
      osc2.stop(stopAt);
      lfo.stop(stopAt);
      return;
    }

    if (patch === 'strings') {
      // 16-Bit Strings & Choir Pad: Detuned dual-sawtooth through warm low-pass filter
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, time);
      oscB.frequency.setValueAtTime(freq, time);
      oscA.detune.setValueAtTime(-7.5, time);
      oscB.detune.setValueAtTime(7.5, time);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(980, time);
      filter.frequency.linearRampToValueAtTime(1520, time + Math.min(0.28, dur * 0.45));
      filter.frequency.linearRampToValueAtTime(1120, time + dur);
      filter.Q.value = 0.9;

      const env = ctx.createGain();
      const atk = Math.min(0.11, dur * 0.3);
      const rel = 0.28;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol, time + atk);
      env.gain.setValueAtTime(vol * 0.86, time + dur);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur + rel);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(env);
      this.connectVoice(env, false, pan, 0.55);

      oscA.start(time);
      oscB.start(time);
      const stopAt = time + dur + rel + 0.04;
      oscA.stop(stopAt);
      oscB.stop(stopAt);
      return;
    }

    if (patch === 'harp') {
      // Celtic Harp / Lute Pluck: Fast-decay triangle + 2x FM harmonic shimmer
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();

      carrier.type = 'triangle';
      carrier.frequency.setValueAtTime(freq, time);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 2, time);
      modGain.gain.setValueAtTime(freq * 1.35, time);
      modGain.gain.exponentialRampToValueAtTime(1, time + 0.14);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3600, time);
      filter.frequency.exponentialRampToValueAtTime(1100, time + Math.max(0.25, dur));

      const env = ctx.createGain();
      const decay = Math.max(0.32, dur * 1.45);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 1.15, time + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, time + decay);

      carrier.connect(filter);
      filter.connect(env);
      this.connectVoice(env, true, pan, 0.48);

      carrier.start(time);
      mod.start(time);
      const stopAt = time + decay + 0.03;
      carrier.stop(stopAt);
      mod.stop(stopAt);
      return;
    }

    if (patch === 'brass') {
      // Heroic 16-Bit Synth Brass: Detuned dual-sawtooth + filter swell
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'sawtooth';
      oscB.type = 'sawtooth';
      oscA.frequency.setValueAtTime(freq, time);
      oscB.frequency.setValueAtTime(freq, time);
      oscA.detune.setValueAtTime(-5, time);
      oscB.detune.setValueAtTime(5, time);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, time);
      filter.frequency.linearRampToValueAtTime(2450, time + 0.055);
      filter.frequency.exponentialRampToValueAtTime(1280, time + dur + 0.08);
      filter.Q.value = 1.6;

      const env = ctx.createGain();
      const rel = 0.12;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol * 0.95, time + 0.032);
      env.gain.setValueAtTime(vol * 0.82, time + dur);
      env.gain.exponentialRampToValueAtTime(0.0001, time + dur + rel);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(env);
      this.connectVoice(env, sendDelay, pan, 0.36);

      oscA.start(time);
      oscB.start(time);
      const stopAt = time + dur + rel + 0.03;
      oscA.stop(stopAt);
      oscB.stop(stopAt);
      return;
    }

    if (patch === 'bell') {
      // Crystalline 16-Bit Bell / Electric Piano: Pure sine + 3.0x FM overtone decay
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, time);
      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * 3.0, time);
      modGain.gain.setValueAtTime(freq * 1.15, time);
      modGain.gain.exponentialRampToValueAtTime(0.5, time + 0.24);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);

      const env = ctx.createGain();
      const decay = Math.max(0.55, dur * 1.85);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(vol, time + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0001, time + decay);

      carrier.connect(env);
      this.connectVoice(env, true, pan, 0.58);

      carrier.start(time);
      mod.start(time);
      const stopAt = time + decay + 0.03;
      carrier.stop(stopAt);
      mod.stop(stopAt);
      return;
    }

    // 'bass' — Warm FM Synth Bass with snappy low-pass filter envelope
    const carrier = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    carrier.type = 'triangle';
    carrier.frequency.setValueAtTime(freq, time);
    mod.type = 'sine';
    mod.frequency.setValueAtTime(freq * 2, time);
    modGain.gain.setValueAtTime(freq * 0.9, time);
    modGain.gain.exponentialRampToValueAtTime(1, time + 0.09);

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(920, time);
    filter.frequency.exponentialRampToValueAtTime(240, time + Math.min(0.18, dur));
    filter.Q.value = 1.4;

    const env = ctx.createGain();
    const rel = 0.08;
    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(vol, time + 0.008);
    env.gain.setValueAtTime(vol * 0.8, time + dur * 0.7);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur + rel);

    carrier.connect(filter);
    filter.connect(env);
    this.connectVoice(env, false, 0, 0.08);

    carrier.start(time);
    mod.start(time);
    const stopAt = time + dur + rel + 0.02;
    carrier.stop(stopAt);
    mod.stop(stopAt);
  }

  private playPerc(hit: PercHit, time: number, gainScale: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicMixBus) return;

    if (hit === 'K' || hit === 'k') {
      // Pitch-swept sine kick
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(hit === 'K' ? 148 : 118, time);
      osc.frequency.exponentialRampToValueAtTime(42, time + 0.11);
      const amp = (hit === 'K' ? 0.28 : 0.17) * gainScale;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(amp, time + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.15);
      osc.connect(env);
      this.connectVoice(env, false, 0, 0.06);
      osc.start(time);
      osc.stop(time + 0.17);
      return;
    }

    if (hit === 'T') {
      // Orchestral 16-bit Timpani for boss battles & dramatic surges
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(108, time);
      osc.frequency.exponentialRampToValueAtTime(68, time + 0.18);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.3 * gainScale, time + 0.007);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
      osc.connect(env);
      this.connectVoice(env, false, -0.15, 0.35);
      osc.start(time);
      osc.stop(time + 0.4);
      return;
    }

    if (hit === 'C') {
      // Hollow woodblock / rim click (Ironroot Forest & Suspense)
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(840, time);
      osc.frequency.exponentialRampToValueAtTime(490, time + 0.032);
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(0.1 * gainScale, time + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, time + 0.045);
      osc.connect(env);
      this.connectVoice(env, true, 0.18, 0.35);
      osc.start(time);
      osc.stop(time + 0.06);
      return;
    }

    if (!this.noiseBuffer) return;

    if (hit === 'S') {
      // Filtered noise + resonant tone 16-bit snare
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(2100, time);
      filter.Q.value = 1.0;
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(0.0001, time);
      nEnv.gain.linearRampToValueAtTime(0.18 * gainScale, time + 0.003);
      nEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.13);
      src.connect(filter);
      filter.connect(nEnv);
      this.connectVoice(nEnv, false, 0.05, 0.24);
      src.start(time);
      src.stop(time + 0.15);

      const body = ctx.createOscillator();
      const bEnv = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(215, time);
      body.frequency.exponentialRampToValueAtTime(125, time + 0.065);
      bEnv.gain.setValueAtTime(0.0001, time);
      bEnv.gain.linearRampToValueAtTime(0.14 * gainScale, time + 0.003);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.085);
      body.connect(bEnv);
      this.connectVoice(bEnv, false, 0.05, 0.12);
      body.start(time);
      body.stop(time + 0.1);
      return;
    }

    // 'H' / 'h' — Crisp metallic hi-hat
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600, time);
    const hEnv = ctx.createGain();
    const amp = (hit === 'H' ? 0.075 : 0.045) * gainScale;
    hEnv.gain.setValueAtTime(0.0001, time);
    hEnv.gain.linearRampToValueAtTime(amp, time + 0.002);
    hEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.042);
    src.connect(hp);
    hp.connect(hEnv);
    this.connectVoice(hEnv, false, 0.24, 0.12);
    src.start(time);
    src.stop(time + 0.055);
  }

  /**
   * Crisp 16-bit JRPG Victory Fanfare stinger (Brass + Harp arpeggio + Timpani)
   * played through the studio effects bus upon defeating a Warden or Blight Boss.
   */
  public playVictoryFanfare(): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicMixBus || !this.enabled) return;
    const now = ctx.currentTime + 0.02;

    // Triumphant brass triplet pickup -> soaring resolution chord
    const leadNotes: Array<[string, number, number]> = [
      ['C5', 0.0, 0.09],
      ['C5', 0.1, 0.09],
      ['C5', 0.2, 0.09],
      ['C5', 0.3, 0.26],
      ['Ab4', 0.58, 0.24],
      ['Bb4', 0.84, 0.24],
      ['C5', 1.1, 0.16],
      ['Bb4', 1.28, 0.12],
      ['C5', 1.42, 0.65],
    ];
    for (const [note, off, dur] of leadNotes) {
      this.playPatch('brass', noteToFreq(note), now + off, dur, 0.2, true, -0.05);
    }

    // Sparkling harp cascade on the final resolution
    const arpNotes = ['C4', 'E4', 'G4', 'C5', 'E5', 'G5', 'C6'];
    arpNotes.forEach((n, idx) => {
      this.playPatch('harp', noteToFreq(n), now + 1.42 + idx * 0.055, 0.55, 0.14, true, 0.25);
    });

    // Orchestral timpani punctuation
    this.playPerc('T', now + 0.3, 1.0);
    this.playPerc('T', now + 1.42, 1.15);
  }
}
