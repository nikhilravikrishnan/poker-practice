type Handler = (ev: KeyboardEvent) => void;

let activeHandler: Handler | null = null;

function rootHandler(ev: KeyboardEvent) {
  // Ignore if typing in an input
  const target = ev.target as HTMLElement | null;
  if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
  activeHandler?.(ev);
}

if (typeof window !== "undefined") {
  window.addEventListener("keydown", rootHandler);
}

export function setKeyboardHandler(h: Handler | null): void {
  activeHandler = h;
}
