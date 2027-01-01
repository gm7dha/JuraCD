import { hasDiscography, type ArtistRow } from "../model/library";
import { ArtistPhoto } from "./Cover";
import { go } from "./route";

/** One artist, in a grid or a list. */
export function ArtistTile({ row: { artist, owned, wanted, ordered, studio, studioOwned }, list }: { row: ArtistRow; list: boolean }) {
  const progress = list && owned.length > 0 && hasDiscography(artist.id) && studio > 0;
  return (
    <div className="tile">
      <button className="tile-open" onClick={() => go("artist", artist.id)}>
        <ArtistPhoto artist={artist} album={owned[0]} />
        <span className="tile-text">
          <span className="tile-title">{artist.name}</span>
          <span className="tile-sub">
            {owned.length > 0 || !(wanted || ordered) ? `${owned.length} ${owned.length === 1 ? "CD" : "CDs"}` : wanted ? `${wanted} on your wish list` : `${ordered} ordered`}
            {progress && `, ${studioOwned} of ${studio} studio albums`}
          </span>
          {progress && (
            <span className="bar" aria-hidden="true">
              <span style={{ width: `${(100 * studioOwned) / studio}%` }} />
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
