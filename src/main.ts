import type { Drill, Question, Result } from "./types";
import { createStorage } from "./storage/storage";
import { startRouter, parseHash, navigate, type Route } from "./router";
import { pageShell, homeHtml, drillFrame, headerHtml } from "./ui/shell";
import { feedbackHtml } from "./ui/feedback";
import { setKeyboardHandler } from "./ui/keyboard";
import { createHandRankingDrill, renderHandRankingQuestion } from "./drills/hand-ranking";
import { createPotOddsDrill, renderPotOddsQuestion } from "./drills/pot-odds";
import { createOutsDrill, renderOutsQuestion } from "./drills/outs";
import { createPreflopDrill, renderPreflopQuestion } from "./drills/preflop";
import { rangesPageHtml, rangeHeatmapHtml } from "./ui/heatmap";
import { settingsHtml } from "./pages/settings";
import { PREFLOP_POSITIONS } from "./poker/ranges.data";
import type { Position, DrillId } from "./types";

const storage = createStorage();
const app = document.getElementById("app");
if (!app) throw new Error("missing #app");

// Storage error banner
const banner = document.createElement("div");
banner.className = "hidden fixed top-0 inset-x-0 z-50 px-4 py-2 text-sm text-center font-semibold bg-red-700 text-white";
document.body.prepend(banner);
storage.onError((e, detail) => {
  banner.classList.remove("hidden");
  if (e === "disabled")
    banner.textContent = "Progress not saving — localStorage is disabled in this browser.";
  else if (e === "quota") banner.textContent = "Browser storage full — progress not saving.";
  else if (e === "corrupted")
    banner.textContent = "Saved progress was corrupted and reset. A backup was kept in storage.";
  else banner.textContent = `Storage problem${detail ? `: ${detail}` : ""}.`;
});

storage.onExternalChange(() => {
  // Re-render current route on multi-tab changes.
  render(parseHash(window.location.hash));
});

// Drill instances
const drills: Record<DrillId, Drill> = {
  "hand-ranking": createHandRankingDrill(storage),
  "pot-odds": createPotOddsDrill(storage),
  outs: createOutsDrill(storage),
  preflop: createPreflopDrill(storage),
};

type ActiveDrillState = {
  drillId: DrillId;
  drill: Drill;
  current: Question;
  feedbackVisible: boolean;
  pendingAnswer: unknown;
};

let active: ActiveDrillState | null = null;

function renderDrill(drillId: DrillId): void {
  const drill = drills[drillId];
  if (!active || active.drillId !== drillId) {
    drill.start();
    storage.setLastDrill(drillId);
    active = {
      drillId,
      drill,
      current: drill.next(),
      feedbackVisible: false,
      pendingAnswer: null,
    };
  }
  const progress = storage.read(drillId);
  const itemStats = progress.itemStats[active.current.id];
  const seenChip =
    itemStats && itemStats.attempts >= 2 && itemStats.attempts - itemStats.correct >= 1
      ? `<div class="mb-2 inline-flex items-center gap-2 text-[11px] px-2 py-1 rounded bg-amber-700/30 text-amber-200 border border-amber-500/40">seen ${itemStats.attempts}× · missed ${itemStats.attempts - itemStats.correct}× — back for review</div>`
      : "";
  const masteredChip =
    itemStats && itemStats.streak >= 5
      ? `<div class="mb-2 inline-flex items-center gap-2 text-[11px] px-2 py-1 rounded bg-emerald-700/30 text-emerald-200 border border-emerald-500/40">mastered ✓ · ${itemStats.streak} streak</div>`
      : "";

  let body = "";
  if (drillId === "hand-ranking") body = renderHandRankingQuestion(active.current as never);
  else if (drillId === "pot-odds") body = renderPotOddsQuestion(active.current as never);
  else if (drillId === "outs") body = renderOutsQuestion(active.current as never);
  else if (drillId === "preflop") body = renderPreflopQuestion(active.current as never, storage.getLevel());

  const streak = itemStats?.streak ?? 0;
  app!.innerHTML = pageShell(
    drillId,
    drill.title,
    drillFrame({
      drillTitle: drill.title,
      progress: { attempts: progress.attempts, correct: progress.correct },
      streak,
      questionHtml: `${seenChip}${masteredChip}${body}`,
    }),
  );

  // Wire up answer buttons
  const zone = document.getElementById("question-zone");
  zone?.querySelectorAll<HTMLButtonElement>("button[data-answer]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const raw = btn.dataset.answer!;
      const parsed = parseAnswer(drillId, raw);
      submit(parsed);
    });
  });

  // Keyboard
  const km = drill.keyboardMap(active.current);
  setKeyboardHandler((ev) => {
    if (ev.key === "Escape") {
      navigate("home");
      return;
    }
    if (active?.feedbackVisible) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        advance();
      }
      return;
    }
    const key = ev.key;
    if (km[key] !== undefined) {
      ev.preventDefault();
      submit(km[key]);
    } else if (km[key.toLowerCase()] !== undefined) {
      ev.preventDefault();
      submit(km[key.toLowerCase()]);
    }
  });
}

function parseAnswer(drillId: DrillId, raw: string): unknown {
  if (drillId === "pot-odds" || drillId === "outs") return Number(raw);
  return raw;
}

