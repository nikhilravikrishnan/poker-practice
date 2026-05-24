import { describe, test, expect } from "bun:test";
import { evaluate, categoryLabel } from "../src/poker/evaluator";
import type { Card } from "../src/types";

const c = (s: string): Card => ({ rank: s[0] as Card["rank"], suit: s[1] as Card["suit"] });
const hand = (str: string): Card[] => str.split(" ").map(c);

describe("evaluator — 5-card categories", () => {
  test("high card", () => {
    expect(evaluate(hand("As Kd 9h 7c 3s")).category).toBe("high-card");
  });
  test("pair", () => {
    expect(evaluate(hand("As Ad 9h 7c 3s")).category).toBe("pair");
  });
  test("two pair", () => {
    expect(evaluate(hand("As Ad 9h 9c 3s")).category).toBe("two-pair");
  });
  test("three of a kind", () => {
    expect(evaluate(hand("As Ad Ah 9c 3s")).category).toBe("three-of-a-kind");
  });
  test("straight (T-high)", () => {
    expect(evaluate(hand("Ts 9d 8h 7c 6s")).category).toBe("straight");
  });
  test("straight — wheel A-2-3-4-5 ranks as 5-high", () => {
    const r = evaluate(hand("As 2d 3h 4c 5s"));
    expect(r.category).toBe("straight");
    expect(r.ranks[0]).toBe(5);
  });
  test("flush", () => {
    expect(evaluate(hand("As Kd 9h 7c 3s".replaceAll(/[dhc]/g, "s"))).category).toBe("flush");
  });
  test("full house", () => {
    expect(evaluate(hand("As Ad Ah 9c 9s")).category).toBe("full-house");
  });
  test("four of a kind", () => {
    expect(evaluate(hand("As Ad Ah Ac 9s")).category).toBe("four-of-a-kind");
  });
  test("straight flush", () => {
    expect(evaluate(hand("9s 8s 7s 6s 5s")).category).toBe("straight-flush");
  });
  test("steel wheel (A-2-3-4-5 same suit) ranks as 5-high straight flush", () => {
    const r = evaluate(hand("As 2s 3s 4s 5s"));
    expect(r.category).toBe("straight-flush");
    expect(r.ranks[0]).toBe(5);
  });
});

describe("evaluator — 7-card best of 21", () => {
  test("finds best straight flush in 7 cards", () => {
    expect(evaluate(hand("9s 8s 7s 6s 5s 2c Kh")).category).toBe("straight-flush");
  });
  test("finds full house when paired board + trips", () => {
    expect(evaluate(hand("As Ad Ah 9c 9s 2d 3h")).category).toBe("full-house");
  });
  test("flush beats straight on a board enabling both", () => {
    expect(evaluate(hand("Ts 9s 8h 7s 6s 5s 2d")).category).toBe("flush");
  });
});

describe("evaluator — kicker disambiguation", () => {
  test("AAA-K-Q score > AAA-K-J score", () => {
    const better = evaluate(hand("As Ad Ah Ks Qd"));
    const worse = evaluate(hand("Ac Ad Ah Ks Jd"));
    expect(better.score).toBeGreaterThan(worse.score);
  });
});

describe("evaluator — duplicates rejected", () => {
  test("duplicate card throws", () => {
    expect(() => evaluate(hand("As As Kd 9h 7c"))).toThrow();
  });
});

test("category labels are non-empty", () => {
  const cats = [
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
  for (const c of cats) {
    expect(categoryLabel(c).length).toBeGreaterThan(0);
  }
});
