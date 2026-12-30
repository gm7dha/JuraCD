import { useEffect, useRef, type ReactNode } from "react";

import { artistIn, useStore } from "../services/store";
import { CopyFields, useCopy } from "./CopyFields";
import { Cover } from "./Cover";

interface Props {
  id: string;
  /** What's said above the album's name. */
  above: string;
  save?: string;
  skip?: string;
  children?: ReactNode;
  onSaved: () => void;
  onSkip: () => void;
  onClose: () => void;
}

/** Where a CD was bought, its price and its condition, asked for in a box on top of the page. */
export function CopySheet({ id, above, save = "Save", skip = "Skip", children, onSaved, onSkip, onClose }: Props) {
  const album = useStore((s) => s.lib.albums[id]);
  const artist = useStore((s) => (album ? artistIn(s, album.artist)?.name : undefined));
  const copy = useCopy(id);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      before?.focus({ preventScroll: true });
    };
  }, []);

  if (!album?.owned) return null;
  const saveThen = (then: () => void) => {
    copy.save();
    then();
  };
  return (
    // Pressing outside keeps what's been typed, in case it was a slip of the thumb.
    <div className="sheet-back ask-back" onMouseDown={(e) => e.target === e.currentTarget && saveThen(onClose)}>
      <div className="sheet ask" role="dialog" aria-modal="true" aria-label={`About your copy of ${album.title}`} tabIndex={-1} ref={ref}>
        <div className="ask-top">
          <Cover album={album} />
          <div>
            <p className="count">{above}</p>
            <h2>{album.title}</h2>
            <p className="count">{artist}</p>
          </div>
        </div>
        {children}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveThen(onSaved);
          }}
        >
          <div className="copy">
            <CopyFields copy={copy} />
          </div>
          <div className="row">
            <button type="submit" className="primary">
              {save}
            </button>
            <button type="button" onClick={onSkip}>
              {skip}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
