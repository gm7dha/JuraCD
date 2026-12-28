/** The collection in numbers. */
import { yearOf } from "./dates";
import { artistRows, sortArtists } from "./library";
import { poundsIn } from "./price";
import type { Library } from "./types";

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
  topArtists: (Tally & { id: string })[];
  genres: Tally[];
  /** Every decade from the first to the last, even ones with none. */
  decades: Tally[];
}

const MOST = 8;

export function summarise(lib: Library, now: number): Summary {
  const owned = Object.values(lib.albums).filter((a) => a.owned);
  const rows = sortArtists(artistRows(lib, now), "most").filter((r) => r.owned.length);
  const prices = owned.map((a) => poundsIn(a.price ?? "")).filter((p) => p !== undefined);

  const genres = new Map<string, number>();
  for (const a of owned) for (const g of new Set(a.details?.genres)) genres.set(g, (genres.get(g) ?? 0) + 1);

  const years = owned.map((a) => Number(yearOf(a.date))).filter((y) => y > 0);
  const decades: Tally[] = [];
  const decade = (y: number) => Math.floor(y / 10) * 10;
  if (years.length) {
    for (let d = decade(Math.min(...years)); d <= Math.max(...years); d += 10) decades.push({ name: `${d}s`, count: years.filter((y) => decade(y) === d).length });
  }

  return {
    cds: owned.length,
    artists: rows.length,
    // Added up in pence, so 0.1 + 0.2 comes out right.
    spent: prices.reduce((sum, p) => sum + Math.round(p * 100), 0) / 100,
    priced: prices.length,
    topArtists: rows.slice(0, MOST).map((r) => ({ id: r.artist.id, name: r.artist.name, count: r.owned.length })),
    genres: [...genres].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, MOST),
    decades,
  };
}

/** "£12" or "£12.50". */
export const inMoney = (pounds: number): string =>
  `£${pounds.toLocaleString("en-GB", { minimumFractionDigits: Number.isInteger(pounds) ? 0 : 2, maximumFractionDigits: 2 })}`;
