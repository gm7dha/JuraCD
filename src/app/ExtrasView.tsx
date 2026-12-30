import { useMemo, type ReactNode } from "react";

import { summarise } from "../model/summary";
import { untidy } from "../model/tidy";
import { albumPicture, useCovers } from "../services/covers";
import { useStore } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { go, type Screen } from "./route";

/** Things to look at and play with, each a card that opens its own page. */
export function ExtrasView() {
  const lib = useStore((s) => s.lib);
  const s = useMemo(() => summarise(lib, Date.now()), [lib]);
  const owned = useMemo(() => Object.values(lib.albums).filter((a) => a.owned), [lib]);
  const none = useCovers((c) => c.none);
  const missing = useMemo(() => untidy(lib, (a) => !!none[albumPicture(a).key]).length, [lib, none]);
  // The newest ones, so the cards change as CDs are added.
  const newest = [...owned].sort((a, b) => (b.ownedAt ?? 0) - (a.ownedAt ?? 0)).slice(0, 8);

  const card = (to: Screen, name: string, words: string, picture: ReactNode) => (
    <button className={`extra to-${to}`} onClick={() => go(to)}>
      <span className="extra-picture" aria-hidden="true">
        {picture}
      </span>
      <strong>{name}</strong>
      <span className="count">{words}</span>
    </button>
  );
  return (
    <div className="extras-grid">
      {card("wall", "Cover wall", "Your covers over the whole screen", newest.length ? newest.map((a) => <Cover key={a.id} album={a} />) : <Icons.Library size={44} />)}
      {card("summary", "Summary", "Charts and fun facts", <b>{s.cds.toLocaleString("en-GB")}</b>)}
      {card(
        "versus",
        "Head to head",
        "Pick your favourites",
        newest.length > 1 ? newest.slice(0, 2).map((a) => <Cover key={a.id} album={a} />) : <Icons.Spines size={44} />,
      )}
      {card("family", "Family tree", "Who links your artists", <Icons.Tree size={56} />)}
      {card("tidy", "Tidy up", missing ? `${missing === 1 ? "1 CD has" : `${missing} CDs have`} something missing` : "Nothing missing", <Icons.Pencil size={48} />)}
    </div>
  );
}
