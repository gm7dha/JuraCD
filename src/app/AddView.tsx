import { useEffect, useRef, useState, type FormEvent } from "react";

import { longDate, isoDay, yearOf } from "../model/dates";
import { artistNamed, ownedAlready } from "../model/library";
import { isSure, type Candidate } from "../model/match";
import { unsettled } from "../model/stack";
import type { Album, FoundAlbum, FoundArtist } from "../model/types";
import { albumsBy, identify, lookUp, preparePhoto, type Photo } from "../services/identify";
import { peekArtist } from "../services/peek";
import { useSettings } from "../services/settings";
import { useStack } from "../services/stack";
import { useSuggestions, type Suggesting } from "../services/suggest";
import { addAlbum, toast, useStore, wish } from "../services/store";
import { checkArtists } from "../services/updates";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { ListenInList } from "./ListenLink";
import { go, openAlbum } from "./route";
import { SearchBox } from "./SearchBox";

type Stage = { at: "start" } | { at: "busy"; saying: string } | { at: "choose"; candidates: Candidate[]; note?: string; artist?: FoundArtist };

const said = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Please try again.");
/** Matches shown before "Show more". */
const FEW = 6;

export function AddView({ search }: { search: string }) {
  const googleKey = useSettings((s) => s.googleKey);
  const claudeKey = useSettings((s) => s.claudeKey);
  const [stage, setStage] = useState<Stage>({ at: "start" });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [preview, setPreview] = useState<{ of: Photo; url: string } | null>(null);
  const [waiting, setWaiting] = useState<File[]>([]);
  const [typed, setTyped] = useState(search);
  /** What was typed when Find was last pressed, or a suggestion taken. */
  const [looked, setLooked] = useState(search);
  const [byHand, setByHand] = useState(false);
  const [added, setAdded] = useState<FoundAlbum | null>(null);
  const suggesting = typed !== looked && stage.at !== "busy" && typed.trim().length > 1;
  const suggestions = useSuggestions(suggesting ? typed : "", { albums: true });
  // Each new photo or search makes answers still on their way out of date.
  const turn = useRef(0);

  useEffect(() => () => void turn.current++, []);
  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo.picture);
    setPreview({ of: photo, url });
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  useEffect(() => {
    if (search) void find(search, null);
  }, []);

  async function work(job: (mine: () => boolean) => Promise<Stage>) {
    const n = ++turn.current;
    const mine = () => turn.current === n;
    setByHand(false);
    setAdded(null);
    setStage({ at: "busy", saying: "Getting ready…" });
    let next: Stage;
    try {
      next = await job(mine);
    } catch (e) {
      next = { at: "choose", candidates: [], note: said(e) };
    }
    if (mine()) setStage(next);
  }

  const takePhotos = (files: File[]) => {
    const [first, ...rest] = files;
    setWaiting(rest);
    setTyped("");
    setLooked("");
    setPhoto(null);
    if (!first) return;
    void work(async (mine) => {
      const ready = await preparePhoto(first);
      if (mine()) setPhoto(ready);
      const r = await identify(ready, { googleKey, claudeKey }, (saying) => mine() && setStage({ at: "busy", saying }));
      if (mine()) setPhoto(r.photo);
      return { at: "choose", candidates: r.candidates, note: r.note };
    });
  };

  const searching = (withPhoto: Photo | null): Stage => ({ at: "busy", saying: withPhoto ? "Searching, and comparing covers with your photo…" : "Searching…" });
  const find = (text: string, withPhoto: Photo | null) => {
    setLooked(text);
    return work(async (mine) => {
      if (mine()) setStage(searching(withPhoto));
      const { candidates, near } = await lookUp(text, withPhoto);
      return { at: "choose", candidates, note: near ? `Nothing's spelt quite like “${text}”, so here's the nearest.` : undefined };
    });
  };

  const take = (name: string) => {
    (document.activeElement as HTMLElement | null)?.blur();
    setTyped(name);
    setLooked(name);
  };
  const takeAlbum = (album: FoundAlbum) => {
    take(album.title);
    void work(async () => ({ at: "choose", candidates: [{ album, text: 1 }] }));
  };
  const takeArtist = (artist: FoundArtist) => {
    take(artist.name);
    void work(async (mine) => {
      if (mine()) setStage(searching(photo));
      return { at: "choose", candidates: await albumsBy(artist, photo), artist };
    });
  };

  const reset = () => {
    turn.current++;
    setPhoto(null);
    setTyped("");
    setLooked("");
    setByHand(false);
    setStage({ at: "start" });
  };

  const add = (album: FoundAlbum) => {
    const had = useStore.getState().lib.albums[album.id]?.owned;
    addAlbum(album, photo?.square ?? null);
    toast(had ? `You already had ${album.title}.` : `${album.title} is in your library.`);
    void checkArtists();
    if (waiting.length) takePhotos(waiting);
    else {
      reset();
      setAdded(album);
    }
  };

  const typeBox = (
    <form
      className="type"
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        if (!typed.trim()) return;
        (document.activeElement as HTMLElement | null)?.blur();
        const text = typed.trim();
        setTyped(text);
        void find(text, photo);
      }}
    >
      <SearchBox
        name="Artist, album or barcode"
        placeholder="Artist, album or barcode"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        value={typed}
        onChange={setTyped}
      />
      <button type="submit" disabled={!typed.trim() || stage.at === "busy"}>
        Find
      </button>
    </form>
  );

  const typing = (
    <>
      {typeBox}
      {suggesting && <Suggested {...suggestions} onAlbum={takeAlbum} onArtist={takeArtist} />}
    </>
  );

  return (
    <div className="add">
      {stage.at === "start" && (
        <>
          {/* Out of the way while typing, so the suggestions aren't under the keyboard. */}
          {added && !suggesting && (
            <div className="added">
              <Cover album={{ ...added, owned: true }} />
              <p>
                <strong>{added.title}</strong> is in your library.
                <button className="link" onClick={() => go("artist", added.artistId)}>
                  See {added.artistName}
                </button>
              </p>
            </div>
          )}
          {!suggesting && <PhotoButtons onPhotos={takePhotos} again={!!added} />}
          {!suggesting && <StackButton />}
          {!suggesting && <p className="or">or type it</p>}
          {typing}
        </>
      )}

      {/* Only ever the photo in hand: the last one's address has already been let go. */}
      {stage.at !== "start" && photo && preview?.of === photo && <img className="photo" src={preview.url} alt="Your photo" />}
      {stage.at === "busy" && (
        <div className="busy" role="status">
          <span className="spin">
            <Icons.Disc size={40} />
          </span>
          <p>{stage.saying}</p>
          <button onClick={reset}>Stop</button>
        </div>
      )}
      {stage.at === "choose" && !byHand && (
        <>
          {!suggesting && <Choices key={turn.current} stage={stage} hasPhoto={!!photo} onAdd={add} />}
          <div className="not-right">
            <p>
              {stage.candidates.length ? "Not the right one?" : null}{" "}
              {photo ? "Type the artist's name and JuraCD will compare your photo with all their covers." : "Try different words."}
            </p>
            {typing}
            {photo && !googleKey && !claudeKey && (
              <p>
                JuraCD can only read the words on a cover by itself.{" "}
                <button className="link" onClick={() => go("settings", "covers")}>
                  Turn on free picture recognition
                </button>{" "}
                for covers with few words or none.
              </p>
            )}
            <div className="row">
              <button onClick={() => setByHand(true)}>Add it by hand</button>
              <button onClick={() => (waiting.length ? takePhotos(waiting) : reset())}>
                {waiting.length ? `Skip to the next photo (${waiting.length} left)` : "Start again"}
              </button>
            </div>
          </div>
        </>
      )}
      {stage.at === "choose" && byHand && <ByHand start={typed} onAdd={add} onBack={() => setByHand(false)} />}
    </div>
  );
}

