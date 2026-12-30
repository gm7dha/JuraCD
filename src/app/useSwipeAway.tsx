import { useRef, useState, type MouseEvent, type PointerEvent, type ReactNode } from "react";

import { Icons } from "./icons";

/** How far a finger goes before it's a swipe and not a tap or a scroll, and how far takes the tile away. */
const START = 10;
const AWAY = 64;

/** Swipe a tile to the left with a finger to take it off a list. Spread `on` over the tile and put `trail` inside it. Without `away` it does nothing. */
export function useSwipeAway(away?: () => void): { on: object; trail: ReactNode } {
  const [by, setBy] = useState(0);
  const from = useRef<{ x: number; y: number; id: number; going: boolean } | null>(null);
  /** The click that comes with letting go isn't a press. */
  const swiped = useRef(false);
  if (!away) return { on: {}, trail: null };

  const end = () => {
    from.current = null;
    setBy(0);
  };
  const on = {
    "data-swipe": by ? "going" : "",
    style: by ? { transform: `translateX(${-by}px)` } : undefined,
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false;
      from.current = e.pointerType === "mouse" || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, id: e.pointerId, going: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const f = from.current;
      if (!f || e.pointerId !== f.id) return;
      const left = f.x - e.clientX;
      if (!f.going) {
        if (Math.abs(e.clientY - f.y) > START && Math.abs(e.clientY - f.y) > Math.abs(left)) from.current = null;
        if (!from.current || left < START) return;
        f.going = swiped.current = true;
        e.currentTarget.setPointerCapture(f.id);
      }
      setBy(Math.max(0, left));
    },
    onPointerUp: (e: PointerEvent) => {
      const f = from.current;
      const far = !!f?.going && f.x - e.clientX >= AWAY;
      end();
      if (far) away();
    },
    onPointerCancel: end,
    onClickCapture: (e: MouseEvent) => {
      if (!swiped.current) return;
      swiped.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
  const trail = by > 0 && (
    <span className={`swipe-trail ${by >= AWAY ? "enough" : ""}`} style={{ width: by }} aria-hidden="true">
      <Icons.Cross size={24} />
    </span>
  );
  return { on, trail };
}
