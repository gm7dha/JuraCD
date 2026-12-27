/** From a photo (or typed words) to a short list of albums it might be. */
import { rank, searchWords, textScore, type Candidate } from "../model/match";
import { plain, words } from "../model/text";
import type { FoundAlbum } from "../model/types";
import { fetchCover } from "./covers";
import { albumDetails, discography, findByBarcode, searchAlbums, searchArtists, searchLoosely } from "./musicbrainz";
import { compareCover, openPicture, photoLooks, shrink } from "./pictures";
import { readBarcode, readWords } from "./read";

export interface Photo {
  /** For reading, and for showing back to the person. */
  picture: Blob;
  /** The middle, square: used if it becomes the album's cover. */
  square: Blob;
  looks: number[][];
}

export async function preparePhoto(file: Blob): Promise<Photo> {
  const img = await openPicture(file);
  return { picture: await shrink(img, 1400), square: await shrink(img, 700, true), looks: photoLooks(img) };
}

export interface Identified {
  candidates: Candidate[];
  how: "barcode" | "claude" | "words";
  /** Something worth telling the person, such as why Claude couldn't be asked. */
  note?: string;
}

const MOST_COMPARED = 40;

const unique = (list: FoundAlbum[]) => [...new Map(list.map((a) => [a.id, a])).values()];

/** Fetch the likeliest covers and see how alike the photo is. */
async function look(list: Candidate[], photo: Photo | null, most = MOST_COMPARED): Promise<Candidate[]> {
  const ranked = rank(list);
  if (!photo) return ranked;
  const todo = ranked.slice(0, most);
  const done: Candidate[] = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let c = todo.shift(); c; c = todo.shift()) {
        const cover = await fetchCover(c.album.id, 250);
        const alike = cover instanceof Blob ? await compareCover(photo.looks, cover).catch(() => undefined) : undefined;
        done.push({ ...c, look: alike });
      }
    }),
  );
  return rank([...done, ...ranked.slice(most)]);
}

const inWords = (list: FoundAlbum[], read: string[]): Candidate[] => unique(list).map((album) => ({ album, text: textScore(album, read) }));

/** Barcode answers have no release date, so the album's own entry is asked for too. */
async function byBarcode(code: string): Promise<FoundAlbum[]> {
  const found = await findByBarcode(code);
  const full = await Promise.all(found.slice(0, 3).map((f) => albumDetails(f.id).catch(() => null)));
  return found.map((f, i) => ({ ...f, ...full[i], release: f.release }));
}

/** Albums for words somebody typed: an album, an artist, or some of each. */
export async function lookUp(typed: string, photo: Photo | null): Promise<Candidate[]> {
  const wanted = words(typed);
  const digits = typed.replace(/[\s-]/g, "");
  if (/^\d{11,13}$/.test(digits)) return look(inWords(await byBarcode(digits), []), photo);
  const [found, artists] = [await searchAlbums(wanted), await searchArtists(wanted)];
  // Just an artist's name: all their albums, so the photo can pick the right one.
  const artist = artists.find((a) => plain(a.name) === plain(typed)) ?? (found.length ? undefined : artists[0]);
  const theirs = artist ? await discography(artist) : [];
  return look(inWords([...theirs, ...found], wanted), photo);
}

/** Work out which album a photo shows. `say` is told what's happening. */
export async function identify(photo: Photo, claudeKey: string | null, say: (what: string) => void): Promise<Identified> {
  say("Looking for a barcode…");
  const code = await readBarcode(photo.picture).catch(() => null);
  if (code) {
    say("Looking up the barcode…");
    const list = await byBarcode(code);
    if (list.length) return { candidates: rank(list.map((album) => ({ album, text: 1 }))), how: "barcode" };
  }

  let note: string | undefined;
  if (claudeKey) {
    say("Asking Claude…");
    try {
      const { askClaude } = await import("./claude");
      const answer = await askClaude(photo.picture, claudeKey);
      if (answer) {
        say(`Finding ${answer.title}…`);
        const wanted = words(`${answer.artist} ${answer.title}`);
        const found = await searchAlbums([...new Set(wanted)]);
        const list = found.length ? found : await searchLoosely(searchWords(wanted));
        const candidates = await look(inWords(list, wanted), photo, 8);
        if (candidates.length) return { candidates, how: "claude" };
      }
    } catch (e) {
      note = e instanceof Error ? e.message : undefined;
    }
  }

  say("Reading the cover…");
  const read = await readWords(photo.picture);
  const search = searchWords(read);
  let list: FoundAlbum[] = [];
  if (search.length) {
    say("Searching the music catalogue…");
    list = await searchLoosely(search);
    const best = Math.max(0, ...list.map((a) => textScore(a, read)));
    if (best < 0.6) {
      // Perhaps only the artist's name could be read: try their albums by eye.
      const artist = (await searchArtists(search, true)).find((a) => {
        const name = words(a.name);
        return name.join("").length > 3 && name.every((w) => read.flatMap(words).includes(w));
      });
      if (artist) list = [...list, ...(await discography(artist))];
    }
  }
  const likely = inWords(list, read).filter((c) => c.text > 0.25);
  if (likely.length) say("Comparing covers…");
  const candidates = await look(likely, photo, 24);
  return { candidates: candidates.filter((c) => c.text > 0.5 || (c.look ?? 0) > 0.55), how: "words", note };
}
