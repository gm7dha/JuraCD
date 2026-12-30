import { useDeferredValue, useMemo, useRef, useState, type ReactNode } from "react";

import { artistRows, byDate, named, search as searchLibrary, sortAlbums, sortArtists, type ArtistSort } from "../model/library";
import { albumNames, byName, lettersOf } from "../model/letters";
import { setShown, useSettings, type ArtistLayout, type Layout } from "../services/settings";
import { useStore } from "../services/store";
import { AlbumTile } from "./AlbumTile";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { ArtistTile } from "./ArtistTile";
import { CdShelf } from "./CdShelf";
import { Flick } from "./Flick";
import { Icons } from "./icons";
import { LetterStrip } from "./LetterStrip";
import { NearestNote } from "./NearestNote";
import { pickFrom } from "./pick";
import { go } from "./route";
import { SearchBox } from "./SearchBox";
import { ALBUM_SORT_NAMES, SortBox } from "./SortBox";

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
export const forgetSearch = (show: keyof typeof lastSearch) => {
  lastSearch[show] = "";
};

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

  const letters = useMemo(
    () => lettersOf(artists ? (byName(artistSort) ? sortedPeople.map((r) => r.artist.sort) : []) : (albumNames(lib, owned, sort) ?? [])),
    [lib, artists, artistSort, sortedPeople, owned, sort],
  );
  const list = useRef<HTMLDivElement>(null);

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
  const look = (kind: Layout, name: string, icon: ReactNode) => (
    <button aria-label={name} title={name} aria-pressed={layout === kind} onClick={() => setShown(artists ? { artistLayout: kind as ArtistLayout } : { layout: kind })}>
      {icon}
    </button>
  );
  /** Albums that aren't theirs are never on the shelf or in the rack. */
  const tiles = layout === "list" ? "list" : "grid";
  const nothing = artists ? !people.length : !owned.length && !missing.length;

  return (
    <>
      {!artists && <AlbumsSwitch />}
      <div className="searchbar">
        <SearchBox
          name="Search your library"
          placeholder="Search albums, songs, people…"
          value={typed}
          onChange={(text) => {
            lastSearch[show] = text;
            setTyped(text);
          }}
        />
        <div className={`arrange ${artists ? "" : "four"}`}>
          {artists ? (
            <SortBox value={artistSort} names={ARTIST_SORTS} onChange={(by) => setShown({ artistSort: by })} />
          ) : (
            <SortBox value={sort} names={ALBUM_SORT_NAMES} onChange={(by) => setShown({ sort: by })} />
          )}
          <div className="switch" role="group" aria-label="Layout">
            {look("grid", "Thumbnails", <Icons.Library size={20} />)}
            {look("list", "List", <Icons.List size={20} />)}
            {!artists && look("shelf", "Shelf", <Icons.Spines size={20} />)}
            {!artists && look("flick", "Flick through", <Icons.Flick size={20} />)}
          </div>
        </div>
      </div>
      <div className={`count-row ${artists ? "wraps" : ""}`}>
        <p className="count">{count}</p>
        {artists ? (
          <>
            {all.length > 1 && (
              <button onClick={() => go("family")}>
                <Icons.Tree size={18} /> Family tree
              </button>
            )}
            <button onClick={() => go("find", search)}>
              <Icons.Search size={18} /> Find a new artist
            </button>
          </>
        ) : (
          owned.length > 1 && (
            <button onClick={() => pickFrom(owned.map((a) => a.id))}>
              <Icons.Shuffle size={18} /> Pick one for me
            </button>
          )
        )}
      </div>
      {near && !nothing && <NearestNote />}
      {!artists && layout === "shelf" ? (
        owned.length > 0 && <CdShelf row={list} key={`${sort} ${search}`} albums={owned} why={found} />
      ) : !artists && layout === "flick" ? (
        <Flick rack={list} key={`${sort} ${search}`} albums={owned} why={found} />
      ) : (
        <div className={tiles} ref={list}>
          {artists
            ? sortedPeople.map((r) => <ArtistTile key={r.artist.id} row={r} list={layout === "list"} />)
            : owned.map((a) => <AlbumTile key={a.id} album={a} box={false} list={layout === "list"} why={found.get(a.id)} />)}
        </div>
      )}
      <LetterStrip letters={letters} list={list} across={!artists && (layout === "shelf" || layout === "flick")} />
      {artists && others.length > 0 && (
        <section>
          <h2 className="section-title">None of their CDs yet</h2>
          <div className={tiles}>
            {others.map((r) => (
              <ArtistTile key={r.artist.id} row={r} list={layout === "list"} />
            ))}
          </div>
        </section>
      )}
      {!artists && missing.length > 0 && (
        <section>
          <h2 className="section-title">Not in your collection</h2>
          <div className={tiles}>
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
