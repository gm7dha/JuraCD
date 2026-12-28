/**
 * What the catalogue knows about a CD beyond its title: who plays on it, who
 * made it, its label, genre and tracks. Read out of MusicBrainz's answers, and
 * searched. All pure.
 */
import { plain, words } from "./text";
import type { AlbumDetails, Crew, Person, Track } from "./types";

// ---------------------------------------------------------------- MusicBrainz's answers

export interface Relation {
  type: string;
  attributes?: string[];
  artist?: { id: string; name: string };
  work?: { title?: string; relations?: Relation[] };
  begin?: string | null;
  end?: string | null;
  ended?: boolean;
  /** "backward" = this artist belongs to the one asked about. */
  direction?: string;
}
interface Genre {
  name: string;
  count?: number;
}
export interface Release {
  id: string;
  date?: string;
  country?: string | null;
  asin?: string | null;
  media?: { format?: string | null; tracks?: { title: string; length?: number | null; recording?: { relations?: Relation[] } }[] }[];
  "label-info"?: { "catalog-number"?: string | null; label?: { name: string } | null }[];
  relations?: Relation[];
  genres?: Genre[];
  "release-group"?: { "first-release-date"?: string; genres?: Genre[] };
}
export interface ArtistAnswer {
  id: string;
  name: string;
  relations?: Relation[];
  genres?: Genre[];
}

/** Which edition to describe: an official CD sold in Britain if there is one, and the earliest. */
export function pickRelease(releases: Release[]): Release | undefined {
  const score = (r: Release) =>
    (r.media?.length && r.media.every((m) => /CD/.test(m.format ?? "")) ? 0 : 10) + (r.country === "GB" ? 0 : r.country === "XE" || r.country === "XW" ? 1 : 2);
  return [...releases].sort((a, b) => score(a) - score(b) || (a.date || "9999").localeCompare(b.date || "9999") || a.id.localeCompare(b.id))[0];
}

/** The jobs worth listing, in the order they're shown, and MusicBrainz's names for them. */
const JOBS: [string, string[]][] = [
  ["Producer", ["producer"]],
  ["Mixer", ["mix", "mix-DJ"]],
  ["Songwriter", ["composer", "lyricist", "writer", "librettist"]],
  ["Engineer", ["engineer", "recording", "sound", "audio"]],
  ["Mastering", ["mastering"]],
  ["Arranger", ["arranger", "instrument arranger", "vocal arranger", "orchestrator"]],
  ["Programming", ["programming"]],
  ["Remixer", ["remixer"]],
  ["Artwork", ["design/illustration", "graphic design", "illustration", "art direction", "design", "artwork"]],
  ["Photography", ["photography"]],
];
const PLAYING = new Set(["instrument", "vocal", "performer", "performing orchestra", "conductor", "chorus master", "concertmaster"]);
/** Words about how somebody took part, rather than what they played. */
const HOW = new Set(["guest", "solo", "additional", "minor", "original", "eponymous", "founder", "assistant", "associate", "co", "executive"]);

const upper = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const unique = <T>(list: T[]) => [...new Set(list)];

/** "drums (drum set)" is just drums to everyone else. */
const instruments = (r: Relation) => (r.attributes ?? []).filter((a) => !HOW.has(a)).map((a) => a.replace(/ \(.*\)$/, ""));

function played(r: Relation): string[] {
  const what = instruments(r);
  if (what.length) return what;
  if (r.type === "vocal") return ["vocals"];
  if (r.type === "performing orchestra") return ["orchestra"];
  return r.type === "instrument" || r.type === "performer" ? [] : [r.type];
}

/** In the band when the album came out. With no dates to go on, everyone listed as a member counts. */
function inBand(r: Relation, year: string): boolean {
  if (!year) return true;
  if (r.begin && r.begin.slice(0, 4) > year) return false;
  return !(r.end && r.end.slice(0, 4) < year);
}

