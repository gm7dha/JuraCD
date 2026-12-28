import { useEffect, useMemo, useRef, useState } from "react";

import { artistRows, hasDiscography } from "../model/library";
import { words } from "../model/text";
import { searchArtists, type FoundArtist } from "../services/musicbrainz";
import { peekArtist } from "../services/peek";
import { useStore } from "../services/store";
import { Icons } from "./icons";
import { go } from "./route";

/** Answers already had, for coming back from an artist's page. */
const answers = new Map<string, FoundArtist[]>();

/** Looking up any artist, whether or not there's a CD of theirs in the library. */
export function FindArtist({ search }: { search: string }) {
  const lib = useStore((s) => s.lib);
  const [typed, setTyped] = useState(search);
  const [found, setFound] = useState<FoundArtist[] | null>(answers.get(search) ?? null);
  const [failed, setFailed] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  const here = useRef(true);
  const rows = useMemo(() => new Map(artistRows(lib, Date.now()).map((r) => [r.artist.id, r])), [lib]);

  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  useEffect(() => {
    if (!search || found) return;
    setFailed(null);
    searchArtists(words(search)).then(
      (all) => {
        const real = all.filter((a) => hasDiscography(a.id));
        answers.set(search, real);
        if (here.current) setFound(real);
      },
      (e) => here.current && setFailed(e instanceof Error ? e.message : "The search didn't work. Please try again."),
    );
  }, [search, asked]);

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
          const wanted = typed.trim();
          if (!wanted) return;
          (document.activeElement as HTMLElement | null)?.blur();
          if (wanted === search) setAsked((n) => n + 1);
          else go("find", wanted);
        }}
      >
        <label className="search">
          <Icons.Search size={20} />
          <input type="search" enterKeyHint="search" placeholder="Any artist or band" aria-label="Artist's name" autoFocus={!search} value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <button type="submit" disabled={!typed.trim()}>
          Find
        </button>
      </form>
      {!search && <p className="count find-hint">Look up anyone, even if you have none of their CDs, and put the albums you'd like on your wish list.</p>}
      {failed && <p className="note find-hint">{failed}</p>}
      {search && !found && !failed && (
        <div className="busy" role="status">
          <span className="spin">
            <Icons.Disc size={40} />
          </span>
          <p>Searching…</p>
        </div>
      )}
      {found && !found.length && (
        <div className="empty small">
          <p>The music catalogue has no artist called “{search}”. Check the spelling, or try part of the name.</p>
        </div>
      )}
      <ul className="found">
        {found?.map((a) => (
          <li key={a.id}>
            <button
              onClick={() => {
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
    </div>
  );
}
