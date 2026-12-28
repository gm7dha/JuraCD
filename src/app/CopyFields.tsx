import { useId, useMemo, useReducer, useRef } from "react";

import { placesBought, setNote, type CopyNote } from "../model/library";
import { amountOf, inPounds, priceFrom } from "../model/price";
import { albumIn, change, useStore } from "../services/store";

const CONDITIONS = ["Like new", "Very good", "Good", "Fair", "Poor"];

export interface Copy {
  value: (which: CopyNote) => string;
  write: (which: CopyNote, text: string) => void;
  save: () => void;
}

/** What's kept about the person's own copy of a CD, with what's been typed but not yet saved. */
export function useCopy(id: string): Copy {
  const album = useStore((s) => albumIn(s, id));
  /** Only boxes typed in here are saved, so one changed on another device meanwhile isn't put back. */
  const typed = useRef(new Map<CopyNote, string>());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  return {
    value: (which) => typed.current.get(which) ?? album?.[which] ?? "",
    write: (which, text) => {
      typed.current.set(which, text);
      redraw();
    },
    save: () => {
      for (const [which, text] of typed.current) {
        if (text.trim() !== (useStore.getState().lib.albums[id]?.[which] ?? "")) change((l) => setNote(l, id, which, text, Date.now()));
      }
      typed.current.clear();
      redraw();
    },
  };
}

/** The boxes for where a CD was bought, its price and its condition. `onLeave` = a box has been finished with. */
export function CopyFields({ copy, onLeave }: { copy: Copy; onLeave?: () => void }) {
  const lib = useStore((s) => s.lib);
  const places = useMemo(() => placesBought(lib), [lib]);
  const list = useId();
  const price = copy.value("price");
  return (
    <>
      <label className="wide">
        Where I bought it
        <input type="text" list={list} autoComplete="off" value={copy.value("bought")} onChange={(e) => copy.write("bought", e.target.value)} onBlur={onLeave} />
        <datalist id={list}>
          {places.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
      </label>
      <label>
        Price
        <span className={inPounds(price) ? "money pounds" : "money"}>
          <input type="text" value={amountOf(price)} onChange={(e) => copy.write("price", priceFrom(e.target.value))} onBlur={onLeave} />
        </span>
      </label>
      <label>
        Condition
        <select
          value={copy.value("condition")}
          onChange={(e) => {
            copy.write("condition", e.target.value);
            onLeave?.();
          }}
        >
          <option value="">Not set</option>
          {CONDITIONS.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </label>
    </>
  );
}
