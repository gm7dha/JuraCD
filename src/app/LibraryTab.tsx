import { useEffect, useRef, useState, type ReactNode } from "react";

import { Icons } from "./icons";
import type { Screen } from "./route";

export const LIBRARY: { screen: Screen; name: string; icon: ReactNode }[] = [
  { screen: "artists", name: "Artists", icon: <Icons.Artists /> },
  { screen: "albums", name: "Albums", icon: <Icons.Disc /> },
  { screen: "wishes", name: "Wish list", icon: <Icons.Heart /> },
];

/** The phone's Library button, which opens a menu of its three parts. A Mac has room to show them all the time. */
export function LibraryTab({ here, onPick }: { here: Screen; onPick: (screen: Screen) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    menu.current?.querySelector<HTMLElement>("[aria-current], button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const away = () => setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", away);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("hashchange", away);
    };
  }, [open]);
  const inside = LIBRARY.some((l) => l.screen === here);
  return (
    <>
      <button ref={button} className="tab library" aria-haspopup="true" aria-expanded={open} aria-current={inside ? "page" : undefined} onClick={() => setOpen(!open)}>
        <Icons.Spines />
        <span>Library</span>
      </button>
      {open && (
        <>
          <div className="library-away" onClick={() => setOpen(false)} />
          <div className="library-menu" role="group" aria-label="Library" ref={menu}>
            {LIBRARY.map((l) => (
              <button
                key={l.screen}
                aria-current={l.screen === here ? "page" : undefined}
                onClick={() => {
                  setOpen(false);
                  onPick(l.screen);
                }}
              >
                {l.icon} {l.name}
                {l.screen === here && <Icons.Tick size={18} />}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
