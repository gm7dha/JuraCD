import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { Album } from "../model/types";
import { artistIn, useStore } from "../services/store";
import { AlbumCaption } from "./CdShelf";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { openAlbum } from "./route";

/** Covers drawn each side of the one in the middle. */
const BESIDE = 7;

function Big({ album, middle, onPress }: { album: Album; middle: boolean; onPress: () => void }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  return (
    <button className="big" data-album={album.id} tabIndex={middle ? 0 : -1} aria-current={middle || undefined} aria-label={`${middle ? "Open " : ""}${album.title} by ${artist}`} onClick={onPress}>
      <Cover album={album} />
    </button>
  );
}

/** Big covers to swipe through, like the racks in a record shop. */
export function Flick({ albums, why, rack }: { albums: Album[]; why: Map<string, string | undefined>; rack: RefObject<HTMLDivElement> }) {
  const [at, setAt] = useState(0);
  const frame = useRef(0);

  /** Turn each cover by how far it is from the middle. */
  const turn = useCallback(() => {
    frame.current = 0;
    const el = rack.current;
    const step = (el?.children[0] as HTMLElement | undefined)?.offsetWidth;
    if (!el || !step) return;
    const place = el.scrollLeft / step;
    const middle = Math.max(0, Math.min(el.children.length - 1, Math.round(place)));
    for (let i = Math.max(0, middle - BESIDE - 2); i <= Math.min(el.children.length - 1, middle + BESIDE + 2); i++) {
      const slot = el.children[i] as HTMLElement;
      const off = i - place;
      const near = Math.max(-1, Math.min(1, off));
      slot.style.zIndex = String(100 - Math.round(Math.abs(off) * 10));
      slot.style.setProperty("--off", near.toFixed(3));
      slot.style.setProperty("--away", Math.abs(near).toFixed(3));
    }
    setAt(middle);
  }, []);
  useLayoutEffect(() => {
    turn();
    const watch = new ResizeObserver(turn);
    if (rack.current) watch.observe(rack.current);
    return () => {
      watch.disconnect();
      cancelAnimationFrame(frame.current);
    };
  }, [turn, albums.length]);
  // Covers that have just come near are put in their place.
  useLayoutEffect(turn, [at]);

  const to = (i: number) => {
    const el = rack.current;
    const step = (el?.children[0] as HTMLElement | undefined)?.offsetWidth ?? 0;
    el?.scrollTo({ left: Math.max(0, Math.min(albums.length - 1, i)) * step, behavior: "smooth" });
  };
  const album = albums[Math.min(at, albums.length - 1)];
  if (!album) return null;

  return (
    <div
      className="flick"
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        to(at + (e.key === "ArrowLeft" ? -1 : 1));
      }}
    >
      <div className="rack" ref={rack} tabIndex={0} aria-label="Your covers" onScroll={() => (frame.current ||= requestAnimationFrame(turn))}>
        {albums.map((a, i) => (
          <div className="rack-slot" key={a.id}>
            {Math.abs(i - at) <= BESIDE && <Big album={a} middle={i === at} onPress={() => (i === at ? openAlbum(a.id) : to(i))} />}
          </div>
        ))}
      </div>
      <div className="flick-foot">
        <button className="icon-button" aria-label="Previous" disabled={at === 0} onClick={() => to(at - 1)}>
          <Icons.Back />
        </button>
        <p className="caption">
          <AlbumCaption album={album} why={why.get(album.id)} />
          <small>
            {at + 1} of {albums.length}
          </small>
        </p>
        <button className="icon-button next" aria-label="Next" disabled={at >= albums.length - 1} onClick={() => to(at + 1)}>
          <Icons.Back />
        </button>
      </div>
    </div>
  );
}
