import { expect, it } from "vitest";

import { eggTap } from "../src/model/easterEgg";

/** The tap that finds the surprise, tapping this often, or null. */
function foundAt(every: number): number | null {
  let recent: number[] = [];
  for (let i = 1; i <= 20; i++) {
    const r = eggTap(recent, i * every);
    if (r.found) return i;
    recent = r.recent;
  }
  return null;
}

it("shows the surprise on the fifth quick tap, and not for slow ones", () => {
  expect(foundAt(300)).toBe(5);
  expect(foundAt(1000)).toBe(5);
  expect(foundAt(1300)).toBeNull();
});
