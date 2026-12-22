import type { TileKind } from './sprites';

export const GRID_SIZE = 6;
export const TILE_TYPES = 6;

export interface TileCell {
  id: number;
  kind: TileKind;
  /** Animated visual offsets in pixels for smooth swap/drop */
  offsetX: number;
  offsetY: number;
  matched: boolean;
}

let nextCellId = 1;

function randomKind(): TileKind {
  return Math.floor(Math.random() * TILE_TYPES) as TileKind;
}

export function createCell(kind?: TileKind): TileCell {
  return {
    id: nextCellId++,
    kind: kind ?? randomKind(),
    offsetX: 0,
    offsetY: 0,
    matched: false,
  };
}

export function findMatches(grid: TileCell[][]): Array<{ r: number; c: number; kind: TileKind }> {
  const marked = new Set<string>();
  const results: Array<{ r: number; c: number; kind: TileKind }> = [];

  // Horizontal runs
  for (let r = 0; r < GRID_SIZE; r++) {
    let runStart = 0;
    for (let c = 1; c <= GRID_SIZE; c++) {
      const same = c < GRID_SIZE && grid[r][c].kind === grid[r][runStart].kind;
      if (!same) {
        const len = c - runStart;
        if (len >= 3) {
          for (let k = runStart; k < c; k++) {
            const key = `${r},${k}`;
            if (!marked.has(key)) {
              marked.add(key);
              results.push({ r, c: k, kind: grid[r][k].kind });
            }
          }
        }
        runStart = c;
      }
    }
  }

  // Vertical runs
  for (let c = 0; c < GRID_SIZE; c++) {
    let runStart = 0;
    for (let r = 1; r <= GRID_SIZE; r++) {
      const same = r < GRID_SIZE && grid[r][c].kind === grid[runStart][c].kind;
      if (!same) {
        const len = r - runStart;
        if (len >= 3) {
          for (let k = runStart; k < r; k++) {
            const key = `${k},${c}`;
            if (!marked.has(key)) {
              marked.add(key);
              results.push({ r: k, c, kind: grid[k][c].kind });
            }
          }
        }
        runStart = r;
      }
    }
  }

  return results;
}

export function hasAnyValidMove(grid: TileCell[][]): boolean {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      // Try swap right
      if (c + 1 < GRID_SIZE) {
        swapInPlace(grid, r, c, r, c + 1);
        const ok = findMatches(grid).length > 0;
        swapInPlace(grid, r, c, r, c + 1);
        if (ok) return true;
      }
      // Try swap down
      if (r + 1 < GRID_SIZE) {
        swapInPlace(grid, r, c, r + 1, c);
        const ok = findMatches(grid).length > 0;
        swapInPlace(grid, r, c, r + 1, c);
        if (ok) return true;
      }
    }
  }
  return false;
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
    if (findMatches(grid).length === 0 && hasAnyValidMove(grid)) {
      return grid;
    }
  }

  // Fallback guaranteed board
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
