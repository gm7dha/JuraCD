import { describe, expect, it } from "vitest";

import { tidyDetails } from "../src/model/details";
import * as L from "../src/model/library";
import type { FoundAlbum, Library } from "../src/model/types";

const DAY = 86_400_000;
const now = new Date(2026, 11, 27, 12).getTime();
const album = (id: string, title: string, date: string, more: Partial<FoundAlbum> = {}): FoundAlbum => ({
  id,
  title,
  date,
  kind: "studio",
  artistId: "oasis",
  artistName: "Oasis",
  artistSort: "Oasis",
  ...more,
});
const morning = album("morning", "(What's the Story) Morning Glory?", "1995-10-02");
const maybe = album("maybe", "Definitely Maybe", "1994-08-29");
const shelf = () => L.addOwned(L.emptyLibrary(), morning, now);
const listed = (lib: Library) => L.mergeCatalogue(lib, [morning, maybe], ["oasis"], [], now);

describe("adding and ticking", () => {
  it("puts a CD and its artist in the library", () => {
    const lib = shelf();
    expect(lib.artists.oasis!.name).toBe("Oasis");
    expect(lib.albums.morning).toMatchObject({ owned: true, ownedAt: now });
  });
  it("adding it twice keeps when it was first added", () => {
    expect(L.addOwned(shelf(), morning, now + DAY).albums.morning!.ownedAt).toBe(now);
  });
  it("lists the artist's other albums as not owned, without alerts for old ones", () => {
    const lib = listed(shelf());
    expect(lib.albums.maybe).toMatchObject({ owned: false });
    expect(lib.albums.morning!.owned).toBe(true);
    expect(L.alerts(lib, now)).toEqual([]);
  });
  it("ticks and unticks", () => {
    const lib = L.setOwned(listed(shelf()), "maybe", true, now + 1);
    expect(lib.albums.maybe!.owned).toBe(true);
    expect(L.setOwned(lib, "maybe", false, now + 2).albums.maybe!.owned).toBe(false);
  });
  it("only removes an artist with nothing owned, and adding a CD brings them back", () => {
    const lib = listed(shelf());
    expect(L.removeArtist(lib, "oasis", now + 1)).toBe(lib);
    const gone = L.removeArtist(L.setOwned(lib, "morning", false, now + 1), "oasis", now + 2);
    expect(Object.keys(gone.albums)).toEqual([]);
    expect(L.artistRows(gone, now)).toEqual([]);
    expect(L.artistRows(L.addOwned(gone, morning, now + 3), now)).toHaveLength(1);
  });
});

describe("new albums", () => {
  const fresh = album("fresh", "Brand New", "2026-12-20");
  const soon = album("soon", "Not Yet", "2027-03-05");
  it("alerts for a recent album found after the first look", () => {
    const lib = L.mergeCatalogue(listed(shelf()), [fresh], [], ["oasis"], now + DAY);
    expect(L.alerts(lib, now + DAY).map((a) => a.id)).toEqual(["fresh"]);
    expect(L.alerts(L.dismissAlert(lib, "fresh", now + DAY), now + DAY)).toEqual([]);
    expect(L.alerts(L.setOwned(lib, "fresh", true, now + DAY), now + DAY)).toEqual([]);
  });
  it("doesn't alert for an old album added late to the catalogue, or a new best-of", () => {
    const lib = L.mergeCatalogue(listed(shelf()), [album("old", "Lost Tapes", "1996"), { ...fresh, kind: "compilation" }], [], ["oasis"], now);
    expect(L.alerts(lib, now)).toEqual([]);
  });
  it("a dismissed album still to come is mentioned again once it's out", () => {
    let lib = L.mergeCatalogue(shelf(), [soon], ["oasis"], [], now);
    expect(L.alerts(lib, now)).toHaveLength(1);
    lib = L.dismissAlert(lib, "soon", now);
    expect(L.alerts(lib, now)).toEqual([]);
    expect(L.upcoming(lib, now)).toHaveLength(1);
    expect(L.alerts(lib, new Date(2027, 2, 6).getTime())).toHaveLength(1);
  });
  it("checks each artist at most about once a day, unless asked", () => {
    expect(L.dueChecks(shelf(), now)).toEqual({ full: ["oasis"], quick: [] });
    const lib = listed(shelf());
    expect(L.dueChecks(lib, now + 3_600_000)).toEqual({ full: [], quick: [] });
    expect(L.dueChecks(lib, now + DAY)).toEqual({ full: [], quick: ["oasis"] });
    expect(L.dueChecks(lib, now + 1000, now + 1000).quick).toEqual(["oasis"]);
    expect(L.dueChecks(L.setOwned(lib, "morning", false, now), now + DAY)).toEqual({ full: [], quick: [] });
  });
  it("never lists the other albums of Various Artists or hand-typed artists", () => {
    const lib = L.addOwned(L.emptyLibrary(), { ...morning, artistId: "89ad4ac3-39f7-470e-963a-56509c546377" }, now);
    expect(L.dueChecks(lib, now).full).toEqual([]);
    expect(L.hasDiscography("own-1")).toBe(false);
  });
});

