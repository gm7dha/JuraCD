import { useEffect, useMemo, useState } from "react";

import { byDate, hasDiscography, pickedAlbum, removeArtist, search, setArtistPhoto } from "../model/library";
import type { Album, Kind } from "../model/types";
import { commonsPage, photosOf } from "../services/commons";
import { peekAt, usePeeking } from "../services/peek";
import { change, toast, useArtistPhoto, useStore } from "../services/store";
import { checkArtists } from "../services/updates";
import { AlbumTile } from "./AlbumTile";
import { ChoosePicture } from "./ChoosePicture";
import { ArtistPhoto } from "./Cover";
import { Icons } from "./icons";
import { back } from "./route";
import { SearchBox } from "./SearchBox";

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
  const [choosing, setChoosing] = useState(false);
  const peek = useStore((s) => s.peek);
  const peeking = usePeeking((s) => s[id]);
  const known = lib.artists[id];
  /** In the library, rather than only being looked at. */
  const listed = !!known && !known.removed;
  const artist = listed ? known : peek.artists[id];
  const albums = useMemo(() => {
    const from = listed ? lib : peek;
    // An album by two artists may be listed under the other one.
    return Object.values(from.albums).filter((a) => a.artist === id).map((a) => lib.albums[a.id] ?? a).sort(byDate);
  }, [lib, peek, listed, id]);
  useEffect(() => {
    if (!listed) void peekAt(id);
  }, [id, listed]);
  if (!artist || (!listed && !artist.full)) return <Peeking failed={peeking ?? null} again={() => void peekAt(id)} />;

  const has = (k: Kind) => albums.some((a) => a.kind === k);
  const shownKind = kind !== "all" && !has(kind) ? "all" : kind;
  // Anything owned always shows, whichever kind is chosen, so nothing seems to have gone missing.
  const inKind = (a: Album) => shownKind === "all" || a.kind === shownKind;
  const found = search(lib, albums, typed);
  const wanted = albums.filter((a) => found.albums.has(a.id));
  const main = wanted.filter(inKind);
  const otherOwned = wanted.filter((a) => a.owned && !inKind(a));
  const owned = albums.filter((a) => a.owned).length;
  const wished = albums.filter((a) => a.wanted).length;
  const shown = artist.photo ? undefined : (artist.picked ?? artist.picture);
  const file = pickedAlbum(artist) ? undefined : shown;

  return (
    <>
      <div className="artist-top">
        <ArtistPhoto artist={artist} album={albums.find((a) => a.owned)} />
        <div>
          <p>
            {owned ? `You have ${owned} of ${albums.length} listed.` : "You don't have any of their CDs yet."} Tick the ones you own, or tap a heart to put one on your wish list.
          </p>
          {listed && !choosing && <button onClick={() => setChoosing(true)}>Change photo</button>}
          {file && (
            <a className="credit" href={commonsPage(file)} target="_blank" rel="noreferrer">
              Photo credit
            </a>
          )}
        </div>
      </div>
      {choosing && (
        <ChoosePicture
          what="photos"
          find={() => photosOf(id, artist.name).then((all) => all.map((p) => ({ id: p.file, url: p.url, name: p.file.replace(/\.\w+$/, "") })))}
          covers={albums}
          chosen={shown}
          onChoose={(picked) => change((l) => setArtistPhoto(l, id, { picked }, Date.now()))}
          onOwn={(photo) => useArtistPhoto(id, photo)}
          usual={artist.photo || artist.picked ? { name: "Use the usual photo", go: () => change((l) => setArtistPhoto(l, id, {}, Date.now())) } : undefined}
          onClose={() => setChoosing(false)}
        />
      )}
      {albums.length > 12 && (
        <div className="searchbar">
          <SearchBox name="Search this artist's albums" placeholder={`Search ${artist.name}`} value={typed} onChange={setTyped} />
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
      {hasDiscography(id) && listed && !artist.full && owned + wished > 0 && (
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
      {listed && !owned && !wished && (
        <div className="empty small">
          <p>None of their CDs are yours or on your wish list, so JuraCD won't look for new ones.</p>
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

function Peeking({ failed, again }: { failed: string | null; again: () => void }) {
  return failed ? (
    <div className="empty small">
      <p>{failed}</p>
      <button onClick={again}>Try again</button>
    </div>
  ) : (
    <div className="busy" role="status">
      <span className="spin">
        <Icons.Disc size={40} />
      </span>
      <p>Finding their albums…</p>
    </div>
  );
}
