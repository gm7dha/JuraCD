/**
 * The library and everything that changes it. All pure: each change gives a
 * new Library, sharing the records that didn't change.
 */
import { isRecent, isUpcoming } from "./dates";
import { mergeDuels, readDuels } from "./duels";
import { findInDetails, tidyDetails } from "./details";
import { nearlyStarts, plain, starts, words, type Fits } from "./text";
import type { Album, AlbumDetails, Artist, FoundAlbum, Kind, Library } from "./types";

export const emptyLibrary = (): Library => ({ artists: {}, albums: {} });

/** MusicBrainz's stand-in artists: their "other albums" would be every compilation ever made. */
const NOT_REAL_ARTISTS = new Set([
  "89ad4ac3-39f7-470e-963a-56509c546377", // Various Artists
  "125ec42a-7229-4250-afc5-e057484327fe", // [unknown]
  "eec63d3c-3b81-4ad4-b1e4-7c147d4d2b61", // [no artist]
  "9be7f096-97ec-4615-8957-8d40b5dcbc41", // [traditional]
]);

/** Whether the catalogue can tell us this artist's other albums. */
export const hasDiscography = (artistId: string): boolean => !artistId.startsWith("own-") && !NOT_REAL_ARTISTS.has(artistId);

/** Kinds worth an alert: not every new best-of. */
const ALERT_KINDS: Kind[] = ["studio", "ep", "live"];
/** A release nobody told us about is still news if it came out within this many days. */
const NEWS_DAYS = 365;

const putAlbum = (lib: Library, a: Album): Library => ({ ...lib, albums: { ...lib.albums, [a.id]: a } });
const editAlbum = (lib: Library, id: string, now: number, edit: Partial<Album>): Library => {
  const a = lib.albums[id];
  return a ? putAlbum(lib, { ...a, ...edit, changed: now }) : lib;
};

/** List an album, and its artist, that may not be in the library yet. */
function bringIn(lib: Library, found: FoundAlbum, now: number): Library {
  const known = lib.artists[found.artistId];
  let { artists } = lib;
  if (!known || known.removed) {
    const artist: Artist = known
      ? { ...known, removed: false, changed: now }
      : { id: found.artistId, name: found.artistName, sort: found.artistSort, facts: now, changed: now };
    artists = { ...artists, [artist.id]: artist };
  }
  if (lib.albums[found.id]) return { ...lib, artists };
  const { id, title, date, kind } = found;
  return putAlbum({ ...lib, artists }, { id, artist: found.artistId, title, date, kind, facts: now, changed: 0, owned: false });
}

/** Put an album on the shelf (or just tick it, when it's already listed). */
export function addOwned(lib: Library, found: FoundAlbum, now: number): Library {
  const listed = bringIn(lib, found, now);
  const old = listed.albums[found.id]!;
  return editAlbum(listed, found.id, now, {
    owned: true,
    ownedAt: old.owned ? old.ownedAt : now,
    wanted: undefined,
    ordered: undefined,
    ...(found.release ? { release: found.release } : {}),
  });
}

/** Put an album on the wish list. */
export const addWanted = (lib: Library, found: FoundAlbum, now: number): Library => setWanted(bringIn(lib, found, now), found.id, true, now);

/** Tick or untick an album. One that's owned comes off the wish list. */
export const setOwned = (lib: Library, id: string, owned: boolean, now: number): Library =>
  editAlbum(lib, id, now, owned ? { owned, ownedAt: now, wanted: undefined, ordered: undefined } : { owned, ownedAt: undefined });

/** Put an album on the wish list or take it off. Wishing settles its alert too, until the day it's out if it's still to come. */
export function setWanted(lib: Library, id: string, wanted: boolean, now: number, since = now): Library {
  const a = lib.albums[id];
  if (!a || a.owned || !!a.wanted === wanted) return lib;
  return editAlbum(lib, id, now, wanted ? { wanted: since, seen: isUpcoming(a.date, now) ? "soon" : "out" } : { wanted: undefined, ordered: undefined });
}

