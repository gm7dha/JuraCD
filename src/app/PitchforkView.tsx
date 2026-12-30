import { useEffect, useMemo, useState, type ChangeEvent } from "react";

import { isUpcoming } from "../model/dates";
import { ownedAlready } from "../model/library";
import { sections, shortTitle, tipKey, type Pick } from "../model/pitchfork";
import { findAlbums, removePick, takePictures, takeText, usePitchfork } from "../services/pitchfork";
import { albumIn, toast, useStore } from "../services/store";
import { checkArtists } from "../services/updates";
import { AlbumTile } from "./AlbumTile";
import { Icons } from "./icons";
import { ListenInList } from "./ListenLink";
import { go } from "./route";
import { useSwipeAway } from "./useSwipeAway";

/** Albums from Pitchfork's emails: paste one in, and they're listed with their covers. */
export function PitchforkView() {
  const { picks, busy, note } = usePitchfork();
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  /** Kept together by genre, which each one says for itself. */
  const groups = useMemo(() => sections(picks), [picks]);
  const all = useMemo(() => groups.flatMap((s) => s.picks), [groups]);
  /** The one genre being looked at. If its last album goes, everything shows until it's back. */
  const [genre, setGenre] = useState<string | null>(null);
  const only = groups.length > 1 ? groups.find((s) => s.name === genre) : undefined;
  const shown = only?.picks ?? all;
  const left = all.filter(({ pick }) => !pick.album && !pick.looked).length;

  useEffect(() => {
    void findAlbums();
    return () => usePitchfork.setState({ note: null });
  }, []);
  // An artist who has just joined the library, by a tick or a heart here, gets their other albums.
  const joined = useStore((s) => all.filter(({ pick }) => pick.album && s.lib.albums[pick.album.id]).length);
  useEffect(() => {
    if (joined) void checkArtists();
  }, [joined]);

  const paste = async () => {
    let text = "";
    let pictures: Blob[] = [];
    try {
      // A copied screenshot can be pasted just the same.
      const items = await navigator.clipboard.read();
      const get = async (type: RegExp) => (await Promise.all(items.map((i) => i.types.find((t) => type.test(t)) && i.getType(i.types.find((t) => type.test(t))!)))).filter((b): b is Blob => !!b);
      text = (await Promise.all((await get(/^text\/plain$/)).map((b) => b.text()))).join("\n");
      if (!text.trim()) pictures = await get(/^image\//);
    } catch {
      // Not allowed, or this browser can't: there's always the box.
      setTyping(true);
      return;
    }
    // New ones could be any genre, so they're all shown.
    if (text.trim() || pictures.length) setGenre(null);
    if (text.trim()) void takeText(text);
    else if (pictures.length) void takePictures(pictures);
    else toast("There's nothing copied yet.");
  };
  const chosen = (e: ChangeEvent<HTMLInputElement>) => {
    const files = [...(e.target.files ?? [])];
    e.target.value = "";
    if (!files.length) return;
    setGenre(null);
    void takePictures(files);
  };

  return (
    <>
      <div className="take-in">
        <button className="primary" disabled={!!busy} onClick={() => void paste()}>
          Paste
        </button>
        <label className="button" aria-disabled={!!busy}>
          Screenshots
          <input type="file" accept="image/*" multiple disabled={!!busy} onChange={chosen} />
        </label>
      </div>
      <div className="count-row">
        <p className="count" role="status">
          {busy ?? (left ? `Finding covers, ${left} to go…` : shown.length ? `${shown.length} ${shown.length === 1 ? "album" : "albums"}` : "")}{" "}
          {!busy && !typing && (
            <button className="link" onClick={() => setTyping(true)}>
              Type it in
            </button>
          )}
        </p>
        {groups.length > 1 && (
          <select className="genre-pick" aria-label="Genre" value={only ? `=${only.name}` : "all"} onChange={(e) => setGenre(e.target.value === "all" ? null : e.target.value.slice(1))}>
            <option value="all">All genres</option>
            {groups.map((s) => (
              <option key={s.name} value={`=${s.name}`}>
                {s.name || "No genre"} ({s.picks.length})
              </option>
            ))}
          </select>
        )}
      </div>
      {note && <p className="note">{note}</p>}
      {typing && (
        <form
          className="type-in"
          onSubmit={(e) => {
            e.preventDefault();
            setGenre(null);
            void takeText(typed).then((ok) => {
              if (!ok) return;
              setTyped("");
              setTyping(false);
            });
          }}
        >
          <textarea aria-label="An email or a list of albums" placeholder={"Hold here and choose Paste, or type:\nArtist – Album"} value={typed} onChange={(e) => setTyped(e.target.value)} />
          <div className="row">
            <button type="submit" className="primary" disabled={!typed.trim() || !!busy}>
              Find the albums
            </button>
            <button type="button" onClick={() => setTyping(false)}>
              Close
            </button>
          </div>
        </form>
      )}
      {!all.length && !typing && !busy && (
        <div className="empty small">
          <Icons.Fork size={64} />
          <h2>Albums Pitchfork recommends</h2>
          <p>Copy everything in one of their emails, come back here and tap Paste. A list you've already made works too, and so do screenshots.</p>
        </div>
      )}
      <div className="grid tips">
        {shown.map(({ key, pick }) => (
          <TipTile key={key} id={key} pick={pick} />
        ))}
      </div>
    </>
  );
}

/** Its genre and Apple Music, with a cross where there's a mouse; a finger swipes the tile away. */
function Foot({ pick, onRemove }: { pick: Pick; onRemove: () => void }) {
  const { album, artist, title } = pick;
  // Shops put two artists together in their own ways, so one is looked for by the first.
  const listed = album ?? { id: `tip-${tipKey(pick)}`, title: shortTitle(title), kind: "studio" as const, artistName: artist.split(/\s+\/\s+/)[0]! };
  return (
    <>
      <div className="tip-foot">
        <span className="tip-genre">{pick.genre}</span>
        <ListenInList album={listed} soon={!!album && isUpcoming(album.date, Date.now())} />
      </div>
      <button className="tip-remove" aria-label={`Take ${title} off the list`} title="Take off the list" onClick={onRemove}>
        <span>
          <Icons.Cross size={16} />
        </span>
      </button>
    </>
  );
}

function TipTile({ id, pick }: { id: string; pick: Pick }) {
  const { album: found } = pick;
  const album = useStore((s) => (found ? albumIn(s, found.id) : undefined));
  // One added by hand is the same CD.
  const mine = useStore((s) => (found ? ownedAlready(s.lib, found) : undefined));
  const away = () => removePick(id);
  const swipe = useSwipeAway(away);
  const foot = <Foot pick={pick} onRemove={away} />;
  if (found && album) return <AlbumTile album={mine ?? album} foot={foot} onAway={away} />;
  return (
    <div className="tile wished" {...swipe.on}>
      {swipe.trail}
      <button className="tile-open" onClick={() => go("add", `${pick.artist} ${pick.title}`)} aria-label={`Look for ${pick.title} by ${pick.artist}`}>
        <div className="cover">
          <span className="cover-blank">
            <Icons.Disc size={28} />
            <span>{pick.looked ? "Tap to look for it" : "Finding it…"}</span>
          </span>
        </div>
        <span className="tile-text">
          <span className="tile-title">{pick.title}</span>
          <span className="tile-sub">{pick.artist}</span>
        </span>
      </button>
      {foot}
    </div>
  );
}
