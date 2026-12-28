/** Links to Amazon UK. The app only makes the address: Amazon shows its prices to approved shops and paid services, not to an app like this. */
import type { Release } from "./details";

export type Buying = "new" | "used";

/** Amazon's own numbers for "New" and "Used" in its UK search. */
const CONDITION: Record<Buying, string> = { new: "12319067031", used: "12319068031" };
const SITE = "https://www.amazon.co.uk";
const PRODUCT = /^[A-Z0-9]{10}$/;

/**
 * Amazon's number for the CD: from an edition sold in Britain, as other
 * countries' numbers may not be there. The one with fewest discs, then the
 * latest, is the plain CD most likely to be on sale.
 */
export function amazonNumber(releases: Release[]): string | undefined {
  return releases
    .filter((r) => PRODUCT.test(r.asin ?? "") && ["GB", "XE", "XW"].includes(r.country ?? "") && r.media?.length && r.media.every((m) => /CD/.test(m.format ?? "")))
    .sort((a, b) => a.media!.length - b.media!.length || (b.date ?? "").localeCompare(a.date ?? "") || a.id.localeCompare(b.id))[0]?.asin ?? undefined;
}

/** A search of Amazon's CDs, new or used. A search can't be narrowed to very good ones. */
export const amazonSearch = (artist: string, title: string, buying: Buying): string =>
  `${SITE}/s?${new URLSearchParams({ k: `${artist} ${title}`, i: "popular", rh: `p_n_condition-type:${CONDITION[buying]}` })}`;

/** The CD's own page, or for used ones its list of copies in very good condition. */
export const amazonListing = (asin: string, buying: Buying): string =>
  buying === "new" ? `${SITE}/dp/${asin}` : `${SITE}/gp/offer-listing/${asin}?f_usedVeryGood=true`;
