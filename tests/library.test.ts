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
  it("lists the places CDs were bought, the most used first, once each", () => {
    let lib = listed(shelf());
    lib = L.addOwned(lib, album("whole", "Whole Story", "1997-08-21"), now);
    lib = L.setOwned(lib, "maybe", true, now);
    for (const [id, place] of [["morning", "Amazon"], ["maybe", "eBay"], ["whole", "eBay "]] as const) lib = L.setNote(lib, id, "bought", place, now);
    expect(L.placesBought(lib)).toEqual(["eBay", "Amazon"]);
    expect(L.placesBought(L.setOwned(L.setOwned(lib, "maybe", false, now), "whole", false, now))).toEqual(["Amazon"]);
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
    const lib = L.setCover(L.setNote(listed(shelf()), "morning", "notes", "Signed", now), "maybe", { photo: 5 }, now);
    expect(L.writeLibrary(L.readLibrary(L.writeLibrary(lib)))).toBe(L.writeLibrary(lib));
  });
  it("refuses other files in plain words", () => {
    expect(() => L.readLibrary("hello")).toThrow("isn't a JuraCD library");
    expect(() => L.readLibrary('{"format":"juracd","version":6,"artists":[],"albums":[]}')).toThrow("newer JuraCD");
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
  const find = (s: string) => Object.values(lib.albums).filter((a) => L.search(lib, [a], s).albums.size).map((a) => a.id).sort();
  it("finds the nearest when nothing's spelt like that", () => {
    const all = Object.values(lib.albums);
    expect(L.search(lib, all, "abbey")).toMatchObject({ near: false });
    for (const slip of ["abby raod", "beetles", "abbeyroad"]) {
      const { albums, near } = L.search(lib, all, slip);
      expect([slip, [...albums.keys()], near]).toEqual([slip, ["abbey"], true]);
    }
    expect(L.search(lib, all, "zzzzzz")).toEqual({ albums: new Map(), near: false });
    expect(L.named("The Beatles", "beetles", false)).toBe(false);
    expect(L.named("The Beatles", "beetles", true)).toBe(true);
  });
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
  it("still reads older libraries", () => {
    for (const v of [1, 2, 3, 4]) expect(Object.keys(L.readLibrary(L.writeLibrary(base).replace('"version":5', `"version":${v}`)).albums)).toHaveLength(2);
  });
});

describe("putting the library in order", () => {
  const by = (id: string, title: string, date: string, name: string, sort: string) => album(id, title, date, { artistId: name, artistName: name, artistSort: sort });
  let lib = L.emptyLibrary();
  [by("wall", "The Wall", "1979", "Pink Floyd", "Pink Floyd"), by("low", "Low", "1977", "David Bowie", "Bowie, David"), by("heroes", "Heroes", "1977-10", "David Bowie", "Bowie, David"), by("demo", "Demo", "", "Zed", "Zed")].forEach(
    (a, i) => (lib = L.addOwned(lib, a, now + i)),
  );
  const sorted = (how: L.SortBy) => L.sortAlbums(lib, Object.values(lib.albums), how).map((a) => a.id);
  const people = (how: L.ArtistSort) => L.sortArtists(L.artistRows(lib, now), how).map((r) => r.artist.name);
  it("sorts albums each way", () => {
    expect(sorted("artist")).toEqual(["low", "heroes", "wall", "demo"]);
    expect(sorted("artist-z")).toEqual(["demo", "wall", "low", "heroes"]);
    expect(sorted("title")).toEqual(["demo", "heroes", "low", "wall"]);
    expect(sorted("title-z")).toEqual(["wall", "low", "heroes", "demo"]);
    expect(sorted("year")).toEqual(["low", "heroes", "wall", "demo"]);
    expect(sorted("year-new")).toEqual(["wall", "heroes", "low", "demo"]);
    expect(sorted("added")).toEqual(["demo", "heroes", "low", "wall"]);
  });
  it("puts the latest wish first", () => {
    let wished = L.emptyLibrary();
    [by("low", "Low", "1977", "David Bowie", "Bowie, David"), by("wall", "The Wall", "1979", "Pink Floyd", "Pink Floyd")].forEach((a, i) => (wished = L.addWanted(wished, a, now + i)));
    expect(L.sortAlbums(wished, L.wishes(wished), "added").map((a) => a.id)).toEqual(["wall", "low"]);
  });
  it("sorts artists each way", () => {
    expect(people("name")).toEqual(["David Bowie", "Pink Floyd", "Zed"]);
    expect(people("name-z")).toEqual(["Zed", "Pink Floyd", "David Bowie"]);
    expect(people("most")).toEqual(["David Bowie", "Pink Floyd", "Zed"]);
    expect(people("added")).toEqual(["Zed", "David Bowie", "Pink Floyd"]);
  });
});