/** The way to scan many, and a reminder of any that still need something. */
function StackButton() {
  const left = useStack((s) => unsettled(s.stack).length);
  return (
    <button className="wide to-stack" onClick={() => go("stack")}>
      <Icons.Barcode /> Scan a stack of CDs{left > 0 && ` (${left} to sort out)`}
    </button>
  );
}

/** What's likely meant by what's been typed so far. */
function Suggested({
  artists,
  albums,
  busy,
  failed,
  onAlbum,
  onArtist,
}: Suggesting & { onAlbum: (a: FoundAlbum) => void; onArtist: (a: FoundArtist) => void }) {
  const lib = useStore((s) => s.lib);
  return (
    <>
      <ul className="found" aria-label="Suggestions">
        {artists.map((a) => (
          <li key={a.id}>
            <button onClick={() => onArtist(a)}>
              <span>
                <strong>{a.name}</strong>
                <span>All their albums</span>
              </span>
              <Icons.Next size={20} />
            </button>
          </li>
        ))}
        {albums.map((a) => (
          <li key={a.id}>
            <button onClick={() => onAlbum(a)}>
              <Cover album={{ ...a, ...lib.albums[a.id], owned: false }} />
              <span>
                <strong>{a.title}</strong>
                <span>{[a.artistName, yearOf(a.date)].filter(Boolean).join(", ")}</span>
                {ownedAlready(lib, a) && <span className="have">You already have this one</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {busy && (
        <p className="count find-hint" role="status">
          Searching…
        </p>
      )}
      {!busy && !artists.length && !albums.length && (
        <p className="count find-hint">{failed ?? "No suggestions. Press Find to search for it just as it's typed."}</p>
      )}
    </>
  );
}

function PhotoButtons({ onPhotos, again }: { onPhotos: (files: File[]) => void; again: boolean }) {
  const taken = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (files.length) onPhotos(files);
  };
  return (
    <>
      <label className="shoot">
        <Icons.Camera size={44} />
        <strong>{again ? "Photograph another CD" : "Photograph a CD"}</strong>
        <span>Fill the picture with the front cover, straight on. The barcode on the back works too.</span>
        <input type="file" accept="image/*" capture="environment" onChange={taken} />
      </label>
      <label className="button wide">
        Choose photos you've already taken
        <input type="file" accept="image/*" multiple onChange={taken} />
      </label>
    </>
  );
}

function Choices({ stage, hasPhoto, onAdd }: { stage: Extract<Stage, { at: "choose" }>; hasPhoto: boolean; onAdd: (a: FoundAlbum) => void }) {
  const [all, setAll] = useState(false);
  const lib = useStore((s) => s.lib);
  const { albums } = lib;
  const { candidates, note, artist } = stage;
  const sure = hasPhoto && isSure(candidates);
  const [first] = candidates;
  const mine = first && (sure || candidates.length === 1) ? ownedAlready(lib, first.album) : undefined;
  if (mine) return <Yours album={mine} />;
  const shown = all ? candidates : candidates.slice(0, sure ? 1 : FEW);
  return (
    <>
      {note && <p className="note">{note}</p>}
      <h2>
        {!candidates.length
          ? hasPhoto
            ? "Couldn't tell which CD this is"
            : "Nothing found"
          : sure || candidates.length === 1
            ? "Is this it?"
            : "Which one is it?"}
      </h2>
      {artist && (
        <button
          className="link artist-link"
          onClick={() => {
            peekArtist(artist);
            go("artist", artist.id);
          }}
        >
          See all about {artist.name}
        </button>
      )}
      <ul className="choices">
        {shown.map(({ album }) => (
          <li key={album.id} className={sure ? "sure" : ""}>
            <Cover album={{ ...album, owned: albums[album.id]?.owned ?? false }} />
            <div className="choice-body">
              <span className="choice-text">
                <strong>{album.title}</strong>
                <span>{album.artistName}</span>
                <span>{[yearOf(album.date), album.kind === "studio" ? "" : KIND_NAMES[album.kind]].filter(Boolean).join(", ")}</span>
                {ownedAlready(lib, album) && <span className="have">You already have this one</span>}
                {albums[album.id]?.wanted && <span className="have">{albums[album.id]?.ordered ? "Ordered" : "On your wish list"}</span>}
              </span>
              <span className="choice-actions">
                {!ownedAlready(lib, album) && (
                  <>
                    <button className="primary" onClick={() => onAdd(album)} aria-label={`Add ${album.title} by ${album.artistName}`}>
                      Add
                    </button>
                    {!albums[album.id]?.ordered && (
                      <button
                        aria-pressed={!!albums[album.id]?.wanted}
                        aria-label={`Wish for ${album.title} by ${album.artistName}`}
                        onClick={() => {
                          const wanted = !albums[album.id]?.wanted;
                          wish(album.id, wanted, album);
                          toast(wanted ? `${album.title} is on your wish list.` : `${album.title} is off your wish list.`);
                          void checkArtists();
                        }}
                      >
                        <Icons.Heart size={20} /> Wish list
                      </button>
                    )}
                  </>
                )}
                <ListenInList album={album} many={candidates.filter((c) => c.album.artistId === album.artistId).length > 2} />
              </span>
            </div>
          </li>
        ))}
      </ul>
      {shown.length < candidates.length && (
        <button className="wide" onClick={() => setAll(true)}>
          Show {candidates.length - shown.length} more
        </button>
      )}
    </>
  );
}

/** The warning, for standing in a shop with a CD in one hand. */
function Yours({ album }: { album: Album }) {
  const artist = useStore((s) => s.lib.artists[album.artist]?.name);
  const copy = [album.bought && `From ${album.bought}`, album.price, album.condition].filter(Boolean).join(", ");
  return (
    <div className="yours" role="alert">
      <h2>You already have this CD</h2>
      <Cover album={album} />
      <p>
        <strong>{album.title}</strong>
        <span>{artist}</span>
        {album.ownedAt && <span>Added {longDate(isoDay(album.ownedAt))}</span>}
        {copy && <span>{copy}</span>}
      </p>
      <button onClick={() => openAlbum(album.id)}>See your copy</button>
    </div>
  );
}

const KIND_NAMES = { studio: "Studio album", ep: "EP", live: "Live", compilation: "Compilation", single: "Single", other: "Other" };

function ByHand({ start, onAdd, onBack }: { start: string; onAdd: (a: FoundAlbum) => void; onBack: () => void }) {
  const [artist, setArtist] = useState("");
  const [title, setTitle] = useState(start);
  const [year, setYear] = useState("");
  const lib = useStore((s) => s.lib);
  const names = lib.artists;
  const mine = ownedAlready(lib, { id: "own-", title, artistName: artist });
  return (
    <form
      className="by-hand"
      onSubmit={(e) => {
        e.preventDefault();
        const name = artist.trim();
        const known = artistNamed(useStore.getState().lib, name);
        onAdd({
          id: `own-${crypto.randomUUID()}`,
          title: title.trim(),
          date: /^\d{4}$/.test(year) ? year : "",
          kind: "studio",
          artistId: known?.id ?? `own-${crypto.randomUUID()}`,
          artistName: known?.name ?? name,
          artistSort: known?.sort ?? name.replace(/^The (.+)$/i, "$1, The"),
        });
      }}
    >
      <h2>Add it by hand</h2>
      <label>
        Artist
        <input required list="artist-names" value={artist} onChange={(e) => setArtist(e.target.value)} />
        <datalist id="artist-names">
          {Object.values(names)
            .filter((a) => !a.removed)
            .map((a) => (
              <option key={a.id} value={a.name} />
            ))}
        </datalist>
      </label>
      <label>
        Album
        <input required value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Year (if you know it)
        <input inputMode="numeric" pattern="\d{4}" maxLength={4} title="Four digits, like 1995" value={year} onChange={(e) => setYear(e.target.value)} />
      </label>
      {mine && (
        <p className="note">
          You already have {mine.title} by {names[mine.artist]?.name}.
        </p>
      )}
      <div className="row">
        <button type="submit" className="primary" disabled={!artist.trim() || !title.trim()}>
          {mine ? "Add another copy" : "Add"}
        </button>
        <button type="button" onClick={onBack}>
          Back
        </button>
      </div>
    </form>
  );
}
