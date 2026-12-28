/** Fetching who played on, made and released each CD, a few seconds apart, in the background. */
import * as L from "../model/library";
import { fetchDetails, ServiceError } from "./musicbrainz";
import { albumIn, changeWhere, useStore } from "./store";

const asking = new Map<string, Promise<void>>();

/** Fetch one album's details. `background` lets anything somebody is waiting for go first. */
export function getDetails(id: string, background = false): Promise<void> {
  const already = asking.get(id);
  if (already) return already;
  const album = albumIn(useStore.getState(), id);
  if (!album) return Promise.resolve();
  const job = fetchDetails(album, background)
    .then(
      (details) => changeWhere(id, (l) => L.setDetails(l, id, details, album.release, Date.now())),
      (e) => {
        // Gone from the catalogue: note that there's nothing, rather than ask for ever.
        if (e instanceof ServiceError && e.gone) changeWhere(id, (l) => L.setDetails(l, id, undefined, album.release, Date.now()));
        else throw e;
      },
    )
    .finally(() => asking.delete(id));
  asking.set(id, job);
  return job;
}

let running = false;

/** Go through the CDs that haven't got their details yet. Stops quietly if the catalogue can't be reached. */
export async function fillDetails(): Promise<void> {
  if (running) return;
  running = true;
  try {
    for (let id = L.dueDetails(useStore.getState().lib, Date.now())[0]; id; id = L.dueDetails(useStore.getState().lib, Date.now())[0]) await getDetails(id, true);
  } catch {
    // Tried again the next time the app is opened or a CD is added.
  } finally {
    running = false;
  }
}
