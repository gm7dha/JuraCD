# Notes for Claude working on JuraCD

- The owner is a hobbyist with no coding background who directs the work, mostly from an iPhone. Explain changes in plain
  English, and keep the app's wording friendly and jargon-free.
- Built and run like JuraCAD (gm7dha/JuraCAD): TypeScript, React 18, Vite 5, Zustand 5, Vitest; CI publishes `main` to
  https://gm7dha.github.io/JuraCD/.
- How it works: `docs/DESIGN.md`. Keep pure logic in `src/model/` and covered by tests.
- Every change: `npm run typecheck && npm test && npm run build && npm run smoke`. The smoke test needs no internet: it has
  stand-ins for every service. `SMOKE_SHOTS=1` saves pictures of each step in `smoke-shots/`; look at them after changing a
  screen. `CHROMIUM=<path>` uses a browser that's already installed.
- All the owner's apps share the address gm7dha.github.io, so they share browser storage: names here start with `juracd`.
- This repository is public. Nothing from the owner's library, and no keys, ever go in it.
- The shared library file (`library.json`, version 5; older ones are still read) is read by whichever version each device has open: new fields must be
  ones an older version can ignore. An older version drops fields it doesn't know when it saves, so raise the version if that
  would lose something.
- Zustand selectors must not return a fresh array or object each call.
- Bump `version` in package.json and add to CHANGELOG.md with each change people will notice.
