/**
 * Drives the built app in a pretend iPhone and a pretend Mac that share one
 * library, with stand-ins for MusicBrainz, the cover archive, Wikimedia, Apple, GitHub and Google, so it
 * needs no internet and touches nobody's real library. Pictures of each step go
 * in smoke-shots/ when SMOKE_SHOTS=1.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, devices } from "playwright";
import { preview } from "vite";

const SHOTS = process.env.SMOKE_SHOTS === "1";
if (SHOTS) mkdirSync("smoke-shots", { recursive: true });

// ---------------------------------------------------------------- a small pretend catalogue

const day = (days) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
const ARTISTS = { lanterns: "The Paper Lanterns", harbour: "Harbour Street", quiet: "Quill" };
const ALBUMS = [
  { id: "lamps", artist: "lanterns", title: "Midnight Railway", date: "1995-10-02", colours: ["#16324f", "#e8b04a"] },
  { id: "first", artist: "lanterns", title: "Slow Morning", date: "1993-03-01", colours: ["#7a2f2f", "#f0e0c0"] },
  { id: "third", artist: "lanterns", title: "Glass Orchard", date: "1998-06-15", colours: ["#1f5c3a", "#d9f0a0"] },
  { id: "live", artist: "lanterns", title: "Live in Leeds", date: "1999", secondary: ["Live"], colours: ["#444444", "#ffffff"] },
  { id: "tides", artist: "harbour", title: "Winter Tides", date: "2004-11-08", barcode: "5012345678900", colours: ["#204060", "#c0e0ff"] },
  { id: "wordless", artist: "quiet", title: "Untold", date: "1987-05-04", wordless: true, colours: ["#0d5c63", "#ff6b35"] },
  { id: "wordy", artist: "quiet", title: "Untold Stories", date: "1990", colours: ["#eeeeee", "#222222"] },
];
const NEW = { id: "fresh", artist: "lanterns", title: "Paper Boats", date: day(-5), colours: ["#5a2d82", "#ffd0ee"] };
let released = [];

const credit = (a) => [{ name: ARTISTS[a], artist: { id: a, name: ARTISTS[a], "sort-name": ARTISTS[a].replace(/^The (.+)/, "$1, The") } }];
const group = (a) => ({ id: a.id, title: a.title, "first-release-date": a.date, "primary-type": "Album", "secondary-types": a.secondary ?? [], "artist-credit": credit(a.artist) });
const wordsIn = (s) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];

const BAND = [["ann", "Ann Archer", "lead vocals"], ["bill", "Bill Bright", "guitar"]].map(([id, name, plays]) => ({ type: "member of band", direction: "backward", attributes: [plays], artist: { id, name } }));
const edition = (a) => ({
  id: `cd-${a.id}`,
  "label-info": [{ "catalog-number": "JCD 10", label: { name: "Lochside Records" } }],
  "release-group": { genres: [{ name: "indie rock", count: 3 }] },
  relations: [
    { type: "producer", artist: { id: "pru", name: "Pru Dawson" } },
    { type: "mix", artist: { id: "max", name: "Max Fader" } },
  ],
  media: [
    {
      tracks: ["First Light", `${a.title} (theme)`, "The Long Way Home"].map((title, i) => ({
        title,
        length: 200_000 + i * 31_000,
        recording: { relations: i ? [] : [{ type: "instrument", attributes: ["guest", "cello"], artist: { id: "gus", name: "Gus Guest" } }] },
      })),
    },
  ],
});

/** How many letters differ, near enough for a pretend catalogue. */
const slips = (a, b) => (!a || !b ? a.length + b.length : a[0] === b[0] ? slips(a.slice(1), b.slice(1)) : 1 + Math.min(slips(a.slice(1), b), slips(a, b.slice(1)), slips(a.slice(1), b.slice(1))));
/** Whether a name has something like one of the unquoted words of a search: "slo OR slo* OR slo~". */
const like = (name, asked) =>
  asked.split(" OR ").some((w) => {
    const word = w.replace(/[*~]/, "");
    return wordsIn(name).some((h) => h === word || (w.endsWith("*") && h.startsWith(word)) || (w.endsWith("~") && Math.abs(h.length - word.length) < 3 && slips(h, word) < 3));
  });

let typing = 0;
function catalogue(url) {
  const all = [...ALBUMS, ...released];
  const path = url.pathname.replace("/ws/2/", "");
  const q = url.searchParams.get("query") ?? "";
  const quoted = [...new Set([...q.matchAll(/"([^"]+)"/g)].map((m) => m[1]))];
  // Who's on each album, who made it, and its songs.
  if (path === "release" && url.searchParams.has("release-group")) return { releases: [{ id: `cd-${url.searchParams.get("release-group")}`, country: "GB", date: "1995", media: [{ format: "CD" }], "cover-art-archive": { front: true }, relations: url.searchParams.get("inc") === "url-rels" && url.searchParams.get("release-group") === "lamps" ? [{ url: { resource: "https://itunes.apple.com/us/album/id42" } }] : [] }, { id: "japan", country: "JP", media: [{ format: "CD" }], "cover-art-archive": { front: true } }] };
  if (path.startsWith("release/")) return edition(all.find((a) => path === `release/cd-${a.id}`));
  if (path.startsWith("artist/")) return { id: path.split("/")[1], name: ARTISTS[path.split("/")[1]], relations: path === "artist/lanterns" ? BAND : [] };
  if (path === "release") return { releases: all.filter((a) => a.barcode && q.includes(a.barcode)).map((a) => ({ id: `cd-${a.id}`, "artist-credit": credit(a.artist), "release-group": group(a) })) };
  if (/[*~]/.test(q)) {
    typing++;
    if (path === "artist") return { artists: Object.entries(ARTISTS).filter(([, n]) => like(n, q.match(/^artist:\((.+)\)$/)[1])).map(([id, name]) => ({ id, name, type: "Group" })) };
    const each = [...q.matchAll(/\+\(releasegroup:\(([^)]+)\)/g)].map((m) => m[1]);
    const near = all.filter((a) => each.every((w) => like(`${a.title} ${ARTISTS[a.artist]}`, w)));
    return { "release-groups": near.map(group), count: near.length };
  }
  if (path === "artist") return { artists: Object.entries(ARTISTS).filter(([, n]) => quoted.some((w) => wordsIn(n).includes(w))).map(([id, name]) => ({ id, name })) };
  if (path.startsWith("release-group/")) return group(all.find((a) => a.id === path.split("/")[1]));
  const artist = url.searchParams.get("artist");
  const some = (a, name) => quoted.some((w) => wordsIn(name).includes(w));
  const found = artist
    ? all.filter((a) => a.artist === artist)
    : q.includes("arid:")
      ? all.filter((a) => q.includes(`arid:${a.artist}`) && a.date >= day(-365))
      : q.startsWith("artist:(")
        ? all.filter((a) => some(a, a.title) && some(a, ARTISTS[a.artist]))
        : all.filter((a) => quoted.every((w) => wordsIn(`${a.title} ${ARTISTS[a.artist]}`).includes(w)));
  return { "release-groups": found.map(group), "release-group-count": found.length, count: found.length };
}

// ---------------------------------------------------------------- a pretend private repository

const files = new Map();
const shaOf = (b) => createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");
function github(req, url) {
  if (req.headers()["authorization"] !== "Bearer test-key") return { status: 401, json: {} };
  if (url.pathname === "/user") return { json: { login: "someone" } };
  if (url.pathname === "/repos/someone/juracd-library") return { json: { private: true, permissions: { push: true } } };
  const file = url.pathname.split("/contents/")[1];
  const old = files.get(file);
  if (req.method() === "GET") return old ? { body: old } : { status: 404, json: {} };
  const { content, sha } = req.postDataJSON();
  if (old && sha !== shaOf(old)) return { status: 409, json: {} };
  files.set(file, Buffer.from(content, "base64"));
  return { json: {} };
}

// ---------------------------------------------------------------- a pretend Google that knows one cover

let photosAsked = 0;
/** Requests about a photo still to be lost on the way, as an iPhone can lose them. */
let toLose = 1;
function google(req, url) {
  if (req.headers()["x-goog-api-key"] !== "good-key") return { status: 400, json: { error: { code: 400, message: "API key not valid. Please pass a valid API key." } } };
  if (req.method() === "GET") return { json: {} };
  // The best model's allowance is used up, so the next one has to be asked.
  if (url.pathname.includes("gemini-3.8-flash")) return { status: 429, json: { error: { code: 429, message: "Quota exceeded" } } };
  const { text } = req.postDataJSON().contents[0].parts[0];
  if (text) {
    if (/@|http/.test(text)) throw new Error("Addresses in an email went to Google");
    return { json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ albums: [{ artist: "The Paper Lanterns", title: "Slow Morning", genre: "Folk" }, { artist: "Quill", title: "Untold", genre: "" }] }) }] } }] } };
  }
  if (!req.postDataJSON().contents[0].parts[0].inlineData.data) return { status: 400, json: {} };
  photosAsked++;
  return { json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ albums: [{ artist: "Quill", title: "Untold" }] }) }] } }] } };
}

