/** Finding an album on Apple Music, so its button opens the album itself. */
import { albumOnApple, appleAmong, listenQuestion, type AppleAlbum } from "../model/listen";
import type { Album } from "../model/types";
import { editionLinks } from "./musicbrainz";

/** Addresses found since the app was opened, by album and names. Null = neither place has it. */
const found = new Map<string, string | null>();

async function askApple(artist: string, title: string, signal: AbortSignal): Promise<string | undefined> {
  const res = await fetch(listenQuestion(artist, title), { signal: AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(8000)]) : signal });
  if (!res.ok) throw new Error(`Apple answered ${res.status}`);
  const { results = [] } = (await res.json()) as { results?: AppleAlbum[] };
  return albumOnApple(results, artist, title);
}

/** Asks Apple, then the music catalogue, which knows where many albums are. Throws when neither could answer. */
export async function findOnApple(album: Pick<Album, "id" | "title">, artist: string, signal: AbortSignal): Promise<string | null> {
  const key = `${album.id}|${artist}|${album.title}`;
  const known = found.get(key);
  if (known !== undefined) return known;
  let failed: unknown;
  let url = await askApple(artist, album.title, signal).catch((e) => void (failed = e));
  signal.throwIfAborted();
  url ??= appleAmong(await editionLinks(album.id, signal), album.title);
  if (!url && failed) throw failed;
  found.set(key, url ?? null);
  return url ?? null;
}
