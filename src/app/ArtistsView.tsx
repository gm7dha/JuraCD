import { useMemo, useState } from "react";

import { artistRows, byDate, hasDiscography, matches, removeArtist } from "../model/library";
import { plain } from "../model/text";
import type { Album, Kind } from "../model/types";
import { change, toast, useStore } from "../services/store";
import { checkArtists } from "../services/updates";
import { AlbumTile } from "./AlbumTile";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { back, go } from "./route";

export function ArtistsView() {
  const lib = useStore((s) => s.lib);
  const [typed, setTyped] = useState("");
  const rows = useMemo(() => artistRows(lib, Date.now()), [lib]);
  const shown = rows.filter((r) => plain(r.artist.name).includes(plain(typed)));
  if (!rows.length) {
    return (
      <div className="empty">
        <Icons.Artists size={72} />
        <h2>No artists yet</h2>
        <p>Each CD you add brings its artist here, with their other albums ready to tick off.</p>
        <button className="primary" onClick={() => go("add")}>
          Add a CD
        </button>
      </div>
    );
  }
  return (
    <>
      <div className="searchbar">
        <label className="search">
          <Icons.Search size={20} />
          <input type="search" placeholder="Search artists" aria-label="Search artists" value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
      </div>
      <ul className="artists">
        {shown.map(({ artist, owned, studio, studioOwned }) => (
          <li key={artist.id}>
            <button onClick={() => go("artist", artist.id)}>
              <span className="artist-cover">{owned[0] ? <Cover album={owned[0]} /> : <Icons.Artists />}</span>
              <span className="artist-name">
                <strong>{artist.name}</strong>
                <span>
                  {owned.length} {owned.length === 1 ? "CD" : "CDs"}
                  {hasDiscography(artist.id) && studio > 0 && `, ${studioOwned} of ${studio} studio albums`}
                </span>
                {hasDiscography(artist.id) && studio > 0 && (
                  <span className="bar" aria-hidden="true">
                    <span style={{ width: `${(100 * studioOwned) / studio}%` }} />
                  </span>
                )}
              </span>
              <Icons.Next size={18} />
            </button>
          </li>
        ))}
      </ul>
      {!shown.length && <p className="count">No artist matches “{typed}”.</p>}
    </>
  );
}

const KINDS: [Kind, string][] = [
  ["studio", "Studio albums"],
  ["ep", "EPs"],
  ["live", "Live"],
  ["compilation", "Compilations"],
  ["single", "Singles"],
  ["other", "Other"],
];

export function ArtistPage({ id }: { id: string }) {
  const lib = useStore((s) => s.lib);
  const checking = useStore((s) => s.checking);
  const [kind, setKind] = useState<Kind | "all">("studio");
  const [typed, setTyped] = useState("");
  const artist = lib.artists[id];
  const albums = useMemo(() => Object.values(lib.albums).filter((a) => a.artist === id).sort(byDate), [lib, id]);
  if (!artist || artist.removed) return <p className="count">This artist isn't in your library any more.</p>;

  const has = (k: Kind) => albums.some((a) => a.kind === k);
  const shownKind = kind !== "all" && !has(kind) ? "all" : kind;
  // Anything owned always shows, whichever kind is chosen, so nothing seems to have gone missing.
  const inKind = (a: Album) => shownKind === "all" || a.kind === shownKind;
  const wanted = albums.filter((a) => matches(lib, a, typed));
  const main = wanted.filter(inKind);
  const otherOwned = wanted.filter((a) => a.owned && !inKind(a));
  const owned = albums.filter((a) => a.owned).length;

  return (
    <>
      <p className="count">
        You have {owned} of {albums.length} listed. Tick the ones you own.
      </p>
      {albums.length > 12 && (
        <div className="searchbar">
          <label className="search">
            <Icons.Search size={20} />
            <input type="search" placeholder={`Search ${artist.name}`} aria-label="Search this artist's albums" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </label>
        </div>
      )}
      <div className="chips" role="group" aria-label="Which albums to show">
        {KINDS.filter(([k]) => has(k)).map(([k, name]) => (
          <button key={k} aria-pressed={shownKind === k} onClick={() => setKind(k)}>
            {name}
          </button>
        ))}
        <button aria-pressed={shownKind === "all"} onClick={() => setKind("all")}>
          All
        </button>
      </div>
      <div className="grid">
        {main.map((a) => (
          <AlbumTile key={a.id} album={a} showArtist={false} />
        ))}
      </div>
      {otherOwned.length > 0 && (
        <section>
          <h2 className="section-title">Also yours</h2>
          <div className="grid">
            {otherOwned.map((a) => (
              <AlbumTile key={a.id} album={a} showArtist={false} />
            ))}
          </div>
        </section>
      )}
      {hasDiscography(id) && !artist.full && owned > 0 && (
        <div className="empty small">
          <p>{checking ?? "Their other albums haven't been fetched yet."}</p>
          {!checking && (
            <button
              onClick={() =>
                void checkArtists().then((ok) => {
                  if (!ok) toast("Couldn't reach the music catalogue. Try again in a minute.");
                })
              }
            >
              Find their other albums
            </button>
          )}
        </div>
      )}
      {!owned && (
        <div className="empty small">
          <p>You don't have any of their CDs now, so JuraCD won't look for new ones.</p>
          <button
            onClick={() => {
              change((l) => removeArtist(l, id, Date.now()));
              toast(`${artist.name} has been taken out.`);
              back("artists");
            }}
          >
            Remove {artist.name}
          </button>
        </div>
      )}
    </>
  );
}
