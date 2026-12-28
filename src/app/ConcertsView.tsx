import { useEffect, useMemo, useState } from "react";

import { isoDay, longDate } from "../model/dates";
import { listGigs, nearby, type ListedGig, type Place, type TownChoice } from "../model/gigs";
import { findGigs, findTowns, useGigs, whereAmI } from "../services/gigs";
import { DISTANCES, setPlace, setWithin, useSettings } from "../services/settings";
import { useStore } from "../services/store";
import { ArtistPhoto } from "./Cover";
import { GigKey } from "./GigKey";
import { Icons } from "./icons";
import { NewSwitch } from "./NewSwitch";

/** Concerts coming up by artists the person has a CD of, near them. */
export function ConcertsView() {
  const { gigKey, place } = useSettings();
  const [moving, setMoving] = useState(false);
  return (
    <>
      <NewSwitch />
      {!gigKey ? (
        <div className="settings">
          <GigKey />
        </div>
      ) : !place || moving ? (
        <ChoosePlace
          onChosen={(p) => {
            setPlace(p);
            setMoving(false);
          }}
          onCancel={place ? () => setMoving(false) : undefined}
        />
      ) : (
        <Concerts place={place} onMove={() => setMoving(true)} />
      )}
    </>
  );
}

function ChoosePlace({ onChosen, onCancel }: { onChosen: (p: Place) => void; onCancel?: () => void }) {
  const [typed, setTyped] = useState("");
  const [towns, setTowns] = useState<TownChoice[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const trying = <T,>(what: Promise<T>, then: (got: T) => void) => {
    setBusy(true);
    setProblem(null);
    what.then(then, (e) => setProblem(e instanceof Error ? e.message : "That didn't work. Please try again.")).finally(() => setBusy(false));
  };
  return (
    <div className="add">
      <p>Where should the concerts be near? This stays on your device.</p>
      <div className="row">
        <button className="primary" disabled={busy} onClick={() => trying(whereAmI(), onChosen)}>
          Use my location
        </button>
        {onCancel && <button onClick={onCancel}>Cancel</button>}
      </div>
      <form
        className="type"
        onSubmit={(e) => {
          e.preventDefault();
          (document.activeElement as HTMLElement | null)?.blur();
          trying(findTowns(typed.trim()), setTowns);
        }}
      >
        <input type="search" aria-label="Town or city" placeholder="Or type a town or city" enterKeyHint="search" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
        <button type="submit" disabled={!typed.trim() || busy}>
          Find
        </button>
      </form>
      {problem && <p className="note">{problem}</p>}
      {towns && !towns.length && <p className="count">No UK town or city found with that name.</p>}
      <ul className="found">
        {towns?.map((t) => (
          <li key={t.id}>
            <button onClick={() => onChosen({ name: t.name, lat: t.lat, lon: t.lon })}>
              <span>
                <strong>{t.name}</strong>
                {t.county && <span>{t.county}</span>}
              </span>
              <Icons.Next size={20} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Concerts({ place, onMove }: { place: Place; onMove: () => void }) {
  const lib = useStore((s) => s.lib);
  const { kept, checking, problem } = useGigs();
  const within = useSettings((s) => s.within);
  const all = useMemo(() => listGigs(lib, kept, place, isoDay(Date.now())), [lib, kept, place]);
  const shown = nearby(all, within);
  const further = all.length - shown.length;

  useEffect(() => void findGigs(), []);

  return (
    <div className="concerts">
      <div className="count-row">
        <label className="sort">
          <span>Within</span>
          <select value={within} onChange={(e) => setWithin(Number(e.target.value))}>
            {DISTANCES.map((d) => (
              <option key={d} value={d}>
                {d ? `${d} miles` : "Anywhere in the UK"}
              </option>
            ))}
          </select>
        </label>
        <button onClick={onMove}>{place.name || "My location"}</button>
      </div>
      <div className="check">
        <p className="count" role="status">
          {checking ? (checking.of ? `Looking for concerts: ${checking.done} of ${checking.of} artists…` : "Looking for concerts…") : `${shown.length} ${shown.length === 1 ? "concert" : "concerts"} by your artists.`}
        </p>
        <button disabled={!!checking} onClick={() => void findGigs(true)}>
          Check now
        </button>
      </div>
      {problem && <p className="note">{problem}</p>}
      <ul className="news">
        {shown.map((g) => (
          <Concert key={g.id} gig={g} />
        ))}
      </ul>
      {!shown.length && !checking && !problem && (
        <div className="empty small">
          <Icons.Ticket size={56} />
          <h2>{within ? "None near you just now" : "None just now"}</h2>
          <p>JuraCD looks again each day when you open this page.</p>
        </div>
      )}
      {further > 0 && (
        <p className="count">
          {further} {shown.length ? "more " : ""}further away.{" "}
          <button className="link" onClick={() => setWithin(0)}>
            Show {further === 1 ? "it" : "them"}
          </button>
        </p>
      )}
      <p className="card-note">Listings from Ticketmaster. Others may sell tickets for concerts that aren't here.</p>
    </div>
  );
}

function Concert({ gig }: { gig: ListedGig }) {
  const first = gig.artists[0]!;
  const albums = useStore((s) => s.lib.albums);
  const album = useMemo(() => Object.values(albums).find((a) => a.owned && a.artist === first.id), [albums, first.id]);
  const day = new Date(`${gig.date}T12:00`).toLocaleDateString("en-GB", { weekday: "long" });
  const names = gig.artists.map((a) => a.name).join(", ");
  const where = [gig.venue, gig.city].filter(Boolean).join(", ");
  const sale = gig.onSale && gig.onSale > isoDay(Date.now()) ? `On sale ${longDate(gig.onSale)}` : null;
  return (
    <li>
      <a className="news-open" href={gig.url} target="_blank" rel="noreferrer">
        <ArtistPhoto artist={first} album={album} />
        <span>
          <strong>{names}</strong>
          {gig.name.toLowerCase() !== names.toLowerCase() && <span>{gig.name}</span>}
          <span>
            {day} {longDate(gig.date)}
            {gig.time && `, ${gig.time}`}
          </span>
          <span>
            {where}
            {gig.miles !== undefined && ` (${gig.miles < 1.5 ? "1 mile" : `${Math.round(gig.miles)} miles`})`}
          </span>
          {(gig.postponed || sale) && <em>{gig.postponed ? "Postponed: check for a new date" : sale}</em>}
        </span>
        <Icons.Next size={20} />
      </a>
    </li>
  );
}
