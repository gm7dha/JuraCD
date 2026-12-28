/**
 * Photos of artists from Wikimedia Commons, the free picture library behind
 * Wikipedia. Wikidata knows which entry is which MusicBrainz artist, so a photo
 * is of the right one even when two share a name.
 */
import { claimValues, readPhotos, type CommonsPhoto } from "../model/commons";

const WIKIDATA = "https://www.wikidata.org/w/api.php";
const COMMONS = "https://commons.wikimedia.org/w/api.php";
/** Most photos offered to choose from. */
const MOST = 48;
/** Fewer than this, and photos that only mention the artist are offered too. */
const FEW = 6;
/** Seconds worth waiting for a second try. */
const LONGEST_WAIT = 10;

async function ask(api: string, params: Record<string, string>): Promise<unknown> {
  // origin=* is how these ask to be used from a web page.
  const url = `${api}?${new URLSearchParams({ ...params, format: "json", origin: "*" })}`;
  let res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  // Asked too often: they say how long to wait. A long wait is left to whoever asked.
  const wait = Number(res.headers.get("retry-after")) || 5;
  if ((res.status === 429 || res.status === 503) && wait <= LONGEST_WAIT) {
    await new Promise((r) => setTimeout(r, wait * 1_000));
    res = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  }
  if (res.status === 429) throw new Error("Wikimedia Commons is busy just now. Try again in a minute.");
  if (!res.ok) throw new Error("Couldn't reach Wikimedia Commons.");
  const answer = (await res.json()) as { error?: unknown };
  // Being too busy is said with an ordinary answer.
  if (answer.error) throw new Error("Wikimedia Commons is busy just now. Try again in a minute.");
  return answer;
}

/** The page about a file, which says who took the photo and how it may be used. */
export const commonsPage = (file: string): string => `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(file.replace(/ /g, "_"))}`;

/** Wikidata's entry for a MusicBrainz artist. */
async function entryFor(artistId: string): Promise<string | undefined> {
  const r = (await ask(WIKIDATA, { action: "query", list: "search", srsearch: `haswbstatement:P434=${artistId}`, srlimit: "1" })) as { query?: { search?: { title: string }[] } };
  return r.query?.search?.[0]?.title;
}

const values = async (entry: string, property: string) => claimValues(await ask(WIKIDATA, { action: "wbgetclaims", entity: entry, property }), property);

/** The file name of the photo used for an artist, if there is one. */
export async function photoFor(artistId: string): Promise<string | undefined> {
  const entry = await entryFor(artistId);
  return entry && (await values(entry, "P18"))[0];
}

const INFO = { prop: "imageinfo", iiprop: "url|mime" };

/** The address of a photo at a size to show, or null when it's gone. */
export async function commonsPicture(file: string): Promise<string | null> {
  return readPhotos(await ask(COMMONS, { action: "query", titles: `File:${file}`, ...INFO, iiurlwidth: "500" }))[0]?.url ?? null;
}

/**
 * Photos of an artist to choose from: the usual one, then those filed under them.
 * A name alone can mean something else (an oasis is mostly not a band), so photos
 * that only mention it are for artists with few of their own.
 */
export async function photosOf(artistId: string, name: string): Promise<CommonsPhoto[]> {
  const list = (params: Record<string, string>) => ask(COMMONS, { action: "query", ...params, ...INFO, iiurlwidth: "250" }).then(readPhotos);
  const search = (wanted: string) => list({ generator: "search", gsrsearch: `${wanted} "${name.replace(/"/g, " ")}" filetype:bitmap`.trim(), gsrnamespace: "6", gsrlimit: String(MOST) });
  const entry = artistId.startsWith("own-") ? undefined : await entryFor(artistId);
  const [usual = [], category = []] = entry ? await Promise.all([values(entry, "P18"), values(entry, "P373")]) : [];
  const found = await Promise.allSettled([
    usual.length ? list({ titles: usual.map((f) => `File:${f}`).join("|") }) : [],
    category[0] ? search(`deepcat:"${category[0]}"`) : [],
  ]);
  const photos = found.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  if (photos.length < FEW) {
    try {
      photos.push(...(await search("")));
    } catch (e) {
      if (!photos.length) throw e;
    }
  }
  return [...new Map(photos.map((p) => [p.file, p])).values()].slice(0, MOST);
}