describe("two devices", () => {
  const same = (a: Library, b: Library) => {
    const ab = L.writeLibrary(L.mergeLibraries(a, b));
    expect(L.writeLibrary(L.mergeLibraries(b, a))).toBe(ab);
    return L.mergeLibraries(a, b);
  };
  it("keeps CDs added on each", () => {
    const lib = same(shelf(), L.addOwned(L.emptyLibrary(), album("blur", "Parklife", "1994", { artistId: "b", artistName: "Blur" }), now));
    expect(Object.keys(lib.albums).sort()).toEqual(["blur", "morning"]);
  });
  it("the later tick wins, whatever the catalogue said later still", () => {
    const base = listed(shelf());
    const phone = L.setOwned(base, "maybe", true, now + 10);
    const mac = L.mergeCatalogue(L.setNote(base, "maybe", "notes", "older", now + 5), [{ ...maybe, title: "Definitely Maybe!" }], ["oasis"], [], now + 20);
    expect(same(phone, mac).albums.maybe).toMatchObject({ owned: true, title: "Definitely Maybe!" });
  });
  it("one device listing albums doesn't undo the other's tick", () => {
    const phone = L.setOwned(listed(shelf()), "maybe", true, now + 1);
    expect(same(phone, L.mergeCatalogue(shelf(), [maybe], ["oasis"], [], now + 99)).albums.maybe!.owned).toBe(true);
  });
  it("a CD added on one brings back an artist removed on the other", () => {
    const none = L.setOwned(listed(shelf()), "morning", false, now + 1);
    const lib = same(L.removeArtist(none, "oasis", now + 5), L.setOwned(none, "maybe", true, now + 3));
    expect(lib.artists.oasis!.removed).toBeFalsy();
    expect(lib.albums.maybe!.owned).toBe(true);
  });
  it("same stamps settle the same way round, and merging again changes nothing", () => {
    const base = listed(shelf());
    const lib = same(L.setNote(base, "maybe", "notes", "a", now + 1), L.setNote(base, "maybe", "notes", "b", now + 1));
    expect(L.writeLibrary(same(lib, base))).toBe(L.writeLibrary(lib));
  });
});

describe("the library file", () => {
  it("reads back what it wrote", () => {
    const lib = L.setPhoto(L.setNote(listed(shelf()), "morning", "notes", "Signed", now), "maybe", 5, now);
    expect(L.writeLibrary(L.readLibrary(L.writeLibrary(lib)))).toBe(L.writeLibrary(lib));
  });
  it("refuses other files in plain words", () => {
    expect(() => L.readLibrary("hello")).toThrow("isn't a JuraCD library");
    expect(() => L.readLibrary('{"format":"juracd","version":3,"artists":[],"albums":[]}')).toThrow("newer JuraCD");
  });
});