/** Mark an album on the wish list as ordered, or not after all. */
export function setOrdered(lib: Library, id: string, ordered: boolean, now: number, since = now): Library {
  const a = lib.albums[id];
  if (!a?.wanted || !!a.ordered === ordered) return lib;
  return editAlbum(lib, id, now, { ordered: ordered ? since : undefined });
}

/** Copy an artist and all their albums from `other` (artists only being looked at) into the library. What's already there stays. */
export function adoptArtist(lib: Library, other: Library, id: string, now: number): Library {
  const artist = other.artists[id];
  if (!artist) return lib;
  const known = lib.artists[id];
  const theirs = Object.entries(other.albums).filter(([, a]) => a.artist === id);
  return {
    artists: { ...lib.artists, [id]: { ...artist, ...known, removed: false, full: artist.full, checked: artist.checked, changed: now } },
    albums: { ...Object.fromEntries(theirs), ...lib.albums },
  };
}

/** What the person writes about their own copy. */
export const COPY_NOTES = ["bought", "price", "condition", "notes"] as const;
export type CopyNote = (typeof COPY_NOTES)[number];

export const setNote = (lib: Library, id: string, which: CopyNote, text: string, now: number): Library =>
  editAlbum(lib, id, now, { [which]: text.trim() || undefined });

/** Everywhere CDs have been bought, the most used first. */
export function placesBought(lib: Library): string[] {
  const times = new Map<string, number>();
  for (const { owned, bought } of Object.values(lib.albums)) if (owned && bought) times.set(bought, (times.get(bought) ?? 0) + 1);
  return [...times].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([place]) => place);
}

/** Keep what the catalogue said about an album (nothing, if it had nothing), and which edition was asked about. */
export function setDetails(lib: Library, id: string, details: AlbumDetails | undefined, release: string | undefined, now: number): Library {
  const a = lib.albums[id];
  return a ? putAlbum(lib, clean({ ...a, details, detailed: now, detailsOf: release })) : lib;
}

/** Choose an album's cover: the person's own photo, another edition's, or (neither) the usual one. */
export const setCover = (lib: Library, id: string, choice: { photo?: number; cover?: string }, now: number): Library =>
  editAlbum(lib, id, now, { photo: choice.photo, cover: choice.cover });

const COVER_OF = "album:";
/** What's kept as an artist's picked photo when it's the cover of one of their albums, so it stays the same as that album's. */
export const coverOf = (albumId: string): string => COVER_OF + albumId;
/** The album whose cover stands for an artist, if that's what was picked. */
export const pickedAlbum = (a: Pick<Artist, "photo" | "picked">): string | undefined => (!a.photo && a.picked?.startsWith(COVER_OF) ? a.picked.slice(COVER_OF.length) : undefined);

/** Choose an artist's photo: the person's own, one from Commons, an album's cover, or (neither) the one found for them. */
export function setArtistPhoto(lib: Library, id: string, choice: { photo?: number; picked?: string }, now: number): Library {
  const a = lib.artists[id];
  return a ? { ...lib, artists: { ...lib.artists, [id]: clean({ ...a, photo: choice.photo, picked: choice.picked, changed: now }) } } : lib;
}

/** Keep the photo found for an artist (nothing, if there isn't one). */
export function setFoundPicture(lib: Library, id: string, picture: string | undefined, now: number): Library {
  const a = lib.artists[id];
  return a ? { ...lib, artists: { ...lib.artists, [id]: clean({ ...a, picture, pictured: now }) } } : lib;
}

/** Dismiss an album's alert. One that isn't out yet comes back on the day it's released. */
export function dismissAlert(lib: Library, id: string, now: number): Library {
  const a = lib.albums[id];
  return a ? editAlbum(lib, id, now, { seen: isUpcoming(a.date, now) ? "soon" : "out" }) : lib;
}

