/** Tidying up: which CDs are missing a cover, a price or a condition. */
import { sortAlbums } from "./library";
import type { Album, Library } from "./types";

export const GAPS = ["cover", "price", "condition"] as const;
export type Gap = (typeof GAPS)[number];

export interface Untidy {
  album: Album;
  gaps: Gap[];
}

/** Anything written as the price counts, so "gift" is as good as an amount. */
const gapsIn = (a: Album, noCover: boolean): Gap[] => GAPS.filter((g) => (g === "cover" ? noCover : !a[g]?.trim()));

/** The CDs with something missing, by artist. Only the device knows which have no cover. */
export function untidy(lib: Library, noCover: (a: Album) => boolean = () => false): Untidy[] {
  const owned = Object.values(lib.albums).filter((a) => a.owned);
  return sortAlbums(lib, owned, "artist")
    .map((album) => ({ album, gaps: gapsIn(album, noCover(album)) }))
    .filter((u) => u.gaps.length > 0);
}

/** "No cover, price or condition". */
export function gapsSaid(gaps: Gap[]): string {
  const last = gaps.at(-1);
  return gaps.length > 1 ? `No ${gaps.slice(0, -1).join(", ")} or ${last}` : `No ${last}`;
}
