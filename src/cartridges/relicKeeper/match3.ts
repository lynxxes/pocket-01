import type { TileKind } from './sprites';

export const GRID_SIZE = 6;
export const TILE_TYPES = 6;

export type SpecialTileType = 'none' | 'line-h' | 'line-v' | 'bomb' | 'prism';
export type HazardType = 'none' | 'stone' | 'curse' | 'blight';

export interface TileCell {
  id: number;
  kind: TileKind;
  special: SpecialTileType;
  hazard: HazardType;
  curseTurns: number;
  /** Animated visual offsets in pixels for smooth swap/drop */
  offsetX: number;
  offsetY: number;
  matched: boolean;
}

export interface SpecialSpawn {
  r: number;
  c: number;
  kind: TileKind;
  special: Exclude<SpecialTileType, 'none'>;
}

export interface MatchAnalysis {
  matchedKeys: Set<string>;
  cells: Array<{ r: number; c: number; kind: TileKind }>;
  spawns: SpecialSpawn[];
  maxRunLength: number;
  isBigMatch: boolean;
}

export interface ValidMoveHint {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
}

let nextCellId = 1;

function randomKind(): TileKind {
  return Math.floor(Math.random() * TILE_TYPES) as TileKind;
}

export function createCell(
  kind?: TileKind,
  special: SpecialTileType = 'none',
  hazard: HazardType = 'none',
): TileCell {
  return {
    id: nextCellId++,
    kind: kind ?? randomKind(),
    special,
    hazard,
    curseTurns: hazard === 'curse' ? 3 : 0,
    offsetX: 0,
    offsetY: 0,
    matched: false,
  };
}

export function cellKey(r: number, c: number): string {
  return `${r},${c}`;
}

export function isSwappable(cell: TileCell): boolean {
  return cell.hazard !== 'stone';
}

export function canTriggerSpecialSwap(a: TileCell, b: TileCell): boolean {
  if (!isSwappable(a) || !isSwappable(b)) return false;
  if (a.special === 'prism' || b.special === 'prism') return true;
  if (a.special !== 'none' && b.special !== 'none') return true;
  return false;
}

/**
 * Finds all horizontal and vertical runs >= 3, merges overlapping same-kind runs into
 * connected shapes, and determines special power tile spawns:
 * - 5+ in a row/column -> Void Prism ('prism')
 * - L or T intersection -> Relic Bomb ('bomb')
 * - 4 in a row/column  -> Rune Cleaver ('line-h' or 'line-v')
 */
