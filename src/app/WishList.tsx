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

/** The albums wished for: by artist from A to Z, as a record shop's shelves are, until another order is chosen. */
export function WishList() {
  const lib = useStore((s) => s.lib);
  const wishSort = useSettings((s) => s.wishSort);
  const [typed, setTyped] = useState("");
  const all = useMemo(() => sortAlbums(lib, wishes(lib), wishSort), [lib, wishSort]);
  const found = useMemo(() => search(lib, all, typed), [lib, all, typed]);
  const shown = all.filter((a) => found.albums.has(a.id));
  const ordered = all.filter((a) => a.ordered).length;

  return (
    <>
      {!all.length && (
        <div className="empty small">
          <Icons.Heart size={64} />
          <h2>Nothing on your wish list yet</h2>
          <p>Tap the heart on any album you'd like, and it's listed here for the record shop. You can wish for albums by artists you don't have yet, too.</p>
          <button className="primary" onClick={() => go("find")}>
            Find an artist
          </button>
        </div>
      )}
      {all.length > 0 && (
        <div className="searchbar">
          <SearchBox name="Search your wish list" placeholder="Search your wish list" value={typed} onChange={setTyped} />
          <div className="arrange">
            <SortBox value={wishSort} names={ALBUM_SORT_NAMES} onChange={(by) => setShown({ wishSort: by })} />
          </div>
        </div>
      )}
      {all.length > 0 && (
        <div className="count-row">
          <p className="count">{typed.trim() ? `${shown.length} of ${all.length}` : `${all.length} ${all.length === 1 ? "album" : "albums"} to look out for${ordered ? `, ${ordered} ordered` : ""}`}</p>
          <button onClick={() => go("find")}>
            <Icons.Search size={18} /> Find an artist
          </button>
        </div>
      )}
      {found.near && <NearestNote />}
      <div className="grid">
        {shown.map((a) => (
          <AlbumTile key={a.id} album={a} wished onAway={() => wish(a.id, false)} />
        ))}
      </div>
    </>
  );
}
