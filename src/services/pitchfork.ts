/** The Pitchfork list: taking in an email, a list or screenshots, and finding each album behind the scenes. */
import { create } from "zustand";

import { emptyLibrary } from "../model/library";
import { searchWords } from "../model/match";
import * as P from "../model/pitchfork";
import { words } from "../model/text";
import type { FoundAlbum } from "../model/types";
import { dbGet, dbPut } from "./db";
import { readAlbumsWithGoogle } from "./google";
import { searchAlbums, searchLoosely } from "./musicbrainz";
import { openPicture, shrink } from "./pictures";
import { readLines } from "./read";
import { useSettings } from "./settings";
import { toast, useStore } from "./store";

interface State {
  picks: P.Picks;
  /** What's being done with what was just handed over, in words. */
  busy: string | null;
  note: string | null;
}
export const usePitchfork = create<State>(() => ({ picks: {}, busy: null, note: null }));

const listeners = new Set<() => void>();
/** Told when there's something for the other devices. */
export const onPicks = (fn: () => void): void => void listeners.add(fn);
const tellOthers = () => listeners.forEach((fn) => fn());

let saving: Promise<void> = Promise.resolve();
export function changePicks(edit: (p: P.Picks) => P.Picks, quiet = false): void {
  const before = usePitchfork.getState().picks;
  const picks = edit(before);
  if (picks === before) return;
  usePitchfork.setState({ picks });
  saving = saving.then(() => dbPut("kv", "pitchfork", usePitchfork.getState().picks)).catch(() => useStore.setState({ problem: "Your Pitchfork list couldn't be saved on this device. It may be out of space." }));
  showAlbums(picks);
  if (!quiet) tellOthers();
}

/** Albums that aren't in the library are kept beside it, so they can be opened, ticked and wished for like any others. */
function showAlbums(picks: P.Picks): void {
  const { lib, peek } = useStore.getState();
  const extra = emptyLibrary();
  const now = Date.now();
  for (const { album, gone } of Object.values(picks)) {
    if (!album || gone || peek.albums[album.id]) continue;
    const { id, title, date, kind, artistId, artistName, artistSort } = album;
    extra.albums[id] = { id, artist: artistId, title, date, kind, facts: now, changed: 0, owned: false };
    if (!peek.artists[artistId]) extra.artists[artistId] = lib.artists[artistId] ?? { id: artistId, name: artistName, sort: artistSort, facts: now, changed: now };
  }
  if (Object.keys(extra.albums).length) useStore.setState({ peek: { artists: { ...extra.artists, ...peek.artists }, albums: { ...extra.albums, ...peek.albums } } });
}

// ---------------------------------------------------------------- taking things in

const LONGEST = 60_000;
type Handed = string | Blob[];

/** Ask whichever helper has a key. Null when there's none. */
async function askHelpers(from: Handed): Promise<P.Tip[] | null> {
  const { googleKey, claudeKey } = useSettings.getState();
  let problem: unknown;
  if (googleKey) {
    try {
      usePitchfork.setState({ busy: "Google is picking out the albums…" });
      return await readAlbumsWithGoogle(from, googleKey);
    } catch (e) {
      problem = e;
    }
  }
  if (claudeKey) {
    usePitchfork.setState({ busy: "Claude is picking out the albums…" });
    return (await import("./claude")).readAlbumsWithClaude(from, claudeKey);
  }
  if (problem) throw problem;
  return null;
}

const NO_KEY = "Turn on free picture recognition in Settings and Google can read whole emails and screenshots.";

