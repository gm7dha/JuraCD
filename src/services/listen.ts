/** Looking an album up on Apple Music, so its button opens the album itself rather than a search. */
import { albumOnApple, listenQuestion, type AppleAlbum } from "../model/listen";

/** Addresses found since the app was opened, by the question asked. Null = Apple hasn't got it. */
const found = new Map<string, string | null>();

export async function findOnApple(artist: string, title: string, signal: AbortSignal): Promise<string | null> {
  const question = listenQuestion(artist, title);
  const known = found.get(question);
  if (known !== undefined) return known;
  const res = await fetch(question, { signal });
  if (!res.ok) throw new Error(`Apple answered ${res.status}`);
  const { results = [] } = (await res.json()) as { results?: AppleAlbum[] };
  const url = albumOnApple(results, artist, title) ?? null;
  found.set(question, url);
  return url;
}
