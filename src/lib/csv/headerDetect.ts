import { isMoneyOrNumber } from './normalize';

const SHORT = 30;

/**
 * SDD §7.2: for each of the first 10 rows, score = non-empty short non-numeric cells,
 * +2 if the next row has ≥ 50% numeric/money cells (of its non-empty cells). Highest wins.
 * Returns a 0-based index.
 */
export function detectHeaderRow(rows: string[][], scan = 10): number {
  let best = 0;
  let bestScore = -1;
  for (let i = 0; i < Math.min(scan, rows.length); i++) {
    const cells = rows[i]!.map((c) => c.trim()).filter(Boolean);
    let score = cells.filter((c) => c.length <= SHORT && !isMoneyOrNumber(c)).length;
    const next = rows[i + 1]?.map((c) => c.trim()).filter(Boolean) ?? [];
    if (next.length && next.filter(isMoneyOrNumber).length / next.length >= 0.5) score += 2;
    if (score > bestScore) { bestScore = score; best = i; }
  }
  return best;
}

export interface Table {
  headerRow: number;            // 0-based
  headers: string[];
  rows: { cells: Record<string, string>; raw: Record<string, string>; line: number }[];  // line = 1-based row in file; raw = untrimmed
  notes: string[];              // trailing footer lines (≤ 1 non-empty cell)
  skippedAbove: number;
}

/** Header detection + footer notes split. */
export function toTable(grid: string[][]): Table {
  const h = detectHeaderRow(grid);
  const headers = grid[h]!.map((c) => c.trim());
  let end = grid.length;
  const notes: string[] = [];
  while (end > h + 1) {
    const nonEmpty = grid[end - 1]!.map((c) => c.trim()).filter(Boolean);
    if (nonEmpty.length > 1) break;
    if (nonEmpty.length === 1) notes.unshift(nonEmpty[0]!);
    end--;
  }
  const rows = [];
  for (let i = h + 1; i < end; i++) {
    const r = grid[i]!;
    if (r.every((c) => !c.trim())) continue;
    const cells: Record<string, string> = {};
    const raw: Record<string, string> = {};
    headers.forEach((name, j) => { if (name) { raw[name] = r[j] ?? ''; cells[name] = raw[name]!.trim(); } });
    rows.push({ cells, raw, line: i + 1 });
  }
  return { headerRow: h, headers: headers.filter(Boolean), rows, notes, skippedAbove: h };
}
