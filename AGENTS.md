# Agent notes

Change catches only in `data/my-catches.json`. Leave the shared catalog alone.

## Do not edit

- `data/dex.json`, `data/boxes.json`, `data/games.json`
- `data/shiny-sprites.json`, `data/sprite-fallbacks.json`, `data/sources/`
- `assets/sprites/`

Those files describe every Pokémon, box, game, and sprite. They are not a person's progress. Do not add a caught flag to a catalog row.

## File format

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

## Add or remove a catch

1. Find the row in `data/dex.json` by `name`, `title`, or `nationalDex`.
   - A plain name or dex number uses the standard form. Bulbasaur, or dex 1, is `0001`. Standard ids are the National Dex number padded to 4 digits.
   - A form has its own id. Alolan Vulpix is `0037-alola`, not `0037`. Match `title` or `formName` when several rows share a National Dex number.
2. Normal: add or remove that id in `caught`.
3. Shiny: add or remove that id in `shinyCaught`, still in `data/dex.json` order.
4. A normal catch does not change `shinyCaught`. A shiny catch does not change `caught`.

## Commands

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
