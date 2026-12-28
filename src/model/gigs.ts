/** Concerts by the artists in the library: read from Ticketmaster's answers, and listed by how far away they are. */
import { hasDiscography } from "./library";
import { plain } from "./text";
import type { Artist, Library } from "./types";

export interface Gig {
  id: string;
  /** What the event's called: often just the artist, or a festival. */
  name: string;
  url: string;
  /** "2027-03-12", and "19:30" when it's known. */
  date: string;
  time?: string;
  postponed?: boolean;
  /** When tickets go on sale, as "2027-01-08". */
  onSale?: string;
  venue: string;
  city: string;
  lat?: number;
  lon?: number;
}
export interface Place {
  name: string;
  lat: number;
  lon: number;
}
/** What was found for each artist, and when. */
export type KeptGigs = Record<string, { at: number; gigs: Gig[] }>;

interface Event {
  id?: string;
  name?: string;
  url?: string;
  dates?: { start?: { localDate?: string; localTime?: string; dateTBA?: boolean; dateTBD?: boolean; timeTBA?: boolean; noSpecificTime?: boolean }; status?: { code?: string } };
  sales?: { public?: { startDateTime?: string } };
  _embedded?: { venues?: { name?: string; city?: { name?: string }; location?: { latitude?: string; longitude?: string } }[]; attractions?: { name?: string }[] };
}
export interface EventAnswer {
  _embedded?: { events?: Event[] };
}

/** A name for comparing: "The Lanterns (UK)" is the same as "Lanterns". */
const bare = (name: string): string => plain(name.replace(/\([^)]*\)/g, " ")).replace(/^the (?=.)/, "");

const degrees = (s: string | undefined): number | undefined => (Number(s) ? Number(s) : undefined);

/** The concerts in an answer that really are by this artist. A search also finds tribute acts and others with a name like it. */
export function readGigs(answer: EventAnswer, artist: string): Gig[] {
  const wanted = bare(artist);
  const gigs = new Map<string, Gig>();
  for (const e of answer._embedded?.events ?? []) {
    const { start, status } = e.dates ?? {};
    const acts = e._embedded?.attractions?.map((a) => bare(a.name ?? "")) ?? [];
    const by = acts.length ? acts.includes(wanted) : bare(e.name ?? "") === wanted;
    if (!by || !e.id || !e.name || !/^https?:/.test(e.url ?? "") || !start?.localDate || start.dateTBA || start.dateTBD || /^cancell?ed$/.test(status?.code ?? "")) continue;
    const venue = e._embedded?.venues?.[0];
    const gig: Gig = { id: e.id, name: e.name, url: e.url!, date: start.localDate, venue: venue?.name ?? "", city: venue?.city?.name ?? "" };
    if (start.localTime && !start.timeTBA && !start.noSpecificTime) gig.time = start.localTime.slice(0, 5);
    if (status?.code === "postponed") gig.postponed = true;
    const sale = e.sales?.public?.startDateTime;
    if (sale) gig.onSale = sale.slice(0, 10);
    const lat = degrees(venue?.location?.latitude);
    const lon = degrees(venue?.location?.longitude);
    if (lat !== undefined && lon !== undefined) Object.assign(gig, { lat, lon });
    // One night can be listed several times over, for VIP packages and resold tickets. The plainest name is the concert itself.
    const night = `${gig.date} ${plain(gig.venue)}`;
    const other = gigs.get(night);
    if (!other || gig.name.length < other.name.length) gigs.set(night, gig);
  }
  return [...gigs.values()];
}

/** How far apart two places are, in miles as the crow flies. */
export function milesBetween(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 3959 * Math.asin(Math.sqrt(h));
}

/** The artists whose concerts are looked for: the ones the person has a CD by. */
export function gigArtists(lib: Library): Artist[] {
  const ids = new Set(Object.values(lib.albums).flatMap((a) => (a.owned && hasDiscography(a.artist) ? [a.artist] : [])));
  return [...ids].flatMap((id) => lib.artists[id] ?? []).sort((a, b) => a.sort.localeCompare(b.sort));
}

/** Which of them haven't been looked up since `before`. */
export const dueGigs = (lib: Library, kept: KeptGigs, before: number): Artist[] => gigArtists(lib).filter((a) => (kept[a.id]?.at ?? 0) < before);

export interface ListedGig extends Gig {
  artists: Artist[];
  miles?: number;
}

/** Every concert still to come, soonest first and then nearest. One several of the artists play at is listed once. */
export function listGigs(lib: Library, kept: KeptGigs, place: Place, today: string): ListedGig[] {
  const listed = new Map<string, ListedGig>();
  for (const artist of gigArtists(lib)) {
    for (const g of kept[artist.id]?.gigs ?? []) {
      const known = listed.get(g.id);
      if (known) known.artists.push(artist);
      else if (g.date >= today) {
        const { lat, lon } = g;
        listed.set(g.id, { ...g, artists: [artist], ...(lat !== undefined && lon !== undefined ? { miles: milesBetween(place, { lat, lon }) } : {}) });
      }
    }
  }
  return [...listed.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.miles ?? 1e4) - (b.miles ?? 1e4));
}

/** The ones within so many miles; 0 = anywhere. */
export const nearby = (gigs: ListedGig[], within: number): ListedGig[] => (within ? gigs.filter((g) => g.miles !== undefined && g.miles <= within) : gigs);

interface FoundPlace {
  code?: string;
  name_1?: string;
  local_type?: string;
  county_unitary?: string | null;
  district_borough?: string | null;
  latitude?: number;
  longitude?: number;
}
export interface TownChoice extends Place {
  id: string;
  /** "Fife": tells apart two of the same name. */
  county: string;
}
const SIZES = ["City", "Town", "Suburban Area", "Village"];

/** Towns that fit what was typed, the biggest first. */
export function readTowns(found: FoundPlace[] | null | undefined, typed: string): TownChoice[] {
  const size = (p: FoundPlace) => {
    const n = SIZES.findIndex((s) => p.local_type?.includes(s));
    return n < 0 ? SIZES.length : n;
  };
  const exact = (p: FoundPlace) => (plain(p.name_1 ?? "") === plain(typed) ? 0 : 1);
  return (found ?? [])
    .filter((p) => p.name_1 && p.latitude !== undefined && p.longitude !== undefined)
    .sort((a, b) => exact(a) - exact(b) || size(a) - size(b))
    .map((p) => ({ id: p.code ?? `${p.latitude},${p.longitude}`, name: p.name_1!, county: p.county_unitary || p.district_borough || "", lat: p.latitude!, lon: p.longitude! }));
}
