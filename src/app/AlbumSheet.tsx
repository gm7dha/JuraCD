import { useEffect, useRef, useState } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { COPY_NOTES, setCover } from "../model/library";
import { editionCover, refetchCover } from "../services/covers";
import { editionsWithCovers } from "../services/musicbrainz";
import { albumIn, artistIn, change, tick, usePhoto, useStore, wish } from "../services/store";
import { AlbumDetails } from "./AlbumDetails";
import { ChoosePicture } from "./ChoosePicture";
import { CopyFields, useCopy } from "./CopyFields";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { pickAnother, usePick } from "./pick";
import { ListenLink } from "./ListenLink";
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
  const online = !id.startsWith("own-");
  const changed = album.photo || album.cover;
  const usual = () => {
    if (changed) change((l) => setCover(l, id, {}, Date.now()));
    void refetchCover(album);
  };
  return (
    <div className="sheet-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={album.title} tabIndex={-1} ref={ref}>
        <button className="icon-button sheet-close" aria-label="Close" onClick={onClose}>
          <Icons.Cross />
        </button>
        {picked && <p className="picked">How about this one?</p>}
        <div className={`sheet-cover ${album.owned ? "" : "missing"}`}>
          <Cover album={{ ...album, owned: true }} />
        </div>
        {choosing ? (
          <ChoosePicture
            what="covers"
            find={online ? () => editionsWithCovers(id).then((all) => all.map((e) => ({ id: e.id, url: editionCover(e.id, 250), name: `Cover from ${[e.country, e.date].filter(Boolean).join(", ") || "another edition"}` }))) : null}
            chosen={album.photo ? undefined : album.cover}
            onChoose={(cover) => change((l) => setCover(l, id, { cover }, Date.now()))}
            onOwn={(photo) => usePhoto(id, photo)}
            usual={online ? { name: changed ? "Use the usual cover" : "Look for the cover again", go: usual } : undefined}
            onClose={() => setChoosing(false)}
          />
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
