/**
 * Head to head: two CDs at a time, a favourite picked, and the order that adds
 * up to. Pure. Each pair is kept once, on whichever of the two albums' ids comes
 * first, with the time it was picked, so picks made on two devices add together.
 */
import type { Album, Library, Outcome } from "./types";

export const TOP = 50;
/** How many goes each CD needs: a couple to see roughly where it belongs, then more for those in with a chance. */
const FIRST_GOES = 2;
const GOES = 6;

const flip = (o: Outcome): Outcome => (o === "won" ? "lost" : o === "lost" ? "won" : o);

/** How `a` got on against `b`, if they've met. */
export function outcome(lib: Library, a: string, b: string): Outcome | undefined {
  const [first, second] = a < b ? [a, b] : [b, a];
  const kept = lib.albums[first]?.duels?.[second]?.[1];
  return kept && (first === a ? kept : flip(kept));
}

/** Note how `a` got on against `b`. */
export function setOutcome(lib: Library, a: string, b: string, result: Outcome, now: number): Library {
  const [first, second] = a < b ? [a, b] : [b, a];
  const album = lib.albums[first];
  if (!album || !lib.albums[second] || a === b) return lib;
  // Later than what it replaces, even if the other device's clock is ahead.
  const at = Math.max(now, (album.duels?.[second]?.[0] ?? 0) + 1);
  const duels = inOrder({ ...album.duels, [second]: [at, first === a ? result : flip(result)] });
  return { ...lib, albums: { ...lib.albums, [first]: { ...album, duels } } };
}

/** Forget every pick. Each is marked undone rather than dropped, so another device doesn't bring it back. */
export function startAgain(lib: Library, now: number): Library {
  const albums = { ...lib.albums };
  for (const a of Object.values(albums)) {
    if (!a.duels) continue;
    albums[a.id] = { ...a, duels: Object.fromEntries(Object.entries(a.duels).map(([id, [at]]) => [id, [Math.max(now, at + 1), "undone"]])) };
  }
  return { ...lib, albums };
}

type Duels = NonNullable<Album["duels"]>;
/** Always written in the same order, so equal ones are the same text. */
const inOrder = (d: Duels): Duels => Object.fromEntries(Object.entries(d).sort(([a], [b]) => (a < b ? -1 : 1)));

/** Two devices' picks as one: the later for each pair. */
export function mergeDuels(a: Duels | undefined, b: Duels | undefined): Duels | undefined {
  if (!a || !b) return a ?? b;
  const out = { ...a };
  for (const [id, y] of Object.entries(b)) {
    const x = out[id];
    if (!x || y[0] > x[0] || (y[0] === x[0] && y[1] > x[1])) out[id] = y;
  }
  return inOrder(out);
}

const OUTCOMES: unknown[] = ["won", "lost", "pass", "undone"];
export function readDuels(raw: unknown): Duels | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const good = Object.entries(raw).filter(([, v]) => Array.isArray(v) && Number.isFinite(v[0]) && OUTCOMES.includes(v[1]));
  return good.length ? inOrder(Object.fromEntries(good.map(([id, v]) => [id, [v[0], v[1]]]))) : undefined;
}

export interface Place {
  id: string;
  goes: number;
  wins: number;
  /** How good it seems: beating a favourite counts for more than beating one that always loses. */
  strength: number;
}

/** Every CD that's owned, the favourite first. Ones that haven't come up yet sit in the middle. */
export function standings(lib: Library): Place[] {
  const places = new Map<string, Place & { met: Place[] }>();
  for (const a of Object.values(lib.albums)) if (a.owned) places.set(a.id, { id: a.id, goes: 0, wins: 0, strength: 1, met: [] });
  for (const a of places.values()) {
    for (const [other, [, result]] of Object.entries(lib.albums[a.id]!.duels ?? {})) {
      const b = places.get(other);
      if (!b || (result !== "won" && result !== "lost")) continue;
      a.met.push(b);
      b.met.push(a);
      a.goes++;
      b.goes++;
      (result === "won" ? a : b).wins++;
    }
  }
  // Bradley and Terry's way of ranking from pairs. Each also has a pretend win and a pretend loss
  // against a middling CD, so one lucky win doesn't put it at the top.
  const all = [...places.values()];
  for (let round = 0; round < 80; round++) {
    for (const p of all) {
      if (!p.goes) continue;
      let sum = 2 / (p.strength + 1);
      for (const o of p.met) sum += 1 / (p.strength + o.strength);
      p.strength = (p.wins + 1) / sum;
    }
  }
  return all
    .map(({ met: _, ...p }) => p)
    .sort((a, b) => b.strength - a.strength || b.goes - a.goes || (a.id < b.id ? -1 : 1));
}

/** The favourites so far, best first: only CDs that have had a go. */
export const topOf = (places: Place[]): Place[] => places.filter((p) => p.goes).slice(0, TOP);

/** How many goes each should have, in the order of `places`. */
function wanted(places: Place[]): number[] {
  const close = Math.min(TOP + 10, Math.ceil(places.length / 2) + 4);
  return places.map((_, i) => Math.min(places.length - 1, i < close ? GOES : FIRST_GOES));
}

/** How far along the order is, 0…1. */
export function settled(places: Place[]): number {
  const want = wanted(places);
  const all = want.reduce((sum, n) => sum + n, 0);
  return all ? places.reduce((sum, p, i) => sum + Math.min(p.goes, want[i]!), 0) / all : 0;
}

export type Pair = [string, string];

/**
 * The next two: one that's furthest short of its goes, against one of about the
 * same standing that it hasn't met. `last` = the two just shown, given a rest if
 * there are others. Nothing when every pair has been.
 */
export function nextPair(lib: Library, places: Place[], random: () => number, last: string[] = []): Pair | null {
  const want = wanted(places);
  const eager = places.map((p, i) => ({ p, short: p.goes / Math.max(1, want[i]!) + random() * 0.15 + (last.includes(p.id) ? 100 : 0) })).sort((a, b) => a.short - b.short);
  for (const { p } of eager) {
    let best: { id: string; cost: number } | null = null;
    for (const o of places) {
      const met = o.id === p.id ? "won" : outcome(lib, p.id, o.id);
      if (met && met !== "undone") continue;
      const cost = Math.abs(Math.log(o.strength / p.strength)) + o.goes * 0.12 + random() * 0.6 + (last.includes(o.id) ? 100 : 0);
      if (!best || cost < best.cost) best = { id: o.id, cost };
    }
    if (best) return random() < 0.5 ? [p.id, best.id] : [best.id, p.id];
  }
  return null;
}
