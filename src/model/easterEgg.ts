/** A little surprise, as in JuraCAD: press About JuraCD in Settings 5 times within 5 seconds. */
export const EGG_TAPS = 5;
export const EGG_WINDOW_MS = 5000;

/** Add a tap (at `now`, ms) to the recent ones; says whether that's enough of them. */
export function eggTap(recent: number[], now: number): { recent: number[]; found: boolean } {
  const kept = [...recent.filter((t) => now - t < EGG_WINDOW_MS), now];
  return kept.length >= EGG_TAPS ? { recent: [], found: true } : { recent: kept, found: false };
}
