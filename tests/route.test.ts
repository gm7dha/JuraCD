import { expect, it } from "vitest";

import { parseRoute } from "../src/app/route";

it("reads the screen and any open album from the address", () => {
  expect(parseRoute("")).toEqual({ screen: "artists", id: "", album: null });
  expect(parseRoute("#artist/a%2Fb!c")).toEqual({ screen: "artist", id: "a/b", album: "c" });
  expect(parseRoute("#nonsense")).toMatchObject({ screen: "artists" });
  expect(parseRoute("#albums")).toMatchObject({ screen: "albums" });
});
