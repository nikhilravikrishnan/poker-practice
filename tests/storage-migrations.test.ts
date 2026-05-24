import { describe, test, expect } from "bun:test";
import { migrate, CURRENT_VERSION } from "../src/storage/migrations";

describe("migrations", () => {
  test("v0 (no version field) upgrades to v1", () => {
    const v0 = { itemStats: { foo: { attempts: 3, correct: 2, lastSeenMs: 100, streak: 2 } }, attempts: 3, correct: 2 };
    const migrated = migrate(v0);
    expect(migrated.version).toBe(CURRENT_VERSION);
    expect(migrated.attempts).toBe(3);
    expect(migrated.correct).toBe(2);
    expect(migrated.itemStats.foo).toBeDefined();
  });
  test("null → empty progress", () => {
    const m = migrate(null);
    expect(m.version).toBe(1);
    expect(m.attempts).toBe(0);
    expect(m.itemStats).toEqual({});
  });
  test("already v1 is unchanged", () => {
    const v1 = { version: 1, itemStats: {}, attempts: 5, correct: 4 };
    const m = migrate(v1);
    expect(m.attempts).toBe(5);
    expect(m.correct).toBe(4);
  });
});
