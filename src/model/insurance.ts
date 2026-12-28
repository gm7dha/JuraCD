/** The list of CDs for an insurer: what each one is, its state and what it cost. */
import { isoDay, yearOf } from "./dates";
import { sortAlbums } from "./library";
import { poundsIn } from "./price";
import type { Album, Library } from "./types";

export interface ListedCd {
  album: Album;
  artist: string;
  title: string;
  year: string;
  label: string;
  /** The label's own number for it. */
  number: string;
  bought: string;
  price: string;
  condition: string;
  notes: string;
}

/** Every CD owned, by artist. */
export function insuranceList(lib: Library): ListedCd[] {
  const owned = Object.values(lib.albums).filter((a) => a.owned);
  return sortAlbums(lib, owned, "artist").map((a) => ({
    album: a,
    artist: lib.artists[a.artist]?.name ?? "",
    title: a.title,
    year: yearOf(a.date),
    label: a.details?.labels[0] ?? "",
    number: a.details?.number ?? "",
    bought: a.bought ?? "",
    price: a.price ?? "",
    condition: a.condition ?? "",
    notes: a.notes ?? "",
  }));
}

/** How many have no price or no condition yet: worth filling in before the list is sent. */
export const gaps = (list: ListedCd[]): { price: number; condition: number } => ({
  price: list.filter((c) => poundsIn(c.price) === undefined).length,
  condition: list.filter((c) => !c.condition).length,
});

const cell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** The list as a file for Numbers or Excel. Prices are plain numbers, so they can be added up. */
export function asSpreadsheet(list: ListedCd[]): string {
  const rows = [
    ["Artist", "Album", "Released", "Label", "Label's number", "Where bought", "Price (£)", "Condition", "Notes", "Added to JuraCD"],
    ...list.map((c) => [c.artist, c.title, c.year, c.label, c.number, c.bought, poundsIn(c.price)?.toFixed(2) ?? c.price, c.condition, c.notes, c.album.ownedAt ? isoDay(c.album.ownedAt) : ""]),
  ];
  // The mark at the start tells Excel the letters may have accents.
  return `\uFEFF${rows.map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}
