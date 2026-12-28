/** A PDF whose pages are pictures: all that's needed to print pages drawn by the app, in any alphabet. */
export interface PagePicture {
  jpeg: Uint8Array;
  /** Its size in dots. */
  width: number;
  height: number;
}

/** A4, in the PDF's own units (72 to the inch). */
const A4 = { width: 595.28, height: 841.89 };

export function picturePdf(pages: PagePicture[], title: string): Uint8Array<ArrayBuffer> {
  const text = new TextEncoder();
  const parts: Uint8Array[] = [];
  let length = 0;
  const add = (part: string | Uint8Array) => {
    const bytes = typeof part === "string" ? text.encode(part) : part;
    parts.push(bytes);
    length += bytes.length;
  };
  const starts: number[] = [];
  const object = (n: number, ...body: (string | Uint8Array)[]) => {
    starts[n] = length;
    add(`${n} 0 obj\n`);
    body.forEach(add);
    add("\nendobj\n");
  };

  add("%PDF-1.4\n");
  add(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // says the file isn't plain text
  // Each page is three objects: the page, what's drawn on it, and its picture.
  const first = 4;
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${first + i * 3} 0 R`).join(" ")}] >>`);
  object(3, `<< /Title (${title.replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&")}) >>`);
  pages.forEach((p, i) => {
    const n = first + i * 3;
    const draw = `q ${A4.width} 0 0 ${A4.height} 0 0 cm /Page Do Q`;
    object(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Contents ${n + 1} 0 R /Resources << /XObject << /Page ${n + 2} 0 R >> >> >>`);
    object(n + 1, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
    object(
      n + 2,
      `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`,
      p.jpeg,
      "\nendstream",
    );
  });
  const table = length;
  const count = first + pages.length * 3;
  add(`xref\n0 ${count}\n0000000000 65535 f \n${starts.slice(1).map((s) => `${String(s).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer\n<< /Size ${count} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${table}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
