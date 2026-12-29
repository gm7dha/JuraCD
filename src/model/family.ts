/** The Family tree: how the artists on the shelf connect, through the people on their CDs. All pure. */
import { hasDiscography } from "./library";
import { plain } from "./text";
import type { Library } from "./types";

/** What sort of link it is, strongest first: in both bands, playing on the other's CDs, or behind the scenes. */
export const TIE_KINDS = ["band", "guest", "desk"] as const;
export type TieKind = (typeof TIE_KINDS)[number];

/** What somebody does for an artist: they are that artist, they're in the band, they play on a CD, or one of the jobs below. */
type Part = "self" | "member" | "guest" | (typeof JOBS)[number];
/** Mastering, artwork and photographs join up nearly everyone, and say little about who worked together. */
const JOBS = ["Producer", "Mixer", "Arranger", "Songwriter", "Programming", "Remixer", "Engineer"] as const;
const PARTS: readonly Part[] = ["self", "member", "guest", ...JOBS];

export interface Tie {
  person: string;
  /** What they do for the artist in the middle, and for the other one. */
  here: Part;
  there: Part;
  kind: TieKind;
}
export interface Kin {
  id: string;
  /** Strongest first. */
  ties: Tie[];
  score: number;
}
/** Every artist with a connection, and who they're connected to, closest first. */
export type Family = Map<string, Kin[]>;

const SCORE: Record<TieKind, number> = { band: 6, guest: 3, desk: 1 };
const inBand = (p: Part) => p === "self" || p === "member";
const kindOf = (a: Part, b: Part): TieKind => (inBand(a) && inBand(b) ? "band" : JOBS.includes(a as never) || JOBS.includes(b as never) ? "desk" : "guest");
const scoreOf = (t: Tie) => SCORE[t.kind] + (t.here === "Producer" || t.there === "Producer" ? 1 : 0);

export function familyOf(lib: Library): Family {
  /** For each person, what they do for each artist. */
  const people = new Map<string, { name: string; parts: Map<string, Part> }>();
  const note = (name: string, artist: string, part: Part) => {
    const key = plain(name);
    // "[unknown]", "[traditional]" and the like are nobody.
    if (!key || name.startsWith("[") || key === "various artists") return;
    const person = people.get(key) ?? { name, parts: new Map<string, Part>() };
    people.set(key, person);
    const had = person.parts.get(artist);
    if (!had || PARTS.indexOf(part) < PARTS.indexOf(had)) person.parts.set(artist, part);
  };
  for (const a of Object.values(lib.albums)) {
    const artist = lib.artists[a.artist];
    if (!a.owned || !artist || !isReal(artist.id)) continue;
    note(artist.name, artist.id, "self");
    for (const p of a.details?.members ?? []) note(p.name, artist.id, "member");
    for (const p of a.details?.guests ?? []) note(p.name, artist.id, "guest");
    for (const c of a.details?.crew ?? []) if (JOBS.includes(c.job as never)) for (const name of c.names) note(name, artist.id, c.job as Part);
  }

  const kin = new Map<string, Map<string, Tie[]>>();
  const join = (a: string, b: string, tie: Tie) => {
    const theirs = kin.get(a) ?? new Map<string, Tie[]>();
    kin.set(a, theirs);
    theirs.set(b, [...(theirs.get(b) ?? []), tie]);
  };
  for (const { name, parts } of people.values()) {
    const list = [...parts];
    list.forEach(([a, here], i) => {
      for (const [b, there] of list.slice(i + 1)) {
        const kind = kindOf(here, there);
        join(a, b, { person: name, here, there, kind });
        join(b, a, { person: name, here: there, there: here, kind });
      }
    });
  }

  const nameOf = (id: string) => lib.artists[id]!.name;
  const family: Family = new Map();
  for (const [id, others] of kin) {
    const list = [...others].map(([other, ties]) => ({
      id: other,
      ties: ties.sort((x, y) => scoreOf(y) - scoreOf(x) || x.person.localeCompare(y.person)),
      score: ties.reduce((sum, t) => sum + scoreOf(t), 0),
    }));
    family.set(id, list.sort((x, y) => y.score - x.score || nameOf(x.id).localeCompare(nameOf(y.id))));
  }
  return family;
}

const isReal = (id: string) => id.startsWith("own-") || hasDiscography(id);

/** Who to begin with: the one with the most connections. */
export function mostConnected(family: Family): string | undefined {
  const total = (list: Kin[]) => list.reduce((sum, k) => sum + k.score, 0);
  let best: string | undefined;
  for (const [id, list] of family) {
    const had = best ? family.get(best)! : [];
    if (!best || list.length > had.length || (list.length === had.length && total(list) > total(had))) best = id;
  }
  return best;
}

/** CDs whose people haven't been looked up yet. */
export const stillToLookUp = (lib: Library): number => Object.values(lib.albums).filter((a) => a.owned && !a.detailed && !a.id.startsWith("own-")).length;

