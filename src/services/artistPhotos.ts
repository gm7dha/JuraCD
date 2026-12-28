/** Finding a photo for each artist, in the background. */
import * as L from "../model/library";
import { photoFor } from "./commons";
import { change, useStore } from "./store";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Between artists, as a big library has a lot of them to ask about. */
const PAUSE = 1_000;
/** After being turned away: they count what's asked by the minute. */
const REST = 60_000;
const MOST_FAILURES = 5;

let running = false;

/** Go through the artists that haven't been looked for yet. Any that can't be asked about wait for the app's next opening. */
export async function fillArtistPhotos(): Promise<void> {
  if (running) return;
  running = true;
  let failures = 0;
  try {
    for (;;) {
      const id = L.duePictures(useStore.getState().lib, Date.now())[0];
      if (!id) return;
      try {
        const file = await photoFor(id);
        change((l) => L.setFoundPicture(l, id, file, Date.now()), true);
        failures = 0;
        await wait(PAUSE);
      } catch {
        if (++failures === MOST_FAILURES) return;
        await wait(REST);
      }
    }
  } finally {
    running = false;
  }
}
