/** What sort of record an album is, worked out from MusicBrainz's types. */
export type Kind = "studio" | "ep" | "live" | "compilation" | "single" | "other";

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
}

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

  changed: number;
  owned: boolean;
  ownedAt?: number;
  notes?: string;
  /** The alert was dismissed while the album was still to come, or once it was out. */
  seen?: "soon" | "out";
  /** Uses the person's own photo as the cover; the number says which photo. */
  photo?: number;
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
}