/** Artists with a CD that's owned; `orWanted` = or one on the wish list. */
const artistsOf = (lib: Library, orWanted = false): Set<string> =>
  new Set(Object.values(lib.albums).filter((a) => a.owned || (orWanted && a.wanted)).map((a) => a.artist));

/** Take an artist, and the albums listed for them, out of the library. Only when none are owned or wished for. */
export function removeArtist(lib: Library, id: string, now: number): Library {
  const artist = lib.artists[id];
  if (!artist || artistsOf(lib, true).has(id)) return lib;
  return tidy({ ...lib, artists: { ...lib.artists, [id]: { ...artist, removed: true, changed: now } } });
}

/**
 * Bring in albums the catalogue lists for artists already in the library.
 * `complete` lists the artists whose whole discography this is. An artist's
 * first full list only raises alerts for albums still to come; after that,
 * anything new and recent does.
 */
export function mergeCatalogue(lib: Library, found: FoundAlbum[], complete: string[], checked: string[], now: number): Library {
  const albums = { ...lib.albums };
  const artists = { ...lib.artists };
  for (const f of found) {
    const artist = lib.artists[f.artistId];
    if (!artist || artist.removed) continue;
    const old = albums[f.id];
    if (old) {
      if (old.title !== f.title || old.date !== f.date || old.kind !== f.kind) {
        albums[f.id] = { ...old, title: f.title, date: f.date, kind: f.kind, facts: now };
      }
      continue;
    }
    const news = ALERT_KINDS.includes(f.kind) && (artist.full ? isRecent(f.date, now, NEWS_DAYS) : isUpcoming(f.date, now));
    albums[f.id] = {
      id: f.id,
      artist: f.artistId,
      title: f.title,
      date: f.date,
      kind: f.kind,
      facts: now,
      changed: 0,
      owned: false,
      ...(news ? { foundAt: now } : {}),
    };
  }
  for (const id of checked) if (artists[id]) artists[id] = { ...artists[id]!, checked: now };
  for (const id of complete) if (artists[id]) artists[id] = { ...artists[id]!, checked: now, full: now };
  return { artists, albums };
}

// ---------------------------------------------------------------- syncing

/** Of two versions of the same half, the later; when stamped alike, always the same one whichever way round they come. */
function later<T>(a: T, b: T, stampA: number, stampB: number): T {
  if (stampA !== stampB) return stampA > stampB ? a : b;
  return JSON.stringify(a) >= JSON.stringify(b) ? a : b;
}

const most = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.max(a, b));
const least = (a?: number, b?: number) => (a === undefined ? b : b === undefined ? a : Math.min(a, b));

function mergeAlbum(a: Album, b: Album): Album {
  const facts = (x: Album) => ({ id: x.id, artist: x.artist, title: x.title, date: x.date, kind: x.kind, facts: x.facts });
  const mine = (x: Album) => ({
    changed: x.changed,
    owned: x.owned,
    ownedAt: x.ownedAt,
    wanted: x.wanted,
    ordered: x.ordered,
    release: x.release,
    notes: x.notes,
    bought: x.bought,
    price: x.price,
    condition: x.condition,
    seen: x.seen,
    photo: x.photo,
    cover: x.cover,
  });
  const extra = (x: Album) => ({ detailed: x.detailed, detailsOf: x.detailsOf, details: x.details });
  return clean({
    ...later(facts(a), facts(b), a.facts, b.facts),
    ...later(extra(a), extra(b), a.detailed ?? 0, b.detailed ?? 0),
    foundAt: least(a.foundAt, b.foundAt),
    ...later(mine(a), mine(b), a.changed, b.changed),
    duels: mergeDuels(a.duels, b.duels),
  });
}

