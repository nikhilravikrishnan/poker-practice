import type { Drill, Question, Result, SessionSummary } from "../types";
import { mulberry32, freshSeed, pick, shuffle } from "../util/rng";
import { requiredEquity, potOddsString } from "../poker/odds";
import type { StorageBackend } from "../storage/storage";
import { pickNext } from "../util/scheduler";

type POPrompt = {
  pot: number;
  bet: number;
  required: number;
  bucket: string;
};

type POAnswer = number; // bucket value 0..1
type POQuestion = Question<POPrompt, POAnswer>;

// Common pot-odds spots: standard bet sizings into pots.
const SCENARIOS: { pot: number; bet: number }[] = [
  { pot: 100, bet: 100 }, // pot-sized → need 33%
  { pot: 100, bet: 50 }, // half pot → 25%
  { pot: 100, bet: 75 }, // 3/4 pot → ~30%
  { pot: 100, bet: 25 }, // quarter pot → 20%
  { pot: 100, bet: 33 }, // 1/3 pot → ~20%
  { pot: 200, bet: 100 }, // half pot of 200 → 25%
  { pot: 80, bet: 40 }, // half pot → 25%
  { pot: 150, bet: 50 }, // 1/3 pot → ~20%
  { pot: 60, bet: 60 }, // pot → 33%
  { pot: 90, bet: 30 }, // 1/3 pot → ~20%
];

const BUCKETS = [0.2, 0.25, 0.3, 0.33, 0.4, 0.5];

function nearestBucket(eq: number): number {
  let best = BUCKETS[0]!;
  let bestDist = Infinity;
  for (const b of BUCKETS) {
    const d = Math.abs(b - eq);
    if (d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

export function createPotOddsDrill(storage: StorageBackend): Drill {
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

  function next(): POQuestion {
    const stats = storage.read("pot-odds").itemStats;
    const scen = pickNext(rng, {
      items: SCENARIOS.slice(),
      itemId: (s) => `${s.pot}/${s.bet}`,
      stats,
      nowMs: Date.now(),
      lastItemId,
    });
    const req = requiredEquity(scen.bet, scen.pot);
    const truth = nearestBucket(req);
    const id = `${scen.pot}/${scen.bet}`;
    lastItemId = id;
    // Choices: 4 buckets including the truth.
    const distractors = shuffle(rng, BUCKETS.filter((b) => b !== truth)).slice(0, 3);
    const choices = shuffle(rng, [truth, ...distractors]);
    return {
      id,
      prompt: { pot: scen.pot, bet: scen.bet, required: req, bucket: pct(truth) },
      choices,
    };
  }

  function check(q: POQuestion, answer: POAnswer): Result {
    const truth = nearestBucket(q.prompt.required);
    const correct = answer === truth;
    sessionAttempts++;
    if (correct) sessionCorrect++;
    storage.recordAttempt("pot-odds", q.id, correct);
    const ratio = potOddsString(q.prompt.bet, q.prompt.pot);
    const explanation = `Pot ${q.prompt.pot}, bet ${q.prompt.bet} → pot odds ${ratio}. Required equity = bet / (pot + 2×bet) = ${q.prompt.bet} / ${q.prompt.pot + 2 * q.prompt.bet} ≈ ${(q.prompt.required * 100).toFixed(1)}%.`;
    return {
      correct,
      explanation,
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

  function keyboardMap(q: POQuestion): Record<string, POAnswer> {
    const m: Record<string, POAnswer> = {};
    q.choices.forEach((c, i) => {
      m[String(i + 1)] = c;
    });
    return m;
  }

  return {
    id: "pot-odds",
    title: "Pot Odds",
    start,
    next,
    check,
    end,
    serialize: () => null,
    hydrate: () => {},
    keyboardMap,
  };
}

export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}

export function renderPotOddsQuestion(q: POQuestion): string {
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
    <div class="mb-5 text-center">
      <div class="text-sm text-stone-300 mb-3">River. Villain bets into you.</div>
      <div class="inline-flex items-center gap-4 bg-stone-800/60 rounded-xl px-5 py-4 border border-stone-700">
        <div>
          <div class="text-[10px] uppercase tracking-wider text-stone-400">Pot</div>
          <div class="text-2xl font-mono">${q.prompt.pot}</div>
        </div>
        <div class="text-stone-500 text-2xl">→</div>
        <div>
          <div class="text-[10px] uppercase tracking-wider text-stone-400">Villain bets</div>
          <div class="text-2xl font-mono text-red-300">${q.prompt.bet}</div>
        </div>
      </div>
      <div class="text-sm text-stone-300 mt-4">What equity do you need to call?</div>
    </div>
    <div class="grid grid-cols-2 gap-2">
      ${buttons}
    </div>
  `;
}
