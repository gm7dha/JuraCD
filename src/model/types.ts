/** What sort of record an album is, worked out from MusicBrainz's types. */
export type Kind = "studio" | "ep" | "live" | "compilation" | "single" | "other";

export interface Person {
  name: string;
  /** "guitar", "vocals"…; empty when the catalogue doesn't say. */
  plays: string[];
}
export interface Crew {
  /** "Producer", "Mixer"… */
  job: string;
  names: string[];
}
export interface Track {
  title: string;
  seconds?: number;
  /** Which disc, when there's more than one. */
  disc?: number;
}
/** Who's on a CD, who made it, and its songs. */
export interface AlbumDetails {
  labels: string[];
  /** The label's own number for it, printed on the spine. */
  number?: string;
  genres: string[];
  members: Person[];
  guests: Person[];
  crew: Crew[];
  tracks: Track[];
}

/**
 * Every record has two halves that sync separately: the catalogue's facts
 * (stamped `facts`) and what the person did (stamped `changed`; 0 = nothing yet).
 */
export interface Artist {
  /** MusicBrainz id, or "own-…" for one typed in by hand. */
  id: string;
  name: string;
  /** Name for sorting: "Beatles, The". */
  sort: string;
  facts: number;
  changed: number;
  removed?: boolean;
  /** When new releases were last looked for. */
  checked?: number;
  /** When the whole list of albums was last fetched. */
  full?: number;

  /** The photo found for them, as a file name on Wikimedia Commons, and when it was looked for: a third part that syncs on its own. */
  picture?: string;
  pictured?: number;
  /** The person's choice instead: another file on Commons, an album's cover ("album:<id>"), or a photo of their own (the number says which). */
  picked?: string;
  photo?: number;
}

/** How a CD got on against another. "pass" = couldn't choose. */
export type Outcome = "won" | "lost" | "pass" | "undone";

export interface Album {
  /** MusicBrainz release-group id, or "own-…" for one typed in by hand. */
  id: string;
  artist: string;
  title: string;
  /** "1995-10-02", "1995-10", "1995" or "" (unknown). */
  date: string;
  kind: Kind;
  facts: number;
  /** Set when it turned up as a new release: this is what makes an alert. */
  foundAt?: number;

  /** Missing until fetched, or when the catalogue has none. */
  details?: AlbumDetails;
  /** When the details were fetched, and for which edition: a third part that syncs on its own. */
  detailed?: number;
  detailsOf?: string;

  changed: number;
  owned: boolean;
  ownedAt?: number;
  /** On the wish list, since this time. Never set on an album that's owned. */
  wanted?: number;
  /** Ordered from a shop and on its way, since this time. Only ever set on one that's wished for. */
  ordered?: number;
  /** MusicBrainz's id of the exact edition, known when its barcode was photographed. */
  release?: string;
  notes?: string;
  /** Where it was bought, what it cost and the state it's in, in the person's own words. */
  bought?: string;
  price?: string;
  condition?: string;
  /** The alert was dismissed while the album was still to come, or once it was out. */
  seen?: "soon" | "out";
  /** Uses the person's own photo as the cover; the number says which photo. */
  photo?: number;
  /** Uses another edition's cover: MusicBrainz's id of that edition. */
  cover?: string;

  /** Head to head against albums whose ids come after this one's, and when each was picked. Each pair syncs on its own. */
  duels?: Record<string, [number, Outcome]>;
}

export interface Library {
  artists: Record<string, Artist>;
  albums: Record<string, Album>;
}

/** An album as found in the catalogue, not necessarily in the library. */
export interface FoundAlbum {
  id: string;
  title: string;
  date: string;
  kind: Kind;
  artistId: string;
  artistName: string;
  artistSort: string;
  /** The exact edition, when it was found by its barcode. */
  release?: string;
}

/** An artist as found in the catalogue. */
export interface FoundArtist {
  id: string;
  name: string;
  sort: string;
  /** What tells them from others of the same name: "English rock band", or where they're from. */
  about?: string;
}
