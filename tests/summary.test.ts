import { describe, expect, it } from "vitest";

import { tidyDetails } from "../src/model/details";
import * as L from "../src/model/library";
import { pickOne } from "../src/model/pick";
import type { Library } from "../src/model/types";
import { inMoney, summarise } from "../src/model/summary";

const now = Date.UTC(2026, 11, 28);
const add = (lib: Library, id: string, artist: string, date: string, price = "") =>
  L.setNote(L.addOwned(lib, { id, title: id, date, kind: "studio", artistId: artist, artistName: artist, artistSort: artist }, now), id, "price", price, now);

describe("the collection in numbers", () => {
  let lib = add(add(add(L.emptyLibrary(), "a", "Blur", "1994-04", "£3.10"), "b", "Blur", "2015", "£3.20"), "c", "Abba", "", "€5");
  lib = L.setDetails(lib, "a", tidyDetails({ genres: ["Britpop", "Rock"] }), undefined, now);
  lib = L.setDetails(lib, "b", tidyDetails({ genres: ["Rock"] }), undefined, now);
  it("counts CDs, artists, money, genres and decades", () => {
    expect(summarise(lib, now)).toEqual({
      cds: 3,
      artists: 2,
      spent: 6.3,
      priced: 2,
      topArtists: [
        { id: "Blur", name: "Blur", count: 2, cover: "a" },
        { id: "Abba", name: "Abba", count: 1, cover: "c" },
      ],
      genres: [
        { name: "Rock", count: 2 },
        { name: "Britpop", count: 1 },
      ],
      decades: [
        { name: "1990s", count: 1, albums: ["a"] },
        { name: "2000s", count: 0, albums: [] },
        { name: "2010s", count: 1, albums: ["b"] },
      ],
      latest: ["c", "a", "b"],
    });
  });
  it("leaves out what's only wished for", () => {
    const more = L.addWanted(lib, { id: "w", title: "w", date: "1970", kind: "studio", artistId: "Can", artistName: "Can", artistSort: "Can" }, now);
    expect(summarise(more, now)).toEqual(summarise(lib, now));
  });
  it("writes money the usual way", () => {
    expect([12, 6.3, 1200].map(inMoney)).toEqual(["£12", "£6.30", "£1,200"]);
  });
});

describe("picking a CD", () => {
  it("goes through them all before one comes up again, and never the same one twice running", () => {
    const had = new Set<string>();
    const pick = () => {
      const id = pickOne(["a", "b", "c"], had, 0.99)!;
      had.add(id);
      return id;
    };
    const got = Array.from({ length: 6 }, pick);
    expect([...got.slice(0, 3)].sort()).toEqual(["a", "b", "c"]);
    expect(got[3]).not.toBe(got[2]);
  });
  it("manages with one CD, or none", () => {
    expect(pickOne(["a"], new Set(["a"]), 0.5)).toBe("a");
    expect(pickOne([], new Set(), 0.5)).toBeUndefined();
  });
});
