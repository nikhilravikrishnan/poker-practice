import type { Card, Suit } from "../types";
import { RANK_NAMES, SUIT_NAMES, suitColor } from "../poker/cards";

const SUIT_GLYPH: Record<Suit, string> = {
  s: "♠",
  h: "♥",
  d: "♦",
  c: "♣",
};

/**
 * Render a single playing card as an inline SVG string.
 * Sizes default to the mobile minimum (80×112). Override via `size`.
 * Aria-label provides accessible naming ("Ace of spades").
 */
export function cardSvg(card: Card, opts: { width?: number; height?: number } = {}): string {
  const w = opts.width ?? 80;
  const h = opts.height ?? 112;
  const color = suitColor(card.suit) === "red" ? "#dc2626" : "#111827";
  const rank = RANK_NAMES[card.rank];
  const glyph = SUIT_GLYPH[card.suit];
  const ariaLabel = `${rank} of ${SUIT_NAMES[card.suit]}`;
  const cornerFontSize = Math.round(w * 0.32);
  const centerFontSize = Math.round(w * 0.55);
  return `
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 ${w} ${h}"
      width="${w}"
      height="${h}"
      role="img"
      aria-label="${ariaLabel}"
      style="display:inline-block;flex-shrink:0;"
    >
      <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${Math.round(w * 0.1)}" ry="${Math.round(w * 0.1)}" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5" />
      <g fill="${color}" font-family="ui-sans-serif, system-ui, sans-serif" font-weight="700">
        <text x="${Math.round(w * 0.12)}" y="${Math.round(h * 0.27)}" font-size="${cornerFontSize}" text-anchor="start">${rank}</text>
        <text x="${Math.round(w * 0.12)}" y="${Math.round(h * 0.4)}" font-size="${Math.round(cornerFontSize * 0.7)}" text-anchor="start">${glyph}</text>
        <text x="${Math.round(w * 0.5)}" y="${Math.round(h * 0.68)}" font-size="${centerFontSize}" text-anchor="middle">${glyph}</text>
        <text x="${w - Math.round(w * 0.12)}" y="${h - Math.round(h * 0.1)}" font-size="${cornerFontSize}" text-anchor="end" transform="rotate(180 ${w - Math.round(w * 0.12)} ${h - Math.round(h * 0.1)})">${rank}</text>
      </g>
    </svg>
  `;
}

export function cardBackSvg(opts: { width?: number; height?: number } = {}): string {
  const w = opts.width ?? 80;
  const h = opts.height ?? 112;
  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="Face-down card">
      <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="${Math.round(w * 0.1)}" ry="${Math.round(w * 0.1)}" fill="#0b3d2e" stroke="#cbd5e1" stroke-width="1.5" />
      <rect x="${Math.round(w * 0.14)}" y="${Math.round(h * 0.1)}" width="${Math.round(w * 0.72)}" height="${Math.round(h * 0.8)}" rx="${Math.round(w * 0.06)}" ry="${Math.round(w * 0.06)}" fill="none" stroke="#166548" stroke-width="3" stroke-dasharray="4 3" />
    </svg>
  `;
}

export function handToHtml(cards: Card[], opts: { width?: number; height?: number; gap?: number } = {}): string {
  const gap = opts.gap ?? 6;
  return `<div style="display:flex;gap:${gap}px;flex-wrap:wrap;justify-content:center;">${cards.map((c) => cardSvg(c, opts)).join("")}</div>`;
}