function mergeArtist(a: Artist, b: Artist): Artist {
  const facts = (x: Artist) => ({ id: x.id, name: x.name, sort: x.sort, facts: x.facts });
  const mine = (x: Artist) => ({ changed: x.changed, removed: x.removed || undefined, picked: x.picked, photo: x.photo });
  const found = (x: Artist) => ({ pictured: x.pictured, picture: x.picture });
  return clean({
    ...later(facts(a), facts(b), a.facts, b.facts),
    ...later(mine(a), mine(b), a.changed, b.changed),
    ...later(found(a), found(b), a.pictured ?? 0, b.pictured ?? 0),
    checked: most(a.checked, b.checked),
    full: most(a.full, b.full),
  });
}

/** Without the keys that hold nothing, so equal records are written the same. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

function mergeRecords<T extends object>(a: Record<string, T>, b: Record<string, T>, both: (x: T, y: T) => T): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [id, y] of Object.entries(b)) {
    const merged = id in a ? both(a[id]!, y) : y;
    // Keep the very same record when nothing changed, so it isn't saved and drawn again.
    out[id] = id in a && same(a[id]!, merged) ? a[id]! : merged;
  }
  return out;
}

function same(a: object, b: object): boolean {
  const x = clean(a) as Record<string, unknown>;
  const y = clean(b) as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => x[k] === y[k] || (typeof x[k] === "object" && JSON.stringify(x[k]) === JSON.stringify(y[k])));
}

/** Owning a CD, or wishing for one, brings its artist back; a removed artist's other albums go. */
function tidy(lib: Library): Library {
  const kept = artistsOf(lib, true);
  const artists = { ...lib.artists };
  for (const a of Object.values(artists)) if (a.removed && kept.has(a.id)) artists[a.id] = { ...a, removed: undefined };
  const albums = Object.fromEntries(Object.entries(lib.albums).filter(([, a]) => !artists[a.artist]?.removed));
  return { artists, albums };
}

/** Two devices' libraries as one. The same result whichever is given first. */
export function mergeLibraries(a: Library, b: Library): Library {
  return tidy({ artists: mergeRecords(a.artists, b.artists, mergeArtist), albums: mergeRecords(a.albums, b.albums, mergeAlbum) });
}

/** 2 added what the person writes about their copy, 3 the pictures they choose, 4 the wish list and 5 what's been ordered: an older app would lose them when it saves.
 * Head to head's picks didn't need another: each device has them all and puts back any an older app leaves out. */
const VERSION = 5;

/** A library as text: always the same text for the same library, one record a line. */
export function writeLibrary(lib: Library): string {
  const rows = (r: Record<string, object>) =>
    Object.keys(r)
      .sort()
      .map((k) => JSON.stringify(Object.fromEntries(Object.entries(r[k]!).filter(([, v]) => v !== undefined).sort(([x], [y]) => (x < y ? -1 : 1)))))
      .join(",\n");
  return `{"format":"juracd","version":${VERSION},"artists":[\n${rows(lib.artists)}\n],"albums":[\n${rows(lib.albums)}\n]}\n`;
}

const KINDS: Kind[] = ["studio", "ep", "live", "compilation", "single", "other"];
const text = (v: unknown): v is string => typeof v === "string";
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

