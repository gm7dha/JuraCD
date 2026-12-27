import { useEffect, useRef, useState } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { setNotes, setPhoto } from "../model/library";
import { refetchCover } from "../services/covers";
import { openPicture, shrink } from "../services/pictures";
import { change, tick, toast, usePhoto, useStore } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { go } from "./route";

export function AlbumSheet({ id, onClose }: { id: string; onClose: () => void }) {
  const album = useStore((s) => s.lib.albums[id]);
  const artist = useStore((s) => (album ? s.lib.artists[album.artist] : undefined));
  const ref = useRef<HTMLDivElement>(null);
  const [notes, setText] = useState(album?.notes ?? "");
  const text = useRef(notes);
  text.current = notes;

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const saveNotes = () => {
    if (text.current.trim() !== (useStore.getState().lib.albums[id]?.notes ?? "")) change((l) => setNotes(l, id, text.current, Date.now()));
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
        <label className="notes">
          Notes
          <textarea rows={2} placeholder="Where you bought it, condition, signed…" value={notes} onChange={(e) => setText(e.target.value)} onBlur={saveNotes} />
        </label>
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
