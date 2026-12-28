/** From a photo (or typed words) to a short list of albums it might be. */
import type { Guess } from "../model/guesses";
import { rank, searchWords, textScore, turnLook, type Candidate } from "../model/match";
import { askingWords, nearestAlbums, nearestArtists } from "../model/suggest";
import { plain, words } from "../model/text";
import type { FoundAlbum, FoundArtist } from "../model/types";
import { fetchCover } from "./covers";
import { askGoogle } from "./google";
import { albumDetails, albumsNear, artistsNear, discography, findByBarcode, searchAlbums, searchArtists, searchLoosely } from "./musicbrainz";
import { compareCover, openPicture, photoLooks, shrink, turnPicture } from "./pictures";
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

/** Turned the right way up, if it isn't already. */
async function straighten(photo: Photo, turn = 0): Promise<Photo> {
  if (!turn) return photo;
  const [picture, square] = await Promise.all([turnPicture(photo.picture, turn), turnPicture(photo.square, turn)]);
  return { picture, square, looks: photo.looks.map((l) => turnLook(l, turn)) };
}

/** The photo the same way up as the cover it matches. */
const likeCover = (photo: Photo, [best]: Candidate[]) => straighten(photo, (best?.look ?? 0) > 0.55 ? best!.turn : 0);

export interface Identified {
  /** The photo, turned the right way up if it was taken sideways. */
  photo: Photo;
  candidates: Candidate[];
  how: "barcode" | "picture" | "words";
  /** Something worth telling the person, such as why Google couldn't be asked. */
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
        done.push({ ...c, ...alike });
      }
    }),
  );
  return rank([...done, ...ranked.slice(most)]);
}

const inWords = (list: FoundAlbum[], read: string[]): Candidate[] => unique(list).map((album) => ({ album, text: textScore(album, read) }));

/** Barcode answers have no release date, so the album's own entry is asked for too. */
export async function byBarcode(code: string): Promise<FoundAlbum[]> {
  const found = await findByBarcode(code);
  const full = await Promise.all(found.slice(0, 3).map((f) => albumDetails(f.id).catch(() => null)));
  return found.map((f, i) => ({ ...f, ...full[i], release: f.release }));
}

/** All an artist's albums, the covers most like the photo first. */
export const albumsBy = async (artist: FoundArtist, photo: Photo | null): Promise<Candidate[]> => look(inWords(await discography(artist), words(artist.name)), photo);

export interface LookedUp {
  candidates: Candidate[];
  /** Nothing's spelt like that, so these are the nearest. */
  near?: boolean;
}

/** Albums for words somebody typed: an album, an artist, or some of each. */
export async function lookUp(typed: string, photo: Photo | null): Promise<LookedUp> {
  const wanted = words(typed);
  const digits = typed.replace(/[\s-]/g, "");
  if (/^\d{11,13}$/.test(digits)) return { candidates: await look(inWords(await byBarcode(digits), []), photo) };
  let [found, artists] = [await searchAlbums(wanted), await searchArtists(wanted)];
  const near = !found.length && !artists.length;
  if (near) {
    const asking = askingWords(typed);
    if (!asking.length) return { candidates: [] };
    found = nearestAlbums(await albumsNear(asking), typed, 50);
    artists = nearestArtists(await artistsNear(asking), typed);
  }
  // Just an artist's name: all their albums, so the photo can pick the right one.
  const artist = artists.find((a) => plain(a.name) === plain(typed)) ?? (found.length ? undefined : artists[0]);
  const theirs = artist ? await discography(artist) : [];
  const all = [...theirs, ...found];
  return { candidates: await look(inWords(all, near ? words(`${typed} ${artist?.name ?? ""}`) : wanted), photo), near: near && all.length > 0 };
}

/** Whichever picture-recognisers the person has set up, on this device. */
export interface Keys {
  googleKey: string | null;
  claudeKey: string | null;
}

function helpers({ googleKey, claudeKey }: Keys): { name: string; ask: (picture: Blob) => Promise<Guess[]> }[] {
  return [
    ...(googleKey ? [{ name: "Google", ask: (p: Blob) => askGoogle(p, googleKey) }] : []),
    ...(claudeKey
      ? [
          {
            name: "Claude",
            ask: async (p: Blob) => {
              const guess = await (await import("./claude")).askClaude(p, claudeKey);
              return guess ? [guess] : [];
            },
          },
        ]
      : []),
  ];
}

/** The catalogue's albums for what a picture-recogniser said, the covers most like the photo first. */
async function findGuesses(guesses: Guess[], photo: Photo): Promise<Candidate[]> {
  const list = new Map<string, Candidate>();
  for (const [i, g] of guesses.entries()) {
    const wanted = [...new Set(words(`${g.artist} ${g.title}`))];
    const exact = await searchAlbums(wanted);
    const found = exact.length ? exact : await searchLoosely(searchWords(wanted));
    for (const c of inWords(found, wanted)) {
      // It may have guessed, so only a cover that looks right makes it certain.
      const text = c.text * (0.75 - 0.1 * i);
      if (c.text > 0.5 && text > (list.get(c.album.id)?.text ?? 0)) list.set(c.album.id, { ...c, text });
    }
  }
  return look([...list.values()], photo, 12);
}

/** Work out which album a photo shows. `say` is told what's happening. */
export async function identify(photo: Photo, keys: Keys, say: (what: string) => void): Promise<Identified> {
  say("Looking for a barcode…");
  const code = await readBarcode(photo.picture).catch(() => null);
  if (code) {
    say("Looking up the barcode…");
    const list = await byBarcode(code);
    if (list.length) return { photo, candidates: rank(list.map((album) => ({ album, text: 1 }))), how: "barcode" };
  }

  let note: string | undefined;
  for (const { name, ask } of helpers(keys)) {
    say(`Asking ${name}…`);
    try {
      const guesses = await ask(photo.picture);
      if (!guesses.length) continue;
      say(`Finding ${guesses[0]!.title}…`);
      const candidates = await findGuesses(guesses, photo);
      if (candidates.length) return { photo: await likeCover(photo, candidates), candidates, how: "picture" };
      const [g] = guesses;
      note = `${name} thinks this is ${g!.title}${g!.artist && ` by ${g!.artist}`}, but the music catalogue doesn't seem to list it.`;
    } catch (e) {
      note = e instanceof Error ? e.message : undefined;
    }
  }

  say("Reading the cover…");
  const { words: read, turn } = await readWords(photo.picture);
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
  const candidates = (await look(likely, photo, 24)).filter((c) => c.text > 0.5 || (c.look ?? 0) > 0.55);
  // With no cover to go by, the way its words read is the right way up.
  const [best] = candidates;
  const upright = best && best.look === undefined ? await straighten(photo, turn) : await likeCover(photo, candidates);
  return { photo: upright, candidates, how: "words", note };
}