export function analyzeMatches(
  grid: TileCell[][],
  preferredCoords: Array<{ r: number; c: number }> = [],
): MatchAnalysis {
  interface Run {
    orient: 'h' | 'v';
    kind: TileKind;
    coords: Array<{ r: number; c: number }>;
  }

  const runs: Run[] = [];

  // Horizontal runs (Void Prism tiles do not participate in normal color runs; stone tiles can still be cleared via adjacency)
  for (let r = 0; r < GRID_SIZE; r++) {
    let runStart = 0;
    for (let c = 1; c <= GRID_SIZE; c++) {
      const startCell = grid[r][runStart];
      const curCell = c < GRID_SIZE ? grid[r][c] : null;
      const startMatchable = startCell.special !== 'prism' && startCell.hazard !== 'stone';
      const same =
        startMatchable &&
        curCell !== null &&
        curCell.special !== 'prism' &&
        curCell.hazard !== 'stone' &&
        curCell.kind === startCell.kind;
      if (!same) {
        const len = c - runStart;
        if (startMatchable && len >= 3) {
          const coords: Array<{ r: number; c: number }> = [];
          for (let k = runStart; k < c; k++) coords.push({ r, c: k });
          runs.push({ orient: 'h', kind: startCell.kind, coords });
        }
        runStart = c;
      }
    }
  }

  // Vertical runs
  for (let c = 0; c < GRID_SIZE; c++) {
    let runStart = 0;
    for (let r = 1; r <= GRID_SIZE; r++) {
      const startCell = grid[runStart][c];
      const curCell = r < GRID_SIZE ? grid[r][c] : null;
      const startMatchable = startCell.special !== 'prism' && startCell.hazard !== 'stone';
      const same =
        startMatchable &&
        curCell !== null &&
        curCell.special !== 'prism' &&
        curCell.hazard !== 'stone' &&
        curCell.kind === startCell.kind;
      if (!same) {
        const len = r - runStart;
        if (startMatchable && len >= 3) {
          const coords: Array<{ r: number; c: number }> = [];
          for (let k = runStart; k < r; k++) coords.push({ r: k, c });
          runs.push({ orient: 'v', kind: startCell.kind, coords });
        }
        runStart = r;
      }
    }
  }

  // Group overlapping runs of the same kind into connected components
  const visited = new Array(runs.length).fill(false);
  const matchedKeys = new Set<string>();
  const cells: Array<{ r: number; c: number; kind: TileKind }> = [];
  const spawns: SpecialSpawn[] = [];
  let maxRunLength = 0;

  for (let i = 0; i < runs.length; i++) {
    if (visited[i]) continue;
    const compRuns: Run[] = [];
    const queue = [i];
    visited[i] = true;

    while (queue.length > 0) {
      const idx = queue.shift()!;
      const cur = runs[idx];
      compRuns.push(cur);
      const curKeys = new Set(cur.coords.map((p) => cellKey(p.r, p.c)));

      for (let j = 0; j < runs.length; j++) {
        if (visited[j] || runs[j].kind !== cur.kind) continue;
        if (runs[j].coords.some((p) => curKeys.has(cellKey(p.r, p.c)))) {
          visited[j] = true;
          queue.push(j);
        }
      }
    }

    const compCoordsMap = new Map<string, { r: number; c: number }>();
    let hasH = false;
    let hasV = false;
    let compMaxRun = 0;
    let longestOrient: 'h' | 'v' = 'h';

    for (const run of compRuns) {
      if (run.orient === 'h') hasH = true;
      else hasV = true;
      if (run.coords.length > compMaxRun) {
        compMaxRun = run.coords.length;
        longestOrient = run.orient;
      }
      for (const p of run.coords) {
        compCoordsMap.set(cellKey(p.r, p.c), p);
      }
    }

    if (compMaxRun > maxRunLength) maxRunLength = compMaxRun;

    const compCoords = Array.from(compCoordsMap.values());
    for (const p of compCoords) {
      const k = cellKey(p.r, p.c);
      if (!matchedKeys.has(k)) {
        matchedKeys.add(k);
        cells.push({ r: p.r, c: p.c, kind: grid[p.r][p.c].kind });
      }
    }

    // Decide special tile spawn for big matches (5+ Prism, L/T Bomb, 4 Line Cleaver)
    let spawnType: Exclude<SpecialTileType, 'none'> | null = null;
    if (compMaxRun >= 5) {
      spawnType = 'prism';
    } else if (hasH && hasV) {
      spawnType = 'bomb';
    } else if (compMaxRun === 4) {
      spawnType = longestOrient === 'h' ? 'line-h' : 'line-v';
    }

    if (spawnType) {
      // Prefer the tile the player just swapped into, else intersection/center of component
      let anchor = compCoords.find((p) =>
        preferredCoords.some((pref) => pref.r === p.r && pref.c === p.c),
      );
      if (!anchor && hasH && hasV) {
        const hSet = new Set(
          compRuns
            .filter((r) => r.orient === 'h')
            .flatMap((r) => r.coords.map((p) => cellKey(p.r, p.c))),
        );
        anchor = compRuns
          .filter((r) => r.orient === 'v')
          .flatMap((r) => r.coords)
          .find((p) => hSet.has(cellKey(p.r, p.c)));
      }
      if (!anchor) {
        anchor = compCoords[Math.floor(compCoords.length / 2)];
      }
      spawns.push({
        r: anchor.r,
        c: anchor.c,
        kind: compRuns[0].kind,
        special: spawnType,
      });
    }
  }

  return {
    matchedKeys,
    cells,
    spawns,
    maxRunLength,
    isBigMatch: maxRunLength >= 4 || spawns.length > 0,
  };
}

/**
 * Expands a matched coordinate set by triggering any caught Special Tiles recursively
 * AND cracking any Stone-Locked tiles orthogonally adjacent to a match!
 */
