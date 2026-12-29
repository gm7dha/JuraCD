import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { alongDiagonals, byColour, coverFor, drop, fillWall, gridFor, mosaic, nextTurn, shadeOf, strips, type Dropped, type Place, type Shade } from "../model/wall";
import { pickOne } from "../model/pick";
import { albumPicture, useCovers, wantCover } from "../services/covers";
import { setShown, useSettings, type WallStyle } from "../services/settings";
import { useStore } from "../services/store";
import { Icons } from "./icons";

const STYLES: [WallStyle, string][] = [
  ["mosaic", "Mosaic"],
  ["drift", "Drifting"],
  ["single", "One at a time"],
  ["rainbow", "Rainbow"],
  ["table", "On the table"],
];

/** The covers there are pictures for: album ids, and each one's address. */
interface Showing {
  ids: string[];
  url: (id: string) => string;
  width: number;
  height: number;
}

/** The person's covers filling the screen, slowly changing. */
export function Wall({ onClose }: { onClose: () => void }) {
  const style = useSettings((s) => s.wallStyle);
  const { ids, url, waiting } = useWallCovers();
  const size = useScreenSize();
  const awake = useControls();
  useStayAwake();
  const canFill = !!document.fullscreenEnabled;
  const [full, setFull] = useState(!!document.fullscreenElement);

  const close = () => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    onClose();
  };
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    // In full screen the browser keeps Escape for leaving that.
    const key = (e: KeyboardEvent) => e.key === "Escape" && !document.fullscreenElement && latest.current();
    const filled = () => setFull(!!document.fullscreenElement);
    window.addEventListener("keydown", key);
    document.addEventListener("fullscreenchange", filled);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("fullscreenchange", filled);
      // Swiping back leaves the wall too.
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    };
  }, []);

  const showing: Showing = { ids, url, ...size };
  const shape = `${size.width}x${size.height}`;
  return (
    <main className={`wall ${awake.on || !ids.length ? "awake" : ""}`} aria-label="Cover wall" onPointerDown={awake.press} onPointerMove={awake.move} onFocus={awake.wake}>
      {ids.length > 0 ? (
        <div className="wall-art" aria-hidden="true">
          {style === "mosaic" && <Mosaic key={`${shape}/${ids.length}`} {...showing} />}
          {style === "drift" && <Drift key={`${shape}/${ids.length}`} {...showing} />}
          {style === "single" && <Single {...showing} />}
          {style === "rainbow" && <Rainbow {...showing} />}
          {style === "table" && <Table {...showing} />}
        </div>
      ) : (
        <p className="wall-empty">{waiting ? "Hanging your covers…" : "Once you've added some CDs with covers, they'll fill this wall."}</p>
      )}
      <div className="wall-top">
        {canFill && (
          <button className="wall-button" onClick={() => void (full ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => undefined)}>
            {full ? "Leave full screen" : "Full screen"}
          </button>
        )}
        <button className="wall-button round" aria-label="Close" onClick={close}>
          <Icons.Cross />
        </button>
      </div>
      {ids.length > 0 && (
        <div className="wall-styles" role="group" aria-label="Style">
          {STYLES.map(([name, label]) => (
            <button key={name} className="wall-button" aria-pressed={style === name} onClick={() => setShown({ wallStyle: name })}>
              {label}
            </button>
          ))}
        </div>
      )}
    </main>
  );
}

// ------------------------------------------------------------------ what it needs

const SETTLE = 1500;

/** The covers that are ready. New ones join a batch at a time, so the wall isn't forever being hung again. */
function useWallCovers(): { ids: string[]; url: (id: string) => string; waiting: boolean } {
  const lib = useStore((s) => s.lib);
  const urls = useCovers((s) => s.urls);
  const albums = useMemo(() => Object.values(lib.albums).filter((a) => a.owned), [lib]);
  const keys = useMemo(() => new Map(albums.map((a) => [a.id, albumPicture(a).key])), [albums]);
  useEffect(() => albums.forEach(wantCover), [albums]);

  const url = (id: string) => urls[keys.get(id) ?? ""] ?? "";
  const ready = albums.filter((a) => url(a.id)).map((a) => a.id);
  const all = albums.every((a) => urls[keys.get(a.id)!] !== undefined);
  const now = ready.join(" ");
  const latest = useRef(now);
  latest.current = now;
  const [hung, setHung] = useState("");
  const behind = now !== hung;
  useEffect(() => {
    if (!behind) return;
    const t = setTimeout(() => setHung(latest.current), all ? 0 : SETTLE);
    return () => clearTimeout(t);
  }, [behind, all]);

  // A CD taken off the shelf on another device comes down at once.
  const ids = useMemo(() => hung.split(" ").filter((id) => keys.has(id)), [hung, keys]);
  return { ids, url, waiting: !all || behind };
}

