import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { COPY_NOTES } from "../model/library";
import { pageColours } from "../model/palette";
import { albumPicture, useCovers } from "../services/covers";
import { usePalette } from "../services/palettes";
import { useDark } from "../services/settings";
import { albumIn, artistIn, tick, useStore, wish } from "../services/store";
import { AlbumDetails } from "./AlbumDetails";
import { CdCase } from "./CdCase";
import { ChooseCover } from "./ChooseCover";
import { CopyFields, useCopy } from "./CopyFields";
import { Icons } from "./icons";
import { ListenLink } from "./ListenLink";
import { pickAnother, usePick } from "./pick";
import { go } from "./route";
import { ShopLinks } from "./ShopLinks";

export function AlbumSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const album = useStore((s) => albumIn(s, id));
  const listed = useStore((s) => !!s.lib.albums[id]);
  const artist = useStore((s) => (album ? artistIn(s, album.artist) : undefined));
  const ref = useRef<HTMLDivElement>(null);
  const picked = usePick((s) => s.id === id);
  const [choosing, setChoosing] = useState(false);
  const copy = useCopy(id);

  const palette = usePalette(useCovers((s) => (album ? s.urls[albumPicture(album).key] : undefined)));
  const dark = useDark();
  const colours = useMemo(() => palette && (pageColours(palette, dark) as CSSProperties), [palette, dark]);

  useEffect(() => {
    ref.current?.focus();
    // Not while a question about the CD is open on top.
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !useStore.getState().asking && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  // Swiping back closes the sheet without leaving the box first.
  useEffect(() => copy.save, [id]);

  if (!album) return null;
  return (
    <div className="sheet-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet ${colours ? "coloured" : ""}`} style={colours ?? undefined} role="dialog" aria-modal="true" aria-label={album.title} tabIndex={-1} ref={ref}>
        <button className="icon-button sheet-close" aria-label="Close" onClick={onClose}>
          <Icons.Cross />
        </button>
        {picked && <p className="picked">How about this one?</p>}
        <CdCase key={album.id} album={album} />
        {choosing ? (
          <ChooseCover id={id} onClose={() => setChoosing(false)} />
        ) : picked ? (
          <button className="change-cover" onClick={pickAnother}>
            <Icons.Shuffle size={20} /> Pick another
          </button>
        ) : (
          listed && (
            <button className="change-cover" onClick={() => setChoosing(true)}>
              Change cover
            </button>
          )
        )}
        <h2>{album.title}</h2>
        <button className="link" onClick={() => go("artist", album.artist)}>
          {artist?.name}
        </button>
        <p className="count">{album.date ? `${isUpcoming(album.date, Date.now()) ? "Out" : "Released"} ${longDate(album.date)}` : "Release date unknown"}</p>
        {!isUpcoming(album.date, Date.now()) && <ListenLink album={album} />}
        <label className="own">
          <input type="checkbox" checked={album.owned} onChange={(e) => tick(id, e.target.checked)} />
          <span>I have this CD</span>
        </label>
        {!album.owned && (
          <label className="own">
            <input type="checkbox" checked={!!album.wanted} onChange={(e) => wish(id, e.target.checked)} />
            <span>On my wish list</span>
          </label>
        )}
        {album.wanted && (
          <p className="shops">
            <span>Look for it on</span> <ShopLinks album={album} />
          </p>
        )}
        <AlbumDetails album={album}>
          {(album.owned || COPY_NOTES.some((n) => copy.value(n))) && (
            <div className="copy">
              <CopyFields copy={copy} onLeave={copy.save} />
              <label className="wide">
                Notes
                <textarea rows={2} placeholder="Signed, a gift, lent to…" value={copy.value("notes")} onChange={(e) => copy.write("notes", e.target.value)} onBlur={copy.save} />
              </label>
            </div>
          )}
        </AlbumDetails>
      </div>
    </div>
  );
}
