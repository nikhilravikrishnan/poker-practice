import type { Card, Rank, Suit } from "../types";
import { RANKS, SUITS } from "../types";
import type { Rng } from "../util/rng";
import { shuffle } from "../util/rng";

export function makeDeck(): Card[] {
  const deck: Card[] = [];
  for (const r of RANKS) for (const s of SUITS) deck.push({ rank: r, suit: s });
  return deck;
}

export function dealN(rng: Rng, n: number, excluding: Card[] = []): Card[] {
  const taken = new Set(excluding.map((c) => c.rank + c.suit));
  const deck = makeDeck().filter((c) => !taken.has(c.rank + c.suit));
  return shuffle(rng, deck).slice(0, n);
}

export const RANK_NAMES: Record<Rank, string> = {
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  T: "10",
  J: "J",
  Q: "Q",
  K: "K",
  A: "A",
};

export const SUIT_NAMES: Record<Suit, string> = {
  s: "spades",
  h: "hearts",
  d: "diamonds",
  c: "clubs",
};

export function suitColor(s: Suit): "red" | "black" {
  return s === "h" || s === "d" ? "red" : "black";
}
