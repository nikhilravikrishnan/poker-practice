import type { DrillId } from "../types";
import type { Route } from "../router";
import type { StorageBackend } from "../storage/storage";
import { escapeHtml } from "./feedback";

type DrillMeta = { id: DrillId; route: Route; title: string; emoji: string; tagline: string };

const DRILLS: DrillMeta[] = [
  { id: "hand-ranking", route: "hand-ranking", title: "Hand Ranking", emoji: "🃏", tagline: "Name the made hand" },
  { id: "pot-odds", route: "pot-odds", title: "Pot Odds", emoji: "🧮", tagline: "Required equity for the call" },
  { id: "outs", route: "outs", title: "Outs & Equity", emoji: "🎯", tagline: "Rule of 2 and 4" },
  { id: "preflop", route: "preflop", title: "Preflop Ranges", emoji: "♠", tagline: "Open / call / fold by position" },
];

function navHtml(active: Route): string {
  const item = (route: Route, label: string, glyph: string) => {
    const isActive = active === route;
    return `
      <a href="#${route}"
         class="flex-1 flex flex-col items-center justify-center tap-target py-2 text-xs font-medium ${
           isActive ? "text-emerald-300" : "text-stone-400"
         }"
         data-route="${route}">
        <span class="text-lg leading-none">${glyph}</span>
        <span class="mt-0.5">${label}</span>
      </a>
    `;
  };
  return `
    <nav class="fixed bottom-0 inset-x-0 z-30 border-t border-stone-700 bg-stone-900/95 backdrop-blur" aria-label="Primary">
      <div class="flex max-w-2xl mx-auto" style="padding-bottom:env(safe-area-inset-bottom);">
        ${item("home", "Home", "⌂")}
        ${item("hand-ranking", "Hands", "🃏")}
        ${item("pot-odds", "Odds", "🧮")}
        ${item("outs", "Outs", "🎯")}
        ${item("preflop", "Preflop", "♠")}
        ${item("ranges", "My Ranges", "▦")}
      </div>
    </nav>
  `;
}

export function headerHtml(title: string): string {
  return `
    <header class="sticky top-0 z-20 px-4 py-3 border-b border-stone-700 bg-stone-900/80 backdrop-blur flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="text-emerald-400 font-bold tracking-tight">Poker Practice</span>
      </div>
      <div class="text-sm text-stone-400">${escapeHtml(title)}</div>
      <a href="#settings" class="text-stone-300 hover:text-white text-lg tap-target inline-flex items-center justify-center" aria-label="Settings">⚙</a>
    </header>
  `;
}

export function pageShell(active: Route, headerTitle: string, body: string): string {
  return `
    <div class="min-h-screen flex flex-col" style="padding-bottom:84px;">
      ${headerHtml(headerTitle)}
      <main class="flex-1 px-4 py-4 max-w-2xl w-full mx-auto">
        ${body}
      </main>
      ${navHtml(active)}
    </div>
  `;
}

export function homeHtml(storage: StorageBackend): string {
  const last = storage.getLastDrill();
  const lastMeta = last ? DRILLS.find((d) => d.id === last) : null;
  const level = storage.getLevel();

  // Eligibility: 90% accuracy over last 200 preflop attempts on L1
  const preflopProgress = storage.read("preflop");
  const accuracy =
    preflopProgress.attempts > 0 ? preflopProgress.correct / preflopProgress.attempts : 0;
  const l2Eligible = preflopProgress.attempts >= 200 && accuracy >= 0.9 && level === "L1";

  const resumeCard = lastMeta
    ? `
      <a href="#${lastMeta.route}" class="block rounded-2xl bg-emerald-700/40 hover:bg-emerald-700/60 active:bg-emerald-700/80 border border-emerald-500/40 p-5 mb-6 transition" data-action="resume">
        <div class="text-xs text-emerald-200 uppercase tracking-wider mb-1">Continue</div>
        <div class="text-2xl font-bold text-white">${lastMeta.emoji} ${escapeHtml(lastMeta.title)}</div>
        <div class="text-sm text-emerald-100 mt-1">${escapeHtml(lastMeta.tagline)}</div>
      </a>
    `
    : `
      <div class="rounded-2xl bg-stone-800/60 border border-stone-700 p-5 mb-6">
        <div class="text-lg font-semibold mb-1">Welcome.</div>
        <div class="text-sm text-stone-300">Pick any drill below to start. Your progress saves locally as you play.</div>
      </div>
    `;

  const drillCards = DRILLS.map((d) => {
    const stats = storage.read(d.id);
    const acc = stats.attempts > 0 ? Math.round((stats.correct / stats.attempts) * 100) : null;
    return `
      <a href="#${d.route}" class="block rounded-xl bg-stone-800/60 hover:bg-stone-700/70 active:bg-stone-700 border border-stone-700 p-4 transition" data-route="${d.route}">
        <div class="flex items-center gap-3">
          <span class="text-2xl">${d.emoji}</span>
          <div class="flex-1 min-w-0">
            <div class="font-semibold text-white truncate">${escapeHtml(d.title)}</div>
            <div class="text-xs text-stone-400 truncate">${escapeHtml(d.tagline)}</div>
          </div>
          <div class="text-right">
            ${acc !== null ? `<div class="text-sm text-emerald-300 font-mono">${acc}%</div>` : `<div class="text-xs text-stone-500">new</div>`}
            <div class="text-[10px] text-stone-500">${stats.attempts} reps</div>
          </div>
        </div>
      </a>
    `;
  }).join("");

  const levelBadge =
    level === "L2"
      ? `<span class="text-xs px-2 py-0.5 rounded-full bg-amber-600/30 text-amber-200 border border-amber-500/40">Preflop: Level 2 (GTO mixed)</span>`
      : l2Eligible
        ? `<a href="#settings" class="text-xs px-2 py-0.5 rounded-full bg-emerald-500/30 text-emerald-200 border border-emerald-500/40 hover:bg-emerald-500/40">Level 2 unlocked · upgrade in settings →</a>`
        : `<span class="text-xs px-2 py-0.5 rounded-full bg-stone-700/60 text-stone-300 border border-stone-600">Preflop: Level 1 (simplified)</span>`;

  return `
    <div class="mb-4 flex items-center gap-2 flex-wrap">${levelBadge}</div>
    ${resumeCard}
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
      ${drillCards}
    </div>
    <div class="mt-6 text-xs text-stone-500">
      Tip: in any drill, use <kbd>1</kbd>–<kbd>4</kbd> for answers, <kbd>Enter</kbd> to advance, and <kbd>Esc</kbd> to return home.
    </div>
  `;
}

export type DrillFrameOpts = {
  drillTitle: string;
  progress: { attempts: number; correct: number };
  streak: number;
  questionHtml: string;
};

export function drillFrame(opts: DrillFrameOpts): string {
  const acc = opts.progress.attempts > 0 ? Math.round((opts.progress.correct / opts.progress.attempts) * 100) : null;
  return `
    <div class="mb-4 flex items-center justify-between text-sm text-stone-300">
      <div class="font-semibold text-emerald-300">${escapeHtml(opts.drillTitle)}</div>
      <div class="flex items-center gap-3 font-mono text-xs">
        <span>${opts.progress.correct}/${opts.progress.attempts}${acc !== null ? ` · ${acc}%` : ""}</span>
        ${opts.streak >= 3 ? `<span class="text-amber-300">🔥 ${opts.streak}</span>` : ""}
      </div>
    </div>
    <div id="question-zone" class="rounded-2xl bg-stone-900/70 border border-stone-700 p-5 fade-in">
      ${opts.questionHtml}
    </div>
  `;
}
