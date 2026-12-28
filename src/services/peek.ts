/** Looking at an artist who isn't in the library: their albums and photo are fetched, but not kept unless one is ticked or wished for. */
import { create } from "zustand";

import * as L from "../model/library";
import type { FoundArtist } from "../model/types";
import { photoFor } from "./commons";
import { artistById, discography } from "./musicbrainz";
import { useStore } from "./store";

/** Why an artist couldn't be fetched, by id. */
export const usePeeking = create<Record<string, string | null>>(() => ({}));

const asking = new Set<string>();

/** Show an artist found in a search straight away, before their albums are fetched. */
export function peekArtist({ id, name, sort }: FoundArtist): void {
  const now = Date.now();
  useStore.setState(({ peek }) => (peek.artists[id] ? {} : { peek: { ...peek, artists: { ...peek.artists, [id]: { id, name, sort, facts: now, changed: now } } } }));
}

export async function peekAt(id: string): Promise<void> {
  if (asking.has(id) || useStore.getState().peek.artists[id]?.full) return;
  asking.add(id);
  usePeeking.setState({ [id]: null });
  try {
    if (!useStore.getState().peek.artists[id]) peekArtist(await artistById(id));
    const albums = await discography(useStore.getState().peek.artists[id]!);
    useStore.setState(({ peek }) => ({ peek: L.mergeCatalogue(peek, albums, [id], [], Date.now()) }));
  } catch (e) {
    usePeeking.setState({ [id]: e instanceof Error ? e.message : "Their albums couldn't be fetched." });
    return;
  } finally {
    asking.delete(id);
  }
  // A photo is nice to have; one is looked for again if the artist joins the library.
  const file = await photoFor(id).catch(() => undefined);
  if (file) useStore.setState(({ peek }) => ({ peek: L.setFoundPicture(peek, id, file, Date.now()) }));
}
