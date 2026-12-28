import { useEffect, useMemo, useState } from "react";

import { GAPS, gapsSaid, untidy, type Gap } from "../model/tidy";
import { albumPicture, checkCovers, useCovers } from "../services/covers";
import { artistIn, toast, useStore } from "../services/store";
import { ChooseCover } from "./ChooseCover";
import { CopySheet } from "./CopySheet";
import { Cover } from "./Cover";
import { Icons } from "./icons";

const NAMES: Record<Gap, string> = { cover: "Cover", price: "Price", condition: "Condition" };

/** The CDs with no cover, price or condition, to fill in one after another. */
export function TidyView() {
  const lib = useStore((s) => s.lib);
  const none = useCovers((s) => s.none);
  const [only, setOnly] = useState<Gap | null>(null);
  /** The CDs being gone through, settled at the start so none is missed as others drop off the list. */
  const [round, setRound] = useState<{ ids: string[]; at: number } | null>(null);
  const all = useMemo(() => untidy(lib, (a) => !!none[albumPicture(a).key]), [lib, none]);
  const shown = only ? all.filter((u) => u.gaps.includes(only)) : all;

  useEffect(() => void checkCovers(Object.values(useStore.getState().lib.albums).filter((a) => a.owned)), []);

  const stop = () => setRound(null);
  const next = () => {
    if (!round) return;
    if (round.at + 1 < round.ids.length) setRound({ ...round, at: round.at + 1 });
    else {
      stop();
      if (round.ids.length > 1) toast("That's the last one.");
    }
  };
  const start = (at: number) => setRound({ ids: shown.map((u) => u.album.id), at });
  const id = round?.ids[round.at];

  return (
    <div className="add">
      {all.length > 0 ? (
        <>
          <div className="switch parts" role="group" aria-label="What's missing">
            <button aria-pressed={!only} onClick={() => setOnly(null)}>
              All
            </button>
            {GAPS.map((g) => (
              <button key={g} aria-pressed={only === g} onClick={() => setOnly(g)}>
                {NAMES[g]}
              </button>
            ))}
          </div>
          <div className="count-row">
            <p className="count" role="status">
              {shown.length ? `${shown.length} ${shown.length === 1 ? "CD" : "CDs"} with ${only ? `no ${only}` : "something missing"}` : `Every CD has a ${only}.`}
            </p>
            {shown.length > 0 && (
              <button className="primary" onClick={() => start(0)}>
                Fill them in
              </button>
            )}
          </div>
          <ul className="news tidy">
            {shown.map((u, i) => (
              <li key={u.album.id}>
                <button className="news-open" onClick={() => start(i)}>
                  <Cover album={u.album} />
                  <span>
                    <strong>{u.album.title}</strong>
                    <span>{lib.artists[u.album.artist]?.name}</span>
                    <span>{gapsSaid(u.gaps)}</span>
                  </span>
                  <Icons.Next size={20} />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <div className="empty">
          <Icons.Tick size={72} />
          <h2>All tidy</h2>
          <p>Every CD has a cover, a price and a condition.</p>
        </div>
      )}
      {round && id && <Step key={id} id={id} above={`${round.at + 1} of ${round.ids.length}`} last={round.at + 1 === round.ids.length} onNext={next} onClose={stop} />}
    </div>
  );
}

function Step({ id, above, last, onNext, onClose }: { id: string; above: string; last: boolean; onNext: () => void; onClose: () => void }) {
  const noCover = useCovers((s) => {
    const album = useStore.getState().lib.albums[id];
    return !!album && !!s.none[albumPicture(album).key];
  });
  const gone = useStore((s) => !artistIn(s, s.lib.albums[id]?.artist ?? "") || !s.lib.albums[id]?.owned);
  const [choosing, setChoosing] = useState(false);
  // Taken off the shelf on another device meanwhile.
  useEffect(() => {
    if (gone) onNext();
  }, [gone]);
  return (
    <CopySheet id={id} above={above} save={last ? "Save" : "Save and next"} onSaved={onNext} onSkip={onNext} onClose={onClose}>
      <button className="icon-button sheet-close" aria-label="Close" onClick={onClose}>
        <Icons.Cross />
      </button>
      {choosing ? (
        <ChooseCover id={id} onClose={() => setChoosing(false)} />
      ) : (
        noCover && (
          <button className="find-cover" onClick={() => setChoosing(true)}>
            Find a cover
          </button>
        )
      )}
    </CopySheet>
  );
}
