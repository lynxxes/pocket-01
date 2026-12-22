import {
  clearScreen,
  drawBox,
  drawMiniText,
  drawRect,
  drawSprite,
  drawText,
} from '../../engine/pixelFont';
import type { AudioSynth, BgmTrackId, InputState, Palette2Bit } from '../../engine/types';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../engine/types';
import type { CutsceneBeat, CutsceneMood, RealmDefinition } from './realms';
import {
  ASH_FLAKE_3,
  BELL_GANTRY_24,
  BROKEN_CASTLE_40,
  CANOPY_BOUGH_32,
  CLOUD_PUFF_26,
  COAST_LIGHTHOUSE_28,
  COAST_SEA_ARCH_34,
  CRACK_SKY_26,
  CRUMBLING_STEPS_46,
  FINAL_GATE_38,
  FOREST_TRUNK_LEFT_24,
  FOREST_TRUNK_RIGHT_24,
  GRASS_TUFT_14,
  ICE_ABBEY_44,
  ICICLE_FRINGE_24,
  MONOLITH_TALL_16,
  MOON_CRESCENT_16,
  OBSIDIAN_LEDGE_26,
  PORTRAIT_CREST_CORNER_10,
  ROOT_DAIS_30,
  SHRINE_ALTAR_26,
  SMOKE_PLUME_26,
  SPARKLE_5,
  STEPPE_MESA_42,
  SUN_ECLIPSED_22,
  SUN_RADIANT_22,
  TREE_DEAD_20,
  TREE_OAK_20,
  TREE_PINE_16,
  VALE_COTTAGE_36,
  VALE_COTTAGE_DECAYED_36,
  VIADUCT_ARCH_38,
  VOID_PILLAR_14,
  VOID_VORTEX_36,
  VOLCANO_PEAK_48,
  WAVE_CREST_20,
  drawBayerRect,
  drawBayerSky,
  drawLightShafts,
  drawPixelTerrain,
  drawSpriteFlippedX,
  drawSpriteFlippedY,
} from './sceneArt';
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
// HAND-CRAFTED 2-BIT PIXEL-ART REALM LANDSCAPES (ZERO PLACEHOLDER RECTANGLES)
// ============================================================================

function drawOrnateCornerCrests(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  drawSprite(ctx, PORTRAIT_CREST_CORNER_10, x, y, palette, 1);
  drawSpriteFlippedX(ctx, PORTRAIT_CREST_CORNER_10, x + w - 10, y, palette, 1);
  drawSpriteFlippedY(ctx, PORTRAIT_CREST_CORNER_10, x, y + h - 10, palette, 1);
  const flipXY = [...PORTRAIT_CREST_CORNER_10]
    .reverse()
    .map((r) => r.split('').reverse().join(''));
  drawSprite(ctx, flipXY, x + w - 10, y + h - 10, palette, 1);
}

function drawDecayAtmosphere(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  t: number,
): void {
  // Hand-drawn jagged pixel-art sky rifts
  drawSprite(ctx, CRACK_SKY_26, vx + 32, vy + 4, palette, 1);
  drawSpriteFlippedX(ctx, CRACK_SKY_26, vx + vw - 60, vy + 8, palette, 1);

  // Drifting 2-bit ash flakes
  for (let i = 0; i < 12; i++) {
    const ax = vx + ((i * 23 + Math.floor(t * (10 + (i % 3) * 4))) % (vw - 4));
    const ay = vy + ((i * 17 + Math.floor(t * (15 + (i % 2) * 7))) % (vh - 4));
    drawSprite(ctx, ASH_FLAKE_3, ax, ay, palette, 1);
  }
}

function drawHealingAtmosphere(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  vx: number,
  vy: number,
  vw: number,
  vh: number,
  t: number,
): void {
  drawLightShafts(ctx, vx, vy, vw, vh, palette, 5, t, 0);
  for (let i = 0; i < 10; i++) {
    const sx = vx + 10 + ((i * 23) % (vw - 20));
    const sy = vy + vh - 8 - ((i * 15 + Math.floor(t * 20)) % (vh - 14));
    drawSprite(ctx, SPARKLE_5, sx, sy, palette, 1);
  }
}

