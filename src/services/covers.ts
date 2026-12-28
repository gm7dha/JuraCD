/**
 * The pictures of albums and artists. Covers come from the Cover Art Archive
 * (MusicBrainz's sister project, kept by the Internet Archive), artists' photos
 * from Wikimedia Commons. Each is saved on this device once fetched.
 */
import { create } from "zustand";

import { pickedAlbum } from "../model/library";
import type { Album, Artist } from "../model/types";
import { commonsPicture } from "./commons";
import { dbDelete, dbGet, dbPut } from "./db";

type Size = 250 | 500;
interface Saved {
  type: string;
  /** Bytes rather than a Blob: older iPhones lose Blobs kept in the database. */
  bytes?: ArrayBuffer;
  size?: Size;
  /** The archive had no cover when asked at this time. */
  missingAt?: number;
}

const coverUrl = (id: string, size: Size): string => `https://coverartarchive.org/release-group/${id}/front-${size}`;
export const editionCover = (release: string, size: Size): string => `https://coverartarchive.org/release/${release}/front-${size}`;

/** Where a picture is kept and comes from. */
export interface Source {
  /** Its name on this device. */
  key: string;
  /** The person's own photo, which only their devices have. */
  own?: boolean;
  /** Its address, or null when there turns out to be none. Missing = nowhere to fetch it from. */
  find?: (size: Size) => Promise<string | null>;
}

export const photoKey = (id: string, photo: number): string => `${id}-${photo}`;

export function albumPicture(a: Pick<Album, "id" | "photo" | "cover">): Source {
  if (a.photo) return { key: photoKey(a.id, a.photo), own: true };
  const { cover } = a;
  if (cover) return { key: `edition-${cover}`, find: async (size) => editionCover(cover, size) };
  return { key: a.id, find: a.id.startsWith("own-") ? undefined : async (size) => coverUrl(a.id, size) };
}

/** Null when no photo of them has been found or chosen. `album` = the one whose cover was chosen for them. */
export function artistPicture(a: Artist, album?: Album): Source | null {
  if (a.photo) return { key: photoKey(a.id, a.photo), own: true };
  const cover = pickedAlbum(a);
  if (cover) return albumPicture(album ?? { id: cover });
  const file = a.picked ?? a.picture;
  return file ? { key: `commons-${file}`, find: () => commonsPicture(file) } : null;
}

const ASK_AGAIN = 14 * 86_400_000;

/** What to show for each cover asked for so far: a picture's address, or "" when there's none. */
export const useCovers = create<{
  urls: Record<string, string>;
  /** The ones known to have no picture, rather than one that couldn't be reached. */
  none: Record<string, boolean>;
}>(() => ({ urls: {}, none: {} }));

const setNone = (key: string, none: boolean) => {
  if (!!useCovers.getState().none[key] !== none) useCovers.setState((s) => ({ none: { ...s.none, [key]: none } }));
};
const show = (key: string, url: string, none = false) => {
  const old = useCovers.getState().urls[key];
  useCovers.setState((s) => ({ urls: { ...s.urls, [key]: url } }));
  setNone(key, none);
  if (old?.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(old), 5000);
};

const asUrl = (s: Saved) => URL.createObjectURL(new Blob([s.bytes!], { type: s.type }));

/** Fetch an album's usual cover: the picture, "none" when there isn't one, or "blocked" when it couldn't be read. */
export const fetchCover = (id: string, size: Size): Promise<Blob | "none" | "blocked"> => fetchPicture(coverUrl(id, size));

async function fetchPicture(url: string): Promise<Blob | "none" | "blocked"> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
    if (res.status === 404 || res.status === 400) return "none";
    if (!res.ok) return "blocked";
    const blob = await res.blob();
    return blob.type.startsWith("image/") ? blob : "blocked";
  } catch {
    return "blocked";
  }
}

const queue: (() => Promise<void>)[] = [];
let busy = 0;
function enqueue(job: () => Promise<void>, first: boolean) {
  if (first) queue.unshift(job);
  else queue.push(job);
  next();
}
function next() {
  while (busy < 4) {
    const job = queue.shift();
    if (!job) return;
    busy++;
    void job()
      .catch(() => undefined)
      .finally(() => {
        busy--;
        next();
      });
  }
}

