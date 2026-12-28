/** Choices kept on this device only. */
import { create } from "zustand";

import type { Place } from "../model/gigs";
import { ALBUM_SORTS, ARTIST_SORTS, type ArtistSort, type SortBy } from "../model/library";

export type Layout = "grid" | "list";
export type Theme = "system" | "light" | "dark";

const read = (key: string): string | null => {
  try {
    return localStorage.getItem(`juracd.${key}`);
  } catch {
    return null;
  }
};
const write = (key: string, value: string | null) => {
  try {
    if (value) localStorage.setItem(`juracd.${key}`, value);
    else localStorage.removeItem(`juracd.${key}`);
  } catch {
    // Not kept for next time; still used now.
  }
};

const one = <T extends string>(value: string | null, of: readonly T[], usual: T): T => (of.includes(value as T) ? (value as T) : usual);

interface Settings {
  theme: Theme;
  googleKey: string | null;
  claudeKey: string | null;
  /** Ticketmaster's, for concerts, and where they should be near: within so many miles, or 0 for anywhere. */
  gigKey: string | null;
  place: Place | null;
  within: number;
  /** How albums are shown, and wishes, and artists. */
  sort: SortBy;
  wishSort: SortBy;
  artistSort: ArtistSort;
  layout: Layout;
  artistLayout: Layout;
  hideInstallHint: boolean;
}

export const DISTANCES = [10, 25, 50, 100, 0];

function readPlace(): Place | null {
  try {
    const p = JSON.parse(read("place") ?? "null") as Partial<Place> | null;
    return p && typeof p.name === "string" && Number.isFinite(p.lat) && Number.isFinite(p.lon) ? (p as Place) : null;
  } catch {
    return null;
  }
}

const LAYOUTS = ["grid", "list"] as const;
export const useSettings = create<Settings>(() => ({
  theme: one(read("theme"), ["system", "light", "dark"] as const, "system"),
  googleKey: read("googleKey"),
  claudeKey: read("claudeKey"),
  gigKey: read("gigKey"),
  place: readPlace(),
  within: DISTANCES.find((d) => String(d) === read("within")) ?? 50,
  sort: one(read("sort"), ALBUM_SORTS, "artist"),
  wishSort: one(read("wishSort"), ALBUM_SORTS, "artist"),
  artistSort: one(read("artistSort"), ARTIST_SORTS, "name"),
  layout: one(read("layout"), LAYOUTS, "grid"),
  artistLayout: one(read("artistLayout"), LAYOUTS, "grid"),
  hideInstallHint: read("hideInstallHint") === "1",
}));

const dark = window.matchMedia("(prefers-color-scheme: dark)");
export function applyTheme(): void {
  const { theme } = useSettings.getState();
  document.documentElement.dataset.theme = theme === "system" ? (dark.matches ? "dark" : "light") : theme;
}
dark.addEventListener("change", applyTheme);

export function setTheme(theme: Theme): void {
  write("theme", theme === "system" ? null : theme);
  useSettings.setState({ theme });
  applyTheme();
}
export function setGoogleKey(key: string | null): void {
  write("googleKey", key);
  useSettings.setState({ googleKey: key });
}
export function setClaudeKey(key: string | null): void {
  write("claudeKey", key);
  useSettings.setState({ claudeKey: key });
}
export function setGigKey(key: string | null): void {
  write("gigKey", key);
  useSettings.setState({ gigKey: key });
}
export function setPlace(place: Place): void {
  write("place", JSON.stringify(place));
  useSettings.setState({ place });
}
export function setWithin(within: number): void {
  write("within", String(within));
  useSettings.setState({ within });
}
/** Change how albums or artists are shown, or which copies are looked for. */
export function setShown(choice: Partial<Pick<Settings, "sort" | "wishSort" | "artistSort" | "layout" | "artistLayout">>): void {
  for (const [key, value] of Object.entries(choice)) write(key, value);
  useSettings.setState(choice);
}
/** Which fun facts have been told, so they aren't told again too soon. */
export const factsTold = (): string[] => (read("factsTold") ?? "").split(" ").filter(Boolean);
export const setFactsTold = (ids: string[]): void => write("factsTold", ids.join(" "));
/** The stack being scanned, as text. */
export const keptStack = (): string | null => read("stack");
export const keepStack = (text: string | null): void => write("stack", text);
export function dismissInstallHint(): void {
  write("hideInstallHint", "1");
  useSettings.setState({ hideInstallHint: true });
}