/** Read a library file. Throws a plain-English error if it isn't one. */
export function readLibrary(source: string): Library {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(source) as Record<string, unknown>;
  } catch {
    throw new Error("That file isn't a JuraCD library.");
  }
  if (raw?.format !== "juracd" || !Array.isArray(raw.artists) || !Array.isArray(raw.albums)) {
    throw new Error("That file isn't a JuraCD library.");
  }
  if (![1, 2, 3, 4, VERSION].includes(num(raw.version) ?? 0)) throw new Error("That library was saved by a newer JuraCD. Reload the app to update it, then try again.");
  const lib = emptyLibrary();
  for (const x of raw.artists as Record<string, unknown>[]) {
    if (!text(x?.id) || !text(x.name)) continue;
    lib.artists[x.id] = clean({
      id: x.id,
      name: x.name,
      sort: text(x.sort) ? x.sort : x.name,
      facts: num(x.facts) ?? 0,
      changed: num(x.changed) ?? 0,
      removed: x.removed === true || undefined,
      checked: num(x.checked),
      full: num(x.full),
      picture: text(x.picture) ? x.picture : undefined,
      pictured: num(x.pictured),
      picked: text(x.picked) ? x.picked : undefined,
      photo: num(x.photo),
    });
  }
  for (const x of raw.albums as Record<string, unknown>[]) {
    if (!text(x?.id) || !text(x.title) || !text(x.artist) || !lib.artists[x.artist]) continue;
    lib.albums[x.id] = clean({
      id: x.id,
      artist: x.artist,
      title: x.title,
      date: text(x.date) ? x.date : "",
      kind: KINDS.includes(x.kind as Kind) ? (x.kind as Kind) : "other",
      facts: num(x.facts) ?? 0,
      foundAt: num(x.foundAt),
      changed: num(x.changed) ?? 0,
      owned: x.owned === true,
      ownedAt: num(x.ownedAt),
      wanted: num(x.wanted),
      ordered: num(x.ordered),
      release: text(x.release) ? x.release : undefined,
      notes: text(x.notes) ? x.notes : undefined,
      bought: text(x.bought) ? x.bought : undefined,
      price: text(x.price) ? x.price : undefined,
      condition: text(x.condition) ? x.condition : undefined,
      details: x.details ? tidyDetails(x.details) : undefined,
      detailed: num(x.detailed),
      detailsOf: text(x.detailsOf) ? x.detailsOf : undefined,
      seen: x.seen === "soon" || x.seen === "out" ? x.seen : undefined,
      photo: num(x.photo),
      cover: text(x.cover) ? x.cover : undefined,
      duels: readDuels(x.duels),
    });
  }
  return lib;
}

// ---------------------------------------------------------------- looking things up

export const ALBUM_SORTS = ["artist", "artist-z", "title", "title-z", "year-new", "year", "added"] as const;
export type SortBy = (typeof ALBUM_SORTS)[number];
export const ARTIST_SORTS = ["name", "name-z", "most", "added"] as const;
export type ArtistSort = (typeof ARTIST_SORTS)[number];

const order = new Intl.Collator("en", { sensitivity: "base", numeric: true, ignorePunctuation: true }).compare;
/** "The Wall" sorts under W. */
export const titleKey = (t: string) => t.replace(/^(the|a|an)\s+/i, "");

export const byDate = (a: Album, b: Album): number => (a.date || "9999").localeCompare(b.date || "9999") || order(a.title, b.title);

export function sortAlbums(lib: Library, albums: Album[], by: SortBy): Album[] {
  const artist = (a: Album) => lib.artists[a.artist]?.sort ?? "";
  const byArtist = (a: Album, b: Album) => order(artist(a), artist(b)) || byDate(a, b);
  const byTitle = (a: Album, b: Album) => order(titleKey(a.title), titleKey(b.title)) || byArtist(a, b);
  const compare: Record<SortBy, (a: Album, b: Album) => number> = {
    artist: byArtist,
    // Each artist's own albums stay in the order they came out.
    "artist-z": (a, b) => order(artist(b), artist(a)) || byDate(a, b),
    title: byTitle,
    "title-z": (a, b) => byTitle(b, a),
    year: (a, b) => byDate(a, b) || byArtist(a, b),
    // Ones with no date go last either way.
    "year-new": (a, b) => Number(!a.date) - Number(!b.date) || byDate(b, a) || byArtist(a, b),
    // To the shelf, or to the wish list.
    added: (a, b) => (b.ownedAt ?? b.wanted ?? 0) - (a.ownedAt ?? a.wanted ?? 0) || byArtist(a, b),
  };
  return [...albums].sort(compare[by]);
}

/**
 * Whether an album fits what was typed: every word starts a word of its title,
 * artist, year or own notes, and any that don't are all in one of its songs,
 * people, labels or genres. `why` says which, when that's what did it.
 */
