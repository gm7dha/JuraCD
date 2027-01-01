/** The app's state: the library, kept saved on this device and synced when that's set up. */
import { create } from "zustand";

import * as L from "../model/library";
import type { Album, Artist, FoundAlbum, Library } from "../model/types";
import { fetchCover, photoKey, savePhoto, wantCover } from "./covers";
import { loadLibrary, saveChanges } from "./db";

interface State {
  ready: boolean;
  lib: Library;
  /** Artists being looked at who aren't in the library, and their albums. Never kept. */
  peek: Library;
  /** Something that went wrong and needs saying until it's sorted. */
  problem: string | null;
  toast: { text: string; id: number; undo?: () => void } | null;
  /** What the background look-up of artists is doing, in words. */
  checking: string | null;
  /** The album that has just gone on the shelf, while asking where it was bought, its price and its condition. */
  asking: string | null;
}

export const useStore = create<State>(() => ({ ready: false, lib: L.emptyLibrary(), peek: L.emptyLibrary(), problem: null, toast: null, checking: null, asking: null }));

let toasts = 0;
/** A word at the foot of the screen, with an Undo when there's something to undo. */
export const toast = (text: string, undo?: () => void): void => useStore.setState({ toast: { text, id: ++toasts, undo } });

let saved = L.emptyLibrary();
let saving: Promise<void> = Promise.resolve();

function save() {
  saving = saving.then(async () => {
    const { lib } = useStore.getState();
    if (lib === saved) return;
    try {
      await saveChanges(saved, lib);
      saved = lib;
      if (useStore.getState().problem) useStore.setState({ problem: null });
    } catch {
      useStore.setState({ problem: "Your last change couldn't be saved on this device. It may be out of space." });
    }
  });
}

const listeners = new Set<() => void>();
/** Told after each change made on this device (but not quiet ones). */
export const onChange = (fn: () => void): void => void listeners.add(fn);

/**
 * Change the library. `quiet` = it needn't be shared straight away: it came from
 * the other devices, or it's only facts from the catalogue, which arrive every
 * few seconds and would hold up (or crowd) the sharing of what the person does.
 */
export function change(edit: (lib: Library) => Library, quiet = false): void {
  const before = useStore.getState().lib;
  const lib = edit(before);
  if (lib === before) return;
  useStore.setState({ lib });
  save();
  if (!quiet) for (const fn of listeners) fn();
}

export async function start(): Promise<void> {
  try {
    saved = await loadLibrary();
    useStore.setState({ lib: saved, ready: true });
  } catch {
    useStore.setState({ ready: true, problem: "This browser won't let JuraCD keep your library here. Private browsing can cause this." });
  }
  // Ask the browser not to clear the library when it's short of space.
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** An album in the library, or one only being looked at. */
export const albumIn = ({ lib, peek }: Pick<State, "lib" | "peek">, id: string): Album | undefined => lib.albums[id] ?? peek.albums[id];
export function artistIn({ lib, peek }: Pick<State, "lib" | "peek">, id: string): Artist | undefined {
  const a = lib.artists[id];
  return a && !a.removed ? a : peek.artists[id];
}

/** Change an album quietly wherever it is: in the library, or only being looked at. */
export function changeWhere(id: string, edit: (lib: Library) => Library): void {
  if (useStore.getState().lib.albums[id]) change(edit, true);
  else useStore.setState((s) => ({ peek: edit(s.peek) }));
}

// ---------------------------------------------------------------- what the person does

/** The library with this album in it, along with its artist's others, if it was only being looked at. */
function withAlbum(lib: Library, id: string, now: number): Library {
  const { peek } = useStore.getState();
  const album = lib.albums[id] ? undefined : peek.albums[id];
  return album ? L.adoptArtist(lib, peek, album.artist, now) : lib;
}

/** Make a change that may put an album on the shelf, and if it's newly there, ask about it. */
function shelve(id: string, edit: (lib: Library) => Library): void {
  const had = useStore.getState().lib.albums[id]?.owned;
  change(edit);
  if (!had && useStore.getState().lib.albums[id]?.owned) useStore.setState({ asking: id });
}
/** Ask about a CD that's on the shelf already. */
export const askAbout = (id: string): void => useStore.setState({ asking: id });
export const doneAsking = (): void => useStore.setState({ asking: null });

/** Put a found album on the shelf without asking about it: one of many. */
export function addQuietly(found: FoundAlbum): void {
  change((lib) => L.addOwned(lib, found, Date.now()));
  wantCover(useStore.getState().lib.albums[found.id]!);
}

/** Put a found album on the shelf. With no cover to be had, the person's own photo is used. */
export function addAlbum(found: FoundAlbum, photo: Blob | null): void {
  shelve(found.id, (lib) => L.addOwned(lib, found, Date.now()));
  const album = useStore.getState().lib.albums[found.id]!;
  if (photo && !album.photo) {
    if (found.id.startsWith("own-")) void usePhoto(found.id, photo);
    else void fetchCover(found.id, 250).then((c) => (c === "none" ? usePhoto(found.id, photo) : wantCover(album)));
  } else wantCover(album);
}

export function tick(id: string, owned: boolean): void {
  const now = Date.now();
  shelve(id, (lib) => L.setOwned(withAlbum(lib, id, now), id, owned, now));
}

/** Put an album on the wish list, or take it off. `found` = one from a search, perhaps not in the library. */
export function wish(id: string, wanted: boolean, found?: FoundAlbum): void {
  const now = Date.now();
  const { wanted: since, ordered } = useStore.getState().lib.albums[id] ?? {};
  change((lib) => (found && wanted ? L.addWanted(lib, found, now) : L.setWanted(withAlbum(lib, id, now), id, wanted, now)));
  const title = found?.title ?? albumIn(useStore.getState(), id)?.title;
  toast(
    wanted ? `${title} is on your wish list.` : `${title} is off your ${ordered ? "Ordered" : "wish"} list.`,
    // Back where it was among the newest too, and still ordered.
    !wanted && since
      ? () =>
          change((lib) => {
            const back = L.setWanted(lib, id, true, Date.now(), since);
            return ordered ? L.setOrdered(back, id, true, Date.now(), ordered) : back;
          })
      : undefined,
  );
}

/** Mark an album on the wish list as ordered, or not after all. */
export function order(id: string, ordered: boolean): void {
  const album = useStore.getState().lib.albums[id];
  if (!album) return;
  const since = album.ordered;
  const set = (on: boolean) => change((lib) => L.setOrdered(lib, id, on, Date.now(), since));
  set(ordered);
  toast(ordered ? `${album.title} has moved to Ordered.` : `${album.title} is back on your wish list.`, () => set(!ordered));
}

/** Make a photo the album's cover. */
export async function usePhoto(id: string, photo: Blob): Promise<void> {
  const stamp = Date.now();
  await savePhoto(photoKey(id, stamp), photo);
  change((lib) => L.setCover(lib, id, { photo: stamp }, stamp));
}

/** Make a photo the artist's picture. */
export async function useArtistPhoto(id: string, photo: Blob): Promise<void> {
  const stamp = Date.now();
  await savePhoto(photoKey(id, stamp), photo);
  change((lib) => L.setArtistPhoto(lib, id, { photo: stamp }, stamp));
}
