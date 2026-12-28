import { describe, expect, it } from "vitest";

import { pickRelease, readDetails, trackTime, type Release } from "../src/model/details";

const who = (id: string, name = id) => ({ id, name });
const release: Release = {
  id: "r",
  "label-info": [{ "catalog-number": "FOODCD 10", label: { name: "Food" } }, { label: { name: "Food" } }],
  "release-group": { "first-release-date": "1994-04-25", genres: [{ name: "britpop", count: 1 }, { name: "rock", count: 5 }] },
  relations: [{ type: "producer", artist: who("street", "Stephen Street") }],
  media: [
    {
      format: "CD",
      tracks: [
        {
          title: "Parklife",
          length: 185_400,
          recording: {
            relations: [
              { type: "producer", artist: who("street", "Stephen Street") },
              { type: "producer", attributes: ["executive"], artist: who("boss") },
              { type: "vocal", attributes: ["guest", "spoken vocals"], artist: who("phil", "Phil Daniels") },
              { type: "instrument", attributes: ["guitar (electric)"], artist: who("graham", "Graham") },
              { type: "performance", work: { relations: [{ type: "composer", artist: who("damon", "Damon") }, { type: "lyricist", artist: who("damon", "Damon") }] } },
            ],
          },
        },
      ],
    },
  ],
};
const member = (id: string, name: string, more = {}) => ({ type: "member of band", direction: "backward", artist: who(id, name), ...more });

describe("a CD's details", () => {
  it("sorts out the band, guests and crew", () => {
    const band = {
      id: "blur",
      name: "Blur",
      relations: [
        member("damon", "Damon", { attributes: ["original", "lead vocals"] }),
        member("graham", "Graham", { begin: "1988", end: "2002", ended: true }),
        member("graham", "Graham", { begin: "2009" }),
        member("early", "Left Early", { begin: "1988", end: "1990", ended: true }),
        member("late", "Joined Later", { begin: "2003" }),
        member("vague", "Left Sometime", { ended: true }),
        { ...member("other", "Another Band"), direction: "forward" },
      ],
    };
    // Found by barcode, it may not have its date yet: the edition's album has.
    expect(readDetails(release, band, "")).toEqual(readDetails(release, band, "1994-04-25"));
    expect(readDetails(release, band, "1994-04-25")).toEqual({
      labels: ["Food"],
      number: "FOODCD 10",
      genres: ["Rock", "Britpop"],
      members: [
        { name: "Damon", plays: ["lead vocals"] },
        { name: "Graham", plays: ["guitar"] },
      ],
      guests: [{ name: "Phil Daniels", plays: ["spoken vocals"] }],
      crew: [
        { job: "Producer", names: ["Stephen Street"] },
        { job: "Songwriter", names: ["Damon"] },
      ],
      tracks: [{ title: "Parklife", seconds: 185 }],
    });
  });
  it("copes with nothing known", () => {
    expect(readDetails(undefined, undefined, "")).toEqual({ labels: [], genres: [], members: [], guests: [], crew: [], tracks: [] });
  });
  it("describes the first British CD", () => {
    const r = (id: string, country: string, date: string, format: string): Release => ({ id, country, date, media: [{ format }] });
    expect(pickRelease([r("us", "US", "1994-01-01", "CD"), r("lp", "GB", "1994-01-01", "Vinyl"), r("again", "GB", "2012", "CD"), r("uk", "GB", "1994-04-25", "CD")])?.id).toBe("uk");
    expect(pickRelease([])).toBeUndefined();
  });
  it("writes times like a CD case", () => expect(trackTime(245)).toBe("4:05"));
});
