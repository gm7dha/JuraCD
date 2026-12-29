import { useEffect, useMemo, useRef, useState } from "react";

import { nextPair, outcome, setOutcome, settled, standings, startAgain, topOf, type Pair, type Place } from "../model/duels";
import type { Library, Outcome } from "../model/types";
import { change, useStore } from "../services/store";
import { AlbumsSwitch } from "./AlbumsSwitch";
import { Cover } from "./Cover";
import { openAlbum } from "./route";

/** The two showing, kept while another screen is, and what can be undone since the app was opened. */
let showing: Pair | null = null;
const done: { pair: Pair; before: Outcome }[] = [];

const usable = (lib: Library, pair: Pair | null): pair is Pair => !!pair && pair.every((id) => lib.albums[id]?.owned);

/** How long the winner is shown before the next two. */
const PAUSE = 420;

export function VersusView() {
  const lib = useStore((s) => s.lib);
  const places = useMemo(() => standings(lib), [lib]);
  const [pair, setPair] = useState<Pair | null>(() => (usable(lib, showing) ? showing : nextPair(lib, places, Math.random)));
  const [won, setWon] = useState<string | null>(null);
  const [news, setNews] = useState("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  const show = (next: Pair | null) => {
    showing = next;
    setWon(null);
    setPair(next);
  };
  const move = (last: Pair) => {
    const now = useStore.getState().lib;
    show(nextPair(now, standings(now), Math.random, last));
  };
  // One was taken off the shelf, here or on another device; or there's now another to compare.
  const fits = usable(lib, pair);
  useEffect(() => {
    if (!won && !fits) show(nextPair(lib, places, Math.random));
  }, [lib]);
  useEffect(() => {
    showing = pair;
  }, [pair]);

  const settle = (pair: Pair, result: Outcome) => {
    done.push({ pair, before: outcome(lib, ...pair) ?? "undone" });
    change((l) => setOutcome(l, ...pair, result, Date.now()));
  };
  const pick = (id: string) => {
    if (won || !fits || !pair) return;
    settle(pair, id === pair[0] ? "won" : "lost");
    const at = standings(useStore.getState().lib).findIndex((p) => p.id === id) + 1;
    setNews(at === 1 ? `${lib.albums[id]!.title} is your number 1.` : `${lib.albums[id]!.title} is at number ${at}.`);
    setWon(id);
    // Leaving the page in the meantime shouldn't bring the same two back.
    showing = null;
    timer.current = window.setTimeout(() => move(pair), PAUSE);
  };
  const pass = () => {
    if (won || !fits || !pair) return;
    settle(pair, "pass");
    setNews("");
    move(pair);
  };
  const undo = () => {
    const last = done.pop();
    if (!last) return;
    clearTimeout(timer.current);
    change((l) => setOutcome(l, ...last.pair, last.before, Date.now()));
    setNews("");
    show(last.pair);
  };

  const keys = useRef(pick);
  keys.current = pick;
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      const side = e.key === "ArrowLeft" ? 0 : e.key === "ArrowRight" ? 1 : null;
      if (side === null || !showing || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("[role=dialog]")) return;
      e.preventDefault();
      keys.current(showing[side]);
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);

  if (places.length < 2) {
    return (
      <>
        <AlbumsSwitch />
        <div className="empty small">
          <p>Two of your CDs go head to head and you pick your favourite, over and over, until you have your own top 50. Add at least two CDs to start.</p>
        </div>
      </>
    );
  }
  return (
    <>
      <AlbumsSwitch />
      <div className="versus">
        <section className="card duel">
          <h2>{fits ? "Which do you like more?" : "You've been through every pair"}</h2>
          {fits && pair ? (
            <div className={`pair ${won ? "over" : ""}`} key={pair.join()}>
              {pair.map((id) => (
                <Side key={id} lib={lib} id={id} won={won === id} onPick={() => pick(id)} />
              ))}
              <span className="vs" aria-hidden="true">
                or
              </span>
            </div>
          ) : (
            <p className="card-note">Add another CD and it'll take its turn against the rest.</p>
          )}
          <div className="duel-buttons">
            <button onClick={undo} disabled={!done.length}>
              Undo
            </button>
            {fits && <button onClick={pass}>Can't choose</button>}
          </div>
          <p className="duel-news" role="status">
            {news}
          </p>
          <Progress places={places} more={fits} />
        </section>
        <Top lib={lib} places={places} />
      </div>
    </>
  );
}

function Side({ lib, id, won, onPick }: { lib: Library; id: string; won: boolean; onPick: () => void }) {
  const album = lib.albums[id]!;
  const artist = lib.artists[album.artist]?.name ?? "";
  return (
    <button className={`side ${won ? "won" : ""}`} onClick={onPick} aria-label={`${album.title} by ${artist}`}>
      <Cover album={album} />
      <span className="side-title">{album.title}</span>
      <span className="side-artist">{artist}</span>
    </button>
  );
}

function Progress({ places, more }: { places: Place[]; more: boolean }) {
  const share = settled(places);
  const picks = places.reduce((sum, p) => sum + p.goes, 0) / 2;
  const words = !more ? "" : share >= 1 ? "Your order has settled. Carry on to fine-tune it." : share > 0.6 ? "Nearly settled." : share > 0.25 ? "Taking shape." : "Just getting started.";
  return (
    <div className="duel-progress">
      <span className="track">
        <span style={{ width: `${Math.round(share * 100)}%` }} />
      </span>
      <p className="card-note">
        {picks === 1 ? "1 pick" : `${picks.toLocaleString("en-GB")} picks`} so far. {words}
      </p>
    </div>
  );
}

function Top({ lib, places }: { lib: Library; places: Place[] }) {
  const top = topOf(places);
  const waiting = places.filter((p) => !p.goes).length;
  const [sure, setSure] = useState(false);
  if (!top.length) return null;
  return (
    <section className="card top">
      <h2>{places.length > 50 ? "Your top 50" : "Your favourites"}</h2>
      {waiting > 0 && <p className="card-note">{waiting === 1 ? "1 CD hasn't had a turn yet." : `${waiting} CDs haven't had a turn yet.`}</p>}
      <ol>
        {top.map((p, i) => {
          const a = lib.albums[p.id]!;
          return (
            <li key={p.id}>
              <button onClick={() => openAlbum(p.id)}>
                <span className="rank">{i + 1}</span>
                <Cover album={a} />
                <span className="top-text">
                  <b>{a.title}</b>
                  <span>{lib.artists[a.artist]?.name}</span>
                  <small>
                    Won {p.wins} of {p.goes}
                  </small>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {sure ? (
        <div className="again">
          <p>Clear every pick, on all your devices?</p>
          <button
            onClick={() => {
              change((l) => startAgain(l, Date.now()));
              done.length = 0;
              setSure(false);
            }}
          >
            Clear them
          </button>
          <button onClick={() => setSure(false)}>Keep them</button>
        </div>
      ) : (
        <div className="again">
          <button className="link" onClick={() => setSure(true)}>
            Start again
          </button>
        </div>
      )}
    </section>
  );
}
