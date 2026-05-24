import type { ItemStats } from "../types";
import type { Rng } from "./rng";
import { weightedSample } from "./rng";

const W_ERR = 0.6;
const W_REC = 0.3;
const W_COLD = 0.1;
const HALF_LIFE_MS = 10 * 60 * 1000; // 10 minutes
const COLD_THRESHOLD = 3;

function recencyDecay(deltaMs: number): number {
  // 1 at lastSeen=now, decays to 0.5 per HALF_LIFE_MS, asymptotes toward 0.
  // Inverted so RECENTLY-SEEN items get a HIGHER resurface signal.
  return Math.pow(0.5, deltaMs / HALF_LIFE_MS);
}

export function weight(stats: ItemStats | undefined, nowMs: number): number {
  if (!stats || stats.attempts === 0) {
    return W_ERR * 0 + W_REC * 0 + W_COLD * 1;
  }
  const errorRate = 1 - stats.correct / stats.attempts;
  const recent = stats.lastSeenMs > 0 ? recencyDecay(nowMs - stats.lastSeenMs) : 0;
  const cold = stats.attempts < COLD_THRESHOLD ? 1 : 0;
  // Wrong-and-recent items should resurface 2x. errorRate * recent provides that signal.
  const errRecBoost = errorRate * recent;
  return W_ERR * errorRate + W_REC * errRecBoost + W_COLD * cold + 0.05;
}

export type SchedulerInput<T> = {
  items: T[];
  itemId: (t: T) => string;
  stats: Record<string, ItemStats>;
  nowMs: number;
  lastItemId?: string | null;
};

export function pickNext<T>(rng: Rng, input: SchedulerInput<T>): T {
  if (input.items.length === 0) throw new Error("pickNext: empty items");
  if (input.items.length === 1) return input.items[0]!;
  const weights = input.items.map((it) =>
    weight(input.stats[input.itemId(it)], input.nowMs),
  );
  // Avoid same item twice in a row when possible.
  if (input.lastItemId) {
    const idx = input.items.findIndex((it) => input.itemId(it) === input.lastItemId);
    if (idx >= 0) weights[idx] = (weights[idx] ?? 0) * 0.05;
  }
  return weightedSample(rng, input.items, weights);
}
