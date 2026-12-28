import { useMemo, useState } from "react";

import { artistRows } from "../model/library";
import { peekArtist } from "../services/peek";
import { useStore } from "../services/store";
import { useSuggestions } from "../services/suggest";
import { Icons } from "./icons";
import { go, remember } from "./route";

const MOST = 15;

/** Looking up any artist, whether or not there's a CD of theirs in the library. They're listed as the name's typed. */
export function FindArtist({ search }: { search: string }) {
  const lib = useStore((s) => s.lib);
  const [typed, setTyped] = useState(search);
  const [exactly, setExactly] = useState("");
  const { artists, busy, failed, again } = useSuggestions(typed, { most: MOST, exactly: exactly === typed });
  const rows = useMemo(() => new Map(artistRows(lib, Date.now()).map((r) => [r.artist.id, r])), [lib]);
  const wanted = typed.trim();

  const have = (id: string) => {
    const row = rows.get(id);
    if (!row) return null;
    const cds = row.owned.length ? `${row.owned.length} ${row.owned.length === 1 ? "CD" : "CDs"}` : "";
    const wished = row.wanted ? `${row.wanted} on your wish list` : "";
    return [cds && `You have ${cds}`, wished].filter(Boolean).join(", ") || null;
  };

  return (
    <div className="add">
      <form
        className="type"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
          setExactly(typed);
          if (failed) again();
        }}
      >
        <label className="search">
          <Icons.Search size={20} />
          <input
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            placeholder="Any artist or band"
            aria-label="Artist's name"
            autoFocus={!search}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </label>
        <button type="submit" disabled={!wanted}>
          Find
        </button>
      </form>
      {!wanted && <p className="count find-hint">Look up anyone, even if you have none of their CDs, and put the albums you'd like on your wish list. A rough spelling will do.</p>}
      <ul className="found">
        {artists.map((a) => (
          <li key={a.id}>
            <button
              onClick={() => {
                remember("find", wanted);
                peekArtist(a);
                go("artist", a.id);
              }}
            >
              <span>
                <strong>{a.name}</strong>
                {a.about && <span>{a.about}</span>}
                {have(a.id) && <span className="have">{have(a.id)}</span>}
              </span>
              <Icons.Next size={20} />
            </button>
          </li>
        ))}
      </ul>
      {failed && <p className="note find-hint">{failed}</p>}
      {busy && (
        <p className="count find-hint" role="status">
          Searching…
        </p>
      )}
      {wanted.length > 1 && !busy && !failed && !artists.length && (
        <div className="empty small">
          <p>The music catalogue has no artist called anything like “{wanted}”. Try just part of the name.</p>
        </div>
      )}
    </div>
  );
}
