/** The app's state: the library, kept saved on this device and synced when that's set up. */
import { create } from "zustand";

import * as L from "../model/library";
import type { FoundAlbum, Library } from "../model/types";
import { fetchCover, photoKey, savePhoto, wantCover } from "./covers";
import { loadLibrary, saveChanges } from "./db";

interface State {
  ready: boolean;
  lib: Library;
  /** Something that went wrong and needs saying until it's sorted. */
  problem: string | null;
  toast: { text: string; id: number } | null;
  /** What the background look-up of artists is doing, in words. */
  checking: string | null;
}

export const useStore = create<State>(() => ({ ready: false, lib: L.emptyLibrary(), problem: null, toast: null, checking: null }));

let toasts = 0;
export const toast = (text: string): void => useStore.setState({ toast: { text, id: ++toasts } });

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

// ---------------------------------------------------------------- what the person does

/** Put a found album on the shelf. With no cover to be had, the person's own photo is used. */
export function addAlbum(found: FoundAlbum, photo: Blob | null): void {
  change((lib) => L.addOwned(lib, found, Date.now()));
  const album = useStore.getState().lib.albums[found.id]!;
  if (photo && !album.photo) {
    if (found.id.startsWith("own-")) void usePhoto(found.id, photo);
    else void fetchCover(found.id, 250).then((c) => (c === "none" ? usePhoto(found.id, photo) : wantCover(album)));
  } else wantCover(album);
}

export function tick(id: string, owned: boolean): void {
  change((lib) => L.setOwned(lib, id, owned, Date.now()));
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
