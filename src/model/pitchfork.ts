/**
 * Albums recommended in Pitchfork's emails: reading them out of pasted words,
 * and the list they're kept in, which is separate from the library.
 */
import { alike, plain, words } from "./text";
import type { FoundAlbum } from "./types";

/** One recommendation, as it was written. */
export interface Tip {
  artist: string;
  title: string;
  /** The heading it was under, such as "Electronic / experimental". */
  genre?: string;
}

/** A recommendation that's been kept. What the person did and what the catalogue said sync separately. */
export interface Pick extends Tip {
  added: number;
  /** Where it came in the email, for keeping that order. */
  place: number;
  changed: number;
  gone?: boolean;

  album?: FoundAlbum;
  /** When it was last looked for in the catalogue. */
  looked?: number;
}
export type Picks = Record<string, Pick>;

// ---------------------------------------------------------------- reading a list

const BULLET = /^\s*(?:[-*+•·●▪◦‣⁃–—]|\d{1,3}[.)])\s+/;
const DASH = /\s+[-–—]+\s+/;
const QUOTES = /^["“”‘'’]+|["“”‘'’,;]+$/g;
/** What stands before a colon in an email that isn't an artist. */
const NOT_ARTIST =
  /^(from|to|cc|bcc|subject|date|sent|reply-to|https?|genre|label|released?|by|reviewed by|listen|buy|stream|read|read more|more|photos?|images?|score|rating|note|contact|unsubscribe|follow us|copyright)$|\b(albums?|songs?|tracks?|reviews?|newsletter|this week|listen to|best new|pitchfork)\b/i;

const tidy = (s: string) => s.replace(/&amp;/g, "&").replace(/[*_`]{1,3}(?=\S)|(?<=\S)[*_`]{1,3}/g, "").replace(/\s+/g, " ").trim();
const bare = (s: string) => {
  const t = s.trim();
  // A quote mark at one end only belongs to the name.
  return /^["“‘']/.test(t) && /["”’'],?$/.test(t) ? t.replace(QUOTES, "").trim() : t.replace(/[,;]$/, "").trim();
};
const named = (s: string, most: number) => s.length > 0 && s.length <= most && /[\p{L}\p{N}]/u.test(s);

function tipIn(line: string, bullet: boolean): Tip | null {
  const dash = DASH.exec(line);
  const colon = /:\s+/.exec(line);
  const at = dash && (!colon || bullet || dash.index < colon.index) ? dash : colon;
  if (!at) return null;
  const artist = bare(line.slice(0, at.index));
  const title = bare(line.slice(at.index + at[0].length));
  if (!named(artist, 70) || !named(title, 110) || NOT_ARTIST.test(artist)) return null;
  // Sentences have dashes and colons in them too.
  if (!bullet && (words(artist).length > 8 || words(title).length > 14 || /[a-z]{2}\.$/.test(title))) return null;
  return { artist, title };
}

/** The albums listed in some words, one to a line as "Artist – Album", under any headings. `sure` = it's plainly just such a list. */
export function readList(text: string): { tips: Tip[]; sure: boolean } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => ({ bullet: BULLET.test(l), text: tidy(l.replace(/^\s*#+\s*/, "").replace(BULLET, "")) }))
    .filter((l) => l.text);
  const read = lines.map((l) => tipIn(l.text, l.bullet));
  const tips: Tip[] = [];
  let genre: string | undefined;
  lines.forEach((l, i) => {
    const tip = read[i];
    if (tip) tips.push(genre ? { ...tip, genre } : tip);
    else if (read[i + 1] && !l.bullet && l.text.length <= 40 && !/[.!?]$/.test(l.text)) genre = l.text.replace(/:$/, "");
  });
  const others = lines.filter((_, i) => !read[i] && !read[i + 1]).length;
  return { tips: once(tips), sure: tips.length > 0 && others <= Math.max(2, tips.length / 4) };
}

/** The albums in an answer from Google or Claude. Anything unreadable is no answer. */
export function readTips(answer: string): Tip[] {
  let list: unknown;
  try {
    list = (JSON.parse(answer) as { albums?: unknown } | null)?.albums;
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  const say = (x: unknown) => (typeof x === "string" ? x.trim() : "");
  const tips = list.map((x: Partial<Tip> | null) => ({ artist: say(x?.artist), title: say(x?.title), genre: say(x?.genre) }));
  return once(tips.filter((t) => t.artist && t.title).map(({ genre, ...t }) => (genre ? { ...t, genre } : t)));
}

/** Without web and email addresses, which say who it was sent to and are no help in finding albums. */
export const withoutAddresses = (text: string): string =>
  text
    .replace(/<?https?:\/\/[^\s>)\]]+>?/gi, " ")
    .replace(/<?[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>?/g, " ")
    .replace(/[ \t]+/g, " ")
    .trim();

// ---------------------------------------------------------------- the list that's kept

const EDITION = /\s*[([][^)\]]*\b(deluxe|expanded|remaster(ed)?|anniversary|edition|reissue|version)\b[^)\]]*[)\]]\s*$/i;
/** The album's own name, without "(Deluxe)" or "EP". */
export const shortTitle = (title: string): string => title.replace(EDITION, "").replace(/\s+EP$/i, "").trim() || title;

const same = (s: string) => plain(s) || s.trim().toLowerCase();
export const tipKey = (t: Tip): string => `${same(t.artist)}|${same(shortTitle(t.title))}`;
function once(tips: Tip[]): Tip[] {
  const seen = new Set<string>();
  return tips.filter((t) => !seen.has(tipKey(t)) && seen.add(tipKey(t)));
}

/** Put recommendations on the list. Ones there already stay as they are; one that was taken off comes back. */
export function addTips(picks: Picks, tips: Tip[], now: number): { picks: Picks; fresh: number } {
  const after = { ...picks };
  let fresh = 0;
  once(tips).forEach((tip, place) => {
    const key = tipKey(tip);
    const old = after[key];
    if (old && !old.gone) return;
    after[key] = { ...tip, added: now, place, changed: now, ...(old?.album ? { album: old.album } : {}), ...(old?.looked ? { looked: old.looked } : {}) };
    fresh++;
  });
  return { picks: fresh ? after : picks, fresh };
}

/** Taking one off is remembered, or another device would bring it back. */
export const takeOut = (picks: Picks, key: string, now: number): Picks => (picks[key] ? { ...picks, [key]: { ...picks[key]!, gone: true, changed: now } } : picks);
export const putBack = (picks: Picks, key: string, now: number): Picks => {
  if (!picks[key]) return picks;
  const { gone: _, ...pick } = picks[key]!;
  return { ...picks, [key]: { ...pick, changed: now } };
};

export function matched(picks: Picks, key: string, album: FoundAlbum | null, now: number): Picks {
  const old = picks[key];
  if (!old) return picks;
  const { album: _, ...rest } = old;
  return { ...picks, [key]: { ...rest, ...(album ? { album } : {}), looked: now } };
}

const AGAIN = 3 * 86_400_000;
/** The next to look for in the catalogue. New albums can take a while to be listed there, so ones it hadn't got are tried again. */
export const nextToFind = (picks: Picks, now: number): string | undefined =>
  Object.keys(picks)
    .filter((k) => !picks[k]!.gone && !picks[k]!.album && now - (picks[k]!.looked ?? 0) > AGAIN)
    .sort((a, b) => (picks[a]!.looked ?? 0) - (picks[b]!.looked ?? 0) || picks[b]!.added - picks[a]!.added || picks[a]!.place - picks[b]!.place)[0];

export interface Section {
  name: string;
  picks: { key: string; pick: Pick }[];
}
/** What's on the list under its headings, the newest first and otherwise as the email had them. */
export function sections(picks: Picks): Section[] {
  const all = Object.entries(picks)
    .filter(([, p]) => !p.gone)
    .sort(([, a], [, b]) => b.added - a.added || a.place - b.place);
  const groups = new Map<string, Section>();
  const albums = new Set<string>();
  for (const [key, pick] of all) {
    // The same album under two spellings is shown once.
    if (pick.album && albums.has(pick.album.id)) continue;
    if (pick.album) albums.add(pick.album.id);
    const name = pick.genre ?? "";
    if (!groups.has(same(name))) groups.set(same(name), { name, picks: [] });
    groups.get(same(name))!.picks.push({ key, pick });
  }
  return [...groups.values()];
}

// ---------------------------------------------------------------- finding one in the catalogue

const covers = (a: string[], b: string[]) => a.length > 0 && a.every((w) => b.some((x) => alike(w, x)));
const KINDS: FoundAlbum["kind"][] = ["studio", "ep", "live", "compilation", "other", "single"];

/** The album meant, out of a search's answers: both names have to fit. Of several, a proper album, and the latest. */
export function bestMatch(found: FoundAlbum[], tip: Tip): FoundAlbum | null {
  const title = words(shortTitle(tip.title));
  const artist = words(tip.artist);
  const joined = (w: string[]) => w.join("");
  const fits = found.filter((f) => {
    const t = words(shortTitle(f.title));
    const a = words(f.artistName);
    const rightTitle = title.length ? joined(t) === joined(title) || (covers(title, t) && covers(t, title)) : f.title.trim() === tip.title.trim();
    // Only the first of several artists is given, so theirs can be part of what was written.
    const rightArtist = artist.length ? joined(a) === joined(artist) || covers(a, artist) : f.artistName.trim() === tip.artist.trim();
    return rightTitle && rightArtist;
  });
  const exact = (f: FoundAlbum) => Number(plain(f.title) === plain(shortTitle(tip.title)));
  return fits.sort((a, b) => exact(b) - exact(a) || KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.date.localeCompare(a.date))[0] ?? null;
}

// ---------------------------------------------------------------- the shared file

const later = <T>(a: T, b: T, stampA = 0, stampB = 0): T => (stampA !== stampB ? (stampA > stampB ? a : b) : JSON.stringify(a) >= JSON.stringify(b) ? a : b);

/** Two devices' lists as one. The same whichever way round they come. */
export function mergePicks(a: Picks, b: Picks): Picks {
  const all: Picks = { ...a };
  for (const [key, theirs] of Object.entries(b)) {
    const mine = a[key];
    if (!mine) {
      all[key] = theirs;
      continue;
    }
    const { album: _a, looked: _b, ...did } = later(mine, theirs, mine.changed, theirs.changed);
    // An album that's been found isn't lost to a device that couldn't.
    const found = !!mine.album !== !!theirs.album ? (mine.album ? mine : theirs) : later(mine, theirs, mine.looked, theirs.looked);
    all[key] = { ...did, ...(found.album ? { album: found.album } : {}), ...(found.looked ? { looked: found.looked } : {}) };
  }
  return all;
}

/** Everything in one order, one pick to a line, so the same list is always the same file. */
export function writePicks(picks: Picks): string {
  const inOrder = (x: object) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
  const lines = Object.keys(picks)
    .sort()
    .map((k) => JSON.stringify(inOrder({ ...picks[k]!, ...(picks[k]!.album ? { album: inOrder(picks[k]!.album!) } : {}) })));
  return `{"app":"juracd","version":1,"picks":[\n${lines.join(",\n")}\n]}\n`;
}

export function readPicks(text: string): Picks {
  const file = JSON.parse(text) as { app?: string; version?: number; picks?: Pick[] };
  if (file.app !== "juracd" || !Array.isArray(file.picks)) throw new Error("The shared Pitchfork list couldn't be read.");
  if ((file.version ?? 1) > 1) throw new Error("Your other device has a newer JuraCD. Close and reopen this one to update it.");
  return Object.fromEntries(file.picks.filter((p) => p && typeof p.artist === "string" && typeof p.title === "string").map((p) => [tipKey(p), p]));
}
