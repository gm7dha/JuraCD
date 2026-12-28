/** Searches of UK shops for an album's CD. The app only makes the address. */
export type Shop = "Amazon" | "eBay";

const SEARCH: Record<Shop, (words: string) => string> = {
  Amazon: (k) => `https://www.amazon.co.uk/s?${new URLSearchParams({ k })}`,
  eBay: (_nkw) => `https://www.ebay.co.uk/sch/i.html?${new URLSearchParams({ _nkw })}`,
};
export const SHOPS = Object.keys(SEARCH) as Shop[];

export const shopSearch = (shop: Shop, artist: string, title: string): string => SEARCH[shop]([artist, title, "CD"].filter(Boolean).join(" "));
