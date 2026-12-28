import { expect, it } from "vitest";

import { tidyDetails } from "../src/model/details";
import { asSpreadsheet, gaps, insuranceList } from "../src/model/insurance";
import * as L from "../src/model/library";
import { picturePdf } from "../src/model/pdf";

const now = new Date(2026, 11, 28, 12).getTime();
const found = (id: string, title: string, artist: string, date = "") => ({ id, title, date, kind: "studio" as const, artistId: artist, artistName: artist, artistSort: artist });

let lib = L.addOwned(L.addOwned(L.emptyLibrary(), found("p", "Parklife", "Blur", "1994-04-25"), now), found("a", 'The "Visitors", again', "Abba"), now);
lib = L.addWanted(lib, found("w", "Waterloo", "Abba"), now);
lib = L.setDetails(lib, "p", tidyDetails({ labels: ["Food"], number: "FOODCD 10" }), undefined, now);
for (const [which, text] of [["price", "£1,200"], ["condition", "Very good"], ["bought", "Fopp"], ["notes", "Signed\nby Damon"]] as const) lib = L.setNote(lib, "p", which, text, now);
const list = insuranceList(lib);

it("lists the CDs owned by artist, not the wishes, and counts what's missing", () => {
  expect(list.map((c) => c.title)).toEqual(['The "Visitors", again', "Parklife"]);
  expect(list[1]).toMatchObject({ artist: "Blur", year: "1994", label: "Food", number: "FOODCD 10", bought: "Fopp", price: "£1,200", condition: "Very good" });
  expect(gaps(list)).toEqual({ price: 1, condition: 1 });
});

it("makes a spreadsheet with prices that add up", () => {
  const lines = asSpreadsheet(list).split("\r\n");
  expect(lines[0]).toBe("\uFEFFArtist,Album,Released,Label,Label's number,Where bought,Price (£),Condition,Notes,Added to JuraCD");
  expect(lines[1]).toBe('Abba,"The ""Visitors"", again",,,,,,,,2026-12-28');
  expect(lines[2]).toBe('Blur,Parklife,1994,Food,FOODCD 10,Fopp,1200.00,Very good,"Signed\nby Damon",2026-12-28');
});

it("makes a PDF whose table says where everything is", () => {
  const page = { jpeg: new Uint8Array([0xff, 0xd8, 0, 0xff, 0xd9]), width: 10, height: 14 };
  const text = Buffer.from(picturePdf([page, page], "My (CDs)")).toString("latin1");
  expect(text).toContain("/Count 2 /Kids [4 0 R 7 0 R]");
  expect(text).toContain("/Title (My \\(CDs\\))");
  const table = Number(/startxref\n(\d+)/.exec(text)![1]);
  const [, count] = /^xref\n0 (\d+)\n/.exec(text.slice(table))!;
  const places = [...text.slice(table).matchAll(/^(\d{10}) 00000 n $/gm)].map((m) => Number(m[1]));
  expect(places).toHaveLength(Number(count) - 1);
  places.forEach((at, i) => expect(text.slice(at)).toMatch(new RegExp(`^${i + 1} 0 obj\n`)));
});
