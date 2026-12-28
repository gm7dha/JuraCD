/** Choices kept on this device only. */
import { create } from "zustand";

import type { SortBy } from "../model/library";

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

export const useSettings = create<{ theme: Theme; googleKey: string | null; claudeKey: string | null; sort: SortBy; hideInstallHint: boolean }>(() => ({
  theme: one(read("theme"), ["system", "light", "dark"] as const, "system"),
  googleKey: read("googleKey"),
  claudeKey: read("claudeKey"),
  sort: one(read("sort"), ["artist", "title", "year", "added"] as const, "artist"),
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
export function setSort(sort: SortBy): void {
  write("sort", sort);
  useSettings.setState({ sort });
}
export function dismissInstallHint(): void {
  write("hideInstallHint", "1");
  useSettings.setState({ hideInstallHint: true });
}