export function match(lib: Library, album: Album, search: string, fits: Fits = starts): { why?: string } | null {
  const wanted = words(search);
  const own = COPY_NOTES.map((n) => album[n] ?? "").join(" ");
  const have = words(`${album.title} ${lib.artists[album.artist]?.name ?? ""} ${album.date.slice(0, 4)} ${own}`);
  const left = wanted.filter((w) => !have.some((h) => fits(h, w)));
  if (!left.length) return {};
  if (!album.details) return null;
  // All the words in one line explains it best: a song called after the band, say.
  const why = findInDetails(album.details, wanted, fits) ?? findInDetails(album.details, left, fits);
  return why ? { why } : null;
}

export interface Found {
  /** The albums' ids, each with what explains it, if anything. */
  albums: Map<string, string | undefined>;
  /** Nothing fits as it's spelt, so these are the nearest. */
  near: boolean;
}
/** The albums that fit what was typed, or failing that, the ones that would but for a slip or two in the spelling. */
export function search(lib: Library, albums: Album[], typed: string): Found {
  const all = (fits: Fits) => new Map(albums.flatMap((a) => {
    const m = match(lib, a, typed, fits);
    return m ? [[a.id, m.why] as const] : [];
  }));
  const exact = all(starts);
  if (exact.size || !words(typed).length) return { albums: exact, near: false };
  const nearest = all(nearlyStarts);
  // "cold play" has the right letters with a space in the way.
  if (!nearest.size) for (const a of albums) if (sameLetters(a.title, typed) || sameLetters(lib.artists[a.artist]?.name ?? "", typed)) nearest.set(a.id, undefined);
  return { albums: nearest, near: nearest.size > 0 };
}

const sameLetters = (name: string, typed: string) => {
  const run = words(typed).join("");
  return run.length > 3 && nearlyStarts(words(name).join(""), run);
};
/** Whether a name has the words typed, or (`near`) something like them. */
export const named = (name: string, typed: string, near: boolean): boolean =>
  words(typed).every((w) => words(name).some((h) => (near ? nearlyStarts : starts)(h, w))) || (near && sameLetters(name, typed));

export interface ArtistRow {
  artist: Artist;
  owned: Album[];
  /** How many are on the wish list. */
  wanted: number;
  /** How many are ordered, so off the wish list. */
  ordered: number;
  /** Studio albums listed, owned or not, that are out. */
  studio: number;
  studioOwned: number;
}

export function artistRows(lib: Library, now: number): ArtistRow[] {
  const rows = new Map<string, ArtistRow>();
  for (const artist of Object.values(lib.artists)) if (!artist.removed) rows.set(artist.id, { artist, owned: [], wanted: 0, ordered: 0, studio: 0, studioOwned: 0 });
  for (const a of Object.values(lib.albums)) {
    const row = rows.get(a.artist);
    if (!row) continue;
    if (a.owned) row.owned.push(a);
    if (a.ordered) row.ordered++;
    else if (a.wanted) row.wanted++;
    if (a.kind === "studio" && (a.owned || !isUpcoming(a.date, now))) {
      row.studio++;
      if (a.owned) row.studioOwned++;
    }
  }
  for (const r of rows.values()) r.owned.sort(byDate);
  return sortArtists([...rows.values()], "name");
}

export function sortArtists(rows: ArtistRow[], by: ArtistSort): ArtistRow[] {
  const byName = (a: ArtistRow, b: ArtistRow) => order(a.artist.sort, b.artist.sort);
  const latest = (r: ArtistRow) => Math.max(0, ...r.owned.map((a) => a.ownedAt ?? 0));
  const compare: Record<ArtistSort, (a: ArtistRow, b: ArtistRow) => number> = {
    name: byName,
    "name-z": (a, b) => byName(b, a),
    most: (a, b) => b.owned.length - a.owned.length || byName(a, b),
    added: (a, b) => latest(b) - latest(a) || byName(a, b),
  };
  return [...rows].sort(compare[by]);
}

/** The wish list. */
export const wishes = (lib: Library): Album[] => Object.values(lib.albums).filter((a) => a.wanted);

