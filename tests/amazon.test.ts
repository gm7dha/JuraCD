import { describe, expect, it } from "vitest";

import { amazonListing, amazonNumber, amazonSearch } from "../src/model/amazon";

describe("Amazon UK links", () => {
  const edition = (asin: string | null, country: string, date: string, ...formats: string[]) => ({ id: date, asin, country, date, media: formats.map((format) => ({ format })) });
  it("use a plain CD sold in Britain", () => {
    const all = [
      edition("B0000VINYL", "GB", "2022", "Vinyl"),
      edition("B000000USA", "US", "2023", "CD"),
      edition("B0000DELUX", "XE", "2021", "CD", "CD"),
      edition("B0000PLAIN", "XE", "2011", "CD"),
      edition("B0000FIRST", "GB", "1991", "CD"),
      edition(null, "GB", "2024", "CD"),
    ];
    expect(amazonNumber(all)).toBe("B0000PLAIN");
    expect(amazonNumber(all.slice(0, 2))).toBeUndefined();
  });
  it("go to the listing, or its very good used copies", () => {
    expect(amazonListing("B0000PLAIN", "new")).toBe("https://www.amazon.co.uk/dp/B0000PLAIN");
    expect(amazonListing("B0000PLAIN", "used")).toBe("https://www.amazon.co.uk/gp/offer-listing/B0000PLAIN?f_usedVeryGood=true");
  });
  it("search the CDs, whatever's in the name", () => {
    const url = new URL(amazonSearch("Simon & Garfunkel", "50% Off?", "used"));
    expect(Object.fromEntries(url.searchParams)).toEqual({ k: "Simon & Garfunkel 50% Off?", i: "popular", rh: "p_n_condition-type:12319068031" });
  });
});
