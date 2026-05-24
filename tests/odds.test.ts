import { describe, test, expect } from "bun:test";
import { requiredEquity, equityByOuts, potOddsString } from "../src/poker/odds";

describe("requiredEquity — canonical table", () => {
  test("pot-sized bet (1:1) → 33%", () => {
    expect(requiredEquity(100, 100)).toBeCloseTo(0.333, 2);
  });
  test("half-pot (2:1) → 25%", () => {
    expect(requiredEquity(50, 100)).toBeCloseTo(0.25, 3);
  });
  test("quarter-pot (4:1) → ~16.7%", () => {
    expect(requiredEquity(25, 100)).toBeCloseTo(0.1667, 3);
  });
  test("1/3 pot (3:1) → ~20%", () => {
    expect(requiredEquity(33, 100)).toBeCloseTo(0.198, 2);
  });
});

describe("equityByOuts", () => {
  test("flush draw on river: 9 × 2 = 18%", () => {
    expect(equityByOuts(9, "river")).toBeCloseTo(0.18, 2);
  });
  test("flush draw on turn-to-river: 9 × 4 = 36% (cap correction)", () => {
    const v = equityByOuts(9, "turn");
    expect(v).toBeGreaterThan(0.3);
    expect(v).toBeLessThan(0.4);
  });
  test("OESD on turn: 8 outs × 4 = 32%", () => {
    expect(equityByOuts(8, "turn")).toBeCloseTo(0.32, 2);
  });
  test("OESD on river: 8 × 2 = 16%", () => {
    expect(equityByOuts(8, "river")).toBeCloseTo(0.16, 2);
  });
  test("cap: 15-outer on turn is less than 60% (rule of 4 correction)", () => {
    expect(equityByOuts(15, "turn")).toBeLessThan(0.6);
  });
  test("zero outs → 0", () => {
    expect(equityByOuts(0, "river")).toBe(0);
    expect(equityByOuts(0, "turn")).toBe(0);
  });
});

describe("potOddsString", () => {
  test("100/50 → 2:1", () => {
    expect(potOddsString(50, 100)).toBe("2:1");
  });
  test("100/100 → 1:1", () => {
    expect(potOddsString(100, 100)).toBe("1:1");
  });
  test("zero call → 0:1", () => {
    expect(potOddsString(0, 100)).toBe("0:1");
  });
});
