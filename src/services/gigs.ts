/**
 * Concerts, from Ticketmaster's free listings, with the person's own key. Every
 * UK date by each artist is fetched, and how far away they are is worked out on
 * the device, so where the person lives is never sent.
 */
import { create } from "zustand";

import { dueGigs, readGigs, readTowns, type EventAnswer, type KeptGigs, type Place, type TownChoice } from "../model/gigs";
import { dbGet, dbPut } from "./db";
import { useSettings } from "./settings";
import { useStore } from "./store";

const API = "https://app.ticketmaster.com/discovery/v2/events.json";
const TOWNS = "https://api.postcodes.io/places";
/** Ticketmaster allows five questions a second. */
const GAP = 260;
const DAY = 20 * 3_600_000;

interface State {
  ready: boolean;
  kept: KeptGigs;
  /** How far through the artists it is, while it's looking. */
  checking: { done: number; of: number } | null;
  problem: string | null;
}
export const useGigs = create<State>(() => ({ ready: false, kept: {}, checking: null, problem: null }));

const pause = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

async function ask(key: string, about: Record<string, string>): Promise<EventAnswer> {
  let res: Response;
  try {
    res = await fetch(`${API}?${new URLSearchParams({ apikey: key, countryCode: "GB", classificationName: "music", sort: "date,asc", ...about })}`, { signal: AbortSignal.timeout(20_000) });
  } catch {
    // A refused key can look the same as no connection from inside a web page.
    throw new Error(navigator.onLine ? "Couldn't get an answer from Ticketmaster. If it keeps happening, check your key in Settings, under Concerts." : "You're offline just now.");
  }
  if (res.ok) return (await res.json()) as EventAnswer;
  if (res.status === 401 || res.status === 403) throw new Error("Ticketmaster didn't accept the key. Check you copied all of it.");
  if (res.status === 429) throw new Error("That's all Ticketmaster allows for now. Try again later.");
  throw new Error(`Ticketmaster isn't working just now (${res.status}). Try again in a while.`);
}

/** Does Ticketmaster accept this key? */
export const checkGigKey = async (key: string): Promise<void> => void (await ask(key, { size: "1" }));

/** Look up the artists not looked up today, or `everyone` again. */
export async function findGigs(everyone = false): Promise<void> {
  if (useGigs.getState().checking) return;
  const key = useSettings.getState().gigKey;
  if (!key) return;
  // Claimed at once, so a second call can't start the same work.
  useGigs.setState({ checking: { done: 0, of: 0 }, problem: null });
  try {
    if (!useGigs.getState().ready) useGigs.setState({ kept: (await dbGet<KeptGigs>("kv", "gigs").catch(() => undefined)) ?? {}, ready: true });
    const { lib } = useStore.getState();
    const now = Date.now();
    const due = dueGigs(lib, useGigs.getState().kept, everyone ? now : now - DAY);
    for (const [done, artist] of due.entries()) {
      // Turned off part-way.
      if (useSettings.getState().gigKey !== key) break;
      useGigs.setState({ checking: { done, of: due.length } });
      const gigs = readGigs(await ask(key, { keyword: artist.name, size: "100" }), artist.name);
      useGigs.setState((s) => ({ kept: { ...s.kept, [artist.id]: { at: Date.now(), gigs } } }));
      await pause(GAP);
    }
  } catch (e) {
    useGigs.setState({ problem: e instanceof Error ? e.message : "Couldn't look for concerts just now." });
  } finally {
    useGigs.setState({ checking: null });
    await dbPut("kv", "gigs", useGigs.getState().kept).catch(() => undefined);
  }
}

/** UK towns with a name like this. */
export async function findTowns(typed: string): Promise<TownChoice[]> {
  const res = await fetch(`${TOWNS}?${new URLSearchParams({ q: typed, limit: "20" })}`, { signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (!res?.ok) throw new Error("Couldn't look up towns just now. Try again in a minute.");
  return readTowns(((await res.json()) as { result?: [] | null }).result, typed).slice(0, 6);
}

/** Where this device is, which it asks the person's permission for. */
export const whereAmI = (): Promise<Place> =>
  new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error("This device can't say where it is. Type your town instead."));
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => ok({ name: "", lat: coords.latitude, lon: coords.longitude }),
      (e) => no(new Error(e.code === e.PERMISSION_DENIED ? "JuraCD isn't allowed to use your location. Type your town instead." : "Your location couldn't be found just now. Type your town instead.")),
      { maximumAge: 600_000, timeout: 15_000 },
    );
  });
