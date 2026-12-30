/** The colours of each cover that's been needed so far, by the picture's address. */
import { useEffect } from "react";
import { create } from "zustand";

import { paletteOf, type Palette } from "../model/palette";

const SIDE = 40;
/** Null = the picture couldn't be read. */
const usePalettes = create<Record<string, Palette | null>>(() => ({}));
const asked = new Set<string>();

async function read(url: string): Promise<void> {
  asked.add(url);
  let found: Palette | null = null;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: SIDE, height: SIDE });
    const pen = c.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(img, 0, 0, SIDE, SIDE);
    found = paletteOf(pen.getImageData(0, 0, SIDE, SIDE).data);
  } catch {
    // Shown straight from where it's kept, so its colours can't be read.
  }
  usePalettes.setState({ [url]: found });
}

/** A picture's colours, once they've been worked out. */
export function usePalette(url: string | undefined): Palette | null {
  const palette = usePalettes((s) => (url ? s[url] : null));
  useEffect(() => {
    if (url && !asked.has(url)) void read(url);
  }, [url]);
  return palette ?? null;
}
