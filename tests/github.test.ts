import { createHash } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

import { connect, gitSha, readShared, toBase64, writeShared } from "../src/services/github";

const answer = (status: number, body: unknown = {}) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status });
const github = (routes: Record<string, () => Response>) =>
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const r = routes[`${init?.method ?? "GET"} ${url.replace("https://api.github.com", "")}`];
    if (!r) throw new TypeError(`unexpected ${url}`);
    return r();
  });
afterEach(() => vi.unstubAllGlobals());

const c = { token: "t", owner: "someone" };
const REPO = "/repos/someone/juracd-library";

describe("the shared library on GitHub", () => {
  it("works out git's own id for a file", async () => {
    const text = "Björk\n";
    const bytes = new TextEncoder().encode(text);
    expect(await gitSha(bytes)).toBe(createHash("sha1").update(`blob ${bytes.length}\0`).update(bytes).digest("hex"));
    expect(Buffer.from(toBase64(bytes), "base64").toString()).toBe(text);
  });
  it("won't use a public repository", async () => {
    github({ "GET /user": () => answer(200, { login: "someone" }), [`GET ${REPO}`]: () => answer(200, { private: false }) });
    await expect(connect("t")).rejects.toThrow("public");
  });
  it("says when the key is wrong, or can't see the repository", async () => {
    github({ "GET /user": () => answer(401) });
    await expect(connect("t")).rejects.toMatchObject({ kind: "token" });
    github({ "GET /user": () => answer(200, { login: "someone" }), [`GET ${REPO}`]: () => answer(404) });
    await expect(connect("t")).rejects.toMatchObject({ kind: "repo" });
  });
  it("tells an empty repository from one that has gone", async () => {
    const file = `GET ${REPO}/contents/library.json`;
    github({ [file]: () => answer(404), "GET /user": () => answer(200, { login: "someone" }), [`GET ${REPO}`]: () => answer(200, { private: true }) });
    expect(await readShared(c)).toBeNull();
    github({ [file]: () => answer(404), "GET /user": () => answer(200, { login: "someone" }), [`GET ${REPO}`]: () => answer(404) });
    await expect(readShared(c)).rejects.toMatchObject({ kind: "repo" });
  });
  it("gives way when the other device saved first", async () => {
    const file = `PUT ${REPO}/contents/library.json`;
    github({ [file]: () => answer(409) });
    expect(await writeShared(c, "x", "old", "m")).toBe(false);
    github({ [file]: () => answer(200) });
    expect(await writeShared(c, "x", "old", "m")).toBe(true);
    github({ [file]: () => answer(403) });
    await expect(writeShared(c, "x", null, "m")).rejects.toThrow("Contents: Read and write");
  });
});
