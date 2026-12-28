import { useMemo } from "react";

import { wishes } from "../model/library";
import { useStore } from "../services/store";
import { go, useRoute, type Screen } from "./route";

/** The three parts of the Albums tab. */
export function AlbumsSwitch() {
  const { screen } = useRoute();
  const lib = useStore((s) => s.lib);
  const wanted = useMemo(() => wishes(lib).length, [lib]);
  const part = (to: Screen, name: string) => (
    <button aria-pressed={screen === to} onClick={() => screen !== to && go(to)}>
      {name}
    </button>
  );
  return (
    <div className="switch parts" role="group" aria-label="Part of your albums">
      {part("albums", "My CDs")}
      {part("wishes", wanted ? `Wish list (${wanted})` : "Wish list")}
      {part("summary", "Summary")}
    </div>
  );
}
