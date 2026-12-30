/**
 * MusicBrainz, the free and open music encyclopaedia: which albums exist, who
 * made them and when. It allows one request a second, so requests queue here;
 * ones somebody is waiting for go first.
 */
import { pickRelease, readDetails, type ArtistAnswer, type Release } from "../model/details";
import { hasDiscography } from "../model/library";
import type { LinkedEdition } from "../model/listen";
import type { Album, AlbumDetails, FoundAlbum, FoundArtist, Kind } from "../model/types";

const API = "https://musicbrainz.org/ws/2/";
const GAP = 1100;
const BUSY_TRIES = 14;

interface Job {
  url: string;
  /** Lets a question nobody needs answered any more be dropped before it's sent. */
  signal?: AbortSignal;
  resolve: (v: unknown) => void;
  reject: (e: unknown) => void;
}
const waiting: { now: Job[]; later: Job[] } = { now: [], later: [] };
let running = false;

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The music service couldn't be reached or is too busy. */
export class ServiceError extends Error {
  /** The catalogue answered, and hasn't got it. */
  gone = false;
}

async function ask({ url, signal }: Job): Promise<unknown> {
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    let res: Response;
    try {
      res = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(20_000) });
    } catch {
      if (attempt < 1) {
        await pause(GAP);
        continue;
      }
      throw new ServiceError("Couldn't reach the music catalogue. Check your internet connection and try again.");
    }
    if (res.ok) return res.json();
    // It's often busy for a second or two at a time, and says to ask again after one.
    if ((res.status === 503 || res.status === 429) && attempt < BUSY_TRIES) {
      await pause(GAP * Math.min(2.5, 1 + attempt / 4));
      continue;
    }
    if (res.status === 404 || res.status === 400) throw Object.assign(new ServiceError("The music catalogue hasn't got that."), { gone: true });
    throw new ServiceError(`The music catalogue is busy or not working just now (${res.status}). Try again in a minute.`);
  }
}

async function run() {
  if (running) return;
  running = true;
  for (let job = waiting.now.shift() ?? waiting.later.shift(); job; job = waiting.now.shift() ?? waiting.later.shift()) {
    if (job.signal?.aborted) {
      job.reject(job.signal.reason);
      continue;
    }
    const started = Date.now();
    await ask(job).then(job.resolve, job.reject);
    await pause(Math.max(0, GAP - (Date.now() - started)));
  }
  running = false;
}

function get<T>(path: string, params: Record<string, string>, background = false, signal?: AbortSignal): Promise<T> {
  const url = `${API}${path}?${new URLSearchParams({ ...params, fmt: "json" })}`;
  return new Promise<T>((resolve, reject) => {
    (background ? waiting.later : waiting.now).push({ url, signal, resolve: resolve as (v: unknown) => void, reject });
    void run();
  });
}

// ---------------------------------------------------------------- reading answers

interface Credit {
  name?: string;
  artist?: { id: string; name: string; "sort-name"?: string };
}
export interface ReleaseGroup {
  id: string;
  title: string;
  "first-release-date"?: string;
  "primary-type"?: string | null;
  "secondary-types"?: string[];
  "artist-credit"?: Credit[];
}

export function kindOf(primary?: string | null, secondary: string[] = []): Kind {
  if (secondary.includes("Live")) return "live";
  if (secondary.includes("Compilation")) return "compilation";
  // Soundtracks are albums to a collector; remixes, demos, interviews and the like aren't.
  if (secondary.some((s) => s !== "Soundtrack")) return "other";
  if (primary === "Album") return "studio";
  if (primary === "EP") return "ep";
  if (primary === "Single") return "single";
  return "other";
}

export function toFound(g: ReleaseGroup, credits = g["artist-credit"]): FoundAlbum | null {
  const artist = credits?.[0]?.artist;
  if (!artist || !g.id || !g.title) return null;
  return {
    id: g.id,
    title: g.title,
    date: g["first-release-date"] ?? "",
    kind: kindOf(g["primary-type"], g["secondary-types"]),
    artistId: artist.id,
    artistName: artist.name,
    artistSort: artist["sort-name"] ?? artist.name,
  };
}

const allFound = (groups: ReleaseGroup[] = []) => groups.map((g) => toFound(g)).filter((x): x is FoundAlbum => !!x);

