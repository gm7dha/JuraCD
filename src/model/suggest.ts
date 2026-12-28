/** Working out who or what somebody means while they're still typing, slips and all. */
import { hasDiscography } from "./library";
import { SMALL_WORDS } from "./match";
import { editDistance, nearlyStarts, words } from "./text";
import type { FoundAlbum, FoundArtist, Library } from "./types";

export interface Suggestions {
  artists: FoundArtist[];
  albums: FoundAlbum[];
}

/** Below this a name isn't what was meant. */
const NEAR = 0.7;
export const MOST_ARTISTS = 4;
export const MOST_ALBUMS = 6;

const wordFit = (have: string, typed: string) => (have === typed ? 1 : have.startsWith(typed) ? 0.95 : nearlyStarts(have, typed) ? 0.8 : 0);

const joined = (name: string) => words(name.replace(/^the\s+(?=\S)/i, "")).join("");

/** 0…1: how close the letters typed are to the start of a name, whatever the spaces. */
function letterFit(name: string, typed: string): number {
  if (!typed) return 0;
  const all = joined(name);
  // A letter missed out or put in moves the rest along.
  const slips = Math.min(...[-1, 0, 1, 2].map((n) => editDistance(all.slice(0, typed.length + n), typed, typed.length)));
  return Math.max(0, 1 - slips / typed.length);
}

/**
 * 0…1: how well a name fits what's been typed so far. `also` = something else
 * that may have been typed with it, before or after: the artist of an album.
 */
export function fit(name: string, typed: string, also = ""): number {
  const wanted = words(typed);
  const have = words(`${name} ${also}`);
  const whole = wanted.join("").length;
  if (!whole) return 0;
  const found = wanted.reduce((sum, w) => sum + w.length * Math.max(0, ...have.map((h) => wordFit(h, w))), 0) / whole;
  const start = joined(typed);
  const letters = Math.max(...[name, `${name} ${also}`, `${also} ${name}`].map((n) => letterFit(n, start)));
  // "cold play" and "acdc" have the right letters in the wrong words.
  const close = Math.max(found, whole > 3 && letters >= 0.8 ? letters : 0);
  // Of "Nevermind" and "Nevermind the Tears", the one with less to spare.
  const spare = Math.max(0, 1 - start.length / joined(name).length);
  return close < NEAR ? 0 : 0.6 * close + 0.4 * letters - 0.015 * spare;
}

/** The best few, the catalogue's own order (best known first) settling near ties, unless a name's exactly what was typed. */
function best<T extends { id: string }>(all: T[], fitOf: (x: T) => number, most: number): T[] {
  return [...new Map(all.map((x) => [x.id, x])).values()]
    .map((x, i) => ({ x, fit: fitOf(x), after: Math.min(i, 50) / 250 }))
    .filter((r) => r.fit > 0)
    .map((r) => ({ ...r, score: r.fit === 1 ? 1 : r.fit - r.after }))
    .sort((a, b) => b.score - a.score)
    .slice(0, most)
    .map((r) => r.x);
}

/** The likeliest artists. */
export const nearestArtists = (all: FoundArtist[], typed: string, most = MOST_ARTISTS): FoundArtist[] => best(all, (a) => fit(a.name, typed), most);
/** The likeliest albums, by title, artist or some of each. */
export const nearestAlbums = (all: FoundAlbum[], typed: string, most = MOST_ALBUMS): FoundAlbum[] => best(all, (a) => fit(a.title, typed, a.artistName), most);

/** The library's own artists and albums that fit, ready before the catalogue has answered. */
export function fromLibrary(lib: Library, typed: string): Suggestions {
  const artists = Object.values(lib.artists).filter((a) => !a.removed && hasDiscography(a.id));
  const albums = Object.values(lib.albums).flatMap((a): FoundAlbum[] => {
    const artist = lib.artists[a.artist];
    return artist ? [{ id: a.id, title: a.title, date: a.date, kind: a.kind, artistId: artist.id, artistName: artist.name, artistSort: artist.sort }] : [];
  });
  return { artists: nearestArtists(artists.map(({ id, name, sort }) => ({ id, name, sort })), typed), albums: nearestAlbums(albums, typed) };
}

/** What's known already and what the catalogue has just said, as one list. */
export const together = (a: Suggestions, b: Suggestions, typed: string, mostArtists?: number): Suggestions => ({
  artists: nearestArtists([...a.artists, ...b.artists], typed, mostArtists),
  albums: nearestAlbums([...a.albums, ...b.albums], typed),
});

/** The words worth asking the catalogue about, most of it being full of "the". */
export function askingWords(typed: string): string[] {
  const all = [...new Set(words(typed))].slice(0, 8);
  const useful = all.filter((w) => !SMALL_WORDS.has(w));
  return useful.length ? useful : all;
}
