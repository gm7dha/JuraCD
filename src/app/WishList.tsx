import { useMemo, useState } from "react";

import { isUpcoming, longDate, yearOf } from "../model/dates";
import { search, sortAlbums, wishes } from "../model/library";
import { setShown, useSettings } from "../services/settings";
import { tick, toast, useStore } from "../services/store";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { WishButton } from "./AlbumTile";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { NearestNote } from "./NearestNote";
import { go, openAlbum } from "./route";
import { ShopLinks } from "./ShopLinks";
import { ALBUM_SORT_NAMES, SortBox } from "./SortBox";

/** The albums wished for: by artist from A to Z, as a record shop's shelves are, until another order is chosen. */
export function WishList() {
  const lib = useStore((s) => s.lib);
  const wishSort = useSettings((s) => s.wishSort);
  const [typed, setTyped] = useState("");
  const all = useMemo(() => sortAlbums(lib, wishes(lib), wishSort), [lib, wishSort]);
  const found = useMemo(() => search(lib, all, typed), [lib, all, typed]);
  const shown = all.filter((a) => found.albums.has(a.id));

  return (
    <>
      <AlbumsSwitch />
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
          <label className="search">
            <Icons.Search size={20} />
            <input type="search" placeholder="Search your wish list" aria-label="Search your wish list" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
          <div className="arrange">
            <SortBox value={wishSort} names={ALBUM_SORT_NAMES} onChange={(by) => setShown({ wishSort: by })} />
          </div>
        </div>
      )}
      {all.length > 0 && (
        <div className="count-row">
          <p className="count">{typed.trim() ? `${shown.length} of ${all.length}` : `${all.length} ${all.length === 1 ? "album" : "albums"} to look out for`}</p>
          <button onClick={() => go("find")}>
            <Icons.Search size={18} /> Find an artist
          </button>
        </div>
      )}
      {found.near && <NearestNote />}
      <ul className="news">
        {shown.map((a) => (
          <li key={a.id}>
            <button className="news-open" onClick={() => openAlbum(a.id)}>
              <Cover album={a} />
              <span>
                <strong>{a.title}</strong>
                <span>{lib.artists[a.artist]?.name}</span>
                <span>{isUpcoming(a.date, Date.now()) ? `Out ${longDate(a.date)}` : yearOf(a.date)}</span>
              </span>
            </button>
            <span className="news-actions">
              <ShopLinks album={a} />
              <button
                onClick={() => {
                  tick(a.id, true);
                  toast(`${a.title} is in your library.`);
                }}
              >
                I have it
              </button>
              <WishButton album={a} />
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}