function useScreenSize() {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const fit = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return size;
}

const LINGER = 4000;

/** The buttons go away by themselves, and come back with a tap or a move of the mouse. */
function useControls() {
  const [on, setOn] = useState(true);
  const timer = useRef(0);
  const wake = () => {
    setOn(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setOn(false), LINGER);
  };
  useEffect(() => {
    wake();
    return () => clearTimeout(timer.current);
  }, []);
  return {
    on,
    wake,
    move: (e: PointerEvent) => e.pointerType === "mouse" && wake(),
    press: (e: PointerEvent) => {
      if (on && e.pointerType !== "mouse" && !(e.target as Element).closest("button")) setOn(false);
      else wake();
    },
  };
}

/** Keeps the screen from going dark, where the browser can. */
function useStayAwake() {
  useEffect(() => {
    let lock: WakeLockSentinel | undefined;
    let left = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      const got = await navigator.wakeLock?.request("screen").catch(() => undefined);
      if (left) void got?.release();
      else lock = got;
    };
    void ask();
    // It's lost whenever the app is put away.
    document.addEventListener("visibilitychange", ask);
    return () => {
      left = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release().catch(() => undefined);
    };
  }, []);
}

/** Does something every so often while the page can be seen. */
function useEvery(ms: number, act: () => void) {
  const latest = useRef(act);
  latest.current = act;
  useEffect(() => {
    const t = setInterval(() => !document.hidden && latest.current(), ms);
    return () => clearInterval(t);
  }, [ms]);
}

const usualTile = (width: number) => (width < 700 ? 98 : 168);

// ------------------------------------------------------------------ the styles

/** A picture that fades in over the one it takes the place of. */
function Fading({ id, url, name = "" }: { id: string; url: (id: string) => string; name?: string }) {
  const [last, setLast] = useState({ id, before: "" });
  if (last.id !== id) setLast({ id, before: last.id });
  return (
    <>
      {last.before && url(last.before) && <img key={last.before} src={url(last.before)} alt="" draggable={false} />}
      <img key={id} className={`fade ${name}`} src={url(id)} alt="" draggable={false} />
    </>
  );
}

const at = (p: Place, tile: number): CSSProperties => ({ left: p.x * tile, top: p.y * tile, width: p.size * tile, height: p.size * tile });

/** Tiles large and small, one changing every couple of seconds. */
function Mosaic({ ids, url, width, height }: Showing) {
  const { cols, rows, tile } = useMemo(() => gridFor(width, height, ids.length, usualTile(width)), []);
  const [places] = useState(() => mosaic(cols, rows));
  const [shown, setShownIds] = useState(() => fillWall(places, ids));
  const lately = useRef<number[]>([]);
  useEvery(2200, () => {
    if (ids.length < 2) return;
    const turn = nextTurn(places, shown, lately.current, ids);
    lately.current = [...lately.current, turn.at].slice(-Math.floor(places.length / 2));
    setShownIds(shown.map((id, i) => (i === turn.at ? turn.id : id)));
  });
  return places.map((p, i) => {
    const id = ids.includes(shown[i]!) ? shown[i]! : coverFor(i, places, shown, ids);
    return (
      <div key={i} className="wall-tile" style={at(p, tile)}>
        <Fading id={id} url={url} />
      </div>
    );
  });
}

/** Rows sliding slowly past each other. */
function Drift({ ids, url, width, height }: Showing) {
  const rows = Math.max(3, Math.round(height / (width < 700 ? 150 : 210)));
  const tile = height / rows;
  const [lines] = useState(() => strips(ids, rows, Math.ceil(width / tile) + 1));
  return lines.map((line, r) => (
    <div key={r} className="wall-strip" style={{ height: tile, animationDuration: `${line.length * (7 + (r % 3))}s`, animationDirection: r % 2 ? "reverse" : "normal" }}>
      {/* Twice over, so the end runs into the beginning. */}
      {[...line, ...line].map((id, i) => (
        <span key={i} style={{ width: tile }}>
          <img src={url(id)} alt="" draggable={false} />
        </span>
      ))}
    </div>
  ));
}

