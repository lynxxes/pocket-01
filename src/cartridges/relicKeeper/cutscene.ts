import {
  clearScreen,
  drawBox,
  drawDitherRect,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../../engine/pixelFont';
import type { AudioSynth, BgmTrackId, InputState, Palette2Bit } from '../../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../engine/types';
import type { CutsceneBeat, CutsceneMood, RealmDefinition } from './realms';
import { MONSTER_SPRITES, RELIC_ROOM_SPRITES } from './sprites';

export interface ActiveCutscene {
  realm: RealmDefinition;
  act: 1 | 2;
  subtitle: string;
  beats: CutsceneBeat[];
  beatIndex: number;
  revealedChars: number;
  charAccum: number;
  blipCooldown: number;
  flashTimer: number;
  flashKind: 'decay' | 'heal' | 'shock' | null;
  elapsed: number;
  onComplete: () => void;
}

export function moodToTrackId(mood: CutsceneMood, realmTrack: BgmTrackId): BgmTrackId {
  switch (mood) {
    case 'HAPPY':
      return 'scene-happy';
    case 'SURPRISE':
      return 'scene-surprise';
    case 'SUSPENSE':
      return 'scene-suspense';
    case 'SADNESS':
      return 'scene-sadness';
    case 'REVEAL':
      return 'scene-reveal';
    case 'TRIUMPH':
      return 'scene-true-ending';
    default:
      return realmTrack;
  }
}

export function createCutscene(
  realm: RealmDefinition,
  act: 1 | 2,
  subtitle: string,
  beats: CutsceneBeat[],
  audio: AudioSynth | null,
  onComplete: () => void,
): ActiveCutscene {
  const first = beats[0];
  const cs: ActiveCutscene = {
    realm,
    act,
    subtitle,
    beats,
    beatIndex: 0,
    revealedChars: 0,
    charAccum: 0,
    blipCooldown: 0,
    flashTimer: first?.flash ? 0.42 : 0,
    flashKind: first?.flash ?? null,
    elapsed: 0,
    onComplete,
  };
  if (first && audio) {
    audio.startBgm(
      moodToTrackId(first.mood, realm.bgmTrack),
      act === 2 && first.mood === 'REALM' ? 'act2' : 'normal',
    );
  }
  return cs;
}

function totalBeatChars(beat: CutsceneBeat): number {
  return beat.lines.reduce((acc, line) => acc + line.length, 0);
}

/**
 * Updates the active cutscene. Returns true if the cutscene has finished/skipped.
 */
export function updateCutscene(
  cs: ActiveCutscene,
  dt: number,
  input: InputState,
  audio: AudioSynth | null,
  haptics?: (pattern: number | number[]) => void,
): boolean {
  cs.elapsed += dt;
  if (cs.flashTimer > 0) {
    cs.flashTimer = Math.max(0, cs.flashTimer - dt);
  }
  if (cs.blipCooldown > 0) {
    cs.blipCooldown = Math.max(0, cs.blipCooldown - dt);
  }

  // START skips the cutscene immediately
  if (input.justPressed.start) {
    audio?.playCancel();
    cs.onComplete();
    return true;
  }

  const beat = cs.beats[cs.beatIndex];
  if (!beat) {
    cs.onComplete();
    return true;
  }

  const totalChars = totalBeatChars(beat);

  // Character-by-character typewriter reveal (~42 chars/sec)
  if (cs.revealedChars < totalChars) {
    cs.charAccum += dt * 42;
    const add = Math.floor(cs.charAccum);
    if (add > 0) {
      cs.charAccum -= add;
      const prev = cs.revealedChars;
      cs.revealedChars = Math.min(totalChars, cs.revealedChars + add);
      if (cs.revealedChars > prev && cs.blipCooldown <= 0) {
        audio?.playSpeechBlip(beat.voicePitch ?? 520);
        cs.blipCooldown = 0.065;
      }
    }
  }

  // A, B, Jog Press, or Canvas Tap: finish line or advance to next beat
  const advancePressed =
    input.justPressed.a || input.justPressed.b || input.jogPressed || Boolean(input.tap);

  if (advancePressed) {
    if (cs.revealedChars < totalChars) {
      cs.revealedChars = totalChars;
      audio?.playMoveCursor();
    } else {
      cs.beatIndex++;
      if (cs.beatIndex >= cs.beats.length) {
        audio?.playSelect();
        cs.onComplete();
        return true;
      }
      const next = cs.beats[cs.beatIndex];
      cs.revealedChars = 0;
      cs.charAccum = 0;
      cs.flashKind = next.flash ?? null;
      cs.flashTimer = next.flash ? 0.45 : 0;
      if (next.flash === 'decay' || next.flash === 'shock') {
        audio?.playHit(true);
        haptics?.([18, 22, 12]);
      } else if (next.flash === 'heal') {
        audio?.playRelicSparkle();
        haptics?.(12);
      } else {
        audio?.playMoveCursor();
      }
      if (audio) {
        audio.startBgm(
          moodToTrackId(next.mood, cs.realm.bgmTrack),
          cs.act === 2 && next.mood === 'REALM' ? 'act2' : 'normal',
        );
      }
    }
  }

  return false;
}

// ============================================================================
// PROCEDURAL 2-BIT SCENE VIGNETTE RENDERERS (STRICT 4-SHADE MONOCHROME)
// ============================================================================

function drawLandscapeVignette(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  realm: RealmDefinition,
  state: 'intact' | 'decayed' | 'healing',
  t: number,
  vx: number,
  vy: number,
  vw: number,
  vh: number,
): void {
  const decayed = state === 'decayed';
  const healing = state === 'healing';

  // 1. Sky Backing (transforms dramatically between intact, decayed, and healing!)
  if (decayed) {
    drawDitherRect(ctx, vx, vy, vw, vh, palette, 2, 3);
  } else if (healing) {
    drawRect(ctx, vx, vy, vw, vh, palette, 0);
    // Radiant diagonal sunbeams
    for (let i = 0; i < 6; i++) {
      const bx = vx + 14 + i * 38 + Math.round(Math.sin(t * 2 + i) * 3);
      drawDitherRect(ctx, bx, vy, 12, vh - 16, palette, 0, 1);
    }
  } else if (realm.index <= 2) {
    drawRect(ctx, vx, vy, vw, vh, palette, 0);
    drawDitherRect(ctx, vx, vy, vw, 18, palette, 0, 1);
  } else if (realm.index <= 5) {
    drawDitherRect(ctx, vx, vy, vw, vh, palette, 0, 1);
  } else {
    drawDitherRect(ctx, vx, vy, vw, vh, palette, 1, 2);
  }

  // 2. Realm-Specific Landmark Architecture
  const horizonY = vy + 52;
  const idx = realm.index;

  if (idx === 0) {
    // SUNLIT VALE: Sun disk + rolling pastoral hills + altar + flowers
    if (!decayed) {
      drawBox(ctx, vx + 172, vy + 10, 18, 18, palette, 0, 2);
      drawRect(ctx, vx + 175, vy + 13, 12, 12, palette, 0);
    } else {
      // Darkened eclipsed sun
      drawBox(ctx, vx + 172, vy + 10, 18, 18, palette, 3, 1);
    }
    // Rolling hills
    for (let x = 0; x < vw; x += 2) {
      const h1 = Math.round(Math.sin(x * 0.032) * 8 + 18);
      drawRect(ctx, vx + x, vy + vh - h1, 2, h1, palette, decayed ? 2 : 1);
      const h2 = Math.round(Math.cos(x * 0.048 + 1.2) * 6 + 11);
      drawRect(ctx, vx + x, vy + vh - h2, 2, h2, palette, decayed ? 3 : 2);
    }
    // Mossy central shrine pedestal
    drawBox(ctx, vx + 98, vy + 46, 36, 20, palette, decayed ? 2 : 1, 3);
    drawRect(ctx, vx + 104, vy + 50, 24, 4, palette, decayed ? 3 : 0);
  } else if (idx === 1) {
    // TIDEGLASS COAST: Lighthouse ruin + ocean waves (waves freeze flat when decayed!)
    drawBox(ctx, vx + 166, vy + 16, 18, 38, palette, decayed ? 2 : 1, 3);
    drawRect(ctx, vx + 164, vy + 14, 22, 4, palette, 3);
    drawRect(ctx, vx + 170, vy + 18, 10, 7, palette, decayed ? 3 : 0);
    // Ocean horizon
    drawRect(ctx, vx, horizonY, vw, vh - 52, palette, decayed ? 3 : 2);
    for (let w = 0; w < 14; w++) {
      const waveShift = decayed ? 0 : Math.round(Math.sin(t * 4 + w) * 5);
      const wx = vx + ((w * 20 + waveShift + vw) % (vw - 12));
      const wy = horizonY + 5 + (w % 3) * 8;
      drawRect(ctx, wx, wy, 10, decayed ? 1 : 2, palette, decayed ? 2 : 0);
    }
  } else if (idx === 2) {
    // AMBER STEPPES: Wind monoliths + sweeping wind streaks (stilled on decay)
    drawRect(ctx, vx, horizonY, vw, vh - 52, palette, decayed ? 2 : 1);
    drawBox(ctx, vx + 42, vy + 24, 14, 34, palette, 1, 3);
    drawBox(ctx, vx + 106, vy + 18, 18, 40, palette, 1, 3);
    drawBox(ctx, vx + 176, vy + 28, 14, 30, palette, 1, 3);
    if (!decayed) {
      for (let i = 0; i < 6; i++) {
        const sx = vx + (((Math.floor(t * 42) + i * 44) % (vw + 24)) - 24);
        const sy = vy + 12 + i * 9;
        drawRect(ctx, Math.max(vx, sx), sy, 18, 1, palette, 2);
      }
    }
  } else if (idx === 3) {
    // IRONROOT FOREST: Towering gnarled trunks + canopy
    drawRect(ctx, vx, horizonY + 8, vw, vh - 60, palette, 2);
    const trunks = [18, 62, 114, 166, 204];
    for (const tx of trunks) {
      drawRect(ctx, vx + tx, vy + 6, 14, vh - 12, palette, 3);
      drawRect(ctx, vx + tx + 3, vy + 6, 4, vh - 12, palette, decayed ? 2 : 1);
    }
    // Canopy leaves or jagged dead branches
    drawDitherRect(ctx, vx, vy, vw, 18, palette, decayed ? 3 : 2, 3);
  } else if (idx === 4) {
    // CINDER PEAKS: Jagged volcanic caldera + glowing magma / ash plumes
    for (let x = 0; x < vw; x += 2) {
      const ridge =
        Math.abs(((x + 20) % 76) - 38) * 0.8 + (x > 80 && x < 152 ? 12 : 4);
      const h = Math.max(12, Math.round(48 - ridge));
      drawRect(ctx, vx + x, vy + vh - h, 2, h, palette, 3);
      if (h > 18) {
        drawRect(ctx, vx + x, vy + vh - h + 2, 2, 4, palette, decayed ? 2 : 1);
      }
    }
    // Glowing crater seam
    drawRect(ctx, vx + 96, vy + 46, 36, 4, palette, decayed ? 2 : 0);
  } else if (idx === 5) {
    // FROSTVEIL SPIRE: Tall crystalline abbey spire + crisp starfield
    drawRect(ctx, vx, horizonY + 6, vw, vh - 58, palette, 1);
    // Spire silhouette
    drawBox(ctx, vx + 100, vy + 24, 32, 44, palette, 0, 3);
    drawRect(ctx, vx + 108, vy + 14, 16, 12, palette, 3);
    drawRect(ctx, vx + 114, vy + 6, 4, 10, palette, 3);
    drawRect(ctx, vx + 112, vy + 32, 8, 16, palette, 3);
    for (let s = 0; s < 14; s++) {
      const sx = vx + ((s * 37 + 11) % (vw - 8));
      const sy = vy + 6 + ((s * 19) % 34);
      drawRect(ctx, sx, sy, 2, 2, palette, decayed ? 1 : 0);
    }
  } else if (idx === 6) {
    // ASHEN WASTES: Collapsing fortress towers & battlements
    drawRect(ctx, vx, horizonY + 4, vw, vh - 56, palette, 2);
    drawBox(ctx, vx + 26, vy + 24, 28, 36, palette, 2, 3);
    drawBox(ctx, vx + 92, vy + 18, 46, 44, palette, 2, 3);
    drawBox(ctx, vx + 174, vy + 28, 28, 34, palette, 2, 3);
    drawRect(ctx, vx + 108, vy + 38, 14, 24, palette, 3);
  } else {
    // HOLLOW THRESHOLD: Floating fractured void monolith gate
    drawBox(ctx, vx + 82, vy + 12, 68, 56, palette, 3, 1);
    drawBox(ctx, vx + 92, vy + 20, 48, 42, palette, decayed ? 3 : 2, 0);
    const pulse = Math.floor(t * 5) % 2 === 0;
    drawDitherRect(ctx, vx + 98, vy + 26, 36, 30, palette, pulse ? 3 : 2, 3);
  }

  // 3. Decay Overlay: Sky Rifts, Static Tears & Falling Ash!
  if (decayed) {
    // Jagged sky fracture rift
    for (let k = 0; k < 22; k++) {
      const rx = vx + 50 + k * 6;
      const ry = vy + 8 + ((k * 7) % 14) + Math.floor(k * 0.9);
      drawRect(ctx, rx, ry, 5, 2, palette, 0);
      drawRect(ctx, rx + 1, ry + 2, 4, 2, palette, 3);
    }
    // Falling ash & corrupted static pixels
    for (let a = 0; a < 24; a++) {
      const ax = vx + ((a * 29 + Math.floor(t * 14 * ((a % 2) + 1))) % (vw - 4));
      const ay = vy + ((a * 17 + Math.floor(t * 22)) % (vh - 4));
      drawRect(ctx, ax, ay, 2, 2, palette, a % 2 === 0 ? 0 : 3);
    }
  } else if (healing) {
    // Rising golden sparkle motes
    for (let s = 0; s < 16; s++) {
      const sx = vx + ((s * 31 + 14) % (vw - 8));
      const sy = vy + vh - 6 - ((s * 13 + Math.floor(t * 28)) % (vh - 10));
      drawRect(ctx, sx, sy, 2, 2, palette, s % 2 === 0 ? 0 : 3);
    }
  }
}

export function renderCutscene(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  cs: ActiveCutscene,
): void {
  const beat = cs.beats[cs.beatIndex];
  if (!beat) return;

  clearScreen(ctx, palette, 0);

  // Micro-shake on dramatic flash
  const shakeX =
    cs.flashTimer > 0.15 ? (Math.floor(cs.elapsed * 50) % 2 === 0 ? -2 : 2) : 0;

  ctx.save();
  ctx.translate(shakeX, 0);

  // --- Top Header Strip (y=0..12) ---
  drawRect(ctx, 0, 0, SCREEN_WIDTH, 12, palette, 3);
  drawMiniText(
    ctx,
    `R${cs.realm.index + 1}: ${cs.realm.name} // ${cs.subtitle}`,
    5,
    3,
    palette,
    0,
  );
  drawMiniText(ctx, 'START:SKIP', SCREEN_WIDTH - 5, 3, palette, 1, 'right');

  // --- Top Scene Vignette Panel (x=4..236, y=14..100) ---
  const vx = 6;
  const vy = 16;
  const vw = SCREEN_WIDTH - 12;
  const vh = 82;
  drawBox(ctx, 4, 14, SCREEN_WIDTH - 8, 86, palette, 0, 3);

  const v = beat.vignette;
  if (v === 'landscape-intact') {
    drawLandscapeVignette(ctx, palette, cs.realm, 'intact', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'landscape-decayed') {
    drawLandscapeVignette(ctx, palette, cs.realm, 'decayed', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'landscape-healing') {
    drawLandscapeVignette(ctx, palette, cs.realm, 'healing', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'warden' || v === 'blight-boss') {
    // Dramatic 2-Bit Portrait Confrontation Frame
    drawDitherRect(ctx, vx, vy, vw, vh, palette, v === 'blight-boss' ? 2 : 1, 3);
    // Horizontal dramatic speed-bars
    for (let i = 0; i < 7; i++) {
      const sy = vy + 6 + i * 11;
      const len = 28 + ((i * 19 + Math.floor(cs.elapsed * 30)) % 34);
      drawRect(ctx, vx, sy, len, 2, palette, 3);
      drawRect(ctx, vx + vw - len, sy, len, 2, palette, 3);
    }
    drawBox(ctx, vx + 78, vy + 10, 72, 62, palette, v === 'blight-boss' ? 3 : 0, 3, 2);
    const spriteKey =
      v === 'blight-boss' ? cs.realm.blightBoss.spriteKey : cs.realm.warden.spriteKey;
    const sprite = MONSTER_SPRITES[spriteKey] ?? MONSTER_SPRITES.boss_malakor;
    const bob = Math.round(Math.sin(cs.elapsed * 4.5) * 2);
    drawSprite(ctx, sprite, vx + 90, vy + 16 + bob, palette, 3);
  } else if (v === 'relic-claim' || v === 'relic-return') {
    const returning = v === 'relic-return';
    drawLandscapeVignette(
      ctx,
      palette,
      cs.realm,
      returning ? 'healing' : 'intact',
      cs.elapsed,
      vx,
      vy,
      vw,
      vh,
    );
    // Central glowing Relic medallion
    drawBox(ctx, vx + 84, vy + 14, 60, 54, palette, returning ? 0 : 3, returning ? 3 : 0, 2);
    const relicSprite = RELIC_ROOM_SPRITES[cs.realm.relic.spriteKey] ?? RELIC_ROOM_SPRITES.seed_dawn;
    const floatY = Math.round(Math.sin(cs.elapsed * 5) * 2);
    drawSprite(ctx, relicSprite, vx + 96, vy + 22 + floatY, palette, 3);
    drawMiniText(
      ctx,
      cs.realm.relic.name,
      vx + vw / 2,
      vy + 60,
      palette,
      returning ? 3 : 0,
      'center',
    );
  } else if (v === 'reveal-blight') {
    // Haunting Realm 8 Reveal: Cracked Archive Window + Dark Void Eclipse + 8 Broken Seals!
    drawRect(ctx, vx, vy, vw, vh, palette, 3);
    drawDitherRect(ctx, vx + 4, vy + 4, vw - 8, vh - 8, palette, 2, 3);
    // Fractured Archive Arched Window silhouette
    drawBox(ctx, vx + 78, vy + 8, 72, 66, palette, 3, 0);
    // Pulsing Hollow Eclipse Eye
    const pulse = Math.floor(cs.elapsed * 4) % 2 === 0;
    drawBox(ctx, vx + 100, vy + 24, 28, 28, palette, 0, 3);
    drawRect(ctx, vx + 105, vy + 29, 18, 18, palette, 3);
    drawRect(ctx, vx + 112, vy + 33, 4, 10, palette, pulse ? 0 : 1);
    // 8 broken ward shards orbiting in static
    for (let i = 0; i < 8; i++) {
      const ang = cs.elapsed * 0.9 + (i * Math.PI) / 4;
      const ox = Math.round(vx + 114 + Math.cos(ang) * 58);
      const oy = Math.round(vy + 40 + Math.sin(ang) * 26);
      drawRect(ctx, ox - 2, oy - 2, 5, 5, palette, i % 2 === 0 ? 0 : 1);
    }
  } else {
    // true-ending: Sunlit Vale fully restored beneath golden rays
    drawLandscapeVignette(ctx, palette, cs.realm, 'healing', cs.elapsed, vx, vy, vw, vh);
    drawBox(ctx, vx + 34, vy + 18, vw - 68, 34, palette, 0, 3, 2);
    drawText(ctx, 'THE EIGHT WARDS', vx + vw / 2, vy + 24, palette, 3, 1, 'center');
    drawMiniText(ctx, 'STAND WHOLE ONCE MORE', vx + vw / 2, vy + 39, palette, 2, 'center');
  }

  // Screen flash on Relic Claim (decay) / Seal Restore (heal) / Shock!
  if (cs.flashTimer > 0) {
    const flashShade = cs.flashKind === 'decay' ? 3 : 0;
    if (cs.flashTimer > 0.22 || Math.floor(cs.flashTimer * 28) % 2 === 0) {
      drawRect(ctx, vx, vy, vw, vh, palette, flashShade);
    }
  }

  // --- Bottom Framed RPG Dialogue Box (x=4..236, y=103..157) ---
  drawBox(ctx, 4, 104, SCREEN_WIDTH - 8, SCREEN_HEIGHT - 107, palette, 0, 3, 2);

  // Speaker Name Plaque
  const speakerW = Math.min(130, beat.speaker.length * 4 + 14);
  drawBox(ctx, 10, 96, speakerW, 11, palette, 3, 0);
  drawMiniText(ctx, beat.speaker, 16, 99, palette, 0);

  // Typewriter Revealed Text (2-3 crisp lines)
  let remaining = cs.revealedChars;
  for (let i = 0; i < beat.lines.length; i++) {
    const line = beat.lines[i];
    const shown = line.slice(0, Math.max(0, remaining));
    remaining -= line.length;
    drawMiniText(ctx, shown, 12, 113 + i * 11, palette, 3);
  }

  // Beat counter + blinking Advance prompt
  const doneTyping = cs.revealedChars >= totalBeatChars(beat);
  drawMiniText(
    ctx,
    `${cs.beatIndex + 1}/${cs.beats.length}`,
    12,
    148,
    palette,
    2,
  );
  if (doneTyping && Math.floor(cs.elapsed * 4.5) % 2 === 0) {
    drawMiniText(ctx, 'A:NEXT v', SCREEN_WIDTH - 12, 148, palette, 3, 'right');
  } else if (!doneTyping) {
    drawMiniText(ctx, 'A:FAST', SCREEN_WIDTH - 12, 148, palette, 2, 'right');
  }

  ctx.restore();
}
