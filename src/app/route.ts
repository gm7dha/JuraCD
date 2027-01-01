/**
 * Which screen is showing, kept in the address after the #, so the phone's
 * swipe back works: "#artist/<id>", or "#albums!<album id>" for an album
 * opened on top of the others.
 */
import { useSyncExternalStore } from "react";

export type Screen = "artists" | "albums" | "wishes" | "ordered" | "wall" | "summary" | "versus" | "tidy" | "artist" | "family" | "find" | "add" | "stack" | "new" | "pitchfork" | "extras" | "settings";
const SCREENS: Screen[] = ["artists", "albums", "wishes", "ordered", "wall", "summary", "versus", "tidy", "artist", "family", "find", "add", "stack", "new", "pitchfork", "extras", "settings"];

export interface Route {
  screen: Screen;
  id: string;
  album: string | null;
}

export function parseRoute(hash: string): Route {
  const [base = "", album] = hash.replace(/^#/, "").split("!");
  const [name = "", id = ""] = base.split("/");
  const screen = SCREENS.includes(name as Screen) ? (name as Screen) : "artists";
  return { screen, id: decodeURIComponent(id), album: album ? decodeURIComponent(album) : null };
}

const listen = (fn: () => void) => {
  window.addEventListener("hashchange", fn);
  return () => window.removeEventListener("hashchange", fn);
};

export const useRoute = (): Route => parseRoute(useSyncExternalStore(listen, () => location.hash));

let opened = 0;
export function go(screen: Screen, id = ""): void {
  const hash = `#${id ? `${screen}/${encodeURIComponent(id)}` : screen}`;
  // Pressing the tab that's already showing adds nothing to go back from.
  if (location.hash === hash) return;
  opened++;
  location.hash = hash;
}
export function openAlbum(id: string): void {
  opened++;
  location.hash = `${location.hash.replace(/^#/, "").split("!")[0] || "artists"}!${encodeURIComponent(id)}`;
}
/** Note something about the screen that's showing, so it's as it was on coming back. */
export function remember(screen: Screen, id: string): void {
  history.replaceState(history.state, "", `#${id ? `${screen}/${encodeURIComponent(id)}` : screen}`);
}
/** Another album in place of the one that's open, so Back still closes it. */
export function swapAlbum(id: string): void {
  location.replace(`#${location.hash.replace(/^#/, "").split("!")[0]}!${encodeURIComponent(id)}`);
}
/** Back to where they came from, or to `otherwise` when the app was opened right here. */
export function back(otherwise: string): void {
  if (opened > 0) {
    opened--;
    history.back();
  } else location.replace(`#${otherwise}`);
}
