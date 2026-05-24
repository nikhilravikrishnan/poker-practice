import type { StorageBackend } from "../storage/storage";
import { escapeHtml } from "../ui/feedback";

export function settingsHtml(storage: StorageBackend): string {
  const level = storage.getLevel();
  const preflop = storage.read("preflop");
  const accuracy = preflop.attempts > 0 ? preflop.correct / preflop.attempts : 0;
  const eligible = preflop.attempts >= 200 && accuracy >= 0.9;
  const stats = storage.exportAll();
  const totalReps = Object.values(stats).reduce((a, b) => a + b.attempts, 0);

  return `
    <h2 class="text-xl font-bold mb-4">Settings</h2>

    <section class="mb-6">
      <h3 class="font-semibold mb-2">Preflop chart level</h3>
      <p class="text-sm text-stone-300 mb-3">
        Level 1 is a simplified beginner chart (every cell is one action). Level 2 uses real GTO with mixed-strategy cells — either action counts on mixed spots, but your choices are tracked over time.
      </p>
      <div class="text-sm text-stone-400 mb-2">Current: <span class="font-mono">${level}</span></div>
      <div class="text-xs text-stone-400 mb-3">
        Graduate to L2 at 90% accuracy over 200 preflop attempts.
        You: ${preflop.correct}/${preflop.attempts} (${Math.round(accuracy * 100)}%)
      </div>
      <div class="flex gap-2">
        <button data-action="level-l1" class="tap-target rounded px-3 py-2 text-sm font-semibold border ${level === "L1" ? "bg-emerald-700 text-white border-emerald-500" : "bg-stone-800 text-stone-300 border-stone-700"}">Level 1</button>
        <button data-action="level-l2" ${eligible ? "" : "disabled"} class="tap-target rounded px-3 py-2 text-sm font-semibold border ${level === "L2" ? "bg-emerald-700 text-white border-emerald-500" : eligible ? "bg-stone-800 text-stone-300 border-stone-700" : "bg-stone-900 text-stone-600 border-stone-800 cursor-not-allowed"}">Level 2 (GTO)${eligible ? "" : " · locked"}</button>
      </div>
    </section>

    <section class="mb-6">
      <h3 class="font-semibold mb-2">Progress</h3>
      <p class="text-sm text-stone-300 mb-3">Total reps across all drills: <span class="font-mono">${totalReps}</span>.</p>
      <div class="flex gap-2 flex-wrap">
        <button data-action="export" class="tap-target rounded bg-stone-800 hover:bg-stone-700 active:bg-stone-600 border border-stone-700 px-3 py-2 text-sm font-semibold">Export progress as JSON</button>
        <button data-action="import" class="tap-target rounded bg-stone-800 hover:bg-stone-700 active:bg-stone-600 border border-stone-700 px-3 py-2 text-sm font-semibold">Import JSON</button>
        <button data-action="reset" class="tap-target rounded bg-red-700 hover:bg-red-600 active:bg-red-800 border border-red-500 px-3 py-2 text-sm font-semibold text-white">Reset all progress</button>
      </div>
      <input type="file" accept="application/json" id="import-file" class="hidden" />
    </section>

    <section class="mb-6">
      <h3 class="font-semibold mb-2">Keyboard shortcuts</h3>
      <ul class="text-sm text-stone-300 space-y-1">
        <li><kbd>1</kbd>–<kbd>4</kbd>: select an answer</li>
        <li><kbd>Enter</kbd> or <kbd>Space</kbd>: advance after feedback</li>
        <li><kbd>R</kbd> / <kbd>F</kbd>: Raise / Fold in preflop drill</li>
        <li><kbd>Esc</kbd>: return home</li>
      </ul>
    </section>

    <section class="mb-6 text-xs text-stone-500">
      Built for personal practice. No backend, no auth, no telemetry. All progress stays in this browser.
    </section>
  `;
}