function drawRealmLandscape(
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
  const relicSprite = RELIC_ROOM_SPRITES[realm.relic.spriteKey] ?? RELIC_ROOM_SPRITES.seed_dawn;
  const relicBob = Math.round(Math.sin(t * 4.2) * 1);

  ctx.save();
  ctx.beginPath();
  ctx.rect(vx, vy, vw, vh);
  ctx.clip();

  const idx = realm.index;

  // ==========================================================================
  // 1. SUNLIT VALE — Pitched-Roof Cottage, Rolling Hills, Oaks/Pines, Sun & Shrine
  // ==========================================================================
  if (idx === 0) {
    if (decayed) {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 2, 1);
    } else {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 0, 0, 1);
    }

    // Celestial disc + drifting pixel-art clouds
    drawSprite(ctx, decayed ? SUN_ECLIPSED_22 : SUN_RADIANT_22, vx + 178, vy + 5, palette, 1);
    const cloudShift = decayed ? 0 : Math.floor(t * 4);
    drawSprite(ctx, CLOUD_PUFF_26, vx + ((14 + cloudShift) % (vw - 24)), vy + 7, palette, 1);
    drawSprite(ctx, CLOUD_PUFF_26, vx + ((102 + Math.floor(cloudShift * 0.7)) % (vw - 24)), vy + 12, palette, 1);

    // Distant sunlit rolling hill range
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 27 + Math.sin(x * 0.026) * 7 + Math.cos(x * 0.055) * 3,
      decayed ? 2 : 1,
      decayed ? 1 : 0,
      3,
      decayed ? 3 : 2,
    );

    // Foreground meadow ridge
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 17 + Math.sin(x * 0.038 + 2.1) * 4,
      decayed ? 2 : 1,
      decayed ? 2 : 0,
      3,
      2,
    );

    // Curator's Archive / Pitched-Roof Cottage on left knoll
    drawSprite(
      ctx,
      decayed ? VALE_COTTAGE_DECAYED_36 : VALE_COTTAGE_36,
      vx + 24,
      vy + 42,
      palette,
      1,
    );

    // Rounded Oak & Pine Trees (die into bare gnarled trunks when decayed!)
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_OAK_20, vx + 4, vy + 46, palette, 1);
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_PINE_16, vx + 66, vy + 44, palette, 1);
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_OAK_20, vx + 168, vy + 46, palette, 1);
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_PINE_16, vx + 202, vy + 48, palette, 1);

    // Seed of Dawn Mossy Stone Shrine (Relic gleams intact/restored, empty when decayed!)
    drawSprite(ctx, SHRINE_ALTAR_26, vx + 104, vy + 63, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 111, vy + 50 + relicBob, palette, 1);
      if (Math.floor(t * 4) % 2 === 0) {
        drawSprite(ctx, SPARKLE_5, vx + 122, vy + 47, palette, 1);
      }
    }
  }

  // ==========================================================================
  // 2. TIDEGLASS COAST — Steep Cliffs, Sea-Arch, Lighthouse Ruin, Waves & Bell
  // ==========================================================================
  else if (idx === 1) {
    if (decayed) {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 2, 2);
    } else {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 0, 1, 0);
    }

    const cloudShift = decayed ? 0 : Math.floor(t * 6);
    drawSprite(ctx, CLOUD_PUFF_26, vx + ((30 + cloudShift) % (vw - 26)), vy + 6, palette, 1);
    drawSprite(ctx, CLOUD_PUFF_26, vx + ((132 + Math.floor(cloudShift * 0.6)) % (vw - 26)), vy + 10, palette, 1);

    // Ocean expanse with Bayer reflection dithering
    const seaY = vy + 52;
    drawBayerRect(ctx, vx, seaY, vw, vh - 52, palette, decayed ? 3 : 2, decayed ? 2 : 1, decayed ? 0.25 : 0.45);
    ctx.fillStyle = palette[3];
    ctx.fillRect(vx, seaY, vw, 1);

    // Left Steep Coastal Cliff & Sea-Arch
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      78,
      vh,
      palette,
      (x) => (x < 34 ? 44 - x * 0.3 : Math.max(8, 34 - (x - 34) * 0.7)),
      decayed ? 3 : 2,
      decayed ? 2 : 1,
      3,
      3,
    );
    drawSprite(ctx, COAST_SEA_ARCH_34, vx + 26, vy + 44, palette, 1);

    // Right Cliff Headland + Weathered Stone Lighthouse Ruin
    drawPixelTerrain(
      ctx,
      vx + 158,
      vy,
      70,
      vh,
      palette,
      (x) => Math.min(36, 12 + x * 0.65),
      decayed ? 3 : 2,
      decayed ? 2 : 1,
      3,
      3,
    );
    drawSprite(ctx, COAST_LIGHTHOUSE_28, vx + 184, vy + 24, palette, 1);

    // Layered Rolling Ocean Waves (freeze flat into dead still glass on decay!)
    if (!decayed) {
      for (let w = 0; w < 6; w++) {
        const wx = vx + (((w * 38 + Math.floor(t * (14 + (w % 2) * 6))) % (vw + 20)) - 16);
        const wy = seaY + 5 + (w % 3) * 8;
        drawSprite(ctx, WAVE_CREST_20, wx, wy, palette, 1);
      }
    } else {
      // Dead flat mirror lines on still ocean
      drawBayerRect(ctx, vx + 48, seaY + 10, 128, 12, palette, 3, 2, 0.2);
    }

    // Tide Bell Gantry Frame on rocky shoal (Bell hangs inside when intact/restored!)
    drawSprite(ctx, BELL_GANTRY_24, vx + 102, vy + 52, palette, 1);
    if (!decayed) {
      const bellSway = Math.round(Math.sin(t * 3.5) * 1);
      drawSprite(ctx, relicSprite, vx + 108 + bellSway, vy + 56, palette, 1);
    }
  }

  // ==========================================================================
  // 3. AMBER STEPPES — Flat-Topped Mesas, Carved Monoliths, Windswept Grass & Altar
  // ==========================================================================
  else if (idx === 2) {
    if (decayed) {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 2, 1);
    } else {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 0, 0, 1);
    }

    drawSprite(ctx, decayed ? SUN_ECLIPSED_22 : SUN_RADIANT_22, vx + 18, vy + 6, palette, 1);

    // Distant Flat-Topped Steppe Mesas on horizon
    drawSprite(ctx, STEPPE_MESA_42, vx + 14, vy + 40, palette, 1);
    drawSprite(ctx, STEPPE_MESA_42, vx + 162, vy + 38, palette, 1);

    // Sweeping Steppe Grass Ridges
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 26 + Math.sin(x * 0.02 + 0.5) * 6,
      decayed ? 2 : 1,
      decayed ? 1 : 0,
      3,
      2,
    );
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 15 + Math.cos(x * 0.032) * 3,
      decayed ? 3 : 2,
      decayed ? 2 : 1,
      3,
    );

    // Tall Carved Standing Monoliths
    drawSprite(ctx, MONOLITH_TALL_16, vx + 46, vy + 38, palette, 1);
    drawSpriteFlippedX(ctx, MONOLITH_TALL_16, vx + 164, vy + 36, palette, 1);
    drawSprite(ctx, MONOLITH_TALL_16, vx + 202, vy + 46, palette, 1);

    // Windswept Grass Tufts (bent in gale when intact, stiff/gone when decayed)
    if (!decayed) {
      const sway = Math.floor(t * 5) % 2;
      for (let g = 0; g < 6; g++) {
        drawSprite(ctx, GRASS_TUFT_14, vx + 8 + g * 38 + sway, vy + 68 + (g % 2) * 3, palette, 1);
      }
      // Animated wind-ribbon sparkles
      for (let i = 0; i < 4; i++) {
        const wx = vx + (((Math.floor(t * 44) + i * 58) % (vw + 18)) - 14);
        drawSprite(ctx, SPARKLE_5, wx, vy + 14 + i * 9, palette, 1);
      }
    }

    // Gale Compass Stone Altar
    drawSprite(ctx, SHRINE_ALTAR_26, vx + 101, vy + 60, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 108, vy + 47 + relicBob, palette, 1);
    }
  }

  // ==========================================================================
  // 4. IRONROOT FOREST — Framing Gnarled Trunks, Canopy Light Shafts & Root Dais
  // ==========================================================================
  else if (idx === 3) {
    if (decayed) {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 3, 2);
    } else {
      drawBayerSky(ctx, vx, vy, vw, vh, palette, 1, 0, 1);
    }

    // Dithered sunbeams piercing the ancient canopy (extinguished when decayed!)
    if (!decayed) {
      drawLightShafts(ctx, vx + 20, vy, vw - 40, vh, palette, 4, t, 0);
    }

    // Forest floor & mossy roots
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 18 + Math.sin(x * 0.05) * 3,
      decayed ? 3 : 2,
      decayed ? 2 : 1,
      3,
      3,
    );

    // Mid-ground oaks or dead trunks
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_OAK_20, vx + 44, vy + 44, palette, 1);
    drawSprite(ctx, decayed ? TREE_DEAD_20 : TREE_OAK_20, vx + 164, vy + 44, palette, 1);

    // Thick Gnarled Ironroot Framing Trunks (Left & Right)
    drawSprite(ctx, FOREST_TRUNK_LEFT_24, vx, vy + 10, palette, 2);
    drawSprite(ctx, FOREST_TRUNK_RIGHT_24, vx + vw - 48, vy + 10, palette, 2);

    // Overhanging Leafy Canopy Boughs (shed when decayed!)
    if (!decayed) {
      for (let cx = vx; cx < vx + vw; cx += 30) {
        drawSprite(ctx, CANOPY_BOUGH_32, cx, vy, palette, 1);
      }
    }

    // Mossy Tangled Root Dais + Heartwood Crown
    drawSprite(ctx, ROOT_DAIS_30, vx + 99, vy + 63, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 108, vy + 51 + relicBob, palette, 1);
    }
  }

  // ==========================================================================
  // 5. CINDER PEAKS — Jagged Volcano, Magma Veins, Smoke Plumes & Obsidian Ledge
  // ==========================================================================
  else if (idx === 4) {
    drawBayerSky(ctx, vx, vy, vw, vh, palette, decayed ? 3 : 2, decayed ? 3 : 1, decayed ? 2 : 1);

    // Curling Smoke / Ash Plumes rising above the crater
    const smokeDrift = Math.round(Math.sin(t * 2.2) * 3);
    drawSprite(ctx, SMOKE_PLUME_26, vx + 98 + smokeDrift, vy + 2, palette, 1);
    drawSpriteFlippedX(ctx, SMOKE_PLUME_26, vx + 114 - smokeDrift, vy + 8, palette, 1);

    // Distant jagged basalt mountain range
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 22 + Math.abs(((x + 12) % 46) - 23) * 0.9,
      3,
      2,
      3,
      2,
    );

    // Hero Jagged Volcanic Peak with glowing magma veins
    drawSprite(ctx, VOLCANO_PEAK_48, vx + 66, vy + 20, palette, 2);

    // Cracked Obsidian Foreground Ledges
    drawSprite(ctx, OBSIDIAN_LEDGE_26, vx + 8, vy + 66, palette, 1);
    drawSpriteFlippedX(ctx, OBSIDIAN_LEDGE_26, vx + vw - 36, vy + 66, palette, 1);

    // Ember Prism Forged Basalt Pedestal
    drawSprite(ctx, SHRINE_ALTAR_26, vx + 101, vy + 62, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 108, vy + 49 + relicBob, palette, 1);
      drawSprite(ctx, SPARKLE_5, vx + 98, vy + 45, palette, 1);
    }
  }

  // ==========================================================================
  // 6. FROSTVEIL SPIRE — Gothic Ice-Abbey Spires, Crescent Moon, Icicles & Alcove
  // ==========================================================================
  else if (idx === 5) {
    drawBayerSky(ctx, vx, vy, vw, vh, palette, decayed ? 3 : 2, decayed ? 3 : 1, decayed ? 2 : 0);

    // Crescent Moon & Crisp Starfield
    drawSprite(ctx, MOON_CRESCENT_16, vx + 186, vy + 9, palette, 1);
    if (!decayed) {
      for (let s = 0; s < 7; s++) {
        const sx = vx + 14 + s * 28;
        const sy = vy + 10 + ((s * 13) % 20);
        if ((Math.floor(t * 3) + s) % 2 === 0) {
          drawSprite(ctx, SPARKLE_5, sx, sy, palette, 1);
        }
      }
    }

    // Steep Snow-Draped Alpine Cliffs
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 22 + Math.abs(((x + 28) % 64) - 32) * 0.85,
      decayed ? 2 : 1,
      decayed ? 1 : 0,
      3,
      2,
    );

    // Monumental Pointed Gothic Ice-Abbey Spires
    drawSprite(ctx, ICE_ABBEY_44, vx + 70, vy + 18, palette, 2);

    // Hanging Crystalline Icicles framing the top overhang
    for (let ix = vx; ix < vx + vw; ix += 24) {
      drawSprite(ctx, ICICLE_FRINGE_24, ix, vy, palette, 1);
    }

    // Glacier Lens Frosted Alcove Pedestal
    drawSprite(ctx, SHRINE_ALTAR_26, vx + 101, vy + 64, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 108, vy + 51 + relicBob, palette, 1);
    }
  }

  // ==========================================================================
  // 7. ASHEN WASTES — Broken Castle Keep, Shattered Viaduct, Dead Trees & Monument
  // ==========================================================================
  else if (idx === 6) {
    drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, decayed ? 3 : 2, decayed ? 2 : 1);

    // Cracked Wasteland Ridge
    drawPixelTerrain(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      (x) => 19 + Math.sin(x * 0.04) * 4 + (x > 130 ? 6 : 0),
      decayed ? 3 : 2,
      decayed ? 2 : 1,
      3,
      3,
    );

    // Shattered Stone Viaduct Arches (Left)
    drawSprite(ctx, VIADUCT_ARCH_38, vx + 4, vy + 42, palette, 2);

    // Broken Castle Battlements (Right)
    drawSprite(ctx, BROKEN_CASTLE_40, vx + 144, vy + 32, palette, 2);

    // Bare Twisted Dead Trees
    drawSprite(ctx, TREE_DEAD_20, vx + 68, vy + 46, palette, 1);
    drawSpriteFlippedX(ctx, TREE_DEAD_20, vx + 132, vy + 48, palette, 1);

    // Always drifting ash in the Wastes
    for (let i = 0; i < 8; i++) {
      const ax = vx + ((i * 29 + Math.floor(t * 14)) % (vw - 4));
      const ay = vy + ((i * 19 + Math.floor(t * 16)) % (vh - 4));
      drawSprite(ctx, ASH_FLAKE_3, ax, ay, palette, 1);
    }

    // Aegis Shard Monument
    drawSprite(ctx, SHRINE_ALTAR_26, vx + 99, vy + 62, palette, 1);
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 106, vy + 49 + relicBob, palette, 1);
    }
  }

  // ==========================================================================
  // 8. THE HOLLOW THRESHOLD — Void Vortex, Floating Pillars, Steps & Final Gate
  // ==========================================================================
  else {
    drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 3, 2);

    // Dark Swirling Eclipse Vortex in the Sky
    drawSprite(ctx, VOID_VORTEX_36, vx + 78, vy + 2, palette, 2);

    // Floating Fractured Obsidian Pillars flanking the chasm (gently levitating!)
    const floatA = Math.round(Math.sin(t * 2.1) * 2);
    const floatB = Math.round(Math.cos(t * 2.1) * 2);
    drawSprite(ctx, VOID_PILLAR_14, vx + 16, vy + 18 + floatA, palette, 2);
    drawSpriteFlippedX(ctx, VOID_PILLAR_14, vx + vw - 44, vy + 18 + floatB, palette, 2);
    drawSprite(ctx, VOID_PILLAR_14, vx + 52, vy + 30 + floatB, palette, 1);
    drawSpriteFlippedX(ctx, VOID_PILLAR_14, vx + vw - 66, vy + 30 + floatA, palette, 1);

    // Monumental Final Seal Threshold Gate + Crumbling Steps
    drawSprite(ctx, FINAL_GATE_38, vx + 76, vy + 24, palette, 2);
    drawSprite(ctx, CRUMBLING_STEPS_46, vx + 68, vy + 68, palette, 2);

    // Final Seal gleaming at the keystone arch when intact/restored!
    if (!decayed) {
      drawSprite(ctx, relicSprite, vx + 108, vy + 36 + relicBob, palette, 1);
      if (Math.floor(t * 5) % 2 === 0) {
        drawSprite(ctx, SPARKLE_5, vx + 112, vy + 28, palette, 1);
      }
    }
  }

  // --- Dynamic Decay vs Healing Overlays ---
  if (decayed) {
    drawDecayAtmosphere(ctx, palette, vx, vy, vw, vh, t);
  } else if (healing) {
    drawHealingAtmosphere(ctx, palette, vx, vy, vw, vh, t);
  }

  ctx.restore();
}

