import { useEffect, useRef, useState } from "react";

import { listenSearch } from "../model/listen";
import type { Album, Kind } from "../model/types";
import { findInList, findOnApple } from "../services/listen";
import { artistIn, useStore } from "../services/store";
import { AppleMusicLogo } from "./AppleMusicLogo";

type State = { url: string } | "looking" | "missing" | "failed";

/** Opens the album itself in Apple Music. Until it's found there's nothing to press, and if it isn't, it says so. */
export function ListenLink({ album }: { album: Album }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  const [state, setState] = useState<State>("looking");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    setState("looking");
    const stop = new AbortController();
    const done = (s: State) => !stop.signal.aborted && setState(s);
    findOnApple(album, artist, stop.signal).then(
      (url) => done(url ? { url } : "missing"),
      () => done("failed"),
    );
    return () => stop.abort();
  }, [album.id, artist, album.title, tries]);

  if (state === "looking") return <Looking />;
  if (typeof state === "object") return <Listen url={state.url} title={album.title} />;
  return (
    <p className="listen-note">
      {state === "missing" ? "Couldn't find this album on Apple Music. " : "Couldn't check Apple Music just now. "}
      {state === "missing" ? (
        <a href={listenSearch(artist, album.title)} target="_blank" rel="noreferrer">
          Search there yourself
        </a>
      ) : (
        <button className="link" onClick={() => setTries(tries + 1)}>
          Try again
        </button>
      )}
    </p>
  );
}

interface Listed {
  id: string;
  title: string;
  kind: Kind;
  artistName: string;
}

/** The same beside an album in a list, looked for once it's on the screen. `soon` = it isn't out yet. */
export function ListenInList({ album, many = false, soon = false }: { album: Listed; many?: boolean; soon?: boolean }) {
  const { id, title, kind, artistName } = album;
  const place = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  const [state, setState] = useState<State>("looking");
  useEffect(() => {
    const watch = new IntersectionObserver((all) => all.some((e) => e.isIntersecting) && setSeen(true));
    watch.observe(place.current!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || state !== "looking") return;
    const stop = new AbortController();
    const done = (s: State) => !stop.signal.aborted && setState(s);
    findInList({ id, title, kind }, artistName, many, stop.signal).then(
      (url) => done(url ? { url } : "missing"),
      () => done("failed"),
    );
    return () => stop.abort();
  }, [seen, state, id, title, kind, artistName, many]);
  return (
    <span ref={place}>
      {state === "looking" && <Looking />}
      {typeof state === "object" && <Listen url={state.url} title={title} />}
      {state === "missing" && <NotThere why={soon ? "Not on Apple Music yet" : "Not on Apple Music"} />}
      {state === "failed" && (
        <button className="link" onClick={() => setState("looking")}>
          Try Apple Music again
        </button>
      )}
    </span>
  );
}

const Looking = () => (
  <span className="listen looking" role="status" aria-label="Finding it on Apple Music">
    <AppleMusicLogo />
  </span>
);

/** Grey with a line across it: Apple hasn't got it. */
const NotThere = ({ why }: { why: string }) => (
  <span className="listen not-there" role="img" aria-label={why} title={why}>
    <span>
      <AppleMusicLogo />
    </span>
  </span>
);

const Listen = ({ url, title }: { url: string; title: string }) => (
  <a className="listen" href={url} target="_blank" rel="noreferrer" title="Listen on Apple Music" aria-label={`Listen to ${title} on Apple Music`}>
    <AppleMusicLogo />
  </a>
);
