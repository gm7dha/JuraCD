import { useMemo } from "react";

import { inMoney, summarise, type Tally } from "../model/summary";
import { useStore } from "../services/store";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { go } from "./route";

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
      <dl className="figures">
        <Figure name={s.cds === 1 ? "CD" : "CDs"} value={String(s.cds)} />
        <Figure name={s.artists === 1 ? "artist" : "artists"} value={String(s.artists)} />
        {s.priced > 0 && <Figure name="spent" value={inMoney(s.spent)} />}
        {s.priced > 1 && <Figure name="average price" value={inMoney(Math.round((100 * s.spent) / s.priced) / 100)} />}
      </dl>
      <p className="count">
        {!s.priced
          ? "Fill in the price on a CD's page to see what you've spent."
          : s.priced < s.cds
            ? `Spending counts the ${s.priced} of your ${s.cds} CDs with a price in pounds.`
            : "Every CD has its price filled in."}
      </p>
      <div className="tallies">
        <Bars title="Most CDs" rows={s.topArtists} onTap={(r) => go("artist", r.id)} />
        <Bars title="Genres" rows={s.genres} onTap={(r) => go("albums", r.name)} />
        <Bars title="Decades" rows={s.decades} />
      </div>
    </>
  );
}

const Figure = ({ name, value }: { name: string; value: string }) => (
  <div>
    <dt>{name}</dt>
    <dd>{value}</dd>
  </div>
);

/** A bar for each, with its number beside it. */
function Bars<T extends Tally>({ title, rows, onTap }: { title: string; rows: T[]; onTap?: (row: T) => void }) {
  if (!rows.length) return null;
  const most = Math.max(...rows.map((r) => r.count));
  return (
    <section>
      <h2 className="section-title">{title}</h2>
      <ul className="bars">
        {rows.map((r) => {
          const inside = (
            <>
              <span className="bar-name">{r.name}</span>
              <span className="bar-track" aria-hidden="true">
                {r.count > 0 && <span style={{ width: `${(100 * r.count) / most}%` }} />}
              </span>
              <span className="bar-count">{r.count}</span>
            </>
          );
          return <li key={r.name}>{onTap ? <button onClick={() => onTap(r)}>{inside}</button> : <div>{inside}</div>}</li>;
        })}
      </ul>
    </section>
  );
}
