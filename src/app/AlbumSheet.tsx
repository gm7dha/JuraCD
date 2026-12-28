import { useEffect, useRef, useState } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { COPY_NOTES, setCover, setNote, type CopyNote } from "../model/library";
import { amountOf, inPounds, priceFrom } from "../model/price";
import { editionCover, refetchCover } from "../services/covers";
import { editionsWithCovers } from "../services/musicbrainz";
import { albumIn, artistIn, change, tick, usePhoto, useStore, wish } from "../services/store";
import { AlbumDetails } from "./AlbumDetails";
import { ChoosePicture } from "./ChoosePicture";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { pickAnother, usePick } from "./pick";
import { go } from "./route";
import { ShopLinks } from "./ShopLinks";

const CONDITIONS = ["Like new", "Very good", "Good", "Fair", "Poor"];

export function AlbumSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const album = useStore((s) => albumIn(s, id));
  const listed = useStore((s) => !!s.lib.albums[id]);
  const artist = useStore((s) => (album ? artistIn(s, album.artist) : undefined));
  const ref = useRef<HTMLDivElement>(null);
  const picked = usePick((s) => s.id === id);
  const [choosing, setChoosing] = useState(false);
  const [notes, setNotes] = useState(() => Object.fromEntries(COPY_NOTES.map((n) => [n, album?.[n] ?? ""])) as Record<CopyNote, string>);
  /** Only boxes typed in here are saved, so one changed on another device meanwhile isn't put back. */
  const typed = useRef(new Map<CopyNote, string>());
  const write = (which: CopyNote, text: string) => {
    typed.current.set(which, text);
    setNotes((n) => ({ ...n, [which]: text }));
  };

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const saveNotes = () => {
    for (const [which, text] of typed.current) {
      if (text.trim() !== (useStore.getState().lib.albums[id]?.[which] ?? "")) change((l) => setNote(l, id, which, text, Date.now()));
    }
    typed.current.clear();
  };
  // Swiping back closes the sheet without leaving the box first.
  useEffect(() => saveNotes, [id]);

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
          {(album.owned || COPY_NOTES.some((n) => notes[n])) && (
            <div className="copy">
              <label className="wide">
                Where I bought it
                <input type="text" value={notes.bought} onChange={(e) => write("bought", e.target.value)} onBlur={saveNotes} />
              </label>
              <label>
                Price
                <span className={inPounds(notes.price) ? "money pounds" : "money"}>
                  <input type="text" value={amountOf(notes.price)} onChange={(e) => write("price", priceFrom(e.target.value))} onBlur={saveNotes} />
                </span>
              </label>
              <label>
                Condition
                <select
                  value={notes.condition}
                  onChange={(e) => {
                    write("condition", e.target.value);
                    saveNotes();
                  }}
                >
                  <option value="">Not set</option>
                  {CONDITIONS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Notes
                <textarea rows={2} placeholder="Signed, a gift, lent to…" value={notes.notes} onChange={(e) => write("notes", e.target.value)} onBlur={saveNotes} />
              </label>
            </div>
          )}
        </AlbumDetails>
      </div>
    </div>
  );
}