describe("finding things", () => {
  const lib = L.setNote(
    L.addOwned(listed(shelf()), album("abbey", "Abbey Road", "1969-09-26", { artistId: "beatles", artistName: "The Beatles", artistSort: "Beatles, The" }), now + 1),
    "abbey",
    "notes",
    "From Glasgow market",
    now,
  );
  const find = (s: string) => Object.values(lib.albums).filter((a) => L.matches(lib, a, s)).map((a) => a.id).sort();
  it("searches titles, artists, years and notes by the start of words", () => {
    expect(find("oas morn")).toEqual(["morning"]);
    expect(find("whats")).toEqual(["morning"]);
    expect(find("1969")).toEqual(["abbey"]);
    expect(find("glasgow")).toEqual(["abbey"]);
    expect(find("zzz")).toEqual([]);
    expect(find("")).toHaveLength(3);
  });
  it("sorts by artist, title, year and newest added", () => {
    const by = (s: L.SortBy) => L.sortAlbums(lib, Object.values(lib.albums), s).map((a) => a.id);
    expect(by("artist")).toEqual(["abbey", "maybe", "morning"]);
    expect(by("title")).toEqual(["abbey", "maybe", "morning"]);
    expect(by("year")).toEqual(["abbey", "maybe", "morning"]);
    expect(by("added")).toEqual(["abbey", "morning", "maybe"]);
  });
  it("counts studio albums per artist", () => {
    expect(L.artistRows(lib, now).find((r) => r.artist.id === "oasis")).toMatchObject({ studio: 2, studioOwned: 1 });
  });
});

describe("the details of a CD", () => {
  const details = tidyDetails({ tracks: [{ title: "Married with Children" }], crew: [{ job: "Producer", names: ["Owen Morris"] }], labels: ["Creation"] });
  const base = L.addOwned(listed(shelf()), maybe, now);
  it("finds a CD by a song, a person or a label, and says which", () => {
    const lib = L.setDetails(base, "maybe", details, undefined, now);
    const why = (s: string) => L.match(lib, lib.albums.maybe!, s)?.why;
    expect(why("married child")).toBe("Song: Married with Children");
    expect(why("oasis morris")).toBe("Producer: Owen Morris");
    expect(why("creation")).toBe("Label: Creation");
    // Words scattered over different songs and people don't count.
    expect(L.match(lib, lib.albums.maybe!, "married morris")).toBeNull();
    expect(L.match(lib, lib.albums.maybe!, "definitely")).toEqual({});
  });
  it("asks for details once, and again for the edition whose barcode was photographed", () => {
    expect(L.dueDetails(base, now).sort()).toEqual(["maybe", "morning"]);
    let lib = L.setDetails(L.setDetails(base, "maybe", details, undefined, now), "morning", undefined, undefined, now);
    expect(L.dueDetails(lib, now)).toEqual([]);
    lib = L.addOwned(lib, { ...maybe, release: "uk-cd" }, now);
    expect(L.dueDetails(lib, now)).toEqual(["maybe"]);
    expect(L.dueDetails(L.setDetails(lib, "maybe", details, "uk-cd", now), now)).toEqual([]);
  });
  it("keeps one device's details and another's notes, and survives being saved", () => {
    const phone = L.setNote(L.setNote(base, "maybe", "price", "£3", now + 5), "maybe", "condition", "Good", now + 6);
    const mac = L.setDetails(base, "maybe", details, undefined, now + 1);
    const both = L.mergeLibraries(phone, mac);
    expect(L.writeLibrary(L.mergeLibraries(mac, phone))).toBe(L.writeLibrary(both));
    expect(both.albums.maybe).toMatchObject({ price: "£3", condition: "Good", details });
    expect(L.writeLibrary(L.readLibrary(L.writeLibrary(both)))).toBe(L.writeLibrary(both));
  });
  it("still reads a version 1 library", () => {
    expect(Object.keys(L.readLibrary(L.writeLibrary(base).replace('"version":2', '"version":1')).albums)).toHaveLength(2);
  });
});