export function expandMatchEffects(
  grid: TileCell[][],
  initialCoords: Array<{ r: number; c: number }>,
): {
  cleared: Array<{ r: number; c: number; kind: TileKind; wasHazard: HazardType }>;
  beamRows: number[];
  beamCols: number[];
  bombCenters: Array<{ r: number; c: number }>;
  stoneCracked: number;
  cursesCleansed: number;
  blightsPurged: number;
  triggeredSpecials: number;
} {
  const marked = new Set<string>();
  const queue: Array<{ r: number; c: number }> = [];
  const beamRows: number[] = [];
  const beamCols: number[] = [];
  const bombCenters: Array<{ r: number; c: number }> = [];
  let triggeredSpecials = 0;

  const enqueue = (r: number, c: number) => {
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return;
    const k = cellKey(r, c);
    if (marked.has(k)) return;
    marked.add(k);
    queue.push({ r, c });
  };

  for (const p of initialCoords) enqueue(p.r, p.c);

  // Also crack Stone-Locked tiles directly adjacent to the initial match
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const p of initialCoords) {
    for (const [dr, dc] of dirs) {
      const nr = p.r + dr;
      const nc = p.c + dc;
      if (
        nr >= 0 &&
        nr < GRID_SIZE &&
        nc >= 0 &&
        nc < GRID_SIZE &&
        grid[nr][nc].hazard === 'stone'
      ) {
        enqueue(nr, nc);
      }
    }
  }

  // Recursively expand any special tiles caught in the blast
  while (queue.length > 0) {
    const { r, c } = queue.shift()!;
    const cell = grid[r][c];
    if (cell.special === 'line-h') {
      triggeredSpecials++;
      beamRows.push(r);
      for (let col = 0; col < GRID_SIZE; col++) enqueue(r, col);
    } else if (cell.special === 'line-v') {
      triggeredSpecials++;
      beamCols.push(c);
      for (let row = 0; row < GRID_SIZE; row++) enqueue(row, c);
    } else if (cell.special === 'bomb') {
      triggeredSpecials++;
      bombCenters.push({ r, c });
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) enqueue(r + dr, c + dc);
      }
    } else if (cell.special === 'prism') {
      triggeredSpecials++;
      // Blast all tiles matching the most common kind on the board
      const freq = [0, 0, 0, 0, 0, 0];
      for (let rr = 0; rr < GRID_SIZE; rr++) {
        for (let cc = 0; cc < GRID_SIZE; cc++) {
          if (grid[rr][cc].hazard !== 'stone' && grid[rr][cc].special !== 'prism') {
            freq[grid[rr][cc].kind]++;
          }
        }
      }
      let bestKind: TileKind = 0;
      for (let k = 1; k < TILE_TYPES; k++) {
        if (freq[k] > freq[bestKind]) bestKind = k as TileKind;
      }
      for (let rr = 0; rr < GRID_SIZE; rr++) {
        for (let cc = 0; cc < GRID_SIZE; cc++) {
          if (grid[rr][cc].kind === bestKind) enqueue(rr, cc);
        }
      }
    }
  }

  const cleared: Array<{ r: number; c: number; kind: TileKind; wasHazard: HazardType }> = [];
  let stoneCracked = 0;
  let cursesCleansed = 0;
  let blightsPurged = 0;

  for (const key of marked) {
    const [rs, cs] = key.split(',');
    const r = Number(rs);
    const c = Number(cs);
    const cell = grid[r][c];
    if (cell.hazard === 'stone') stoneCracked++;
    if (cell.hazard === 'curse') cursesCleansed++;
    if (cell.hazard === 'blight') blightsPurged++;
    cleared.push({ r, c, kind: cell.kind, wasHazard: cell.hazard });
  }

  return {
    cleared,
    beamRows,
    beamCols,
    bombCenters,
    stoneCracked,
    cursesCleansed,
    blightsPurged,
    triggeredSpecials,
  };
}

/**
 * In Act II Blight Boss battles, unmatched Blight tiles slowly spread to one
 * orthogonally adjacent clean normal tile (capped so the board stays fair & playable).
 */
export function spreadBlightTiles(grid: TileCell[][], maxTotalBlight = 5): number {
  const existing: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c].hazard === 'blight') existing.push({ r, c });
    }
  }
  if (existing.length === 0 || existing.length >= maxTotalBlight) return 0;

  const candidates: Array<{ r: number; c: number }> = [];
  const dirs = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ];
  for (const p of existing) {
    for (const [dr, dc] of dirs) {
      const nr = p.r + dr;
      const nc = p.c + dc;
      if (
        nr >= 0 &&
        nr < GRID_SIZE &&
        nc >= 0 &&
        nc < GRID_SIZE &&
        grid[nr][nc].hazard === 'none' &&
        grid[nr][nc].special === 'none'
      ) {
        candidates.push({ r: nr, c: nc });
      }
    }
  }
  if (candidates.length === 0) return 0;
  const pick = candidates[Math.floor(Math.random() * candidates.length)];
  grid[pick.r][pick.c].hazard = 'blight';
  grid[pick.r][pick.c].curseTurns = 2;
  return 1;
}

export function swapInPlace(
  grid: TileCell[][],
  r1: number,
  c1: number,
  r2: number,
  c2: number,
): void {
  const tmp = grid[r1][c1];
  grid[r1][c1] = grid[r2][c2];
  grid[r2][c2] = tmp;
}

