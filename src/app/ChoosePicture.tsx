import { useEffect, useState } from "react";

import { openPicture, shrink } from "../services/pictures";
import { toast } from "../services/store";

export interface Choice {
  id: string;
  url: string;
  name: string;
}

interface Props {
  /** What's being chosen: "covers" or "photos". */
  what: string;
  /** Pictures from the internet to choose from; null when there's nowhere to look. */
  find: (() => Promise<Choice[]>) | null;
  chosen?: string;
  onChoose: (id: string) => void;
  onOwn: (photo: Blob) => Promise<void>;
  /** Back to the usual one. */
  usual?: { name: string; go: () => void };
  onClose: () => void;
}

/** Choosing a picture for an album or an artist: one of the person's own, or one found on the internet. */
export function ChoosePicture({ what, find, chosen, onChoose, onOwn, usual, onClose }: Props) {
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
      {find && (
        <>
          <p className="count">
            {problem ?? (!shown ? `Looking for other ${what}…` : shown.length ? "Or tap one of these:" : `No other ${what} found on the internet.`)}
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
