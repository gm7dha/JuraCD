import { expect, it } from "vitest";

import { dueGigs, listGigs, milesBetween, nearby, readGigs, readTowns, type KeptGigs } from "../src/model/gigs";
import * as L from "../src/model/library";

const event = (id: string, name: string, date: string, more: { acts?: string[]; venue?: string; at?: [string, string]; status?: string; start?: object } = {}) => ({
  id,
  name,
  url: `https://www.ticketmaster.co.uk/event/${id}`,
  dates: { start: { localDate: date, localTime: "19:30:00", ...more.start }, status: { code: more.status ?? "onsale" } },
  sales: { public: { startDateTime: "2027-01-08T10:00:00Z" } },
  _embedded: { venues: [{ name: more.venue ?? "The Hall", city: { name: "Glasgow" }, location: more.at && { latitude: more.at[0], longitude: more.at[1] } }], ...(more.acts ? { attractions: more.acts.map((n) => ({ name: n })) } : {}) },
});
const answer = (...events: ReturnType<typeof event>[]) => ({ _embedded: { events } });

it("keeps only concerts by the artist, not tribute acts", () => {
  const gigs = readGigs(
    answer(
      event("a", "Blur", "2027-03-12", { acts: ["Blur"], at: ["55.86", "-4.25"] }),
      event("b", "Ultimate Blur Tribute", "2027-03-13", { acts: ["Blur Tribute"] }),
      event("c", "Big Weekend", "2027-07-01", { acts: ["Someone Else", "Blur (UK)"] }),
      event("d", "Blur", "2027-08-01"),
      event("e", "Blurred Vision", "2027-08-02"),
    ),
    "Blur",
  );
  expect(gigs.map((g) => g.id)).toEqual(["a", "c", "d"]);
  expect(gigs[0]).toEqual({ id: "a", name: "Blur", url: "https://www.ticketmaster.co.uk/event/a", date: "2027-03-12", time: "19:30", onSale: "2027-01-08", venue: "The Hall", city: "Glasgow", lat: 55.86, lon: -4.25 });
});

it("lists a night once, and leaves out ones cancelled or with no date", () => {
  const gigs = readGigs(
    answer(
      event("vip", "Blur - VIP Packages", "2027-03-12", { acts: ["Blur"] }),
      event("a", "Blur", "2027-03-12", { acts: ["Blur"] }),
      event("b", "Blur", "2027-03-14", { acts: ["Blur"], status: "cancelled" }),
      event("c", "Blur", "2027-03-15", { acts: ["Blur"], start: { dateTBA: true } }),
      event("d", "Blur", "2027-03-16", { acts: ["Blur"], status: "postponed", start: { timeTBA: true } }),
    ),
    "The Blur",
  );
  expect(gigs.map((g) => g.id)).toEqual(["a", "d"]);
  expect(gigs[1]).toMatchObject({ postponed: true });
  expect(gigs[1]!.time).toBeUndefined();
  expect(readGigs({}, "Blur")).toEqual([]);
});

const GLASGOW = { name: "Glasgow", lat: 55.86, lon: -4.25 };

it("measures miles", () => {
  expect(milesBetween(GLASGOW, { lat: 51.507, lon: -0.128 })).toBeGreaterThan(340);
  expect(milesBetween(GLASGOW, { lat: 51.507, lon: -0.128 })).toBeLessThan(350);
});

const now = Date.UTC(2026, 11, 28);
const found = (id: string, artist: string) => ({ id, title: id, date: "", kind: "studio" as const, artistId: artist, artistName: artist, artistSort: artist });
let lib = L.addOwned(L.addOwned(L.emptyLibrary(), found("p", "Pulp"), now), found("b", "Blur"), now);
lib = L.addWanted(lib, found("w", "Abba"), now);

it("lists what's to come, soonest first, for artists with a CD owned", () => {
  const gig = (id: string, date: string, lat?: number) => ({ id, name: id, url: "", date, venue: "", city: "", ...(lat ? { lat, lon: -4.25 } : {}) });
  const kept: KeptGigs = {
    Blur: { at: 5, gigs: [gig("past", "2026-12-01", 55.9), gig("fest", "2027-06-01", 55.9), gig("far", "2027-02-01", 51)] },
    Pulp: { at: 9, gigs: [gig("fest", "2027-06-01", 55.9), gig("nowhere", "2027-01-01")] },
    Abba: { at: 9, gigs: [gig("wished", "2027-01-01", 55.9)] },
  };
  const all = listGigs(lib, kept, GLASGOW, "2026-12-28");
  expect(all.map((g) => [g.id, g.artists.map((a) => a.id)])).toEqual([
    ["nowhere", ["Pulp"]],
    ["far", ["Blur"]],
    ["fest", ["Blur", "Pulp"]],
  ]);
  expect(nearby(all, 50).map((g) => g.id)).toEqual(["fest"]);
  expect(nearby(all, 0)).toHaveLength(3);
  expect(dueGigs(lib, kept, 7).map((a) => a.id)).toEqual(["Blur"]);
});

it("puts the town that was typed first, the biggest before the smallest", () => {
  const place = (name_1: string, local_type: string, county_unitary: string) => ({ code: name_1 + county_unitary, name_1, local_type, county_unitary, latitude: 56, longitude: -3 });
  const towns = readTowns([place("Perthy", "Village", "Shropshire"), place("Perth", "Hamlet", "Nowhere"), place("Perth", "City", "Perth and Kinross")], "perth");
  expect(towns.map((t) => `${t.name}, ${t.county}`)).toEqual(["Perth, Perth and Kinross", "Perth, Nowhere", "Perthy, Shropshire"]);
  expect(readTowns(null, "x")).toEqual([]);
});