/**
 * The person's CD that this album would be a second copy of. One added by hand
 * has no catalogue id, so it's known by its name; two in the catalogue with the
 * same name (some artists have several called after themselves) are different.
 */
export function ownedAlready(lib: Library, found: Pick<FoundAlbum, "id" | "title" | "artistName">): Album | undefined {
  const same = lib.albums[found.id];
  if (same?.owned) return same;
  const byHand = (id: string) => id.startsWith("own-");
  return Object.values(lib.albums).find(
    (a) => a.owned && (byHand(a.id) || byHand(found.id)) && plain(a.title) === plain(found.title) && plain(lib.artists[a.artist]?.name ?? "") === plain(found.artistName),
  );
}

/** Albums with an alert showing, newest release first. One wished for before it's out is mentioned on the day. */
export function alerts(lib: Library, now: number): Album[] {
  const followed = artistsOf(lib);
  return Object.values(lib.albums)
    .filter((a) => !a.owned && (a.wanted || (a.foundAt && followed.has(a.artist))) && (isUpcoming(a.date, now) ? !a.seen : a.seen !== "out"))
    .sort((a, b) => byDate(b, a));
}

/** Albums still to come by artists the person has a CD of, or wished for, soonest first. */
export function upcoming(lib: Library, now: number): Album[] {
  const followed = artistsOf(lib);
  return Object.values(lib.albums)
    .filter((a) => !a.owned && (a.wanted || followed.has(a.artist)) && isUpcoming(a.date, now))
    .sort(byDate);
}

const DAY = 86_400_000;
/** How long before an artist is looked up again, and before their whole list is fetched again. */
const CHECK_EVERY = 20 * 3_600_000;
const FULL_EVERY = 60 * DAY;

/**
 * Which artists need looking up: `full` = their whole list (never fetched ones
 * first), `quick` = just anything new, for those last checked before `before`.
 * Artists only on the wish list get the first but not the second.
 */
export function dueChecks(lib: Library, now: number, before = now - CHECK_EVERY): { full: string[]; quick: string[] } {
  const followed = artistsOf(lib);
  const listed = artistsOf(lib, true);
  const full: string[] = [];
  const quick: string[] = [];
  for (const a of Object.values(lib.artists)) {
    if (a.removed || !listed.has(a.id) || !hasDiscography(a.id)) continue;
    if (!a.full || now - a.full > FULL_EVERY) full.push(a.id);
    else if (followed.has(a.id) && (a.checked ?? 0) < before) quick.push(a.id);
  }
  full.sort((a, b) => (lib.artists[a]!.full ?? 0) - (lib.artists[b]!.full ?? 0));
  return { full, quick };
}

/** Artists whose photo needs looking for: never looked for, or long enough ago that there may be one now. */
export function duePictures(lib: Library, now: number): string[] {
  const listed = artistsOf(lib, true);
  return Object.values(lib.artists)
    .filter((a) => !a.removed && listed.has(a.id) && hasDiscography(a.id) && (!a.pictured || now - a.pictured > 180 * DAY))
    .sort((a, b) => (a.pictured ?? 0) - (b.pictured ?? 0))
    .map((a) => a.id);
}

/** CDs, and ones wished for, whose details need fetching: never fetched, fetched for another edition, or long enough ago that gaps may have been filled. */
export function dueDetails(lib: Library, now: number): string[] {
  return Object.values(lib.albums)
    .filter((a) => (a.owned || a.wanted) && !a.id.startsWith("own-") && (!a.detailed || a.detailsOf !== a.release || now - a.detailed > 180 * DAY))
    .sort((a, b) => (a.detailed ?? 0) - (b.detailed ?? 0) || (b.ownedAt ?? 0) - (a.ownedAt ?? 0))
    .map((a) => a.id);
}

/** An artist already in the library with this name. */
export const artistNamed = (lib: Library, name: string): Artist | undefined =>
  Object.values(lib.artists).find((a) => !a.removed && plain(a.name) === plain(name));
