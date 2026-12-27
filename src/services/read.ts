/** Reading a photo on this device: its barcode, and the words printed on it. */
import type { Worker } from "tesseract.js";

/** The CD's barcode, if the photo shows one. */
export async function readBarcode(photo: Blob): Promise<string | null> {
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

/** The words that could be made out on the cover. */
export async function readWords(photo: Blob): Promise<string[]> {
  const w = await textReader();
  const { data } = await w.recognize(photo, {}, { blocks: true, text: false });
  const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words)));
  return words.filter((x) => x.confidence > 45 && /[\p{L}\p{N}]{2,}/u.test(x.text)).map((x) => x.text);
}
