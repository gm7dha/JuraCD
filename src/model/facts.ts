/**
 * Fun facts about the CDs that are owned. Each rule below looks at the whole
 * collection and says something, or nothing when there's nothing worth saying,
 * so the facts change and more turn up as the collection grows.
 */
import { isoDay, isUpcoming, longDate, yearOf } from "./dates";
import { trackTime } from "./details";
import { artistRows, type ArtistRow } from "./library";
import { poundsIn } from "./price";
import { inMoney } from "./summary";
import type { Album, Library } from "./types";
import { THAT_YEAR } from "./years";

export interface Fact {
  id: string;
  /** The striking bit, shown big: "22 years". */
  big: string;
  text: string;
  /** The CD it's about, if it's about just one. */
  album?: string;
}

interface Song {
  a: Album;
  title: string;
  seconds?: number;
}
interface Collection {
  now: number;
  thisYear: number;
  /** By title. */
  owned: Album[];
  wanted: number;
  /** Those whose year is known, oldest first. */
  dated: Album[];
  /** Those whose every song has its length, or a total would fall short. */
  timed: Album[];
  /** How long all of `timed` last, in seconds. */
  seconds: number;
  songs: Song[];
  /** Songs whose length is known. */
  lengths: (Song & { seconds: number })[];
  priced: { a: Album; pounds: number }[];
  /** Artists with a CD here, but not "Various Artists". */
  rows: ArtistRow[];
  by: (a: Album) => string;
  artist: (a: Album) => string;
}
type Rule = (c: Collection) => Fact | Fact[] | undefined | false;

const DAY = 86_400_000;
/** An ordinary CD case is about a centimetre thick, and weighs about 100 grams with its disc and booklet. */
const CASE_CM = 1;
const CASE_KG = 0.1;
const DISC_CM = 12;
/** A CD goes past the laser at 1.2 to 1.4 metres a second. */
const TRACK_MILES_PER_SECOND = 1.25 / 1609;
/** Two channels of 44,100 two-byte samples a second. */
const BYTES_PER_SECOND = 176_400;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const year = (a: Album) => Number(yearOf(a.date));
const decade = (a: Album) => Math.floor(year(a) / 10) * 10;
const lasts = (a: Album) => a.details!.tracks.reduce((sum, t) => sum + (t.seconds ?? 0), 0);
const num = (n: number, places = 0) => n.toLocaleString("en-GB", { maximumFractionDigits: places });
const count = (n: number, one: string, many = `${one}s`) => `${num(n)} ${n === 1 ? one : many}`;
const cds = (n: number) => count(n, "CD");
/** The biggest by `of`; the first of equals. */
const top = <T>(list: T[], of: (t: T) => number): T | undefined => list.reduce<T | undefined>((m, t) => (m !== undefined && of(m) >= of(t) ? m : t), undefined);
const unique = <T>(list: T[]) => [...new Set(list)];

