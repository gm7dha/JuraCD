import { SHOPS, shopSearch } from "../model/shops";
import type { Album } from "../model/types";
import { artistIn, useStore } from "../services/store";
import { ShopLogo } from "./ShopLogo";

/** Links that look for an album in each shop: buttons with their names, or just their logos. */
export function ShopLinks({ album, logos = false }: { album: Album; logos?: boolean }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  return SHOPS.map((shop) => (
    <a key={shop} className={logos ? "shop-link" : "button"} href={shopSearch(shop, artist, album.title)} target="_blank" rel="noreferrer" aria-label={`Look for ${album.title} on ${shop}`}>
      {logos ? <ShopLogo shop={shop} /> : shop}
    </a>
  ));
}
