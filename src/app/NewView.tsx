import { useMemo } from "react";

import { isUpcoming, longDate } from "../model/dates";
import { alerts, dismissAlert, upcoming } from "../model/library";
import type { Album } from "../model/types";
import { change, tick, toast, useStore } from "../services/store";
import { checkArtists } from "../services/updates";
import { WishButton } from "./AlbumTile";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { ListenInList } from "./ListenLink";
import { openAlbum } from "./route";

export function NewView() {
  const lib = useStore((s) => s.lib);
  const checking = useStore((s) => s.checking);
  const now = Date.now();
  const news = useMemo(() => alerts(lib, now), [lib]);
  const later = useMemo(() => upcoming(lib, now).filter((a) => !news.includes(a)), [lib, news]);
  const last = Math.max(0, ...Object.values(lib.artists).map((a) => a.checked ?? 0));

  return (
    <>
      <div className="check">
        <p className="count">{checking ?? (last ? `Last checked ${new Date(last).toLocaleString("en-GB", { weekday: "long", hour: "2-digit", minute: "2-digit" })}.` : "JuraCD checks once a day, when you open it.")}</p>
        <button
          disabled={!!checking}
          onClick={() => void checkArtists(true).then((ok) => toast(ok ? "All your artists are checked." : "Couldn't reach the music catalogue. Try again in a minute."))}
        >
          Check now
        </button>
      </div>
      {news.length > 0 && (
        <section>
          <h2 className="section-title">New</h2>
          <ul className="news">
            {news.map((a) => (
              <News key={a.id} album={a} alert />
            ))}
          </ul>
        </section>
      )}
      {later.length > 0 && (
        <section>
          <h2 className="section-title">Coming up</h2>
          <ul className="news">
            {later.map((a) => (
              <News key={a.id} album={a} />
            ))}
          </ul>
        </section>
      )}
      {!news.length && !later.length && (
        <div className="empty">
          <Icons.Bell size={72} />
          <h2>Nothing new just now</h2>
          <p>When an artist you have a CD by brings out or announces an album, it shows up here, with a number on the Lists button.</p>
        </div>
      )}
    </>
  );
}

function News({ album, alert = false }: { album: Album; alert?: boolean }) {
  const artist = useStore((s) => s.lib.artists[album.artist]?.name);
  const soon = isUpcoming(album.date, Date.now());
  return (
    <li>
      <button className="news-open" data-album={album.id} onClick={() => openAlbum(album.id)}>
        <Cover album={album} />
        <span>
          <strong>{album.title}</strong>
          <span>{artist}</span>
          <span>{soon ? `Out ${longDate(album.date)}` : `Came out ${longDate(album.date)}`}</span>
        </span>
      </button>
      <span className="news-actions">
        {!soon && (
          <button
            onClick={() => {
              tick(album.id, true);
              toast(`${album.title} is in your library.`);
            }}
          >
            I have it
          </button>
        )}
        <WishButton album={album} />
        <ListenInList album={{ ...album, artistName: artist ?? "" }} soon={soon} />
        {alert && <button onClick={() => change((l) => dismissAlert(l, album.id, Date.now()))}>Dismiss</button>}
      </span>
    </li>
  );
}
