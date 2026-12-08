# National Living Dex

A static, Pokémon HOME–inspired tracker for the full National Living Dex. It is a plain site for GitHub Pages: Bootstrap 5.3.9 and Nunito come from a CDN, and every sprite and Pokédex record is stored in this repository. Nothing calls PokéAPI, or any other sprite host, while you browse.

The address bar stays on the site URL. The last box in the combined sequence and the selected Pokémon are saved in `localStorage`. Header totals follow that box, so they are not saved. Older saves stored one mode that browsed shiny boxes. A shiny mode is copied once onto the matching shiny box, then ignored. Older saves may still contain a progress switch, a status filter, a Switch game filter, or a Box / Box List view; those keys are ignored too.

## Make your own Living Dex

Catches for this copy live in `data/my-catches.json`. The Pokémon list, boxes, games, and sprites stay in the repository and are shared by every fork.

1. Create a new repository with **Use this template**, or fork this one.
2. In the new repository, open **Settings → Pages** and set the source to **GitHub Actions**. A push to `main` runs `node scripts/check.mjs`, then deploys the site. Paths are relative, so the site works under any user or repository name.
3. Start from an empty dex when these are not your catches:

```bash
node scripts/reset-catches.mjs
```

4. Record catches by editing `data/my-catches.json`, or turn on **Edit** in the browser and click a slot. Edit mode toggles caught for the box you are viewing (normal or shiny) and stores a draft in this browser. **Download catches file** saves the merged `my-catches.json`. **Discard changes** drops the draft. The committed file changes only when that download is committed.
5. Commit `data/my-catches.json` and push to `main`.

If you already have a JSON export of caught ids, this optional command writes the same file. The site does not need it:

```bash
node scripts/import-catches.mjs path/to/export.json
```

The export is either `{ "caught": ["0001"], "shinyCaught": [] }` or `{ "entries": [{ "id": "0001", "caught": true, "shinyCaught": false }] }`.

On the original repository, tick **Template repository** under Settings so **Use this template** is available, and set Pages to GitHub Actions there too.

## What is in the dex

The catalog follows the original box-order reference. That reference does not publish a box list. `printDex.js` builds the cards from its dex database:

1. Standard National Dex, #0001–#1025, 30 Pokémon per box.
2. Alt Forms / Variants, in the reference's alt order: Alolan, Galarian, Hisuian, then Paldean forms (each region starts a new box), then gender-specific forms, then other forms, then Unown, Vivillon, and Alcremie. Sneasel adds Hisuian Male and Hisuian Female. Shiny, Mega, and Gigantamax are not slots.

`scripts/lib/box-order.mjs` is that packing. `scripts/sync-data.mjs` reads the snapshot at `data/sources/dexdb.js` and writes one row per card. `node scripts/check.mjs` rebuilds the layout from that snapshot and checks `data/dex.json` slot for slot. To refresh the snapshot, or to run `node scripts/check.mjs --live`, set `DEXDB_URL` or put the address in the gitignored file `data/sources/dexdb.url`.

Boxes are grouped the way Pokémon HOME groups them: Box Spaces of 30. The browse sequence is continuous: standard boxes, then Alt Forms, then those same boxes again as shiny boxes (shiny standards, then shiny alt forms). The Box Space picker is one 6-column grid per page, with small arrows between pages and no section headings. Alt boxes use the group names Alolan Forms, Galarian Forms, Hisuian Forms, Paldean Forms, Gender Forms 1–7, Alt Forms 1–5, Unown Forms, Vivillon Forms, and Alcremie Forms 1–3. The current catalog is 1,025 standard Pokémon and 513 alt forms, 1,538 cards in 56 boxes. Each box is listed twice, once normal and once shiny, so the picker has 112 boxes in 4 Box Spaces.

Each row has its National Dex number, name, form label, types, Box / Row / Col / Slot, and the Nintendo Switch main-series games where that exact form is obtainable in-game (wild, permanent gift, in-game trade, or evolution). The games are FireRed, LeafGreen, Let's Go Pikachu, Let's Go Eevee, Sword, Shield, Brilliant Diamond, Shining Pearl, Legends: Arceus, Scarlet, Violet, and Legends: Z-A, in release order. Pokémon GO is omitted. A form with an empty game list is not currently catchable on Switch, and the detail panel says why. Version exclusives list one version. Walking Wake and Iron Leaves stay empty because their Tera Raid events are not active.

FireRed and LeafGreen are decided when the catalog is built, from PokéAPI's encounter rows for those two versions. A base form is listed when that version has an in-game encounter (wild, static, gift, gift egg, or NPC trade), or when it evolves from one of those by a method those games can perform. Trade evolutions count. Evolutions that need a clock do not, so Espeon and Umbreon are omitted, and evolutions introduced after Generation 3 are omitted. The Sun Stone is obtainable in Ruin Valley, so Bellossom is listed on the version that has Gloom. Event-ticket Pokémon and the Altering Cave Mystery Gift spawns are omitted. Regional forms, gender forms, and other alternate forms are omitted. Unown's letters are included, because every letter is obtainable in both games.

A mythical is listed only where that game has a permanent in-game method. Membership in a Pokédex, a game index, or an available-Pokémon sprite list does not count, and neither do event distributions, save-data bonuses from other games, or transfers. Celebi is transfer-only in Brilliant Diamond and Shining Pearl. Mew, Jirachi, and Shaymin are save-data or event methods. Manaphy and Arceus stay in Legends: Arceus, Keldeo is the Crown Tundra static, Meloetta is the Coastal Biome gift, Pecharunt is the Mochi Mayhem epilogue, and the permanent Mega Dimension missions stay in Legends: Z-A.

## Caught list