/** A word made safe for MusicBrainz's search language. */
const term = (w: string) => `"${w.replace(/["\\]/g, " ")}"`;

// ---------------------------------------------------------------- questions

/** Albums where every word is in the title or the artist's name. */
export async function searchAlbums(words: string[], background = false): Promise<FoundAlbum[]> {
  if (!words.length) return [];
  const query = words.map((w) => `(releasegroup:${term(w)} OR artist:${term(w)})`).join(" AND ");
  const r = await get<{ "release-groups"?: ReleaseGroup[] }>("release-group", { query, limit: "50" }, background);
  return allFound(r["release-groups"]);
}

/** Albums with at least one of the words in the title and one in the artist's name: for words read off a photo. */
export async function searchLoosely(words: string[], background = false): Promise<FoundAlbum[]> {
  if (!words.length) return [];
  const any = words.map(term).join(" OR ");
  const r = await get<{ "release-groups"?: ReleaseGroup[] }>("release-group", { query: `artist:(${any}) AND releasegroup:(${any})`, limit: "100" }, background);
  return allFound(r["release-groups"]);
}

interface ArtistEntry {
  id: string;
  name: string;
  "sort-name"?: string;
  disambiguation?: string;
  area?: { name?: string } | null;
}
const toArtist = (a: ArtistEntry): FoundArtist => ({ id: a.id, name: a.name, sort: a["sort-name"] ?? a.name, about: a.disambiguation || a.area?.name });

export async function searchArtists(words: string[], any = false): Promise<FoundArtist[]> {
  if (!words.length) return [];
  const r = await get<{ artists?: ArtistEntry[] }>("artist", {
    query: `artist:(${words.map(term).join(any ? " OR " : " AND ")})`,
    limit: "10",
  });
  return (r.artists ?? []).map(toArtist);
}

/** A word as typed so far: itself, the start of a longer one, or one a couple of letters different. The words must be plain letters and digits. */
const near = (w: string) => [w, ...(w.length > 1 ? [`${w}*`] : []), ...(w.length > 3 ? [`${w}~`] : [])].join(" OR ");

/** Artists whose names have something like any of these words, the best known first. */
export async function artistsNear(words: string[], signal?: AbortSignal): Promise<FoundArtist[]> {
  const r = await get<{ artists?: ArtistEntry[] }>("artist", { query: `artist:(${words.map(near).join(" OR ")})`, limit: "100" }, false, signal);
  return (r.artists ?? []).map(toArtist);
}

/** Albums with something like every one of these words in the title or the artist's name. */
export async function albumsNear(words: string[], signal?: AbortSignal): Promise<FoundAlbum[]> {
  const all = words.map((w) => `+(releasegroup:(${near(w)}) OR artist:(${near(w)}))`).join(" ");
  // Ones with many editions are the ones most people mean.
  const query = `${all} +primarytype:(album OR ep) releases:[10 TO *]^4 releases:[30 TO *]^4`;
  const r = await get<{ "release-groups"?: ReleaseGroup[] }>("release-group", { query, limit: "100" }, false, signal);
  return allFound(r["release-groups"]);
}

export const artistById = async (id: string): Promise<FoundArtist> => toArtist(await get<ArtistEntry>(`artist/${id}`, {}));

/** The album with this barcode. American codes are 12 digits; the same code is often written with a 0 in front. */
export async function findByBarcode(code: string): Promise<FoundAlbum[]> {
  const digits = code.replace(/\D/g, "");
  const forms = new Set([digits, digits.replace(/^0+/, ""), digits.padStart(12, "0"), digits.padStart(13, "0")]);
  const r = await get<{ releases?: { id: string; "artist-credit"?: Credit[]; "release-group"?: ReleaseGroup }[] }>("release", {
    query: [...forms].map((f) => `barcode:${f}`).join(" OR "),
    limit: "10",
  });
  const found = new Map<string, FoundAlbum>();
  for (const rel of r.releases ?? []) {
    const f = rel["release-group"] && toFound(rel["release-group"], rel["artist-credit"]);
    if (f && !found.has(f.id)) found.set(f.id, { ...f, release: rel.id });
  }
  return [...found.values()];
}

