# How JuraCD works

A web app with no server of its own, published to GitHub Pages like JuraCAD.

- `src/model/`: pure logic, tested in Node: the library and its merging, searching, alerts, picking an album from a photo.
- `src/services/`: everything that touches the outside: MusicBrainz, covers, photos, this device's database, GitHub.
- `src/app/`: the screens.

## From a photo to an album (`services/identify.ts`)

1. A barcode, if the photo shows one (zxing).
2. A service that recognises the picture, if the person has put a key of their own in Settings: Google's Gemini (free, within a
   daily allowance; `services/google.ts`), then Claude (paid; `services/claude.ts`). It gives up to three guesses, which are
   looked up in MusicBrainz and their covers compared with the photo. Only a cover that looks right counts as certain.
   Google's best free model can take over a minute at busy times, so after 8 seconds the next one is asked as well and the
   first good answer wins (`model/race.ts`). A lost connection is tried again, as iPhones can drop one just after the camera.
3. The words on the cover, read on the device (tesseract, self-hosted in `ocr/`), searched for in MusicBrainz. If few can
   be read, the photo is tried turned each way.
4. The likeliest albums' covers are compared with the photo by colour fingerprint, and the best match goes first.
   Each cover is compared all four ways up, and a photo that matches sideways is turned the right way up.

Typing an artist's name with a photo showing compares the photo with all their albums. Anything can be added by hand.

## Scanning a stack (`services/stack.ts`, `services/camera.ts`)

The camera's picture is read for barcodes about eight times a second, and one counts once it's been read the same twice running.
Barcodes join a list kept in this device's storage and are looked up one at a time behind the scenes, so scanning never waits.
A single match goes on the shelf without asking about it; several, none, or a lost connection stay on the list to sort out.
With no camera allowed, photos of the barcodes do the same.

## Tidying up (`model/tidy.ts`, `app/TidyView.tsx`)

Lists the CDs with no cover, price or condition. Anything written as the price counts, so "gift" does. Whether there's a cover is
known only on each device: `useCovers.none` has the pictures the archive said it doesn't have, not ones that couldn't be reached.

## Concerts (`model/gigs.ts`, `services/gigs.ts`, `app/ConcertsView.tsx`)

Ticketmaster's Discovery API, with the person's own free key. When the Concerts page is opened, each artist with an owned CD not
looked up in the last 20 hours is searched for across the UK, four a second (five are allowed). Ticketmaster's terms rule out
fetching that nobody asked for, so nothing is fetched at other times. Only events that name the artist as an act are kept, which
leaves out tribute acts. How far away each one is is worked out on the device, so the place is never sent anywhere; the key, the
place and the listings stay on the device and aren't in the shared library. Towns are looked up with postcodes.io.

## One library on several devices (`services/sync.ts`, `services/github.ts`)

Each device keeps the whole library in its own database, so it works offline. When a key is set, `library.json` in the
person's private `juracd-library` repository is read, merged and written: soon after a change, on opening or coming back
to the app, and every two minutes while it's open. Facts from the catalogue wait for the next of these. Each record has two halves with their own times, the catalogue's facts
(`facts`) and what the person did (`changed`), and the later of each wins, so listing albums on one device never undoes a
tick on another. Own cover photos go in `photos/`. A public repository is refused.

## New albums (`services/updates.ts`)

There's no server to look while the app is closed, so it looks when it's opened, about once a day for each artist. An
artist's first full list raises alerts only for albums still to come; after that, anything dated within the last year does.

## The wish list and artists only being looked at

A wished-for album has `wanted`, which is part of what the person did; owning it clears that. Its artist stays in the library
and has their albums listed, but isn't checked for new ones until a CD of theirs is owned. The album itself is mentioned under New
on the day it's out.

An artist found with Find an artist is kept apart from the library (`peek` in `services/store.ts`, never saved or shared)
until one of their albums is ticked or wished for; then they come in with all their albums (`adoptArtist`).

The shop links (`model/shops.ts`) are plain searches of Amazon UK and eBay UK for the artist, the album and CD. Prices can't be shown: Amazon
gives them only to affiliates with ten sales in the last 30 days, and other services charge.

Listen on Apple Music (`model/listen.ts`, `services/listen.ts`) starts as a search of music.apple.com. When an album's page opens,
Apple's free catalogue search (no key, about 20 questions a minute) is asked for the album, and the button then opens the album
itself. Anything but a plain match on artist and title is left as the search.

## The insurance list (`model/insurance.ts`, `services/insurance.ts`)

Settings draws the list on A4 pages and joins them into a PDF (`model/pdf.ts`). It's done here rather than with the browser's own
printing, which does nothing in an app opened from an iPhone's Home Screen; the share sheet has Print, Mail and Save to Files. The pages
are pictures, so any alphabet comes out right with no fonts to carry about. The file is made as soon as the page opens, because an
iPhone only allows sharing straight after a tap. The spreadsheet is a CSV with prices as plain numbers.

## Typing names (`model/suggest.ts`, `services/suggest.ts`)

Suggestions come from the library at once, and from MusicBrainz after a short pause in the typing. It's asked for each word as
it is, as the start of a longer one (`flee*`) or a letter or two out (`fleetwod~`), then `fit` puts the answers in order here:
by the words that match, how close the letters are whatever the spaces, and the catalogue's own order. Questions
overtaken by more typing are dropped before they're sent. Find searches for exactly what's typed first, and only then for the
nearest. The library's own search works the same way (`search` in `model/library.ts`).

## Who's on a CD (`services/details.ts`, `model/details.ts`)

Owned and wished-for CDs get their details in the background, others when they're opened. The edition described is the one whose barcode
was photographed, else the earliest official British CD. Band members are those whose dates in the band cover the album's
year; anyone else playing is a guest. Details are a third part of an album's record, with their own time (`detailed`), and
are asked for again after six months in case gaps have been filled. Searching needs all the words to be in the title, artist,
year, own notes and any one song, person, label or genre.

## Pictures (`services/covers.ts`, `services/commons.ts`)

Covers come from the Cover Art Archive. An artist's photo is the one Wikidata gives for their MusicBrainz id, from Wikimedia
Commons, looked for in the background once and again after six months; until there is one, one of their covers stands in. For
either, the person can choose their own photo, or another from the internet: covers of the album's other editions, or Commons'
photos of the artist (its own category there first, as a name alone can mean something else), or the cover of one of their
albums, which is kept as the album's id so it follows that album's cover. The choice is part of what syncs, and own photos go in `photos/`.

## Manners

MusicBrainz allows one request a second (`services/musicbrainz.ts` queues them) and is often busy for a second or two, so
requests are tried again patiently.