/**
 * Finds a valid move pair for idle hint & deadlock detection.
 * Prioritizes Special+Special or Void Prism swaps, then normal 3+ match swaps.
 */
export function findValidMovePair(grid: TileCell[][]): ValidMoveHint | null {
  let normalHint: ValidMoveHint | null = null;

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (!isSwappable(grid[r][c])) continue;

      const neighbors: Array<[number, number]> = [];
      if (c + 1 < GRID_SIZE) neighbors.push([r, c + 1]);
      if (r + 1 < GRID_SIZE) neighbors.push([r + 1, c]);

      for (const [nr, nc] of neighbors) {
        if (!isSwappable(grid[nr][nc])) continue;
        if (canTriggerSpecialSwap(grid[r][c], grid[nr][nc])) {
          return { r1: r, c1: c, r2: nr, c2: nc };
        }
        swapInPlace(grid, r, c, nr, nc);
        const ok = analyzeMatches(grid).cells.length > 0;
        swapInPlace(grid, r, c, nr, nc);
        if (ok && !normalHint) {
          normalHint = { r1: r, c1: c, r2: nr, c2: nc };
        }
      }
    }
  }
  return normalHint;
}

export function generatePlayableGrid(): TileCell[][] {
  for (let attempt = 0; attempt < 40; attempt++) {
    const grid: TileCell[][] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      const row: TileCell[] = [];
      for (let c = 0; c < GRID_SIZE; c++) {
        let kind = randomKind();
        let guard = 0;
        while (
          guard < 12 &&
          ((c >= 2 && row[c - 1].kind === kind && row[c - 2].kind === kind) ||
            (r >= 2 && grid[r - 1][c].kind === kind && grid[r - 2][c].kind === kind))
        ) {
          kind = ((kind + 1) % TILE_TYPES) as TileKind;
          guard++;
        }
        row.push(createCell(kind));
      }
      grid.push(row);
    }
    if (analyzeMatches(grid).cells.length === 0 && findValidMovePair(grid) !== null) {
      return grid;
    }
  }

  const fallback: TileCell[][] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const row: TileCell[] = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      row.push(createCell(((r * 2 + c) % TILE_TYPES) as TileKind));
    }
    fallback.push(row);
  }
  return fallback;
}

/**
 * Scrambles all non-locked tiles cleanly while keeping stone-locked tiles in place,
 * guaranteeing zero immediate matches and at least one valid move.
 */
export function shuffleNonLockedTiles(grid: TileCell[][]): void {
  const movableCoords: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c].hazard !== 'stone') {
        movableCoords.push({ r, c });
      }
    }
  }
  if (movableCoords.length < 3) return;

  for (let attempt = 0; attempt < 40; attempt++) {
    for (const { r, c } of movableCoords) {
      if (grid[r][c].special === 'none') {
        grid[r][c].kind = randomKind();
      }
    }
    if (analyzeMatches(grid).cells.length === 0 && findValidMovePair(grid) !== null) {
      return;
    }
  }

  // Deterministic guaranteed matchable pattern on top-left available normal cells
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (grid[r][c].hazard !== 'stone' && grid[r][c].special === 'none') {
        grid[r][c].kind = ((r * 2 + c) % TILE_TYPES) as TileKind;
      }
    }
  }
  if (
    grid[0][0].hazard !== 'stone' &&
    grid[0][1].hazard !== 'stone' &&
    grid[1][2].hazard !== 'stone'
  ) {
    grid[0][0].kind = 0;
    grid[0][1].kind = 0;
    grid[1][2].kind = 0;
  }
}

export function collapseAndRefill(grid: TileCell[][], cellPixelSize: number): void {
  for (let c = 0; c < GRID_SIZE; c++) {
    const survivors: Array<{ cell: TileCell; oldRow: number }> = [];
    for (let r = GRID_SIZE - 1; r >= 0; r--) {
      if (!grid[r][c].matched) {
        survivors.push({ cell: grid[r][c], oldRow: r });
      }
    }

    let writeRow = GRID_SIZE - 1;
    for (const s of survivors) {
      const fallRows = writeRow - s.oldRow;
      s.cell.offsetY = -fallRows * cellPixelSize;
      s.cell.offsetX = 0;
      s.cell.matched = false;
      grid[writeRow][c] = s.cell;
      writeRow--;
    }

    let spawnIndex = 1;
    while (writeRow >= 0) {
      const fresh = createCell();
      fresh.offsetY = -(writeRow + spawnIndex) * cellPixelSize;
      grid[writeRow][c] = fresh;
      writeRow--;
      spawnIndex++;
    }
  }
}