/** The largest size asked for so far. */
const asked = new Map<string, Size>();
/** Make sure a picture is showing, and saved. */
export function wantPicture(source: Source, size: Size): void {
  const { key } = source;
  if ((asked.get(key) ?? 0) >= size) return;
  asked.set(key, size);
  void load(source, size);
}

/** An album's cover; ones owned are kept larger. */
export const wantCover = (a: Pick<Album, "id" | "photo" | "cover" | "owned">): void => wantPicture(albumPicture(a), a.owned ? 500 : 250);

async function load({ key, own, find }: Source, size: Size) {
  if (own) {
    const photo = await dbGet<Saved>("photos", key).catch(() => undefined);
    // Not here yet: syncing brings it.
    show(key, photo?.bytes ? asUrl(photo) : "");
    return;
  }
  const saved = await dbGet<Saved>("covers", key).catch(() => undefined);
  if (saved?.bytes) {
    show(key, asUrl(saved));
    if (saved.size === 500 || size === 250) return;
  } else if (!find || (saved?.missingAt && Date.now() - saved.missingAt < ASK_AGAIN)) {
    show(key, "", true);
    return;
  }
  enqueue(async () => {
    const url = await find!(size).catch(() => undefined);
    const got = url ? await fetchPicture(url) : url === null ? "none" : "blocked";
    if (got instanceof Blob) {
      const rec: Saved = { type: got.type, bytes: await got.arrayBuffer(), size };
      show(key, asUrl(rec));
      await dbPut("covers", key, rec);
    } else if (got === "none") {
      if (!saved?.bytes) {
        show(key, "", true);
        await dbPut("covers", key, { type: "", missingAt: Date.now() } satisfies Saved);
      }
    } else {
      asked.delete(key);
      // Couldn't be saved; the page can often still show it straight from where it's kept.
      if (!saved?.bytes) show(key, url && navigator.onLine ? url : "");
    }
  }, size === 500);
}

/** An album's cover as a picture to draw with: from this device, or fetched (and saved) now. Undefined when there's none to be had. */
export async function readPicture(a: Pick<Album, "id" | "photo" | "cover">): Promise<Blob | undefined> {
  const { key, own, find } = albumPicture(a);
  const saved = await dbGet<Saved>(own ? "photos" : "covers", key).catch(() => undefined);
  if (saved?.bytes) return new Blob([saved.bytes], { type: saved.type });
  if (own || !find || (saved?.missingAt && Date.now() - saved.missingAt < ASK_AGAIN)) return undefined;
  return new Promise((ok) =>
    enqueue(async () => {
      try {
        const url = await find(250);
        const got = url ? await fetchPicture(url) : "none";
        if (got instanceof Blob) {
          ok(got);
          await dbPut("covers", key, { type: got.type, bytes: await got.arrayBuffer(), size: 250 } satisfies Saved);
        }
      } finally {
        ok(undefined);
      }
    }, true),
  );
}

/** Find out which of these have no cover (`none`), without showing the ones that do. */
export async function checkCovers(albums: Album[]): Promise<void> {
  for (const a of albums) {
    const { key, own } = albumPicture(a);
    // A photo of their own that isn't here yet is on its way from another device.
    if (own || asked.has(key)) continue;
    if (!(await dbGet<Saved>("covers", key).catch(() => undefined))?.bytes) wantCover(a);
  }
}

/** Look for an album's usual cover again, even if there wasn't one before. */
export async function refetchCover(a: Pick<Album, "id" | "owned">): Promise<void> {
  await dbDelete("covers", a.id);
  asked.delete(a.id);
  wantCover({ id: a.id, owned: a.owned });
}

export async function savePhoto(key: string, blob: Blob): Promise<void> {
  const rec: Saved = { type: blob.type, bytes: await blob.arrayBuffer() };
  await dbPut("photos", key, rec);
  asked.set(key, 500);
  show(key, asUrl(rec));
}

export async function readPhoto(key: string): Promise<Blob | undefined> {
  const rec = await dbGet<Saved>("photos", key);
  return rec?.bytes && new Blob([rec.bytes], { type: rec.type });
}
