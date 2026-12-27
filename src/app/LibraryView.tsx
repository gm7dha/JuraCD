import { useDeferredValue, useMemo, useState } from "react";

import { byDate, matches, sortAlbums, type SortBy } from "../model/library";
import { setSort, useSettings } from "../services/settings";
import { useStore } from "../services/store";
import { AlbumTile } from "./AlbumTile";
import { Icons } from "./icons";
import { go } from "./route";

const SORTS: [SortBy, string][] = [
  ["artist", "Artist"],
  ["title", "Title"],
  ["year", "Year"],
  ["added", "Newest added"],
];
/** Most albums not owned shown under a search. */
const MOST_MISSING = 60;

let lastSearch = "";

export function LibraryView() {
  const lib = useStore((s) => s.lib);
  const sort = useSettings((s) => s.sort);
  const [typed, setTyped] = useState(lastSearch);
  const search = useDeferredValue(typed.trim());

  const all = useMemo(() => Object.values(lib.albums).filter((a) => a.owned), [lib]);
  const owned = useMemo(() => sortAlbums(lib, all.filter((a) => matches(lib, a, search)), sort), [lib, all, search, sort]);
  const missing = useMemo(
    () => (search ? Object.values(lib.albums).filter((a) => !a.owned && matches(lib, a, search)).sort(byDate) : []),
    [lib, search],
  );

  if (!all.length) {
    return (
      <div className="empty">
        <Icons.Disc size={72} />
        <h2>Your shelf is empty</h2>
        <p>Take a photo of a CD's cover, and JuraCD will find it and add it here.</p>
        <button className="primary" onClick={() => go("add")}>
          Add your first CD
        </button>
      </div>
    );
  }

  return (
    <>
      <div className="searchbar">
        <label className="search">
          <Icons.Search size={20} />
          <input
            type="search"
            placeholder="Search albums and artists"
            aria-label="Search your library"
            value={typed}
            onChange={(e) => {
              lastSearch = e.target.value;
              setTyped(e.target.value);
            }}
          />
        </label>
        <label className="sort">
          <span>Sort by</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as SortBy)}>
            {SORTS.map(([v, name]) => (
              <option key={v} value={v}>
                {name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="count">{search ? `${owned.length} of your ${all.length} CDs` : `${all.length} ${all.length === 1 ? "CD" : "CDs"}`}</p>
      <div className="grid">
        {owned.map((a) => (
          <AlbumTile key={a.id} album={a} box={false} />
        ))}
      </div>
      {missing.length > 0 && (
        <section>
          <h2 className="section-title">Not in your collection</h2>
          <div className="grid">
            {missing.slice(0, MOST_MISSING).map((a) => (
              <AlbumTile key={a.id} album={a} />
            ))}
          </div>
        </section>
      )}
      {search && !owned.length && !missing.length && (
        <div className="empty small">
          <p>Nothing here matches “{search}”.</p>
          <button onClick={() => go("add", search)}>Look for it to add</button>
        </div>
      )}
    </>
  );
}
