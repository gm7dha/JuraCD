import { useEffect, useState } from "react";

import { listenSearch } from "../model/listen";
import type { Album } from "../model/types";
import { findOnApple } from "../services/listen";
import { artistIn, useStore } from "../services/store";
import { Icons } from "./icons";

/** Opens an album in Apple Music: a search for it, until the album itself has been found. */
export function ListenLink({ album }: { album: Album }) {
  const artist = useStore((s) => artistIn(s, album.artist)?.name) ?? "";
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    setUrl(null);
    const stop = new AbortController();
    // The search does when Apple can't be asked.
    findOnApple(artist, album.title, stop.signal).then((u) => !stop.signal.aborted && setUrl(u), () => undefined);
    return () => stop.abort();
  }, [artist, album.title]);
  return (
    <a className="button listen" href={url ?? listenSearch(artist, album.title)} target="_blank" rel="noreferrer" aria-label={`Listen to ${album.title} on Apple Music`}>
      <Icons.Play size={18} /> Listen on Apple Music
    </a>
  );
}
