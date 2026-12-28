/** The collection in numbers. */
import { yearOf } from "./dates";
import { artistRows, sortAlbums, sortArtists } from "./library";
import { poundsIn } from "./price";
import type { Album, Library } from "./types";

export interface Tally {
  name: string;
  count: number;
}
export interface Summary {
  cds: number;
  artists: number;
  /** In pounds, over the CDs whose price is known. */
  spent: number;
  priced: number;
  /** `cover` is one of their CDs, for when there's no photo of them. */
  topArtists: (Tally & { id: string; cover: string })[];
  genres: Tally[];
  /** Every decade from the first to the last, even ones with none. */
  decades: (Tally & { albums: string[] })[];
  /** The last few CDs added, newest first. */
  latest: string[];
}

const MOST = 6;
const LATEST = 7;

export function summarise(lib: Library, now: number): Summary {
  const owned = Object.values(lib.albums).filter((a) => a.owned);
  const rows = sortArtists(artistRows(lib, now), "most").filter((r) => r.owned.length);
  const prices = owned.map((a) => poundsIn(a.price ?? "")).filter((p) => p !== undefined);

  const genres = new Map<string, number>();
  for (const a of owned) for (const g of new Set(a.details?.genres)) genres.set(g, (genres.get(g) ?? 0) + 1);

  const dated = sortAlbums(lib, owned.filter((a) => Number(yearOf(a.date)) > 0), "year");
  const decadeOf = (a: Album) => Math.floor(Number(yearOf(a.date)) / 10) * 10;
  const decades: Summary["decades"] = [];
  if (dated.length) {
    for (let d = decadeOf(dated[0]!); d <= decadeOf(dated.at(-1)!); d += 10) {
      const albums = dated.filter((a) => decadeOf(a) === d).map((a) => a.id);
      decades.push({ name: `${d}s`, count: albums.length, albums });
    }
  }

  return {
    cds: owned.length,
    artists: rows.length,
    // Added up in pence, so 0.1 + 0.2 comes out right.
    spent: prices.reduce((sum, p) => sum + Math.round(p * 100), 0) / 100,
    priced: prices.length,
    topArtists: rows.slice(0, MOST).map((r) => ({ id: r.artist.id, name: r.artist.name, count: r.owned.length, cover: r.owned[0]!.id })),
    genres: [...genres].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, MOST),
    decades,
    latest: sortAlbums(lib, owned, "added").slice(0, LATEST).map((a) => a.id),
  };
}

/** "£12" or "£12.50". */
export const inMoney = (pounds: number): string =>
  `£${pounds.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(pounds) ? 0 : 2, maximumFractionDigits: 2 })}`;
