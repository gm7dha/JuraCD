import { expect, it } from "vitest";

import * as L from "../src/model/library";
import { gapsSaid, untidy } from "../src/model/tidy";

const now = Date.UTC(2026, 11, 28);
const found = (id: string, title: string, artist: string) => ({ id, title, date: "", kind: "studio" as const, artistId: artist, artistName: artist, artistSort: artist });

let lib = L.emptyLibrary();
for (const f of [found("p", "Parklife", "Blur"), found("v", "Voyage", "Abba"), found("d", "Different Class", "Pulp")]) lib = L.addOwned(lib, f, now);
lib = L.addWanted(lib, found("w", "Waterloo", "Abba"), now);
lib = L.setNote(lib, "p", "price", "gift", now);
lib = L.setNote(L.setNote(lib, "d", "price", "£3", now), "d", "condition", "Good", now);

it("lists the CDs owned with something missing, by artist", () => {
  expect(untidy(lib).map((u) => [u.album.id, u.gaps])).toEqual([
    ["v", ["price", "condition"]],
    ["p", ["condition"]],
  ]);
});

it("counts a missing cover", () => {
  expect(untidy(lib, (a) => a.id !== "p").map((u) => [u.album.id, u.gaps])).toEqual([
    ["v", ["cover", "price", "condition"]],
    ["p", ["condition"]],
    ["d", ["cover"]],
  ]);
});

it("says what's missing", () => {
  expect(gapsSaid(["cover"])).toBe("No cover");
  expect(gapsSaid(["cover", "price", "condition"])).toBe("No cover, price or condition");
});
