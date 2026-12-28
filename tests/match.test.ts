import { describe, expect, it } from "vitest";

import { isRecent, isUpcoming, longDate } from "../src/model/dates";
import { isSure, LOOK, lookAlike, lookEitherWay, rank, searchWords, textScore, turnLook } from "../src/model/match";
import { alike, editDistance, nearlyStarts, plain } from "../src/model/text";
import type { FoundAlbum } from "../src/model/types";

const make = (artistName: string, title: string): FoundAlbum => ({ id: title, title, date: "", kind: "studio", artistId: artistName, artistName, artistSort: artistName });

describe("words", () => {
  it("compares names whatever the accents, case and punctuation", () => {
    expect(plain("Sigur Rós & Björk's")).toBe("sigur ros and bjorks");
  });
  it("allows a misread letter in longer words only", () => {
    expect(alike("nevermind", "neverrnind")).toBe(true);
    expect(alike("blur", "blun")).toBe(true);
    expect(alike("abc", "abd")).toBe(false);
  });
  it("counts two letters the wrong way round as one slip", () => {
    expect(editDistance("coldplay", "coldpaly")).toBe(1);
    expect(editDistance("abcd", "badc")).toBe(2);
    expect(alike("muse", "mues")).toBe(true);
  });
  it("knows a word from its first letters, slips and all", () => {
    expect(nearlyStarts("fleetwood", "flee")).toBe(true);
    expect(nearlyStarts("fleetwood", "fletw")).toBe(true);
    expect(nearlyStarts("radiohead", "radiohaed")).toBe(true);
    expect(nearlyStarts("nirvana", "abba")).toBe(false);
    expect(nearlyStarts("the", "tha")).toBe(false);
  });
  it("leaves out words printed on every sleeve", () => {
    expect(searchWords(["COMPACT", "Disc", "The", "Nirvana", "Nevermind"])).toEqual(["nevermind", "nirvana"]);
  });
});

describe("picking the album", () => {
  const right = make("Nirvana", "Nevermind");
  const wrong = make("Nirvana", "In Utero");
  it("scores the album whose words were read highest", () => {
    const read = ["NIRVANA", "NEVERMlND", "geffen"];
    expect(textScore(right, read)).toBeGreaterThan(0.75);
    expect(textScore(right, read)).toBeGreaterThan(textScore(wrong, read) + 0.2);
  });
  it("lets the look of the cover decide when only the artist could be read", () => {
    const list = rank([
      { album: wrong, text: 0.4, look: 0.1 },
      { album: right, text: 0.4, look: 0.9 },
    ]);
    expect(list[0]!.album).toBe(right);
    expect(isSure(list)).toBe(true);
  });
  it("isn't sure between two alike", () => {
    expect(isSure([{ album: right, text: 0.9 }, { album: wrong, text: 0.88 }])).toBe(false);
    expect(isSure([])).toBe(false);
  });
  it("compares looks whatever the brightness", () => {
    const a = [10, 50, 90, 20, 70];
    expect(lookAlike(a, a.map((x) => x * 1.5 + 20))).toBeCloseTo(1);
    expect(lookAlike(a, a.map((x) => 200 - x))).toBeCloseTo(-1);
    expect(lookAlike(a, [5, 5, 5, 5, 5])).toBe(0);
  });
});

describe("dates", () => {
  const now = new Date(2026, 11, 27, 12).getTime();
  it("knows what's still to come, even from a year or a month", () => {
    expect(isUpcoming("2026-12-28", now)).toBe(true);
    expect(isUpcoming("2026-12-27", now)).toBe(false);
    expect(isUpcoming("2027", now)).toBe(true);
    expect(isUpcoming("2026", now)).toBe(false);
    expect(isUpcoming("", now)).toBe(false);
  });
  it("knows what's recent", () => {
    expect(isRecent("2026-01-10", now, 365)).toBe(true);
    expect(isRecent("2025-06", now, 365)).toBe(false);
    expect(isRecent("", now, 365)).toBe(false);
  });
  it("writes them out", () => {
    expect(longDate("1995-10-02")).toBe("2 October 1995");
    expect(longDate("1995-10")).toBe("October 1995");
    expect(longDate("1995")).toBe("1995");
  });
});

describe("a photo taken sideways", () => {
  // Bright at the top left, red down the right.
  const cover = Array.from({ length: LOOK * LOOK }, (_, i) => [i % LOOK > 5 ? 200 : 20, i < 12 ? 180 : 40, (i * 37) % 90]).flat();
  it("is turned clockwise", () => {
    const turned = turnLook(cover, 1);
    expect(turned.slice((LOOK - 1) * 3, LOOK * 3)).toEqual(cover.slice(0, 3));
    expect(turnLook(turned, 3)).toEqual(cover);
    expect(turnLook(cover, -1)).toEqual(turnLook(cover, 3));
  });
  it("matches its cover, and says how far to turn it", () => {
    for (const turn of [0, 1, 2, 3]) {
      const found = lookEitherWay([turnLook(cover, -turn)], cover);
      expect(found.turn).toBe(turn);
      expect(found.look).toBeCloseTo(1);
    }
  });
  it("counts as upright when turning makes no difference", () => {
    const rings = Array.from({ length: LOOK * LOOK }, (_, i) => Math.hypot((i % LOOK) - 3.5, Math.floor(i / LOOK) - 3.5)).flatMap((r) => [r, r, r]);
    expect(lookEitherWay([rings], rings).turn).toBe(0);
  });
});
