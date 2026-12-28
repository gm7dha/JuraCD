import { useEffect, useRef, useState } from "react";

import type { Scan } from "../model/stack";
import type { Album } from "../model/types";
import { watchForCodes } from "../services/camera";
import { openPicture, shrink } from "../services/pictures";
import { readBarcode } from "../services/read";
import { carryOn, chose, clearDone, scanned, takeOff, useStack } from "../services/stack";
import { askAbout, toast, useStore } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { go, openAlbum, useRoute } from "./route";

/** Scan barcodes one after another. The CDs go straight on the shelf, and their details can wait. */
export function StackView() {
  const stack = useStack((s) => s.stack);
  const done = stack.filter((s) => s.is === "added" || s.is === "had").length;
  const added = stack.filter((s) => s.is === "added").length;
  const waiting = stack.filter((s) => s.is === "waiting").length;
  return (
    <div className="add">
      <Scanner />
      {!stack.length && <p className="muted">Hold each CD so the barcode on its back is in the picture, then go straight on to the next. They're added to your library as you go, and you can fill in the price and condition later.</p>}
      {stack.length > 0 && (
        <div className="count-row">
          <p className="count" role="status">
            {[`${added} added`, waiting && `${waiting} being looked up`].filter(Boolean).join(", ")}
          </p>
          {done > 0 && <button onClick={clearDone}>Clear finished</button>}
        </div>
      )}
      <ul className="news stack">
        {stack.map((s) => (
          <Row key={s.code} scan={s} />
        ))}
      </ul>
    </div>
  );
}

function Scanner() {
  const video = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);
  /** Counts the scans, to flash for each. */
  const [last, setLast] = useState<{ n: number; text: string }>({ n: 0, text: "" });
  const asking = useStore((s) => !!s.asking);
  const covered = !!useRoute().album || asking;
  const paused = useRef(covered);
  paused.current = covered;

  const take = (code: string) => {
    const fresh = scanned(code);
    setLast((l) => ({ n: l.n + 1, text: fresh ? "Got it. Next one." : "That one's on the list. Next one." }));
  };

  useEffect(() => {
    if (!on) return;
    let stop = new AbortController();
    const begin = () => {
      stop = new AbortController();
      const mine = stop;
      setProblem(null);
      watchForCodes(video.current!, take, () => paused.current, mine.signal).catch((e) => !mine.signal.aborted && (mine.abort(), setProblem(e instanceof Error ? e.message : "The camera stopped.")));
    };
    // Phones cut the camera off while the app is out of sight, so it's started afresh on coming back.
    const seen = () => {
      stop.abort();
      if (document.visibilityState === "visible") begin();
    };
    begin();
    document.addEventListener("visibilitychange", seen);
    return () => {
      document.removeEventListener("visibilitychange", seen);
      stop.abort();
    };
  }, [on]);

  const photos = async (files: File[]) => {
    let missed = 0;
    for (const f of files) {
      const code = await openPicture(f)
        .then((img) => shrink(img, 1400))
        .then(readBarcode)
        .catch(() => null);
      if (code) take(code);
      else missed++;
    }
    if (missed) toast(missed === 1 ? "There was a photo with no barcode that could be read." : `${missed} photos had no barcode that could be read.`);
  };

  if (problem) {
    return (
      <>
        <p className="note">{problem}</p>
        <label className="button wide">
          Photograph the barcodes instead
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              void photos(files);
            }}
          />
        </label>
      </>
    );
  }
  return (
    <div className="scanner">
      {on ? <video ref={video} playsInline muted aria-label="What the camera sees" /> : <p>The camera is off.</p>}
      {on && last.n > 0 && <span className="flash" key={last.n} />}
      <p className="scan-said" role="status">
        {on ? last.text || "Point the camera at a barcode" : ""}
      </p>
      <button onClick={() => setOn(!on)}>{on ? "Stop the camera" : "Start the camera"}</button>
    </div>
  );
}

function Row({ scan }: { scan: Scan }) {
  const off = (
    <button className="icon-button" aria-label={`Take ${scan.code} off the list`} onClick={() => takeOff(scan.code)}>
      <Icons.Cross size={20} />
    </button>
  );
  const plain = (title: string, text: string, more?: React.ReactNode) => (
    <li>
      <span className="choice-text">
        <strong>{title}</strong>
        <span>{text}</span>
        {more}
      </span>
      {off}
    </li>
  );
  switch (scan.is) {
    case "waiting":
      return plain("Looking it up…", `Barcode ${scan.code}`);
    case "failed":
      return plain("Not looked up yet", scan.why, <button onClick={carryOn}>Try again</button>);
    case "unknown":
      return plain("The catalogue doesn't know this one", `Barcode ${scan.code}. Try a photo of its cover, or type its name.`, <button onClick={() => go("add")}>Add it another way</button>);
    case "choose":
      return (
        <li>
          <span className="choice-text">
            <strong>Which one is it?</strong>
            <span>These share barcode {scan.code}.</span>
          </span>
          {off}
          <span className="which">
            {scan.found.map((f) => (
              <button key={f.id} onClick={() => chose(scan.code, f)}>
                {f.title}, {f.artistName}
              </button>
            ))}
          </span>
        </li>
      );
    default:
      return <Shelved id={scan.album} had={scan.is === "had"} off={off} />;
  }
}

const about = (a: Album) => [a.bought && `From ${a.bought}`, a.price, a.condition].filter(Boolean).join(", ");

function Shelved({ id, had, off }: { id: string; had: boolean; off: React.ReactNode }) {
  const album = useStore((s) => s.lib.albums[id]);
  const artist = useStore((s) => s.lib.artists[album?.artist ?? ""]?.name);
  if (!album) return null;
  const copy = about(album);
  return (
    <li>
      <button className="news-open" onClick={() => openAlbum(id)}>
        <Cover album={album} />
        <span>
          <strong>{album.title}</strong>
          <span>{artist}</span>
          {had ? <span className="have">You already had this one</span> : copy && <span>{copy}</span>}
        </span>
      </button>
      <span className="news-actions">
        {!had && album.owned && <button onClick={() => askAbout(id)}>{copy ? "Change details" : "Add details"}</button>}
        {off}
      </span>
    </li>
  );
}
