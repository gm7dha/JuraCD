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

## Listen on Apple Music (`model/listen.ts`, `services/listen.ts`)

The albums found in Add have the button too, looked up one at a time as they come on the screen; with several by one artist, all of theirs
are asked for in one question first. Upcoming has it as well. An album neither place has is looked for again after an hour, as new ones
turn up on Apple Music nearer their day, and a single out ahead of its album is never taken for the album.

When an album's page opens, Apple's free catalogue search (no key, about 20 questions a minute) is asked for the album. The question must
not say `media=music`: Apple then sends an iPhone's browser to its app instead of answering. If Apple can't answer or hasn't a
plain match on artist and title, MusicBrainz's links for the album's editions are used; Apple's album numbers are the same in every
country. The button only shows with an album's own address. A search address opens the Music app wherever it was left, so it's only offered as
"Search there yourself".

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

A wished-for album has `wanted`, which is part of what the person did, and `ordered` once it's on its way, which moves it from Wish list to Ordered; owning it clears both. Its artist stays in the library
and has their albums listed, but isn't checked for new ones until a CD of theirs is owned. The album itself is mentioned in Upcoming
on the day it's out.

An artist found with Find an artist is kept apart from the library (`peek` in `services/store.ts`, never saved or shared)
until one of their albums is ticked or wished for; then they come in with all their albums (`adoptArtist`).

The shop links (`model/shops.ts`) are plain searches of Amazon UK and eBay UK for the artist, the album and CD. Prices can't be shown: Amazon
gives them only to affiliates with ten sales in the last 30 days, and other services charge.

## The Pitchfork list (`model/pitchfork.ts`, `services/pitchfork.ts`, `app/PitchforkView.tsx`)

Browsers can't open anyone's mail, so an email, a list or screenshots are handed over by pasting. `readList` reads lines of
"Artist – Album" under genre headings, and says when that's plainly all there is; then nothing leaves the device. Otherwise Google, or
Claude, picks the albums out (web and email addresses are taken out first), and without either key the plain lines are used. Each is
then looked for in MusicBrainz, one at a time behind anything the person is waiting for; ones that aren't there stay on the list by name
and are tried again after three days. The list isn't part of the library: found albums sit in the store's `peek`, so a tile, a tick or a
heart works as it does for any artist only being looked at. It's shared in its own file, `pitchfork.json`, which an older version of the
app never touches. One that's taken off is kept there marked `gone`, or another device would bring it back.

`useSwipeAway` takes a tile off a list with a finger; the page still scrolls up and down, and a hold still opens the menu.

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

## The shelf and the rack (`app/CdShelf.tsx`, `app/Flick.tsx`)

Two more layouts for My CDs. A spine's colours come from its cover (`spineColours`), or from a fixed set by album when the picture
can't be read (`plainSpine`). On a phone the shelf is one row to swipe, and a CD pulled out pushes its neighbours along; on a wide screen
the rows wrap and the front slides over them, so nothing moves to another shelf. The rack scrolls and snaps by itself; each cover is
turned by how far it is from the middle, and only the ones near the middle exist.

## Holding a cover, and the letters (`app/HoldMenu.tsx`, `app/LetterStrip.tsx`, `model/letters.ts`)

Anything with `data-album` can be held, the case on an album's own page too (its menu leaves out what that page already has); one `HoldMenu` listens for the whole page, so a new kind of cover only needs that attribute.
A finger that moves is scrolling, and the click that follows a hold is swallowed. `lettersOf` gives the letters a list has, in the
list's own order, or none when it's short or not in order of a name; the strip then scrolls the list's own children into view.

## The tabs (`app/App.tsx`, `app/MenuTab.tsx`, `app/ExtrasView.tsx`)

A phone's bar is Library, Lists, Add, Extras and Settings; Library opens a menu of Artists and Albums, and Lists one of Wish list, Ordered,
Upcoming (the screen called `new` in the code) and Pitchfork. From 800 px wide those six are tabs themselves and the two buttons are hidden, by the
stylesheet alone. `UNDER` in `App.tsx` says which tab every other
screen belongs to, which is also where its Back button goes. Something new to look at or play with is a card in Extras.

## Themes (`app/themes.css`)

A look is a set of values for the names in `styles.css` (`--panel`, `--ink`…) plus a few touches of its own, chosen by `data-look` on
the page. Jazz club, Neon 80s and Plain black are always dark, so `applyTheme` sets `data-theme="dark"` for them as well. The pictures in
Settings wear the same sets, so a new look needs its colours once, its name in `LOOKS` in both `settings.ts` and `SettingsView.tsx`,
and a line in `tests/themes.test.ts`, which checks its words can be read. An album's page keeps its cover's colours in every look.

## The Cover wall (`model/wall.ts`, `app/Wall.tsx`)

The owned CDs' covers over the whole screen; it replaces the app's frame rather than lying over it. `model/wall.ts` decides
which cover goes where (never beside itself when there are enough), `Wall.tsx` draws the five styles; the one picked is kept on
the device (`wallStyle`). Only covers that are ready are hung, and later ones join in batches. Rainbow reads each cover's main
colour from a 16 × 16 copy. The styles' movement stops when the device asks for less motion, apart from fading.

## The Family tree (`model/family.ts`, `app/FamilyView.tsx`)

Worked out afresh from the people on the owned CDs' details, by name, as only names are kept: two different people with the
same name would count as one. Mastering, artwork and photography are left out, as they join up nearly everyone. The artist in
the middle is in the address, so Back goes to the one before. A phone shows the eight closest; a wide screen adds a ring of
the artists those are linked to. The list underneath says every link in words.

## Head to head (`model/duels.ts`, `app/VersusView.tsx`)

Each pair is kept once, in `duels` on the album whose id comes first, with when it was picked. That's a fourth part of an album's
record that syncs pair by pair, the later pick winning, so picks made on two devices add together. Undoing and starting again mark
pairs `undone` rather than dropping them, or another device would bring them back. The file's version wasn't raised for it: an older app
leaves `duels` out when it saves, but every newer one has them all and puts them back.

The order is worked out afresh from the picks (Bradley-Terry), so beating a favourite counts for more than beating one that always
loses. The next pair is a CD furthest short of its goes against one of about the same standing. All get two goes and those near the
top six, which for 120 CDs settles in about 300 picks.

## An album's page (`model/palette.ts`, `services/palettes.ts`, `app/CdCase.tsx`)

Its cover is shrunk to 40 × 40 pixels and sorted into slices round the rainbow, using OKLab so equal steps look equal. The
main colour is the one there's most of, strong ones counting a little more; the second is the strongest at least 40° away from it. `pageColours`
turns the two into the stylesheet's own names (`--panel`, `--ink`, `--button`…), set on the page only, making each word colour
lighter or darker until it can be read (4.5 to 1 or better) on every background there. A cover shown straight from the archive
can't be read, so its page keeps the usual colours. `spineColours` does the same for a spine.

The case is plain CSS: a lid hinged on its left that turns over in 3D, the songs on its back, and the disc in the tray under
it. The inside is only drawn once it's been opened, and is hidden from screen readers, as the same songs are listed below.

## Manners

MusicBrainz allows one request a second (`services/musicbrainz.ts` queues them) and is often busy for a second or two, so
requests are tried again patiently.
