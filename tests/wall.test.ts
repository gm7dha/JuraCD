import { describe, expect, it } from "vitest";

import { alongDiagonals, byColour, drop, fillWall, gridFor, mosaic, nextTurn, shadeOf, strips, type Dropped, type Place } from "../src/model/wall";

/** The same "random" numbers every time. */
const dice = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const ids = (n: number) => Array.from({ length: n }, (_, i) => `a${i}`);
const pixels = (r: number, g: number, b: number) => Array.from({ length: 16 }, () => [r, g, b, 255]).flat();

describe("the tiles", () => {
  it("fill the screen, larger when there are few covers", () => {
    for (const [w, h, n] of [[393, 852, 1], [393, 852, 12], [393, 852, 300], [1440, 900, 40], [852, 393, 5]] as const) {
      const g = gridFor(w, h, n, 100);
      expect(g.cols * g.tile).toBeCloseTo(w);
      expect(g.rows * g.tile).toBeGreaterThanOrEqual(h - 0.001);
    }
    expect(gridFor(393, 852, 4, 98).tile).toBeGreaterThan(gridFor(393, 852, 300, 98).tile);
  });
  it("cover every place once, some of them large", () => {
    for (let seed = 1; seed < 40; seed++) {
      const places = mosaic(5, 9, dice(seed));
      const seen = places.flatMap((p) => Array.from({ length: p.size ** 2 }, (_, i) => (p.y + Math.floor(i / p.size)) * 5 + p.x + (i % p.size)));
      expect(seen.sort((a, b) => a - b)).toEqual(Array.from({ length: 45 }, (_, i) => i));
    }
    expect(mosaic(8, 8, dice()).some((p) => p.size === 2)).toBe(true);
  });
});

describe("covers on the tiles", () => {
  const beside = (a: Place, b: Place) => a !== b && a.x <= b.x + b.size && b.x <= a.x + a.size && a.y <= b.y + b.size && b.y <= a.y + a.size;
  it("shares them out, never side by side when there are plenty", () => {
    const places = mosaic(4, 8, dice(3));
    const shown = fillWall(places, ids(40), dice(4));
    expect(new Set(shown).size).toBe(places.length);
    const few = fillWall(places, ids(14), dice(5));
    places.forEach((p, i) => places.forEach((q, j) => beside(p, q) && expect(few[i]).not.toBe(few[j])));
  });
  it("manages with one cover", () => {
    expect(new Set(fillWall(mosaic(2, 4), ["only"]))).toEqual(new Set(["only"]));
  });
  it("turns over a rested tile to a cover that isn't up", () => {
    const places = mosaic(3, 3, () => 0.9);
    const turn = nextTurn(places, ids(9), [0, 1, 2, 3, 4, 5, 6, 7], ids(10), dice());
    expect(turn).toEqual({ at: 8, id: "a9" });
  });
});

it("makes rows long enough to cross the screen, using every cover when they fit", () => {
  const rows = strips(ids(30), 5, 4, dice());
  expect(rows).toHaveLength(5);
  expect(new Set(rows.flat()).size).toBe(30);
  for (const row of strips(ids(3), 5, 6, dice())) expect(row).toHaveLength(6);
  const few = strips(ids(10), 5, 6, dice());
  expect(few[0]![0]).not.toBe(few[1]![0]);
});

describe("colours", () => {
  it("are told apart", () => {
    expect(shadeOf(pixels(255, 0, 0)).hue).toBeCloseTo(0);
    expect(shadeOf(pixels(0, 200, 0)).hue).toBeCloseTo(120);
    expect(shadeOf(pixels(20, 20, 220)).hue).toBeCloseTo(240);
    expect(shadeOf(pixels(90, 90, 90)).strength).toBe(0);
    // A dash of red on grey is still red.
    expect(shadeOf([...pixels(128, 128, 128), 255, 0, 0, 255]).hue).toBeCloseTo(0);
  });
  it("go round the rainbow, then from white to black, then the unknown", () => {
    const shades = new Map(
      Object.entries({ black: pixels(0, 0, 0), blue: pixels(0, 0, 255), white: pixels(255, 255, 255), red: pixels(255, 0, 10), yellow: pixels(255, 255, 0) }).map(([k, p]) => [k, shadeOf(p)]),
    );
    expect(byColour(["black", "blue", "lost", "white", "red", "yellow"], shades)).toEqual(["red", "yellow", "blue", "white", "black", "lost"]);
  });
  it("run along the diagonals", () => {
    expect(alongDiagonals(ids(4), 2, 2)).toEqual(["a0", "a1", "a2", "a3"]);
    expect(alongDiagonals(ids(3), 3, 3)).toEqual(["a0", "a0", "a1", "a0", "a1", "a2", "a1", "a2", "a2"]);
  });
});

it("drops covers away from the last ones", () => {
  const on: Dropped[] = [];
  const random = dice(9);
  for (const id of ids(60)) on.push(drop(id, on, random));
  const steps = on.slice(1).map((d, i) => Math.hypot(d.x - on[i]!.x, d.y - on[i]!.y));
  expect(Math.min(...steps)).toBeGreaterThan(0.1);
  expect(on.every((d) => d.x >= 0 && d.x <= 1 && Math.abs(d.turn) <= 18)).toBe(true);
});