function tally(names: string[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return counts;
}
/** The commonest one, or nothing when it's a tie. */
function mostOf(names: string[]): { name: string; count: number } | undefined {
  const [first, second] = [...tally(names)].sort((a, b) => b[1] - a[1]);
  return first && first[1] !== second?.[1] ? { name: first[0], count: first[1] } : undefined;
}

/** Without "(remastered)" and the like. */
const bare = (title: string) => title.replace(/\s*[([].*$/, "").trim() || title;
const same = (title: string) => bare(title).toLowerCase().replace(/[’']/g, "'");
/** Titles that aren't really names. */
const NO_NAME = /^(intro|outro|introduction|interlude|prelude|untitled|\[.*\]|reprise|overture)$/i;

/** Words songs like to use. `text` follows "12 songs". */
const THEMES: [id: string, words: string, text: string][] = [
  ["love", "love|loves|loved|lover|lovers|loving", "on your shelf have love in the title"],
  ["colour", "red|blue|green|yellow|black|white|pink|purple|orange|golden|silver|grey|gray|brown|scarlet|violet|indigo", "have a colour in the title"],
  ["night", "night|nights|midnight|tonight|moon|moonlight|star|stars|starlight", "are about the night, the moon or the stars, going by their titles"],
  ["day", "monday|tuesday|wednesday|thursday|friday|saturday|sunday", "have a day of the week in the title"],
  ["weather", "rain|raining|rainy|snow|sun|sunny|sunshine|storm|stormy|thunder|lightning|wind|cloud|clouds|cloudy|rainbow", "mention the weather in the title"],
  ["season", "spring|summer|autumn|winter|christmas", "are set in a season, going by their titles"],
  ["dream", "dream|dreams|dreaming|dreamer|sleep|sleeping", "are about sleeping or dreaming, going by their titles"],
  ["animal", "dog|dogs|cat|cats|horse|horses|bird|birds|blackbird|butterfly|lion|tiger|wolf|wolves|monkey|elephant|spider|snake|fox|rabbit|bee|bees|swan|crow|raven|dove|eagle", "have an animal in the title"],
  ["body", "heart|hearts|eye|eyes|hand|hands|head|skin|bones|blood|lips|face", "have a part of the body in the title"],
  ["money", "money|gold|rich|dollar|dollars|diamond|diamonds|penny|cash", "are about money, going by their titles"],
  ["travel", "road|street|train|car|cars|highway|drive|driving|driver|ride|riding|river|bridge|railway|boat|ship|plane", "are on the move, with a road, a train or the like in the title"],
  ["heaven", "heaven|hell|angel|angels|devil|god|jesus|soul|pray|prayer", "are about heaven or hell, going by their titles"],
  ["music", "music|song|songs|sing|singing|dance|dancing|dancer|radio|rock|disco|guitar|drum|band", "are about music or dancing, going by their titles"],
  ["fire", "fire|fires|burn|burning|flame|flames|smoke", "have fire or smoke in the title"],
  ["water", "water|sea|ocean|wave|waves|swim|swimming|drown|drowning|underwater", "have water or the sea in the title"],
  ["place", "london|paris|new york|america|england|berlin|california|hollywood|tokyo|rome|manchester|liverpool|glasgow|chelsea|texas|memphis|africa|brazil|china|mexico", "mention somewhere on the map in the title"],
];

/** The next one still to be reached is what's told. */
const PILE: [cm: number, what: string][] = [
  [30, "a wine bottle"],
  [90, "a kitchen worktop"],
  [198, "a front door"],
  [438, "a double-decker bus"],
  [550, "a giraffe"],
  [2000, "the Angel of the North"],
];
const JOURNEYS: [hours: number, what: string][] = [
  [2, "on the train from London to Manchester"],
  [8, "flying from London to New York"],
  [15, "driving from Land's End to John o' Groats"],
  [22, "flying from London to Sydney"],
];
const ROUND = [5, 10, 20, 30, 40, 50, 75, 100, 150, 200, 250, 300, 400, 500, 600, 700, 800, 900, 1000];
const COMMON_PLAYING = /vocal|guitar|bass|drum|keyboard|piano|percussion|synth|organ|programming|orchestra|strings|choir|instrument|conductor|performer|chorus/i;
const AGES = [10, 20, 25, 30, 40, 50, 60, 70, 75, 80];

// ---------------------------------------------------------------- years and dates

const years: Rule[] = [
  ({ dated, by }) => {
    const oldest = dated[0];
    const newest = dated.at(-1);
    if (!oldest || !newest || year(newest) <= year(oldest)) return;
    return { id: "span", big: count(year(newest) - year(oldest), "year"), text: `of music on your shelf, from ${by(oldest)} (${year(oldest)}) to ${by(newest)} (${year(newest)}).` };
  },
  ({ dated }) => {
    const busiest = mostOf(dated.map((a) => yearOf(a.date)));
    return busiest && busiest.count > 1 && { id: "year", big: busiest.name, text: `was a good year: ${busiest.count} of your CDs first came out then.` };
  },
  ({ dated, thisYear, by }) => {
    const a = dated.find((d) => AGES.includes(thisYear - year(d)));
    return a && { id: "birthday", big: `${thisYear - year(a)} years`, text: `is how old ${by(a)} is this year.`, album: a.id };
  },
  ({ dated, now, by }) => {
    const today = isoDay(now);
    const a = dated.find((d) => d.date.length === 10 && d.date.slice(5) === today.slice(5) && d.date < today);
    return a && { id: "today", big: "On this day", text: `in ${year(a)}, ${by(a)} came out.`, album: a.id };
  },
  ({ dated, now, by }) => {
    // The next round birthday that's more than a day and less than a year off.
    const day = isoDay(now);
    const next = dated
      .filter((a) => a.date.length === 10)
      .flatMap((a) => AGES.map((age) => ({ a, age, on: `${year(a) + age}${a.date.slice(4)}` })))
      .filter((n) => n.on > day && n.on <= isoDay(now + 365 * DAY))
      .sort((x, y) => x.on.localeCompare(y.on))[0];
    return next && { id: "next-birthday", big: longDate(next.on), text: `is when ${by(next.a)} turns ${next.age}.`, album: next.a.id };
  },
  ({ dated }) => {
    const before = dated.filter((a) => year(a) < 1982).length;
    return before > 0 && { id: "before-cds", big: cds(before), text: `of yours first came out before there was any such thing as a CD. The first players went on sale in 1982.` };
  },
  ({ dated }) => {
    if (dated.length < 5) return;
    const middle = year(dated[Math.floor(dated.length / 2)]!);
    return { id: "middle", big: String(middle), text: "is the middle of your collection: about half your CDs are older and half are newer." };
  },
  ({ dated }) => {
    const gap = top(
      dated.slice(1).map((a, i) => ({ from: dated[i]!, to: a, years: year(a) - year(dated[i]!) })),
      (g) => g.years,
    );
    return gap && dated.length > 3 && gap.years > 3 && { id: "gap", big: `${gap.years} years`, text: `is the biggest gap on your shelf: there's nothing between ${year(gap.from)} and ${year(gap.to)}.` };
  },
  ({ dated }) => {
    const n = unique(dated.map(decade)).length;
    return n > 2 && { id: "decades", big: `${n} decades`, text: "have a place on your shelf." };
  },
  ({ dated }) => {
    const n = unique(dated.map(year)).length;
    return n > 4 && { id: "years", big: `${n} years`, text: "have at least one CD of yours to their name." };
  },
  ({ dated }) => {
    // The longest run of years with a CD from every one.
    const all = new Set(dated.map(year));
    const runs = [...all].filter((y) => !all.has(y - 1)).map((from) => {
      let to = from;
      while (all.has(to + 1)) to++;
      return { from, to };
    });
    const best = top(runs, (r) => r.to - r.from);
    return best && best.to - best.from > 1 && { id: "run", big: `${best.from} to ${best.to}`, text: `is ${best.to - best.from + 1} years in a row with a CD from every one of them.` };
  },
  ({ dated }) => {
    const m = mostOf(dated.filter((a) => a.date.length >= 7).map((a) => a.date.slice(5, 7)));
    const name = m && MONTHS[Number(m.name) - 1];
    return !!m && !!name && m.count > 2 && { id: "month", big: name, text: `is when your sort of music comes out: ${m.count} of your CDs were released in that month.` };
  },
  ({ dated }) => {
    const m = mostOf(dated.filter((a) => a.date.length === 10).map((a) => DAYS[new Date(`${a.date}T12:00:00Z`).getUTCDay()] ?? ""));
    return !!m?.name && m.count > 2 && { id: "weekday", big: `${m.name}s`, text: `were release days for ${m.count} of your CDs, more than any other day.` };
  },
  ({ dated, by }) => {
    const days = new Map<string, Album>();
    for (const a of dated) {
      if (a.date.length < 10) continue;
      const twin = days.get(a.date);
      if (twin && twin.artist !== a.artist) return { id: "twins", big: longDate(a.date), text: `was a good day for music: ${by(twin)} and ${by(a)} both came out.` };
      days.set(a.date, a);
    }
  },
  ({ dated, by }) =>
    // One for every year that has something to tell, however many that is.
    unique(dated.map(year)).flatMap((y) => {
      const said = THAT_YEAR[y];
      const a = dated.find((d) => year(d) === y)!;
      return said ? [{ id: `then-${y}`, big: String(y), text: `is when ${said}, and when ${by(a)} came out.`, album: a.id }] : [];
    }),
];

// ---------------------------------------------------------------- time and songs

const songs: Rule[] = [
  ({ timed, seconds, owned }) =>
    seconds >= 60 && {
      id: "time",
      big: howLong(seconds),
      text: timed.length === owned.length ? (owned.length === 1 ? "is how long your CD lasts." : "is how long it would take to play all your CDs, one after another.") : `is how long it would take to play the ${timed.length === 1 ? "one CD" : `${num(timed.length)} CDs`} we have song times for.`,
    },
  ({ lengths, by }) => {
    const s = top(lengths, (x) => x.seconds);
    return s && lengths.length > 1 && { id: "song", big: trackTime(s.seconds), text: `is your longest song: ${s.title}, on ${by(s.a)}.`, album: s.a.id };
  },
  ({ lengths, by }) => {
    const s = top(lengths, (x) => -x.seconds);
    return s && lengths.length > 9 && { id: "short-song", big: trackTime(s.seconds), text: `is all your shortest track lasts: ${s.title}, on ${by(s.a)}.`, album: s.a.id };
  },
  ({ songs: all }) => all.length > 9 && { id: "songs", big: count(all.length, "song"), text: "are on your shelf, waiting to be played." },
  ({ lengths }) => lengths.length > 9 && { id: "average-song", big: trackTime(Math.round(lengths.reduce((n, s) => n + s.seconds, 0) / lengths.length)), text: "is how long a song of yours lasts, on average." },
  ({ timed, by }) => {
    const a = top(timed, lasts);
    return a && timed.length > 2 && { id: "long-cd", big: howLong(lasts(a)), text: `makes ${by(a)} your longest CD.`, album: a.id };
  },
  ({ timed, by }) => {
    const a = top(timed, (x) => -lasts(x));
    return a && timed.length > 2 && { id: "short-cd", big: howLong(lasts(a)), text: `makes ${by(a)} your shortest CD.`, album: a.id };
  },
  ({ owned, by }) => {
    const a = top(owned, (x) => x.details?.tracks.length ?? 0);
    const n = a?.details?.tracks.length ?? 0;
    return a && owned.length > 2 && n > 12 && { id: "most-songs", big: count(n, "song"), text: `are packed onto ${by(a)}, the most of any of yours.`, album: a.id };
  },
  ({ lengths }) => {
    const n = lengths.filter((s) => s.seconds >= 420).length;
    return n > 1 && { id: "epics", big: count(n, "song"), text: "of yours last seven minutes or more." };
  },
  ({ lengths }) => {
    const n = lengths.filter((s) => s.seconds < 120).length;
    return n > 1 && { id: "quick", big: count(n, "track"), text: "of yours are over in less than two minutes." };
  },
  ({ lengths }) => {
    // Have songs got longer or shorter? Only decades with enough of them to say.
    const decades = unique(lengths.filter((s) => year(s.a) > 0).map((s) => decade(s.a)))
      .map((d) => lengths.filter((s) => decade(s.a) === d))
      .filter((l) => l.length > 9)
      .map((l) => ({ name: `${decade(l[0]!.a)}s`, average: Math.round(l.reduce((n, s) => n + s.seconds, 0) / l.length) }));
    const long = top(decades, (d) => d.average);
    const short = top(decades, (d) => -d.average);
    return long && short && long.average - short.average > 9 && { id: "song-decades", big: trackTime(long.average), text: `is how long your ${long.name} songs last on average. Your ${short.name} ones are done in ${trackTime(short.average)}.` };
  },
  ({ seconds }) => {
    const trip = JOURNEYS.filter(([h]) => h * 3600 <= seconds).at(-1);
    if (!trip) return;
    const times = Math.floor(seconds / 3600 / trip[0]);
    return { id: "journey", big: count(times, "trip"), text: `${trip[1]}: that's how long your CDs would keep you going, playing each one once.` };
  },
  ({ seconds }) => {
    const nights = Math.ceil(seconds / 3600);
    return nights > 6 && { id: "hour-a-night", big: `${num(nights)} nights`, text: "is how long your CDs would last at an hour every evening." };
  },
  ({ seconds }) => {
    const miles = seconds * TRACK_MILES_PER_SECOND;
    return miles >= 2 && { id: "spiral", big: `${num(miles)} miles`, text: "or so is how far the tiny tracks on your CDs would stretch if you could unwind them. Each disc is one long spiral." };
  },
  ({ seconds }) => {
    const gb = (seconds * BYTES_PER_SECOND) / 1e9;
    return gb >= 1 && { id: "bytes", big: `${num(gb, gb < 10 ? 1 : 0)} GB`, text: `of music is on your CDs. In 1.44 MB floppy disks, that would take about ${num(Math.round((gb * 1e9) / 1_474_560 / 100) * 100)}.` };
  },
  ({ songs: all, artist }) => {
    const n = unique(all.filter((s) => same(s.title) === same(s.a.title)).map((s) => s.a.id)).length;
    const one = all.find((s) => same(s.title) === same(s.a.title) && same(s.title) !== artist(s.a).toLowerCase());
    return n > 1 && one && { id: "title-tracks", big: cds(n), text: `of yours have a song with the same name as the album, such as ${bare(one.title)}.` };
  },
  ({ songs: all, artist }) => {
    const seen = new Map<string, Song>();
    for (const s of all) {
      if (NO_NAME.test(bare(s.title))) continue;
      const twin = seen.get(same(s.title));
      if (twin && twin.a.artist !== s.a.artist) return { id: "same-song", big: bare(s.title), text: `is on your shelf by both ${artist(twin.a)} and ${artist(s.a)}. Is it the same song?` };
      if (!twin) seen.set(same(s.title), s);
    }
  },
  ({ songs: all, artist }) => {
    // The same song on more than one CD by the same artist: a live album, or a greatest hits.
    const on = new Map<string, { s: Song; albums: Set<string> }>();
    for (const s of all) {
      if (NO_NAME.test(bare(s.title))) continue;
      const key = `${s.a.artist}/${same(s.title)}`;
      const known = on.get(key) ?? { s, albums: new Set<string>() };
      known.albums.add(s.a.id);
      on.set(key, known);
    }
    const best = top([...on.values()], (x) => x.albums.size);
    return best && best.albums.size > 1 && { id: "repeated", big: bare(best.s.title), text: `by ${artist(best.s.a)} is on ${best.albums.size} of your CDs.` };
  },
  ({ songs: all, artist }) => {
    const s = top(all, (x) => bare(x.title).length);
    return s && all.length > 9 && bare(s.title).length > 24 && { id: "long-title", big: `${bare(s.title).length} characters`, text: `make up your longest song title: ${bare(s.title)}, by ${artist(s.a)}.`, album: s.a.id };
  },
  ({ songs: all }) => {
    const n = all.filter((s) => !/\s/.test(bare(s.title))).length;
    return n > 4 && { id: "one-word", big: count(n, "song"), text: "of yours needed just one word for a title." };
  },
  ({ songs: all, artist }) => {
    const asking = all.filter((s) => bare(s.title).endsWith("?"));
    return asking.length > 0 && { id: "questions", big: asking.length === 1 ? "1 song" : `${num(asking.length)} songs`, text: `on your shelf ${asking.length === 1 ? "is a question" : "are questions"}. ${artist(asking[0]!.a)} asked “${bare(asking[0]!.title)}”.` };
  },
  ({ songs: all }) => {
    const n = all.filter((s) => /\d/.test(bare(s.title)) || /\b(one|two|three|four|five|six|seven|eight|nine|ten|hundred|thousand|million)\b/i.test(bare(s.title))).length;
    return n > 1 && { id: "numbers", big: count(n, "song"), text: "of yours have a number in the title." };
  },
  ({ songs: all, artist }) =>
    THEMES.flatMap(([id, words, text]) => {
      const has = new RegExp(`\\b(${words})\\b`, "i");
      const some = all.filter((s) => has.test(bare(s.title)));
      return some.length > 1 ? [{ id: `about-${id}`, big: count(some.length, "song"), text: `${text}, such as ${bare(some[0]!.title)} by ${artist(some[0]!.a)}.` }] : [];
    }),
];

// ---------------------------------------------------------------- people, labels and genres

/** Everyone credited on a CD, once each. */
const credited = (a: Album) => unique([...(a.details?.members ?? []), ...(a.details?.guests ?? [])].map((p) => p.name).concat((a.details?.crew ?? []).flatMap((c) => c.names)));
const playersOf = (a: Album) => [...(a.details?.members ?? []), ...(a.details?.guests ?? [])];

/** Whoever did a job on the most CDs. */
const jobFact =
  (job: string, id: string, did: string): Rule =>
  ({ owned }) => {
    const best = mostOf(owned.flatMap((a) => unique((a.details?.crew ?? []).filter((c) => c.job === job).flatMap((c) => c.names))));
    return best && best.count > 1 && { id, big: best.name, text: `${did} ${best.count} of your CDs, more than anyone else.` };
  };

const people: Rule[] = [
  ({ owned }) => {
    // Somebody who worked on CDs by different artists is a link you mightn't have noticed.
    const on = new Map<string, Album[]>();
    for (const a of owned) for (const name of credited(a)) on.set(name, [...(on.get(name) ?? []), a]);
    const link = [...on]
      .map(([name, list]) => ({ name, cds: list.length, artists: unique(list.map((a) => a.artist)).length }))
      .filter((p) => p.artists > 1)
      .sort((a, b) => b.artists - a.artists || b.cds - a.cds || a.name.localeCompare(b.name))[0];
    return link && { id: "person", big: link.name, text: `had a hand in ${link.cds} of your CDs, by ${link.artists} different artists.` };
  },
  jobFact("Producer", "producer", "produced"),
  jobFact("Mixer", "mixer", "mixed"),
  jobFact("Engineer", "engineer", "was an engineer on"),
  jobFact("Mastering", "mastering", "mastered"),
  jobFact("Songwriter", "writer", "wrote songs for"),
  jobFact("Photography", "photographer", "took photographs for"),
  jobFact("Artwork", "artwork", "worked on the artwork of"),
  ({ owned }) => {
    const n = unique(owned.flatMap(credited)).length;
    return n > 19 && { id: "everyone", big: count(n, "person", "people"), text: "are credited on your CDs, counting everyone who played, wrote, recorded or designed them." };
  },
  ({ owned, by }) => {
    const a = top(owned, (x) => credited(x).length);
    const n = a ? credited(a).length : 0;
    return a && owned.length > 2 && n > 14 && { id: "crowd", big: count(n, "name"), text: `are in the credits of ${by(a)}, more than on any of your other CDs.`, album: a.id };
  },
  ({ owned }) => {
    const plays = new Map<string, Set<string>>();
    for (const p of owned.flatMap(playersOf)) plays.set(p.name, new Set([...(plays.get(p.name) ?? []), ...p.plays]));
    const best = top([...plays], (p) => p[1].size);
    return best && best[1].size > 4 && { id: "all-rounder", big: best[0], text: `is your best all-rounder, credited with ${best[1].size} different things: ${listed([...best[1]].slice(0, 4))}${best[1].size > 4 ? " among them" : ""}.` };
  },
  ({ owned }) => {
    const n = unique(owned.flatMap(playersOf).flatMap((p) => p.plays)).length;
    return n > 7 && { id: "instruments", big: count(n, "instrument"), text: "and voices are credited on your CDs." };
  },
  ({ owned, by }) => {
    // An instrument you'll hear on one CD and no other.
    const on = owned.flatMap((a) => unique(playersOf(a).flatMap((p) => p.plays)).map((what) => ({ what, a })));
    const counts = tally(on.map((x) => x.what));
    const rare = on.filter((x) => counts.get(x.what) === 1 && !COMMON_PLAYING.test(x.what)).sort((x, y) => x.what.localeCompare(y.what))[0];
    return rare && owned.length > 2 && { id: "rare", big: rare.what.charAt(0).toUpperCase() + rare.what.slice(1), text: `is credited on just one of your CDs: ${by(rare.a)}.`, album: rare.a.id };
  },
  ({ owned }) => {
    const names = unique(owned.flatMap(playersOf).map((p) => p.name)).filter((n) => /^\p{L}{2,}\s+\p{L}/u.test(n) && !/^the\s/i.test(n));
    const best = mostOf(names.map((n) => n.split(/\s+/)[0]!));
    return best && best.count > 2 && { id: "first-name", big: best.name, text: `is the commonest first name among the players on your CDs: there are ${best.count} of them.` };
  },
  ({ owned }) => {
    const label = mostOf(owned.flatMap((a) => unique(a.details?.labels ?? [])));
    return label && label.count > 1 && { id: "label", big: label.name, text: `is the label on ${label.count} of your CDs, more than any other.` };
  },
  ({ owned }) => {
    const n = unique(owned.flatMap((a) => a.details?.labels ?? [])).length;
    return n > 3 && { id: "labels", big: `${num(n)} labels`, text: "put out the CDs on your shelf." };
  },
  ({ owned }) => {
    const n = unique(owned.flatMap((a) => a.details?.genres ?? [])).length;
    return n > 4 && { id: "genres", big: `${num(n)} genres`, text: "are represented in your collection." };
  },
  ({ owned, by }) => {
    const on = owned.flatMap((a) => unique(a.details?.genres ?? []).map((g) => ({ g, a })));
    const counts = tally(on.map((x) => x.g));
    const odd = on.filter((x) => counts.get(x.g) === 1).sort((x, y) => x.g.localeCompare(y.g))[0];
    return odd && counts.size > 4 && { id: "odd-genre", big: odd.g, text: `has just one CD on your shelf: ${by(odd.a)}.`, album: odd.a.id };
  },
];

// ---------------------------------------------------------------- artists and titles

const artists: Rule[] = [
  ({ rows }) => {
    const most = mostOf(rows.flatMap((r) => r.owned.map(() => r.artist.name)));
    return most && most.count > 1 && rows.length > 1 && { id: "favourite", big: most.name, text: `is your most collected artist, with ${cds(most.count)}.` };
  },
  ({ rows }) => {
    const all = rows.filter((r) => r.artist.full && r.studio > 1 && r.studioOwned === r.studio);
    const best = top(all, (r) => r.studio);
    return best && { id: "complete", big: "The full set", text: `You have ${best.studio === 2 ? "both studio albums" : `all ${best.studio} studio albums`} by ${best.artist.name}${all.length > 1 ? `, and ${all.length === 2 ? "one other artist is" : `${all.length - 1} other artists are`} complete too` : ""}.` };
  },
  ({ rows }) => {
    const best = top(rows.filter((r) => r.artist.full && r.studio > 2 && r.studio - r.studioOwned === 1), (r) => r.studio);
    return best && { id: "nearly", big: "Just 1 more", text: `CD and you'll have all ${best.studio} studio albums by ${best.artist.name}.` };
  },
  ({ rows }) => {
    const n = rows.filter((r) => r.owned.length === 1).length;
    return n > 2 && rows.length > n && { id: "singles", big: count(n, "artist"), text: "have just one CD on your shelf, for now." };
  },
  ({ rows }) => {
    const best = top(
      rows.map((r) => {
        const y = r.owned.map(year).filter((n) => n > 0);
        return { name: r.artist.name, from: Math.min(...y), to: Math.max(...y) };
      }).filter((r) => Number.isFinite(r.from)),
      (r) => r.to - r.from,
    );
    return best && best.to - best.from > 4 && { id: "career", big: `${best.to - best.from} years`, text: `of ${best.name} are on your shelf, from ${best.from} to ${best.to}.` };
  },
  ({ rows }) => {
    const n = rows.filter((r) => /^the\s/i.test(r.artist.name)).length;
    return n > 1 && { id: "the", big: `${num(n)} of your artists`, text: "have a name beginning with The." };
  },
  ({ rows }) => {
    const letters = rows.map((r) => r.artist.sort.normalize("NFD").charAt(0).toUpperCase()).filter((l) => /[A-Z]/.test(l));
    const n = unique(letters).length;
    const missing = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].filter((l) => !letters.includes(l));
    return n > 4 && { id: "alphabet", big: n === 26 ? "A to Z" : `${n} of 26`, text: n === 26 ? "Your artists cover every letter of the alphabet." : `letters of the alphabet have an artist on your shelf. ${missing.length <= 5 ? `You only need ${listed(missing)}.` : `There's nobody under ${missing[0]} yet.`}` };
  },
  ({ rows }) => {
    const best = mostOf(rows.map((r) => r.artist.sort.normalize("NFD").charAt(0).toUpperCase()).filter((l) => /[A-Z]/.test(l)));
    return best && best.count > 2 && { id: "letter", big: `Letter ${best.name}`, text: `is the fullest part of your shelf, with ${best.count} artists.` };
  },
  ({ owned, artist }) => {
    const self = owned.filter((a) => same(a.title) === artist(a).toLowerCase());
    const names = unique(self.map(artist));
    return self.length > 0 && { id: "self-titled", big: cds(self.length), text: `of yours ${self.length === 1 ? "is" : "are"} named after the artist: ${listed(names.slice(0, 3))}${names.length > 3 ? " and more" : ""}.` };
  },
  ({ owned, artist }) => {
    const a = top(owned, (x) => x.title.length);
    return a && owned.length > 2 && a.title.length > 24 && { id: "long-album", big: `${a.title.length} characters`, text: `make ${a.title} by ${artist(a)} the longest title on your shelf.`, album: a.id };
  },
  ({ owned, artist }) => {
    const a = top(owned, (x) => -x.title.length);
    return a && owned.length > 4 && a.title.length < 6 && { id: "short-album", big: a.title, text: `by ${artist(a)} has the shortest title on your shelf.`, album: a.id };
  },
  ({ owned }) => {
    const n = owned.filter((a) => !/\s/.test(a.title)).length;
    return n > 2 && { id: "one-word-albums", big: cds(n), text: "of yours have a one-word title." };
  },
  ({ owned }) => {
    const n = owned.filter((a) => a.kind === "live").length;
    return n > 0 && { id: "live", big: count(n, "live album"), text: `${n === 1 ? "is" : "are"} in your collection, crowd noise and all.` };
  },
  ({ owned }) => {
    const n = owned.filter((a) => a.kind === "compilation").length;
    return n > 0 && { id: "compilations", big: count(n, "compilation"), text: `${n === 1 ? "is" : "are"} on your shelf, best-ofs included.` };
  },
  ({ owned }) => {
    const n = owned.filter((a) => a.kind === "studio").length;
    return owned.length > 9 && { id: "studio", big: `${Math.round((100 * n) / owned.length)}%`, text: "of your CDs are studio albums." };
  },
];

// ---------------------------------------------------------------- collecting

const PLACE_LIMIT = 2;
const collecting: Rule[] = [
  ({ owned }) => {
    const cm = owned.length * CASE_CM;
    return { id: "shelf", big: cm < 100 ? `${cm} cm` : `${num(cm / 100, 1)} m`, text: "is roughly the shelf space your collection needs, in ordinary cases." };
  },
  ({ owned }) => {
    const next = PILE.find(([cm]) => cm > owned.length * CASE_CM);
    if (!next || owned.length < 3) return;
    const more = Math.ceil(next[0] / CASE_CM) - owned.length;
    return { id: "pile", big: `${cds(more).replace(" CD", " more CD")}`, text: `and your collection in a pile would be as tall as ${next[1]}.` };
  },
  ({ owned }) => owned.length > 9 && { id: "weight", big: `${num(owned.length * CASE_KG, 1)} kg`, text: "is about what your collection weighs, cases and all." },
  ({ owned }) => owned.length > 9 && { id: "discs", big: `${num((owned.length * DISC_CM) / 100, 1)} m`, text: "is how far your discs would reach, laid side by side." },
  ({ owned }) => {
    const next = ROUND.find((n) => n > owned.length);
    return next !== undefined && { id: "milestone", big: `${num(next - owned.length)} to go`, text: `and you'll have ${num(next)} CDs.` };
  },
  ({ owned, wanted }) => wanted > 0 && { id: "wishes", big: cds(owned.length + wanted), text: `is what you'd have if everything on your wish list turned up tomorrow.` },
  ({ owned }) => owned.length > 6 && { id: "a-week", big: count(owned.length, "week"), text: "is how long it would take to get through your collection at one CD a week." },
  ({ owned, by }) => {
    const a = top(owned.filter((x) => x.ownedAt), (x) => -x.ownedAt!);
    return a && owned.length > 2 && { id: "first", big: longDate(isoDay(a.ownedAt!)), text: `is when the first CD went into JuraCD: ${by(a)}.`, album: a.id };
  },
  ({ owned }) => {
    const best = mostOf(owned.filter((a) => a.ownedAt).map((a) => isoDay(a.ownedAt!)));
    return best && best.count > 2 && { id: "busy-day", big: cds(best.count), text: `went into JuraCD on ${longDate(best.name)}, your busiest day.` };
  },
  ({ owned, now }) => {
    const n = owned.filter((a) => a.ownedAt && now - a.ownedAt < 30 * DAY).length;
    return n > 0 && n < owned.length && { id: "lately", big: cds(n), text: `joined your collection in the last 30 days.` };
  },
  ({ owned }) => {
    const bought = owned.map((a) => a.bought).filter((b) => b !== undefined);
    const best = mostOf(bought);
    return best && best.count >= PLACE_LIMIT && { id: "shop", big: best.name, text: `is where most of your CDs come from: ${best.count} so far.` };
  },
  ({ owned }) => {
    const n = unique(owned.flatMap((a) => (a.bought ? [a.bought.toLowerCase()] : []))).length;
    return n > 2 && { id: "shops", big: `${num(n)} places`, text: "have supplied your collection." };
  },
  ({ priced, by }) => {
    const p = top(priced, (x) => x.pounds);
    return p && priced.length > 2 && priced.some((x) => x.pounds < p.pounds) && { id: "dearest", big: inMoney(p.pounds), text: `is the most you've paid for a CD: ${by(p.a)}.`, album: p.a.id };
  },
  ({ priced, by }) => {
    const p = top(priced, (x) => -x.pounds);
    return p && priced.length > 2 && p.pounds > 0 && priced.some((x) => x.pounds > p.pounds) && { id: "cheapest", big: inMoney(p.pounds), text: `is your best bargain: ${by(p.a)}.`, album: p.a.id };
  },
  ({ priced, timed }) => {
    const both = priced.filter((p) => timed.includes(p.a));
    const minutes = both.reduce((n, p) => n + lasts(p.a), 0) / 60;
    const pence = (100 * both.reduce((n, p) => n + p.pounds, 0)) / minutes;
    return both.length > 1 && pence >= 0.1 && { id: "per-minute", big: `${num(pence, 1)}p a minute`, text: "is what your music cost, the first time you play it. After that it's free." };
  },
  ({ priced }) => {
    const n = priced.reduce((sum, p) => sum + (p.a.details?.tracks.length ?? 0), 0);
    const paid = priced.filter((p) => p.a.details?.tracks.length).reduce((sum, p) => sum + p.pounds, 0);
    return priced.length > 1 && n > 9 && paid > 0 && { id: "per-song", big: `${num((100 * paid) / n)}p a song`, text: "is what you've paid on average, for the CDs with a price." };
  },
  ({ owned }) => {
    const graded = owned.filter((a) => a.condition);
    const best = mostOf(graded.map((a) => a.condition!));
    return best && best.count > 1 && { id: "condition", big: best.name, text: `is the condition of ${best.count} of the ${cds(graded.length)} you've graded.` };
  },
  ({ owned, by }) => {
    const a = owned.filter((x) => x.photo).sort((x, y) => y.photo! - x.photo!)[0];
    const n = owned.filter((x) => x.photo).length;
    return a && { id: "own-photo", big: count(n, "cover"), text: `on your shelf ${n === 1 ? "is a photo" : "are photos"} you took yourself${n === 1 ? `: ${by(a)}` : ""}.` };
  },
];

const RULES = [...years, ...songs, ...people, ...artists, ...collecting];

export function facts(lib: Library, now: number): Fact[] {
  const owned = Object.values(lib.albums)
    .filter((a) => a.owned)
    .sort((a, b) => a.title.localeCompare(b.title));
  if (!owned.length) return [];
  const artist = (a: Album) => lib.artists[a.artist]?.name ?? "someone";
  const timed = owned.filter((a) => a.details?.tracks.length && a.details.tracks.every((t) => t.seconds));
  const all = owned.flatMap((a) => (a.details?.tracks ?? []).map((t) => ({ a, title: t.title, seconds: t.seconds })));
  const c: Collection = {
    now,
    thisYear: new Date(now).getFullYear(),
    owned,
    wanted: Object.values(lib.albums).filter((a) => a.wanted).length,
    // One that isn't out yet can't be said to have come out.
    dated: owned.filter((a) => year(a) > 0 && !isUpcoming(a.date, now)).sort((a, b) => year(a) - year(b)),
    timed,
    seconds: timed.reduce((sum, a) => sum + lasts(a), 0),
    songs: all,
    lengths: all.filter((s): s is Song & { seconds: number } => !!s.seconds),
    priced: owned.flatMap((a) => {
      const pounds = poundsIn(a.price ?? "");
      return pounds === undefined ? [] : [{ a, pounds }];
    }),
    rows: artistRows(lib, now).filter((r) => r.owned.length && !/^various\b/i.test(r.artist.name)),
    artist,
    by: (a) => `${a.title} by ${artist(a)}`,
  };
  return RULES.flatMap((rule) => rule(c) || []);
}

const shuffled = <T>(list: readonly T[], random: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/**
 * The next few facts, picked at random from those not told yet; `told` is what to pass next time. Only when every fact has
 * been told does it start again, leaving the ones just read till last. What's special about today comes first.
 */
export function deal(ids: string[], told: string[], count: number, random: () => number = Math.random): { show: string[]; told: string[] } {
  const before = told.filter((id) => ids.includes(id));
  const fresh = shuffled(ids.filter((id) => !before.includes(id)), random);
  if (fresh.includes("today")) fresh.unshift(...fresh.splice(fresh.indexOf("today"), 1));
  if (fresh.length >= count) return { show: fresh.slice(0, count), told: [...before, ...fresh.slice(0, count)] };
  const lately = before.slice(-count);
  const again = [...shuffled(before.filter((id) => !lately.includes(id)), random), ...shuffled(lately, random)];
  const show = [...fresh, ...again].slice(0, count);
  return { show, told: show };
}

/** "a, b and c". */
const listed = (names: string[]) => (names.length < 2 ? names.join() : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** "48 min", "3 hr 10 min" or "2 days 5 hr". */
export function howLong(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} min`;
  const hours = Math.floor(min / 60);
  if (hours < 24) return min % 60 ? `${hours} hr ${min % 60} min` : `${hours} hr`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? "day" : "days"}${hours % 24 ? ` ${hours % 24} hr` : ""}`;
}
