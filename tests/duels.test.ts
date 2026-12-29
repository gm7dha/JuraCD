import { describe, expect, it } from "vitest";

import { mergeDuels, nextPair, outcome, setOutcome, settled, standings, startAgain, topOf } from "../src/model/duels";
import * as L from "../src/model/library";
import type { Library } from "../src/model/types";

const id = (n: number) => `cd${String(n).padStart(3, "0")}`;
function shelf(n: number): Library {
  let lib = L.emptyLibrary();
  for (let i = 0; i < n; i++) lib = L.addOwned(lib, { id: id(i), title: `CD ${i}`, date: "", kind: "studio", artistId: "a", artistName: "A", artistSort: "A" }, 1);
  return lib;
}
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Someone who really likes lower numbers more, picking until it has settled. */
function play(lib: Library, random: () => number, stop = (l: Library) => settled(standings(l)) >= 1) {
  let picks = 0;
  let last: string[] = [];
  for (; picks < 5000 && !stop(lib); picks++) {
    const pair = nextPair(lib, standings(lib), random, last);
    if (!pair) break;
    expect(outcome(lib, ...pair)).toBeUndefined();
    lib = setOutcome(lib, ...pair, pair[0] < pair[1] ? "won" : "lost", picks + 2);
    last = pair;
  }
  return { lib, picks };
}

describe("head to head", () => {
  it("keeps a pair once, whichever way round", () => {
    const lib = setOutcome(shelf(3), id(2), id(0), "won", 5);
    expect(outcome(lib, id(2), id(0))).toBe("won");
    expect(outcome(lib, id(0), id(2))).toBe("lost");
    expect(lib.albums[id(2)]!.duels).toBeUndefined();
    expect(standings(lib)[0]!.id).toBe(id(2));
    expect(topOf(standings(lib)).map((p) => p.id)).toEqual([id(2), id(0)]);
  });
  it("finds the favourites out of a big shelf in a sensible number of picks", () => {
    const { lib, picks } = play(shelf(120), dice(5));
    expect(picks).toBeLessThan(330);
    const top = topOf(standings(lib)).map((p) => p.id);
    expect(top).toHaveLength(50);
    expect(top.slice(0, 10).filter((x) => x < id(16)).length).toBeGreaterThanOrEqual(8);
    expect(top.filter((x) => x < id(60)).length).toBeGreaterThanOrEqual(45);
    expect(standings(lib).every((p) => p.goes)).toBe(true);
  });
  it("gets a small shelf exactly right, then has nothing left to ask", () => {
    const { lib, picks } = play(shelf(5), dice(3), () => false);
    expect(picks).toBe(10);
    expect(standings(lib).map((p) => p.id)).toEqual([0, 1, 2, 3, 4].map(id));
    expect(nextPair(lib, standings(lib), dice(1))).toBeNull();
    expect(settled(standings(lib))).toBe(1);
  });
  it("doesn't count or repeat a pair that couldn't be chosen between, but an undone one can come again", () => {
    let lib = setOutcome(shelf(2), id(0), id(1), "pass", 2);
    expect(topOf(standings(lib))).toEqual([]);
    expect(nextPair(lib, standings(lib), dice(1))).toBeNull();
    lib = setOutcome(lib, id(0), id(1), "undone", 1);
    expect(outcome(lib, id(0), id(1))).toBe("undone");
    expect(nextPair(lib, standings(lib), dice(1))).not.toBeNull();
  });
  it("leaves out CDs that have gone, and has their picks back if they return", () => {
    const lib = setOutcome(shelf(2), id(0), id(1), "won", 2);
    const gone = L.setOwned(lib, id(0), false, 3);
    expect(topOf(standings(gone))).toEqual([]);
    expect(topOf(standings(L.setOwned(gone, id(0), true, 4)))).toHaveLength(2);
  });
  it("adds together picks made on two devices, the later of the same pair winning", () => {
    const start = shelf(3);
    const phone = setOutcome(setOutcome(start, id(0), id(1), "won", 10), id(0), id(2), "won", 11);
    const mac = setOutcome(setOutcome(start, id(1), id(2), "won", 12), id(1), id(0), "won", 13);
    const both = L.mergeLibraries(phone, mac);
    expect(L.writeLibrary(both)).toBe(L.writeLibrary(L.mergeLibraries(mac, phone)));
    expect([outcome(both, id(0), id(1)), outcome(both, id(0), id(2)), outcome(both, id(1), id(2))]).toEqual(["lost", "won", "won"]);
    expect(L.writeLibrary(L.readLibrary(L.writeLibrary(both)))).toBe(L.writeLibrary(both));
    // Ticking something later on one device doesn't lose the other's picks, nor does a file an older app wrote.
    expect(L.mergeLibraries(L.setOwned(start, id(0), true, 99), both).albums[id(0)]!.duels).toEqual(both.albums[id(0)]!.duels);
    expect(mergeDuels(undefined, undefined)).toBeUndefined();
  });
  it("starts again everywhere", () => {
    const lib = setOutcome(shelf(2), id(0), id(1), "won", 50);
    const both = L.mergeLibraries(startAgain(lib, 20), lib);
    expect(topOf(standings(both))).toEqual([]);
    expect(nextPair(both, standings(both), dice(1))).not.toBeNull();
  });
  it("ignores nonsense in a file", () => {
    const text = L.writeLibrary(setOutcome(shelf(2), id(0), id(1), "won", 5)).replace('[5,"won"]', '["x","won"]');
    expect(L.readLibrary(text).albums[id(0)]!.duels).toBeUndefined();
  });
});
