import type { Card, HandCategory, Rank } from "../types";

const RANK_VALUE: Record<Rank, number> = {
  "2": 2,
  "3": 3,
  "4": 4,
  "5": 5,
  "6": 6,
  "7": 7,
  "8": 8,
  "9": 9,
  T: 10,
  J: 11,
  Q: 12,
  K: 13,
  A: 14,
};

export type EvalResult = {
  category: HandCategory;
  // Tiebreak ranks (highest first). Compare lexicographically for tie-breaks.
  ranks: number[];
  // Sortable score combining category + tiebreak ranks.
  score: number;
};

const CATEGORY_RANK: Record<HandCategory, number> = {
  "high-card": 1,
  pair: 2,
  "two-pair": 3,
  "three-of-a-kind": 4,
  straight: 5,
  flush: 6,
  "full-house": 7,
  "four-of-a-kind": 8,
  "straight-flush": 9,
};

function scoreOf(category: HandCategory, ranks: number[]): number {
  // Encode as a single comparable number: category in the high bits, then 5 rank slots.
  let s = CATEGORY_RANK[category];
  for (let i = 0; i < 5; i++) {
    s = s * 15 + (ranks[i] ?? 0);
  }
  return s;
}

function isStraight(uniqueRanksDesc: number[]): { ok: boolean; highRank: number } {
  if (uniqueRanksDesc.length < 5) return { ok: false, highRank: 0 };
  // Standard high straight
  for (let i = 0; i <= uniqueRanksDesc.length - 5; i++) {
    const top = uniqueRanksDesc[i]!;
    let ok = true;
    for (let j = 1; j < 5; j++) {
      if (uniqueRanksDesc[i + j] !== top - j) {
        ok = false;
        break;
      }
    }
    if (ok) return { ok: true, highRank: top };
  }
  // Wheel: A-2-3-4-5 ranks as 5-high
  if (
    uniqueRanksDesc.includes(14) &&
    uniqueRanksDesc.includes(5) &&
    uniqueRanksDesc.includes(4) &&
    uniqueRanksDesc.includes(3) &&
    uniqueRanksDesc.includes(2)
  ) {
    return { ok: true, highRank: 5 };
  }
  return { ok: false, highRank: 0 };
}

function eval5(cards: Card[]): EvalResult {
  if (cards.length !== 5) throw new Error(`eval5 expects 5 cards, got ${cards.length}`);
  const ranks = cards.map((c) => RANK_VALUE[c.rank]).sort((a, b) => b - a);
  const suits = cards.map((c) => c.suit);

  const counts: Record<number, number> = {};
  for (const r of ranks) counts[r] = (counts[r] ?? 0) + 1;

  // Sort ranks by (count desc, rank desc) for tiebreak ordering
  const byCount = Object.entries(counts)
    .map(([r, c]) => ({ r: Number(r), c }))
    .sort((a, b) => (b.c - a.c) || (b.r - a.r));

  const uniqueDesc = Object.keys(counts)
    .map(Number)
    .sort((a, b) => b - a);

  const flush = suits.every((s) => s === suits[0]);
  const straightCheck = isStraight(uniqueDesc);

  if (flush && straightCheck.ok) {
    const high = straightCheck.highRank;
    return {
      category: "straight-flush",
      ranks: [high],
      score: scoreOf("straight-flush", [high]),
    };
  }
  if (byCount[0]!.c === 4) {
    const quad = byCount[0]!.r;
    const kicker = byCount[1]!.r;
    const tie = [quad, quad, quad, quad, kicker];
    return { category: "four-of-a-kind", ranks: tie, score: scoreOf("four-of-a-kind", tie) };
  }
  if (byCount[0]!.c === 3 && byCount[1]!.c === 2) {
    const tie = [byCount[0]!.r, byCount[1]!.r];
    return { category: "full-house", ranks: tie, score: scoreOf("full-house", tie) };
  }
  if (flush) {
    return { category: "flush", ranks: ranks.slice(0, 5), score: scoreOf("flush", ranks.slice(0, 5)) };
  }
  if (straightCheck.ok) {
    return {
      category: "straight",
      ranks: [straightCheck.highRank],
      score: scoreOf("straight", [straightCheck.highRank]),
    };
  }
  if (byCount[0]!.c === 3) {
    const trip = byCount[0]!.r;
    const kickers = byCount.slice(1).map((x) => x.r).slice(0, 2);
    const tie = [trip, trip, trip, ...kickers];
    return { category: "three-of-a-kind", ranks: tie, score: scoreOf("three-of-a-kind", tie) };
  }
  if (byCount[0]!.c === 2 && byCount[1]!.c === 2) {
    const high = Math.max(byCount[0]!.r, byCount[1]!.r);
    const low = Math.min(byCount[0]!.r, byCount[1]!.r);
    const kicker = byCount[2]!.r;
    const tie = [high, high, low, low, kicker];
    return { category: "two-pair", ranks: tie, score: scoreOf("two-pair", tie) };
  }
  if (byCount[0]!.c === 2) {
    const pair = byCount[0]!.r;
    const kickers = byCount.slice(1).map((x) => x.r).slice(0, 3);
    const tie = [pair, pair, ...kickers];
    return { category: "pair", ranks: tie, score: scoreOf("pair", tie) };
  }
  return { category: "high-card", ranks: ranks.slice(0, 5), score: scoreOf("high-card", ranks.slice(0, 5)) };
}

function combinations5(cards: Card[]): Card[][] {
  const n = cards.length;
  const out: Card[][] = [];
  for (let a = 0; a < n - 4; a++)
    for (let b = a + 1; b < n - 3; b++)
      for (let c = b + 1; c < n - 2; c++)
        for (let d = c + 1; d < n - 1; d++)
          for (let e = d + 1; e < n; e++)
            out.push([cards[a]!, cards[b]!, cards[c]!, cards[d]!, cards[e]!]);
  return out;
}

export function evaluate(cards: Card[]): EvalResult {
  if (cards.length < 5 || cards.length > 7) {
    throw new Error(`evaluate expects 5..7 cards, got ${cards.length}`);
  }
  // Reject duplicates
  const seen = new Set<string>();
  for (const c of cards) {
    const k = c.rank + c.suit;
    if (seen.has(k)) throw new Error(`duplicate card ${k}`);
    seen.add(k);
  }
  if (cards.length === 5) return eval5(cards);
  let best = eval5(cards.slice(0, 5));
  for (const subset of combinations5(cards)) {
    const r = eval5(subset);
    if (r.score > best.score) best = r;
  }
  return best;
}

export function categoryLabel(c: HandCategory): string {
  switch (c) {
    case "high-card":
      return "High Card";
    case "pair":
      return "Pair";
    case "two-pair":
      return "Two Pair";
    case "three-of-a-kind":
      return "Three of a Kind";
    case "straight":
      return "Straight";
    case "flush":
      return "Flush";
    case "full-house":
      return "Full House";
    case "four-of-a-kind":
      return "Four of a Kind";
    case "straight-flush":
      return "Straight Flush";
  }
}
