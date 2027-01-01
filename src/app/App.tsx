import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { eggTap } from "../model/easterEgg";
import { alerts } from "../model/library";
import { dismissInstallHint, useSettings } from "../services/settings";
import { artistIn, useStore } from "../services/store";
import { useSync } from "../services/sync";
import { AddView } from "./AddView";
import { AlbumSheet } from "./AlbumSheet";
import { AskCopy } from "./AskCopy";
import { ArtistPage } from "./ArtistPage";
import { EasterEgg } from "./EasterEgg";
import { ExtrasView } from "./ExtrasView";
import { FamilyView } from "./FamilyView";
import { FindArtist } from "./FindArtist";
import { HoldMenu } from "./HoldMenu";
import { Icons } from "./icons";
import { forgetSearch, LibraryView } from "./LibraryView";
import { LIBRARY, LISTS, MenuTab, type TabMenu } from "./MenuTab";
import { NewView } from "./NewView";
import { PitchforkView } from "./PitchforkView";
import { back, go, useRoute, type Screen } from "./route";
import { SettingsView, settingsTitle } from "./SettingsView";
import { StackView } from "./StackView";
import { SummaryView } from "./SummaryView";
import { TidyView } from "./TidyView";
import { VersusView } from "./VersusView";
import { Wall } from "./Wall";
import { WishList } from "./WishList";

const TITLES: Record<Screen, string> = { albums: "Albums", wishes: "Wish list", ordered: "Ordered", wall: "Cover wall", summary: "Summary", versus: "Head to head", tidy: "Tidy up", artists: "Artists", artist: "", family: "Family tree", find: "Find an artist", add: "Add a CD", stack: "Scan a stack", new: "Upcoming", pitchfork: "Pitchfork", extras: "Extras", settings: "Settings" };

/** The tab each screen belongs to, when it isn't one itself. */
const UNDER: Partial<Record<Screen, Screen>> = { artist: "artists", find: "artists", wall: "extras", summary: "extras", versus: "extras", family: "extras", tidy: "extras", stack: "add" };

/** How far down each screen was scrolled, for coming back to it. */
const scrolled = new Map<string, number>();

