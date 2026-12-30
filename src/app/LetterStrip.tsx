import { useRef, useState, type PointerEvent, type RefObject } from "react";

import type { Letter } from "../model/letters";

/**
 * The letters a long list has. Sliding a thumb along them goes to each in turn.
 * `list` = the element whose children are the things in the list. `across` = under it rather than down the side.
 */
export function LetterStrip({ letters, list, across = false }: { letters: Letter[]; list: RefObject<HTMLElement | null>; across?: boolean }) {
  const strip = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState<string | null>(null);

  const jump = ({ letter, at }: Letter) => {
    if (letter === on) return;
    setOn(letter);
    list.current?.children[at]?.scrollIntoView(across ? { inline: "center", block: "nearest" } : { block: "start" });
  };
  const slide = (e: PointerEvent) => {
    const box = strip.current!.getBoundingClientRect();
    const along = across ? (e.clientX - box.left) / box.width : (e.clientY - box.top) / box.height;
    jump(letters[Math.max(0, Math.min(letters.length - 1, Math.floor(along * letters.length)))]!);
  };

  if (!letters.length) return null;
  const index = letters.findIndex((l) => l.letter === on);
  return (
    <div
      className={`letters ${across ? "across" : ""} ${on ? "sliding" : ""}`}
      role="group"
      aria-label="Jump to a letter"
      ref={strip}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        slide(e);
      }}
      onPointerMove={(e) => on && slide(e)}
      onPointerUp={() => setOn(null)}
      onPointerCancel={() => setOn(null)}
    >
      {letters.map((l) => (
        <button
          key={l.letter}
          tabIndex={-1}
          aria-label={l.letter === "#" ? "Numbers and symbols" : l.letter}
          onClick={(e) => {
            // Pressed by a screen reader: a finger or mouse has gone there already.
            if (e.detail === 0) {
              jump(l);
              setOn(null);
            }
          }}
        >
          {l.letter}
        </button>
      ))}
      {on && (
        <span className="bubble" aria-hidden="true" style={{ [across ? "left" : "top"]: `${((index + 0.5) / letters.length) * 100}%` }}>
          {on}
        </span>
      )}
    </div>
  );
}
