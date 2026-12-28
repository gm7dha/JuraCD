import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { discography, findByBarcode, kindOf, artistsNear, newReleases, searchAlbums } from "../src/services/musicbrainz";

const credit = (id: string, name: string) => ({ name, artist: { id, name, "sort-name": name } });
let asked: { url: URL; at: number }[] = [];
let replies: unknown[] = [];
beforeEach(() => {
  vi.useFakeTimers();
  asked = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push({ url: new URL(url), at: Date.now() });
    const r = replies.shift();
    return typeof r === "number" ? new Response("", { status: r }) : new Response(JSON.stringify(r));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const done = async <T>(p: Promise<T>): Promise<T> => {
  p.catch(() => undefined);
  await vi.runAllTimersAsync();
  return p;
};

describe("the music catalogue", () => {
  it("sorts releases into kinds", () => {
    expect(kindOf("Album")).toBe("studio");
    expect(kindOf("Album", ["Soundtrack"])).toBe("studio");
    expect(kindOf("Album", ["Compilation", "Live"])).toBe("live");
    expect(kindOf("Album", ["Remix"])).toBe("other");
    expect(kindOf("EP")).toBe("ep");
    expect(kindOf(null)).toBe("other");
  });
  it("asks no more than once a second", async () => {
    replies = [{}, {}, {}];
    await done(Promise.all([searchAlbums(["a"]), searchAlbums(["b"]), searchAlbums(["c"])]));
    expect(asked).toHaveLength(3);
    expect(asked[1]!.at - asked[0]!.at).toBeGreaterThanOrEqual(1000);
    expect(asked[2]!.at - asked[1]!.at).toBeGreaterThanOrEqual(1000);
  });
  it("tries again when busy, then says so", async () => {
    replies = [503, { "release-groups": [{ id: "1", title: "X", "artist-credit": [credit("a", "A")] }] }];
    expect(await done(searchAlbums(["x"]))).toHaveLength(1);
    replies = Array(15).fill(503);
    await expect(done(searchAlbums(["x"]))).rejects.toThrow("busy");
  });
  it("doesn't ask for suggestions nobody's waiting for", async () => {
    replies = [{}, {}];
    const stale = new AbortController();
    const wanted = [searchAlbums(["a"]), artistsNear(["flee"], stale.signal), artistsNear(["fleet", "ma"])];
    stale.abort();
    await done(Promise.allSettled(wanted));
    expect(asked).toHaveLength(2);
    expect(asked[1]!.url.searchParams.get("query")).toBe("artist:(fleet OR fleet* OR fleet~ OR ma OR ma*)");
  });
  it("keeps typed quotes from breaking the search", async () => {
    replies = [{}];
    await done(searchAlbums(['a"b']));
    expect(asked[0]!.url.searchParams.get("query")).toBe('(releasegroup:"a b" OR artist:"a b")');
  });
  it("fetches every page of an artist's albums", async () => {
    const page = (n: number, from: number) => ({ "release-group-count": 130, "release-groups": Array.from({ length: n }, (_, i) => ({ id: `${from + i}`, title: `T${from + i}`, "primary-type": "Album" })) });
    replies = [page(100, 0), page(30, 100)];
    expect(await done(discography({ id: "a", name: "A", sort: "A" }))).toHaveLength(130);
    expect(asked[1]!.url.searchParams.get("offset")).toBe("100");
  });
  it("looks a barcode up with and without its leading zero", async () => {
    replies = [{ releases: [{ "artist-credit": [credit("a", "A")], "release-group": { id: "1", title: "X", "primary-type": "Album" } }] }];
    expect((await done(findByBarcode("0720642442524")))[0]).toMatchObject({ id: "1", artistName: "A" });
    expect(asked[0]!.url.searchParams.get("query")).toContain("barcode:720642442524");
  });
  it("credits a joint album to the artist in the library", async () => {
    replies = [{ count: 1, "release-groups": [{ id: "1", title: "Both", "primary-type": "Album", "artist-credit": [credit("x", "X"), credit("mine", "Mine")] }] }];
    expect((await done(newReleases(["mine"], "2026-01-01")))[0]!.artistId).toBe("mine");
  });
});
