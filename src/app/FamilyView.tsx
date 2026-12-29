import { useEffect, useMemo, useRef, useState } from "react";

import { drawFamily, familyOf, mostConnected, stillToLookUp, tieWords, TIE_KINDS, type Family, type Kin, type TieKind } from "../model/family";
import { artistRows } from "../model/library";
import type { Album } from "../model/types";
import { useStore } from "../services/store";
import { ArtistPhoto } from "./Cover";
import { go } from "./route";

const KINDS: Record<TieKind, string> = { band: "In both bands", guest: "Plays on their CDs", desk: "Producer, mixer, songwriter…" };
const colour = (kind: TieKind) => `var(--g${TIE_KINDS.indexOf(kind) + 1})`;

/** How the artists connect. `id` = the one in the middle; the best connected to begin with. */
export function FamilyView({ id }: { id: string }) {
  const lib = useStore((s) => s.lib);
  const family = useMemo(() => familyOf(lib), [lib]);
  const rows = useMemo(() => artistRows(lib, Date.now()).filter((r) => r.owned.length), [lib]);
  const first = useMemo(() => new Map(rows.map((r) => [r.artist.id, r.owned[0]!])), [rows]);
  const waiting = stillToLookUp(lib);
  const still = waiting > 0 && <p className="count">{waiting === 1 ? "Still finding out who's on 1 of your CDs." : `Still finding out who's on ${waiting} of your CDs.`}</p>;

  // Asked for somebody with no connections (yet): they're shown on their own.
  const middle = id && first.has(id) ? id : mostConnected(family);
  if (!middle) {
    return (
      <div className="empty small">
        <p>None of your artists are connected yet. As you add CDs, this shows who shares band members, guests and producers.</p>
        {still}
      </div>
    );
  }
  const name = (of: string) => lib.artists[of]?.name ?? "";
  const kin = family.get(middle) ?? [];
  return (
    <div className="family">
      <div className="family-top">
        <label className="sort">
          <span>Middle:</span>
          <select value={middle} onChange={(e) => go("family", e.target.value)}>
            {rows
              .filter((r) => family.has(r.artist.id) || r.artist.id === middle)
              .map((r) => (
                <option key={r.artist.id} value={r.artist.id}>
                  {r.artist.name}
                </option>
              ))}
          </select>
        </label>
        <button onClick={() => go("artist", middle)}>See their CDs</button>
      </div>
      {still}
      {kin.length > 0 ? (
        <>
          <section className="card family-card">
            <Tree family={family} middle={middle} covers={first} />
            <ul className="family-key">
              {TIE_KINDS.map((k) => (
                <li key={k}>
                  <i style={{ background: colour(k) }} /> {KINDS[k]}
                </li>
              ))}
            </ul>
          </section>
          <section>
            <h2 className="section-title">{kin.length === 1 ? "1 connection" : `${kin.length} connections`}</h2>
            <ul className="kin">
              {kin.map((k) => (
                <Connection key={k.id} kin={k} here={name(middle)} there={name(k.id)} cover={first.get(k.id)} />
              ))}
            </ul>
          </section>
        </>
      ) : (
        <div className="empty small">
          <p>Nobody on your {name(middle)} CDs turns up on any of your others yet.</p>
        </div>
      )}
    </div>
  );
}

/** The drawing: press an artist to put them in the middle. */
function Tree({ family, middle, covers }: { family: Family; middle: string; covers: Map<string, Album> }) {
  const lib = useStore((s) => s.lib);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const watch = new ResizeObserver(([e]) => e && setWidth(Math.round(e.contentRect.width)));
    watch.observe(ref.current!);
    return () => watch.disconnect();
  }, []);
  const height = width < 700 ? 450 : 620;
  const { nodes, lines } = useMemo(() => drawFamily(family, middle, width, height), [family, middle, width, height]);
  const at = new Map(nodes.map((n) => [n.id, n]));
  return (
    <div className="tree" ref={ref} style={{ height }}>
      {width > 0 && (
        <>
          <svg width={width} height={height} aria-hidden="true">
            {lines.map((l) => {
              const [a, b] = [at.get(l.from)!, at.get(l.to)!];
              // Bent a little, like a branch.
              const [mx, my] = [(a.x + b.x) / 2 - (b.y - a.y) * 0.12, (a.y + b.y) / 2 + (b.x - a.x) * 0.12];
              return (
                <path
                  key={`${l.from}/${l.to}`}
                  d={`M${a.x} ${a.y}Q${mx} ${my} ${b.x} ${b.y}`}
                  style={{ stroke: colour(l.kind) }}
                  strokeWidth={Math.min(7, 1.5 + l.people)}
                  strokeOpacity={at.get(l.to)!.ring === 2 ? 0.45 : 1}
                />
              );
            })}
          </svg>
          {nodes.map((n) => (
            <button
              key={n.id}
              className={`node ring${n.ring}`}
              style={{ left: n.x, top: n.y }}
              aria-label={n.ring ? `Put ${lib.artists[n.id]!.name} in the middle` : `${lib.artists[n.id]!.name}: see their CDs`}
              onClick={() => go(n.ring ? "family" : "artist", n.id)}
            >
              <ArtistPhoto artist={lib.artists[n.id]!} album={covers.get(n.id)} />
              <span>{lib.artists[n.id]!.name}</span>
            </button>
          ))}
        </>
      )}
    </div>
  );
}

const MOST_TIES = 5;

/** One artist, and in words who links them to the one in the middle. */
function Connection({ kin, here, there, cover }: { kin: Kin; here: string; there: string; cover?: Album }) {
  const artist = useStore((s) => s.lib.artists[kin.id]);
  const more = kin.ties.length - MOST_TIES;
  if (!artist) return null;
  return (
    <li>
      <button onClick={() => go("family", kin.id)}>
        <ArtistPhoto artist={artist} album={cover} />
        <span className="kin-text">
          <strong>{there}</strong>
          {kin.ties.slice(0, MOST_TIES).map((t) => (
            <span key={t.person} className="tie">
              <i style={{ background: colour(t.kind) }} />
              <span>
                <b>{t.person}</b> {tieWords(t, here, there)}
              </span>
            </span>
          ))}
          {more > 0 && <span className="tie-more">and {more} more</span>}
        </span>
      </button>
    </li>
  );
}