function submit(answer: unknown): void {
  if (!active || active.feedbackVisible) return;
  active.pendingAnswer = answer;
  const result = active.drill.check(active.current, answer);
  active.feedbackVisible = true;
  const yourAnswerStr = formatAnswer(active.drillId, answer);
  const zone = document.getElementById("question-zone");
  if (zone) {
    zone.innerHTML = feedbackHtml({
      yourAnswer: yourAnswerStr,
      result,
      onAdvance: advance,
    });
    zone.querySelector<HTMLButtonElement>("button[data-action='advance']")?.addEventListener("click", advance);
  }
  // Update progress header in-place by re-rendering the drill frame (cheap)
  // We avoid full re-render to preserve focus etc.
  const progress = storage.read(active.drillId);
  document.title = active.drill.title;
  // Update the score chip in the header
  const headerScore = document.querySelector("[data-progress-chip]");
  if (headerScore) {
    headerScore.textContent = `${progress.correct}/${progress.attempts}`;
  }
}

function formatAnswer(drillId: DrillId, ans: unknown): string {
  if (drillId === "preflop") {
    if (ans === "R") return "Raise";
    if (ans === "C") return "Call";
    if (ans === "F") return "Fold";
  }
  if (drillId === "pot-odds" || drillId === "outs") {
    return `${Math.round(Number(ans) * 100)}%`;
  }
  if (drillId === "hand-ranking") {
    return String(ans).replace(/-/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
  }
  return String(ans);
}

function advance(): void {
  if (!active) return;
  active.current = active.drill.next();
  active.feedbackVisible = false;
  active.pendingAnswer = null;
  renderDrill(active.drillId);
}

function renderHome(): void {
  setKeyboardHandler((ev) => {
    if (ev.key >= "1" && ev.key <= "5") {
      const map: Record<string, Route> = {
        "1": "hand-ranking",
        "2": "pot-odds",
        "3": "outs",
        "4": "preflop",
        "5": "ranges",
      };
      const r = map[ev.key];
      if (r) navigate(r);
    }
  });
  app!.innerHTML = pageShell("home", "Home", homeHtml(storage));
}

let currentHeatmapPosition: Position = "BTN";

function renderRanges(): void {
  setKeyboardHandler((ev) => {
    if (ev.key === "Escape") navigate("home");
  });
  app!.innerHTML = pageShell("ranges", "My Ranges", rangesPageHtml(storage, currentHeatmapPosition));
  // Wire tabs
  document.getElementById("position-tabs")?.querySelectorAll<HTMLButtonElement>("button[data-position]")
    .forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = btn.dataset.position as Position;
        if (!(PREFLOP_POSITIONS as readonly string[]).includes(p)) return;
        currentHeatmapPosition = p;
        const zone = document.getElementById("heatmap-zone");
        if (zone) zone.innerHTML = rangeHeatmapHtml(storage, p);
        // Re-render to update active state on tabs
        document
          .getElementById("position-tabs")
          ?.querySelectorAll<HTMLButtonElement>("button[data-position]")
          .forEach((b) => {
            const isActive = b.dataset.position === p;
            b.className = `tap-target px-3 py-2 rounded text-sm font-semibold border ${
              isActive
                ? "bg-emerald-700 text-white border-emerald-500"
                : "bg-stone-800 text-stone-300 border-stone-700"
            }`;
          });
      });
    });
}

function renderSettings(): void {
  setKeyboardHandler((ev) => {
    if (ev.key === "Escape") navigate("home");
  });
  app!.innerHTML = pageShell("settings", "Settings", settingsHtml(storage));
  const root = app!;
  root.querySelector<HTMLButtonElement>("button[data-action='level-l1']")?.addEventListener("click", () => {
    storage.setLevel("L1");
    renderSettings();
  });
  root.querySelector<HTMLButtonElement>("button[data-action='level-l2']")?.addEventListener("click", (ev) => {
    if ((ev.currentTarget as HTMLButtonElement).hasAttribute("disabled")) return;
    storage.setLevel("L2");
    renderSettings();
  });
  root.querySelector<HTMLButtonElement>("button[data-action='export']")?.addEventListener("click", () => {
    const data = {
      version: 1,
      exportedAt: new Date().toISOString(),
      progress: storage.exportAll(),
      level: storage.getLevel(),
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `poker-practice-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  });
  root.querySelector<HTMLButtonElement>("button[data-action='import']")?.addEventListener("click", () => {
    root.querySelector<HTMLInputElement>("#import-file")?.click();
  });
  root.querySelector<HTMLInputElement>("#import-file")?.addEventListener("change", async (ev) => {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed && parsed.progress) {
        storage.importAll(parsed.progress);
        if (parsed.level === "L1" || parsed.level === "L2") storage.setLevel(parsed.level);
        renderSettings();
        alert("Imported.");
      } else {
        alert("File does not look like a poker-practice export.");
      }
    } catch (e) {
      alert(`Import failed: ${String(e)}`);
    }
  });
  root.querySelector<HTMLButtonElement>("button[data-action='reset']")?.addEventListener("click", () => {
    if (confirm("Reset all progress? This cannot be undone unless you exported.")) {
      storage.clearAll();
      renderSettings();
    }
  });
}

function render(route: Route): void {
  active = null; // Reset drill state on navigation
  if (route === "home") renderHome();
  else if (route === "ranges") renderRanges();
  else if (route === "settings") renderSettings();
  else renderDrill(route);
}

startRouter({ onRoute: render });