const DID: Record<Exclude<Part, "self">, string> = {
  member: "is in",
  guest: "plays on",
  Producer: "produced",
  Mixer: "mixed",
  Arranger: "arranged",
  Songwriter: "wrote for",
  Programming: "programmed",
  Remixer: "remixed",
  Engineer: "engineered",
};

/** What comes after the person's name: "produced both", "is in Harbour Street and mixed Quill". */
export function tieWords(t: Tie, here: string, there: string): string {
  // They are one of the two artists, so only the other needs saying.
  if (t.here === "self") return t.there === "self" ? "is on both" : `${DID[t.there]} ${there}`;
  if (t.there === "self") return `${DID[t.here]} ${here}`;
  if (t.here === t.there) return `${DID[t.here]} both`;
  return `${DID[t.here]} ${here} and ${DID[t.there]} ${there}`;
}

// ------------------------------------------------------------------ the drawing

export interface Node {
  id: string;
  /** Middle of the picture, in pixels. */
  x: number;
  y: number;
  /** 0 = the middle, 1 = their connections, 2 = connections of those. */
  ring: 0 | 1 | 2;
}
export interface Line {
  from: string;
  to: string;
  kind: TieKind;
  /** How many people link them. */
  people: number;
}
export interface Drawing {
  nodes: Node[];
  lines: Line[];
}

const WIDE = 700;
const NEAR = { narrow: 8, wide: 10 };
const FAR = 14;
/** Room for half a picture with its name, at the sides and at the top and bottom. */
const SIDE = 50;
const END = 64;

/** The artist in the middle with their closest connections round them, and on a wide screen, those artists' own round the outside. */
export function drawFamily(family: Family, middle: string, width: number, height: number): Drawing {
  const wide = width >= WIDE;
  const near = (family.get(middle) ?? []).slice(0, wide ? NEAR.wide : NEAR.narrow);
  const [cx, cy] = [width / 2, height / 2];
  const [rx, ry] = [cx - SIDE, cy - END];

  const inside = new Set([middle, ...near.map((k) => k.id)]);
  // Clockwise from the top; one or two sit beside the middle instead.
  const start = near.length < 3 ? Math.PI / 2 : 0;
  const angle = new Map(near.map((k, i) => [k.id, start + (2 * Math.PI * i) / near.length]));
  /** The far ones, with every near one they're linked to. */
  const links = new Map<string, Kin[]>();
  if (wide) for (const k of near) for (const f of family.get(k.id) ?? []) if (!inside.has(f.id)) links.set(f.id, [...(links.get(f.id) ?? []), { ...f, id: k.id }]);
  const best = (id: string) => Math.max(...links.get(id)!.map((k) => k.score));
  const seats = [...links.keys()].sort((a, b) => best(b) - best(a)).slice(0, FAR);

  // The outside ring is spread evenly. They swap seats until each is as near as can be to one it's linked to, and hangs from that.
  const seat = (i: number) => (2 * Math.PI * (i + 0.5)) / seats.length;
  const away = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const nearest = (id: string, i: number) => links.get(id)!.reduce((m, k) => (away(angle.get(k.id)!, seat(i)) < away(angle.get(m.id)!, seat(i)) ? k : m));
  const cost = (id: string, i: number) => away(angle.get(nearest(id, i).id)!, seat(i)) ** 2;
  for (let swapped = true, round = 0; swapped && round < 20; round++) {
    swapped = false;
    for (let i = 0; i < seats.length; i++) {
      for (let j = i + 1; j < seats.length; j++) {
        const [a, b] = [seats[i]!, seats[j]!];
        if (cost(a, j) + cost(b, i) >= cost(a, i) + cost(b, j) - 1e-9) continue;
        [seats[i], seats[j]] = [b, a];
        swapped = true;
      }
    }
  }
  const far = seats.map((id, i) => ({ id, at: seat(i), kin: nearest(id, i) }));

  const at = (id: string, a: number, share: [number, number], ring: 1 | 2): Node => ({ id, x: cx + rx * share[0] * Math.sin(a), y: cy - ry * share[1] * Math.cos(a), ring });
  const close: [number, number] = far.length ? [0.52, 0.58] : wide ? [0.7, 0.9] : [1, 1];
  const kind = (k: Kin) => TIE_KINDS.find((t) => k.ties.some((tie) => tie.kind === t))!;
  return {
    nodes: [{ id: middle, x: cx, y: cy, ring: 0 }, ...near.map((k) => at(k.id, angle.get(k.id)!, close, 1)), ...far.map((f) => at(f.id, f.at, [1, 1], 2))],
    lines: [
      ...near.map((k) => ({ from: middle, to: k.id, kind: kind(k), people: k.ties.length })),
      ...far.map((f) => ({ from: f.kin.id, to: f.id, kind: kind(f.kin), people: f.kin.ties.length })),
    ],
  };
}
