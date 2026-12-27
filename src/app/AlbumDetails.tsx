import { useEffect, useState, type ReactNode } from "react";

import { isEmpty, trackTime } from "../model/details";
import type { Album, Person, Track } from "../model/types";
import { getDetails } from "../services/details";
import { go } from "./route";

/** Names that search the library when tapped: what else is this producer on? */
function Names({ people }: { people: Person[] }) {
  return (
    <>
      {people.map((p, i) => (
        <span key={p.name}>
          {i > 0 && ", "}
          <button className="link" onClick={() => go("library", p.name)}>
            {p.name}
          </button>
          {p.plays.length > 0 && <span className="muted"> ({p.plays.join(", ")})</span>}
        </span>
      ))}
    </>
  );
}

const just = (names: string[]): Person[] => names.map((name) => ({ name, plays: [] }));

/** Who's on a CD, who made it, and its songs; fetched the first time it's opened. `children` go between the people and the songs. */
export function AlbumDetails({ album, children }: { album: Album; children: ReactNode }) {
  const [failed, setFailed] = useState<string | null>(null);
  const wanted = !album.detailed && !album.id.startsWith("own-");
  const fetchThem = () => {
    setFailed(null);
    getDetails(album.id).catch((e) => setFailed(e instanceof Error ? e.message : "The details couldn't be fetched."));
  };
  useEffect(() => {
    if (wanted) fetchThem();
  }, [wanted]);

  const d = album.details;
  if (!d || isEmpty(d)) {
    return (
      <>
        {!album.id.startsWith("own-") && (
          <p className="details-wait">
            {failed ?? (wanted ? "Finding who's on it and its songs…" : "The music catalogue has no credits or songs for this one yet.")}{" "}
            {failed && (
              <button className="link" onClick={fetchThem}>
                Try again
              </button>
            )}
          </p>
        )}
        {children}
      </>
    );
  }

  const discs = [...new Set(d.tracks.map((t) => t.disc))];
  return (
    <div className="details">
      <dl>
        {d.members.length > 0 && (
          <>
            <dt>Band</dt>
            <dd>
              <Names people={d.members} />
            </dd>
          </>
        )}
        {d.guests.length > 0 && (
          <>
            <dt>{d.members.length ? "Guests" : "Musicians"}</dt>
            <dd>
              <Names people={d.guests} />
            </dd>
          </>
        )}
        {d.crew.map((c) => (
          <div key={c.job} className="pair">
            <dt>{c.job}</dt>
            <dd>
              <Names people={just(c.names)} />
            </dd>
          </div>
        ))}
        {d.labels.length > 0 && (
          <>
            <dt>Label</dt>
            <dd>
              <Names people={just(d.labels)} />
              {d.number && <span className="muted"> {d.number}</span>}
            </dd>
          </>
        )}
        {d.genres.length > 0 && (
          <>
            <dt>Genre</dt>
            <dd>
              <Names people={just(d.genres)} />
            </dd>
          </>
        )}
      </dl>
      {children}
      {discs.map((disc) => (
        <div key={disc ?? 0}>
          <h3>{disc ? `Disc ${disc}` : "Songs"}</h3>
          <Songs tracks={d.tracks.filter((t) => t.disc === disc)} />
        </div>
      ))}
    </div>
  );
}

const Songs = ({ tracks }: { tracks: Track[] }) => (
  <ol className="songs">
    {tracks.map((t, i) => (
      <li key={i}>
        <span>{t.title}</span>
        {t.seconds && <span className="muted">{trackTime(t.seconds)}</span>}
      </li>
    ))}
  </ol>
);
