import { isUpcoming, longDate, yearOf } from "../model/dates";
import type { Album } from "../model/types";
import { artistIn, tick, toast, useStore, wish } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { openAlbum } from "./route";
import { ShopLinks } from "./ShopLinks";

/** One album in a grid: in colour when owned, greyed out when not, with a box to tick. On the wish list (`wished`) it's in colour, with the shops under it. */
export function AlbumTile({ album, showArtist = true, box = true, list = false, wished = false, why }: { album: Album; showArtist?: boolean; box?: boolean; list?: boolean; wished?: boolean; why?: string }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  const soon = isUpcoming(album.date, Date.now());
  const year = yearOf(album.date);
  const sub = soon ? `Out ${longDate(album.date)}` : !showArtist ? year || "Year unknown" : list && year ? `${artist}, ${year}` : artist;
  return (
    <div className={`tile ${wished ? "wished" : album.owned ? "" : "missing"}`}>
      <button className="tile-open" data-album={album.id} onClick={() => openAlbum(album.id)} aria-label={`${album.title} by ${artist}`}>
        <Cover album={album} />
        <span className="tile-text">
          <span className="tile-title">{album.title}</span>
          <span className="tile-sub">{sub}</span>
          {why && <span className="tile-why">{why}</span>}
        </span>
      </button>
      {box && !album.owned && <WishButton album={album} />}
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
      {wished && (
        <div className="shop-links">
          <ShopLinks album={album} logos />
        </div>
      )}
    </div>
  );
}

/** The heart that puts an album on the wish list. */
export function WishButton({ album }: { album: Pick<Album, "id" | "title" | "wanted"> }) {
  return (
    <button className="heart" aria-pressed={!!album.wanted} aria-label={`Wish for ${album.title}`} onClick={() => wish(album.id, !album.wanted)}>
      <span>
        <Icons.Heart size={18} />
      </span>
    </button>
  );
}
