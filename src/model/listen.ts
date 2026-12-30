/** Finding an album on Apple Music. */
import { plain } from "./text";

const nameOf = (artist: string, title: string) => [artist, title].filter(Boolean).join(" ");

/** Apple Music's own search page. An iPhone hands it to the Music app, which only opens where it was left, so it's never passed off as the album. */
export const listenSearch = (artist: string, title: string): string => `https://music.apple.com/gb/search?${new URLSearchParams({ term: nameOf(artist, title) })}`;

/** The question for Apple's free catalogue search; with no title, for everything by the artist. Without "media": asked for music by an iPhone, Apple sends the answer to its app instead. */
export const listenQuestion = (artist: string, title: string): string =>
  `https://itunes.apple.com/search?${new URLSearchParams({ term: nameOf(artist, title), country: "GB", entity: "album", limit: title ? "25" : "200" })}`;

export interface AppleAlbum {
  collectionName?: string;
  artistName?: string;
  collectionViewUrl?: string;
}

/** A title without what a shop adds: "(Deluxe Edition)", "[2011 Remaster]", "- EP". */
const bare = (title: string) => plain(title.replace(/\s*[([][^)\]]*(edition|version|remaster|deluxe|expanded|anniversary|bonus|mono|stereo)[^)\]]*[)\]]/gi, "").replace(/\s+-\s+(EP|Single)$/i, ""));

/** The address of this very album among Apple's answers, the plainest edition first. Undefined when it isn't there; a single out ahead of its album isn't the album. */
export function albumOnApple(answers: AppleAlbum[], artist: string, title: string, single = false): string | undefined {
  const by = plain(artist);
  const theirs = (a: AppleAlbum) => {
    const name = plain(a.artistName ?? "");
    return !!by && (name === by || ` ${name} `.includes(` ${by} `));
  };
  const same = answers.filter((a) => a.collectionViewUrl?.startsWith("https://music.apple.com/") && theirs(a) && (single || !/\s-\s+Single$/i.test(a.collectionName ?? "")));
  const wanted = plain(title);
  const found = same.find((a) => plain(a.collectionName ?? "") === wanted) ?? same.find((a) => bare(a.collectionName ?? "") === bare(title));
  return wanted ? found?.collectionViewUrl : undefined;
}

/** An edition as MusicBrainz lists it, with the addresses it knows. */
export interface LinkedEdition {
  title?: string;
  disambiguation?: string;
  relations?: { ended?: boolean; url?: { resource?: string } }[];
}

/** The album on Apple Music from the addresses MusicBrainz has for its editions: a British one first, then the plainest edition. */
export function appleAmong(editions: LinkedEdition[], title: string): string | undefined {
  const wanted = plain(title);
  let best: { score: number; url: string } | undefined;
  for (const e of editions)
    for (const r of e.relations ?? []) {
      // Old ones are at itunes.apple.com, with "id" before the number; the number is the same.
      const m = /^https?:\/\/(?:itunes|music|geo\.music)\.apple\.com\/(?:([a-z]{2})\/)?album\/(?:[^/?#]+\/)?(?:id)?(\d+)/.exec(r.url?.resource ?? "");
      if (!m || r.ended) continue;
      const score = (m[1] === "gb" ? 4 : 0) + (e.disambiguation ? 0 : 2) + (plain(e.title ?? "") === wanted ? 1 : 0);
      if (!best || score > best.score) best = { score, url: `https://music.apple.com/gb/album/${m[2]}` };
    }
  return best?.url;
}
