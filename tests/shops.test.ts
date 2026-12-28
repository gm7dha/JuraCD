import { expect, it } from "vitest";

import { shopSearch } from "../src/model/shops";

it("searches the UK shops for the artist, the album and CD, whatever's in the names", () => {
  const amazon = new URL(shopSearch("Amazon", "Simon & Garfunkel", "50% Off?"));
  expect(amazon.origin + amazon.pathname).toBe("https://www.amazon.co.uk/s");
  expect(Object.fromEntries(amazon.searchParams)).toEqual({ k: "Simon & Garfunkel 50% Off? CD" });
  const ebay = new URL(shopSearch("eBay", "Simon & Garfunkel", "50% Off?"));
  expect(ebay.origin + ebay.pathname).toBe("https://www.ebay.co.uk/sch/i.html");
  expect(Object.fromEntries(ebay.searchParams)).toEqual({ _nkw: "Simon & Garfunkel 50% Off? CD" });
});
