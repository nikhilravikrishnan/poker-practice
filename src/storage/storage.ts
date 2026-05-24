import type { DrillId, ItemStats, StoredProgressV1 } from "../types";
import { migrate, CURRENT_VERSION } from "./migrations";

const KEY_PREFIX = "poker-practice.progress";
const LEVEL_KEY = "poker-practice.preflop.level";
const SETTINGS_KEY = "poker-practice.settings";
const LAST_DRILL_KEY = "poker-practice.last-drill";

export type StorageError = "disabled" | "quota" | "corrupted" | "unknown";

export type StorageBackend = {
  read(drillId: DrillId): StoredProgressV1;
  write(drillId: DrillId, progress: StoredProgressV1): void;
  recordAttempt(drillId: DrillId, itemId: string, correct: boolean): StoredProgressV1;
  clearDrill(drillId: DrillId): void;
  clearAll(): void;
  exportAll(): Record<string, StoredProgressV1>;
  importAll(data: Record<string, StoredProgressV1>): void;
  getLevel(): "L1" | "L2";
  setLevel(level: "L1" | "L2"): void;
  getLastDrill(): DrillId | null;
  setLastDrill(d: DrillId): void;
  onError(cb: (e: StorageError, detail?: string) => void): void;
  onExternalChange(cb: () => void): void;
};

function keyFor(drillId: DrillId): string {
  return `${KEY_PREFIX}.${drillId}.v${CURRENT_VERSION}`;
}

function backupKeyFor(drillId: DrillId): string {
  return `${KEY_PREFIX}.${drillId}.corrupt-backup.${Date.now()}`;
}

function emptyProgress(): StoredProgressV1 {
  return { version: 1, itemStats: {}, attempts: 0, correct: 0 };
}

function lsAvailable(): boolean {
  try {
    const k = "__ls_probe__";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function createStorage(): StorageBackend {
  const errorListeners: ((e: StorageError, detail?: string) => void)[] = [];
  const externalChangeListeners: (() => void)[] = [];
  const inMemory: Record<string, StoredProgressV1> = {};
  let useMemoryFallback = false;

  if (!lsAvailable()) {
    useMemoryFallback = true;
    queueMicrotask(() => errorListeners.forEach((cb) => cb("disabled")));
  } else {
    window.addEventListener("storage", (ev) => {
      if (!ev.key) return;
      if (ev.key.startsWith(KEY_PREFIX) || ev.key === LEVEL_KEY || ev.key === SETTINGS_KEY) {
        externalChangeListeners.forEach((cb) => cb());
      }
    });
  }

  function safeGet(key: string): string | null {
    try {
      if (useMemoryFallback) return null;
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function safeSet(key: string, value: string): boolean {
    try {
      if (useMemoryFallback) return false;
      localStorage.setItem(key, value);
      return true;
    } catch (e) {
      const msg = String(e);
      if (msg.includes("Quota") || msg.includes("QUOTA")) {
        useMemoryFallback = true;
        errorListeners.forEach((cb) => cb("quota", msg));
      } else {
        errorListeners.forEach((cb) => cb("unknown", msg));
      }
      return false;
    }
  }

  function read(drillId: DrillId): StoredProgressV1 {
    const key = keyFor(drillId);
    if (useMemoryFallback) {
      return inMemory[key] ?? emptyProgress();
    }
    const raw = safeGet(key);
    if (raw === null) return emptyProgress();
    try {
      const parsed = JSON.parse(raw);
      return migrate(parsed);
    } catch (e) {
      // Corruption: back up and reset
      try {
        localStorage.setItem(backupKeyFor(drillId), raw);
      } catch {
        // ignore backup failure
      }
      try {
        localStorage.removeItem(key);
      } catch {
        // ignore
      }
      errorListeners.forEach((cb) => cb("corrupted", String(e)));
      return emptyProgress();
    }
  }

  function write(drillId: DrillId, progress: StoredProgressV1): void {
    const key = keyFor(drillId);
    if (useMemoryFallback) {
      inMemory[key] = progress;
      return;
    }
    const json = JSON.stringify(progress);
    if (!safeSet(key, json)) {
      inMemory[key] = progress;
    }
  }

  function recordAttempt(drillId: DrillId, itemId: string, correct: boolean): StoredProgressV1 {
    const cur = read(drillId);
    const prevStats: ItemStats = cur.itemStats[itemId] ?? {
      attempts: 0,
      correct: 0,
      lastSeenMs: 0,
      streak: 0,
    };
    const newStats: ItemStats = {
      attempts: prevStats.attempts + 1,
      correct: prevStats.correct + (correct ? 1 : 0),
      lastSeenMs: Date.now(),
      streak: correct ? prevStats.streak + 1 : 0,
    };
    const next: StoredProgressV1 = {
      version: 1,
      attempts: cur.attempts + 1,
      correct: cur.correct + (correct ? 1 : 0),
      itemStats: { ...cur.itemStats, [itemId]: newStats },
    };
    write(drillId, next);
    return next;
  }

  function clearDrill(drillId: DrillId): void {
    const key = keyFor(drillId);
    if (useMemoryFallback) {
      delete inMemory[key];
      return;
    }
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  function clearAll(): void {
    const drills: DrillId[] = ["preflop", "pot-odds", "outs", "hand-ranking"];
    drills.forEach(clearDrill);
    try {
      localStorage.removeItem(LEVEL_KEY);
      localStorage.removeItem(SETTINGS_KEY);
      localStorage.removeItem(LAST_DRILL_KEY);
    } catch {
      // ignore
    }
    Object.keys(inMemory).forEach((k) => delete inMemory[k]);
  }

  function exportAll(): Record<string, StoredProgressV1> {
    const drills: DrillId[] = ["preflop", "pot-odds", "outs", "hand-ranking"];
    const out: Record<string, StoredProgressV1> = {};
    for (const d of drills) out[d] = read(d);
    return out;
  }

  function importAll(data: Record<string, StoredProgressV1>): void {
    for (const [drillId, progress] of Object.entries(data)) {
      write(drillId as DrillId, progress);
    }
  }

  function getLevel(): "L1" | "L2" {
    const raw = safeGet(LEVEL_KEY);
    return raw === "L2" ? "L2" : "L1";
  }

  function setLevel(level: "L1" | "L2"): void {
    safeSet(LEVEL_KEY, level);
  }

  function getLastDrill(): DrillId | null {
    const raw = safeGet(LAST_DRILL_KEY);
    if (raw === "preflop" || raw === "pot-odds" || raw === "outs" || raw === "hand-ranking") return raw;
    return null;
  }

  function setLastDrill(d: DrillId): void {
    safeSet(LAST_DRILL_KEY, d);
  }

  return {
    read,
    write,
    recordAttempt,
    clearDrill,
    clearAll,
    exportAll,
    importAll,
    getLevel,
    setLevel,
    getLastDrill,
    setLastDrill,
    onError(cb) {
      errorListeners.push(cb);
    },
    onExternalChange(cb) {
      externalChangeListeners.push(cb);
    },
  };
}