describe("chosen pictures", () => {
  it("are kept when saved, and reach the other device with whatever it found", () => {
    const start = shelf();
    const phone = L.setArtistPhoto(L.setCover(start, "morning", { cover: "japan" }, now + 1), "oasis", { picked: "Oasis live.jpg" }, now + 1);
    const mac = L.setFoundPicture(start, "oasis", "Oasis.jpg", now + 5);
    const both = L.mergeLibraries(phone, mac);
    expect(L.writeLibrary(L.mergeLibraries(mac, phone))).toBe(L.writeLibrary(both));
    const read = L.readLibrary(L.writeLibrary(both));
    expect(read.artists.oasis).toMatchObject({ picked: "Oasis live.jpg", picture: "Oasis.jpg" });
    expect(read.albums.morning!.cover).toBe("japan");
  });
  it("replace one another, and can go back to the usual", () => {
    const own = L.setArtistPhoto(L.setArtistPhoto(shelf(), "oasis", { picked: "a.jpg" }, now), "oasis", { photo: 7 }, now + 1);
    expect(own.artists.oasis).toMatchObject({ photo: 7 });
    expect(own.artists.oasis!.picked).toBeUndefined();
    expect(L.setArtistPhoto(own, "oasis", {}, now + 2).artists.oasis!.photo).toBeUndefined();
  });

  it("lets an album's cover stand for the artist", () => {
    const lib = L.setArtistPhoto(shelf(), "oasis", { picked: L.coverOf("morning") }, now);
    expect(L.pickedAlbum(lib.artists.oasis!)).toBe("morning");
    expect(L.pickedAlbum({ picked: "Oasis live.jpg" })).toBeUndefined();
    expect(L.pickedAlbum({ picked: L.coverOf("morning"), photo: 7 })).toBeUndefined();
    const cover = L.setCover(L.setCover(shelf(), "morning", { photo: 7 }, now), "morning", { cover: "japan" }, now + 1);
    expect(cover.albums.morning!.photo).toBeUndefined();
  });
  it("are looked for once for each artist with a CD", () => {
    const lib = shelf();
    expect(L.duePictures(lib, now)).toEqual(["oasis"]);
    expect(L.duePictures(L.setFoundPicture(lib, "oasis", undefined, now), now + DAY)).toEqual([]);
  });
});