export function readDetails(release: Release | undefined, artist: ArtistAnswer | undefined, albumDate: string): AlbumDetails {
  const tracks: Track[] = [];
  const all: Relation[] = [...(release?.relations ?? [])];
  const discs = release?.media ?? [];
  discs.forEach((disc, i) => {
    for (const t of disc.tracks ?? []) {
      tracks.push({ title: t.title, ...(t.length ? { seconds: Math.round(t.length / 1000) } : {}), ...(discs.length > 1 ? { disc: i + 1 } : {}) });
      for (const r of t.recording?.relations ?? []) {
        all.push(r);
        all.push(...(r.work?.relations ?? []));
      }
    }
  });

  const crew: Crew[] = [];
  for (const [job, types] of JOBS) {
    const names = unique(all.filter((r) => r.artist && types.includes(r.type) && !r.attributes?.includes("executive") && !r.attributes?.includes("assistant")).map((r) => r.artist!.name));
    if (names.length) crew.push({ job, names });
  }

  /** What each person plays, by their id. */
  const players = new Map<string, Person>();
  const playing = (list: Relation[]) => {
    for (const r of list) {
      if (!r.artist) continue;
      const p = players.get(r.artist.id) ?? { name: r.artist.name, plays: [] };
      p.plays = unique([...p.plays, ...played(r)]);
      players.set(r.artist.id, p);
    }
  };
  playing(all.filter((r) => PLAYING.has(r.type)));

  const members: Person[] = [];
  const year = (albumDate || release?.["release-group"]?.["first-release-date"] || "").slice(0, 4);
  // On a person's own page the same link means a band they're in, pointing the other way.
  const stints = (artist?.relations ?? []).filter((r) => r.type === "member of band" && r.artist && r.direction !== "forward");
  for (const id of unique(stints.map((r) => r.artist!.id))) {
    const theirs = stints.filter((r) => r.artist!.id === id);
    const onIt = players.get(id);
    const then = theirs.filter((r) => inBand(r, year));
    // Left at a time nobody has written down: only a member here if they're heard on it.
    if (!onIt && !then.some((r) => !r.ended || r.end)) continue;
    if (!then.length) continue;
    const usual = unique(then.flatMap(instruments));
    members.push({ name: theirs[0]!.artist!.name, plays: onIt?.plays.length ? onIt.plays : usual });
    players.delete(id);
  }

  const labels = (release?.["label-info"] ?? []).filter((l) => l.label && l.label.name !== "[no label]");
  const genres = [release?.["release-group"]?.genres, release?.genres, artist?.genres].find((g) => g?.length) ?? [];
  const number = labels.map((l) => l["catalog-number"]).find((n) => n && n !== "[none]");
  return tidyDetails({
    labels: unique(labels.map((l) => l.label!.name)),
    ...(number ? { number } : {}),
    genres: [...genres]
      .sort((a, b) => (b.count ?? 0) - (a.count ?? 0) || a.name.localeCompare(b.name))
      .slice(0, 4)
      .map((g) => upper(g.name)),
    members,
    guests: [...players].filter(([id]) => id !== artist?.id).map(([, p]) => p),
    crew,
    tracks,
  });
}

// ---------------------------------------------------------------- reading a saved copy

const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const named = (v: unknown): Person[] => list(v).flatMap((p) => (typeof p.name === "string" ? [{ name: p.name, plays: texts(p.plays) }] : []));

/** Details with everything in a fixed order, so the same details are always the same text; anything odd is dropped. */
export function tidyDetails(v: unknown): AlbumDetails {
  const d = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return {
    labels: texts(d.labels),
    ...(typeof d.number === "string" ? { number: d.number } : {}),
    ...(typeof d.asin === "string" ? { asin: d.asin } : {}),
    genres: texts(d.genres),
    members: named(d.members),
    guests: named(d.guests),
    crew: list(d.crew).flatMap((c) => (typeof c.job === "string" ? [{ job: c.job, names: texts(c.names) }] : [])),
    tracks: list(d.tracks).flatMap((t) =>
      typeof t.title === "string"
        ? [{ title: t.title, ...(typeof t.seconds === "number" ? { seconds: t.seconds } : {}), ...(typeof t.disc === "number" ? { disc: t.disc } : {}) }]
        : [],
    ),
  };
}

export const isEmpty = (d: AlbumDetails): boolean => !d.labels.length && !d.genres.length && !d.members.length && !d.guests.length && !d.crew.length && !d.tracks.length;

/** "4:05" */
export const trackTime = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

// ---------------------------------------------------------------- searching

interface Line {
  words: string[];
  /** How the match is explained: "Song: This Is a Low". */
  says: string;
}
const remembered = new WeakMap<AlbumDetails, Line[]>();

function linesOf(d: AlbumDetails): Line[] {
  const known = remembered.get(d);
  if (known) return known;
  const line = (what: string, text: string): Line => ({ words: words(text), says: `${what}: ${text}` });
  // The job's own name can be typed too, as in "producer street".
  const person = (what: string, p: Person): Line => ({ words: words(`${p.name} ${p.plays.join(" ")}`), says: `${p.plays.length ? upper(p.plays.join(", ")) : what}: ${p.name}` });
  const lines = [
    ...d.tracks.map((t) => line("Song", t.title)),
    ...d.members.map((p) => person("Member", p)),
    ...d.guests.map((p) => person("Guest", p)),
    ...d.crew.flatMap((c) => c.names.map((n) => ({ words: words(`${n} ${c.job}`), says: `${c.job}: ${n}` }))),
    ...d.labels.map((l) => ({ words: words(`${l} label`), says: `Label: ${l}` })),
    ...d.genres.map((g) => ({ words: words(`${g} genre`), says: `Genre: ${g}` })),
    ...(d.number ? [{ words: [...words(d.number), plain(d.number).replace(/ /g, "")], says: `Catalogue number: ${d.number}` }] : []),
  ];
  remembered.set(d, lines);
  return lines;
}

/**
 * The song, person, label or genre that has all these words (starts of words
 * will do). One line must have them all, or a few words would match nearly
 * every CD with a long track list.
 */
export const findInDetails = (d: AlbumDetails, wanted: string[]): string | undefined =>
  linesOf(d).find((l) => wanted.every((w) => l.words.some((h) => h.startsWith(w))))?.says;
