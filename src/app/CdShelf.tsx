import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type RefObject } from "react";

import { isUpcoming, longDate, yearOf } from "../model/dates";
import { plainSpine, spineColours } from "../model/palette";
import type { Album } from "../model/types";
import { albumPicture, useCovers, wantPicture } from "../services/covers";
import { usePalette } from "../services/palettes";
import { artistIn, useStore } from "../services/store";
import { Cover } from "./Cover";
import { openAlbum } from "./route";

/** What an album is called, under a shelf or a big cover. */
export function AlbumCaption({ album, why }: { album: Album; why?: string }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  const when = isUpcoming(album.date, Date.now()) ? `Out ${longDate(album.date)}` : yearOf(album.date);
  return (
    <>
      <strong>{album.title}</strong>
      <span>{when ? `${artist}, ${when}` : artist}</span>
      {why && <span className="tile-why">{why}</span>}
    </>
  );
}

/** One CD on the shelf. Out, it shows its front too. */
function Spine({ album, out, onPress }: { album: Album; out: boolean; onPress: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  const source = albumPicture(album);
  const palette = usePalette(useCovers((s) => s.urls[source.key]));
  const [near, setNear] = useState(false);
  const [leftward, setLeftward] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: "500px" });
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (near) wantPicture(source, 500);
  }, [near, source.key]);
  // On a wide screen the front covers the next few CDs, or the ones before when there's no room.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!out || !el?.parentElement) return;
    setLeftward(el.getBoundingClientRect().right + el.offsetHeight > el.parentElement.getBoundingClientRect().right);
  }, [out]);

  const { back, ink } = palette ? spineColours(palette) : plainSpine(album.id);
  return (
    <div className={`slot ${out ? "out" : ""} ${leftward ? "leftward" : ""}`} ref={ref} style={{ "--spine": back, "--spine-ink": ink } as CSSProperties}>
      <button className="spine" data-album={album.id} aria-expanded={out} aria-label={`${album.title} by ${artist}`} title={`${artist}: ${album.title}`} onClick={onPress}>
        <span>
          <b>{artist}</b> {album.title}
        </span>
      </button>
      <button className="front" data-album={album.id} tabIndex={out ? 0 : -1} aria-hidden={!out} aria-label={`Open ${album.title}`} onClick={() => openAlbum(album.id)}>
        {out && <Cover album={album} />}
      </button>
    </div>
  );
}

/** The CDs side by side with their spines showing, as on a real shelf. */
export function CdShelf({ albums, why, row }: { albums: Album[]; why: Map<string, string | undefined>; row: RefObject<HTMLDivElement> }) {
  const [out, setOut] = useState<string | null>(null);
  const album = albums.find((a) => a.id === out);

  // Once it has slid out, the whole of it is brought into view.
  useEffect(() => {
    if (!album) return;
    const wait = setTimeout(() => {
      const el = row.current;
      const slot = el?.querySelector<HTMLElement>(".slot.out");
      if (el && slot && el.scrollWidth > el.clientWidth) el.scrollTo({ left: slot.offsetLeft - (el.clientWidth - slot.offsetWidth) / 2, behavior: "smooth" });
    }, 320);
    return () => clearTimeout(wait);
  }, [album?.id]);

  return (
    <div className="shelf-room">
      <div className="cd-shelf" ref={row}>
        {albums.map((a) => (
          <Spine key={a.id} album={a} out={a.id === out} onPress={() => setOut(a.id === out ? null : a.id)} />
        ))}
      </div>
      <p className="caption" aria-live="polite">
        {album ? <AlbumCaption album={album} why={why.get(album.id)} /> : <span>Tap a CD to slide it out, then its cover to open it.</span>}
      </p>
    </div>
  );
}
