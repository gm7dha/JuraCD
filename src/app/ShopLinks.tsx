import { SHOPS, shopSearch } from "../model/shops";
import type { Album } from "../model/types";
import { artistIn, useStore } from "../services/store";
import { ShopLogo } from "./ShopLogo";

/** Links that look for an album in each shop, by its logo. */
export function ShopLinks({ album }: { album: Album }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  return SHOPS.map((shop) => (
    <a key={shop} className="shop-link" href={shopSearch(shop, artist, album.title)} target="_blank" rel="noreferrer" aria-label={`Look for ${album.title} on ${shop}`}>
      <ShopLogo shop={shop} />
    </a>
  ));
}
