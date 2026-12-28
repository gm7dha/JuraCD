import { useDeferredValue, useMemo, useState, type ReactNode } from "react";

import { artistRows, byDate, named, search as searchLibrary, sortAlbums, sortArtists, type ArtistSort, type SortBy } from "../model/library";
import { setShown, useSettings, type Layout } from "../services/settings";
import { useStore } from "../services/store";
import { AlbumTile } from "./AlbumTile";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { ArtistTile } from "./ArtistTile";
import { Icons } from "./icons";
import { NearestNote } from "./NearestNote";
import { pickFrom } from "./pick";
import { go } from "./route";

const SORTS: [SortBy, string][] = [
  ["artist", "Artist A–Z"],
  ["artist-z", "Artist Z–A"],
  ["title", "Album A–Z"],
  ["title-z", "Album Z–A"],
  ["year-new", "Newest release"],
  ["year", "Oldest release"],
  ["added", "Latest added"],
];
const ARTIST_SORTS: [ArtistSort, string][] = [
  ["name", "Name A–Z"],
  ["name-z", "Name Z–A"],
  ["most", "Most CDs"],
  ["added", "Latest added"],
];
/** Most albums not owned shown under a search. */
const MOST_MISSING = 60;

/** What was last typed on each tab, for coming back to it. */
const lastSearch = { albums: "", artists: "" };

/** The person's albums, or their artists. `search` = a name tapped on an album, looked up here. */
export function LibraryView({ show, search: asked }: { show: "albums" | "artists"; search?: string }) {
  const lib = useStore((s) => s.lib);
  const { sort, artistSort, layout: albumLayout, artistLayout } = useSettings();
  const artists = show === "artists";
  const layout = artists ? artistLayout : albumLayout;
  const [typed, setTyped] = useState(asked || lastSearch[show]);
  const search = useDeferredValue(typed.trim());

  const all = useMemo(() => Object.values(lib.albums).filter((a) => a.owned), [lib]);
  /** The albums that fit the search, each with the song or person that made it fit. */
  const { albums: found, near } = useMemo(() => searchLibrary(lib, Object.values(lib.albums).filter((a) => a.owned || search), search), [lib, search]);
  const owned = useMemo(() => sortAlbums(lib, all.filter((a) => found.has(a.id)), sort), [lib, all, found, sort]);
  const missing = useMemo(() => Object.values(lib.albums).filter((a) => !a.owned && found.has(a.id)).sort(byDate), [lib, found]);
  /** Artists named in the search, or with a CD of the person's that fits it. */
  const people = useMemo(
    () => artistRows(lib, Date.now()).filter((r) => named(r.artist.name, search, near) || r.owned.some((a) => found.has(a.id))),
    [lib, search, found, near],
  );
  const sortedPeople = useMemo(() => sortArtists(people.filter((r) => r.owned.length), artistSort), [people, artistSort]);
  /** Artists with nothing owned: on the wish list, or once ticked. */
  const others = useMemo(() => people.filter((r) => !r.owned.length), [people]);

  if (!all.length && !people.length && !search) {
    return (
      <div className="empty">
        <Icons.Disc size={72} />
        <h2>Your shelf is empty</h2>
        <p>Take a photo of a CD's cover, and JuraCD will find it and add it here.</p>
        <button className="primary" onClick={() => go("add")}>
          Add your first CD
        </button>
        <button onClick={() => go("find")}>Find an artist</button>
      </div>
    );
  }

  const cds = (n: number) => `${n} ${n === 1 ? "CD" : "CDs"}`;
  const count = artists
    ? `${sortedPeople.length} ${sortedPeople.length === 1 ? "artist" : "artists"}`
    : search
      ? `${owned.length} of your ${cds(all.length)}`
      : cds(all.length);
  const options: [string, string][] = artists ? ARTIST_SORTS : SORTS;
  const look = (kind: Layout, name: string, icon: ReactNode) => (
    <button aria-label={name} title={name} aria-pressed={layout === kind} onClick={() => setShown(artists ? { artistLayout: kind } : { layout: kind })}>
      {icon}
    </button>
  );
  const nothing = artists ? !people.length : !owned.length && !missing.length;

  return (
    <>
      {!artists && <AlbumsSwitch />}
      <div className="searchbar">
        <label className="search">
          <Icons.Search size={20} />
          <input
            type="search"
            placeholder="Search albums, songs, people…"
            aria-label="Search your library"
            value={typed}
            onChange={(e) => {
              lastSearch[show] = e.target.value;
              setTyped(e.target.value);
            }}
          />
        </label>
        <div className="arrange">
          <label className="sort">
            <span>Sort by</span>
            <select value={artists ? artistSort : sort} onChange={(e) => setShown(artists ? { artistSort: e.target.value as ArtistSort } : { sort: e.target.value as SortBy })}>
              {options.map(([v, name]) => (
                <option key={v} value={v}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="switch" role="group" aria-label="Layout">
            {look("grid", "Thumbnails", <Icons.Library size={20} />)}
            {look("list", "List", <Icons.List size={20} />)}
          </div>
        </div>
      </div>
      <div className="count-row">
        <p className="count">{count}</p>
        {artists ? (
          <button onClick={() => go("find", search)}>
            <Icons.Search size={18} /> Find a new artist
          </button>
        ) : (
          owned.length > 1 && (
            <button onClick={() => pickFrom(owned.map((a) => a.id))}>
              <Icons.Shuffle size={18} /> Pick one for me
            </button>
          )
        )}
      </div>
      {near && !nothing && <NearestNote />}
      <div className={layout}>
        {artists
          ? sortedPeople.map((r) => <ArtistTile key={r.artist.id} row={r} list={layout === "list"} />)
          : owned.map((a) => <AlbumTile key={a.id} album={a} box={false} list={layout === "list"} why={found.get(a.id)} />)}
      </div>
      {artists && others.length > 0 && (
        <section>
          <h2 className="section-title">None of their CDs yet</h2>
          <div className={layout}>
            {others.map((r) => (
              <ArtistTile key={r.artist.id} row={r} list={layout === "list"} />
            ))}
          </div>
        </section>
      )}
      {!artists && missing.length > 0 && (
        <section>
          <h2 className="section-title">Not in your collection</h2>
          <div className={layout}>
            {missing.slice(0, MOST_MISSING).map((a) => (
              <AlbumTile key={a.id} album={a} list={layout === "list"} why={found.get(a.id)} />
            ))}
          </div>
        </section>
      )}
      {search && nothing && (
        <div className="empty small">
          <p>Nothing here matches “{search}”.</p>
          <button onClick={() => go(artists ? "find" : "add", search)}>{artists ? "Look for an artist by that name" : "Look for it to add"}</button>
        </div>
      )}
    </>
  );
}
