/** Choices kept on this device only. */
import { create } from "zustand";

import { ALBUM_SORTS, ARTIST_SORTS, type ArtistSort, type SortBy } from "../model/library";

export type View = "albums" | "artists";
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
  /** How the library is shown: each view keeps its own order and layout. */
  view: View;
  sort: SortBy;
  artistSort: ArtistSort;
  layout: Layout;
  artistLayout: Layout;
  hideInstallHint: boolean;
}

const LAYOUTS = ["grid", "list"] as const;
export const useSettings = create<Settings>(() => ({
  theme: one(read("theme"), ["system", "light", "dark"] as const, "system"),
  googleKey: read("googleKey"),
  claudeKey: read("claudeKey"),
  view: one(read("view"), ["albums", "artists"] as const, "albums"),
  sort: one(read("sort"), ALBUM_SORTS, "artist"),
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
/** Change how the library is shown. */
export function setShown(choice: Partial<Pick<Settings, "view" | "sort" | "artistSort" | "layout" | "artistLayout">>): void {
  for (const [key, value] of Object.entries(choice)) write(key, value);
  useSettings.setState(choice);
}
export function dismissInstallHint(): void {
  write("hideInstallHint", "1");
  useSettings.setState({ hideInstallHint: true });
}
