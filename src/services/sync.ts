/** Keeps this device's library and the shared one (see github.ts) the same. */
import { create } from "zustand";

import { mergeLibraries, readLibrary, writeLibrary } from "../model/library";
import { photoKey, readPhoto, savePhoto } from "./covers";
import { dbGet, dbPut } from "./db";
import { connect, readShared, readSharedPhoto, SyncError, writeShared, writeSharedPhoto, type Connection } from "./github";
import { change, onChange, useStore } from "./store";

const KEY = "juracd.sync";

interface SyncState {
  connection: Connection | null;
  state: "idle" | "busy" | "error";
  message: string | null;
  lastSync: number | null;
}

function stored(): Connection | null {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? "null") as Connection | null;
    return c?.token && c.owner ? c : null;
  } catch {
    return null;
  }
}

export const useSync = create<SyncState>(() => ({ connection: null, state: "idle", message: null, lastSync: null }));

/** Which kind of device this is, for the notes in the shared library's history. */
const device = () => (/iPhone/.test(navigator.userAgent) ? "iPhone" : /iPad/.test(navigator.userAgent) ? "iPad" : /Mac/.test(navigator.userAgent) ? "Mac" : "another device");

let running = false;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

/** Sync shortly: several changes in a row go together. */
export function syncSoon(ms = 3000): void {
  if (!useSync.getState().connection) return;
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

export async function syncNow(): Promise<void> {
  const { connection } = useSync.getState();
  if (!connection) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  useSync.setState({ state: "busy" });
  try {
    await syncLibrary(connection);
    await syncPhotos(connection);
    if (useSync.getState().connection === connection) useSync.setState({ state: "idle", message: null, lastSync: Date.now() });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Syncing didn't work this time.";
    if (useSync.getState().connection === connection) useSync.setState({ state: "error", message });
  } finally {
    running = false;
    if (again) {
      again = false;
      syncSoon(500);
    }
  }
}

async function syncLibrary(c: Connection) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const shared = await readShared(c);
    if (useSync.getState().connection !== c) return;
    if (shared) {
      const theirs = readLibrary(shared.text);
      change((mine) => {
        const merged = mergeLibraries(mine, theirs);
        return writeLibrary(merged) === writeLibrary(mine) ? mine : merged;
      }, true);
    }
    const text = writeLibrary(useStore.getState().lib);
    if (text === shared?.text) return;
    if (await writeShared(c, text, shared?.sha ?? null, `Update from ${device()}`)) return;
    // The other device saved in between: go round again.
    await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
  }
  throw new SyncError("Your other device is saving too. This will sync again shortly.", "offline");
}

async function syncPhotos(c: Connection) {
  const sent = new Set(await dbGet<string[]>("kv", "sentPhotos"));
  const { albums, artists } = useStore.getState().lib;
  for (const { id, photo } of [...Object.values(albums), ...Object.values(artists)]) {
    if (!photo) continue;
    const key = photoKey(id, photo);
    if (sent.has(key)) continue;
    const mine = await readPhoto(key);
    if (mine) await writeSharedPhoto(c, key, mine);
    else {
      const theirs = await readSharedPhoto(c, key);
      if (!theirs) continue;
      await savePhoto(key, theirs);
    }
    sent.add(key);
    await dbPut("kv", "sentPhotos", [...sent]);
  }
}

/** Set syncing up with a key. Throws a plain-English SyncError if it won't work. */
export async function startSyncing(token: string): Promise<void> {
  const connection = await connect(token.trim());
  localStorage.setItem(KEY, JSON.stringify(connection));
  // A different place to share: everything needs sending again.
  await dbPut("kv", "sentPhotos", []);
  useSync.setState({ connection, state: "idle", message: null, lastSync: null });
  await syncNow();
}

/** Stop syncing here. The library stays on this device and in the shared copy. */
export function stopSyncing(): void {
  localStorage.removeItem(KEY);
  clearTimeout(timer);
  useSync.setState({ connection: null, state: "idle", message: null, lastSync: null });
}

export function initSync(): void {
  useSync.setState({ connection: stored() });
  onChange(() => syncSoon());
  const wake = () => document.visibilityState === "visible" && syncSoon(0);
  document.addEventListener("visibilitychange", wake);
  window.addEventListener("online", wake);
  setInterval(wake, 120_000);
  void syncNow();
}