`data/my-catches.json` is the only personal catch file. It is a JSON object:

- `"instructions"` explains the file for people editing it by hand.
- `"caught"` is the normal Living Dex: an array of entry ids from `data/dex.json`.
- `"shinyCaught"` is the shiny Living Dex: the same kind of ids, in `data/dex.json` order (box, then slot).

```json
{
  "instructions": "Personal catches for this Living Dex.",
  "caught": ["0001", "0037-alola"],
  "shinyCaught": ["0004"]
}
```

Add an id when a Pokémon is caught, for example `"0001"` or `"0037-alola"`. Remove an id to mark it missing in that list. Everything not listed is missing. `node scripts/reset-catches.mjs` writes an empty file. `node scripts/sync-data.mjs` rebuilds the catalog and does not change this file.

The header progress follows the open box: a normal or alt box shows the normal caught total, and a shiny box shows the shiny caught total. Opening a shiny box shows that box's shiny sprites, shiny caught state, and `S ` label, such as `S 0001-0030` and `S Alolan Forms`. The same labels are used in the box menu and the place line in search. Previous and next walk the whole sequence, from the first standard box through the last shiny alt box. Caught and missing slots are told apart by colour.

## Run it

From the repository root, serve the folder with any static file server. Opening `index.html` as a file will not load the JSON modules.

Search by name or Dex number, then press Enter. A Dex number returns every form of that species (Alcremie included) and jumps to the one you pick. The grid jumps to that box, pulses the slot, and opens the detail panel: a side card on a wide screen, an offcanvas sheet on a phone.

On a wide screen, search sits in the detail column, directly above the detail card. On a narrow screen it sits above the box. Uncaught slots use a darker desaturated sprite.

The box header is the box title, with previous and next arrows on either side. A standard box is its National Dex range, such as `0001 - 0030`. An alt box is its box-order title, such as Alolan Forms. A shiny box keeps the `S ` prefix. The title opens one Box Space at a time: a continuous 6-column grid of box icons, up to five rows, with the box title under each icon. Small arrows in the menu move between Box Spaces. An icon is an open lid when nothing in that box is caught, a Poké Ball on the lid when some are caught, and a closed box when every Pokémon in the box is caught. A box with fewer than 30 Pokémon closes once all of its own Pokémon are caught. The caught count is the icon's accessible name, not a number or a meter on the icon. Arrow keys move through the grid, Enter opens the focused box, and Escape closes the menu.

## Layout

- `data/dex.json` is every card. `data/boxes.json` is the box map. `data/games.json` is the twelve Switch games. `data/my-catches.json` is the normal and shiny caught lists for this copy.
- `data/sources/dexdb.js` is the box-order snapshot the order check uses.
- `data/sprite-fallbacks.json` lists forms that have no dedicated HOME file in PokeAPI/sprites and which local sprite is used instead.
- `data/shiny-sprites.json` maps each sprite id to a local shiny HOME file, or to a recorded fallback.
- `js/model/` loads that data and owns slot math, the combined box sequence, search, and sprite paths. Search text is indexed once when the catalog loads.
- `js/state/store.js` persists the box in that sequence and the selected Pokémon. It migrates an older `mode` plus `boxId` onto the matching view, then ignores leftover `mode`, `boxId`, `progressMode`, `filter`, `gameId`, and `boxView` keys.
- `js/ui/box.js` is the box header and the 6×5 grid. Slot images use `loading="lazy"`.
- `js/ui/box-menu.js` is the box menu. Each Box Space is one 6-column grid. `boxMeter` in `js/model/catalog.js` is the caught count for that box's normal or shiny list.
- `assets/icons/boxes/` holds the open, in-progress, and closed box icons.
- `assets/sprites/` holds the Pokémon HOME PNGs. A sprite id is the file stem: a Pokémon id such as `201`, a female difference `<id>-f` such as `25-f`, or a form-named file such as `201-b` when that form has no Pokémon id of its own. `assets/sprites/shiny/` holds the shiny HOME PNGs under the same stems.

## Sprites and data

`scripts/sync-data.mjs` rebuilds the JSON and downloads any missing HOME PNG from the PokeAPI sprites repository:

`sprites/pokemon/other/home/<id>.png`, `sprites/pokemon/other/home/female/<id>.png`, and form-named files such as `sprites/pokemon/other/home/201-b.png`.

The form slug is the PokéAPI form name with the species prefix removed (`201-exclamation.png`, `869-vanilla-cream-berry-sweet.png`). Sync reads the HOME directory with the GitHub git trees API and uses a form-named file when that form would otherwise reuse the base species sprite. A stem like `201-f` is Unown F when that form file exists, and a female sprite otherwise.

`scripts/sync-shiny-sprites.mjs` downloads the matching shiny files from `sprites/pokemon/other/home/shiny/` (including `shiny/female/` and the same form-named stems). A form with no shiny HOME file falls back to the base species' shiny HOME sprite, then to the normal local sprite. Those choices are recorded in `data/shiny-sprites.json`. Re-running either script leaves `data/my-catches.json` unchanged.

```bash
node scripts/sync-data.mjs
node scripts/sync-shiny-sprites.mjs
node scripts/check.mjs
```

Pass `--force` to replace files that are already on disk. Pass `--no-sprites` to `sync-data.mjs` to rewrite the JSON without downloading. The site never requests those URLs itself. With `DEXDB_URL` unset, sync keeps the committed box-order snapshot and still rebuilds the catalog from it. `node scripts/check.mjs --live` compares that snapshot with the original box-order reference only when the address is configured.

`node scripts/check.mjs` checks the box order, placement, search, the Switch-game cases, both caught lists, and that every normal and shiny sprite file exists and is a PNG.
