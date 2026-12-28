/** Handing files to the person, and saving and opening a copy of the library as one. */
import { isoDay } from "../model/dates";
import { mergeLibraries, readLibrary, writeLibrary } from "../model/library";
import { change, toast, useStore } from "./store";

/** On a phone the share sheet offers Save to Files, Print and Mail; elsewhere it's a plain download. */
export async function giveFile(file: File): Promise<void> {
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

export const saveCopy = (): Promise<void> => giveFile(new File([writeLibrary(useStore.getState().lib)], `JuraCD library ${isoDay(Date.now())}.json`, { type: "application/json" }));

export async function openCopy(file: File): Promise<void> {
  const theirs = readLibrary(await file.text());
  change((mine) => mergeLibraries(mine, theirs));
  toast("The file's CDs have been brought in.");
}
