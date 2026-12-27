import { useEffect, useRef, useState } from "react";

import type { Album } from "../model/types";
import { coverKey, useCovers, wantCover } from "../services/covers";
import { Icons } from "./icons";

/** An album's cover, fetched once it's near the screen. Stands in with the title until there is one. */
export function Cover({ album }: { album: Pick<Album, "id" | "photo" | "owned" | "title"> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const url = useCovers((s) => s.urls[coverKey(album)]);
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: "400px" });
    if (ref.current) watch.observe(ref.current);
    return () => watch.disconnect();
  }, []);
  useEffect(() => {
    if (near) wantCover(album);
  }, [near, album.id, album.photo, album.owned]);

  return (
    <div className="cover" ref={ref}>
      {url && url !== broken ? (
        <img src={url} alt="" onError={() => setBroken(url)} draggable={false} />
      ) : (
        <span className="cover-blank">
          <Icons.Disc size={28} />
          <span>{album.title}</span>
        </span>
      )}
    </div>
  );
}
