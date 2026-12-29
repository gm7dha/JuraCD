/** Which covers go where on the Cover wall. */
import { shuffled } from "./pick";

/** A place on the wall, in tiles from its top left corner. */
export interface Place {
  x: number;
  y: number;
  /** How many tiles it is each way. */
  size: number;
}

export interface Grid {
  cols: number;
  rows: number;
  /** One tile's width and height in pixels. */
  tile: number;
}

/** Square tiles filling a screen: about `usual` px each, but larger when there are too few covers to go round. */
export function gridFor(width: number, height: number, covers: number, usual: number): Grid {
  const roomy = Math.sqrt((width * height) / Math.max(1, covers * 1.5));
  const cols = Math.max(2, Math.round(width / Math.max(usual, roomy)));
  const tile = width / cols;
  return { cols, rows: Math.ceil(height / tile), tile };
}

/** Every tile of a grid, with some fours joined into a large one. */
export function mosaic(cols: number, rows: number, random: () => number = Math.random): Place[] {
  const taken = new Set<number>();
  const places: Place[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (taken.has(y * cols + x)) continue;
      const large = cols > 2 && x + 1 < cols && y + 1 < rows && !taken.has(y * cols + x + 1) && random() < 0.14;
      if (large) for (const at of [1, cols, cols + 1]) taken.add(y * cols + x + at);
      places.push({ x, y, size: large ? 2 : 1 });
    }
  }
  return places;
}

const touching = (a: Place, b: Place) => a.x <= b.x + b.size && b.x <= a.x + a.size && a.y <= b.y + b.size && b.y <= a.y + a.size;

/** A cover for one place: one that's on the wall least, and not beside itself if that can be helped. */
export function coverFor(at: number, places: Place[], shown: (string | undefined)[], ids: string[], random: () => number = Math.random): string {
  const here = places[at]!;
  const times = new Map<string, number>();
  const beside = new Set<string>();
  shown.forEach((id, i) => {
    if (!id) return;
    times.set(id, (times.get(id) ?? 0) + 1);
    if (touching(here, places[i]!)) beside.add(id);
  });
  const apart = ids.filter((id) => !beside.has(id));
  const from = apart.length ? apart : ids;
  const least = Math.min(...from.map((id) => times.get(id) ?? 0));
  const best = from.filter((id) => (times.get(id) ?? 0) === least);
  return best[Math.floor(random() * best.length)]!;
}

export function fillWall(places: Place[], ids: string[], random: () => number = Math.random): string[] {
  const shown: string[] = [];
  places.forEach((_, i) => (shown[i] = coverFor(i, places, shown, ids, random)));
  return shown;
}

/** The next tile to turn over, leaving alone the ones that changed `lately`. */
export function nextTurn(places: Place[], shown: string[], lately: number[], ids: string[], random: () => number = Math.random): { at: number; id: string } {
  const rested = places.map((_, i) => i).filter((i) => !lately.includes(i));
  const from = rested.length ? rested : places.map((_, i) => i);
  const at = from[Math.floor(random() * from.length)]!;
  return { at, id: coverFor(at, places, shown, ids, random) };
}

/** Rows of covers, each long enough to cross the screen, sharing them out and starting again when they run out. */
export function strips(ids: string[], rows: number, least: number, random: () => number = Math.random): string[][] {
  const most = Math.max(least, 24);
  const all = shuffled(ids, random);
  const each = Math.min(most, Math.max(least, Math.ceil(all.length / rows)));
  // Shifted a little when there are few, so the same cover isn't straight above itself.
  const step = all.length > each ? each : Math.max(1, Math.floor(all.length / rows));
  return Array.from({ length: rows }, (_, r) => Array.from({ length: each }, (_, i) => all[(r * step + i) % all.length]!));
}

export interface Shade {
  /** 0…360, round the rainbow. */
  hue: number;
  /** 0 = grey, 1 = as strong as can be. */
  strength: number;
  light: number;
}

/** The colour a picture mostly is, from its pixels (red, green, blue, alpha, one after another): strong colours count for more than dull ones. */
export function shadeOf(pixels: ArrayLike<number>): Shade {
  let x = 0;
  let y = 0;
  let colour = 0;
  let light = 0;
  const count = pixels.length / 4;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i]! / 255, pixels[i + 1]! / 255, pixels[i + 2]! / 255];
    const max = Math.max(r, g, b);
    const range = max - Math.min(r, g, b);
    light += (max + Math.min(r, g, b)) / 2;
    if (!range) continue;
    const sixth = max === r ? (g - b) / range : max === g ? 2 + (b - r) / range : 4 + (r - g) / range;
    const weight = range * range;
    x += weight * Math.cos((sixth * Math.PI) / 3);
    y += weight * Math.sin((sixth * Math.PI) / 3);
    colour += range;
  }
  return { hue: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360, strength: count ? colour / count : 0, light: count ? light / count : 0 };
}

const GREY = 0.1;
/** Round the rainbow from red to pink, then the greys from white to black. */
export function byColour(ids: string[], shades: Map<string, Shade>): string[] {
  const place = (id: string) => {
    const s = shades.get(id);
    if (!s) return 3000;
    // Reds lie either side of 0, so the rainbow starts a little before it.
    return s.strength < GREY ? 2000 - s.light * 1000 : (s.hue + 15) % 360;
  };
  return [...ids].sort((a, b) => place(a) - place(b));
}

/** Covers in order along a grid's diagonals, from the top left corner to the bottom right: which goes on each tile, row by row. */
export function alongDiagonals(ids: string[], cols: number, rows: number): string[] {
  const tiles = Array.from({ length: cols * rows }, (_, i) => i);
  const order = [...tiles].sort((a, b) => (a % cols) + Math.floor(a / cols) - (b % cols) - Math.floor(b / cols) || a - b);
  const out: string[] = [];
  order.forEach((tile, i) => (out[tile] = ids[Math.floor((i * ids.length) / tiles.length)]!));
  return out;
}

export interface Dropped {
  id: string;
  /** Where its middle is, as shares of the screen. */
  x: number;
  y: number;
  /** Degrees. */
  turn: number;
}

/** Where the next cover lands on the table: of a few places, the one farthest from those that fell just before. */
export function drop(id: string, before: Dropped[], random: () => number = Math.random): Dropped {
  const recent = before.slice(-10);
  const tries = Array.from({ length: 8 }, () => ({ x: random(), y: random() }));
  const room = (t: { x: number; y: number }) => Math.min(9, ...recent.map((d) => Math.hypot(d.x - t.x, d.y - t.y)));
  const best = tries.reduce((a, b) => (room(b) > room(a) ? b : a));
  return { id, ...best, turn: (random() - 0.5) * 36 };
}
