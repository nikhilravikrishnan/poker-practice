/**
 * Required equity to call given a bet size into a pot.
 * Returns a fraction (0..1). E.g. pot=100, toCall=50 → 0.25 (need 25%).
 */
export function requiredEquity(toCall: number, pot: number): number {
  if (toCall <= 0) return 0;
  return toCall / (pot + 2 * toCall);
}

/**
 * Rule of 2 (river / one card to come): outs * 2 = approximate equity (%)
 * Rule of 4 (turn → river, two cards to come): outs * 4 = approximate equity (%)
 * With correction for >8 outs to avoid over-counting.
 * Returns a fraction (0..1).
 */
export function equityByOuts(outs: number, street: "turn" | "river"): number {
  if (outs <= 0) return 0;
  if (street === "river") return Math.min(0.95, (outs * 2) / 100);
  // turn → river: use rule of 4 with correction for high outs
  const base = outs * 4;
  const corrected = outs > 8 ? base - (outs - 8) : base;
  return Math.min(0.95, corrected / 100);
}

export function potOddsString(toCall: number, pot: number): string {
  // returns simplified ratio string e.g. "3:1"
  if (toCall <= 0) return "0:1";
  const ratio = pot / toCall;
  // Round to nearest 0.5 for nicer display
  const rounded = Math.round(ratio * 2) / 2;
  return `${rounded}:1`;
}
