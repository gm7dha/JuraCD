/** Finding an album on Apple Music. */
import { plain } from "./text";

const nameOf = (artist: string, title: string) => [artist, title].filter(Boolean).join(" ");

/** Apple Music's own search page, for when the album itself hasn't been found. */
export const listenSearch = (artist: string, title: string): string => `https://music.apple.com/gb/search?${new URLSearchParams({ term: nameOf(artist, title) })}`;

/** The question for Apple's free catalogue search. */
export const listenQuestion = (artist: string, title: string): string =>
  `https://itunes.apple.com/search?${new URLSearchParams({ term: nameOf(artist, title), country: "GB", media: "music", entity: "album", limit: "25" })}`;

export interface AppleAlbum {
  collectionName?: string;
  artistName?: string;
  collectionViewUrl?: string;
}

/** A title without what a shop adds: "(Deluxe Edition)", "[2011 Remaster]", "- EP". */
const bare = (title: string) => plain(title.replace(/\s*[([][^)\]]*(edition|version|remaster|deluxe|expanded|anniversary|bonus|mono|stereo)[^)\]]*[)\]]/gi, "").replace(/\s+-\s+(EP|Single)$/i, ""));

/** The address of this very album among Apple's answers, the plainest edition first. Undefined when it isn't there. */
export function albumOnApple(answers: AppleAlbum[], artist: string, title: string): string | undefined {
  const by = plain(artist);
  const theirs = (a: AppleAlbum) => {
    const name = plain(a.artistName ?? "");
    return !!by && (name === by || ` ${name} `.includes(` ${by} `));
  };
  const same = answers.filter((a) => a.collectionViewUrl?.startsWith("https://music.apple.com/") && theirs(a));
  const wanted = plain(title);
  const found = same.find((a) => plain(a.collectionName ?? "") === wanted) ?? same.find((a) => bare(a.collectionName ?? "") === bare(title));
  return wanted ? found?.collectionViewUrl : undefined;
}
