import { describe, expect, it } from "vitest";

import { claimValues, readPhotos } from "../src/model/commons";

describe("Wikidata's values", () => {
  it("come preferred first, without withdrawn or empty ones", () => {
    const claim = (value: unknown, rank = "normal") => ({ rank, mainsnak: { datavalue: { value } } });
    const claims = { P18: [claim("old.jpg", "deprecated"), claim("a.jpg"), claim("best.jpg", "preferred"), { rank: "normal", mainsnak: {} }] };
    expect(claimValues({ claims }, "P18")).toEqual(["best.jpg", "a.jpg"]);
    expect(claimValues({ claims: {} }, "P18")).toEqual([]);
    expect(claimValues(null, "P18")).toEqual([]);
  });
});

describe("Commons' photos", () => {
  const page = (title: string, index: number, mime = "image/jpeg") => ({ title: `File:${title}`, index, imageinfo: [{ thumburl: `https://x/${title}`, mime }] });
  it("come in order, photos only", () => {
    const pages = { 9: page("two.jpg", 2), 5: page("one.jpg", 1), 7: page("logo.svg", 3, "image/svg+xml"), "-1": { title: "File:gone.jpg" } };
    expect(readPhotos({ query: { pages } })).toEqual([
      { file: "one.jpg", url: "https://x/one.jpg" },
      { file: "two.jpg", url: "https://x/two.jpg" },
    ]);
    expect(readPhotos({ batchcomplete: "" })).toEqual([]);
  });
});
