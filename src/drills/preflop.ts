import type { Drill, Question, Result, SessionSummary, Position, Card, Rank, Suit } from "../types";
import { mulberry32, freshSeed, pick, shuffle } from "../util/rng";
import type { StorageBackend } from "../storage/storage";
import { pickNext } from "../util/scheduler";
import { PREFLOP_POSITIONS, gradeAnswer, explainCell, getCell, type Action } from "../poker/ranges.data";
import { handToHtml } from "../ui/cards";

type PFPrompt = {
  hand: string; // "AKs", "QJo", "TT"
  position: Position;
  cards: Card[];
};

type PFAnswer = Action; // 'R' | 'F' (we drop 'C' for opens)
type PFQuestion = Question<PFPrompt, PFAnswer>;

const SUITS: Suit[] = ["s", "h", "d", "c"];
const RANK_TO_REAL: Record<string, Rank> = {
  A: "A",
  K: "K",
  Q: "Q",
  J: "J",
  T: "T",
  "9": "9",
  "8": "8",
  "7": "7",
  "6": "6",
  "5": "5",
  "4": "4",
  "3": "3",
  "2": "2",
};

function handToCards(rng: () => number, hand: string): Card[] {
  const r1 = RANK_TO_REAL[hand[0]!]!;
  const r2 = RANK_TO_REAL[hand[1]!]!;
  if (r1 === r2) {
    const [s1, s2] = shuffle(rng, SUITS).slice(0, 2) as [Suit, Suit];
    return [{ rank: r1, suit: s1 }, { rank: r2, suit: s2 }];
  }
  const suited = hand.length === 3 && hand[2] === "s";
  if (suited) {
    const s = pick(rng, SUITS);
    return [{ rank: r1, suit: s }, { rank: r2, suit: s }];
  }
  const [s1, s2] = shuffle(rng, SUITS).slice(0, 2) as [Suit, Suit];
  return [{ rank: r1, suit: s1 }, { rank: r2, suit: s2 }];
}

function allHands(): string[] {
  const ranks = ["A", "K", "Q", "J", "T", "9", "8", "7", "6", "5", "4", "3", "2"];
  const out: string[] = [];
  for (let i = 0; i < 13; i++) {
    for (let j = 0; j < 13; j++) {
      if (i === j) out.push(`${ranks[i]}${ranks[i]}`);
      else if (i < j) out.push(`${ranks[i]}${ranks[j]}s`);
      else out.push(`${ranks[j]}${ranks[i]}o`);
    }
  }
  // dedupe (we generate AKs and KAo would be dupes if logic flips; the loop above is fine but be defensive)
  return Array.from(new Set(out));
}

const HANDS = allHands();

export function createPreflopDrill(storage: StorageBackend): Drill {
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

  function next(): PFQuestion {
    const stats = storage.read("preflop").itemStats;
    // Item space = all (hand, position) pairs
    const items: { hand: string; position: Position }[] = [];
    for (const p of PREFLOP_POSITIONS) {
      for (const h of HANDS) items.push({ hand: h, position: p });
    }
    const chosen = pickNext(rng, {
      items,
      itemId: (it) => `${it.position}:${it.hand}:${storage.getLevel()}`,
      stats,
      nowMs: Date.now(),
      lastItemId,
    });
    const cards = handToCards(rng, chosen.hand);
    const id = `${chosen.position}:${chosen.hand}:${storage.getLevel()}`;
    lastItemId = id;
    return {
      id,
      prompt: { hand: chosen.hand, position: chosen.position, cards },
      choices: ["R", "F"],
    };
  }

  function check(q: PFQuestion, answer: PFAnswer): Result {
    const level = storage.getLevel();
    const grade = gradeAnswer(level, q.prompt.position, q.prompt.hand, answer);
    sessionAttempts++;
    if (grade.correct) sessionCorrect++;
    storage.recordAttempt("preflop", q.id, grade.correct);
    const cell = getCell(level, q.prompt.position, q.prompt.hand);
    const expl = explainCell(q.prompt.position, q.prompt.hand, cell);
    const mixedSuffix = grade.mixedNote ? ` (${grade.mixedNote})` : "";
    return {
      correct: grade.correct,
      explanation: `${expl}${mixedSuffix}`,
      canonical: actionLabel(grade.canonical),
      chartRef: `${q.prompt.position} open · ${level}`,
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

  function keyboardMap(_q: PFQuestion): Record<string, PFAnswer> {
    return { "1": "R", "2": "F", r: "R", R: "R", f: "F", F: "F" };
  }

  return {
    id: "preflop",
    title: "Preflop Ranges",
    start,
    next,
    check,
    end,
    serialize: () => null,
    hydrate: () => {},
    keyboardMap,
  };
}

export function actionLabel(a: Action): string {
  switch (a) {
    case "R":
      return "Raise (open)";
    case "C":
      return "Call";
    case "F":
      return "Fold";
  }
}

export function renderPreflopQuestion(q: PFQuestion, level: "L1" | "L2"): string {
  const cards = handToHtml(q.prompt.cards, { width: 72, height: 100, gap: 8 });
  const positionLabel: Record<Position, string> = {
    UTG: "Under the Gun",
    MP: "Middle Position (HJ)",
    CO: "Cutoff",
    BTN: "Button",
    SB: "Small Blind",
    BB: "Big Blind",
  };
  return `
    <div class="mb-5 text-center">
      <div class="text-sm text-stone-300 mb-1">You're in <span class="font-semibold text-emerald-300">${positionLabel[q.prompt.position]}</span> (${q.prompt.position}).</div>
      <div class="text-xs text-stone-400 mb-3">Action folds to you. 6-max, 100bb. ${level === "L2" ? "Level 2 (GTO mixed)" : "Level 1 (simplified)"}.</div>
      ${cards}
      <div class="text-xl font-mono font-bold mt-3 text-white">${q.prompt.hand}</div>
    </div>
    <div class="grid grid-cols-2 gap-3">
      <button class="tap-target rounded-lg bg-emerald-700 hover:bg-emerald-600 active:bg-emerald-800 px-4 py-4 text-center font-semibold text-lg text-white" data-answer="R">
        <span class="inline-block w-6 h-6 mr-2 rounded bg-emerald-900 text-center text-xs leading-6 align-middle">R</span>
        Raise
      </button>
      <button class="tap-target rounded-lg bg-stone-700 hover:bg-stone-600 active:bg-stone-800 px-4 py-4 text-center font-semibold text-lg text-white" data-answer="F">
        <span class="inline-block w-6 h-6 mr-2 rounded bg-stone-900 text-center text-xs leading-6 align-middle">F</span>
        Fold
      </button>
    </div>
  `;
}