export function renderCutscene(
  ctx: CanvasRenderingContext2D,
  palette: Palette2Bit,
  cs: ActiveCutscene,
): void {
  const beat = cs.beats[cs.beatIndex];
  if (!beat) return;

  clearScreen(ctx, palette, 0);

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
    drawRealmLandscape(ctx, palette, cs.realm, 'intact', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'landscape-decayed') {
    drawRealmLandscape(ctx, palette, cs.realm, 'decayed', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'landscape-healing') {
    drawRealmLandscape(ctx, palette, cs.realm, 'healing', cs.elapsed, vx, vy, vw, vh);
  } else if (v === 'warden' || v === 'blight-boss') {
    // Authentic Ornate 2-Bit RPG Portrait Chamber (Zero placeholder rectangles!)
    const isBlight = v === 'blight-boss';
    drawBayerSky(
      ctx,
      vx,
      vy,
      vw,
      vh,
      palette,
      isBlight ? 3 : 2,
      isBlight ? 2 : 1,
      isBlight ? 3 : 2,
    );
    if (isBlight) {
      drawSprite(ctx, VOID_VORTEX_36, vx + 78, vy + 18, palette, 2);
      drawSprite(ctx, CRACK_SKY_26, vx + 22, vy + 10, palette, 1);
      drawSpriteFlippedX(ctx, CRACK_SKY_26, vx + vw - 48, vy + 10, palette, 1);
    } else {
      drawLightShafts(ctx, vx, vy, vw, vh, palette, 4, cs.elapsed, 0);
      drawSprite(ctx, FINAL_GATE_38, vx + 76, vy + 8, palette, 2);
    }

    // Ornate carved pixel-art corner crests framing the portrait
    drawOrnateCornerCrests(ctx, palette, vx + 4, vy + 4, vw - 8, vh - 8);

    const spriteKey = isBlight ? cs.realm.blightBoss.spriteKey : cs.realm.warden.spriteKey;
    const sprite = MONSTER_SPRITES[spriteKey] ?? MONSTER_SPRITES.boss_malakor;
    const bob = Math.round(Math.sin(cs.elapsed * 4.5) * 2);
    drawSprite(ctx, sprite, vx + 90, vy + 15 + bob, palette, 3);
  } else if (v === 'relic-claim' || v === 'relic-return') {
    const returning = v === 'relic-return';
    drawRealmLandscape(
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
    // Subtle dark dither halo behind the lifted/returned Relic + corner crests
    drawBayerRect(ctx, vx + 72, vy + 10, 84, 62, palette, returning ? 0 : 3, returning ? 1 : 2, 0.35);
    drawOrnateCornerCrests(ctx, palette, vx + 72, vy + 10, 84, 62);
    const relicSprite = RELIC_ROOM_SPRITES[cs.realm.relic.spriteKey] ?? RELIC_ROOM_SPRITES.seed_dawn;
    const floatY = Math.round(Math.sin(cs.elapsed * 5) * 2);
    drawSprite(ctx, relicSprite, vx + 96, vy + 18 + floatY, palette, 3);
    drawSprite(ctx, SPARKLE_5, vx + 84, vy + 20, palette, 1);
    drawSprite(ctx, SPARKLE_5, vx + 138, vy + 36, palette, 1);
    drawMiniText(
      ctx,
      cs.realm.relic.name,
      vx + vw / 2,
      vy + 59,
      palette,
      returning ? 3 : 0,
      'center',
    );
  } else if (v === 'reveal-blight') {
    // Haunting Realm 8 Reveal: Void Vortex + Shattered Gate + Fractured Sky Cracks!
    drawBayerSky(ctx, vx, vy, vw, vh, palette, 3, 3, 2);
    drawSprite(ctx, VOID_VORTEX_36, vx + 78, vy + 6, palette, 2);
    drawSprite(ctx, FINAL_GATE_38, vx + 76, vy + 24, palette, 2);
    drawSprite(ctx, CRACK_SKY_26, vx + 26, vy + 8, palette, 1);
    drawSpriteFlippedX(ctx, CRACK_SKY_26, vx + vw - 54, vy + 12, palette, 1);

    // 8 broken ward sparks orbiting the torn gate
    for (let i = 0; i < 8; i++) {
      const ang = cs.elapsed * 0.85 + (i * Math.PI) / 4;
      const ox = Math.round(vx + 114 + Math.cos(ang) * 60);
      const oy = Math.round(vy + 40 + Math.sin(ang) * 26);
      drawSprite(ctx, SPARKLE_5, ox - 2, oy - 2, palette, 1);
    }
  } else {
    // true-ending: Sunlit Vale fully restored beneath radiant Bayer sunbeams
    drawRealmLandscape(ctx, palette, cs.realm, 'healing', cs.elapsed, vx, vy, vw, vh);
    drawOrnateCornerCrests(ctx, palette, vx + 30, vy + 14, vw - 60, 40);
    drawBayerRect(ctx, vx + 34, vy + 18, vw - 68, 32, palette, 0, 1, 0.25);
    drawText(ctx, 'THE EIGHT WARDS', vx + vw / 2, vy + 23, palette, 3, 1, 'center');
    drawMiniText(ctx, 'STAND WHOLE ONCE MORE', vx + vw / 2, vy + 38, palette, 2, 'center');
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

  const doneTyping = cs.revealedChars >= totalBeatChars(beat);
  drawMiniText(ctx, `${cs.beatIndex + 1}/${cs.beats.length}`, 12, 148, palette, 2);
  if (doneTyping && Math.floor(cs.elapsed * 4.5) % 2 === 0) {
    drawMiniText(ctx, 'A:NEXT v', SCREEN_WIDTH - 12, 148, palette, 3, 'right');
  } else if (!doneTyping) {
    drawMiniText(ctx, 'A:FAST', SCREEN_WIDTH - 12, 148, palette, 2, 'right');
  }

  ctx.restore();
}
