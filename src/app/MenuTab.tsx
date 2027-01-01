import { useEffect, useRef, type ReactNode } from "react";

import { Icons } from "./icons";
import type { Screen } from "./route";

export interface TabMenu {
  id: "library" | "lists";
  name: string;
  icon: ReactNode;
  parts: { screen: Screen; name: string; icon: ReactNode }[];
}

export const LIBRARY: TabMenu = {
  id: "library",
  name: "Library",
  icon: <Icons.Spines />,
  parts: [
    { screen: "artists", name: "Artists", icon: <Icons.Artists /> },
    { screen: "albums", name: "Albums", icon: <Icons.Disc /> },
  ],
};
export const LISTS: TabMenu = {
  id: "lists",
  name: "Lists",
  icon: <Icons.List />,
  parts: [
    { screen: "wishes", name: "Wish list", icon: <Icons.Heart /> },
    { screen: "ordered", name: "Ordered", icon: <Icons.Parcel /> },
    { screen: "new", name: "Upcoming", icon: <Icons.Bell /> },
    { screen: "pitchfork", name: "Pitchfork", icon: <Icons.Fork /> },
  ],
};

interface Props {
  menu: TabMenu;
  here: Screen;
  /** The numbers to show beside its parts; the button has them all together. */
  badges?: Partial<Record<Screen, number>>;
  open: boolean;
  onOpen: (open: boolean) => void;
  onPick: (screen: Screen) => void;
}

/** One of the phone's buttons that opens a small menu of its parts. A Mac has room to show them all the time. */
export function MenuTab({ menu, here, badges = {}, open, onOpen, onPick }: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const latest = useRef(onOpen);
  latest.current = onOpen;
  useEffect(() => {
    if (!open) return;
    list.current?.querySelector<HTMLElement>("[aria-current], button")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      latest.current(false);
      button.current?.focus();
    };
    const away = () => latest.current(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("hashchange", away);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("hashchange", away);
    };
  }, [open]);
  const inside = menu.parts.some((p) => p.screen === here);
  const total = menu.parts.reduce((n, p) => n + (badges[p.screen] ?? 0), 0);
  return (
    <>
      <button ref={button} className={`tab ${menu.id}`} aria-haspopup="true" aria-expanded={open} aria-current={inside ? "page" : undefined} onClick={() => onOpen(!open)}>
        {menu.icon}
        <span>{menu.name}</span>
        {total > 0 && <em aria-label={`${total} new`}>{total}</em>}
      </button>
      {open && (
        <>
          <div className="menu-away" onClick={() => onOpen(false)} />
          <div className={`tab-menu from-${menu.id}`} role="group" aria-label={menu.name} ref={list}>
            {menu.parts.map((p) => (
              <button key={p.screen} aria-current={p.screen === here ? "page" : undefined} onClick={() => onPick(p.screen)}>
                {p.icon} {p.name}
                {!!badges[p.screen] && <em aria-label={`${badges[p.screen]} new`}>{badges[p.screen]}</em>}
                {p.screen === here && <Icons.Tick size={18} />}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}
