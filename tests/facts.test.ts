import { describe, expect, it } from "vitest";

import { tidyDetails } from "../src/model/details";
import { facts, howLong } from "../src/model/facts";
import * as L from "../src/model/library";
import type { Library } from "../src/model/types";

const now = Date.UTC(2026, 11, 28);
const add = (lib: Library, id: string, artist: string, date: string, details?: object) => {
  const more = L.addOwned(lib, { id, title: id, date, kind: "studio", artistId: artist, artistName: artist, artistSort: artist }, now);
  return details ? L.setDetails(more, id, tidyDetails(details), undefined, now) : more;
};
const said = (lib: Library) => Object.fromEntries(facts(lib, now).map((f) => [f.id, `${f.big} ${f.text}`]));
const song = (title: string, seconds?: number) => ({ title, ...(seconds ? { seconds } : {}) });

describe("fun facts", () => {
  it("has none without a CD, and always one with", () => {
    expect(facts(L.emptyLibrary(), now)).toEqual([]);
    expect(said(add(L.emptyLibrary(), "A", "Blur", ""))).toEqual({ shelf: "1 cm is roughly the shelf space your collection needs, in ordinary cases." });
  });
  it("tells of the years, times, people and labels", () => {
    let lib = add(L.emptyLibrary(), "Old", "Blur", "1994-04", { labels: ["Food"], crew: [{ job: "Producer", names: ["Pru"] }], tracks: [song("One", 200), song("Two", 500)] });
    lib = add(lib, "Mid", "Pulp", "1994", { labels: ["Food"], guests: [{ name: "Pru", plays: [] }], tracks: [song("Three", 300)] });
    lib = add(lib, "New", "Pulp", "2016", { labels: ["Island"], tracks: [song("Four", 100), song("Five")] });
    expect(said(lib)).toEqual({
      span: "22 years of music on your shelf, from Mid by Pulp (1994) to New by Pulp (2016).",
      time: "17 min is how long it would take to play the 2 CDs we have song times for.",
      year: "1994 was a good year: 2 of your CDs first came out then.",
      person: "Pru had a hand in 2 of your CDs, by 2 different artists.",
      birthday: "10 years is how old New by Pulp is this year.",
      song: "8:20 is your longest song: Two, on Old by Blur.",
      label: "Food is the label on 2 of your CDs, more than any other.",
      shelf: "3 cm is roughly the shelf space your collection needs, in ordinary cases.",
    });
  });
  it("counts only what's owned", () => {
    const lib = add(L.emptyLibrary(), "A", "Blur", "1994");
    const more = L.addWanted(lib, { id: "w", title: "w", date: "1970", kind: "studio", artistId: "Can", artistName: "Can", artistSort: "Can" }, now);
    expect(facts(more, now)).toEqual(facts(lib, now));
  });
  it("doesn't pick between years that tie", () => {
    let lib = L.emptyLibrary();
    for (const [id, date] of [["a", "1994"], ["b", "1994"], ["c", "1997"], ["d", "1997"]] as const) lib = add(lib, id, "Blur", date);
    expect(said(lib).year).toBeUndefined();
  });
  it("says how long", () => {
    expect([2880, 11_400, 7200, 86_400, 190_800].map(howLong)).toEqual(["48 min", "3 hr 10 min", "2 hr", "1 day", "2 days 5 hr"]);
  });
});
