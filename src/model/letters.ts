/** The strip of letters down the side of a long list. */
import type { ArtistSort, SortBy } from "./library";
import { titleKey } from "./library";
import type { Album, Library } from "./types";

export interface Letter {
  letter: string;
  /** Where in the list it starts. */
  at: number;
}

/** What a name is filed under: a letter from A to Z, or # for numbers and anything else. */
export function letterOf(name: string): string {
  const first = name.normalize("NFD").match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? "";
  return /^[A-Z]$/.test(first) ? first : "#";
}

/** A shorter list than this is quicker to swipe. */
export const LONG_LIST = 20;

/** The letters a list has, in the list's own order. None when the list is short, or all under a letter or two. */
export function lettersOf(names: string[]): Letter[] {
  if (names.length < LONG_LIST) return [];
  const found = new Map<string, number>();
  names.forEach((name, at) => {
    const letter = letterOf(name);
    if (!found.has(letter)) found.set(letter, at);
  });
  return found.size < 3 ? [] : [...found].map(([letter, at]) => ({ letter, at }));
}

/** What each album is filed under, or null when they aren't in order of a name. */
export function albumNames(lib: Library, albums: Album[], by: SortBy): string[] | null {
  if (by === "artist" || by === "artist-z") return albums.map((a) => lib.artists[a.artist]?.sort ?? "");
  if (by === "title" || by === "title-z") return albums.map((a) => titleKey(a.title));
  return null;
}
export const byName = (by: ArtistSort): boolean => by === "name" || by === "name-z";
