/** Working out which album a photo shows, from the words read off it and how it looks. */
import { alike, plain, words } from "./text";
import type { FoundAlbum } from "./types";

export const SMALL_WORDS = new Set(["the", "a", "an", "of", "and", "in", "on", "to", "for", "is", "it", "at", "by", "with", "from"]);
/** Printed on sleeves everywhere, and no help in telling them apart. */
const SLEEVE_WORDS = new Set(["compact", "disc", "disk", "digital", "audio", "stereo", "records", "cd", "parental", "advisory", "explicit", "content", "edition", "deluxe", "remastered"]);

/** The most useful words for a search, longest first, each once. */
export function searchWords(read: string[], most = 12): string[] {
  const all = [...new Set(read.flatMap(words))].filter((w) => w.length > 1 && !SMALL_WORDS.has(w) && !SLEEVE_WORDS.has(w));
  return all.sort((a, b) => b.length - a.length).slice(0, most);
}

/** The share of a name's letters whose words were read off the cover (small words count for little). */
function covered(name: string, read: string[]): number {
  let total = 0;
  let got = 0;
  for (const w of words(name)) {
    const weight = SMALL_WORDS.has(w) ? 0.5 : w.length;
    total += weight;
    if (read.some((r) => alike(w, r))) got += weight;
  }
  return total ? got / total : 0;
}

/** 0…1: how well the words read off the cover fit this album. */
export function textScore(album: FoundAlbum, readWords: string[]): number {
  const read = [...new Set(readWords.flatMap(words))];
  const artist = covered(album.artistName, read);
  const title = covered(album.title, read);
  // A longer name found in full is better evidence than a short one.
  const letters = Math.min(1, (plain(album.artistName).length * artist + plain(album.title).length * title) / 14);
  return (0.5 * artist + 0.5 * title) * (0.6 + 0.4 * letters);
}

/** Cells across a picture's fingerprint. */
export const LOOK = 8;

/** -1…1: how alike two LOOK × LOOK RGB fingerprints are, whatever the brightness and contrast. */
export function lookAlike(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const n = Math.min(a.length, b.length);
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < n; i++) {
    ma += a[i]!;
    mb += b[i]!;
  }
  ma /= n;
  mb /= n;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let i = 0; i < n; i++) {
    const x = a[i]! - ma;
    const y = b[i]! - mb;
    ab += x * y;
    aa += x * x;
    bb += y * y;
  }
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}

/** A fingerprint as it would be with the picture turned clockwise by some quarter turns. */
export function turnLook(look: ArrayLike<number>, quarters: number): number[] {
  let now = Array.from(look);
  for (let q = 0; q < ((quarters % 4) + 4) % 4; q++) {
    now = now.map((_, i) => {
      const cell = Math.floor(i / 3);
      const [x, y] = [cell % LOOK, Math.floor(cell / LOOK)];
      return now[((LOOK - 1 - x) * LOOK + y) * 3 + (i % 3)]!;
    });
  }
  return now;
}

/** A photo is usually the right way up, so it must look clearly more alike another way to count as turned. */
const TURNED_BY = 0.05;

/** How alike a photo's fingerprints are to a cover, and the clockwise quarter turns that would put the photo the right way up. */
export function lookEitherWay(photo: ArrayLike<number>[], cover: ArrayLike<number>): { look: number; turn: number } {
  const ways = [0, 1, 2, 3].map((turn) => {
    const asPhotographed = turnLook(cover, -turn);
    return { turn, look: Math.max(...photo.map((p) => lookAlike(p, asPhotographed))) };
  });
  const [upright, ...rest] = ways;
  const best = rest.reduce((a, b) => (b.look > a.look ? b : a));
  return best.look > upright!.look + TURNED_BY ? best : upright!;
}

export interface Candidate {
  album: FoundAlbum;
  text: number;
  /** How alike the covers look; missing when the cover couldn't be fetched. */
  look?: number;
  /** Clockwise quarter turns that put the photo the same way up as the cover. */
  turn?: number;
}

const KIND_ORDER = { studio: 0.06, ep: 0.03, live: 0.02, compilation: 0.02, other: 0, single: 0 } as const;

export function scoreOf(c: Candidate): number {
  return c.text + (c.look === undefined ? 0 : Math.max(0, c.look)) + KIND_ORDER[c.album.kind];
}

export const rank = (list: Candidate[]): Candidate[] => [...list].sort((a, b) => scoreOf(b) - scoreOf(a));

/** Sure enough to say "This looks like…" rather than "Is it one of these?". */
export function isSure(ranked: Candidate[]): boolean {
  const [first, second] = ranked;
  if (!first) return false;
  const strong = first.text > 0.75 || (first.look ?? 0) > 0.8;
  return strong && (!second || scoreOf(first) - scoreOf(second) > 0.15);
}
