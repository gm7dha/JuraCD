import { expect, it } from "vitest";

import { albumOnApple, appleAmong, listenQuestion, listenSearch } from "../src/model/listen";

const url = (n: number) => `https://music.apple.com/gb/album/x/${n}`;
const on = (collectionName: string, artistName: string, n: number) => ({ collectionName, artistName, collectionViewUrl: url(n) });

it("searches for the artist and the album, whatever's in the names", () => {
  const u = new URL(listenSearch("Simon & Garfunkel", "50% Off?"));
  expect(u.origin + u.pathname).toBe("https://music.apple.com/gb/search");
  expect(u.searchParams.get("term")).toBe("Simon & Garfunkel 50% Off?");
  expect(Object.fromEntries(new URL(listenQuestion("Blur", "Parklife")).searchParams)).toMatchObject({ term: "Blur Parklife", country: "GB", entity: "album" });
  expect(Object.fromEntries(new URL(listenQuestion("Blur", "")).searchParams)).toMatchObject({ term: "Blur", limit: "200" });
  // With it, an iPhone is sent to the Music app instead of getting an answer.
  expect(new URL(listenQuestion("Blur", "Parklife")).searchParams.has("media")).toBe(false);
});

it("finds the album itself, the plain one before a special edition", () => {
  const all = [on("Parklife (Karaoke)", "Party Band", 1), on("Parklife (Special Edition)", "Blur", 2), on("Parklife", "Blur", 3)];
  expect(albumOnApple(all, "Blur", "Parklife")).toBe(url(3));
  expect(albumOnApple(all.slice(0, 2), "Blur", "Parklife")).toBe(url(2));
  expect(albumOnApple([on("Raising Sand", "Robert Plant & Alison Krauss", 4)], "Robert Plant", "Raising Sand")).toBe(url(4));
  expect(albumOnApple([on("(What's the Story) Morning Glory? [Remastered]", "Oasis", 5)], "Oasis", "(What’s the Story) Morning Glory?")).toBe(url(5));
});

it("doesn't take a single for the album it's from", () => {
  const all = [on("Paper Boats - Single", "The Lanterns", 6)];
  expect(albumOnApple(all, "The Lanterns", "Paper Boats")).toBeUndefined();
  expect(albumOnApple(all, "The Lanterns", "Paper Boats", true)).toBe(url(6));
});

it("would rather search than open the wrong album", () => {
  expect(albumOnApple([on("Parklife", "Blurred Lines", 1), on("Parklife Live", "Blur", 2)], "Blur", "Parklife")).toBeUndefined();
  expect(albumOnApple([on("Parklife", "Blur", 1)], "", "Parklife")).toBeUndefined();
  expect(albumOnApple([{ ...on("Parklife", "Blur", 1), collectionViewUrl: "https://example.com/" }], "Blur", "Parklife")).toBeUndefined();
});

it("finds the album among the addresses the music catalogue knows", () => {
  const at = (title: string, resource: string, more = {}) => ({ title, relations: [{ url: { resource: "https://open.spotify.com/album/1" } }, { url: { resource }, ...more }] });
  const deluxe = { ...at("Rumours", "https://itunes.apple.com/us/album/id651871544"), disambiguation: "deluxe" };
  const usual = at("Rumours", "https://itunes.apple.com/us/album/id594061854");
  expect(appleAmong([deluxe, usual], "Rumours")).toBe("https://music.apple.com/gb/album/594061854");
  expect(appleAmong([deluxe], "Rumours")).toBe("https://music.apple.com/gb/album/651871544");
  expect(appleAmong([usual, at("Rumours", "https://music.apple.com/gb/album/rumours/7?uo=4")], "Rumours")).toBe("https://music.apple.com/gb/album/7");
  expect(appleAmong([at("Rumours", "https://music.apple.com/us/album/9", { ended: true }), at("Rumours", "https://music.apple.com/us/artist/x/5"), {}], "Rumours")).toBeUndefined();
});
