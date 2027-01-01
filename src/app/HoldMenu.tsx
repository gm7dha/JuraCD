import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { removePick, usePitchfork } from "../services/pitchfork";
import { albumIn, artistIn, order, tick, toast, useStore, wish } from "../services/store";
import { ChooseCover } from "./ChooseCover";
import { CopySheet } from "./CopySheet";
import { Cover } from "./Cover";
import { Icons } from "./icons";
import { go, openAlbum, useRoute } from "./route";

/** How long a cover is held, and how far a finger may wander meanwhile. */
const HOLD_MS = 450;
const WANDER = 10;

interface Held {
  id: string;
  /** Where the mouse was. A finger gets the menu at the bottom of the screen. */
  mouse?: { x: number; y: number };
}

/** Anything with `data-album` can be held, or pressed with the right button of a mouse, for a quick menu about that album. */
export function HoldMenu() {
  const [held, setHeld] = useState<Held | null>(null);
  const { screen, id, album } = useRoute();
  useEffect(() => setHeld(null), [screen, id, album]);

  useEffect(() => {
    let timer = 0;
    let from: { x: number; y: number } | null = null;
    /** The click that comes with letting go after a hold isn't a press. */
    let swallow = false;
    const albumAt = (e: Event) => (e.target as Element | null)?.closest?.<HTMLElement>("[data-album]")?.dataset.album;
    const stop = () => {
      clearTimeout(timer);
      from = null;
    };
    const down = (e: PointerEvent) => {
      stop();
      swallow = false;
      const at = albumAt(e);
      if (!at || !e.isPrimary || e.pointerType === "mouse") return;
      from = { x: e.clientX, y: e.clientY };
      timer = window.setTimeout(() => {
        stop();
        swallow = true;
        setHeld({ id: at });
      }, HOLD_MS);
    };
    const move = (e: PointerEvent) => from && Math.hypot(e.clientX - from.x, e.clientY - from.y) > WANDER && stop();
    const click = (e: MouseEvent) => {
      if (!swallow) return;
      swallow = false;
      e.preventDefault();
      e.stopPropagation();
    };
    const menu = (e: MouseEvent) => {
      const at = albumAt(e);
      if (!at) return;
      e.preventDefault();
      // A finger's own long press sends this too on some phones.
      if ((e as PointerEvent).pointerType === "touch" || swallow || from) return;
      setHeld({ id: at, mouse: { x: e.clientX, y: e.clientY } });
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", stop, true);
    window.addEventListener("pointercancel", stop, true);
    window.addEventListener("click", click, true);
    window.addEventListener("contextmenu", menu, true);
    return () => {
      stop();
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", stop, true);
      window.removeEventListener("pointercancel", stop, true);
      window.removeEventListener("click", click, true);
      window.removeEventListener("contextmenu", menu, true);
    };
  }, []);

  return held && <Menu key={held.id} {...held} onClose={() => setHeld(null)} />;
}

function Menu({ id, mouse, onClose }: Held & { onClose: () => void }) {
  const album = useStore((s) => albumIn(s, id));
  const listed = useStore((s) => !!s.lib.albums[id]);
  const artist = useStore((s) => (album ? artistIn(s, album.artist)?.name : undefined));
  /** Held on its own page, which is already open and has the boxes for where it was bought. */
  const route = useRoute();
  const here = route.album === id;
  const pick = usePitchfork((s) => (route.screen === "pitchfork" ? Object.keys(s.picks).find((k) => !s.picks[k]!.gone && s.picks[k]!.album?.id === id) : undefined));
  const [part, setPart] = useState<"menu" | "copy" | "cover">("menu");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    // Heard first, so that an album's page underneath stays open.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      before?.focus({ preventScroll: true });
    };
  }, []);
  // Kept inside the window, wherever the mouse was.
  const [place, setPlace] = useState<CSSProperties>();
  useEffect(() => {
    const box = ref.current;
    if (!box || !mouse || part !== "menu") return setPlace(undefined);
    setPlace({ position: "fixed", left: Math.max(8, Math.min(mouse.x, innerWidth - box.offsetWidth - 8)), top: Math.max(8, Math.min(mouse.y, innerHeight - box.offsetHeight - 8)) });
  }, [part]);

  if (!album) return null;
  if (part === "copy") return <CopySheet id={id} above="About your copy" onSaved={onClose} onSkip={onClose} skip="Cancel" onClose={onClose} />;

  const item = (name: string, icon: ReactNode, act: () => void) => (
    <button role="menuitem" onClick={act}>
      {icon} {name}
    </button>
  );
  const then = (act: () => void) => () => {
    onClose();
    act();
  };
  return (
    <div className={`sheet-back hold-back ${mouse && part === "menu" ? "by-mouse" : ""}`} onClick={(e) => e.target === e.currentTarget && onClose()} onContextMenu={(e) => e.preventDefault()}>
      <div className="sheet hold" role="dialog" aria-modal="true" aria-label={`Quick menu for ${album.title}`} tabIndex={-1} ref={ref} style={place}>
        <div className="ask-top">
          <Cover album={album} />
          <div>
            <h2>{album.title}</h2>
            <p className="count">{artist}</p>
          </div>
        </div>
        {part === "cover" ? (
          <ChooseCover id={id} onClose={onClose} />
        ) : (
          <div className="hold-items" role="menu">
            {!here && item("Open", <Icons.Disc size={20} />, then(() => openAlbum(id)))}
            {album.owned && !here && item("Where bought, price, condition", <Icons.Pencil size={20} />, () => setPart("copy"))}
            {listed && item("Change cover", <Icons.Camera size={20} />, () => setPart("cover"))}
            {artist && item(`More by ${artist}`, <Icons.Artists size={20} />, then(() => go("artist", album.artist)))}
            {!album.owned &&
              !album.ordered &&
              item(
                album.wanted ? "Take off my wish list" : "Add to my wish list",
                <Icons.Heart size={20} />,
                then(() => wish(id, !album.wanted)),
              )}
            {album.wanted && item(album.ordered ? "Not ordered, back to my wish list" : "I've ordered it", <Icons.Tick size={20} />, then(() => order(id, !album.ordered)))}
            {item(
              album.owned ? "I don't have this CD any more" : "I have this CD",
              album.owned ? <Icons.Cross size={20} /> : <Icons.Tick size={20} />,
              then(() => {
                tick(id, !album.owned);
                toast(album.owned ? `${album.title} is no longer marked as yours.` : `${album.title} is in your library.`);
              }),
            )}
            {pick && item("Take off my Pitchfork list", <Icons.Fork size={20} />, then(() => removePick(pick)))}
          </div>
        )}
      </div>
    </div>
  );
}
