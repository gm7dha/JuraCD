/** Finding an album on Apple Music, so its button opens the album itself. */
import { albumOnApple, appleAmong, listenQuestion, type AppleAlbum } from "../model/listen";
import type { Album } from "../model/types";
import { editionLinks } from "./musicbrainz";

type Wanted = Pick<Album, "id" | "title" | "kind">;

/** Addresses found since the app was opened, by album and names. */
const found = new Map<string, string>();
/** When neither place had an album. It's looked for again after an hour, as new ones turn up nearer their day. */
const absent = new Map<string, number>();

/** Everything Apple has answered with, as one answer often holds the next album wanted. */
const heard = new Map<string, AppleAlbum>();
/** Artists whose albums have all been asked for at once. */
const whole = new Set<string>();
/** The last of the lookups for a list: they go one at a time, as Apple only allows about 20 a minute. */
let line: Promise<unknown> = Promise.resolve();

async function askApple(artist: string, title: string, single: boolean, signal: AbortSignal): Promise<string | undefined> {
  const res = await fetch(listenQuestion(artist, title), { signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : signal });
  if (!res.ok) throw new Error(`Apple answered ${res.status}`);
  const { results = [] } = (await res.json()) as { results?: AppleAlbum[] };
  for (const a of results) if (a.collectionViewUrl) heard.set(a.collectionViewUrl, a);
  return albumOnApple(results, artist, title, single);
}

/** The same for one of a list. `many` = several are by this artist, so all of theirs are asked for in one go first. */
export function findInList(album: Wanted, artist: string, many: boolean, signal: AbortSignal): Promise<string | null> {
  const next = line.then(async () => {
    signal.throwIfAborted();
    if (many && !whole.has(artist)) {
      whole.add(artist);
      await askApple(artist, "", false, signal).catch(() => whole.delete(artist));
      signal.throwIfAborted();
    }
    return albumOnApple([...heard.values()], artist, album.title, album.kind === "single") ?? findOnApple(album, artist, signal);
  });
  line = next.catch(() => undefined);
  return next;
}

/** Asks Apple, then the music catalogue, which knows where many albums are. Throws when neither could answer. */
export async function findOnApple(album: Wanted, artist: string, signal: AbortSignal): Promise<string | null> {
  const key = `${album.id}|${artist}|${album.title}`;
  const known = found.get(key);
  if (known) return known;
  if (Date.now() - (absent.get(key) ?? 0) < 3600_000) return null;
  let failed: unknown;
  let url = await askApple(artist, album.title, album.kind === "single", signal).catch((e) => void (failed = e));
  signal.throwIfAborted();
  // One that isn't in the music catalogue has no address there.
  if (!url && !album.id.startsWith("tip-")) url = appleAmong(await editionLinks(album.id, signal), album.title);
  if (!url && failed) throw failed;
  if (url) found.set(key, url);
  else absent.set(key, Date.now());
  return url ?? null;
}
