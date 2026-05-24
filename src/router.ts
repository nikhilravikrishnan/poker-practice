import type { DrillId } from "./types";

export type Route = DrillId | "home" | "ranges" | "settings";

export const ROUTES: Route[] = [
  "home",
  "preflop",
  "pot-odds",
  "outs",
  "hand-ranking",
  "ranges",
  "settings",
];

const TITLES: Record<Route, string> = {
  home: "Poker Practice",
  preflop: "Preflop Ranges — Poker Practice",
  "pot-odds": "Pot Odds — Poker Practice",
  outs: "Outs & Equity — Poker Practice",
  "hand-ranking": "Hand Ranking — Poker Practice",
  ranges: "My Ranges — Poker Practice",
  settings: "Settings — Poker Practice",
};

export function parseHash(hash: string): Route {
  const cleaned = hash.replace(/^#\/?/, "").split("?")[0]!.trim();
  if (cleaned === "") return "home";
  if ((ROUTES as readonly string[]).includes(cleaned)) return cleaned as Route;
  return "home";
}

export function navigate(route: Route): void {
  if (typeof window === "undefined") return;
  const target = `#${route}`;
  if (window.location.hash === target) {
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  } else {
    window.location.hash = target;
  }
}

export type RouterOpts = {
  onRoute: (r: Route) => void;
};

export function startRouter(opts: RouterOpts): void {
  const handle = () => {
    const r = parseHash(window.location.hash);
    document.title = TITLES[r];
    opts.onRoute(r);
  };
  window.addEventListener("hashchange", handle);
  handle();
}
