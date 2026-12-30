/** Reading a photo on this device: its barcode, and the words printed on it. */
import type { Worker } from "tesseract.js";

import { turnPicture } from "./pictures";

/** The CD's barcode, if the picture shows one. */
export async function readBarcode(photo: Blob | ImageData): Promise<string | null> {
  const [{ prepareZXingModule, readBarcodes }, { default: wasm }] = await Promise.all([
    import("zxing-wasm/reader"),
    import("zxing-wasm/reader/zxing_reader.wasm?url"),
  ]);
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasm : prefix + path) } });
  const found = await readBarcodes(photo, { formats: ["EAN13", "UPCA"], tryHarder: true, maxNumberOfSymbols: 1 });
  return found.find((f) => f.isValid && f.text)?.text ?? null;
}

let reader: Promise<Worker> | undefined;

async function textReader(): Promise<Worker> {
  reader ??= (async () => {
    const { createWorker, OEM, PSM } = await import("tesseract.js");
    const at = new URL(`${import.meta.env.BASE_URL}ocr`, location.href).href;
    const w = await createWorker("eng", OEM.LSTM_ONLY, { workerPath: `${at}/worker.min.js`, corePath: at, langPath: at, workerBlobURL: false });
    // Words can be anywhere on a cover, not in neat paragraphs.
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return w;
  })();
  reader.catch(() => (reader = undefined));
  return reader;
}

/** A screenshot's words, a line at a time, for a list or an email. */
export async function readLines(picture: Blob): Promise<string[]> {
  const w = await textReader();
  const { PSM } = await import("tesseract.js");
  await w.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN });
  try {
    const { data } = await w.recognize(picture);
    // A bullet is often read as a stray letter.
    return data.text.split("\n").map((l) => l.replace(/^\s*[eo*©¢«»®°.]{1,2}\s+(?=[\p{L}\p{N}])/u, "• "));
  } finally {
    await w.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
  }
}

/** Letters read with confidence that mean the photo is surely this way up. */
const PLENTY = 12;

/** The words that could be made out on the cover, and the clockwise quarter turns it took to read them. */
export async function readWords(photo: Blob): Promise<{ words: string[]; turn: number }> {
  const w = await textReader();
  let best = { words: [] as string[], turn: 0, letters: -1 };
  for (const turn of [0, 1, 3, 2]) {
    const { data } = await w.recognize(await turnPicture(photo, turn), {}, { blocks: true, text: false });
    const found = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
    // Nonsense read from a picture the wrong way up is short and doubtful.
    const letters = found.filter((x) => x.confidence > 75).reduce((n, x) => n + (/[\p{L}\p{N}]{3,}/u.exec(x.text)?.[0].length ?? 0), 0);
    const words = found.filter((x) => x.confidence > 45 && /[\p{L}\p{N}]{2,}/u.test(x.text)).map((x) => x.text);
    if (letters > best.letters) best = { words, turn, letters };
    if (letters >= PLENTY) break;
  }
  return { words: best.words, turn: best.turn };
}
