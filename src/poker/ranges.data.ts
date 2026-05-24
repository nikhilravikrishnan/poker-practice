import type { Position, ChartLevel } from "../types";

export const PREFLOP_POSITIONS = ["UTG", "MP", "CO", "BTN", "SB"] as const satisfies readonly Position[];
export type PreflopPosition = (typeof PREFLOP_POSITIONS)[number];

/**
 * Action codes used inside a chart cell.
 *  R = raise (open)
 *  C = call
 *  F = fold
 *  Mixed strategy is { R, C, F } summing to 1.
 */
export type Action = "R" | "C" | "F";
export type MixedAction = { R: number; C: number; F: number };
export type ChartCell = Action | MixedAction;

// 13 ranks high → low for grid indexing.
export const GRID_RANKS = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"] as const;
export type GridRank = (typeof GRID_RANKS)[number];

/**
 * Hand string e.g. "AA", "AKs", "AKo" → grid coordinates.
 * Convention: row 0 = A, ..., row 12 = 2. Same for col.
 *  - Pair: row == col.
 *  - Suited: row < col (above the diagonal, "AKs" at row=A, col=K).
 *  - Offsuit: row > col (below the diagonal, "AKo" at row=K, col=A).
 *
 * Returns [row, col].
 */
export function handToCoord(hand: string): [number, number] {
  if (hand.length < 2 || hand.length > 3) throw new Error(`bad hand: ${hand}`);
  const r1 = hand[0] as GridRank;
  const r2 = hand[1] as GridRank;
  const i1 = GRID_RANKS.indexOf(r1);
  const i2 = GRID_RANKS.indexOf(r2);
  if (i1 < 0 || i2 < 0) throw new Error(`bad rank in hand ${hand}`);
  if (i1 === i2) return [i1, i2];
  const suited = hand.length === 3 && hand[2] === "s";
  const offsuit = hand.length === 3 && hand[2] === "o";
  if (!suited && !offsuit) throw new Error(`hand ${hand} missing s|o suffix`);
  const hi = Math.min(i1, i2);
  const lo = Math.max(i1, i2);
  return suited ? [hi, lo] : [lo, hi];
}

export function coordToHand(row: number, col: number): string {
  const r = GRID_RANKS[row]!;
  const c = GRID_RANKS[col]!;
  if (row === col) return `${r}${c}`;
  if (row < col) return `${r}${c}s`;
  return `${c}${r}o`;
}

function emptyMatrix(): ChartCell[][] {
  return Array.from({ length: 13 }, () => Array.from({ length: 13 }, () => "F" as ChartCell));
}

function setRaise(m: ChartCell[][], hands: string[]): void {
  for (const h of hands) {
    const [r, c] = handToCoord(h);
    m[r]![c] = "R";
  }
}

/**
 * Expand "22+" → ["22","33",...,"AA"], "AJs+" → ["AJs","AQs","AKs"],
 * "AJo+" → ["AJo","AQo","AKo"], "T9s+" → ["T9s","JTs","QJs","KQs"],
 * "T9o+" → ["T9o","JTo","QJo","KQo"], or returns [hand] verbatim otherwise.
 */
