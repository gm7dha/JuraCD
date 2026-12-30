import { describe, expect, it } from "vitest";

import { addTips, bestMatch, matched, mergePicks, nextToFind, putBack, readList, readPicks, readTips, sections, shortTitle, takeOut, tipKey, withoutAddresses, writePicks } from "../src/model/pitchfork";
import type { FoundAlbum } from "../src/model/types";

const album = (id: string, title: string, artistName: string, kind: FoundAlbum["kind"] = "studio", date = "2026-05-01"): FoundAlbum => ({ id, title, artistName, artistSort: artistName, artistId: `a-${artistName}`, kind, date });

const LIST = `Here are the albums I found:

**R&B / soul**
- Mossy Vale – *wor$t week in leeds*
- Nell Farrow – *You, Me & My Dog (Deluxe)*

Electronic / experimental
• Quill – Untold
• Harbour Lights - PROXIMA: Part 2
1. The Paper Lanterns — Love’s Lamp`;

describe("reading a list", () => {
  it("takes artists, albums and headings from a list, however it was copied", () => {
    const { tips, sure } = readList(LIST);
    expect(sure).toBe(true);
    expect(tips).toEqual([
      { artist: "Mossy Vale", title: "wor$t week in leeds", genre: "R&B / soul" },
      { artist: "Nell Farrow", title: "You, Me & My Dog (Deluxe)", genre: "R&B / soul" },
      { artist: "Quill", title: "Untold", genre: "Electronic / experimental" },
      { artist: "Harbour Lights", title: "PROXIMA: Part 2", genre: "Electronic / experimental" },
      { artist: "The Paper Lanterns", title: "Love’s Lamp", genre: "Electronic / experimental" },
    ]);
  });
  it("keeps hyphens inside names, and lists an album once", () => {
    expect(readList("Jay-Bee - Re-Entry\nJAY-BEE – Re-entry (Deluxe Edition)").tips).toEqual([{ artist: "Jay-Bee", title: "Re-Entry" }]);
  });
  it("isn't sure about an email, but finds its plain lines", () => {
    const { tips, sure } = readList(`From: Pitchfork <news@example.com>
Subject: 9 New Albums You Should Listen to Now: Quill, Mossy Vale
Date: Friday

With so much good music being released all the time, it can be hard to know what to hear first.
Every week we round up new arrivals - and there are plenty of them - on the streaming services.
Quill: Untold [Lochside]
The quiet duo return with a record of slow songs about the sea, made at home over two winters.
Read more: here
Mossy Vale: Low Water
You are receiving this because you signed up.
Unsubscribe`);
    expect(sure).toBe(false);
    expect(tips.map((t) => t.artist)).toEqual(["Quill", "Mossy Vale"]);
  });
  it("finds nothing in ordinary writing", () => {
    expect(readList("Hello, how are you? See you on Friday.").tips).toEqual([]);
    expect(readList("").sure).toBe(false);
  });
  it("reads a helper's answer, and nothing from nonsense", () => {
    expect(readTips('{"albums":[{"artist":" Quill ","title":"Untold","genre":""},{"artist":"","title":"x"},null,{"artist":"QUILL","title":"Untold EP"}]}')).toEqual([{ artist: "Quill", title: "Untold" }]);
    expect(readTips("sorry")).toEqual([]);
  });
  it("leaves out addresses before anything is sent", () => {
    expect(withoutAddresses("Hi someone@example.com, see <https://example.com/u?id=1> now")).toBe("Hi see now");
  });
});

describe("finding the album", () => {
  const tip = { artist: "Nell Farrow", title: "You, Me & My Dog (Deluxe)" };
  it("needs both names to fit, and prefers a proper album to its single", () => {
    const found = [album("s", "You, Me & My Dog", "Nell Farrow", "single"), album("x", "You, Me & My Dog", "Someone Else"), album("ok", "You, Me and My Dog", "Nell Farrow"), album("no", "My Dog", "Nell Farrow")];
    expect(bestMatch(found, tip)?.id).toBe("ok");
    expect(bestMatch([found[1]!, found[3]!], tip)).toBeNull();
  });
  it("allows for two artists on one album, and odd spellings", () => {
    expect(bestMatch([album("ok", "Untold", "Quill")], { artist: "Quill & Mossy Vale", title: "Untold" })?.id).toBe("ok");
    expect(bestMatch([album("ok", "WOR$T WEEK IN LEEDS", "Mossy Vale")], { artist: "Mossy Vale", title: "wor$t week in leeds" })?.id).toBe("ok");
  });
  it("shortens titles without losing them", () => {
    expect(["Untold (Deluxe)", "Anomaly EP", "EP", "Songs (For Dogs)"].map(shortTitle)).toEqual(["Untold", "Anomaly", "EP", "Songs (For Dogs)"]);
  });
});

describe("the list", () => {
  const tips = readList(LIST).tips;
  const { picks } = addTips({}, tips, 1000);
  const quill = tipKey({ artist: "Quill", title: "Untold" });

  it("keeps headings and order, the newest email first", () => {
    const later = addTips(picks, [{ artist: "New Band", title: "Newer", genre: "electronic / Experimental" }, tips[0]!], 2000);
    expect(later.fresh).toBe(1);
    const s = sections(later.picks);
    expect(s.map((x) => x.name)).toEqual(["electronic / Experimental", "R&B / soul"]);
    expect(s[0]!.picks.map((p) => p.pick.artist)).toEqual(["New Band", "Quill", "Harbour Lights", "The Paper Lanterns"]);
  });
  it("brings back one that was taken off when it's pasted again", () => {
    const without = takeOut(picks, quill, 2000);
    expect(sections(without).flatMap((s) => s.picks)).toHaveLength(4);
    expect(addTips(without, tips, 3000).fresh).toBe(1);
    expect(putBack(without, quill, 3000)[quill]!.gone).toBeUndefined();
  });
  it("shows one album once, though it was spelt two ways", () => {
    let two = addTips({}, [{ artist: "Quill", title: "Untold" }, { artist: "Quil", title: "Untold" }], 1).picks;
    for (const k of Object.keys(two)) two = matched(two, k, album("u", "Untold", "Quill"), 2);
    expect(sections(two)[0]!.picks).toHaveLength(1);
  });
  it("looks for each in turn, and again later for what wasn't there", () => {
    const now = 10 * 86_400_000;
    let p = addTips({}, tips.slice(0, 2), now).picks;
    const first = nextToFind(p, now)!;
    expect(p[first]!.artist).toBe("Mossy Vale");
    p = matched(p, first, null, now);
    p = matched(p, nextToFind(p, now)!, album("d", "Dog", "Nell Farrow"), now);
    expect(nextToFind(p, now)).toBeUndefined();
    expect(nextToFind(p, now + 4 * 86_400_000)).toBe(first);
  });
  it("puts two devices' lists together, whichever way round", () => {
    const mac = matched(picks, quill, album("u", "Untold", "Quill"), 5000);
    const phone = takeOut(matched(picks, quill, null, 6000), quill, 7000);
    const both = mergePicks(mac, phone);
    expect(both[quill]).toMatchObject({ gone: true, album: { id: "u" } });
    expect(writePicks(both)).toBe(writePicks(mergePicks(phone, mac)));
    expect(writePicks(readPicks(writePicks(both)))).toBe(writePicks(both));
    expect(() => readPicks('{"app":"juracd","version":2,"picks":[]}')).toThrow(/newer/);
  });
});
