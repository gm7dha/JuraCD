import { useEffect, useState } from "react";

import { coverOf } from "../model/library";
import type { Album } from "../model/types";
import { albumPicture, useCovers } from "../services/covers";
import { openPicture, shrink } from "../services/pictures";
import { toast } from "../services/store";
import { Cover } from "./Cover";

export interface Choice {
  id: string;
  url: string;
  name: string;
}

/** Album covers shown until they ask for the rest. */
const FEW_COVERS = 8;

interface Props {
  /** What's being chosen: "covers" or "photos". */
  what: string;
  /** Pictures from the internet to choose from; null when there's nowhere to look. */
  find: (() => Promise<Choice[]>) | null;
  /** Albums whose covers can be chosen too. */
  covers?: Album[];
  chosen?: string;
  onChoose: (id: string) => void;
  onOwn: (photo: Blob) => Promise<void>;
  /** Back to the usual one. */
  usual?: { name: string; go: () => void };
  onClose: () => void;
}

/** Choosing a picture for an album or an artist: one of the person's own, or one found on the internet. */
export function ChoosePicture({ what, find, covers = [], chosen, onChoose, onOwn, usual, onClose }: Props) {
  const [choices, setChoices] = useState<Choice[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [tries, setTries] = useState(0);
  const [broken, setBroken] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    if (!find) return;
    let here = true;
    setProblem(null);
    find().then(
      (c) => here && setChoices(c),
      (e) => here && setProblem(e instanceof Error ? e.message : "Couldn't look for any just now."),
    );
    return () => {
      here = false;
    };
  }, [tries]);

  const own = async (file: File | undefined) => {
    if (!file) return;
    try {
      await onOwn(await shrink(await openPicture(file), 700, true));
      onClose();
    } catch (e) {
      toast(e instanceof Error ? e.message : "That picture couldn't be used.");
    }
  };
  const shown = choices?.filter((c) => !broken.has(c.id));

  return (
    <div className="choose" role="group" aria-label={`Choose from ${what}`}>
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
        {usual && (
          <button
            onClick={() => {
              usual.go();
              onClose();
            }}
          >
            {usual.name}
          </button>
        )}
        <button onClick={onClose}>Cancel</button>
      </div>
      {covers.length > 0 && (
        <AlbumCovers
          albums={covers}
          chosen={chosen}
          onChoose={(id) => {
            onChoose(id);
            onClose();
          }}
        />
      )}
      {find && (
        <>
          <p className="count">
            {problem ?? (!shown ? `Looking for other ${what}…` : shown.length ? (covers.length ? `Or one of these ${what}:` : "Or tap one of these:") : `No other ${what} found on the internet.`)}
            {problem && (
              <>
                {" "}
                <button className="link" onClick={() => setTries(tries + 1)}>
                  Try again
                </button>
              </>
            )}
          </p>
          <div className="choose-grid">
            {shown?.map((c) => (
              <button
                key={c.id}
                aria-label={c.name}
                aria-pressed={c.id === chosen}
                onClick={() => {
                  onChoose(c.id);
                  onClose();
                }}
              >
                <img src={c.url} alt="" loading="lazy" onError={() => setBroken((b) => new Set(b).add(c.id))} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** The artist's own albums, the person's CDs first, then the studio albums. */
function AlbumCovers({ albums, chosen, onChoose }: { albums: Album[]; chosen?: string; onChoose: (id: string) => void }) {
  const [all, setAll] = useState(false);
  const urls = useCovers((s) => s.urls);
  const rank = (a: Album) => (a.owned ? 0 : a.wanted ? 1 : a.kind === "studio" ? 2 : 3);
  // An empty address means there turned out to be no cover.
  const sorted = albums.filter((a) => urls[albumPicture(a).key] !== "").sort((a, b) => rank(a) - rank(b));
  if (!sorted.length) return null;
  const shown = all ? sorted : sorted.slice(0, FEW_COVERS);
  return (
    <>
      <p className="count">Tap an album cover:</p>
      <div className="choose-grid">
        {shown.map((a) => (
          <button key={a.id} aria-label={`Cover of ${a.title}`} aria-pressed={coverOf(a.id) === chosen} onClick={() => onChoose(coverOf(a.id))}>
            <Cover album={a} />
          </button>
        ))}
      </div>
      {sorted.length > shown.length && (
        <button className="link more" onClick={() => setAll(true)}>
          Show all {sorted.length} covers
        </button>
      )}
    </>
  );
}
