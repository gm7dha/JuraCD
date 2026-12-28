/** A stack of CDs whose barcodes are scanned one after another. */
import { ownedAlready } from "./library";
import type { FoundAlbum, Library } from "./types";

/** What became of a barcode. */
export type Outcome =
  /** Not looked up yet, or it couldn't be because of the connection. */
  | { is: "waiting" }
  | { is: "failed"; why: string }
  | { is: "added" | "had"; album: string }
  /** Several albums share it, so the person says which. */
  | { is: "choose"; found: FoundAlbum[] }
  | { is: "unknown" };
export type Scan = { code: string } & Outcome;

/** One code however it's written: American ones have 12 digits, or 13 with a 0 in front. */
export const sameCode = (code: string): string => code.replace(/\D/g, "").replace(/^0+/, "");

/** The stack with this barcode on top, or the same stack when it's there already. */
export const onTop = (stack: Scan[], code: string): Scan[] => (stack.some((s) => s.code === sameCode(code)) ? stack : [{ code: sameCode(code), is: "waiting" }, ...stack]);

/** What to do about the albums found for a barcode. */
export function outcome(lib: Library, found: FoundAlbum[]): Outcome {
  for (const f of found) {
    const mine = ownedAlready(lib, f);
    if (mine) return { is: "had", album: mine.id };
  }
  const [first] = found;
  if (!first) return { is: "unknown" };
  return found.length > 1 ? { is: "choose", found } : { is: "added", album: first.id };
}

/** Still wanting something from the person, or from the connection. */
export const unsettled = (stack: Scan[]): Scan[] => stack.filter((s) => s.is !== "added" && s.is !== "had");

/** A stack kept from last time. Anything that isn't one is an empty stack. */
export function readStack(text: string | null): Scan[] {
  try {
    const all: unknown = JSON.parse(text ?? "[]");
    return Array.isArray(all) ? all.filter((s: Partial<Scan> | null): s is Scan => typeof s?.code === "string" && typeof s.is === "string") : [];
  } catch {
    return [];
  }
}

/**
 * Tells when a barcode has been seen clearly. A blurred one can be misread now
 * and then, so it has to be read the same twice running. Each is told once
 * while it stays in view.
 */
export function steady(): (code: string | null) => string | null {
  let last: string | null = null;
  let told: string | null = null;
  let blanks = 0;
  return (code) => {
    if (!code) {
      // A few pictures with nothing in them, and the CD has been taken away.
      if (++blanks > 5) last = told = null;
      return null;
    }
    blanks = 0;
    const again = code === last;
    last = code;
    if (!again || code === told) return null;
    told = code;
    return code;
  };
}
