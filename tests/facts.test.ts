import { describe, expect, it } from "vitest";

import { tidyDetails } from "../src/model/details";
import { deal, facts, howLong } from "../src/model/facts";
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
    expect(said(add(L.emptyLibrary(), "A", "Blur", ""))).toEqual({ shelf: "1 cm is roughly the shelf space your collection needs, in ordinary cases.", milestone: "4 to go and you'll have 5 CDs." });
  });
  it("tells of the years, times, people and labels", () => {
    let lib = add(L.emptyLibrary(), "Old", "Blur", "1994-04", { labels: ["Food"], crew: [{ job: "Producer", names: ["Pru"] }], tracks: [song("One", 200), song("Two", 500)] });
    lib = add(lib, "Mid", "Pulp", "1994", { labels: ["Food"], guests: [{ name: "Pru", plays: [] }], tracks: [song("Three", 300)] });
    lib = add(lib, "New", "Pulp", "2016", { labels: ["Island"], tracks: [song("Four", 100), song("Five")] });
    expect(said(lib)).toMatchObject({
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
    expect(facts(more, now).filter((f) => f.id !== "wishes")).toEqual(facts(lib, now));
  });
  it("doesn't pick between years that tie", () => {
    let lib = L.emptyLibrary();
    for (const [id, date] of [["a", "1994"], ["b", "1994"], ["c", "1997"], ["d", "1997"]] as const) lib = add(lib, id, "Blur", date);
    expect(said(lib).year).toBeUndefined();
  });
  it("finds what the songs, prices and artists have in common", () => {
    let lib = L.emptyLibrary();
    lib = add(lib, "Blur", "Blur", "1994-12-28", { tracks: [song("Blue Monday", 60), song("Who Are You?", 90), song("Blur", 500)] });
    lib = add(lib, "Else", "Pulp", "1970-01-05", { tracks: [song("Blue Monday (live)", 600), song("Red Rain", 100)] });
    lib = add(lib, "Third", "Abba", "1974", { tracks: [song("London", 200)] });
    for (const [id, price] of [["Blur", "£3"], ["Else", "£7.50"], ["Third", "£4"]] as const) lib = L.setNote(lib, id, "price", price, now);
    expect(said(lib)).toMatchObject({
      today: "On this day in 1994, Blur by Blur came out.",
      "before-cds": "2 CDs of yours first came out before there was any such thing as a CD. The first players went on sale in 1982.",
      "same-song": "Blue Monday is on your shelf by both Blur and Pulp. Is it the same song?",
      questions: "1 song on your shelf is a question. Blur asked “Who Are You?”.",
      "about-colour": "3 songs have a colour in the title, such as Blue Monday by Blur.",
      "self-titled": "1 CD of yours is named after the artist: Blur.",
      dearest: "£7.50 is the most you've paid for a CD: Else by Pulp.",
      cheapest: "£3 is your best bargain: Blur by Blur.",
      "then-1974": "1974 is when ABBA won Eurovision with Waterloo, and when Third by Abba came out.",
    });
  });
  it("has more to say as the collection grows, always in whole sentences", () => {
    const titles = ["Love Song", "Blue Monday", "What Time Is It?", "Paper Boats on the Winter River", "London Rain", "Fire", "Seven Seas", "Dream On", "Black Dog"];
    const made = (n: number) => {
      let lib = L.emptyLibrary();
      for (let i = 0; i < n; i++) {
        lib = add(lib, `Title ${i}`, `Artist ${(i * i) % 9}`, `${1967 + ((i * 13) % 58)}-0${1 + (i % 9)}-1${i % 9}`, {
          labels: [`Label ${i % 3}`],
          genres: [`Genre ${i % 7}`],
          members: [{ name: `Dave ${i % 5}`, plays: ["guitar", `thing ${i % 11}`] }],
          crew: [{ job: "Producer", names: ["Pru"] }],
          tracks: titles.slice(i % 4).map((t, k) => song(t, 90 + ((i * k * 17) % 500))),
        });
        lib = L.setNote(lib, `Title ${i}`, "price", `£${i % 9}.50`, now);
      }
      return facts(lib, now);
    };
    const [few, some, lots] = [made(1), made(12), made(150)];
    expect(some.length).toBeGreaterThan(few.length + 30);
    expect(lots.length).toBeGreaterThan(some.length + 20);
    for (const all of [few, some, lots]) {
      expect(new Set(all.map((f) => f.id)).size).toBe(all.length);
      for (const f of all) expect(`${f.big} ${f.text}`).not.toMatch(/undefined|NaN|Infinity|null|[^.?”]$/);
    }
  });
  it("are told in a random order, none twice until all have been", () => {
    for (const n of [2, 3, 4, 5, 9, 100]) {
      const ids = Array.from({ length: n }, (_, i) => `f${i}`);
      let told: string[] = [];
      const heard: string[] = [];
      while (heard.length < n) {
        const next = deal(ids, told, 2);
        expect(new Set(next.show).size).toBe(2);
        heard.push(...next.show);
        told = next.told;
      }
      expect(new Set(heard).size).toBe(n);
      expect(new Set(heard.slice(0, n)).size).toBe(n);
      // Starting again doesn't begin with what was just read.
      if (n >= 4 && n % 2 === 0) expect(deal(ids, told, 2).show.some((id) => heard.slice(-2).includes(id))).toBe(false);
    }
    const many = Array.from({ length: 100 }, (_, i) => `f${i}`);
    expect(new Set(Array.from({ length: 20 }, () => deal(many, [], 2).show.join())).size).toBeGreaterThan(5);
  });
  it("tells today's own fact first, copes with one or none, and forgets facts that are gone", () => {
    const ids = ["a", "b", "c", "today", "d"];
    expect(deal(ids, [], 2).show[0]).toBe("today");
    expect(deal(ids, ["today"], 2).show).not.toContain("today");
    expect(deal(["a"], ["a"], 2).show).toEqual(["a"]);
    expect(deal([], ["a"], 2)).toEqual({ show: [], told: [] });
    expect(deal(["a", "b", "c"], ["gone", "a"], 2).told).not.toContain("gone");
  });
  it("says how long", () => {
    expect([2880, 11_400, 7200, 86_400, 190_800].map(howLong)).toEqual(["48 min", "3 hr 10 min", "2 hr", "1 day", "2 days 5 hr"]);
  });
});