/** The catalogue's details of one album (a barcode search leaves out its date). */
export async function albumDetails(id: string): Promise<FoundAlbum | null> {
  return toFound(await get<ReleaseGroup>(`release-group/${id}`, { inc: "artist-credits" }));
}

/** Line-ups asked for since the app was opened: a shelf often has several CDs by one band. */
const lineUps = new Map<string, Promise<ArtistAnswer>>();

/** Who's on an album, who made it, its label, genre and songs. */
export async function fetchDetails(album: Pick<Album, "id" | "artist" | "date" | "release">, background = false): Promise<AlbumDetails> {
  let id = album.release;
  if (!id) {
    const r = await get<{ releases?: Release[] }>("release", { "release-group": album.id, status: "official", inc: "labels+media", limit: "100" }, background);
    id = pickRelease(r.releases ?? [])?.id;
  }
  const release = id
    ? await get<Release>(`release/${id}`, { inc: "recordings+labels+release-groups+genres+artist-rels+recording-level-rels+work-rels+work-level-rels" }, background)
    : undefined;
  let artist: ArtistAnswer | undefined;
  if (hasDiscography(album.artist)) {
    let asked = lineUps.get(album.artist);
    if (!asked) {
      asked = get<ArtistAnswer>(`artist/${album.artist}`, { inc: "artist-rels+genres" }, background);
      lineUps.set(album.artist, asked);
      asked.catch(() => lineUps.delete(album.artist));
    }
    artist = await asked;
  }
  return readDetails(release, artist, album.date);
}

export interface Edition {
  id: string;
  country?: string;
  date?: string;
}
/** An album's editions that have a cover of their own. */
export async function editionsWithCovers(albumId: string): Promise<Edition[]> {
  const r = await get<{ releases?: (Edition & { "cover-art-archive"?: { front?: boolean } })[] }>("release", { "release-group": albumId, limit: "100" });
  return (r.releases ?? []).filter((x) => x["cover-art-archive"]?.front);
}

/** An album's editions with the web addresses known for each, such as where to listen. */
export async function editionLinks(albumId: string, signal?: AbortSignal): Promise<LinkedEdition[]> {
  const r = await get<{ releases?: LinkedEdition[] }>("release", { "release-group": albumId, inc: "url-rels", limit: "100" }, false, signal);
  return r.releases ?? [];
}

/** Everything an artist has officially released as an album or EP. */
export async function discography(artist: FoundArtist, background = false): Promise<FoundAlbum[]> {
  const out: FoundAlbum[] = [];
  for (let offset = 0; offset < 1000; offset += 100) {
    const r = await get<{ "release-groups"?: ReleaseGroup[]; "release-group-count"?: number }>(
      "release-group",
      { artist: artist.id, type: "album|ep", "release-group-status": "website-default", limit: "100", offset: String(offset) },
      background,
    );
    const page = r["release-groups"] ?? [];
    const credit: Credit[] = [{ artist: { id: artist.id, name: artist.name, "sort-name": artist.sort } }];
    for (const g of page) {
      const f = toFound(g, credit);
      if (f) out.push(f);
    }
    if (!page.length || offset + page.length >= (r["release-group-count"] ?? 0)) break;
  }
  return out;
}

/** How many artists one "anything new?" question covers. */
export const ARTISTS_AT_ONCE = 20;

/** Official albums and EPs by any of these artists dated on or after `since`. */
export async function newReleases(artistIds: string[], since: string): Promise<FoundAlbum[]> {
  const query = `(${artistIds.map((id) => `arid:${id}`).join(" OR ")}) AND firstreleasedate:[${since} TO *] AND status:official AND (primarytype:album OR primarytype:ep)`;
  const out: FoundAlbum[] = [];
  for (let offset = 0; offset < 300; offset += 100) {
    const r = await get<{ "release-groups"?: ReleaseGroup[]; count?: number }>("release-group", { query, limit: "100", offset: String(offset) }, true);
    const page = r["release-groups"] ?? [];
    for (const g of page) {
      // A joint album counts for whichever of our artists is on it.
      const credit = g["artist-credit"]?.find((c) => c.artist && artistIds.includes(c.artist.id));
      const f = credit && toFound(g, [credit]);
      if (f) out.push(f);
    }
    if (!page.length || offset + page.length >= (r.count ?? 0)) break;
  }
  return out;
}
