import { describe, expect, it } from "vitest";

import { addOwned, emptyLibrary } from "../src/model/library";
import { askingWords, fit, fromLibrary, nearestAlbums, nearestArtists } from "../src/model/suggest";
import type { FoundAlbum } from "../src/model/types";

const artists = (...names: string[]) => names.map((name) => ({ id: name, name, sort: name }));
const album = (title: string, artistName: string): FoundAlbum => ({ id: `${title}/${artistName}`, title, date: "", kind: "studio", artistId: artistName, artistName, artistSort: artistName });
const first = (typed: string, ...names: string[]) => nearestArtists(artists(...names), typed)[0]?.name;

describe("the artist somebody means", () => {
  it("is found from the first few letters, the best known first", () => {
    expect(first("flee", "Fleetwood Mac", "Fleet Foxes")).toBe("Fleetwood Mac");
    expect(first("beat", "The Beatles", "Beat Happening")).toBe("The Beatles");
  });
  it("is found through slips", () => {
    expect(first("fleetwod mack", "Mack Fleetwood", "Fleetwood Mac", "Mack 10")).toBe("Fleetwood Mac");
    expect(first("radiohaed", "Radiohead", "Radio Radio")).toBe("Radiohead");
    expect(first("arctic munkeys", "Arctic", "Arctic Monkeys")).toBe("Arctic Monkeys");
    expect(first("metalica", "Metallica")).toBe("Metallica");
  });
  it("is found with the spaces in the wrong place", () => {
    expect(first("cold play", "Cold", "Coldplay", "Cold War Kids")).toBe("Coldplay");
    expect(first("acdc", "AC/DC")).toBe("AC/DC");
  });
  it("prefers the name exactly as typed, however little known", () => {
    expect(first("quill", ...Array.from({ length: 60 }, (_, i) => `Quilla ${i}`), "Quill")).toBe("Quill");
  });
  it("isn't guessed at from nonsense", () => {
    expect(first("cousin's demo", "The Cousins", "Demon Hunter", "Cousin Harley")).toBeUndefined();
    expect(fit("Nirvana", "")).toBe(0);
  });
});

describe("the album somebody means", () => {
  const all = [album("Nevermind the Tears", "Someone"), album("Nevermind", "Nirvana"), album("In Utero", "Nirvana"), album("Rumours", "Fleetwood Mac")];
  const best = (typed: string) => nearestAlbums(all, typed)[0]?.title;
  it("is found by title, artist, or some of each, in either order", () => {
    expect(best("nevermnd")).toBe("Nevermind");
    expect(best("nirvana neverm")).toBe("Nevermind");
    expect(best("neverm nirvana")).toBe("Nevermind");
    expect(best("rumors fleetwod")).toBe("Rumours");
  });
});

it("suggests what's in the library straight away, but no artist added by hand", () => {
  let lib = addOwned(emptyLibrary(), { ...album("Rumours", "Fleetwood Mac"), id: "r" }, 1);
  lib = addOwned(lib, { ...album("Fleet Demo", "Fleet Street"), id: "own-1", artistId: "own-2" }, 1);
  const { artists: found, albums } = fromLibrary(lib, "fleet");
  expect(found.map((a) => a.name)).toEqual(["Fleetwood Mac"]);
  expect(albums).toHaveLength(2);
});

it("asks about the words that matter", () => {
  expect(askingWords("The dark side of the moon")).not.toContain("the");
  expect(askingWords("The The")).toEqual(["the"]);
});