// ---------------------------------------------------------------- a pretend Wikimedia: one band's photos

const FACES = { "Lanterns on stage.jpg": "#b3541e", "Lanterns 1994.jpg": "#3d5a80", "Harbour.jpg": "#5b8e7d" };
function wikimedia(url) {
  const p = url.searchParams;
  if (p.get("list") === "search") return { query: { search: p.get("srsearch").endsWith("=lanterns") ? [{ title: "Q1" }] : [] } };
  if (p.get("action") === "wbgetclaims") {
    const value = { P18: "Lanterns on stage.jpg", P373: "The Paper Lanterns" }[p.get("property")];
    return { claims: { [p.get("property")]: [{ rank: "normal", mainsnak: { datavalue: { value } } }] } };
  }
  const titles = p.get("titles")?.split("|").map((t) => t.replace("File:", "")) ?? Object.keys(FACES).filter((f) => p.get("generator") === "search" ? /Lantern/.test(p.get("gsrsearch")) || f === "Harbour.jpg" : f.startsWith("Lanterns"));
  const pages = titles.map((t, i) => [i + 1, { title: `File:${t}`, index: i + 1, imageinfo: [{ mime: "image/jpeg", thumburl: `https://thumb.wikimedia.org/${encodeURIComponent(t)}` }] }]);
  return { query: { pages: Object.fromEntries(pages) } };
}
const faceSvg = (colour) => `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="380"><rect width="500" height="380" fill="${colour}"/><g fill="#f2d5bd"><circle cx="190" cy="130" r="48"/><circle cx="310" cy="120" r="48"/></g><g fill="#222"><path d="M110 380V270q80-90 160 0V380zM230 380V260q80-90 160 0V380z"/></g></svg>`;

// ---------------------------------------------------------------- pictures

const coverSvg = (a) => `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500">
  <rect width="500" height="500" fill="${a.colours[0]}"/>
  <circle cx="${120 + (a.title.length * 37) % 260}" cy="290" r="110" fill="${a.colours[1]}"/>
  <rect y="${380 - a.title.length * 3}" width="500" height="24" fill="${a.colours[1]}" opacity=".6"/>
  ${a.wordless ? '<path d="M0 0L190 0L0 190Z" fill="#f7d6bf"/></svg>' : words(a)}`;
const words = (a) => `<text x="250" y="78" font-family="Liberation Sans, Arial" font-weight="bold" font-size="42" fill="#fff" text-anchor="middle">${ARTISTS[a.artist]}</text>
  <text x="250" y="465" font-family="Liberation Sans, Arial" font-weight="bold" font-size="44" fill="#fff" text-anchor="middle">${a.title}</text>
</svg>`;

/** The bars of an EAN-13 barcode. */
function barcodeSvg(code) {
  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  const R = L.map((s) => s.replace(/./g, (c) => (c === "0" ? "1" : "0")));
  const G = R.map((s) => [...s].reverse().join(""));
  const odd = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"][code[0]];
  const d = [...code].map(Number);
  const bars = `101${d.slice(1, 7).map((n, i) => (odd[i] === "L" ? L : G)[n]).join("")}01010${d.slice(7).map((n) => R[n]).join("")}101`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#fff"/>${[...bars].map((b, i) => (b === "1" ? `<rect x="${200 + i * 4}" y="200" width="4" height="180"/>` : "")).join("")}</svg>`;
}

const ean = (first12) => first12 + ((10 - ([...first12].reduce((s, c, i) => s + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
ALBUMS.find((a) => a.id === "tides").barcode = ean("501234567890");
ALBUMS.find((a) => a.id === "wordy").barcode = ean("501234567891");

// ---------------------------------------------------------------- the run

const server = await preview({ preview: { port: 4179, strictPort: true, host: "127.0.0.1" }, logLevel: "error" });
const address = server.resolvedUrls.local[0];
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined });
const problems = [];
const covers = new Map();

const drawing = await browser.newPage();
async function draw(html, width, height, type = "png") {
  await drawing.setViewportSize({ width, height });
  await drawing.setContent(`<body style="margin:0">${html}</body>`);
  return drawing.screenshot({ type });
}
for (const a of [...ALBUMS, NEW]) if (a.id !== "live") covers.set(a.id, await draw(coverSvg(a), 500, 500));
covers.set("japan", await draw(coverSvg({ artist: "lanterns", title: "Japanese", colours: ["#8b0000", "#ffd700"] }), 500, 500));
const faces = new Map();
for (const [f, colour] of Object.entries(FACES)) faces.set(f, await draw(faceSvg(colour), 500, 380, "jpeg"));
/** A cover as photographed: on a table, a little crooked, not quite centred. */
const photoOf = (id) =>
  draw(`<div style="width:900px;height:1200px;background:#a98b6a;display:grid;place-items:center"><img style="width:720px;transform:translate(8px,-14px) rotate(1.5deg);box-shadow:0 8px 40px #0008" src="data:image/png;base64,${covers.get(id).toString("base64")}"></div>`, 900, 1200, "jpeg");
const lampsPhoto = await photoOf("lamps");
const wordlessPhoto = await photoOf("wordless");
/** The same photo, with the phone or the CD held sideways: the cover's top is on the left. */
const sideways = (photo) => draw(`<img style="display:block;transform-origin:0 0;transform:translateY(900px) rotate(-90deg)" src="data:image/jpeg;base64,${photo.toString("base64")}">`, 1200, 900, "jpeg");
const lampsSideways = await sideways(lampsPhoto);
const wordlessSideways = await sideways(wordlessPhoto);
const barcodePhoto = await draw(barcodeSvg(ALBUMS.find((a) => a.id === "tides").barcode), 800, 600, "jpeg");

async function device(name, options) {
  const context = await browser.newContext({ ...options, serviceWorkers: "block", locale: "en-GB" });
  await context.route((u) => !u.href.startsWith(address) && /^https?:$/.test(u.protocol), (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (url.host === "musicbrainz.org") return route.fulfill({ json: catalogue(url), headers: cors });
    if (url.host === "coverartarchive.org") {
      const png = covers.get(url.pathname.split("/")[2].replace(/^cd-/, ""));
      return route.fulfill(png ? { body: png, contentType: "image/png", headers: cors } : { status: 404, headers: cors });
    }
    if (url.host === "itunes.apple.com") {
      // Asked for music by an iPhone, the real one sends the answer to its app.
      if (url.searchParams.has("media")) return route.abort();
      const a = [...ALBUMS, NEW].find((x) => ["wordy", "fresh"].includes(x.id) && url.searchParams.get("term") === `${ARTISTS[x.artist]} ${x.title}`);
      return route.fulfill({ json: { results: a ? [{ collectionName: a.title, artistName: ARTISTS[a.artist], collectionViewUrl: `https://music.apple.com/gb/album/${a.id}/1` }] : [] }, headers: cors });
    }
    if (["www.wikidata.org", "commons.wikimedia.org"].includes(url.host)) return route.fulfill({ json: wikimedia(url), headers: cors });
    if (url.host === "thumb.wikimedia.org") return route.fulfill({ body: faces.get(decodeURIComponent(url.pathname.slice(1))), contentType: "image/jpeg", headers: cors });
    if (url.host === "generativelanguage.googleapis.com" && req.method() === "POST" && toLose > 0) {
      toLose--;
      return route.abort("connectionreset");
    }
    if (url.host === "generativelanguage.googleapis.com") return route.fulfill({ ...google(req, url), headers: cors });
    if (url.host === "api.github.com") return route.fulfill({ ...github(req, url), headers: cors });
    problems.push(`${name} asked for ${url.href}`);
    return route.abort();
  });
  // Only Safari on an iPhone says whether a page was opened from the Home Screen.
  if (name === "iPhone") await context.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: false }));
  // A pretend camera, turned away once, and then showing whatever a step puts in front of it.
  if (name === "iPhone") {
    await context.addInitScript(() => {
      const c = Object.assign(document.createElement("canvas"), { width: 1080, height: 1920 });
      const pen = c.getContext("2d");
      let picture = null;
      let asked = 0;
      setInterval(() => {
        pen.fillStyle = "#8a7a66";
        pen.fillRect(0, 0, c.width, c.height);
        if (picture) pen.drawImage(picture, 100, 630, 880, 660);
      }, 50);
      window.showCamera = async (svg) => {
        picture = null;
        if (!svg) return;
        const img = new Image();
        img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
        await img.decode();
        picture = img;
      };
      navigator.mediaDevices.getUserMedia = async () => {
        if (!asked++) throw new DOMException("No", "NotAllowedError");
        return c.captureStream(20);
      };
    });
  }
  const page = await context.newPage();
  page.setDefaultTimeout(15_000);
  page.on("pageerror", (e) => problems.push(`${name}: ${e.message}`));
  // Requests to Google are lost on purpose.
  const meant = (m) => /ERR_CONNECTION_RESET/.test(m.text()) && m.location().url.startsWith("https://generativelanguage.googleapis.com/");
  page.on("console", (m) => m.type() === "error" && !meant(m) && !/status of 4(0[014]|29)|^Estimating resolution/.test(m.text()) && problems.push(`${name}, step ${step}: ${m.text()} ${m.location().url}`));
  await page.goto(address);
  return page;
}

