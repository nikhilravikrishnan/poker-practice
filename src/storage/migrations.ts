import type { StoredProgressV1 } from "../types";

export const CURRENT_VERSION = 1;

type Migration = (prev: unknown) => unknown;

export const migrations: Record<number, Migration> = {
  0: (prev: unknown): StoredProgressV1 => {
    if (typeof prev !== "object" || prev === null) {
      return { version: 1, itemStats: {}, attempts: 0, correct: 0 };
    }
    const p = prev as Record<string, unknown>;
    return {
      version: 1,
      itemStats: (p.itemStats as StoredProgressV1["itemStats"]) ?? {},
      attempts: Number(p.attempts ?? 0),
      correct: Number(p.correct ?? 0),
    };
  },
};

export function migrate(raw: unknown): StoredProgressV1 {
  if (raw === null || typeof raw !== "object") {
    return { version: 1, itemStats: {}, attempts: 0, correct: 0 };
  }
  const obj = raw as Record<string, unknown>;
  let version = typeof obj.version === "number" ? obj.version : 0;
  let current: unknown = obj;
  while (version < CURRENT_VERSION) {
    const m = migrations[version];
    if (!m) {
      return { version: 1, itemStats: {}, attempts: 0, correct: 0 };
    }
    current = m(current);
    version++;
  }
  return current as StoredProgressV1;
}
