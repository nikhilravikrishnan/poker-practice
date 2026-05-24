import type { Result } from "../types";

export type FeedbackOpts = {
  yourAnswer: string;
  result: Result;
  onAdvance: () => void;
};

export function feedbackHtml(opts: FeedbackOpts): string {
  const { yourAnswer, result } = opts;
  const correct = result.correct;
  const badge = correct
    ? `<span class="px-2 py-1 rounded bg-emerald-600 text-white text-xs font-bold tracking-wide">CORRECT</span>`
    : `<span class="px-2 py-1 rounded bg-red-600 text-white text-xs font-bold tracking-wide">WRONG</span>`;
  return `
    <div class="fade-in" data-feedback="1">
      <div class="flex items-center gap-3 mb-2">${badge}<div class="text-sm text-stone-300">Press <kbd>Enter</kbd> or tap to continue</div></div>
      <div class="text-sm text-stone-300">Your answer:</div>
      <div class="font-semibold mb-2">${escapeHtml(yourAnswer)}</div>
      ${
        !correct
          ? `<div class="text-sm text-stone-300">Correct answer:</div>
             <div class="font-semibold mb-2 text-emerald-300">${escapeHtml(String(result.canonical))}</div>`
          : ""
      }
      <div class="text-sm text-stone-300">Why:</div>
      <div class="mb-2">${escapeHtml(result.explanation)}</div>
      ${result.chartRef ? `<div class="text-xs text-stone-400 italic">${escapeHtml(result.chartRef)}</div>` : ""}
      <button class="mt-4 w-full tap-target rounded bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white font-semibold py-3" data-action="advance">Next</button>
    </div>
  `;
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
