import type { Position } from "../types";
import { GRID_RANKS, coordToHand, getChart, PREFLOP_POSITIONS } from "../poker/ranges.data";
import type { StorageBackend } from "../storage/storage";
import { escapeHtml } from "./feedback";

/** Color a cell by accuracy on it (0 = red, 1 = green). 'never seen' = neutral. */
function accColor(acc: number | null): string {
  if (acc === null) return "rgba(120,113,108,0.25)"; // stone-500/25
  // Red (0) → yellow (0.5) → green (1)
  const r = Math.round(255 * (1 - acc));
  const g = Math.round(180 * acc + 60 * (1 - acc));
  const b = 64;
  return `rgba(${r},${g},${b},0.85)`;
}

export function rangeHeatmapHtml(storage: StorageBackend, position: Position): string {
  const level = storage.getLevel();
  const chart = getChart(level, position);
  const stats = storage.read("preflop").itemStats;
  const rows: string[] = [];
  for (let r = 0; r < 13; r++) {
    const cells: string[] = [];
    for (let c = 0; c < 13; c++) {
      const hand = coordToHand(r, c);
      const itemId = `${position}:${hand}:${level}`;
      const s = stats[itemId];
      const acc = s && s.attempts > 0 ? s.correct / s.attempts : null;
      const cell = chart[r]![c]!;
      const cellAction = typeof cell === "string" ? cell : "M";
      const actionColor =
        cellAction === "R"
          ? "border-emerald-500"
          : cellAction === "M"
            ? "border-amber-400"
            : "border-stone-700";
      const bg = accColor(acc);
      cells.push(`
        <td class="p-0">
          <div title="${hand}: ${cellAction}${acc !== null ? ` · ${Math.round(acc * 100)}% over ${s!.attempts}` : " · new"}"
               class="aspect-square w-full flex items-center justify-center text-[10px] font-mono border ${actionColor} rounded"
               style="background:${bg};">
            ${escapeHtml(hand)}
          </div>
        </td>
      `);
    }
    rows.push(`<tr>${cells.join("")}</tr>`);
  }
  return `
    <div class="overflow-x-auto">
      <table class="w-full table-fixed border-separate" style="border-spacing:2px;">
        <tbody>${rows.join("")}</tbody>
      </table>
    </div>
    <div class="mt-3 text-xs text-stone-400 flex items-center gap-4 flex-wrap">
      <span><span class="inline-block w-3 h-3 align-middle border border-emerald-500 rounded"></span> Raise</span>
      <span><span class="inline-block w-3 h-3 align-middle border border-stone-700 rounded"></span> Fold</span>
      ${level === "L2" ? `<span><span class="inline-block w-3 h-3 align-middle border border-amber-400 rounded"></span> Mixed</span>` : ""}
      <span class="ml-auto">Cell color = your accuracy (red→green)</span>
    </div>
  `;
}

export function rangesPageHtml(storage: StorageBackend, active: Position): string {
  const tabs = PREFLOP_POSITIONS.map((p) => {
    const isActive = p === active;
    return `<button data-position="${p}" class="tap-target px-3 py-2 rounded text-sm font-semibold border ${isActive ? "bg-emerald-700 text-white border-emerald-500" : "bg-stone-800 text-stone-300 border-stone-700"}">${p}</button>`;
  }).join("");
  return `
    <div class="mb-3 text-sm text-stone-300">Hand matrix colored by your accuracy on preflop opens from this position.</div>
    <div class="mb-4 flex gap-2 flex-wrap" id="position-tabs">${tabs}</div>
    <div id="heatmap-zone">${rangeHeatmapHtml(storage, active)}</div>
  `;
}
