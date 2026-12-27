/** Saving and opening a copy of the library as a file. */
import { isoDay } from "../model/dates";
import { mergeLibraries, readLibrary, writeLibrary } from "../model/library";
import { change, toast, useStore } from "./store";

export async function saveCopy(): Promise<void> {
  const file = new File([writeLibrary(useStore.getState().lib)], `JuraCD library ${isoDay(Date.now())}.json`, { type: "application/json" });
  // On a phone the share sheet offers Save to Files; elsewhere it's a plain download.
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
    } catch (e) {
      if ((e as Error).name !== "AbortError") throw e;
    }
    return;
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function openCopy(file: File): Promise<void> {
  const theirs = readLibrary(await file.text());
  change((mine) => mergeLibraries(mine, theirs));
  toast("The file's CDs have been brought in.");
}
