import { useEffect, useMemo, useState } from "react";

import { deal, facts } from "../model/facts";
import { inMoney, summarise, type Summary, type Tally } from "../model/summary";
import type { Library } from "../model/types";
import { factsTold, setFactsTold } from "../services/settings";
import { useStore } from "../services/store";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { ArtistPhoto, Cover } from "./Cover";
import { go, openAlbum } from "./route";

const cds = (n: number) => (n === 1 ? "1 CD" : `${n} CDs`);

export function SummaryView() {
  const lib = useStore((s) => s.lib);
  const s = useMemo(() => summarise(lib, Date.now()), [lib]);
  if (!s.cds) {
    return (
      <>
        <AlbumsSwitch />
        <div className="empty small">
          <p>Once you've added some CDs, this shows what's in your collection and what you've spent on it.</p>
        </div>
      </>
    );
  }
  return (
    <>
      <AlbumsSwitch />
      <div className="summary">
        <Hero lib={lib} s={s} />
        <Facts lib={lib} />
        {s.decades.length > 0 && <Decades lib={lib} decades={s.decades} />}
        {s.genres.length > 0 && <Genres genres={s.genres} all={s.cds} />}
        <Artists lib={lib} artists={s.topArtists} />
      </div>
    </>
  );
}

function Hero({ lib, s }: { lib: Library; s: Summary }) {
  return (
    <section className="card hero">
      <p className="hero-count">
        <strong>{s.cds.toLocaleString("en-GB")}</strong> {s.cds === 1 ? "CD" : "CDs"} in your collection
      </p>
      <Covers className="fan" lib={lib} ids={s.latest} />
      <dl className="figures">
        <Figure name={s.artists === 1 ? "artist" : "artists"} value={s.artists.toLocaleString("en-GB")} />
        {s.priced > 0 && <Figure name="spent" value={inMoney(s.spent)} />}
        {s.priced > 1 && <Figure name="average price" value={inMoney(Math.round((100 * s.spent) / s.priced) / 100)} />}
      </dl>
      <div className="count-row">
        <p className="count">
          {!s.priced
            ? "Fill in the price of your CDs to see what you've spent."
            : s.priced < s.cds
              ? `Spending counts the ${s.priced} of your ${s.cds} CDs with a price in pounds.`
              : "Every CD has its price filled in."}
        </p>
        <button onClick={() => go("tidy")}>Tidy up</button>
      </div>
    </section>
  );
}

const Figure = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

/** A row of covers, each opening its CD. */
const Covers = ({ className, lib, ids }: { className: string; lib: Library; ids: string[] }) => (
  <ul className={className}>
    {ids.map((id) => {
      const a = lib.albums[id];
      return (
        a && (
          <li key={id}>
            <button onClick={() => openAlbum(id)} title={a.title} aria-label={`${a.title} by ${lib.artists[a.artist]?.name ?? ""}`}>
              <Cover album={a} />
            </button>
          </li>
        )
      );
    })}
  </ul>
);

const AT_ONCE = 2;

/** Two at a time, shuffled, with none told twice until they all have been, even from one visit to the next. */
function Facts({ lib }: { lib: Library }) {
  const all = useMemo(() => facts(lib, Date.now()), [lib]);
  const next = (told: string[]) => deal(all.map((f) => f.id), told, AT_ONCE);
  const [dealt, setDealt] = useState(() => next(factsTold()));
  const showing = dealt.show.flatMap((id) => all.find((f) => f.id === id) ?? []);
  // A CD was added or taken away, and what was being said is no longer so.
  const short = showing.length < Math.min(AT_ONCE, all.length);
  useEffect(() => {
    if (short) setDealt(next(dealt.told));
  });
  useEffect(() => setFactsTold(dealt.told), [dealt]);
  return (
    <section className="card facts">
      <div className="facts-top">
        <h2>Did you know?</h2>
        {all.length > AT_ONCE && <button onClick={() => setDealt(next(dealt.told))}>Tell me more</button>}
      </div>
      <div className="facts-now" aria-live="polite">
        {showing.map((f) => (
          <p className="fact" key={f.id}>
            <strong>{f.big}</strong> {f.text}
          </p>
        ))}
      </div>
    </section>
  );
}

const COLUMN = 130;

/** A column for each decade, and the CDs from the one that's pressed: the fullest, to begin with. */
function Decades({ lib, decades }: { lib: Library; decades: Summary["decades"] }) {
  const fullest = decades.reduce((m, d) => (d.count > m.count ? d : m));
  const [name, setName] = useState(fullest.name);
  const picked = decades.find((d) => d.name === name && d.count) ?? fullest;
  return (
    <section className="card">
      <h2>Decades</h2>
      <p className="card-note">When your albums first came out. Press one to see them.</p>
      <ul className="columns">
        {decades.map((d) => (
          <li key={d.name}>
            <button aria-label={`${d.name}: ${cds(d.count)}`} aria-pressed={d === picked} disabled={!d.count} onClick={() => setName(d.name)}>
              <span className="column-count">{d.count}</span>
              {d.count > 0 && <span className="column-bar" style={{ height: Math.max(4, (COLUMN * d.count) / fullest.count) }} />}
              <span className="column-name">{decades.length > 6 ? `${d.name.slice(2)}` : d.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <Covers key={picked.name} className="shelf" lib={lib} ids={picked.albums} />
    </section>
  );
}

const RING = 9;
const GAP = 3;

/** A ring for each genre, from the outside in: how far round it goes is its share of all the CDs. */
function Genres({ genres, all }: { genres: Tally[]; all: number }) {
  return (
    <section className="card">
      <h2>Genres</h2>
      <p className="card-note">The further round the ring, the more of your CDs.</p>
      <div className="genres">
        <svg className="disc" viewBox="0 0 200 200" aria-hidden="true">
          {genres.map((g, i) => {
            const r = 95 - i * (RING + GAP);
            const round = 2 * Math.PI * r;
            return (
              <g key={g.name} strokeWidth={RING} style={{ stroke: `var(--g${i + 1})` }}>
                <title>{`${g.name}: ${g.count} of ${cds(all)}`}</title>
                <circle cx="100" cy="100" r={r} strokeOpacity="0.16" />
                <circle cx="100" cy="100" r={r} strokeDasharray={`${(round * g.count) / all} ${round}`} transform="rotate(-90 100 100)" />
              </g>
            );
          })}
          <circle className="hole" cx="100" cy="100" r="14" strokeWidth="2" />
        </svg>
        <ul className="key">
          {genres.map((g, i) => (
            <li key={g.name}>
              <button onClick={() => go("albums", g.name)}>
                <i style={{ background: `var(--g${i + 1})` }} />
                <span className="key-name">{g.name}</span>
                <span className="key-count">{g.count}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Artists({ lib, artists }: { lib: Library; artists: Summary["topArtists"] }) {
  const most = artists[0]?.count ?? 1;
  return (
    <section className="card">
      <h2>Most CDs</h2>
      <ul className="bars">
        {artists.map((r) => (
          <li key={r.id}>
            <button onClick={() => go("artist", r.id)}>
              <ArtistPhoto artist={lib.artists[r.id]!} album={lib.albums[r.cover]} />
              <span className="bar-name">{r.name}</span>
              <span className="bar-count">{r.count}</span>
              <span className="bar-track" aria-hidden="true">
                <span style={{ width: `${(100 * r.count) / most}%` }} />
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
