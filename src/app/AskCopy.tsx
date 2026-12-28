import { useEffect, useRef } from "react";

import { artistIn, doneAsking, useStore } from "../services/store";
import { CopyFields, useCopy } from "./CopyFields";
import { Cover } from "./Cover";

/** Asks about a CD that has just gone on the shelf. It's there already, so all of this can be skipped. */
export function AskCopy({ id }: { id: string }) {
  const album = useStore((s) => s.lib.albums[id]);
  const artist = useStore((s) => (album ? artistIn(s, album.artist)?.name : undefined));
  const copy = useCopy(id);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && doneAsking();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus({ preventScroll: true });
    };
  }, []);

  if (!album?.owned) return null;
  const save = () => {
    copy.save();
    doneAsking();
  };
  return (
    // Pressing outside keeps what's been typed, in case it was a slip of the thumb.
    <div className="sheet-back ask-back" onMouseDown={(e) => e.target === e.currentTarget && save()}>
      <form
        className="sheet ask"
        role="dialog"
        aria-modal="true"
        aria-label={`About your copy of ${album.title}`}
        tabIndex={-1}
        ref={ref}
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="ask-top">
          <Cover album={album} />
          <div>
            <p className="count">Added to your library</p>
            <h2>{album.title}</h2>
            <p className="count">{artist}</p>
          </div>
        </div>
        <div className="copy">
          <CopyFields copy={copy} />
        </div>
        <div className="row">
          <button type="submit" className="primary">
            Save
          </button>
          <button type="button" onClick={doneAsking}>
            Skip
          </button>
        </div>
      </form>
    </div>
  );
}