export function expandRange(spec: string): string[] {
  const s = spec.trim();
  if (s.endsWith("+")) {
    const base = s.slice(0, -1);
    if (base.length === 2 && base[0] === base[1]) {
      // pair plus: NN+
      const startIdx = GRID_RANKS.indexOf(base[0] as GridRank);
      const out: string[] = [];
      for (let i = startIdx; i >= 0; i--) {
        const r = GRID_RANKS[i]!;
        out.push(`${r}${r}`);
      }
      return out;
    }
    if (base.length === 3) {
      const hi = base[0] as GridRank;
      const lo = base[1] as GridRank;
      const suffix = base[2] as "s" | "o";
      const hiIdx = GRID_RANKS.indexOf(hi);
      const loIdx = GRID_RANKS.indexOf(lo);
      if (hiIdx < 0 || loIdx < 0 || hiIdx >= loIdx) {
        throw new Error(`bad range ${spec}`);
      }
      // If hi is the top rank (A), it's "AXs+" form: expand the low side toward hi
      // If hi != A, it's a connector range like T9s+: walk both ranks upward.
      if (hi === "A") {
        const out: string[] = [];
        for (let li = loIdx; li > hiIdx; li--) {
          out.push(`A${GRID_RANKS[li]!}${suffix}`);
        }
        return out;
      }
      // Connector form: walk both ranks upward together.
      const out: string[] = [];
      let h = hiIdx;
      let l = loIdx;
      while (h >= 0 && l > 0) {
        out.push(`${GRID_RANKS[h]!}${GRID_RANKS[l]!}${suffix}`);
        h--;
        l--;
      }
      return out;
    }
  }
  return [s];
}

function expandList(specs: string[]): string[] {
  const out: string[] = [];
  for (const s of specs) {
    for (const h of expandRange(s)) out.push(h);
  }
  return out;
}

/**
 * L1 (simplified beginner) opening ranges, 6-max 100bb.
 * Source: Upswing easy-style charts (R=open, F=fold).
 */
const L1_OPENS: Record<PreflopPosition, string[]> = {
  UTG: ["22+", "ATs+", "KTs+", "QTs+", "JTs", "AJo+", "KQo"],
  MP: ["22+", "A9s+", "K9s+", "Q9s+", "J9s+", "T9s", "98s", "AJo+", "KQo", "KJo"],
  CO: [
    "22+",
    "A2s+",
    "K9s+",
    "Q9s+",
    "J8s+",
    "T8s+",
    "97s+",
    "87s",
    "76s",
    "65s",
    "A9o+",
    "KTo+",
    "QTo+",
    "JTo",
  ],
  BTN: [
    "22+",
    "A2s+",
    "K2s+",
    "Q4s+",
    "J6s+",
    "T6s+",
    "96s+",
    "86s+",
    "75s+",
    "64s+",
    "54s",
    "A2o+",
    "K8o+",
    "Q9o+",
    "J9o+",
    "T9o",
    "98o",
  ],
  SB: [
    "22+",
    "A2s+",
    "K5s+",
    "Q7s+",
    "J7s+",
    "T7s+",
    "97s+",
    "86s+",
    "76s",
    "65s",
    "A8o+",
    "K9o+",
    "QTo+",
    "JTo",
  ],
};

/**
 * L2: same opens as L1 but with mixed-strategy cells for ~10-15% of marginal hands.
 * For v1, we apply a small overlay of mixed cells per position. Not solver-exact;
 * captures the spirit of GTO mixing for educational use.
 */
type MixedOverlay = Partial<Record<PreflopPosition, Record<string, MixedAction>>>;
const L2_MIXED_OVERLAYS: MixedOverlay = {
  UTG: {
    // Marginal AX offsuit, AJ-AT borderline.
    ATo: { R: 0.6, C: 0, F: 0.4 },
    KJo: { R: 0.5, C: 0, F: 0.5 },
    "99": { R: 1, C: 0, F: 0 },
  },
  MP: {
    "88": { R: 1, C: 0, F: 0 },
    ATo: { R: 0.8, C: 0, F: 0.2 },
    KTo: { R: 0.4, C: 0, F: 0.6 },
    "87s": { R: 0.7, C: 0, F: 0.3 },
  },
  CO: {
    "65s": { R: 0.8, C: 0, F: 0.2 },
    A8o: { R: 0.6, C: 0, F: 0.4 },
    K9o: { R: 0.5, C: 0, F: 0.5 },
    Q9o: { R: 0.4, C: 0, F: 0.6 },
  },
  BTN: {
    J5o: { R: 0.3, C: 0, F: 0.7 },
    T8o: { R: 0.6, C: 0, F: 0.4 },
    "54o": { R: 0.4, C: 0, F: 0.6 },
    "43s": { R: 0.7, C: 0, F: 0.3 },
  },
  SB: {
    "65o": { R: 0.3, C: 0, F: 0.7 },
    A7o: { R: 0.8, C: 0, F: 0.2 },
    K8o: { R: 0.5, C: 0, F: 0.5 },
    J8s: { R: 0.9, C: 0, F: 0.1 },
  },
};

