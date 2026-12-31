/** Choices kept on this device only. */
import { create } from "zustand";

import { ALBUM_SORTS, ARTIST_SORTS, type ArtistSort, type SortBy } from "../model/library";
import { dbDelete } from "./db";

/** How albums can be shown; artists only have the first two. */
const LAYOUTS = ["grid", "list", "shelf", "flick"] as const;
export type Layout = (typeof LAYOUTS)[number];
const ARTIST_LAYOUTS = ["grid", "list"] as const;
export type ArtistLayout = (typeof ARTIST_LAYOUTS)[number];
/** How the Cover wall looks. */
export const WALL_STYLES = ["mosaic", "drift", "single", "rainbow", "table"] as const;
export type WallStyle = (typeof WALL_STYLES)[number];
export type Theme = "system" | "light" | "dark";
/** What the whole app wears; the colours are in themes.css. */
const LOOKS = ["usual", "clean", "modern", "contemporary", "jazz", "popart", "americana", "coffee", "sixties", "hifi", "neon", "black"] as const;
export type Look = (typeof LOOKS)[number];
/** These are dark whatever the device or the light-or-dark choice says. */
export const alwaysDark = (look: Look): boolean => look === "neon" || look === "black" || look === "jazz";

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
  look: Look;
  googleKey: string | null;
  claudeKey: string | null;
  /** How albums are shown, and wishes, and artists. */
  sort: SortBy;
  wishSort: SortBy;
  artistSort: ArtistSort;
  layout: Layout;
  artistLayout: ArtistLayout;
  wallStyle: WallStyle;
  hideInstallHint: boolean;
}

export const useSettings = create<Settings>(() => ({
  theme: one(read("theme"), ["system", "light", "dark"] as const, "system"),
  look: one(read("look"), LOOKS, "usual"),
  googleKey: read("googleKey"),
  claudeKey: read("claudeKey"),
  sort: one(read("sort"), ALBUM_SORTS, "artist"),
  wishSort: one(read("wishSort"), ALBUM_SORTS, "artist"),
  artistSort: one(read("artistSort"), ARTIST_SORTS, "name"),
  layout: one(read("layout"), LAYOUTS, "grid"),
  artistLayout: one(read("artistLayout"), ARTIST_LAYOUTS, "grid"),
  wallStyle: one(read("wallStyle"), WALL_STYLES, "mosaic"),
  hideInstallHint: read("hideInstallHint") === "1",
}));

// Version 0.13.0 had a Concerts page: its key, place and listings aren't needed any more.
for (const key of ["gigKey", "place", "within"]) write(key, null);
void dbDelete("kv", "gigs").catch(() => undefined);

const dark = window.matchMedia("(prefers-color-scheme: dark)");
/** Whether the app is showing light words on dark. */
export const useDark = create<boolean>(() => false);
export function applyTheme(): void {
  const { theme, look } = useSettings.getState();
  const on = alwaysDark(look) || (theme === "system" ? dark.matches : theme === "dark");
  document.documentElement.dataset.theme = on ? "dark" : "light";
  document.documentElement.dataset.look = look;
  useDark.setState(on, true);
}
dark.addEventListener("change", applyTheme);

export function setTheme(theme: Theme): void {
  write("theme", theme === "system" ? null : theme);
  useSettings.setState({ theme });
  applyTheme();
}
export function setLook(look: Look): void {
  write("look", look === "usual" ? null : look);
  useSettings.setState({ look });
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
/** Change how albums, artists or the Cover wall are shown. */
export function setShown(choice: Partial<Pick<Settings, "sort" | "wishSort" | "artistSort" | "layout" | "artistLayout" | "wallStyle">>): void {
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
