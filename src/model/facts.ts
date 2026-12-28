/** Fun facts about the CDs that are owned. Each is left out when there's nothing worth saying. */
import { yearOf } from "./dates";
import { trackTime } from "./details";
import type { Album, Library } from "./types";

export interface Fact {
  id: string;
  /** The striking bit, shown big: "22 years". */
  big: string;
  text: string;
  /** The CD it's about, if it's about just one. */
  album?: string;
}

/** An ordinary CD case is about a centimetre thick. */
const CASE_CM = 1;

/** The most interesting first. */
export function facts(lib: Library, now: number): Fact[] {
  const owned = Object.values(lib.albums)
    .filter((a) => a.owned)
    .sort((a, b) => a.title.localeCompare(b.title));
  if (!owned.length) return [];
  const by = (a: Album) => `${a.title} by ${lib.artists[a.artist]?.name ?? "someone"}`;
  const dated = owned.filter((a) => Number(yearOf(a.date)) > 0).sort((a, b) => Number(yearOf(a.date)) - Number(yearOf(b.date)));
  const year = (a: Album) => Number(yearOf(a.date));
  const found: Fact[] = [];

  const oldest = dated[0];
  const newest = dated.at(-1);
  if (oldest && newest && year(newest) > year(oldest)) {
    const gap = year(newest) - year(oldest);
    found.push({
      id: "span",
      big: gap === 1 ? "1 year" : `${gap} years`,
      text: `of music on your shelf, from ${by(oldest)} (${year(oldest)}) to ${by(newest)} (${year(newest)}).`,
    });
  }

  // Only CDs whose every song has its length, or the total would fall short.
  const timed = owned.filter((a) => a.details?.tracks.length && a.details.tracks.every((t) => t.seconds));
  const seconds = timed.flatMap((a) => a.details!.tracks).reduce((sum, t) => sum + t.seconds!, 0);
  if (seconds >= 60)
    found.push({
      id: "time",
      big: howLong(seconds),
      text: timed.length === owned.length ? (owned.length === 1 ? "is how long your CD lasts." : "is how long it would take to play all your CDs, one after another.") : `is how long it would take to play the ${timed.length === 1 ? "one CD" : `${timed.length} CDs`} we have song times for.`,
    });

  const busiest = mostOf(dated.map((a) => yearOf(a.date)));
  if (busiest && busiest.count > 1) found.push({ id: "year", big: busiest.name, text: `was a good year: ${busiest.count} of your CDs first came out then.` });

  // Somebody who worked on CDs by different artists is a link you mightn't have noticed.
  const people = new Map<string, Album[]>();
  for (const a of owned) {
    const d = a.details;
    if (!d) continue;
    for (const name of new Set([...d.members, ...d.guests].map((p) => p.name).concat(d.crew.flatMap((c) => c.names)))) people.set(name, [...(people.get(name) ?? []), a]);
  }
  const link = [...people]
    .map(([name, cds]) => ({ name, cds: cds.length, artists: new Set(cds.map((a) => a.artist)).size }))
    .filter((p) => p.artists > 1)
    .sort((a, b) => b.artists - a.artists || b.cds - a.cds || a.name.localeCompare(b.name))[0];
  if (link) found.push({ id: "person", big: link.name, text: `had a hand in ${link.cds} of your CDs, by ${link.artists} different artists.` });

  const birthday = dated.find((a) => {
    const age = new Date(now).getFullYear() - year(a);
    return age >= 10 && (age % 10 === 0 || age % 25 === 0);
  });
  if (birthday) found.push({ id: "birthday", big: `${new Date(now).getFullYear() - year(birthday)} years`, text: `is how old ${by(birthday)} is this year.`, album: birthday.id });

  const songs = owned.flatMap((a) => (a.details?.tracks ?? []).filter((t) => t.seconds).map((t) => ({ a, title: t.title, seconds: t.seconds! })));
  const longest = songs.reduce<(typeof songs)[number] | undefined>((m, s) => (m && m.seconds >= s.seconds ? m : s), undefined);
  if (longest && songs.length > 1) found.push({ id: "song", big: trackTime(longest.seconds), text: `is your longest song: ${longest.title}, on ${by(longest.a)}.`, album: longest.a.id });

  const label = mostOf(owned.flatMap((a) => [...new Set(a.details?.labels)]));
  if (label && label.count > 1) found.push({ id: "label", big: label.name, text: `is the label on ${label.count} of your CDs, more than any other.` });

  const cm = owned.length * CASE_CM;
  found.push({ id: "shelf", big: cm < 100 ? `${cm} cm` : `${(cm / 100).toLocaleString("en-GB", { maximumFractionDigits: 1 })} m`, text: "is roughly the shelf space your collection needs, in ordinary cases." });
  return found;
}

/** The commonest one, or nothing when it's a tie. */
function mostOf(names: string[]): { name: string; count: number } | undefined {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const [first, second] = [...counts].sort((a, b) => b[1] - a[1]);
  return first && first[1] !== second?.[1] ? { name: first[0], count: first[1] } : undefined;
}

/** "48 min", "3 hr 10 min" or "2 days 5 hr". */
export function howLong(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return min % 60 ? `${hours} hr ${min % 60} min` : `${hours} hr`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}${hours % 24 ? ` ${hours % 24} hr` : ""}`;
}
