# Agent guide

A static Pokémon National Living Dex for GitHub Pages. Fork it, or use it as a template, so someone else can track their own dex. Bootstrap 5.3.9 and Nunito come from a CDN. Every sprite and Pokédex record is stored in this repository. The page does not call PokéAPI, or any other API, while you browse.

[Catches](#catches) is how a fork records progress. The other sections are for changing the site.

## Map

- `index.html` is the page. `css/app.css` is the site CSS.
- `js/main.js` loads the catalog, binds events, and paints the page.
- `js/model/` owns the catalog, catches, the combined box sequence, search, locations, and sprite paths.
- `js/state/store.js` stores the open box and the selected Pokémon in `localStorage` under `nld.preferences`. `js/state/catch-draft.js` stores unsaved catch edits under `nld.catch-draft`.
- `js/ui/` renders the box, box menu, detail card, search, header progress, and edit bar.
- `data/dex.json`, `data/boxes.json`, and `data/games.json` are the shared catalog. `data/my-catches.json` is this copy's catches.
- `data/shiny-sprites.json` and `data/sprite-fallbacks.json` record which local sprite each form uses. `data/sources/dexdb.js` is the box-order snapshot.
- `assets/sprites/` holds the Pokémon HOME PNGs. `assets/sprites/shiny/` holds the shiny HOME PNGs. `assets/icons/` holds the favicon and the box icons.
- `scripts/` checks the dex, rebuilds the catalog, syncs shiny sprites, and resets or imports catches. Shared code is in `scripts/lib/`.
- `.github/workflows/pages.yml` runs on a push to `main`. It uses Node 22, runs `node scripts/check.mjs`, then deploys the repository to GitHub Pages.

## Coding

There is no build step and no framework. `index.html` loads Bootstrap 5.3.9 (CSS and the JS bundle) and Nunito from CDNs, then `./js/main.js` as an ES module. There is no `package.json`.

Keep the split that is already there. `js/model/` owns data and rules. `js/state/` owns what is saved. `js/ui/` returns markup. `js/main.js` wires the DOM. Use named exports. Match the surrounding file: double quotes, semicolons, 2-space indent, camelCase, kebab-case file names.

`scripts/check.mjs` imports `js/model/`, `js/state/`, and parts of `js/ui/`, and runs them in Node. Files under `js/` other than `js/main.js` must not touch `document`, `window`, or `localStorage` while they are loading. Escape text that is inserted into HTML with `escapeHtml` from `js/ui/html.js`.

Paths to data, sprites, and CSS stay relative (`./` or no leading slash) so a fork served at `/<user>/<repo>/` still loads. CDN URLs stay absolute. `check.mjs` fails if `index.html`, `css/app.css`, or a file under `js/` uses a root-absolute path.

The page reads HOME sprites from `assets/sprites/` and `assets/sprites/shiny/`. It does not request PokéAPI, GitHub, or any other host. The open box, the selected Pokémon, and the catch draft stay in `localStorage`, so the address bar stays on the site URL.

## Commands

Run these from the repository root. Node runs the scripts directly. There is no lint config and no test runner. `node scripts/check.mjs` is the check: box order, placement, search, the Switch-game cases, both catch lists, and that every normal and shiny sprite file exists and is a PNG. Run it after a change. The Pages workflow runs that same command before it deploys.

```bash
node scripts/check.mjs
node scripts/check.mjs --live
node scripts/sync-data.mjs
node scripts/sync-data.mjs --no-sprites
node scripts/sync-data.mjs --force
node scripts/sync-shiny-sprites.mjs
node scripts/sync-shiny-sprites.mjs --force
node scripts/reset-catches.mjs
node scripts/import-catches.mjs path/to/export.json
```

`sync-data.mjs` rebuilds `data/dex.json`, `data/boxes.json`, and `data/sprite-fallbacks.json` from `data/sources/dexdb.js`, and downloads any missing HOME PNG into `assets/sprites/`. Types and each row's Switch-game list are written in that same run, using `scripts/lib/games.mjs` and `scripts/lib/frlg.mjs`. `--no-sprites` rewrites the JSON without downloading. `--force` replaces files already on disk. It does not read or write `data/my-catches.json`. With `DEXDB_URL` unset it keeps the committed snapshot. Set `DEXDB_URL`, or put the address in the gitignored file `data/sources/dexdb.url`, to refresh that snapshot. `check.mjs --live` compares the snapshot with that address only when it is set.

`sync-shiny-sprites.mjs` downloads shiny HOME PNGs into `assets/sprites/shiny/` and rewrites `data/shiny-sprites.json`. `--force` replaces files already on disk. It leaves `data/my-catches.json` unchanged.

Serve the repository root with any static file server to browse. Opening `index.html` as a file will not load the JSON modules.

## Constraints

Do not bolt a feature onto code that already has another job. If a refactor has to come first, stop and flag it. Do not do that refactor silently in the same change.

Changes go through a pull request. The owner squash-merges after review.

Catalog files a sync script writes are generated. Change them by running the script, not by editing the JSON by hand.

- `node scripts/sync-data.mjs` writes `data/dex.json`, `data/boxes.json`, and `data/sprite-fallbacks.json`. When `DEXDB_URL` or `data/sources/dexdb.url` is set, it also refreshes `data/sources/dexdb.js`.
- `node scripts/sync-shiny-sprites.mjs` writes `data/shiny-sprites.json` and the files under `assets/sprites/shiny/`.

`data/games.json` is not written by those scripts. Its `id` order must match `GAME_ORDER` in `scripts/lib/games.mjs`. `check.mjs` enforces that.

Never commit secrets, tokens, local or private IP addresses, or machine paths. The box-order address stays in `DEXDB_URL` or `data/sources/dexdb.url`. That file is gitignored, with `data/sources/cache/` and `data/sources/golden-dex.json`.

Do not reference third-party dex app websites in code, docs, or comments. Call that source the original box-order reference.

## Catches

Change catches only in `data/my-catches.json`. Leave the shared catalog alone.

### Do not edit

- `data/dex.json`, `data/boxes.json`, `data/games.json`
- `data/shiny-sprites.json`, `data/sprite-fallbacks.json`, `data/sources/`
- `assets/sprites/`

Those files describe every Pokémon, box, game, and sprite. They are not a person's progress. Do not add a caught flag to a catalog row.

### File format

`data/my-catches.json`:

```json
{
  "instructions": "Personal catches for this Living Dex.",
  "caught": ["0001"],
  "shinyCaught": ["0004"]
}
```

- `caught` is the normal Living Dex.
- `shinyCaught` is the shiny Living Dex. Keep it in `data/dex.json` order (box, then slot).
- Each id is the `id` field from `data/dex.json`, such as `0001` or `0037-alola`. It is not the sprite file name.
- Listed ids are caught. Remove an id to mark that Pokémon missing. Anything not listed is missing.
- No duplicates. Every id must exist in `data/dex.json`.
- The `instructions` string documents the file. Keep it a string.

### Add or remove a catch

1. Find the row in `data/dex.json` by `name`, `title`, or `nationalDex`.
   - A plain name or dex number uses the standard form. Bulbasaur, or dex 1, is `0001`. Standard ids are the National Dex number padded to 4 digits.
   - A form has its own id. Alolan Vulpix is `0037-alola`, not `0037`. Match `title` or `formName` when several rows share a National Dex number.
2. Normal: add or remove that id in `caught`.
3. Shiny: add or remove that id in `shinyCaught`, still in `data/dex.json` order.
4. A normal catch does not change `shinyCaught`. A shiny catch does not change `caught`.

### Catch commands

```bash
node scripts/check.mjs
node scripts/reset-catches.mjs
node scripts/import-catches.mjs path/to/export.json
```

Run `node scripts/check.mjs` after editing catches. It checks this schema and that every id is in the catalog.

`node scripts/reset-catches.mjs` replaces the file with an empty dex. Use it only when starting a new copy.

`node scripts/import-catches.mjs` is optional. It writes `data/my-catches.json` from an export of `{ "caught", "shinyCaught" }` arrays or an `entries` list of `{ "id", "caught", "shinyCaught" }`. The site reads `data/my-catches.json` and does not run the importer.

`node scripts/sync-data.mjs` rebuilds the catalog. Do not run it to add or remove a catch. It does not change `data/my-catches.json`.

Edit mode in the browser stores a draft in `localStorage` on top of the committed file. Download `my-catches.json` and commit that file to keep the draft. Discard drops it. Viewing the site does not write the file.
