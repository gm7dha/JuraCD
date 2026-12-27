/**
 * Album covers from the Cover Art Archive (MusicBrainz's sister project, kept
 * by the Internet Archive). Each is saved on this device once fetched.
 */
import { create } from "zustand";

import type { Album } from "../model/types";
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

export const coverUrl = (id: string, size: Size): string => `https://coverartarchive.org/release-group/${id}/front-${size}`;

const ASK_AGAIN = 14 * 86_400_000;

/** What to show for each cover asked for so far: a picture's address, or "" when there's none. */
export const useCovers = create<{ urls: Record<string, string> }>(() => ({ urls: {} }));

const show = (key: string, url: string) => {
  const old = useCovers.getState().urls[key];
  useCovers.setState((s) => ({ urls: { ...s.urls, [key]: url } }));
  if (old?.startsWith("blob:")) setTimeout(() => URL.revokeObjectURL(old), 5000);
};

const asUrl = (s: Saved) => URL.createObjectURL(new Blob([s.bytes!], { type: s.type }));

/** Fetch a cover: the picture, "none" when there isn't one, or "blocked" when it couldn't be read. */
export async function fetchCover(id: string, size: Size): Promise<Blob | "none" | "blocked"> {
  try {
    const res = await fetch(coverUrl(id, size), { signal: AbortSignal.timeout(30_000) });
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

const asked = new Map<string, string>();
/** The picture used for an album: its own photo, or the catalogue's cover. */
export const coverKey = (a: Pick<Album, "id" | "photo">): string => (a.photo ? `${a.id}-${a.photo}` : a.id);

/** Make sure an album's cover is showing, and saved. Ones owned are kept larger. */
export function wantCover(a: Pick<Album, "id" | "photo" | "owned">): void {
  const key = coverKey(a);
  const how = a.owned ? "500" : "250";
  if (asked.get(key) === how || asked.get(key) === "500") return;
  asked.set(key, how);
  void load(a, key, a.owned ? 500 : 250);
}

async function load(a: Pick<Album, "id" | "photo" | "owned">, key: string, size: Size) {
  if (a.photo) {
    const photo = await dbGet<Saved>("photos", key).catch(() => undefined);
    if (photo?.bytes) show(key, asUrl(photo));
    // Not here yet: syncing brings it (and calls photoArrived).
    else show(key, "");
    return;
  }
  const saved = await dbGet<Saved>("covers", key).catch(() => undefined);
  if (saved?.bytes) {
    show(key, asUrl(saved));
    if (saved.size === 500 || size === 250) return;
  } else if (a.id.startsWith("own-") || (saved?.missingAt && Date.now() - saved.missingAt < ASK_AGAIN)) {
    show(key, "");
    return;
  }
  enqueue(async () => {
    const got = await fetchCover(a.id, size);
    if (got instanceof Blob) {
      const rec: Saved = { type: got.type, bytes: await got.arrayBuffer(), size };
      show(key, asUrl(rec));
      await dbPut("covers", key, rec);
    } else if (got === "none") {
      if (!saved?.bytes) {
        show(key, "");
        await dbPut("covers", key, { type: "", missingAt: Date.now() } satisfies Saved);
      }
    } else {
      asked.delete(key);
      // Couldn't be saved; the page can often still show it straight from the archive.
      if (!saved?.bytes) show(key, navigator.onLine ? coverUrl(a.id, size) : "");
    }
  }, a.owned);
}

/** Look for an album's cover again, even if there wasn't one before. */
export async function refetchCover(a: Pick<Album, "id" | "photo" | "owned">): Promise<void> {
  await dbDelete("covers", a.id);
  asked.delete(a.id);
  wantCover({ ...a, photo: undefined });
}

export async function savePhoto(key: string, blob: Blob): Promise<void> {
  const rec: Saved = { type: blob.type, bytes: await blob.arrayBuffer() };
  await dbPut("photos", key, rec);
  asked.set(key, "500");
  show(key, asUrl(rec));
}

export async function readPhoto(key: string): Promise<Blob | undefined> {
  const rec = await dbGet<Saved>("photos", key);
  return rec?.bytes && new Blob([rec.bytes], { type: rec.type });
}
