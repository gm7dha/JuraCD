/** Scanning a stack: barcodes are taken as fast as they're scanned, and looked up behind the scenes. */
import { create } from "zustand";

import { onTop, outcome, readStack, sameCode, type Outcome, type Scan } from "../model/stack";
import type { FoundAlbum } from "../model/types";
import { byBarcode } from "./identify";
import { keepStack, keptStack } from "./settings";
import { addQuietly, useStore } from "./store";
import { checkArtists } from "./updates";

export const useStack = create<{ stack: Scan[] }>(() => ({ stack: readStack(keptStack()) }));

function put(stack: Scan[]) {
  useStack.setState({ stack });
  // Kept, so closing the app part-way through loses nothing.
  keepStack(stack.length ? JSON.stringify(stack) : null);
}
const settle = (code: string, to: Outcome) => put(useStack.getState().stack.map((s) => (s.code === code ? { code, ...to } : s)));
const has = (code: string) => useStack.getState().stack.some((s) => s.code === code);

/** Put a barcode on the stack. False when it's there already. */
export function scanned(code: string): boolean {
  const before = useStack.getState().stack;
  const after = onTop(before, code);
  if (after === before) return false;
  put(after);
  void work();
  return true;
}

let working = false;
/** Look up what's waiting, one at a time: the catalogue only takes a question a second. */
async function work(): Promise<void> {
  if (working) return;
  working = true;
  let added = false;
  try {
    for (;;) {
      // The first scanned is the first looked up.
      const next = useStack.getState().stack.filter((s) => s.is === "waiting").at(-1);
      if (!next || !navigator.onLine) break;
      try {
        const found = await byBarcode(next.code);
        // Taken off the stack meanwhile: not wanted after all.
        if (!has(next.code)) continue;
        const to = outcome(useStore.getState().lib, found);
        if (to.is === "added") {
          addQuietly(found[0]!);
          added = true;
        }
        settle(next.code, to);
      } catch (e) {
        settle(next.code, { is: "failed", why: e instanceof Error ? e.message : "It couldn't be looked up." });
      }
    }
  } finally {
    working = false;
  }
  if (added) void checkArtists();
}

/** Carry on with anything not looked up yet. */
export function carryOn(): void {
  const { stack } = useStack.getState();
  if (stack.some((s) => s.is === "failed")) put(stack.map((s) => (s.is === "failed" ? { code: s.code, is: "waiting" } : s)));
  void work();
}

/** Say which album a barcode was. */
export function chose(code: string, album: FoundAlbum): void {
  addQuietly(album);
  settle(code, { is: "added", album: album.id });
  void checkArtists();
}

export const takeOff = (code: string): void => put(useStack.getState().stack.filter((s) => s.code !== sameCode(code)));
/** Clear away the ones that are dealt with. The CDs stay in the library. */
export const clearDone = (): void => put(useStack.getState().stack.filter((s) => s.is !== "added" && s.is !== "had"));

export function initStack(): void {
  window.addEventListener("online", carryOn);
  carryOn();
}
