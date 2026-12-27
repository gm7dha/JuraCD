import { isUpcoming, longDate, yearOf } from "../model/dates";
import type { Album } from "../model/types";
import { tick, toast, useStore } from "../services/store";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { openAlbum } from "./route";

/** One album in a grid: in colour when owned, greyed out when not, with a box to tick. */
export function AlbumTile({ album, showArtist = true, box = true, why }: { album: Album; showArtist?: boolean; box?: boolean; why?: string }) {
  const artist = useStore((s) => s.lib.artists[album.artist]?.name ?? "");
  const soon = isUpcoming(album.date, Date.now());
  return (
    <div className={`tile ${album.owned ? "" : "missing"}`}>
      <button className="tile-open" onClick={() => openAlbum(album.id)} aria-label={`${album.title} by ${artist}`}>
        <Cover album={album} />
        <span className="tile-title">{album.title}</span>
        <span className="tile-sub">{soon ? `Out ${longDate(album.date)}` : showArtist ? artist : yearOf(album.date) || "Year unknown"}</span>
        {why && <span className="tile-why">{why}</span>}
      </button>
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
    </div>
  );
}
