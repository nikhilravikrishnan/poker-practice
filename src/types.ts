export type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "T" | "J" | "Q" | "K" | "A";
export type Suit = "s" | "h" | "d" | "c";
export type Card = { rank: Rank; suit: Suit };

export const RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "T", "J", "Q", "K", "A"];
export const SUITS: Suit[] = ["s", "h", "d", "c"];

export const HAND_CATEGORIES = [
  "high-card",
  "pair",
  "two-pair",
  "three-of-a-kind",
  "straight",
  "flush",
  "full-house",
  "four-of-a-kind",
  "straight-flush",
] as const;
export type HandCategory = (typeof HAND_CATEGORIES)[number];

export const POSITIONS = ["UTG", "MP", "CO", "BTN", "SB", "BB"] as const;
export type Position = (typeof POSITIONS)[number];

export type FacingAction = "open" | "vs-utg" | "vs-mp" | "vs-co" | "vs-btn" | "vs-sb";

export type ChartLevel = "L1" | "L2";

export type DrillId = "preflop" | "pot-odds" | "outs" | "hand-ranking";

export type Question<P = unknown, C = unknown> = {
  id: string;
  prompt: P;
  choices: C[];
};

export type Answer = unknown;

export type Result = {
  correct: boolean;
  explanation: string;
  canonical: Answer;
  chartRef?: string;
};

export type SessionSummary = {
  attempts: number;
  correct: number;
  durationMs: number;
  weakItems: string[];
};

export interface Drill {
  readonly id: DrillId;
  readonly title: string;
  start(opts?: unknown): void;
  next(): Question;
  check(q: Question, answer: Answer): Result;
  end(): SessionSummary;
  serialize(): unknown;
  hydrate(state: unknown): void;
  keyboardMap(q: Question): Record<string, Answer>;
}

export type ItemStats = {
  attempts: number;
  correct: number;
  lastSeenMs: number;
  streak: number;
};

export type DrillProgress = {
  attempts: number;
  correct: number;
  itemStats: Record<string, ItemStats>;
};

export type StoredProgressV1 = {
  version: 1;
  itemStats: Record<string, ItemStats>;
  attempts: number;
  correct: number;
};

export const cardToString = (c: Card): string => `${c.rank}${c.suit}`;
export const stringToCard = (s: string): Card => {
  const rank = s[0] as Rank;
  const suit = s[1] as Suit;
  return { rank, suit };
};
