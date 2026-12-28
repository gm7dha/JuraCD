/** Drawing the list of CDs as pages to print. */
import { isoDay, longDate } from "../model/dates";
import { gaps, type ListedCd } from "../model/insurance";
import { picturePdf, type PagePicture } from "../model/pdf";
import { poundsIn } from "../model/price";
import { inMoney } from "../model/summary";
import { readPicture } from "./covers";
import { openPicture } from "./pictures";

/** Dots to a millimetre: about 200 to the inch, sharp enough to read and small enough to email. */
const MM = 8;
const PAGE = { width: 210 * MM, height: 297 * MM };
const EDGE = 14 * MM;
const ROW = 21 * MM;
const COVER = 18 * MM;
const FONT = "-apple-system, 'Helvetica Neue', Arial, sans-serif";
const INK = "#1c1c1e";
const FAINT = "#5f5f66";
/** Where each column starts, and how wide it is. */
const ALBUM = { x: EDGE + COVER + 4 * MM, w: 74 * MM };
const CONDITION = { x: 114 * MM, w: 20 * MM };
const BOUGHT = { x: 136 * MM, w: 40 * MM };
const PRICE_END = PAGE.width - EDGE;
const PRICE_W = 18 * MM;

type Pen = CanvasRenderingContext2D;

function write(pen: Pen, words: string, x: number, y: number, size: number, { bold = false, ink = INK, width = PAGE.width, right = false } = {}) {
  pen.font = `${bold ? "600 " : ""}${size * MM}px ${FONT}`;
  pen.fillStyle = ink;
  pen.textAlign = right ? "right" : "left";
  let shown = words;
  if (pen.measureText(words).width > width) {
    const letters = [...words];
    while (letters.length && pen.measureText(`${letters.join("")}…`).width > width) letters.pop();
    shown = `${letters.join("").trimEnd()}…`;
  }
  pen.fillText(shown, x, y);
}

function line(pen: Pen, y: number, colour = "#d8d8dc") {
  pen.fillStyle = colour;
  pen.fillRect(EDGE, y, PAGE.width - 2 * EDGE, 2);
}

async function drawCover(pen: Pen, picture: Blob | undefined, x: number, y: number): Promise<boolean> {
  const img = picture && (await openPicture(picture).catch(() => undefined));
  if (img) {
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    pen.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, x, y, COVER, COVER);
    return true;
  }
  pen.fillStyle = "#ececef";
  pen.fillRect(x, y, COVER, COVER);
  pen.strokeStyle = "#b9b9c0";
  pen.lineWidth = 3;
  for (const r of [0.32, 0.09]) {
    pen.beginPath();
    pen.arc(x + COVER / 2, y + COVER / 2, COVER * r, 0, 2 * Math.PI);
    pen.stroke();
  }
  return false;
}

function summary(list: ListedCd[]): string {
  const prices = list.map((c) => poundsIn(c.price)).filter((p) => p !== undefined);
  const paid = inMoney(prices.reduce((sum, p) => sum + Math.round(p * 100), 0) / 100);
  const cds = `${list.length} ${list.length === 1 ? "CD" : "CDs"}`;
  const { price } = gaps(list);
  if (price === list.length) return cds;
  return `${cds}. ${paid} paid${price ? ` for the ${prices.length} with a price` : " in total"}.`;
}

export interface MadeList {
  file: File;
  /** How many covers couldn't be put in. */
  blank: number;
}

/** The whole list as a PDF. `onProgress` is told how many CDs are done. */
export async function makeList(list: ListedCd[], now: number, signal: AbortSignal, onProgress: (done: number) => void): Promise<MadeList> {
  const canvas = document.createElement("canvas");
  canvas.width = PAGE.width;
  canvas.height = PAGE.height;
  const pen = canvas.getContext("2d");
  if (!pen) throw new Error("This browser couldn't draw the list.");

  const top = (page: number) => (page ? 24 * MM : 44 * MM);
  const fits = (page: number) => Math.floor((PAGE.height - top(page) - 18 * MM) / ROW);
  const pages: ListedCd[][] = [];
  for (let at = 0; at < list.length; ) {
    const n = fits(pages.length);
    pages.push(list.slice(at, at + n));
    at += n;
  }

  const day = longDate(isoDay(now));
  const drawn: PagePicture[] = [];
  let done = 0;
  let blank = 0;
  for (const [p, cds] of pages.entries()) {
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, PAGE.width, PAGE.height);
    if (!p) {
      write(pen, "CD collection", EDGE, 23 * MM, 8, { bold: true });
      write(pen, summary(list), EDGE, 31 * MM, 4, { ink: FAINT });
      write(pen, day, PRICE_END, 23 * MM, 4, { ink: FAINT, right: true });
    }
    const head = top(p) - 3.5 * MM;
    for (const [name, x] of [["Album", ALBUM.x], ["Condition", CONDITION.x], ["Where bought", BOUGHT.x]] as const) write(pen, name, x, head, 3, { ink: FAINT });
    write(pen, "Paid", PRICE_END, head, 3, { ink: FAINT, right: true });
    line(pen, top(p) - 1.5 * MM, "#8e8e93");

    // A page's covers are fetched together, a few at a time.
    const pictures = await Promise.all(
      cds.map((c) =>
        readPicture(c.album).finally(() => {
          if (!signal.aborted) onProgress(++done);
        }),
      ),
    );
    signal.throwIfAborted();
    for (const [i, c] of cds.entries()) {
      const y = top(p) + i * ROW;
      if (!(await drawCover(pen, pictures[i], EDGE, y))) blank++;
      write(pen, c.title, ALBUM.x, y + 5 * MM, 4, { bold: true, width: ALBUM.w });
      write(pen, c.artist, ALBUM.x, y + 10 * MM, 3.6, { width: ALBUM.w });
      write(pen, [c.year, c.label, c.number].filter(Boolean).join(", "), ALBUM.x, y + 14 * MM, 3, { ink: FAINT, width: ALBUM.w });
      if (c.notes) write(pen, c.notes.replace(/\s+/g, " "), ALBUM.x, y + 17.8 * MM, 3, { ink: FAINT, width: PRICE_END - ALBUM.x });
      write(pen, c.condition, CONDITION.x, y + 5 * MM, 3.6, { width: CONDITION.w });
      write(pen, c.bought, BOUGHT.x, y + 5 * MM, 3.6, { width: BOUGHT.w });
      write(pen, c.price, PRICE_END, y + 5 * MM, 3.6, { width: PRICE_W, right: true });
      if (i < cds.length - 1) line(pen, y + ROW - 1.5 * MM);
    }
    write(pen, `Page ${p + 1} of ${pages.length}`, PRICE_END, PAGE.height - 9 * MM, 3, { ink: FAINT, right: true });
    write(pen, `Made with JuraCD, ${day}`, EDGE, PAGE.height - 9 * MM, 3, { ink: FAINT });

    const jpeg = await new Promise<Blob>((ok, no) => canvas.toBlob((b) => (b ? ok(b) : no(new Error("A page of the list couldn't be drawn."))), "image/jpeg", 0.85));
    drawn.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: PAGE.width, height: PAGE.height });
    signal.throwIfAborted();
  }
  return { file: new File([picturePdf(drawn, "CD collection")], `CD collection ${isoDay(now)}.pdf`, { type: "application/pdf" }), blank };
}
