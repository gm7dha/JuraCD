/** Looking up owned artists in the background: their other albums, and anything new. */
import { isoDay } from "../model/dates";
import * as L from "../model/library";
import { ARTISTS_AT_ONCE, discography, newReleases } from "./musicbrainz";
import { change, useStore } from "./store";

let running = false;
let again = false;

/** `everyone`: look now, even for artists already checked today. Resolves false if it couldn't finish. */
export async function checkArtists(everyone = false): Promise<boolean> {
  if (running) {
    again = true;
    return true;
  }
  running = true;
  const started = Date.now();
  try {
    for (;;) {
      again = false;
      const { lib } = useStore.getState();
      const due = L.dueChecks(lib, Date.now(), everyone ? started : undefined);
      const id = due.full[0];
      if (id) {
        const artist = lib.artists[id]!;
        useStore.setState({ checking: `Finding albums by ${artist.name}…` });
        const found = await discography(artist, true);
        change((l) => L.mergeCatalogue(l, found, [id], [], Date.now()), true);
      } else if (due.quick.length) {
        useStore.setState({ checking: "Looking for new albums…" });
        const batch = due.quick.slice(0, ARTISTS_AT_ONCE);
        const found = await newReleases(batch, isoDay(Date.now() - 365 * 86_400_000));
        change((l) => L.mergeCatalogue(l, found, [], batch, Date.now()), true);
      } else if (!again) return true;
    }
  } catch {
    return false;
  } finally {
    running = false;
    useStore.setState({ checking: null });
  }
}
