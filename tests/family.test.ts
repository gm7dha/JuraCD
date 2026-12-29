import { describe, expect, it } from "vitest";

import { drawFamily, familyOf, mostConnected, stillToLookUp, tieWords, type Family, type Kin } from "../src/model/family";
import type { Album, AlbumDetails, Library } from "../src/model/types";

type People = { members?: string[]; guests?: string[]; crew?: [string, string[]][]; owned?: boolean };
/** A shelf with one CD for each artist, and who's on it. */
function shelf(on: Record<string, People>): Library {
  const lib: Library = { artists: {}, albums: {} };
  for (const [name, p] of Object.entries(on)) {
    const id = name === "Various Artists" ? "89ad4ac3-39f7-470e-963a-56509c546377" : name;
    lib.artists[id] = { id, name, sort: name, facts: 1, changed: 1 };
    const named = (l: string[] = []) => l.map((n) => ({ name: n, plays: [] }));
    const details: AlbumDetails = { labels: [], genres: [], members: named(p.members), guests: named(p.guests), crew: (p.crew ?? []).map(([job, names]) => ({ job, names })), tracks: [] };
    lib.albums[`cd ${id}`] = { id: `cd ${id}`, artist: id, title: "", date: "", kind: "studio", facts: 1, changed: 1, owned: p.owned ?? true, detailed: 1, details } as Album;
  }
  return lib;
}
const words = (f: Family, a: string, b: string) => f.get(a)?.find((k) => k.id === b)?.ties.map((t) => `${t.person} ${tieWords(t, a, b)}`);

describe("who's connected", () => {
  it("by band members, guests and who made it, said both ways round", () => {
    const f = familyOf(
      shelf({
        Lanterns: { members: ["Ann", "Bill"], crew: [["Producer", ["Pru"]]] },
        Harbour: { members: ["ANN"], guests: ["Bill"], crew: [["Mixer", ["Pru"]]] },
        Quill: { crew: [["Producer", ["Pru", "Bill"]]] },
      }),
    );
    expect(words(f, "Lanterns", "Harbour")).toEqual(["Ann is in both", "Bill is in Lanterns and plays on Harbour", "Pru produced Lanterns and mixed Harbour"]);
    expect(words(f, "Harbour", "Lanterns")).toContain("Bill plays on Harbour and is in Lanterns");
    expect(words(f, "Quill", "Lanterns")).toEqual(["Bill produced Quill and is in Lanterns", "Pru produced both"]);
    expect(f.get("Lanterns")!.map((k) => k.id)).toEqual(["Harbour", "Quill"]);
    expect(f.get("Lanterns")![0]!.ties.map((t) => t.kind)).toEqual(["band", "guest", "desk"]);
  });
  it("by artists who turn up on somebody else's CD", () => {
    const f = familyOf(shelf({ "Marla Finch": {}, Coal: { members: ["Marla Finch"] }, Salt: { guests: ["Marla Finch"] } }));
    expect(words(f, "Marla Finch", "Coal")).toEqual(["Marla Finch is in Coal"]);
    expect(words(f, "Salt", "Marla Finch")).toEqual(["Marla Finch plays on Salt"]);
  });
  it("not by photographers, nobodies, compilations or CDs that aren't owned", () => {
    const f = familyOf(
      shelf({
        A: { crew: [["Photography", ["Phil"]], ["Mastering", ["Mo"]], ["Songwriter", ["[traditional]"]], ["Producer", ["Pru"]]] },
        B: { crew: [["Photography", ["Phil"]], ["Mastering", ["Mo"]], ["Songwriter", ["[traditional]"]]] },
        C: { crew: [["Producer", ["Pru"]]], owned: false },
        "Various Artists": { crew: [["Producer", ["Pru"]]] },
      }),
    );
    expect(f.size).toBe(0);
    expect(mostConnected(f)).toBeUndefined();
  });
  it("begins with the best connected", () => {
    expect(mostConnected(familyOf(shelf({ A: { members: ["x"] }, B: { members: ["x", "y"] }, C: { members: ["y"] } })))).toBe("B");
  });
});

it("counts the CDs still to be looked up", () => {
  const lib = shelf({ A: {}, B: {}, C: { owned: false } });
  delete lib.albums["cd A"]!.detailed;
  delete lib.albums["cd C"]!.detailed;
  expect(stillToLookUp(lib)).toBe(1);
});

describe("the drawing", () => {
  const kin = (id: string, score = 1): Kin => ({ id, score, ties: [{ person: "P", here: "member", there: "member", kind: "band" }] });
  const names = Array.from({ length: 30 }, (_, i) => `n${i}`);
  const family: Family = new Map([["m", names.slice(0, 12).map((n) => kin(n))]]);
  names.slice(0, 12).forEach((n, i) => family.set(n, [kin("m"), kin(names[12 + i]!), kin(names[0]!)].filter((k) => k.id !== n)));
  it("fits, with nobody on top of anybody, at every width", () => {
    for (const [w, h] of [[288, 450], [360, 450], [700, 620], [1100, 620], [1800, 620]] as const) {
      const { nodes, lines } = drawFamily(family, "m", w, h);
      expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
      for (const n of nodes) {
        expect(n.x).toBeGreaterThanOrEqual(45);
        expect(n.x).toBeLessThanOrEqual(w - 45);
        expect(n.y).toBeGreaterThanOrEqual(30);
        expect(n.y).toBeLessThanOrEqual(h - 55);
        for (const o of nodes) if (o !== n) expect(Math.hypot(n.x - o.x, n.y - o.y)).toBeGreaterThan(58);
      }
      expect(nodes.some((n) => n.ring === 2)).toBe(w >= 700);
      expect(lines).toHaveLength(nodes.length - 1);
    }
  });
});
