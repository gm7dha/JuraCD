# JuraCD

Keep track of your music CDs. **Open it at https://gm7dha.github.io/JuraCD/**

- Photograph a CD's cover (or the barcode on the back) and JuraCD finds the album and a clean cover picture.
- See everything you own as a wall of covers; search by album, artist, year or your own notes.
- Open an album and its page wears the cover's colours, with a case that swings open to show the disc.
- Each artist's other albums are listed greyed out: tick the ones you have, or put them on your wish list with links to look for them on Amazon UK and eBay.
- Look up artists you have nothing by yet, too. Likely names are listed as you type, so a rough spelling will do.
- A clear warning when you photograph a CD you already have, a summary of your collection, your own top 50 picked two at a time, and a CD picked for you to play.
- When an artist you own a CD by brings out or announces an album, it shows under Lists, in Upcoming.
- Paste in Pitchfork's emails and the albums they recommend are listed with their covers, ready to hear or put on your wish list.
- One library on your iPhone and your Mac, kept in a private repository on your own GitHub account.

## Setting it up

On the iPhone, open the address in Safari, tap Share, then **Add to Home Screen**, and use it from there.

To share one library between devices, open **Settings**, then **Your devices**, in JuraCD (easiest on the Mac) and follow the three steps:
make a private repository called `juracd-library`, make a key that can only open that repository, and paste it in.
Then paste the same key into JuraCD on the other device.

This repository holds only the app. It never contains anyone's library.

## Working on it

`npm install`, then `npm run dev`. Checks: `npm run typecheck`, `npm test`, `npm run build`, `npm run smoke`.
How it's put together: [docs/DESIGN.md](docs/DESIGN.md).

Album details come from [MusicBrainz](https://musicbrainz.org) and covers from the [Cover Art Archive](https://coverartarchive.org).
