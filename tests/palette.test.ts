import { describe, expect, it } from "vitest";

import { contrast, hex, pageColours, paletteOf, plainSpine, spineColours, toneOf } from "../src/model/palette";

const pixels = (...of: [number, number, number, number][]) => of.flatMap(([n, r, g, b]) => Array.from({ length: n }, () => [r, g, b, 255]).flat());

describe("colours from a cover", () => {
  it("goes there and back", () => {
    for (const c of ["#000000", "#ffffff", "#1f6fd1", "#d1373a", "#00b894"]) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)) as [number, number, number];
      expect(hex(toneOf(r, g, b))).toBe(c);
    }
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21);
  });

  it("weakens a colour no screen can show rather than changing it", () => {
    const got = hex({ light: 0.7, strength: 0.4, hue: 150 });
    expect(got).toMatch(/^#[0-9a-f]{6}$/);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(got.slice(i, i + 2), 16)) as [number, number, number];
    expect(Math.abs(toneOf(r, g, b).hue - 150)).toBeLessThan(3);
  });

  it("takes the colour there's most of, and another that stands out", () => {
    const { main, second } = paletteOf(pixels([600, 20, 40, 160], [300, 240, 240, 240], [100, 240, 160, 20]));
    expect(Math.abs(main.hue - toneOf(20, 40, 160).hue)).toBeLessThan(1);
    expect(Math.abs(second.hue - toneOf(240, 160, 20).hue)).toBeLessThan(1);
  });

  it("leaves a black and white cover without a colour, even with a speck on it", () => {
    const { main, second } = paletteOf(pixels([500, 10, 10, 10], [490, 240, 240, 240], [10, 255, 0, 0]));
    expect(main.strength).toBe(0);
    expect(second.strength).toBe(0);
    expect(paletteOf([]).main.strength).toBe(0);
  });

  it("can always be read, whatever the cover", () => {
    for (let hue = 0; hue < 360; hue += 15)
      for (const strength of [0, 0.05, 0.15, 0.3])
        for (const light of [0.05, 0.5, 0.95])
          for (const turn of [0, 120, 180]) {
            const palette = { main: { light, strength, hue }, second: { light: 1 - light, strength, hue: (hue + turn) % 360 } };
            for (const dark of [false, true]) {
              const c = pageColours(palette, dark);
              for (const back of ["--page-top", "--panel", "--subtle", "--box"]) {
                for (const ink of ["--ink", "--ink-2", "--ink-3", "--accent"]) expect(contrast(c[ink]!, c[back]!)).toBeGreaterThanOrEqual(4.5);
              }
              expect(contrast(c["--on-button"]!, c["--button"]!)).toBeGreaterThanOrEqual(4.5);
            }
            const spine = spineColours(palette);
            expect(contrast(spine.ink, spine.back)).toBeGreaterThanOrEqual(4.5);
          }
  });

  it("gives a cover it can't read the same easy to read spine each time", () => {
    const spines = Array.from({ length: 200 }, (_, i) => plainSpine(`album-${i}`));
    expect(plainSpine("album-7")).toEqual(spines[7]);
    expect(new Set(spines.map((x) => x.back)).size).toBeGreaterThan(6);
    for (const { back, ink } of spines) expect(contrast(ink, back)).toBeGreaterThan(4.5);
  });
});
