/** Watching for barcodes through the camera. */
import { steady } from "../model/stack";
import { readBarcode } from "./read";

/** The part of the picture that's shown and read: its middle, this much wider than it's tall. */
export const SHAPE = 4 / 3;
/** A rest between pictures, so the phone keeps cool. */
const REST = 120;

/** Turn the camera on and call `onCode` with each barcode, until `signal` says stop. `paused` = don't look just now. */
export async function watchForCodes(video: HTMLVideoElement, onCode: (code: string) => void, paused: () => boolean, signal: AbortSignal): Promise<void> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser won't let JuraCD use the camera.");
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false }).catch((e: Error) => {
    throw new Error(
      e.name === "NotAllowedError"
        ? "JuraCD isn't allowed to use the camera. Close JuraCD, open it again and choose Allow when it asks, or look under Camera in your device's settings."
        : e.name === "NotFoundError" || e.name === "OverconstrainedError"
          ? "There's no camera on this device."
          : "The camera couldn't be started. Another app may be using it.",
    );
  });
  const off = () => {
    for (const t of stream.getTracks()) t.stop();
    video.srcObject = null;
  };
  if (signal.aborted) return off();
  signal.addEventListener("abort", off, { once: true });
  video.srcObject = stream;
  await video.play().catch(() => undefined);

  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) throw new Error("This browser couldn't read the camera's picture.");
  const seen = steady();
  while (!signal.aborted) {
    const { videoWidth: w, videoHeight: h } = video;
    if (w && h && !paused()) {
      const [cw, ch] = w / h > SHAPE ? [Math.round(h * SHAPE), h] : [w, Math.round(w / SHAPE)];
      if (canvas.width !== cw || canvas.height !== ch) [canvas.width, canvas.height] = [cw, ch];
      pen.drawImage(video, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cw, ch);
      const code = await readBarcode(pen.getImageData(0, 0, cw, ch));
      if (signal.aborted) return;
      const sure = seen(code);
      if (sure) onCode(sure);
    }
    await new Promise((ok) => setTimeout(ok, REST));
  }
}
