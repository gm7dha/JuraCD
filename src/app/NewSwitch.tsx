import { go, useRoute, type Screen } from "./route";

/** The two parts of the New tab. */
export function NewSwitch() {
  const { screen } = useRoute();
  const part = (to: Screen, name: string) => (
    <button aria-pressed={screen === to} onClick={() => screen !== to && go(to)}>
      {name}
    </button>
  );
  return (
    <div className="switch parts" role="group" aria-label="Part of what's new">
      {part("new", "New albums")}
      {part("concerts", "Concerts")}
    </div>
  );
}
