/**
 * Puts the text reader's files (Tesseract and its English data) in public/ocr,
 * so the app serves them itself and never fetches code from another site.
 */
import { copyFileSync, mkdirSync } from "node:fs";

mkdirSync("public/ocr", { recursive: true });
const copy = (from, to) => copyFileSync(`node_modules/${from}`, `public/ocr/${to}`);
copy("tesseract.js/dist/worker.min.js", "worker.min.js");
for (const kind of ["", "-simd", "-relaxedsimd"]) {
  const name = `tesseract-core${kind}-lstm.wasm.js`;
  copy(`tesseract.js-core/${name}`, name);
}
copy("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "eng.traineddata.gz");
