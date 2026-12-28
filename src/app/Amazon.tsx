import { amazonListing, amazonSearch, type Buying } from "../model/amazon";
import type { Album } from "../model/types";
import { setShown, useSettings } from "../services/settings";
import { artistIn, useStore } from "../services/store";

/** New or Used, for every Amazon link. */
export function BuyingSwitch() {
  const buying = useSettings((s) => s.buying);
  const choice = (value: Buying, name: string) => (
    <button aria-pressed={buying === value} onClick={() => setShown({ buying: value })}>
      {name}
    </button>
  );
  return (
    <div className="switch" role="group" aria-label="On Amazon, look for">
      {choice("new", "New")}
      {choice("used", "Used, very good")}
    </div>
  );
}

function useLinks(album: Album) {
  const buying = useSettings((s) => s.buying);
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  const search = amazonSearch(artist, album.title, buying);
  const asin = album.details?.asin;
  return { buying, search, listing: asin ? amazonListing(asin, buying) : undefined };
}

/** For a row of the wish list: its page on Amazon, or a search when that isn't known. */
export function AmazonLink({ album }: { album: Album }) {
  const { listing, search } = useLinks(album);
  return (
    <a className="button" href={listing ?? search} target="_blank" rel="noreferrer" aria-label={`${album.title} on Amazon`}>
      Amazon
    </a>
  );
}

/** For an album's own page. */
export function AmazonBox({ album }: { album: Album }) {
  const { buying, listing, search } = useLinks(album);
  return (
    <div className="amazon">
      <BuyingSwitch />
      {listing && (
        <a className="button" href={listing} target="_blank" rel="noreferrer">
          See it on Amazon UK
        </a>
      )}
      <a className={listing ? "link" : "button"} href={search} target="_blank" rel="noreferrer">
        {listing ? "Search Amazon for other editions" : "Search Amazon UK"}
      </a>
      {buying === "used" && !listing && <p className="count">A search shows used copies in any condition, so look for “Used – Very Good”.</p>}
    </div>
  );
}
