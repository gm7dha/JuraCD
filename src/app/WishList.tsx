import { useMemo, useState } from "react";

import { search, sortAlbums, wishes } from "../model/library";
import { setShown, useSettings } from "../services/settings";
import { useStore, wish } from "../services/store";
import { AlbumTile } from "./AlbumTile";
import { Icons } from "./icons";
import { NearestNote } from "./NearestNote";
import { go } from "./route";
import { SearchBox } from "./SearchBox";
import { ALBUM_SORT_NAMES, SortBox } from "./SortBox";

/** The albums wished for, or the ones of them that have been `ordered`: by artist from A to Z, as a record shop's shelves are, until another order is chosen. */
export function WishList({ ordered = false }: { ordered?: boolean }) {
  const lib = useStore((s) => s.lib);
  const wishSort = useSettings((s) => s.wishSort);
  const [typed, setTyped] = useState("");
  const all = useMemo(
    () =>
      sortAlbums(
        lib,
        wishes(lib).filter((a) => !!a.ordered === ordered),
        wishSort,
      ),
    [lib, wishSort, ordered],
  );
  const found = useMemo(() => search(lib, all, typed), [lib, all, typed]);
  const shown = all.filter((a) => found.albums.has(a.id));
  const name = ordered ? "Search what you've ordered" : "Search your wish list";

  if (!all.length)
    return ordered ? (
      <div className="empty small">
        <Icons.Parcel size={64} />
        <h2>Nothing on order</h2>
        <p>Tick Ordered under an album on your wish list, and it waits here until it arrives. Then tick the box on its cover to put it in your library.</p>
        <button className="primary" onClick={() => go("wishes")}>
          Wish list
        </button>
      </div>
    ) : (
      <div className="empty small">
        <Icons.Heart size={64} />
        <h2>Nothing on your wish list</h2>
        <p>Tap the heart on any album you'd like, and it's listed here for the record shop. You can wish for albums by artists you don't have yet, too.</p>
        <button className="primary" onClick={() => go("find")}>
          Find an artist
        </button>
      </div>
    );
  return (
    <>
      <div className="searchbar">
        <SearchBox name={name} placeholder={name} value={typed} onChange={setTyped} />
        <div className="arrange">
          <SortBox value={wishSort} names={ALBUM_SORT_NAMES} onChange={(by) => setShown({ wishSort: by })} />
        </div>
      </div>
      <div className="count-row">
        <p className="count">{typed.trim() ? `${shown.length} of ${all.length}` : `${all.length} ${all.length === 1 ? "album" : "albums"} ${ordered ? "on the way" : "to look out for"}`}</p>
        {!ordered && (
          <button onClick={() => go("find")}>
            <Icons.Search size={18} /> Find an artist
          </button>
        )}
      </div>
      {found.near && <NearestNote />}
      <div className="grid">
        {shown.map((a) => (
          <AlbumTile key={a.id} album={a} wished onAway={() => wish(a.id, false)} />
        ))}
      </div>
    </>
  );
}
