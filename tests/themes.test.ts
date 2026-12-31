import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { contrast } from "../src/model/palette";

const css = ["styles", "themes"].map((f) => readFileSync(`src/app/${f}.css`, "utf8")).join("\n");
/** The colours a look ends up with, from the rules for it in order. */
function colours(...rules: string[]): Record<string, string> {
  const all: Record<string, string> = {};
  for (const rule of rules) {
    const start = css.indexOf(`${rule},\n`);
    expect(start, rule).toBeGreaterThanOrEqual(0);
    for (const [, name, value] of css.slice(start, css.indexOf("}", start)).matchAll(/--([\w-]+): (#[0-9a-f]{3,6});/g))
      all[name!] = value!.length === 4 ? `#${[...value!.slice(1)].map((c) => c + c).join("")}` : value!;
  }
  return all;
}
const dark = ':root[data-theme="dark"]';
const LOOKS: Record<string, Record<string, string>> = {
  ...Object.fromEntries(
    ["clean", "modern", "contemporary", "popart", "americana", "coffee", "sixties", "hifi"].flatMap((look) => {
      const own = `:root[data-look="${look}"]`;
      return [
        [look, colours(":root", own)],
        [`${look} dark`, colours(":root", dark, own, `${dark}[data-look="${look}"]`)],
      ];
    }),
  ),
  // these are always dark
  ...Object.fromEntries(["jazz", "neon", "black"].map((look) => [look, colours(":root", dark, `:root[data-look="${look}"]`)])),
};

describe("themes", () => {
  for (const [look, c] of Object.entries(LOOKS))
    it(`${look} can be read`, () => {
      for (const back of ["panel", "app-bg", "subtle"])
        for (const ink of ["ink", "ink-2", "ink-3", "accent-dark"]) expect(contrast(c[ink]!, c[back]!), `${ink} on ${back}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["accent-dark"]!, c["accent-soft"]!), "chosen").toBeGreaterThanOrEqual(4.5);
      expect(contrast(c["on-button"]!, c.button!), "button").toBeGreaterThanOrEqual(4.5);
      expect(contrast(c.accent!, c.panel!), "accent").toBeGreaterThanOrEqual(4.5);
      for (const word of ["ok", "warn", "error"]) expect(contrast(c[`${word}-ink`]!, c[`${word}-soft`]!), word).toBeGreaterThanOrEqual(3);
    });
});