async function takeIn(busy: string, read: () => Promise<{ tips: P.Tip[]; note?: string }>): Promise<boolean> {
  if (usePitchfork.getState().busy) return false;
  usePitchfork.setState({ busy, note: null });
  try {
    const { tips, note } = await read();
    if (!tips.length) {
      usePitchfork.setState({ note: note ?? "No albums could be made out in that." });
      return false;
    }
    let fresh = 0;
    changePicks((picks) => {
      const after = P.addTips(picks, tips, Date.now());
      fresh = after.fresh;
      return after.picks;
    });
    const had = tips.length - fresh;
    toast(fresh ? `${fresh} ${fresh === 1 ? "album" : "albums"} added${had ? `. ${had} ${had === 1 ? "was" : "were"} here already` : ""}.` : "Those are all here already.");
    if (note) usePitchfork.setState({ note });
    void findAlbums();
    return true;
  } catch (e) {
    usePitchfork.setState({ note: e instanceof Error ? e.message : "That couldn't be read. Try again." });
    return false;
  } finally {
    usePitchfork.setState({ busy: null });
  }
}

/** An email or a list, as pasted. A plain list is read here; anything wordier needs a helper. */
export const takeText = (text: string): Promise<boolean> =>
  takeIn("Reading it…", async () => {
    const mine = P.readList(text);
    if (mine.sure) return mine;
    try {
      const theirs = await askHelpers(P.withoutAddresses(text).slice(0, LONGEST));
      if (theirs) return { tips: theirs };
    } catch (e) {
      if (!mine.tips.length) throw e;
      return { tips: mine.tips, note: `${e instanceof Error ? e.message : "It couldn't be looked at."} These are the albums that could be made out without it.` };
    }
    return { tips: mine.tips, note: mine.tips.length ? `Only the plainest lines could be read. ${NO_KEY}` : `No albums could be made out in that. ${NO_KEY}` };
  });

export const takePictures = (files: Blob[]): Promise<boolean> =>
  takeIn(files.length > 1 ? "Reading the screenshots…" : "Reading the screenshot…", async () => {
    const pictures = await Promise.all(files.slice(0, 10).map(async (f) => shrink(await openPicture(f), 2000)));
    const theirs = await askHelpers(pictures);
    if (theirs) return { tips: theirs };
    const lines: string[] = [];
    for (const p of pictures) lines.push(...(await readLines(p)));
    const { tips } = P.readList(lines.join("\n"));
    return { tips, note: tips.length ? undefined : `No albums could be made out. ${NO_KEY}` };
  });

/** Take one off the list, with a way back. */
export function removePick(key: string): void {
  const { title } = usePitchfork.getState().picks[key]!;
  changePicks((p) => P.takeOut(p, key, Date.now()));
  toast(`${title} is off your Pitchfork list.`, () => changePicks((p) => P.putBack(p, key, Date.now())));
}

// ---------------------------------------------------------------- finding them

async function lookFor(tip: P.Tip): Promise<FoundAlbum | null> {
  const wanted = [...new Set(words(`${tip.artist} ${P.shortTitle(tip.title)}`))];
  const exact = P.bestMatch(await searchAlbums(wanted, true), tip);
  return exact ?? P.bestMatch(await searchLoosely(searchWords(wanted), true), tip);
}

let working = false;
/** One at a time, as the catalogue takes a question a second. Closing the app loses nothing: it carries on next time. */
export async function findAlbums(): Promise<void> {
  if (working) return;
  working = true;
  let any = false;
  try {
    for (;;) {
      const { picks } = usePitchfork.getState();
      const key = P.nextToFind(picks, Date.now());
      if (!key || !navigator.onLine) break;
      const album = await lookFor(picks[key]!);
      changePicks((p) => P.matched(p, key, album, Date.now()), true);
      any = true;
    }
  } catch {
    // The catalogue can't be reached: they're tried again when the page or the app is next opened.
  } finally {
    working = false;
  }
  if (any) tellOthers();
}

export async function initPitchfork(): Promise<void> {
  const kept = await dbGet<P.Picks>("kv", "pitchfork").catch(() => undefined);
  if (kept) {
    usePitchfork.setState((s) => ({ picks: P.mergePicks(kept, s.picks) }));
    showAlbums(kept);
  }
  window.addEventListener("online", () => void findAlbums());
  void findAlbums();
}