let step = 0;
async function shot(page, name) {
  step++;
  console.log(`✓ ${name}`);
  const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth + Math.max(0, document.querySelector("main").scrollWidth - document.querySelector("main").clientWidth));
  if (wide > 0) throw new Error(`${name}: ${wide} px too wide for the screen`);
  if (!SHOTS) return;
  await page.waitForTimeout(400);
  await page.screenshot({ path: `smoke-shots/${String(step).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png` });
}
/** Goes to a screen, and waits for it: the address changes a moment after the click. */
async function tab(page, name) {
  const nav = page.getByRole("navigation");
  // A phone has these under two buttons.
  const under = { Artists: "Library", Albums: "Library", "Wish list": "Lists", Ordered: "Lists", Upcoming: "Lists", Pitchfork: "Lists" }[name];
  const button = nav.getByRole("button", { name: under });
  const inside = !!under && (await button.isVisible());
  if (inside) await button.click();
  await nav.getByRole("button", { name }).click();
  await nav.locator('[aria-current="page"]:visible', { hasText: inside ? under : name }).waitFor();
}
/** A finger drawn to the left across an album's cover. */
async function swipe(page, title) {
  const cover = page.locator(".tile", { has: page.locator(".tile-title", { hasText: new RegExp(`^${title}$`) }) }).locator(".cover");
  await cover.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await cover.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const send = (type, by) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x: x + width - 14 - by, y: y + height / 2 }] });
  await send("touchStart", 0);
  for (let by = 6; by <= 78; by += 12) await send("touchMove", by);
  await send("touchEnd");
  await cdp.detach();
}
/** One of the pages under Extras. */
async function extra(page, name) {
  await tab(page, "Extras");
  await page.locator(".extra", { hasText: name }).click();
}
const pick = (page, label, picture) => page.locator("label", { hasText: label }).locator("input").setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: picture });
/** What's asked when a CD goes on the shelf: skipped, unless a step is about it. */
async function skip(page) {
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await page.locator(".ask").waitFor({ state: "detached" });
}
const see = (page, text) => page.getByText(text).first().waitFor();

