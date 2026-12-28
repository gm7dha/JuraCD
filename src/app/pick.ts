/** Picking a CD to play. */
import { create } from "zustand";

import { pickOne } from "../model/pick";
import { openAlbum, swapAlbum } from "./route";

/** The CD picked, and the ones it was picked from. */
export const usePick = create<{ id: string | null; from: string[] }>(() => ({ id: null, from: [] }));

/** Picked since the app was opened, so the same ones don't keep coming up. */
const had = new Set<string>();

function choose(from: string[]): string | undefined {
  const id = pickOne(from, had, Math.random());
  if (!id) return;
  had.add(id);
  usePick.setState({ id, from });
  return id;
}

export function pickFrom(ids: string[]): void {
  const id = choose(ids);
  if (id) openAlbum(id);
}

export function pickAnother(): void {
  const id = choose(usePick.getState().from);
  if (id) swapAlbum(id);
}
