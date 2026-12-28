import { useEffect, useRef, useState, type ReactNode } from "react";

import { pickedAlbum } from "../model/library";
import type { Album, Artist } from "../model/types";
import { albumPicture, artistPicture, useCovers, wantPicture, type Source } from "../services/covers";
import { useStore } from "../services/store";
import { Icons } from "./icons";

/** A picture, fetched once it's near the screen. Something stands in for it until there is one. */
function Picture({ source, large, className = "", children }: { source: Source; large: boolean; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const url = useCovers((s) => s.urls[source.key]);
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: "400px" });
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (near) wantPicture(source, large ? 500 : 250);
  }, [near, source.key, large]);

  return (
    <div className={`cover ${className}`} ref={ref}>
      {url && url !== broken ? <img src={url} alt="" onError={() => setBroken(url)} draggable={false} /> : children}
    </div>
  );
}

export function Cover({ album }: { album: Pick<Album, "id" | "photo" | "cover" | "owned" | "title"> }) {
  return (
    <Picture source={albumPicture(album)} large={album.owned}>
      <span className="cover-blank">
        <Icons.Disc size={28} />
        <span>{album.title}</span>
      </span>
    </Picture>
  );
}

/** An artist's photo, or one of their covers when there isn't one. */
export function ArtistPhoto({ artist, album }: { artist: Artist; album?: Album }) {
  const chosen = useStore((s) => s.lib.albums[pickedAlbum(artist) ?? ""]);
  const source = artistPicture(artist, chosen);
  const instead = album ? (
    <Cover album={album} />
  ) : (
    <span className="cover-blank">
      <Icons.Artists size={32} />
    </span>
  );
  return source ? (
    <Picture source={source} large className="face">
      {instead}
    </Picture>
  ) : (
    <div className="cover">{instead}</div>
  );
}
