import { useState, type CSSProperties } from "react";

import type { Album } from "../model/types";
import { artistIn, useStore } from "../services/store";
import { Cover } from "./Cover";

/** Songs that fit on the inlay. */
const MOST = 18;

/** An album's case. A tap swings the front open: its songs on the inlay, and the disc in its tray. Holding it brings up the quick menu. */
export function CdCase({ album }: { album: Album }) {
  const [open, setOpen] = useState(false);
  /** The inside is only there once it's been looked in. */
  const [seen, setSeen] = useState(false);
  const artist = useStore((s) => artistIn(s, album.artist)?.name ?? "");
  const songs = album.details?.tracks ?? [];
  const lines = songs.length > MOST ? songs.slice(0, MOST - 1) : songs;
  return (
    <div className={`case-room ${album.owned ? "" : "missing"}`}>
      <button
        className={`case ${open ? "open" : ""}`}
        data-album={album.id}
        aria-expanded={open}
        aria-label={open ? "Close the case" : "Open the case"}
        onClick={() => {
          setSeen(true);
          setOpen(!open);
        }}
      >
        <span className="case-tray" aria-hidden="true">
          {seen && (
            <span className="disc">
              <span className="disc-label">
                <b>{album.title}</b>
                <span>{artist}</span>
              </span>
            </span>
          )}
        </span>
        <span className="case-lid">
          <span className="case-front">
            <Cover album={{ ...album, owned: true }} />
          </span>
          <span className="case-back" aria-hidden="true">
            {seen && (
              <span className="inlay" style={{ "--lines": Math.max(8, lines.length + (lines.length < songs.length ? 1 : 0)) } as CSSProperties}>
                <b>{album.title}</b>
                {lines.map((t, i) => (
                  <span key={i}>
                    {i + 1}. {t.title}
                  </span>
                ))}
                {lines.length < songs.length && <span>and {songs.length - lines.length} more</span>}
                {!songs.length && <span>{artist}</span>}
              </span>
            )}
          </span>
        </span>
      </button>
    </div>
  );
}
