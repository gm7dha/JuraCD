import { describe, expect, it } from "vitest";

import { googleRefusal, readGuesses, whyNoAnswer } from "../src/model/guesses";

describe("albums a picture-recogniser names", () => {
  it("are kept in order, once each, three at most", () => {
    const say = (...albums: unknown[]) => readGuesses(JSON.stringify({ albums }));
    const a = { artist: "Pink Floyd", title: "The Dark Side of the Moon" };
    expect(say(a, { artist: "pink floyd", title: "The Dark Side Of The Moon" }).length).toBe(1);
    expect(say({ artist: " Led Zeppelin ", title: " Houses of the Holy " }, a)).toEqual([{ artist: "Led Zeppelin", title: "Houses of the Holy" }, a]);
    expect(say(...[1, 2, 3, 4].map((n) => ({ artist: "Peter Gabriel", title: `${n}` }))).length).toBe(3);
  });
  it("are none when it doesn't know, or the answer makes no sense", () => {
    for (const answer of ["", "Sorry", "null", "{}", '{"albums":[]}', '{"albums":[null,{"artist":"X"},{"title":" "}]}']) expect(readGuesses(answer)).toEqual([]);
  });
});

describe("Google saying no", () => {
  it("is told apart", () => {
    // Both seen from the real service.
    expect(googleRefusal(400, "API key not valid. Please pass a valid API key.")).toBe("key");
    expect(googleRefusal(401, "API key not valid. Please pass a valid API key.")).toBe("key");
    expect(googleRefusal(403)).toBe("account");
    expect(googleRefusal(429)).toBe("limit");
    expect(googleRefusal(404)).toBe("gone");
    expect(googleRefusal(503)).toBe("busy");
    expect(googleRefusal(400, "Invalid JSON payload")).toBe("busy");
  });
  it("only blames the allowance when nothing else is wrong", () => {
    expect(whyNoAnswer(["limit", "gone", "limit"])).toBe("limit");
    expect(whyNoAnswer(["limit", "slow", "busy"])).toBe("slow");
    expect(whyNoAnswer(["busy", "limit"])).toBe("busy");
    expect(whyNoAnswer(["dropped", "dropped"])).toBe("dropped");
    expect(whyNoAnswer(["gone"])).toBe("gone");
  });
});
