import type { ReactNode } from "react";

import { dayOf, isUpcoming, longDate, yearOf } from "../model/dates";
import type { Album } from "../model/types";
import { artistIn, order, tick, toast, useStore, wish } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { openAlbum } from "./route";
import { ShopLinks } from "./ShopLinks";
import { useSwipeAway } from "./useSwipeAway";

/** One album in a grid: in colour when owned, greyed out when not, with a box to tick. On the wish list (`wished`) it's in colour, with the shops and a box for having ordered it under it; so it is with a `foot` of its own. `onAway` = what a swipe to the left does. */
export function AlbumTile({ album, showArtist = true, box = true, list = false, wished = false, why, foot, onAway }: { album: Album; showArtist?: boolean; box?: boolean; list?: boolean; wished?: boolean; why?: string; foot?: ReactNode; onAway?: () => void }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  const swipe = useSwipeAway(onAway);
  const soon = isUpcoming(album.date, Date.now());
  const year = yearOf(album.date);
  const sub = soon ? `Out ${longDate(album.date)}` : !showArtist ? year || "Year unknown" : list && year ? `${artist}, ${year}` : artist;
  return (
    <div className={`tile ${wished || foot ? "wished" : album.owned ? "" : "missing"}`} {...swipe.on}>
      {swipe.trail}
      <button className="tile-open" data-album={album.id} onClick={() => openAlbum(album.id)} aria-label={`${album.title} by ${artist}`}>
        <Cover album={album} />
        <span className="tile-text">
          <span className="tile-title">{album.title}</span>
          <span className="tile-sub">{sub}</span>
          {why && <span className="tile-why">{why}</span>}
        </span>
      </button>
      {box && !album.owned && !(wished && album.ordered) && <WishButton album={album} />}
      {box && (
        <button
          className="tick"
          role="checkbox"
          aria-checked={album.owned}
          aria-label={`I have ${album.title}`}
          onClick={() => {
            tick(album.id, !album.owned);
            toast(album.owned ? `${album.title} is no longer marked as yours.` : `${album.title} is in your library.`);
          }}
        >
          <span>{album.owned && <Icons.Tick size={18} />}</span>
        </button>
      )}
      {foot}
      {wished && (
        <div className="wish-foot">
          <label className="ordered">
            <input type="checkbox" checked={!!album.ordered} onChange={(e) => order(album.id, e.target.checked)} aria-label={`I've ordered ${album.title}`} />
            <span>Ordered</span>
          </label>
          <div className="shop-links">{album.ordered ? <span className="ordered-on">{dayOf(album.ordered)}</span> : <ShopLinks album={album} />}</div>
        </div>
      )}
    </div>
  );
}

/** The heart that puts an album on the wish list. One that's been ordered has left that list, so it shows a parcel instead, with nothing to tap. */
export function WishButton({ album }: { album: Pick<Album, "id" | "title" | "wanted" | "ordered"> }) {
  if (album.ordered)
    return (
      <span className="heart parcel" role="img" aria-label={`${album.title} is ordered`}>
        <span>
          <Icons.Parcel size={18} />
        </span>
      </span>
    );
  return (
    <button className="heart" aria-pressed={!!album.wanted} aria-label={`Wish for ${album.title}`} onClick={() => wish(album.id, !album.wanted)}>
      <span>
        <Icons.Heart size={18} />
      </span>
    </button>
  );
}
