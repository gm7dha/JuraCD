import { useEffect, useState } from "react";

import { listenSearch } from "../model/listen";
import type { Album } from "../model/types";
import { findOnApple } from "../services/listen";
import { artistIn, useStore } from "../services/store";
import { AppleMusicLogo } from "./AppleMusicLogo";

/** Opens the album itself in Apple Music. Until it's found there's nothing to press, and if it isn't, it says so. */
export function ListenLink({ album }: { album: Album }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  const [state, setState] = useState<{ url: string } | "looking" | "missing" | "failed">("looking");
  const [tries, setTries] = useState(0);
  useEffect(() => {
    setState("looking");
    const stop = new AbortController();
    const done = (s: typeof state) => !stop.signal.aborted && setState(s);
    findOnApple(album, artist, stop.signal).then(
      (url) => done(url ? { url } : "missing"),
      () => done("failed"),
    );
    return () => stop.abort();
  }, [album.id, artist, album.title, tries]);

  if (state === "looking") 
    return (
      <span className="listen looking" role="status" aria-label="Finding it on Apple Music">
        <AppleMusicLogo />
      </span>
    );
  if (typeof state === "object")
    return (
      <a className="listen" href={state.url} target="_blank" rel="noreferrer" title="Listen on Apple Music" aria-label={`Listen to ${album.title} on Apple Music`}>
        <AppleMusicLogo />
      </a>
    );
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
