import { describe, test, expect } from "bun:test";
import { mulberry32 } from "../src/util/rng";
import { weight, pickNext } from "../src/util/scheduler";
import type { ItemStats } from "../src/types";

describe("scheduler.weight", () => {
  test("cold-start (no stats) > 0", () => {
    expect(weight(undefined, Date.now())).toBeGreaterThan(0);
  });
  test("perfect items still have a small floor weight (avoid starvation)", () => {
    const stats: ItemStats = { attempts: 50, correct: 50, lastSeenMs: 0, streak: 50 };
    expect(weight(stats, Date.now())).toBeGreaterThan(0);
  });
  test("recently-missed > all-correct", () => {
    const now = Date.now();
    const missed: ItemStats = { attempts: 10, correct: 5, lastSeenMs: now - 60_000, streak: 0 };
    const perfect: ItemStats = { attempts: 10, correct: 10, lastSeenMs: now - 60_000, streak: 10 };
    expect(weight(missed, now)).toBeGreaterThan(weight(perfect, now));
  });
});

describe("scheduler.pickNext — recently-missed items resurface ~2x", () => {
  test("over 2000 seeded draws, missed items are sampled ≈2x baseline", () => {
    const rng = mulberry32(0xc0ffee);
    const now = Date.now();
    const items = ["a", "b", "c", "d", "e"];
    const stats: Record<string, ItemStats> = {
      // 'a' was recently missed
      a: { attempts: 10, correct: 4, lastSeenMs: now - 30_000, streak: 0 },
      // others have neutral history
      b: { attempts: 10, correct: 8, lastSeenMs: now - 10 * 60_000, streak: 1 },
      c: { attempts: 10, correct: 8, lastSeenMs: now - 10 * 60_000, streak: 1 },
      d: { attempts: 10, correct: 8, lastSeenMs: now - 10 * 60_000, streak: 1 },
      e: { attempts: 10, correct: 8, lastSeenMs: now - 10 * 60_000, streak: 1 },
    };
    const counts: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, e: 0 };
    let last: string | null = null;
    for (let i = 0; i < 2000; i++) {
      const it = pickNext(rng, { items, itemId: (s) => s, stats, nowMs: now, lastItemId: last });
      counts[it] = (counts[it] ?? 0) + 1;
      last = it;
    }
    const baseline = (counts.b! + counts.c! + counts.d! + counts.e!) / 4;
    const aRatio = counts.a! / baseline;
    // Should be meaningfully elevated — accept a wide band to avoid flake.
    expect(aRatio).toBeGreaterThan(1.5);
    expect(aRatio).toBeLessThan(4.0);
  });

  test("avoids same item twice in a row when alternatives exist", () => {
    const rng = mulberry32(1);
    const now = Date.now();
    const items = ["x", "y"];
    const stats: Record<string, ItemStats> = {
      x: { attempts: 1, correct: 1, lastSeenMs: now, streak: 1 },
      y: { attempts: 1, correct: 1, lastSeenMs: now, streak: 1 },
    };
    let last: string | null = null;
    let repeats = 0;
    for (let i = 0; i < 200; i++) {
      const it = pickNext(rng, { items, itemId: (s) => s, stats, nowMs: now, lastItemId: last });
      if (it === last) repeats++;
      last = it;
    }
    // With 2 items and the anti-repeat penalty, repeats should be rare.
    expect(repeats).toBeLessThan(20);
  });
});