describe("the wish list", () => {
  const soon = album("soon", "Not Yet", "2027-03-05");
  const blur = album("parklife", "Parklife", "1994", { artistId: "blur", artistName: "Blur", artistSort: "Blur" });
  it("holds albums, even by an artist with no CDs, until they're owned", () => {
    let lib = L.addWanted(L.setWanted(listed(shelf()), "maybe", true, now), blur, now);
    expect(L.wishes(lib).map((a) => a.id).sort()).toEqual(["maybe", "parklife"]);
    expect(L.artistRows(lib, now).find((r) => r.artist.id === "blur")).toMatchObject({ owned: [], wanted: 1, ordered: 0 });
    expect(L.artistRows(L.setOrdered(lib, "parklife", true, now), now).find((r) => r.artist.id === "blur")).toMatchObject({ owned: [], wanted: 0, ordered: 1 });
    expect(L.removeArtist(lib, "blur", now)).toBe(lib);
    lib = L.addOwned(L.setOwned(lib, "maybe", true, now + 1), blur, now + 1);
    expect(L.wishes(lib)).toEqual([]);
    expect(L.setWanted(lib, "maybe", true, now + 2)).toBe(lib);
  });
  it("settles an alert, and mentions an album on the day it's out, whoever it's by", () => {
    let lib = L.setWanted(L.mergeCatalogue(shelf(), [soon], ["oasis"], [], now), "soon", true, now);
    expect(L.alerts(lib, now)).toEqual([]);
    expect(L.upcoming(lib, now)).toHaveLength(1);
    lib = L.setOwned(lib, "morning", false, now);
    expect(L.alerts(lib, new Date(2027, 2, 6).getTime()).map((a) => a.id)).toEqual(["soon"]);
  });
  it("lists such an artist's albums but doesn't look for new ones", () => {
    const lib = L.addWanted(L.emptyLibrary(), blur, now);
    expect(L.dueChecks(lib, now).full).toEqual(["blur"]);
    expect(L.dueChecks(L.mergeCatalogue(lib, [], ["blur"], [], now), now + DAY)).toEqual({ full: [], quick: [] });
    expect(L.dueDetails(lib, now)).toEqual(["parklife"]);
  });
  it("is saved and shared, and a wish brings back an artist removed on another device", () => {
    const base = L.setOwned(listed(shelf()), "morning", false, now);
    const wished = L.setWanted(base, "maybe", true, now + 1);
    const both = L.mergeLibraries(L.removeArtist(base, "oasis", now + 5), wished);
    expect(both.artists.oasis!.removed).toBeFalsy();
    expect(L.readLibrary(L.writeLibrary(both)).albums.maybe!.wanted).toBe(now + 1);
  });
  it("remembers what's been ordered until it arrives or is no longer wished for", () => {
    const base = L.setOwned(listed(shelf()), "morning", false, now);
    expect(L.setOrdered(base, "maybe", true, now)).toBe(base);
    const lib = L.setOrdered(L.setWanted(base, "maybe", true, now + 1), "maybe", true, now + 2);
    expect(L.readLibrary(L.writeLibrary(L.mergeLibraries(base, lib))).albums.maybe).toMatchObject({ wanted: now + 1, ordered: now + 2 });
    expect(L.setOrdered(lib, "maybe", false, now + 3).albums.maybe!.ordered).toBeUndefined();
    expect(L.setOwned(lib, "maybe", true, now + 3).albums.maybe!.ordered).toBeUndefined();
    expect(L.setWanted(lib, "maybe", false, now + 3).albums.maybe!.ordered).toBeUndefined();
  });
  it("brings in an artist only being looked at, with all their albums, keeping what's here", () => {
    const peek = L.mergeCatalogue(L.addWanted(L.emptyLibrary(), blur, now), [{ ...morning, artistId: "blur" }], ["blur"], [], now);
    const lib = L.adoptArtist(shelf(), L.setWanted(peek, "parklife", false, now), "blur", now + 1);
    expect(lib.albums.parklife).toMatchObject({ artist: "blur", owned: false });
    expect(lib.albums.morning).toMatchObject({ artist: "oasis", owned: true });
    expect(lib.artists.blur!.full).toBe(now);
  });
});

describe("having a CD already", () => {
  it("knows it by its catalogue number, or by name when added by hand", () => {
    const lib = L.addOwned(shelf(), album("own-1", "Demo Tape", "", { artistId: "own-a", artistName: "The Cousins" }), now);
    expect(L.ownedAlready(lib, morning)?.id).toBe("morning");
    expect(L.ownedAlready(lib, album("x", "Demo tape", "2011", { artistName: "The Cousins" }))?.id).toBe("own-1");
    // Another album in the catalogue with the same name isn't the same album.
    expect(L.ownedAlready(lib, { ...morning, id: "other" })).toBeUndefined();
    expect(L.ownedAlready(L.setOwned(lib, "morning", false, now), morning)).toBeUndefined();
  });
});
