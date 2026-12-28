import { describe, expect, it } from "vitest";

import { amountOf, inPounds, priceFrom } from "../src/model/price";

describe("the price box", () => {
  it("keeps the £ whether or not it's typed", () => {
    expect(priceFrom("3")).toBe("£3");
    expect(priceFrom("£3.50")).toBe("£3.50");
    expect(priceFrom(".50")).toBe("£.50");
    expect(amountOf("£3.50")).toBe("3.50");
  });
  it("shows a price kept before without its £", () => {
    expect(amountOf("3")).toBe("3");
    expect(inPounds("3")).toBe(true);
  });
  it("is empty again when the amount is deleted", () => {
    expect(priceFrom("")).toBe("");
    expect(priceFrom("£")).toBe("");
    expect(inPounds("")).toBe(true);
  });
  it("leaves other money and words alone", () => {
    for (const p of ["€5", "$10", "a gift"]) {
      expect(priceFrom(p)).toBe(p);
      expect(inPounds(p)).toBe(false);
    }
  });
});