/** One large cover, with its name. */
function Single({ ids, url }: Showing) {
  const lib = useStore((s) => s.lib);
  const had = useRef(new Set<string>());
  const next = () => {
    const id = pickOne(ids, had.current, Math.random()) ?? ids[0]!;
    had.current.add(id);
    return id;
  };
  const [picked, setPicked] = useState(next);
  useEvery(9000, () => setPicked(next()));
  const id = ids.includes(picked) ? picked : ids[0]!;
  const album = lib.albums[id];
  return (
    <div className="wall-single">
      <div className="wall-glow">
        <Fading id={id} url={url} />
      </div>
      <div className="wall-cover">
        <Fading id={id} url={url} name="grow" />
      </div>
      <p key={id} className="fade">
        <strong>{album?.title}</strong>
        <span>{lib.artists[album?.artist ?? ""]?.name}</span>
      </p>
    </div>
  );
}

/** Every cover in order of its colour, with a slow ripple across them. */
function Rainbow({ ids, url, width, height }: Showing) {
  const shades = useShades(ids, url);
  const { cols, rows, tile } = gridFor(width, height, ids.length, usualTile(width) * 0.7);
  if (!shades) return null;
  return alongDiagonals(byColour(ids, shades), cols, rows).map((id, i) => {
    const x = i % cols;
    const y = Math.floor(i / cols);
    return (
      <div key={i} className="wall-tile ripple" style={{ ...at({ x, y, size: 1 }, tile), animationDelay: `${(x + y) * 0.35 - 12}s` }}>
        <img className="fade" src={url(id)} alt="" draggable={false} />
      </div>
    );
  });
}

/** Colours already worked out, by the picture's address. */
const known = new Map<string, Shade>();

function useShades(ids: string[], url: (id: string) => string): Map<string, Shade> | null {
  const [shades, setShades] = useState<Map<string, Shade> | null>(null);
  useEffect(() => {
    let stop = false;
    void Promise.all(
      ids.map(async (id) => {
        const from = url(id);
        const shade = known.get(from) ?? (await readShade(from));
        if (shade) known.set(from, shade);
        return [id, shade] as const;
      }),
    ).then((all) => !stop && setShades(new Map(all.flatMap(([id, s]) => (s ? [[id, s]] : [])))));
    return () => {
      stop = true;
    };
  }, [ids]);
  return shades;
}

async function readShade(url: string): Promise<Shade | undefined> {
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const c = Object.assign(document.createElement("canvas"), { width: 16, height: 16 });
    const pen = c.getContext("2d")!;
    pen.drawImage(img, 0, 0, 16, 16);
    return shadeOf(pen.getImageData(0, 0, 16, 16).data);
  } catch {
    // A picture shown straight from where it's kept can't be read: it goes at the end.
    return undefined;
  }
}

/** Covers dropped one after another on a table, like photos. */
function Table({ ids, url, width, height }: Showing) {
  const side = Math.min(width, height) * (width < 700 ? 0.42 : 0.32);
  const most = Math.ceil((2.6 * width * height) / (side * side));
  const count = useRef(0);
  const had = useRef(new Set<string>());
  const add = (on: (Dropped & { n: number })[]) => {
    const id = pickOne(ids, had.current, Math.random())!;
    had.current.add(id);
    return [...on, { ...drop(id, on), n: count.current++ }].slice(-most);
  };
  const [pile, setPile] = useState(() => {
    let on: (Dropped & { n: number })[] = [];
    for (let i = 0; i < most * 0.7; i++) on = add(on);
    return on;
  });
  const first = useRef(count.current);
  useEvery(2600, () => setPile(add));
  return (
    <div className="wall-table">
      {pile.map((d) =>
        url(d.id) ? (
          <img
            key={d.n}
            className={d.n >= first.current ? "falling" : ""}
            src={url(d.id)}
            alt=""
            draggable={false}
            style={{ width: side, height: side, left: d.x * width - side / 2, top: d.y * height - side / 2, "--turn": `${d.turn}deg` } as CSSProperties}
          />
        ) : null,
      )}
    </div>
  );
}
