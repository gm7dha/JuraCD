import { describe, expect, it } from "vitest";

import { addOwned, emptyLibrary } from "../src/model/library";
import { onTop, outcome, readStack, steady, unsettled, type Scan } from "../src/model/stack";

const found = (id: string, title = id) => ({ id, title, date: "", kind: "studio" as const, artistId: "x", artistName: "X", artistSort: "X" });

it("puts each barcode on the stack once, however many digits it's written with", () => {
  const one = onTop([], "0724382919421");
  expect(one).toEqual([{ code: "724382919421", is: "waiting" }]);
  expect(onTop(one, "724382919421")).toBe(one);
  expect(onTop(one, "5012345678900").map((s) => s.code)).toEqual(["5012345678900", "724382919421"]);
});

it("knows what to do about what's found", () => {
  const lib = addOwned(emptyLibrary(), found("mine"), 1);
  expect(outcome(lib, [])).toEqual({ is: "unknown" });
  expect(outcome(lib, [found("new")])).toEqual({ is: "added", album: "new" });
  expect(outcome(lib, [found("new"), found("mine")])).toEqual({ is: "had", album: "mine" });
  expect(outcome(lib, [found("a"), found("b")])).toMatchObject({ is: "choose" });
});

it("keeps a stack for next time, and shrugs at anything else", () => {
  const stack: Scan[] = [{ code: "1", is: "added", album: "a" }, { code: "2", is: "unknown" }, { code: "3", is: "failed", why: "Offline" }];
  expect(readStack(JSON.stringify(stack))).toEqual(stack);
  expect(unsettled(stack).map((s) => s.code)).toEqual(["2", "3"]);
  for (const bad of [null, "", "{}", "nonsense", "[null,1,{}]"]) expect(readStack(bad)).toEqual([]);
});

describe("seeing a barcode clearly", () => {
  const run = (codes: (string | null)[]) => {
    const see = steady();
    return codes.map(see).filter(Boolean);
  };
  it("wants the same one twice, and tells it once while it's there", () => {
    expect(run(["a", "b", "b", "b", null, "b", "b"])).toEqual(["b"]);
    expect(run(["a", null, "a", "b", "b"])).toEqual(["a", "b"]);
  });
  it("tells it again once it's been away", () => {
    expect(run(["a", "a", ...Array<null>(6).fill(null), "a", "a"])).toEqual(["a", "a"]);
  });
});