export function App() {
  const route = useRoute();
  const ready = useStore((s) => s.ready);
  const lib = useStore((s) => s.lib);
  const asking = useStore((s) => s.asking);
  const problem = useStore((s) => s.problem);
  const syncProblem = useSync((s) => (s.state === "error" ? s.message : null));
  const count = useMemo(() => alerts(lib, Date.now()).length, [lib]);
  const main = useRef<HTMLElement>(null);
  const name = useStore((s) => artistIn(s, route.id)?.name);
  const place = `${route.screen}/${route.id}`;

  /** Goes up with each press of a tab, so the screen starts afresh even when it's already showing. */
  const [visit, setVisit] = useState(0);
  useLayoutEffect(() => {
    if (main.current) main.current.scrollTop = scrolled.get(place) ?? 0;
  }, [place, ready, visit]);
  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void> };
    if (ready) void nav.setAppBadge?.(count).catch(() => undefined);
  }, [count, ready]);

  const taps = useRef<number[]>([]);
  const [egg, setEgg] = useState(false);
  const closeEgg = useCallback(() => setEgg(false), []);
  const settingsPressed = () => {
    const r = eggTap(taps.current, performance.now());
    taps.current = r.recent;
    if (r.found) setEgg(true);
  };

  /** Which of the phone's two menus is open. */
  const [menu, setMenu] = useState<TabMenu["id"] | null>(null);
  const press = (screen: Screen) => {
    setMenu(null);
    // A tab always goes to the very start of its section: the first screen, from the top, with nothing searched for.
    if (screen === "albums" || screen === "artists") forgetSearch(screen);
    scrolled.delete(`${screen}/`);
    go(screen);
    setVisit((n) => n + 1);
    if (screen === "settings") settingsPressed();
    else taps.current = [];
  };

  // The wall has the whole screen to itself.
  if (route.screen === "wall") return ready ? <Wall onClose={() => back("extras")} /> : null;

  const title = route.screen === "artist" ? (name ?? "Artist") : route.screen === "settings" ? settingsTitle(route.id) : TITLES[route.screen];
  const badges: Partial<Record<Screen, number>> = { new: count };
  const tab = (screen: Screen, name: string, icon: ReactNode, badge = 0) => (
    <button className={`tab ${screen}`} aria-current={(UNDER[route.screen] ?? route.screen) === screen ? "page" : undefined} onClick={() => press(screen)}>
      {icon}
      <span>{name}</span>
      {badge > 0 && <em aria-label={`${badge} new`}>{badge}</em>}
    </button>
  );

  return (
    <div className="app">
      <nav aria-label="Main">
        <span className="brand">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" /> JuraCD
        </span>
        {[LIBRARY, LISTS].map((m) => (
          <Fragment key={m.id}>
            <MenuTab menu={m} here={UNDER[route.screen] ?? route.screen} badges={badges} open={menu === m.id} onOpen={(open) => setMenu(open ? m.id : null)} onPick={press} />
            {m.parts.map((p) => (
              <Fragment key={p.screen}>{tab(p.screen, p.name, p.icon, badges[p.screen])}</Fragment>
            ))}
          </Fragment>
        ))}
        {tab("add", "Add", <Icons.Camera />)}
        {tab("extras", "Extras", <Icons.Star />)}
        {tab("settings", "Settings", <Icons.Settings />)}
      </nav>
      <main ref={main} onScroll={(e) => scrolled.set(place, e.currentTarget.scrollTop)}>
        <header>
          {(UNDER[route.screen] || (route.screen === "settings" && route.id)) && (
            <button className="icon-button" aria-label="Back" onClick={() => back(UNDER[route.screen] ?? route.screen)}>
              <Icons.Back />
            </button>
          )}
          <h1>{title}</h1>
        </header>
        {problem && <p className="note">{problem}</p>}
        {syncProblem && route.screen !== "settings" && (
          <p className="note">
            {syncProblem} <button className="link" onClick={() => go("settings", "devices")}>Settings</button>
          </p>
        )}
        <InstallHint />
        {ready && (
          <Fragment key={visit}>
            {route.screen === "albums" && <LibraryView key={`albums/${route.id}`} show="albums" search={route.id} />}
            {route.screen === "artists" && <LibraryView key="artists" show="artists" />}
            {route.screen === "wishes" && <WishList key="wishes" />}
            {route.screen === "ordered" && <WishList key="ordered" ordered />}
            {route.screen === "extras" && <ExtrasView />}
            {route.screen === "summary" && <SummaryView />}
            {route.screen === "versus" && <VersusView />}
            {route.screen === "tidy" && <TidyView />}
            {route.screen === "family" && <FamilyView id={route.id} />}
            {route.screen === "find" && <FindArtist search={route.id} />}
            {route.screen === "artist" && <ArtistPage key={route.id} id={route.id} />}
            {route.screen === "add" && <AddView key={route.id} search={route.id} />}
            {route.screen === "stack" && <StackView />}
            {route.screen === "new" && <NewView />}
            {route.screen === "pitchfork" && <PitchforkView />}
            {route.screen === "settings" && <SettingsView key={route.id} page={route.id} />}
          </Fragment>
        )}
      </main>
      {ready && route.album && <AlbumSheet key={route.album} id={route.album} onClose={() => back(place.replace(/\/$/, ""))} />}
      <HoldMenu />
      {ready && asking && <AskCopy key={asking} id={asking} />}
      {egg && <EasterEgg onClose={closeEgg} />}
      <Toast />
    </div>
  );
}

/** On an iPhone the Home Screen app keeps its own library, so it's best put there before adding any CDs. */
function InstallHint() {
  const hidden = useSettings((s) => s.hideInstallHint);
  const nav = navigator as Navigator & { standalone?: boolean };
  if (hidden || nav.standalone !== false || !/iPhone|iPad/.test(navigator.userAgent)) return null;
  return (
    <div className="hint">
      <p>
        <strong>Put JuraCD on your Home Screen first.</strong> Tap Share, then Add to Home Screen, and open it from there. The Home Screen app keeps its own library, and Safari can clear one that isn't
        used for a week.
      </p>
      <button className="icon-button" aria-label="Dismiss" onClick={dismissInstallHint}>
        <Icons.Cross size={20} />
      </button>
    </div>
  );
}

function Toast() {
  const toast = useStore((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useStore.setState({ toast: null }), toast.undo ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [toast]);
  return (
    <div className="toast-place" role="status">
      {toast && (
        <div className="toast" key={toast.id}>
          {toast.text}
          {toast.undo && (
            <button
              onClick={() => {
                toast.undo!();
                useStore.setState({ toast: null });
              }}
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}
