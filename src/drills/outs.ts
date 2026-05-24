import type { Drill, Question, Result, SessionSummary, Card } from "../types";
import { mulberry32, freshSeed, pick, shuffle } from "../util/rng";
import { dealN } from "../poker/cards";
import { equityByOuts } from "../poker/odds";
import type { StorageBackend } from "../storage/storage";
import { pickNext } from "../util/scheduler";
import { handToHtml } from "../ui/cards";

type Street = "turn" | "river";

type OutsScenario = {
  name: string; // "flush draw", "OESD", etc.
  outs: number;
  street: Street;
  hole: Card[];
  board: Card[];
};

type OutsAnswer = number; // equity bucket
type OutsQuestion = Question<OutsScenario, OutsAnswer>;

const EQUITY_BUCKETS = [0.04, 0.08, 0.16, 0.18, 0.2, 0.24, 0.32, 0.35, 0.4, 0.48, 0.55];

function nearestBucket(target: number): number {
  let best = EQUITY_BUCKETS[0]!;
  let dist = Infinity;
  for (const b of EQUITY_BUCKETS) {
    const d = Math.abs(b - target);
    if (d < dist) {
      dist = d;
      best = b;
    }
  }
  return best;
}

const STANDARD_DRAWS: { name: string; outs: number }[] = [
  { name: "Open-ended straight draw (OESD)", outs: 8 },
  { name: "Flush draw", outs: 9 },
  { name: "Gutshot straight draw", outs: 4 },
  { name: "Flush + gutshot draw", outs: 12 },
  { name: "Flush + open-ended draw", outs: 15 },
  { name: "Two overcards (no pair)", outs: 6 },
  { name: "Overcard + gutshot", outs: 7 },
  { name: "Pair drawing to trips/two pair", outs: 5 },
  { name: "Set drawing to full house / quads", outs: 10 },
];

function craftScenario(rng: () => number, name: string, outs: number, street: Street): OutsScenario {
  const hole = dealN(rng, 2);
  const board = dealN(rng, street === "turn" ? 3 : 4, hole);
  return { name, outs, street, hole, board };
}

export function createOutsDrill(storage: StorageBackend): Drill {
  let rng = mulberry32(freshSeed());
  let sessionStart = 0;
  let sessionAttempts = 0;
  let sessionCorrect = 0;
  let lastItemId: string | null = null;

  function start(): void {
    rng = mulberry32(freshSeed());
    sessionStart = Date.now();
    sessionAttempts = 0;
    sessionCorrect = 0;
  }

  function next(): OutsQuestion {
    const stats = storage.read("outs").itemStats;
    const allItems: { name: string; outs: number; street: Street }[] = [];
    for (const d of STANDARD_DRAWS) {
      allItems.push({ ...d, street: "turn" });
      allItems.push({ ...d, street: "river" });
    }
    const chosen = pickNext(rng, {
      items: allItems,
      itemId: (it) => `${it.outs}o-${it.street}`,
      stats,
      nowMs: Date.now(),
      lastItemId,
    });
    const scen = craftScenario(rng, chosen.name, chosen.outs, chosen.street);
    const id = `${chosen.outs}o-${chosen.street}`;
    lastItemId = id;
    const truth = nearestBucket(equityByOuts(chosen.outs, chosen.street));
    const distractors = shuffle(rng, EQUITY_BUCKETS.filter((b) => b !== truth)).slice(0, 3);
    const choices = shuffle(rng, [truth, ...distractors]);
    return {
      id,
      prompt: scen,
      choices,
    };
  }

  function check(q: OutsQuestion, answer: OutsAnswer): Result {
    const truth = nearestBucket(equityByOuts(q.prompt.outs, q.prompt.street));
    const correct = answer === truth;
    sessionAttempts++;
    if (correct) sessionCorrect++;
    storage.recordAttempt("outs", q.id, correct);
    const rule = q.prompt.street === "turn" ? "rule of 4" : "rule of 2";
    const calc =
      q.prompt.street === "turn"
        ? `${q.prompt.outs} outs × 4 ≈ ${q.prompt.outs * 4}% (cap correction for many outs)`
        : `${q.prompt.outs} outs × 2 ≈ ${q.prompt.outs * 2}%`;
    return {
      correct,
      explanation: `${q.prompt.name}: ${q.prompt.outs} outs. ${calc} → about ${pct(equityByOuts(q.prompt.outs, q.prompt.street))} (${rule}).`,
      canonical: pct(truth),
    };
  }

  function end(): SessionSummary {
    return {
      attempts: sessionAttempts,
      correct: sessionCorrect,
      durationMs: Date.now() - sessionStart,
      weakItems: [],
    };
  }

  function keyboardMap(q: OutsQuestion): Record<string, OutsAnswer> {
    const m: Record<string, OutsAnswer> = {};
    q.choices.forEach((c, i) => {
      m[String(i + 1)] = c;
    });
    return m;
  }

  return {
    id: "outs",
    title: "Outs & Equity",
    start,
    next,
    check,
    end,
    serialize: () => null,
    hydrate: () => {},
    keyboardMap,
  };
}

function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function renderOutsQuestion(q: OutsQuestion): string {
  const hole = handToHtml(q.prompt.hole, { width: 64, height: 90, gap: 6 });
  const board = handToHtml(q.prompt.board, { width: 56, height: 78, gap: 4 });
  const buttons = q.choices
    .map((c, i) => {
      return `
        <button class="tap-target rounded-lg bg-stone-800 hover:bg-stone-700 active:bg-stone-600 border border-stone-700 px-3 py-4 text-center font-semibold text-lg" data-answer="${c}">
          <span class="inline-block w-6 h-6 mr-2 rounded bg-stone-700 text-center text-xs leading-6 text-stone-300 align-middle">${i + 1}</span>
          ${pct(c)}
        </button>
      `;
    })
    .join("");
  return `
    <div class="mb-5">
      <div class="text-sm text-stone-300 mb-2">${q.prompt.street === "turn" ? "Flop" : "Turn"} · ${q.prompt.name}</div>
      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider text-stone-400 mb-1">Your hand</div>
        ${hole}
      </div>
      <div class="mb-3">
        <div class="text-[10px] uppercase tracking-wider text-stone-400 mb-1">Board</div>
        ${board}
      </div>
      <div class="text-sm text-stone-300 mt-3">You have <span class="font-bold text-emerald-300">${q.prompt.outs} outs</span>. Your equity to hit by the river?</div>
    </div>
    <div class="grid grid-cols-2 gap-2">
      ${buttons}
    </div>
  `;
}
