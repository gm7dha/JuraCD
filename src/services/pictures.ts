/** Photos: shrinking them, and their fingerprints for comparing covers by eye. */
import { LOOK, lookEitherWay } from "../model/match";

export async function openPicture(blob: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(blob);
  try {
    // An <img> turns phone photos the right way up by itself.
    const img = new Image();
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error("That picture couldn't be opened. Try taking the photo again.");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser couldn't work on the picture.");
  ctx.imageSmoothingQuality = "high";
  return [c, ctx];
}

/** A copy no bigger than `side`, as a JPEG. `square` keeps just the middle, for use as a cover. */
export async function shrink(img: HTMLImageElement, side: number, square = false): Promise<Blob> {
  const { naturalWidth: w, naturalHeight: h } = img;
  const s = Math.min(w, h);
  const [sx, sy, sw, sh] = square ? [(w - s) / 2, (h - s) / 2, s, s] : [0, 0, w, h];
  const k = Math.min(1, side / Math.max(sw, sh));
  const [c, ctx] = canvas(Math.round(sw * k), Math.round(sh * k));
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The photo couldn't be shrunk."))), "image/jpeg", 0.85));
}

/** The picture turned clockwise by some quarter turns, as a JPEG. */
export async function turnPicture(picture: Blob, quarters: number): Promise<Blob> {
  if (!quarters) return picture;
  const img = await openPicture(picture);
  const { naturalWidth: w, naturalHeight: h } = img;
  const [c, ctx] = quarters % 2 ? canvas(h, w) : canvas(w, h);
  ctx.translate(c.width / 2, c.height / 2);
  ctx.rotate((quarters * Math.PI) / 2);
  ctx.drawImage(img, -w / 2, -h / 2);
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The photo couldn't be turned."))), "image/jpeg", 0.9));
}

function fingerprint(source: CanvasImageSource, x: number, y: number, size: number): number[] {
  // Down in steps, so every pixel counts.
  const [mid, m] = canvas(LOOK * 8, LOOK * 8);
  m.drawImage(source, x, y, size, size, 0, 0, mid.width, mid.height);
  const px = m.getImageData(0, 0, mid.width, mid.height).data;
  const out = new Array<number>(LOOK * LOOK * 3).fill(0);
  for (let py = 0; py < mid.height; py++) {
    for (let qx = 0; qx < mid.width; qx++) {
      const cell = (Math.floor(py / 8) * LOOK + Math.floor(qx / 8)) * 3;
      const at = (py * mid.width + qx) * 4;
      for (let c = 0; c < 3; c++) out[cell + c]! += px[at + c]! / 64;
    }
  }
  return out;
}

/** The photo's fingerprints with the CD filling different amounts of the frame, a little off centre or not. */
export function photoLooks(img: HTMLImageElement): number[][] {
  const { naturalWidth: w, naturalHeight: h } = img;
  const whole = Math.min(w, h);
  const [small, ctx] = canvas(256, 256);
  ctx.drawImage(img, (w - whole) / 2, (h - whole) / 2, whole, whole, 0, 0, 256, 256);
  const looks: number[][] = [];
  for (const share of [1, 0.92, 0.84, 0.76, 0.68, 0.6]) {
    const size = 256 * share;
    const room = (256 - size) / 2;
    const steps = share === 1 ? [0] : [-0.6, 0, 0.6];
    for (const dx of steps) for (const dy of steps) looks.push(fingerprint(small, room * (1 + dx), room * (1 + dy), size));
  }
  return looks;
}

export async function compareCover(looks: number[][], cover: Blob): Promise<{ look: number; turn: number }> {
  const img = await openPicture(cover);
  const size = Math.min(img.naturalWidth, img.naturalHeight);
  const theirs = fingerprint(img, (img.naturalWidth - size) / 2, (img.naturalHeight - size) / 2, size);
  return lookEitherWay(looks, theirs);
}

/** A picture's bytes as text, for sending inside a request. */
export async function base64(blob: Blob): Promise<string> {
  const url = await new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result as string);
    r.onerror = () => no(r.error);
    r.readAsDataURL(blob);
  });
  return url.slice(url.indexOf(",") + 1);
}