function buildL1(pos: PreflopPosition): ChartCell[][] {
  const m = emptyMatrix();
  setRaise(m, expandList(L1_OPENS[pos]));
  return m;
}

function buildL2(pos: PreflopPosition): ChartCell[][] {
  // Start from L1, then apply mixed overlay
  const m = buildL1(pos);
  const overlay = L2_MIXED_OVERLAYS[pos] ?? {};
  for (const [hand, action] of Object.entries(overlay)) {
    const [r, c] = handToCoord(hand);
    m[r]![c] = action;
  }
  return m;
}

export type ChartKey = `${PreflopPosition}_open`;

// Precomputed charts keyed by position_open. v1 only handles opens (no vs-RFI yet).
const L1_CHARTS: Record<ChartKey, ChartCell[][]> = {} as Record<ChartKey, ChartCell[][]>;
const L2_CHARTS: Record<ChartKey, ChartCell[][]> = {} as Record<ChartKey, ChartCell[][]>;
for (const p of PREFLOP_POSITIONS) {
  L1_CHARTS[`${p}_open`] = buildL1(p);
  L2_CHARTS[`${p}_open`] = buildL2(p);
}

function asPreflopPos(pos: Position): PreflopPosition {
  if (pos === "BB") return "SB"; // BB doesn't open; fallback (shouldn't be hit in v1).
  return pos;
}

export function getCell(level: ChartLevel, pos: Position, hand: string): ChartCell {
  const key: ChartKey = `${asPreflopPos(pos)}_open`;
  const m = level === "L1" ? L1_CHARTS[key] : L2_CHARTS[key];
  const [r, c] = handToCoord(hand);
  return m[r]![c]!;
}

export function getChart(level: ChartLevel, pos: Position): ChartCell[][] {
  const key: ChartKey = `${asPreflopPos(pos)}_open`;
  return level === "L1" ? L1_CHARTS[key]! : L2_CHARTS[key]!;
}

export function gradeAnswer(
  level: ChartLevel,
  pos: Position,
  hand: string,
  answer: Action,
): { correct: boolean; canonical: Action; mixedNote?: string } {
  const cell = getCell(level, pos, hand);
  if (typeof cell === "string") {
    return { correct: cell === answer, canonical: cell };
  }
  // Mixed: any action with > 0 frequency counts as correct, but mark the chosen frequency.
  const freq = cell[answer];
  if (freq > 0) {
    const parts = (Object.entries(cell) as [Action, number][])
      .filter(([, p]) => p > 0)
      .sort(([, a], [, b]) => b - a)
      .map(([k, p]) => `${k}=${Math.round(p * 100)}%`)
      .join(", ");
    return { correct: true, canonical: answer, mixedNote: `Mixed: ${parts}` };
  }
  // Pick the most-frequent action as the "canonical" for feedback.
  const top = (Object.entries(cell) as [Action, number][]).sort(([, a], [, b]) => b - a)[0]!;
  return { correct: false, canonical: top[0] };
}

export function explainCell(pos: Position, hand: string, cell: ChartCell): string {
  if (typeof cell === "string") {
    const verb = cell === "R" ? "open" : cell === "C" ? "call" : "fold";
    return `From ${pos}, ${hand} is a ${verb} on this chart.`;
  }
  const pct = (k: keyof MixedAction) => Math.round(cell[k] * 100);
  return `From ${pos}, ${hand} is mixed: ${pct("R")}% raise / ${pct("C")}% call / ${pct("F")}% fold.`;
}
