import { expect, it } from "vitest";

import { letterOf, lettersOf } from "../src/model/letters";

it("files a name under its first letter, whatever comes before or on top of it", () => {
  expect(["Blur", "björk", "Émilie Simon", "(What's the Story)", "'Til Tuesday", "10cc", "Кино", "???"].map(letterOf)).toEqual(["B", "B", "E", "W", "T", "#", "#", "#"]);
});

it("says where each letter starts, in the list's own order", () => {
  const names = ["10cc", ...Array<string>(9).fill("Abba"), ...Array<string>(8).fill("Blur"), "Zombies, The", "Zutons, The"];
  expect(lettersOf(names)).toEqual([{ letter: "#", at: 0 }, { letter: "A", at: 1 }, { letter: "B", at: 10 }, { letter: "Z", at: 18 }]);
  expect(lettersOf([...names].reverse()).map((l) => l.letter).join("")).toBe("ZBA#");
});

it("leaves out the strip when it wouldn't help", () => {
  expect(lettersOf(["Abba", "Blur", "Cream", "Doves"])).toEqual([]);
  expect(lettersOf(Array<string>(50).fill("Queen"))).toEqual([]);
});