try {
  const phone = await device("iPhone", devices["iPhone 15"]);
  await see(phone, "Your shelf is empty");
  await see(phone, "Put JuraCD on your Home Screen first");
  await shot(phone, "phone empty library");
  await phone.getByRole("button", { name: "Dismiss" }).click();

  // A photo of a cover: its words are read on the device and the right album comes first.
  await phone.getByRole("button", { name: "Add your first CD" }).click();
  await shot(phone, "phone add");
  await pick(phone, "Photograph a CD", lampsPhoto);
  await phone.locator(".choices li").first().waitFor({ timeout: 90_000 });
  const first = await phone.locator(".choices li strong").first().textContent();
  if (first !== "Midnight Railway") throw new Error(`The photo was taken for ${first}`);
  await see(phone, "Is this it?");
  await shot(phone, "phone photo recognised");
  await phone.getByRole("button", { name: "Add Midnight Railway" }).click();
  await see(phone, "Added to your library");
  await shot(phone, "phone asked about a CD");
  await skip(phone);
  await see(phone, "is in your library");

  // The artist's other albums are listed, greyed out, and can be ticked.
  await phone.getByRole("button", { name: "See The Paper Lanterns" }).click();
  await phone.getByRole("checkbox", { name: "I have Slow Morning" }).waitFor();
  await phone.locator(".artist-top .face img").waitFor();
  if ((await phone.locator(".tile.missing").count()) !== 2) throw new Error("Expected two greyed-out studio albums");
  await shot(phone, "phone artist");
  await phone.getByRole("checkbox", { name: "I have Slow Morning" }).click();
  await skip(phone);
  if ((await phone.locator(".tile.missing").count()) !== 1) throw new Error("Ticking didn't take");

  // The barcode on the back.
  await tab(phone, "Add");
  await pick(phone, "Photograph a", barcodePhoto);
  await phone.getByRole("button", { name: "Add Winter Tides" }).click();
  await phone.getByLabel("Where I bought it").fill("Glasgow market");
  await phone.getByLabel("Price").fill("3");
  await phone.locator(".money.pounds").waitFor();
  await phone.getByLabel("Condition").selectOption("Very good");
  await shot(phone, "phone told about a CD");
  await phone.getByRole("button", { name: "Save", exact: true }).click();
  await phone.locator(".ask").waitFor({ state: "detached" });
  await see(phone, "is in your library");

  // Typing, and adding by hand something the catalogue hasn't got.
  await phone.getByRole("searchbox").fill("glass orchard");
  await phone.getByRole("button", { name: "Find" }).click();
  await phone.getByRole("button", { name: "Add Glass Orchard" }).waitFor();
  await shot(phone, "phone typed search");

  // Suggestions while typing, slips and all.
  await phone.getByRole("button", { name: "Start again" }).click();
  await phone.getByRole("searchbox").pressSequentially("papr lant", { delay: 40 });
  await phone.locator(".found button", { hasText: "All their albums" }).waitFor();
  await phone.locator(".found button", { hasText: "Glass Orchard" }).waitFor();
  await phone.getByText("Searching…").waitFor({ state: "detached" });
  if (typing > 6) throw new Error(`Typing one name asked the catalogue ${typing} times`);
  await shot(phone, "phone suggestions");
  await phone.locator(".found button", { hasText: "All their albums" }).click();
  await phone.getByRole("button", { name: "Add Glass Orchard" }).waitFor();
  await phone.getByRole("searchbox").fill("untoled");
  await phone.locator(".found button", { hasText: "1987" }).click();
  await see(phone, "Is this it?");
  await phone.getByRole("button", { name: "Add Untold by Quill" }).waitFor();
  await phone.getByRole("searchbox").fill("glas orchrd");
  await phone.getByRole("button", { name: "Find" }).click();
  await see(phone, "here's the nearest");
  await phone.getByRole("button", { name: "Add Glass Orchard" }).waitFor();
  await shot(phone, "phone misspelt search");
  await phone.getByRole("searchbox").fill("cousin's demo");
  await phone.getByRole("button", { name: "Find" }).click();
  await see(phone, "Nothing found");
  await phone.getByRole("button", { name: "Add it by hand" }).click();
  await phone.getByLabel("Artist").fill("My Cousin's Band");
  await phone.getByLabel("Year").fill("2011");
  await phone.getByRole("button", { name: "Add", exact: true }).last().click();
  await skip(phone);
  await see(phone, "is in your library");

  // An album's own page: notes and my own photo.
  await tab(phone, "Albums");
  await see(phone, "4 CDs");
  await shot(phone, "phone library");
  await phone.getByRole("button", { name: "Winter Tides by" }).click();
  for (const [label, wanted] of [["Where I bought it", "Glasgow market"], ["Price", "3"], ["Condition", "Very good"]]) {
    const got = await phone.getByLabel(label).inputValue();
    if (got !== wanted) throw new Error(`${label} should be ${wanted}, not ${got}`);
  }
  await phone.getByLabel("Notes").fill("Signed copy");
  await see(phone, "Pru Dawson");
  await phone.locator(".case").click({ button: "right" });
  await phone.getByRole("menuitem", { name: "Change cover" }).click();
  await phone.getByRole("button", { name: "Cover from JP" }).locator("img").waitFor();
  await shot(phone, "phone choose cover");
  await pick(phone, "Use my own photo", lampsPhoto);
  await phone.locator(".case").click({ button: "right" });
  await phone.getByRole("menuitem", { name: "Change cover" }).click();
  await phone.getByRole("button", { name: "Use the usual cover" }).waitFor();
  await phone.getByRole("button", { name: "Cancel" }).click();
  await shot(phone, "phone album");
  await phone.getByLabel("Notes").scrollIntoViewIfNeeded();
  await shot(phone, "phone own notes");
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  await phone.getByRole("searchbox").fill("£3");
  await see(phone, "1 of your 4 CDs");
  await phone.getByRole("searchbox").fill("signed");
  await see(phone, "1 of your 4 CDs");
  await phone.getByRole("searchbox").fill("glasgow");
  await see(phone, "1 of your 4 CDs");
  await phone.getByRole("searchbox").fill("long way home");
  await see(phone, "Song: The Long Way Home");
  await see(phone, "3 of your 4 CDs");
  await shot(phone, "phone song search");
  await phone.getByRole("searchbox").fill("winter tydes");
  await see(phone, "here's the nearest");
  await see(phone, "1 of your 4 CDs");
  await shot(phone, "phone misspelt library search");
  await phone.getByRole("searchbox").fill("lanterns");
  await see(phone, "Not in your collection");
  await shot(phone, "phone search");
  await phone.getByRole("searchbox").fill("");

  // Albums or artists, in thumbnails or a list, each in its own order.
  const names = () => phone.locator("main .tile-title").allTextContents();
  const expectNames = async (...wanted) => {
    const got = await names();
    if (got.join() !== wanted.join()) throw new Error(`Expected ${wanted}, but saw ${got}`);
  };
  await phone.getByText("4 CDs", { exact: true }).waitFor();
  await phone.getByLabel("Sort by").selectOption({ label: "Album Z–A" });
  await expectNames("Winter Tides", "Slow Morning", "Midnight Railway", "cousin's demo");
  await phone.getByRole("button", { name: "List", exact: true }).click();
  await phone.locator(".list .tile").first().waitFor();
  await shot(phone, "phone album list");
  // As spines on a shelf: one slides out, and its cover opens it.
  await phone.getByRole("button", { name: "Shelf", exact: true }).click();
  const spines = await phone.locator(".spine b").allTextContents();
  if (spines.length !== 4 || spines[0] !== "Harbour Street") throw new Error(`The shelf has ${spines}`);
  await phone.getByRole("button", { name: "Slow Morning by" }).click();
  await phone.locator(".caption", { hasText: "Slow Morning" }).waitFor();
  await phone.waitForTimeout(900);
  await shot(phone, "phone shelf");
  await phone.getByRole("button", { name: "Open Slow Morning" }).click();
  await phone.getByRole("dialog", { name: "Slow Morning" }).waitFor();
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  // Or big covers to flick through.
  await phone.getByRole("button", { name: "Flick through" }).click();
  await phone.locator(".caption", { hasText: "Winter Tides" }).waitFor();
  await phone.getByRole("button", { name: "Slow Morning by" }).click();
  await phone.locator(".caption", { hasText: "2 of 4" }).waitFor();
  await phone.waitForTimeout(600);
  await shot(phone, "phone flick through");
  await phone.getByRole("button", { name: "List", exact: true }).click();
  await tab(phone, "Artists");
  await see(phone, "3 artists");
  await phone.locator(".face img").waitFor();
  await phone.getByLabel("Sort by").selectOption({ label: "Name Z–A" });
  await expectNames("The Paper Lanterns", "My Cousin's Band", "Harbour Street");
  await shot(phone, "phone artist thumbnails");
  await phone.getByRole("button", { name: "List", exact: true }).click();
  await shot(phone, "phone artist list");

  // Another photo for an artist.
  await phone.locator(".tile", { hasText: "The Paper Lanterns" }).getByRole("button").click();
  await phone.getByRole("button", { name: "Change photo" }).click();
  await phone.getByRole("button", { name: "Lanterns 1994" }).locator("img").waitFor();
  await shot(phone, "phone choose artist photo");
  await phone.getByRole("button", { name: "Lanterns 1994" }).click();
  await phone.getByRole("link", { name: "Photo credit" }).waitFor();
  if (!(await phone.getByRole("link", { name: "Photo credit" }).getAttribute("href")).endsWith("Lanterns_1994.jpg")) throw new Error("The chosen photo wasn't used");
  await phone.locator(".artist-top .face img").waitFor();
  await tab(phone, "Artists");
  await phone.locator(".tile", { hasText: "Harbour Street" }).getByRole("button").click();
  // The cover of one of their albums.
  await phone.getByRole("button", { name: "Change photo" }).click();
  const albumCover = phone.locator('.choose button[aria-label^="Cover of"]').first();
  await albumCover.locator("img").waitFor();
  await shot(phone, "phone choose album cover");
  const coverShown = await albumCover.locator("img").getAttribute("src");
  await albumCover.click();
  await phone.waitForFunction((src) => document.querySelector(".artist-top .face img")?.getAttribute("src") === src, coverShown);
  if (await phone.getByRole("link", { name: "Photo credit" }).count()) throw new Error("An album cover has a photo credit");
  await shot(phone, "phone album cover for artist");
  await phone.getByRole("button", { name: "Change photo" }).click();
  await phone.locator('.choose button[aria-pressed="true"][aria-label^="Cover of"]').waitFor();
  await pick(phone, "Use my own photo", lampsPhoto);
  await phone.locator(".artist-top .face img").waitFor();
  await tab(phone, "Artists");
  // The layout and order are remembered.
  await phone.reload();
  await see(phone, "3 artists");
  await phone.locator(".list .tile").first().waitFor();
  await expectNames("The Paper Lanterns", "My Cousin's Band", "Harbour Street");
  await tab(phone, "Albums");

  // Everything's still there after closing the app.
  await phone.reload();
  await see(phone, "4 CDs");

  // One that's already on the shelf.
  await tab(phone, "Add");
  await pick(phone, "Photograph a CD", lampsPhoto);
  await phone.getByRole("alert").getByText("You already have this CD").waitFor({ timeout: 40_000 });
  await shot(phone, "phone already have it");
  await phone.getByRole("button", { name: "Start again" }).click();

  // Photographed sideways: its words are still read, and the photo is turned the right way up.
  const upright = async () => {
    const [w, h] = await phone.getByAltText("Your photo").evaluate(async (img) => (await img.decode(), [img.naturalWidth, img.naturalHeight]));
    if (w >= h) throw new Error("The sideways photo wasn't turned");
  };
  await pick(phone, "Photograph a CD", lampsSideways);
  await phone.getByRole("alert").getByText("You already have this CD").waitFor({ timeout: 60_000 });
  await upright();
  await shot(phone, "phone sideways words");
  await phone.getByRole("button", { name: "Start again" }).click();

  // A cover with no words: no use to the reader, but its picture is recognised once that's turned on.
  await pick(phone, "Photograph a CD", wordlessPhoto);
  await see(phone, "Couldn't tell which CD this is");
  await phone.getByRole("button", { name: "Turn on free picture recognition" }).scrollIntoViewIfNeeded();
  await shot(phone, "phone no words");
  await phone.getByRole("button", { name: "Turn on free picture recognition" }).click();
  await phone.getByLabel("Google key").fill("bad-key");
  await phone.getByRole("button", { name: "Turn on" }).click();
  await see(phone, "Google didn't accept that key");
  await phone.getByLabel("Google key").scrollIntoViewIfNeeded();
  await shot(phone, "phone recognition settings");
  await phone.getByLabel("Google key").fill("good-key");
  await phone.getByRole("button", { name: "Turn on" }).click();
  await see(phone, "Picture recognition is on. Google");
  await tab(phone, "Add");
  await pick(phone, "Photograph a CD", wordlessSideways);
  await see(phone, "Is this it?");
  await upright();
  await phone.getByRole("button", { name: "Add Untold by Quill" }).waitFor();
  if (photosAsked !== 1) throw new Error("Google wasn't asked about the picture");
  await shot(phone, "phone wordless recognised");
  await phone.getByRole("button", { name: "Start again" }).click();
  // Google can't be reached at all: it says why.
  toLose = 99;
  await pick(phone, "Photograph a CD", wordlessPhoto);
  await phone.getByText("The connection to Google was lost").waitFor({ timeout: 60_000 });
  toLose = 0;
  await shot(phone, "phone google lost");
  await phone.getByRole("button", { name: "Start again" }).click();

  // An artist with nothing on the shelf, looked at without being added.
  await tab(phone, "Artists");
  if (await phone.getByRole("button", { name: /Find an? (new )?artist/ }).count()) throw new Error("Artists are found from Add now");
  await tab(phone, "Wish list");
  await phone.getByRole("button", { name: "Find an artist" }).click();
  await phone.getByPlaceholder("Any artist or band").pressSequentially("quil", { delay: 40 });
  await phone.locator(".found button", { hasText: "Quill" }).waitFor();
  await shot(phone, "phone find artist");
  await phone.locator(".found button", { hasText: "Quill" }).click();
  await phone.getByRole("button", { name: "Wish for Untold", exact: true }).waitFor();
  await phone.reload();
  await phone.getByRole("button", { name: "Wish for Untold", exact: true }).waitFor();
  await tab(phone, "Artists");
  await see(phone, "3 artists");
  if (await phone.getByText("Quill").count()) throw new Error("Looking at an artist added them");
  await phone.goBack();
  await phone.getByRole("button", { name: "Wish for Untold", exact: true }).click();
  await phone.locator('.heart[aria-pressed="true"]').waitFor();
  await phone.getByRole("button", { name: "Wish for Untold Stories" }).click();
  await shot(phone, "phone new artist");
  await tab(phone, "Artists");
  await see(phone, "2 on your wish list");
  await shot(phone, "phone artists with none");

  // From Add: all of an artist's albums, each to wish for or to open in Apple Music.
  await tab(phone, "Add");
  await phone.getByRole("searchbox").pressSequentially("quil", { delay: 40 });
  await phone.locator(".found button", { hasText: "All their albums" }).filter({ hasText: "Quill" }).click();
  const wishStories = phone.getByRole("button", { name: "Wish for Untold Stories by Quill" });
  await wishStories.click();
  await see(phone, "Untold Stories is off your wish list");
  await wishStories.click();
  await see(phone, "Untold Stories is on your wish list");
  await phone.locator('.choices a[href="https://music.apple.com/gb/album/wordy/1"]').waitFor();
  await phone.getByRole("img", { name: "Not on Apple Music" }).first().waitFor();
  await shot(phone, "phone add or wish");
  await phone.getByRole("button", { name: "See all about Quill" }).click();
  await phone.getByRole("button", { name: "Wish for Untold", exact: true }).waitFor();

  // The wish list, and its searches of the shops.
  await tab(phone, "Wish list");
  const search = async (shop) => new URL(await phone.getByRole("link", { name: `Look for Untold Stories on ${shop}`, exact: true }).getAttribute("href"));
  if ((await search("Amazon")).searchParams.get("k") !== "Quill Untold Stories CD") throw new Error("Expected an Amazon search");
  if ((await search("eBay")).searchParams.get("_nkw") !== "Quill Untold Stories CD") throw new Error("Expected an eBay search");
  const wished = () => phone.locator(".wished .tile-title").allTextContents();
  await phone.getByLabel("Sort by").selectOption("title-z");
  if ((await wished()).join() !== "Untold Stories,Untold") throw new Error(`The wish list is in the order ${await wished()}`);
  await shot(phone, "phone wish list");
  // One that's been ordered moves to a list of its own, says when, and needs no shops.
  await phone.getByLabel("I've ordered Untold", { exact: true }).click();
  await see(phone, "1 album to look out for");
  await phone.getByRole("button", { name: "Undo" }).click();
  await see(phone, "2 albums to look out for");
  await phone.getByLabel("I've ordered Untold", { exact: true }).click();
  await see(phone, "Untold has moved to Ordered");
  await tab(phone, "Ordered");
  await see(phone, "1 album on the way");
  if (await phone.getByRole("link", { name: "Look for Untold on eBay" }).count()) throw new Error("An ordered album shouldn't be looked for");
  // It's off the wish list, so it has no heart, and a swipe says which list it leaves.
  if (await phone.getByRole("button", { name: "Wish for Untold", exact: true }).count()) throw new Error("An ordered album shouldn't have a heart");
  await shot(phone, "phone ordered list");
  await swipe(phone, "Untold");
  await see(phone, "Untold is off your Ordered list");
  await phone.getByRole("button", { name: "Undo" }).click();
  await see(phone, "1 album on the way");
  await phone.getByLabel("I've ordered Untold", { exact: true }).click();
  await see(phone, "Nothing on order");
  await shot(phone, "phone nothing ordered");
  await tab(phone, "Wish list");
  await phone.getByLabel("Search your wish list").fill("stories");
  await see(phone, "1 of 2");
  await shot(phone, "phone wish list search");
  await phone.getByRole("button", { name: "Clear", exact: true }).click();
  await see(phone, "2 albums to look out for");
  if (await phone.getByRole("button", { name: "Clear", exact: true }).count()) throw new Error("There's an X with nothing to clear");
  await phone.getByRole("button", { name: "Untold Stories by Quill" }).click();
  await phone.getByRole("dialog").getByRole("link", { name: "Look for Untold Stories on eBay" }).waitFor();
  if ((await phone.getByRole("dialog").locator(".shops .shop-logo").count()) !== 2) throw new Error("The shops should show their logos");
  // Listening opens the album itself.
  await phone.getByRole("dialog").locator('a[href="https://music.apple.com/gb/album/wordy/1"]').and(phone.getByRole("link", { name: /on Apple Music$/ })).waitFor();
  await shot(phone, "phone wished album");
  await phone.getByRole("dialog").getByLabel(/^Ordered/).check();
  await phone.getByRole("dialog").locator(".shops").waitFor({ state: "detached" });
  if (await phone.getByRole("dialog").getByLabel("On my wish list").count()) throw new Error("An ordered album isn't on the wish list");
  await shot(phone, "phone ordered album");
  await phone.getByRole("dialog").getByLabel(/^Ordered/).uncheck();
  await phone.getByRole("dialog").locator(".shops").waitFor();
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  await phone.getByRole("button", { name: "Wish for Untold Stories" }).click();
  await see(phone, "1 album to look out for");
  // Swiped away, and brought back.
  await swipe(phone, "Untold");
  await see(phone, "Untold is off your wish list");
  await see(phone, "Nothing on your wish list");
  await phone.getByRole("button", { name: "Undo" }).click();
  await see(phone, "1 album to look out for");
  // Ordered, for later on.
  await phone.getByLabel("I've ordered Untold", { exact: true }).click();

  // Albums out of Pitchfork's emails: a list pasted as it is, then an email that Google reads.
  await tab(phone, "Pitchfork");
  await see(phone, "Albums Pitchfork recommends");
  await shot(phone, "phone pitchfork empty");
  const copied = (text) =>
    phone.evaluate((t) => {
      navigator.clipboard.read = async () => {
        if (!t) throw new DOMException("No", "NotAllowedError");
        return [new ClipboardItem({ "text/plain": new Blob([t], { type: "text/plain" }) })];
      };
    }, text);
  await copied("");
  await phone.getByRole("button", { name: "Paste", exact: true }).click();
  await phone.getByLabel("An email or a list of albums").fill("Here they are:\n\nRock / indie\n\n• Quill – Untold Stories (Deluxe)\n• Nobody Much – Never Pressed EP\n\nFolk\n\n• Harbour Street – Winter Tides");
  await phone.getByRole("button", { name: "Find the albums" }).click();
  await see(phone, "3 albums added");
  await phone.locator(".tips .tip-genre", { hasText: "Rock / indie" }).first().waitFor();
  await phone.locator('.tips a[href="https://music.apple.com/gb/album/wordy/1"]').waitFor();
  await phone.getByRole("button", { name: "Untold Stories by Quill" }).waitFor();
  await see(phone, "Tap to look for it");
  await copied("From: news@example.com\n\nThere is plenty to hear this week, and it can be hard to know where to begin with it all.\nThe band's first record is a quiet joy from beginning to end, and we recommend it warmly.\nRead it at https://example.com/x?you=1 today, or tomorrow if you would rather wait a bit.");
  await phone.getByRole("button", { name: "Paste", exact: true }).click();
  await see(phone, "2 albums added");
  await phone.getByRole("button", { name: "Slow Morning by The Paper Lanterns" }).waitFor();
  await see(phone, "5 albums");
  await shot(phone, "phone pitchfork");
  // One genre at a time, which stays put while an album is looked at.
  const genre = phone.getByLabel("Genre", { exact: true });
  await genre.selectOption({ label: "Rock / indie (2)" });
  await see(phone, "2 albums");
  if ((await phone.locator(".tips .tile").count()) !== 2) throw new Error("Rock / indie should show its two albums");
  await shot(phone, "phone pitchfork genre");
  await phone.getByRole("button", { name: "Untold Stories by Quill" }).click();
  await phone.getByRole("dialog").waitFor();
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  await see(phone, "2 albums");
  await genre.selectOption({ label: "All genres" });
  await see(phone, "5 albums");
  await swipe(phone, "Never Pressed EP");
  await see(phone, "Never Pressed EP is off your Pitchfork list");
  await see(phone, "4 albums");
  await phone.getByRole("button", { name: "Undo" }).click();
  await see(phone, "5 albums");
  await swipe(phone, "Never Pressed EP");
  await see(phone, "4 albums");
  // Kept a moment after it's shown.
  await phone.waitForTimeout(500);
  await phone.reload();
  await see(phone, "4 albums");

  // Numbers, and something to play.
  await tab(phone, "Albums");
  await extra(phone, "Summary");
  await see(phone, "Spending counts the 1 of your 4 CDs");
  await see(phone, "Did you know?");
  await shot(phone, "phone summary");
  const told = await phone.locator(".facts").innerText();
  await phone.getByRole("button", { name: "Tell me more" }).click();
  const more = await phone.locator(".facts").innerText();
  if (more === told) throw new Error("There were no more facts");
  // Coming back tells different ones, not the same from the start.
  await extra(phone, "Summary");
  await see(phone, "Did you know?");
  if ([told, more].includes(await phone.locator(".facts").innerText())) throw new Error("The facts started from the beginning again");
  await phone.getByRole("button", { name: /^2010s/ }).click();
  if ((await phone.locator(".shelf li").count()) !== 1) throw new Error("The 2010s should show their one CD");
  await phone.locator(".genres").scrollIntoViewIfNeeded();
  await shot(phone, "phone summary charts");
  await phone.getByRole("button", { name: "Indie rock" }).click();
  await see(phone, "3 of your 4 CDs");
  await phone.getByRole("button", { name: "Pick one for me" }).click();
  await see(phone, "How about this one?");
  const suggested = await phone.getByRole("dialog").getByRole("heading").first().textContent();
  await shot(phone, "phone pick");
  await phone.getByRole("button", { name: "Pick another" }).click();
  await phone.waitForFunction((t) => document.querySelector(".sheet h2").textContent !== t, suggested);
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });

  // Who links the artists: the same producer, for one.
  await tab(phone, "Artists");
  await extra(phone, "Family tree");
  await phone.locator(".node.ring1").first().waitFor();
  await see(phone, "produced both");
  await shot(phone, "phone family tree");
  const middle = await phone.locator(".node.ring0").innerText();
  await phone.locator(".node.ring1").first().click();
  await phone.waitForFunction((was) => document.querySelector(".node.ring0").innerText !== was, middle);
  await phone.locator(".node.ring0").click();
  await see(phone, "Change photo");
  await phone.goBack();
  await phone.goBack();
  await phone.waitForFunction((was) => document.querySelector(".node.ring0")?.innerText === was, middle);
  await tab(phone, "Albums");

  // Two CDs at a time, and the order they add up to.
  await extra(phone, "Head to head");
  const pair = () => phone.locator(".side-title").allInnerTexts();
  await phone.locator(".side").nth(1).waitFor();
  const two = await pair();
  await shot(phone, "phone head to head");
  await phone.locator(".side").nth(1).click();
  await see(phone, `${two[1]} is your number 1.`);
  await phone.waitForFunction((was) => [...document.querySelectorAll(".side-title")].map((t) => t.innerText).join() !== was, two.join());
  await phone.getByRole("button", { name: "Undo" }).click();
  if ((await pair()).join() !== two.join()) throw new Error("Undo should bring back the same two");
  await see(phone, "0 picks so far");
  for (let i = 1; i <= 6; i++) {
    await phone.locator(".pair:not(.over) .side").first().click();
    await see(phone, i === 1 ? "1 pick so far" : `${i} picks so far`);
  }
  await see(phone, "You've been through every pair");
  if ((await phone.locator(".top li").count()) !== 4) throw new Error("All four should be in the order");
  await shot(phone, "phone favourites");
  const favourite = await phone.locator(".top li b").first().innerText();

  // The Cover wall fills the screen, in the style that was picked last.
  await extra(phone, "Cover wall");
  await phone.locator(".wall-tile img").first().waitFor();
  await shot(phone, "phone wall mosaic");
  const hung = await phone.locator(".wall-art").innerHTML();
  await phone.waitForFunction((was) => document.querySelector(".wall-art").innerHTML !== was, hung);
  // The buttons go by themselves; a tap brings them back.
  await phone.locator(".wall:not(.awake)").waitFor();
  await phone.locator(".wall-art").tap();
  await phone.locator(".wall.awake").waitFor();
  for (const [style, part] of [["Drifting", ".wall-strip"], ["One at a time", ".wall-cover"], ["Rainbow", ".ripple"], ["On the table", ".wall-table"]]) {
    await phone.getByRole("button", { name: style }).click();
    await phone.locator(`${part} img`).first().waitFor();
    await phone.waitForTimeout(1200);
    await shot(phone, `phone wall ${style}`);
    // Keeps the buttons up for the next one.
    await phone.getByRole("button", { name: style }).click();
  }
  await phone.getByRole("button", { name: "Close" }).click();
  await extra(phone, "Cover wall");
  await phone.locator(".wall-table img").first().waitFor();
  await phone.goBack();
  await phone.locator(".wall").waitFor({ state: "detached" });

  await tab(phone, "Extras");
  await shot(phone, "phone extras");
  for (const [name, back] of [["Summary", "Extras"], ["Family tree", "Extras"], ["Tidy up", "Extras"]]) {
    await extra(phone, name);
    await phone.getByRole("heading", { name, level: 1 }).waitFor();
    await phone.getByRole("button", { name: "Back" }).click();
    await phone.getByRole("heading", { name: back, level: 1 }).waitFor();
  }
  // The Library button's menu: a press anywhere else puts it away.
  await phone.getByRole("navigation").getByRole("button", { name: "Library" }).click();
  await phone.waitForTimeout(300);
  await shot(phone, "phone library menu");
  // The other one takes its place with a single press.
  await phone.getByRole("navigation").getByRole("button", { name: "Lists" }).tap();
  await phone.getByRole("group", { name: "Lists" }).getByRole("button", { name: "Upcoming" }).waitFor();
  if ((await phone.locator(".tab-menu").count()) !== 1) throw new Error("Both menus are open");
  await phone.waitForTimeout(300);
  await shot(phone, "phone lists menu");
  await phone.touchscreen.tap(200, 200);
  await phone.locator(".tab-menu").waitFor({ state: "detached" });
  await phone.getByRole("heading", { name: "Extras", level: 1 }).waitFor();

  // A tab goes to the very start of its section, with nothing searched for, even when it's showing already.
  await tab(phone, "Albums");
  await see(phone, "4 CDs");
  const librarySearch = phone.getByLabel("Search your library");
  if (await librarySearch.inputValue()) throw new Error("The tab kept the search");
  await librarySearch.fill("harbour");
  const size = phone.viewportSize();
  await phone.setViewportSize({ width: size.width, height: 300 });
  await phone.locator("main").evaluate((m) => m.scrollTo(0, 100));
  if (!(await phone.locator("main").evaluate((m) => m.scrollTop))) throw new Error("There was nothing to scroll");
  await tab(phone, "Albums");
  await phone.waitForFunction(() => document.querySelector("main").scrollTop === 0 && !document.querySelector("main input[type=search]").value);
  await phone.setViewportSize(size);
  await librarySearch.fill("harbour");
  await tab(phone, "Upcoming");
  await tab(phone, "Albums");
  await see(phone, "4 CDs");
  if (await librarySearch.inputValue()) throw new Error("Coming back by the tab kept the search");

  // Share it, then open it on the Mac.
  await tab(phone, "Settings");
  await see(phone, "Only on this device");
  await see(phone, "Google is on");
  await shot(phone, "phone settings");
  for (const [name, inside] of [["Save a copy", "Open a copy"], ["About JuraCD", "made by volunteers"]]) {
    await phone.getByRole("button", { name }).click();
    await phone.getByRole("heading", { name }).waitFor();
    await see(phone, inside);
    await phone.getByRole("button", { name: "Back" }).click();
    await phone.getByRole("heading", { name: "Settings" }).waitFor();
  }
  // The list for the insurance, as pages to print and as a spreadsheet.
  await phone.getByRole("button", { name: "Insurance list" }).click();
  await see(phone, "3 have no price yet.");
  const [printed] = await Promise.all([phone.waitForEvent("download"), phone.getByRole("button", { name: "Save or print the list" }).click()]);
  const pdf = readFileSync(await printed.path());
  if (!/^CD collection .*\.pdf$/.test(printed.suggestedFilename()) || pdf.toString("latin1").match(/\/Type \/Page\b/g)?.length !== 1) throw new Error("Expected a list of one page");
  if (SHOTS) writeFileSync("smoke-shots/insurance-list.pdf", pdf);
  const [sheet] = await Promise.all([phone.waitForEvent("download"), phone.getByRole("button", { name: "Save as a spreadsheet" }).click()]);
  if (!/Harbour Street,Winter Tides,2004,.*Glasgow market,3\.00,Very good/.test(readFileSync(await sheet.path(), "utf8"))) throw new Error("The spreadsheet hasn't got what was typed");
  await shot(phone, "phone insurance list");
  await phone.getByRole("button", { name: "Back" }).click();
  // The surprise: the Settings tab, pressed five times.
  const settingsTab = await phone.locator("nav .tab.settings").boundingBox();
  for (let i = 0; i < 5; i++) {
    await phone.touchscreen.tap(settingsTab.x + settingsTab.width / 2, settingsTab.y + settingsTab.height / 2);
    await phone.waitForTimeout(150);
  }
  await phone.locator(".easter-egg img").evaluate((img) => img.decode());
  await phone.waitForTimeout(800);
  await shot(phone, "phone surprise");
  await phone.locator(".easter-egg").click();
  await phone.locator(".easter-egg").waitFor({ state: "detached" });
  await phone.getByRole("button", { name: "Your devices" }).click();
  await phone.getByLabel("GitHub key").fill("wrong");
  await phone.getByRole("button", { name: "Connect" }).click();
  await see(phone, "GitHub didn't accept the key");
  await phone.getByLabel("GitHub key").fill("test-key");
  await phone.getByRole("button", { name: "Connect" }).click();
  await see(phone, "In step as of");
  await shot(phone, "phone settings shared");
  await phone.getByRole("button", { name: "Back" }).click();
  await see(phone, "Sharing one library");

  const mac = await device("Mac", { viewport: { width: 1280, height: 800 } });
  await tab(mac, "Settings");
  await shot(mac, "mac settings");
  await mac.getByRole("button", { name: "Your devices" }).click();
  await mac.getByLabel("GitHub key").fill("test-key");
  await mac.getByRole("button", { name: "Connect" }).click();
  await see(mac, "In step as of");
  await tab(mac, "Albums");
  await see(mac, "4 CDs");
  await mac.locator(".cover img").nth(3).waitFor({ timeout: 5000 }).catch(() => undefined);
  await shot(mac, "mac library");
  await tab(mac, "Artists");
  await mac.locator(".face img").nth(1).waitFor();
  await shot(mac, "mac artists");
  if (![...files.keys()].some((f) => f.startsWith("photos/harbour-"))) throw new Error("The artist's photo wasn't shared");
  if (![...files.keys()].some((f) => f.startsWith("photos/tides-"))) throw new Error("My own photo wasn't shared");

  await tab(mac, "Add");
  await mac.getByRole("searchbox").pressSequentially("lanturns", { delay: 40 });
  await mac.locator(".found button", { hasText: "Glass Orchard" }).waitFor();
  await mac.getByText("Searching…").waitFor({ state: "detached" });
  await shot(mac, "mac suggestions");

  await tab(mac, "Wish list");
  await shot(mac, "mac wish list");
  // The Pitchfork list is here too, with a cross where there's a mouse.
  await tab(mac, "Pitchfork");
  await see(mac, "4 albums");
  const stories = mac.locator(".tile", { hasText: "Untold Stories" });
  await stories.hover();
  await shot(mac, "mac pitchfork");
  await stories.getByRole("button", { name: /^Take Untold Stories/ }).click();
  await see(mac, "3 albums");
  await mac.getByRole("button", { name: "Undo" }).click();
  await see(mac, "4 albums");
  await tab(mac, "Albums");
  await tab(mac, "Extras");
  await shot(mac, "mac extras");
  await extra(mac, "Summary");
  await see(mac, "1990s");
  await shot(mac, "mac summary");
  await tab(mac, "Artists");
  await extra(mac, "Family tree");
  await see(mac, "Pru Dawson");
  await shot(mac, "mac family tree");
  await tab(mac, "Albums");
  // The picks made on the phone are here too.
  await extra(mac, "Head to head");
  await see(mac, "6 picks so far");
  if ((await mac.locator(".top li b").first().innerText()) !== favourite) throw new Error("The favourite should be the same on both");
  await shot(mac, "mac favourites");
  await extra(mac, "Cover wall");
  for (const style of ["Mosaic", "Drifting", "One at a time", "Rainbow", "On the table"]) {
    await mac.mouse.move(300 + style.length * 5, 300);
    await mac.getByRole("button", { name: style }).click();
    await mac.waitForTimeout(1200);
    await shot(mac, `mac wall ${style}`);
  }
  await mac.keyboard.press("Escape");
  await mac.locator(".wall").waitFor({ state: "detached" });

  // Everything about a CD, and what else its producer made.
  await tab(mac, "Albums");
  await mac.getByRole("button", { name: "Flick through" }).click();
  await mac.locator(".rack").press("ArrowRight");
  await mac.locator(".caption", { hasText: "2 of" }).waitFor();
  await shot(mac, "mac flick through");
  await mac.getByRole("button", { name: "Shelf", exact: true }).click();
  await mac.getByRole("button", { name: "Midnight Railway by" }).click();
  await mac.waitForTimeout(500);
  await shot(mac, "mac shelf");
  await mac.getByRole("button", { name: "Midnight Railway by" }).click({ button: "right" });
  await mac.getByRole("dialog", { name: "Quick menu for Midnight Railway" }).waitFor();
  await shot(mac, "mac quick menu");
  await mac.keyboard.press("Escape");
  await mac.getByRole("dialog").waitFor({ state: "detached" });
  await mac.getByRole("button", { name: "Thumbnails" }).click();
  await mac.getByRole("button", { name: "Midnight Railway by" }).click();
  for (const text of ["Ann Archer", "Gus Guest", "Max Fader", "Lochside Records", "Indie rock", "3:51"]) await see(mac, text);
  const page = await mac.getByRole("dialog").innerText();
  if (page.indexOf("First Light") > page.indexOf("Ann Archer")) throw new Error("The songs should come before the details");
  // Apple hasn't got this one, but the music catalogue knows where it is.
  await mac.getByRole("dialog").locator('a[href="https://music.apple.com/gb/album/42"]').waitFor();
  // The page wears its cover's colours, and its case opens.
  await mac.locator(".sheet.coloured").waitFor();
  await mac.getByRole("button", { name: "Open the case" }).click();
  await mac.locator(".inlay").getByText("1. First Light").waitFor();
  await mac.waitForTimeout(1500);
  await shot(mac, "mac case open");
  await mac.getByRole("button", { name: "Close the case" }).click();
  await mac.getByRole("button", { name: "Open the case" }).waitFor();
  await mac.getByRole("button", { name: "Ann Archer" }).scrollIntoViewIfNeeded();
  await shot(mac, "mac album details");
  await mac.getByRole("button", { name: "Pru Dawson" }).click();
  await see(mac, "Producer: Pru Dawson");
  await see(mac, "3 of your 4 CDs");
  await shot(mac, "mac producer search");
  await tab(mac, "Artists");

  // A tick on the Mac reaches the phone.
  await mac.locator("main").getByRole("button", { name: /Paper Lanterns/ }).click();
  await mac.getByRole("button", { name: "All", exact: true }).click();
  await mac.getByRole("checkbox", { name: "I have Live in Leeds" }).click();
  await shot(mac, "mac asked about a CD");
  await mac.keyboard.press("Escape");
  await mac.locator(".ask").waitFor({ state: "detached" });
  await mac.waitForTimeout(4500);
  await phone.getByRole("button", { name: "Your devices" }).click();
  await phone.getByRole("button", { name: "Sync now" }).click();
  await tab(phone, "Albums");
  await see(phone, "5 CDs");

  // A new album comes out.
  released = [NEW];
  await tab(mac, "Upcoming");
  await mac.getByRole("button", { name: "Check now" }).click();
  await see(mac, "Paper Boats");
  await mac.locator(".tab.new").getByLabel("1 new").waitFor();
  await mac.locator('.news a[href="https://music.apple.com/gb/album/fresh/1"]').waitFor();
  await shot(mac, "mac new album");
  await mac.getByRole("button", { name: "Dismiss" }).click();
  await see(mac, "Nothing new just now");

  // A stack of CDs. With no camera allowed, photos of the barcodes do.
  await tab(phone, "Add");
  await phone.getByRole("button", { name: "Scan a stack" }).click();
  await see(phone, "isn't allowed to use the camera");
  await pick(phone, "Photograph the barcodes", barcodePhoto);
  await see(phone, "You already had this one");
  await phone.getByRole("button", { name: "Back" }).click();
  await phone.getByRole("button", { name: "Scan a stack" }).click();
  await see(phone, "Point the camera at a barcode");
  const show = (code) => phone.evaluate((svg) => window.showCamera(svg), code && barcodeSvg(code));
  await show(ean("501234567891"));
  await see(phone, "Got it. Next one.");
  // The next goes straight on, without waiting for the last to be looked up.
  await show(ean("400000000000"));
  await see(phone, "The catalogue doesn't know this one");
  await see(phone, "1 added");
  if (await phone.locator(".ask").count()) throw new Error("Scanning a stack stopped to ask about a CD");
  await show(null);
  await shot(phone, "phone stack");
  await phone.getByRole("button", { name: "Add details" }).scrollIntoViewIfNeeded();
  await phone.mouse.wheel(0, 600);
  await shot(phone, "phone stack list");
  await phone.getByRole("button", { name: "Add details" }).click();
  await phone.locator(".ask").getByLabel("Price").fill("2");
  await phone.getByRole("button", { name: "Save", exact: true }).click();
  await see(phone, "Change details");
  // Reloading within the same few milliseconds would beat the browser to writing it down.
  await phone.waitForFunction(
    () =>
      new Promise((ok) => {
        const open = indexedDB.open("juracd");
        open.onsuccess = () => {
          const got = open.result.transaction("albums").objectStore("albums").get("wordy");
          got.onsuccess = () => {
            open.result.close();
            ok(got.result?.price === "£2");
          };
        };
      }),
  );
  await phone.reload();
  await phone.getByRole("button", { name: "Clear finished" }).click();
  if ((await phone.locator(".stack li").count()) !== 1) throw new Error("Only the unknown one should be left");
  await phone.getByRole("button", { name: "Back" }).click();
  await phone.getByRole("button", { name: "Scan a stack of CDs (1 to sort out)" }).waitFor();
  await shot(phone, "phone add with a stack");
  await tab(phone, "Albums");
  await phone.getByRole("button", { name: /^Untold Stories/ }).first().waitFor();

  // Tidying up: one with nothing filled in, not even a cover, and then the rest.
  await tab(phone, "Albums");
  await extra(phone, "Tidy up");
  await see(phone, "No cover, price or condition");
  await shot(phone, "phone tidy up");
  const untidy = await phone.locator(".tidy li").count();
  await phone.getByRole("button", { name: "Cover", exact: true }).click();
  await see(phone, "2 CDs with no cover");
  await phone.locator(".tidy .news-open", { hasText: "Live in Leeds" }).click();
  await phone.locator(".ask").getByRole("button", { name: "Find a cover" }).click();
  await phone.locator(".ask").getByRole("button", { name: "Cover from JP" }).waitFor();
  await shot(phone, "phone tidy up covers");
  await phone.locator(".ask").getByRole("button", { name: "Cover from JP" }).click();
  await phone.locator(".ask .cover img").waitFor();
  await phone.getByRole("button", { name: "Save", exact: true }).click();
  await see(phone, "1 CD with no cover");
  await phone.getByRole("button", { name: "All", exact: true }).click();
  await phone.getByRole("button", { name: "Fill them in" }).click();
  await see(phone, `1 of ${untidy}`);
  await phone.locator(".ask").getByLabel("Price").fill("3");
  await phone.locator(".ask").getByLabel("Condition").selectOption("Good");
  await shot(phone, "phone tidy up one");
  await phone.getByRole("button", { name: "Save and next" }).click();
  await see(phone, `2 of ${untidy}`);
  if (await phone.locator(".ask").getByLabel("Condition").inputValue()) throw new Error("The next CD has the last one's condition");
  for (let i = 2; i <= untidy; i++) await phone.getByRole("button", { name: "Skip", exact: true }).click();
  await phone.locator(".ask").waitFor({ state: "detached" });
  // It still has no cover, and nothing else.
  await phone.getByText("No cover", { exact: true }).waitFor();
  await phone.getByRole("button", { name: "Price", exact: true }).click();
  await see(phone, `${untidy - 2} CDs with no price`);
  await phone.getByRole("button", { name: "Back" }).click();
  await phone.locator(".extra", { hasText: "Tidy up" }).waitFor();

  // Dark colours.
  await tab(phone, "Settings");
  await phone.getByRole("button", { name: "Appearance" }).click();
  for (const [name, look] of [["Clean", "clean"], ["Modern", "modern"], ["Contemporary", "contemporary"], ["Jazz club", "jazz"], ["Pop art", "popart"], ["Americana", "americana"], ["Coffee house", "coffee"], ["Psychedelic 60s", "sixties"], ["70s hi-fi", "hifi"], ["Neon 80s", "neon"], ["Plain black", "black"]]) {
    await phone.locator(".look", { hasText: name }).click();
    await phone.locator(`:root[data-look="${look}"]`).waitFor();
    await shot(phone, `phone theme ${name}`);
  }
  await see(phone, "Plain black is always dark.");
  await phone.reload();
  await phone.locator('.look input:checked + [data-look="black"]').waitFor();
  await phone.locator(".look", { hasText: "JuraCD" }).click();
  await phone.getByLabel("Colours").selectOption("dark");
  await phone.getByRole("button", { name: "Back" }).click();
  await see(phone, "Dark");
  await shot(phone, "phone dark settings");
  await tab(phone, "Artists");
  await phone.locator("main").getByRole("button", { name: /Paper Lanterns/ }).click();
  await shot(phone, "phone dark artist");
  // Marked as mine by holding its cover, and unmarked the same way: a CD's page has no box for it.
  await phone.getByRole("button", { name: "All", exact: true }).click();
  const orchard = phone.getByRole("button", { name: "Glass Orchard by" });
  await orchard.click({ button: "right" });
  await phone.getByRole("menuitem", { name: "I have this CD" }).click();
  await phone.locator(".ask").getByLabel("Price").fill("4.50");
  await shot(phone, "phone dark asked about a CD");
  await phone.getByRole("button", { name: "Save", exact: true }).click();
  await phone.locator(".ask").waitFor({ state: "detached" });
  await orchard.click();
  if ((await phone.getByLabel("Price").inputValue()) !== "4.50") throw new Error("The price didn't reach the CD's page");
  if (await phone.getByText("I have this CD").count()) throw new Error("The CD's page should have no box for having it");
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  await orchard.click({ button: "right" });
  await phone.getByRole("menuitem", { name: "I don't have this CD any more" }).click();
  if (await phone.locator(".ask").count()) throw new Error("Asked about a CD being unticked");
  await tab(phone, "Albums");
  await extra(phone, "Summary");
  await see(phone, "Decades");
  await shot(phone, "phone dark summary");

  // It's arrived: ticked as owned, it leaves the list.
  await tab(phone, "Ordered");
  await shot(phone, "phone dark ordered list");
  await phone.locator(".wished").getByRole("checkbox", { name: "I have Untold", exact: true }).click();
  await phone.locator(".ask").getByRole("button", { name: "Skip", exact: true }).click();
  await see(phone, "Nothing on order");

  // Holding a cover brings up a quick menu, and letting go doesn't open the album.
  const touch = await phone.context().newCDPSession(phone);
  const finger = (type, x, y) => touch.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const centreOf = async (what) => {
    await what.scrollIntoViewIfNeeded();
    const box = await what.boundingBox();
    return [box.x + box.width / 2, box.y + box.height / 2];
  };
  await tab(phone, "Albums");
  const cover = await centreOf(phone.getByRole("button", { name: "Winter Tides by" }));
  await finger("touchStart", ...cover);
  const quick = phone.getByRole("dialog", { name: "Quick menu for Winter Tides" });
  await quick.waitFor();
  await finger("touchEnd");
  await phone.waitForTimeout(400);
  if ((await phone.getByRole("dialog").count()) !== 1) throw new Error("Letting go of a held cover did something else as well");
  await shot(phone, "phone held cover");
  await quick.getByRole("menuitem", { name: /Where bought/ }).click();
  await phone.locator(".ask").getByLabel("Where I bought it").fill("Held Records");
  await phone.locator(".ask").getByRole("button", { name: "Save", exact: true }).click();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  // The same on its own page, where a tap still opens the case and a hold doesn't.
  await phone.getByRole("button", { name: "Winter Tides by" }).click();
  await phone.waitForTimeout(400);
  await finger("touchStart", ...(await centreOf(phone.locator(".case"))));
  await quick.waitFor();
  await finger("touchEnd");
  await phone.waitForTimeout(400);
  await shot(phone, "phone held case");
  if (await phone.locator(".case.open").count()) throw new Error("Letting go of the held case opened it");
  if (await quick.getByRole("menuitem", { name: "Open", exact: true }).count()) throw new Error("It's open already");
  await phone.keyboard.press("Escape");
  await quick.waitFor({ state: "detached" });
  await phone.getByRole("dialog", { name: "Winter Tides" }).waitFor();
  await phone.locator(".case").tap();
  await phone.locator(".case.open").waitFor();
  await phone.goBack();
  await phone.getByRole("dialog").waitFor({ state: "detached" });
  // A long list has letters down its side to slide along.
  if (await phone.locator(".letters").count()) throw new Error("A short list has letters down its side");
  await phone.evaluate(async () => {
    const db = await new Promise((done) => (indexedDB.open("juracd").onsuccess = (e) => done(e.target.result)));
    const put = db.transaction(["artists", "albums"], "readwrite");
    for (let i = 0; i < 40; i++) {
      const name = `${String.fromCharCode(65 + (i % 20))} Band`;
      put.objectStore("artists").put({ id: `many${i}`, name, sort: name, facts: 1, changed: 1, full: Date.now(), checked: Date.now(), pictured: Date.now() }, `many${i}`);
      put.objectStore("albums").put({ id: `own-lots${i}`, artist: `many${i}`, title: `Lots ${i}`, date: "1999", kind: "studio", facts: 1, changed: 1, owned: true, ownedAt: 1 }, `own-lots${i}`);
    }
    await new Promise((done) => (put.oncomplete = done));
    db.close();
  });
  await phone.reload();
  await tab(phone, "Albums");
  await phone.getByLabel("Sort by").selectOption({ label: "Artist A–Z" });
  const [x, top] = await centreOf(phone.locator(".letters button").first());
  const [, down] = await centreOf(phone.locator(".letters button", { hasText: "R" }));
  await finger("touchStart", x, top);
  await finger("touchMove", x, (top + down) / 2);
  await finger("touchMove", x, down);
  await phone.locator(".bubble", { hasText: "R" }).waitFor();
  await phone.waitForTimeout(300);
  await shot(phone, "phone sliding down the letters");
  await finger("touchEnd");
  await phone.locator(".bubble").waitFor({ state: "detached" });
  const landed = await phone.locator(".tile", { hasText: "R Band" }).first().boundingBox();
  if (landed.y < 0 || landed.y > 500) throw new Error(`Sliding to R left it at ${landed.y}`);

  if (problems.length) throw new Error(`Problems along the way:\n${problems.join("\n")}`);
  console.log("Smoke test passed.");
} catch (e) {
  const said = `${e.stack ?? e}${problems.length ? `\nAlso: ${problems.join("\n")}` : ""}`;
  console.error(said);
  if (process.env.CI) console.log(`::error title=Smoke test failed::${said.replace(/%/g, "%25").replace(/\r?\n/g, "%0A")}`);
  if (SHOTS) for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `smoke-shots/failed-${step}-${p.viewportSize()?.width}.png` }).catch(() => undefined);
  process.exitCode = 1;
} finally {
  await browser.close();
  await new Promise((r) => server.httpServer.close(r));
}
