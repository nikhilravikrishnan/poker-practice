import type { Drill, Question, Result, SessionSummary, Card, HandCategory } from "../types";
import { HAND_CATEGORIES } from "../types";
import { evaluate, categoryLabel } from "../poker/evaluator";
import { dealN } from "../poker/cards";
import { mulberry32, freshSeed, pick, shuffle } from "../util/rng";
import { handToHtml } from "../ui/cards";
import { pickNext } from "../util/scheduler";
import type { StorageBackend } from "../storage/storage";

type HRPrompt = {
  cards: Card[];
  variant: 5 | 7;
  trueCategory: HandCategory;
};

type HRQuestion = Question<HRPrompt, HandCategory>;

export function createHandRankingDrill(storage: StorageBackend): Drill {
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

  function generateForCategory(category: HandCategory): { cards: Card[]; variant: 5 | 7 } {
    // Try up to 30 deals; if we can't synthesize the target category, just pick a fresh 7-card draw.
    const variant: 5 | 7 = rng() < 0.5 ? 5 : 7;
    for (let i = 0; i < 30; i++) {
      const cards = dealN(rng, variant);
      const r = evaluate(cards);
      if (r.category === category) return { cards, variant };
    }
    const cards = dealN(rng, variant);
    return { cards, variant };
  }

  function next(): HRQuestion {
    // Item id = the underlying category (so users see hard categories more often)
    const stats = storage.read("hand-ranking").itemStats;
    const targetCategory = pickNext(rng, {
      items: HAND_CATEGORIES.slice(),
      itemId: (c) => c,
      stats,
      nowMs: Date.now(),
      lastItemId,
    });
    const { cards, variant } = generateForCategory(targetCategory);
    const trueCategory = evaluate(cards).category;
    const id = `cat:${trueCategory}`;
    lastItemId = id;
    return {
      id,
      prompt: { cards, variant, trueCategory },
      choices: HAND_CATEGORIES.slice(),
    };
  }

  function check(q: HRQuestion, answer: HandCategory): Result {
    const correct = answer === q.prompt.trueCategory;
    sessionAttempts++;
    if (correct) sessionCorrect++;
    storage.recordAttempt("hand-ranking", q.id, correct);
    const explanation = correct
      ? `Yes — ${categoryLabel(q.prompt.trueCategory)}.`
      : `These ${q.prompt.variant} cards make a ${categoryLabel(q.prompt.trueCategory)}, not a ${categoryLabel(answer)}.`;
    return {
      correct,
      explanation,
      canonical: categoryLabel(q.prompt.trueCategory),
    };
  }

  function end(): SessionSummary {
    return {
      attempts: sessionAttempts,
      correct: sessionCorrect,
      durationMs: Date.now() - sessionStart,
      weakItems: weakest(storage),
    };
  }

  function keyboardMap(q: HRQuestion): Record<string, HandCategory> {
    const map: Record<string, HandCategory> = {};
    const shuffled = shuffle(rng, HAND_CATEGORIES.slice());
    for (let i = 0; i < Math.min(9, shuffled.length); i++) {
      map[String(i + 1)] = shuffled[i]!;
    }
    return map;
  }

  return {
    id: "hand-ranking",
    title: "Hand Ranking",
    start,
    next,
    check,
    end,
    serialize: () => null,
    hydrate: () => {},
    keyboardMap,
  };
}

function weakest(storage: StorageBackend): string[] {
  const stats = storage.read("hand-ranking").itemStats;
  return Object.entries(stats)
    .filter(([, s]) => s.attempts > 0)
    .map(([id, s]) => ({ id, miss: 1 - s.correct / s.attempts }))
    .sort((a, b) => b.miss - a.miss)
    .slice(0, 5)
    .map((x) => x.id);
}

/** Public renderer (used by the drill router). */
export function renderHandRankingQuestion(q: HRQuestion): string {
  const cardsHtml = handToHtml(q.prompt.cards, { width: 64, height: 90, gap: 6 });
  const buttons = q.choices
    .map((c, i) => {
      return `
        <button
          class="tap-target rounded-lg bg-stone-800 hover:bg-stone-700 active:bg-stone-600 border border-stone-700 px-3 py-3 text-left font-medium"
          data-answer="${c}"
        >
          <span class="inline-block w-6 h-6 mr-2 rounded bg-stone-700 text-center text-xs leading-6 text-stone-300">${i + 1}</span>
          ${categoryLabel(c)}
        </button>
      `;
    })
    .join("");
  return `
    <div class="mb-4">
      <div class="text-sm text-stone-300 mb-2">Name the best ${q.prompt.variant}-card hand:</div>
      ${cardsHtml}
    </div>
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
      ${buttons}
    </div>
  `;
}
