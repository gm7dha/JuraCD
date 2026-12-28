import { useEffect, useRef, useState } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { COPY_NOTES, setNote, setPhoto, type CopyNote } from "../model/library";
import { amountOf, inPounds, priceFrom } from "../model/price";
import { refetchCover } from "../services/covers";
import { openPicture, shrink } from "../services/pictures";
import { change, tick, toast, usePhoto, useStore } from "../services/store";
import { AlbumDetails } from "./AlbumDetails";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { go } from "./route";

const CONDITIONS = ["Like new", "Very good", "Good", "Fair", "Poor"];

export function AlbumSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const album = useStore((s) => s.lib.albums[id]);
  const artist = useStore((s) => (album ? s.lib.artists[album.artist] : undefined));
  const ref = useRef<HTMLDivElement>(null);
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
  const own = async (file: File | undefined) => {
    if (!file) return;
    try {
      await usePhoto(id, await shrink(await openPicture(file), 700, true));
    } catch (e) {
      toast(e instanceof Error ? e.message : "That picture couldn't be used.");
    }
  };

  return (
    <div className="sheet-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={album.title} tabIndex={-1} ref={ref}>
        <button className="icon-button sheet-close" aria-label="Close" onClick={onClose}>
          <Icons.Cross />
        </button>
        <div className={`sheet-cover ${album.owned ? "" : "missing"}`}>
          <Cover album={{ ...album, owned: true }} />
        </div>
        <h2>{album.title}</h2>
        <button className="link" onClick={() => go("artist", album.artist)}>
          {artist?.name}
        </button>
        <p className="count">{album.date ? `${isUpcoming(album.date, Date.now()) ? "Out" : "Released"} ${longDate(album.date)}` : "Release date unknown"}</p>
        <label className="own">
          <input type="checkbox" checked={album.owned} onChange={(e) => tick(id, e.target.checked)} />
          <span>I have this CD</span>
        </label>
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
        <div className="row">
          <label className="button">
            Use my own photo
            <input
              type="file"
              accept="image/*"
              onChange={(e) => {
                void own(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {!id.startsWith("own-") && (
            <button
              onClick={() => {
                if (album.photo) change((l) => setPhoto(l, id, undefined, Date.now()));
                void refetchCover(album);
              }}
            >
              {album.photo ? "Use the internet's cover" : "Look for the cover again"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
