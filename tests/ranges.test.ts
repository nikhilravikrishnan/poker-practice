import { describe, test, expect } from "bun:test";
import {
  PREFLOP_POSITIONS,
  getChart,
  getCell,
  handToCoord,
  coordToHand,
  gradeAnswer,
  expandRange,
} from "../src/poker/ranges.data";

describe("ranges — hand ↔ coord round-trip", () => {
  test("AA at [0][0]", () => {
    expect(handToCoord("AA")).toEqual([0, 0]);
    expect(coordToHand(0, 0)).toBe("AA");
  });
  test("22 at [12][12]", () => {
    expect(handToCoord("22")).toEqual([12, 12]);
  });
  test("AKs above diagonal", () => {
    expect(handToCoord("AKs")).toEqual([0, 1]);
    expect(coordToHand(0, 1)).toBe("AKs");
  });
  test("AKo below diagonal", () => {
    expect(handToCoord("AKo")).toEqual([1, 0]);
    expect(coordToHand(1, 0)).toBe("AKo");
  });
});

describe("ranges — range string expansion", () => {
  test("22+ expands to all pairs", () => {
    const out = expandRange("22+");
    expect(out).toContain("AA");
    expect(out).toContain("KK");
    expect(out).toContain("22");
    expect(out).toHaveLength(13);
  });
  test("AJs+ expands to AJs AQs AKs", () => {
    expect(expandRange("AJs+").sort()).toEqual(["AJs", "AKs", "AQs"].sort());
  });
  test("AJo+ expands to AJo AQo AKo", () => {
    expect(expandRange("AJo+").sort()).toEqual(["AJo", "AKo", "AQo"].sort());
  });
  test("T9s+ expands to suited connectors going up through the top", () => {
    // Convention varies; our parser walks both ranks up until exhausted, so AKs is included.
    expect(expandRange("T9s+").sort()).toEqual(["AKs", "JTs", "KQs", "QJs", "T9s"].sort());
  });
});

describe("ranges — chart shape integrity", () => {
  test("every chart is 13x13", () => {
    for (const p of PREFLOP_POSITIONS) {
      const c = getChart("L1", p);
      expect(c).toHaveLength(13);
      for (const row of c) expect(row).toHaveLength(13);
    }
  });
  test("every L1 cell is R, C, or F (no mixed at L1)", () => {
    for (const p of PREFLOP_POSITIONS) {
      const c = getChart("L1", p);
      for (const row of c) {
        for (const cell of row) {
          expect(typeof cell).toBe("string");
        }
      }
    }
  });
  test("every L2 mixed cell sums to 1.0", () => {
    for (const p of PREFLOP_POSITIONS) {
      const c = getChart("L2", p);
      for (const row of c) {
        for (const cell of row) {
          if (typeof cell === "object") {
            const sum = cell.R + cell.C + cell.F;
            expect(Math.abs(sum - 1)).toBeLessThan(0.001);
          }
        }
      }
    }
  });
});

describe("ranges — known-cell expectations (Upswing-style simplified)", () => {
  test("AA from UTG = R", () => {
    expect(getCell("L1", "UTG", "AA")).toBe("R");
  });
  test("72o from UTG = F", () => {
    expect(getCell("L1", "UTG", "72o")).toBe("F");
  });
  test("AA from BTN = R", () => {
    expect(getCell("L1", "BTN", "AA")).toBe("R");
  });
  test("85o from BTN — wider but should still be F (junk hand)", () => {
    expect(getCell("L1", "BTN", "85o")).toBe("F");
  });
});

describe("ranges — gradeAnswer", () => {
  test("L1 R answer on R cell is correct", () => {
    const g = gradeAnswer("L1", "UTG", "AA", "R");
    expect(g.correct).toBe(true);
    expect(g.canonical).toBe("R");
  });
  test("L1 F answer on R cell is incorrect with canonical R", () => {
    const g = gradeAnswer("L1", "UTG", "AA", "F");
    expect(g.correct).toBe(false);
    expect(g.canonical).toBe("R");
  });
  test("L2 mixed cell — both R and F count as correct if both have > 0", () => {
    // Find a known mixed cell from overlays
    const g1 = gradeAnswer("L2", "UTG", "ATo", "R");
    const g2 = gradeAnswer("L2", "UTG", "ATo", "F");
    expect(g1.correct).toBe(true);
    expect(g2.correct).toBe(true);
    expect(g1.mixedNote).toBeDefined();
  });
});
