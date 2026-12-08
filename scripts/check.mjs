/**
 * Verify the Living Dex against the original box-order reference.
 *
 * That reference loads a dex database and printDex.js. printDex.js does not
 * ship a box list. It appends cards in this order, 30 per box:
 *   1. writeDex('nat') — National Dex #0001–#1025.
 *   2. writeDex('alt') — Alolan, Galarian, Hisuian, then Paldean forms.
 *      Each region starts a new box.
 *   3. Gender-specific forms (Sneasel adds Hisuian Male and Hisuian Female).
 *   4. Other alt forms, skipping Unown, Vivillon, and Alcremie.
 *   5. Unown, Vivillon, then Alcremie (flavors × toppings).
 * Shiny, Mega, and Gigantamax flags are not slots.
 *
 * scripts/lib/box-order.mjs is that packing. This script rebuilds it from
 * data/sources/dexdb.js (the snapshot scripts/sync-data.mjs saved) and checks
 * data/dex.json slot for slot. Pass --live to also download the current
 * database when DEXDB_URL or data/sources/dexdb.url is set, and require the
 * snapshot to still match.
 */

import { access, readdir, readFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { DEXDB_SNAPSHOT, readDexdbUrl } from "./lib/dexdb-source.mjs";
import { entryId } from "./lib/entry-id.mjs";
import { buildFrlgAvailability } from "./lib/frlg.mjs";
import { GAME_ORDER, assignGames, baseDexesFromSprites } from "./lib/games.mjs";
import { loadDexData } from "./lib/load-dex.mjs";
import { flattenLayout, layoutFromDexData } from "./lib/box-order.mjs";
import { catchesFromExport, emptyCatches, parseCatches, serializeCatches } from "../js/model/catches.js";
import { BOX_METER_STATE, boxMeter, caughtIn } from "../js/model/catalog.js";
import {
  applyDraft,
  baselineFromEntries,
  draftDirty,
  emptyDraft,
  loadDraft,
  mergedCatchIds,
  normalizeDraft,
  saveDraft,
  toggleDraft,
} from "../js/state/catch-draft.js";
import { editModeHtml } from "../js/ui/edit-mode.js";
import { locationDetail, locationText, slotPosition, standardPlacement } from "../js/model/location.js";
import { searchEntries } from "../js/model/search.js";
import { shinySpriteRecord } from "../js/model/sprites.js";
import { SPRITE_ID_PATTERN } from "./lib/sprites.mjs";
import { boxHeading, boxIdOfView, boxTitle, buildBoxSpaces, spaceIndexForView, spaceLabel, spaceTileName, variantOfView, viewIdFor } from "../js/model/spaces.js";
import { scrubPreferences } from "../js/state/store.js";
import { BOX_ICONS, boxMenuHtml, nextGridOffset } from "../js/ui/box-menu.js";
import { renderDetail } from "../js/ui/detail.js";
import { progressPhrase, progressState, renderProgress } from "../js/ui/progress.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const live = process.argv.includes("--live");
const readJson = async (path) => JSON.parse(await readFile(join(root, path), "utf8"));

const failures = [];
function expect(condition, message) {
  if (!condition) failures.push(message);
}

const dex = await readJson("data/dex.json");
const boxes = await readJson("data/boxes.json");
const games = await readJson("data/games.json");
let catches = emptyCatches();
try {
  catches = parseCatches(await readJson("data/my-catches.json"));
} catch (error) {
  expect(false, `data/my-catches.json: ${error.message}`);
}
try {
  await readFile(join(root, "data/collection.json"), "utf8");
  expect(false, "data/collection.json is gone; personal catches live in data/my-catches.json");
} catch (error) {
  expect(error?.code === "ENOENT", "data/collection.json should be absent");
}
const snapshot = await readFile(join(root, DEXDB_SNAPSHOT), "utf8");
const expected = flattenLayout(layoutFromDexData(loadDexData(snapshot)));

expect(expected.length === dex.entries.length, `catalog has ${dex.entries.length} rows, box-order layout has ${expected.length}`);
expected.forEach((slot, index) => {
  const entry = dex.entries[index];
  if (!entry) return;
  const id = entryId(slot);
  expect(entry.id === id && entry.boxId === slot.boxId && entry.slot === slot.slot && entry.nationalDex === slot.nationalDex, `${id} drifted at index ${index}: got ${entry?.id} ${entry?.boxId} slot ${entry?.slot}`);
});

const standard = dex.entries.filter((entry) => entry.kind === "standard");
const alt = dex.entries.filter((entry) => entry.kind !== "standard");
const standardBoxes = boxes.boxes.filter((box) => box.group === "standard");
const altBoxes = boxes.boxes.filter((box) => box.group === "alt");
expect(standard.length === 1025, `expected 1025 standard Pokémon, got ${standard.length}`);
expect(alt.length === 513, `expected 513 Alt Forms / Variants, got ${alt.length}`);
expect(standardBoxes.length === 35 && altBoxes.length === 21 && boxes.boxes.length === 56, `expected 35 standard + 21 alt boxes, got ${standardBoxes.length}+${altBoxes.length}`);
expect(boxes.boxes.every((box) => box.catalogued), "every box should be catalogued");

const ALT_BOX_NAMES = [
  "Alolan Forms",
  "Galarian Forms",
  "Hisuian Forms",
  "Paldean Forms",
  "Gender Forms 1",
  "Gender Forms 2",
  "Gender Forms 3",
  "Gender Forms 4",
  "Gender Forms 5",
  "Gender Forms 6",
  "Gender Forms 7",
  "Alt Forms 1",
  "Alt Forms 2",
  "Alt Forms 3",
  "Alt Forms 4",
  "Alt Forms 5",
  "Unown Forms",
  "Vivillon Forms",
  "Alcremie Forms 1",
  "Alcremie Forms 2",
  "Alcremie Forms 3",
];
const layoutAltLabels = [];
const seenLayoutBoxes = new Set();
for (const slot of expected) {
  if (slot.boxSection === "national" || seenLayoutBoxes.has(slot.boxId)) continue;
  seenLayoutBoxes.add(slot.boxId);
  layoutAltLabels.push(slot.boxLabel);
}
expect(layoutAltLabels.join("\n") === ALT_BOX_NAMES.join("\n"), `box-order alt labels drifted: ${layoutAltLabels.join(", ")}`);
expect(altBoxes.map((box) => box.title).join("\n") === ALT_BOX_NAMES.join("\n"), `alt box titles drifted: ${altBoxes.map((box) => box.title).join(", ")}`);
expect(altBoxes.every((box) => box.rangeLabel === box.title), "alt range labels should match box titles");

const spaces = buildBoxSpaces(boxes.boxes);
const sequence = spaces.flatMap((space) => space.views);
const altSpan = `${ALT_BOX_NAMES[0]}–${ALT_BOX_NAMES.at(-1)}`;
const shinyAltSpan = `S ${ALT_BOX_NAMES[0]}–S ${ALT_BOX_NAMES.at(-1)}`;
expect(spaces.length === 4, `expected 4 Box Spaces, got ${spaces.length}`);
expect(sequence.length === 112, `expected 112 views, got ${sequence.length}`);
expect(spaces[0].label === "0001 - 0900" && spaces[0].views.length === 30, `space 1 drifted: ${spaces[0].label}`);
expect(spaces[1].label === `0901 - 1025 · ${altSpan} · S 0001-0120` && spaces[1].views.length === 30, `space 2 drifted: ${spaces[1].label}`);
expect(spaces[2].label === "S 0121-1020" && spaces[2].views.length === 30, `space 3 drifted: ${spaces[2].label}`);
expect(spaces[3].label === `S 1021-1025 · ${shinyAltSpan}` && spaces[3].views.length === 22, `space 4 drifted: ${spaces[3].label}`);
expect(spaceLabel(spaces[1]) === spaces[1].label && spaceLabel(null) === "", "space label should read the page summary");
const page2 = spaces[1].views;
expect(page2[0].id === "standard-31" && page2[4].id === "standard-35", "space 2 should open with the last standard boxes");
expect(page2.slice(5, 26).every((view) => view.box.group === "alt" && view.variant === "normal"), "space 2 should keep every Alt Forms box in the middle");
expect(page2[25].id === "alt-21" && page2[26].id === "shiny:standard-01" && page2[29].id === "shiny:standard-04", "space 2 should cross from alt forms into shiny standards");
expect(sequence[0].id === "standard-01" && sequence[34].id === "standard-35" && sequence[35].id === "alt-01" && sequence[55].id === "alt-21", "normal sequence is standards then alt forms");
expect(sequence[56].id === "shiny:standard-01" && sequence[90].id === "shiny:standard-35" && sequence[91].id === "shiny:alt-01" && sequence.at(-1).id === "shiny:alt-21", "shiny boxes follow alt forms, standards then alt forms");
expect(sequence.filter((view) => view.variant === "shiny").length === 56 && sequence.filter((view) => view.variant === "normal").length === 56, "each physical box has one normal and one shiny view");
expect(spaceIndexForView(spaces, "standard-01") === 0 && spaceIndexForView(spaces, "alt-01") === 1 && spaceIndexForView(spaces, "shiny:standard-01") === 1, "box space lookup drifted");
expect(spaceIndexForView(spaces, "shiny:standard-05") === 2 && spaceIndexForView(spaces, "shiny:alt-21") === 3 && spaceIndexForView(spaces, "missing") === 0, "shiny box space lookup drifted");
expect(viewIdFor("standard-01", "shiny") === "shiny:standard-01" && viewIdFor("shiny:standard-01", "shiny") === "shiny:standard-01", "shiny view id");
expect(viewIdFor("shiny:alt-02", "normal") === "alt-02" && variantOfView("shiny:alt-02") === "shiny" && boxIdOfView("shiny:alt-02") === "alt-02", "view id round trip");

const boxById = new Map(boxes.boxes.map((box) => [box.id, box]));
const gameIds = new Set(games.games.map((game) => game.id));
expect(games.games.map((game) => game.id).join() === GAME_ORDER.join(), `games.json order drifted: ${games.games.map((game) => game.id).join(",")}`);
const fireRed = games.games.find((game) => game.id === "fr");
const leafGreen = games.games.find((game) => game.id === "lg");
function channel(hex, index) {
  return Number.parseInt(String(hex).slice(1 + index * 2, 3 + index * 2), 16);
}
expect(fireRed?.short === "FireRed" && leafGreen?.short === "LeafGreen", "FireRed and LeafGreen badge names");
expect(channel(fireRed?.color, 0) > channel(fireRed?.color, 1) && channel(fireRed?.color, 0) > channel(fireRed?.color, 2), "FireRed badge is red");
expect(channel(leafGreen?.color, 1) > channel(leafGreen?.color, 0) && channel(leafGreen?.color, 1) > channel(leafGreen?.color, 2), "LeafGreen badge is green");
const seenSlots = new Set();
const seenIds = new Set();
for (const entry of dex.entries) {
  expect(!seenIds.has(entry.id), `duplicate id ${entry.id}`);
  seenIds.add(entry.id);
  const key = `${entry.boxId}:${entry.slot}`;
  expect(!seenSlots.has(key), `duplicate slot ${key}`);
  seenSlots.add(key);
  const position = slotPosition(entry.slot);
  expect(entry.row === position.row && entry.column === position.column, `${entry.id} row/col drifted`);
  expect(entry.games.every((id) => gameIds.has(id)), `${entry.id} has an unknown game`);
  expect(entry.games.join() === GAME_ORDER.filter((id) => entry.games.includes(id)).join(), `${entry.id} game order`);
  const frlgAllowed = entry.kind === "standard" || (entry.kind === "variant" && entry.name === "Unown");
  const listsFrlg = entry.games.includes("fr") || entry.games.includes("lg");
  if (!frlgAllowed) expect(!listsFrlg, `${entry.id} lists FireRed or LeafGreen`);
  if (entry.name === "Unown") expect(entry.games.includes("fr") && entry.games.includes("lg"), `${entry.id} should list FireRed and LeafGreen`);
  if (entry.games.length > 0) expect(entry.availabilityNote !== "Not currently catchable in any Nintendo Switch main-series game.", `${entry.id} is catchable and still marked uncatchable`);
  expect(entry.types.length > 0, `${entry.id} has no types`);
  if (entry.games.length === 0) expect(entry.availabilityNote, `${entry.id} is uncatchable without a note`);
  if (entry.kind === "standard") {
    const place = standardPlacement(entry.nationalDex);
    const box = boxById.get(entry.boxId);
    expect(place.boxNumber === box?.number && place.slot === entry.slot, `${entry.id} placement drifted`);
  }
}

function expectIdList(name, ids, { ordered = false } = {}) {
  expect(Array.isArray(ids), `${name} should be an array of ids`);
  const seen = new Set();
  let lastIndex = -1;
  for (const id of ids ?? []) {
    expect(seenIds.has(id), `${name} id ${id} is not in the dex`);
    expect(!seen.has(id), `${name} id ${id} is listed twice`);
    if (ordered) {
      const index = dex.entries.findIndex((entry) => entry.id === id);
      expect(index > lastIndex, `${name} id ${id} is out of dex box/slot order`);
      lastIndex = index;
    }
    seen.add(id);
  }
  return seen;
}

expect(typeof catches.instructions === "string" && catches.instructions.trim().length > 0, "catches instructions should document the file");
expectIdList("caught", catches.caught);
expectIdList("shinyCaught", catches.shinyCaught, { ordered: true });
const emptyDoc = parseCatches(emptyCatches());
expect(emptyDoc.caught.length === 0 && emptyDoc.shinyCaught.length === 0, "an empty catches file has no ids");
let rejectedCatches = false;
try {
  parseCatches({ caught: ["0001", "0001"], shinyCaught: [] });
} catch {
  rejectedCatches = true;
}
expect(rejectedCatches, "duplicate catch ids are rejected");
rejectedCatches = false;
try {
  parseCatches({ caught: [1], shinyCaught: [], extra: true });
} catch {
  rejectedCatches = true;
}
expect(rejectedCatches, "non-string ids and unknown catch keys are rejected");
const listExport = catchesFromExport({ caught: ["0006", "0001"], shinyCaught: [] });
const entryExport = catchesFromExport({
  entries: [
    { id: "0001", caught: true, shinyCaught: true },
    { id: "0004", caught: false, shinyCaught: true },
  ],
});
expect(listExport.caught.join() === "0006,0001" && listExport.shinyCaught.length === 0, "a list export keeps the caught ids");
expect(entryExport.caught.join() === "0001" && entryExport.shinyCaught.join() === "0001,0004", "an entry export reads caught and shinyCaught flags");
rejectedCatches = false;
try {
  catchesFromExport({ note: "not a catches export" });
} catch {
  rejectedCatches = true;
}
expect(rejectedCatches, "a catches export must be id lists or an entries list");

expect(progressPhrase(1538) === "of 1538 Pokémon caught", "progress phrase drops tracked");
expect(progressPhrase(1538, "shiny") === "of 1538 shiny Pokémon caught", "shiny progress phrase drops tracked");
const progressCatalog = {
  entries: [
    { caught: true, shinyCaught: false },
    { caught: true, shinyCaught: true },
    { caught: false, shinyCaught: false },
  ],
};
const normalProgress = progressState(progressCatalog);
const shinyProgress = progressState(progressCatalog, "shiny");
const emptyProgress = progressState({ entries: [] });
expect(normalProgress.caught === 2 && normalProgress.total === 3 && normalProgress.percent === 67 && normalProgress.label === "Living Dex progress", "normal header progress reads caught");
expect(shinyProgress.caught === 1 && shinyProgress.percent === 33 && shinyProgress.phrase === "of 3 shiny Pokémon caught" && shinyProgress.label === "Shiny Living Dex progress", "shiny header progress reads shinyCaught");
expect(emptyProgress.percent === 0 && emptyProgress.caught === 0 && emptyProgress.phrase === "of 0 Pokémon caught", "empty catalog progress stays at zero");
function progressMounts() {
  const fill = { style: { width: "" } };
  return {
    count: { innerHTML: "" },
    meter: {
      attrs: {},
      fill,
      setAttribute(name, value) {
        this.attrs[name] = String(value);
      },
      querySelector(selector) {
        return selector === ".header-meter-fill" ? fill : null;
      },
    },
  };
}
const normalMounts = progressMounts();
renderProgress(normalMounts.count, normalMounts.meter, progressCatalog);
expect(normalMounts.count.innerHTML.includes("<strong>2</strong> of 3 Pokémon caught") && normalMounts.count.innerHTML.includes("67% caught"), "header count bolds the caught number");
expect(normalMounts.meter.attrs.role === "progressbar" && normalMounts.meter.attrs["aria-valuenow"] === "67" && normalMounts.meter.attrs["aria-valuemin"] === "0" && normalMounts.meter.attrs["aria-valuemax"] === "100" && normalMounts.meter.attrs["aria-label"] === "Living Dex progress", "header meter keeps progressbar semantics");
expect(normalMounts.meter.fill.style.width === "67%", "header meter fill uses the caught percent");
const shinyMounts = progressMounts();
renderProgress(shinyMounts.count, shinyMounts.meter, progressCatalog, "shiny");
expect(shinyMounts.count.innerHTML.includes("<strong>1</strong> of 3 shiny Pokémon caught") && shinyMounts.meter.attrs["aria-valuenow"] === "33" && shinyMounts.meter.attrs["aria-label"] === "Shiny Living Dex progress", "shiny boxes switch the header totals");
const page = await readFile(join(root, "index.html"), "utf8");
const headerHtml = page.slice(page.indexOf("<header"), page.indexOf("</header>"));
const mainHtml = page.slice(page.indexOf("<main"), page.indexOf("</main>"));
const progressSource = await readFile(join(root, "js/ui/progress.js"), "utf8");
expect(headerHtml.includes('id="progress-root"') && headerHtml.includes('id="progress-meter"') && headerHtml.includes('role="progressbar"') && headerHtml.includes("aria-valuenow") && headerHtml.includes("aria-label"), "progress count and meter live in the header");
expect(!mainHtml.includes("progress-root") && !page.includes("progress-card"), "the separate progress card is gone");
expect(!progressSource.includes("progress-card") && !progressSource.includes("progress-meta") && !progressSource.includes("home-progress"), "progress module no longer renders the old card");
expect(locationText({ group: "standard", number: 1 }, 4) === "Box 1 · Row 1, Col 4 (Slot 4)", "location text");
const box1 = boxes.boxes.find((box) => box.id === "standard-01");
const alt1 = boxes.boxes.find((box) => box.id === "alt-01");
expect(boxHeading(box1) === "Box 1 · 0001 - 0030", "normal box heading");
expect(boxHeading(box1, "shiny") === "S 0001-0030", "shiny box heading");
expect(boxHeading(alt1) === "Alolan Forms", "alt box heading");
expect(boxHeading(alt1, "shiny") === "S Alolan Forms", "shiny alt box heading");
expect(spaceTileName(box1, "shiny") === "S 0001-0030" && spaceTileName(alt1) === "Alolan Forms" && spaceTileName(alt1, "shiny") === "S Alolan Forms", "Box Space tile labels");
expect(locationText(box1, 23, "shiny") === "S 0001-0030 · Row 4, Col 5 (Slot 23)", "shiny location text");
expect(locationText(alt1, 17) === "Alolan Forms · Row 3, Col 5 (Slot 17)", "alt location text");
expect(locationText(alt1, 17, "shiny") === "S Alolan Forms · Row 3, Col 5 (Slot 17)", "shiny alt location text");
const bulbasaurPlace = locationDetail(box1, 1);
expect(bulbasaurPlace.boxName === "0001 - 0030" && bulbasaurPlace.place === "Row 1, Col 1 · Slot 1", "detail box location splits the box name from the slot");
const shinyEkans = locationDetail(box1, 23, "shiny");
expect(shinyEkans.boxName === "S 0001-0030" && shinyEkans.place === "Row 4, Col 5 · Slot 23", "shiny detail box location");
expect(locationDetail(alt1, 17).boxName === "Alolan Forms" && locationDetail(alt1, 17, "shiny").boxName === "S Alolan Forms", "alt detail box location uses the box name");
const gameById = new Map(games.games.map((game) => [game.id, game]));
function detailHtml(entry) {
  return renderDetail({
    ...entry,
    box: boxById.get(entry.boxId),
    gamesResolved: entry.games.map((id) => gameById.get(id)).filter(Boolean),
  });
}
const bulbasaurDetail = detailHtml(dex.entries.find((entry) => entry.id === "0001"));
const celebiDetail = detailHtml(dex.entries.find((entry) => entry.id === "0251"));
expect(bulbasaurDetail.includes("<h3>Box location</h3>") && bulbasaurDetail.includes("<h3>Catchable on</h3>"), "catchable heading uses the box location heading");
expect(!bulbasaurDetail.includes("Catchable on:") && !bulbasaurDetail.includes("catchable-label"), "catchable heading has no colon and no separate class");
expect(celebiDetail.includes("<h3>Catchable on</h3>") && !celebiDetail.includes("catchable-label"), "empty catchable state uses the same heading");
const detailCss = await readFile(join(root, "css/app.css"), "utf8");
expect(!detailCss.includes("catchable-label"), "catchable heading reuses the box location heading style");
expect(!detailCss.includes("progress-card") && !detailCss.includes("home-progress") && !detailCss.includes("progress-meta") && !detailCss.includes("progress-count"), "old progress card styles are gone");
expect(detailCss.includes("linear-gradient(90deg, #7ef0e4, #14b8a6 45%, #0f766e)"), "header meter keeps the teal gradient");
expect(/\.header-percent\s*\{[^}]*text-transform:\s*uppercase/.test(detailCss), "the caught percent is small uppercase");
expect(/@media \(max-width:\s*575\.98px\)\s*\{[\s\S]*?\.header-percent\s*\{[^}]*display:\s*none/.test(detailCss), "small screens hide the caught percent");
const alcremie3 = boxes.boxes.find((box) => box.id === "alt-21");
expect(boxHeading(alcremie3) === "Alcremie Forms 3" && boxHeading(alcremie3, "shiny") === "S Alcremie Forms 3", "last alt box heading");
expect(boxTitle(box1) === "0001 - 0030", `standard box title drifted: ${boxTitle(box1)}`);
expect(boxTitle(box1, "shiny") === "S 0001-0030", "shiny standard box title");
expect(boxTitle(alt1) === "Alolan Forms" && boxTitle(alt1, "shiny") === "S Alolan Forms", "alt box title");
expect(boxTitle(alcremie3, "shiny") === "S Alcremie Forms 3", "last alt box title");
expect(nextGridOffset(30, 5, "ArrowRight") === 6, "menu arrow moves across a row");
expect(nextGridOffset(30, 0, "ArrowDown") === 6, "menu arrow moves down a column");
expect(nextGridOffset(30, 29, "ArrowRight") === 29 && nextGridOffset(30, 0, "ArrowLeft") === 0, "menu arrow stays inside the visible page");
expect(nextGridOffset(30, 25, "ArrowRight") === 26, "menu arrow moves from the last alt box into the first shiny box");
expect(nextGridOffset(30, 6, "ArrowUp") === 0 && nextGridOffset(22, 18, "ArrowDown") === 18, "menu arrow stops at the first and last row");
const migratedPrefs = scrubPreferences({ boxId: "standard-01", selectedId: "0001", mode: "shiny", progressMode: "normal", filter: "caught", gameId: "s", boxView: "list" });
expect(migratedPrefs.viewId === "shiny:standard-01" && migratedPrefs.selectedId === "0001" && migratedPrefs.progressMode === undefined, "shiny mode migrates onto the shiny box and progressMode is ignored");
expect(migratedPrefs.boxId === undefined && migratedPrefs.mode === undefined && migratedPrefs.filter === undefined && migratedPrefs.gameId === undefined && migratedPrefs.boxView === undefined, "legacy preference keys are ignored");
const normalPrefs = scrubPreferences({ boxId: "alt-01", selectedId: "0037-alola", mode: "normal", progressMode: "shiny" });
expect(normalPrefs.viewId === "alt-01" && normalPrefs.progressMode === undefined && normalPrefs.mode === undefined, "normal mode stays on the same box");
const keptPrefs = scrubPreferences({ viewId: "shiny:alt-03", selectedId: "x", progressMode: "normal", mode: "shiny", boxId: "standard-01" });
expect(keptPrefs.viewId === "shiny:alt-03" && keptPrefs.progressMode === undefined && keptPrefs.mode === undefined && keptPrefs.boxId === undefined, "a saved view is not rewritten by a leftover mode");
expect(Object.keys(scrubPreferences(null)).length === 0 && Object.keys(scrubPreferences(["boxView"])).length === 0, "preference scrub rejects non-objects");

const meterEntries = [
  { id: "a", boxId: "sample", slot: 1, caught: true, shinyCaught: false },
  { id: "b", boxId: "sample", slot: 2, caught: false, shinyCaught: true },
  { id: "c", boxId: "sample", slot: 3, caught: false, shinyCaught: false },
];
const partialMeter = boxMeter(meterEntries, "sample");
const shinyMeter = boxMeter(meterEntries, "sample", "shiny");
const emptyMeter = boxMeter(meterEntries.map((entry) => ({ ...entry, caught: false })), "sample");
const fullMeter = boxMeter(meterEntries.map((entry) => ({ ...entry, shinyCaught: true })), "sample", "shiny");
const shortBox = [
  { id: "s1", boxId: "short", slot: 1, caught: true, shinyCaught: false },
  { id: "s2", boxId: "short", slot: 2, caught: true, shinyCaught: true },
];
expect(partialMeter.state === BOX_METER_STATE.inProgress && partialMeter.caught === 1 && partialMeter.total === 3 && partialMeter.ratio === undefined, "partial box meter");
expect(shinyMeter.state === BOX_METER_STATE.inProgress && shinyMeter.caught === 1 && shinyMeter.total === 3, "shiny box meter reads shinyCaught");
expect(emptyMeter.state === BOX_METER_STATE.notStarted && emptyMeter.caught === 0, "empty box meter");
expect(fullMeter.state === BOX_METER_STATE.complete && fullMeter.caught === 3, "complete box meter");
expect(boxMeter(shortBox, "short").state === BOX_METER_STATE.complete && boxMeter(shortBox, "short").total === 2, "a short box is complete when every entry is caught");
expect(boxMeter(shortBox, "short", "shiny").state === BOX_METER_STATE.inProgress, "a short shiny box stays in progress until each shiny is caught");
expect(boxMeter(meterEntries, "missing").state === BOX_METER_STATE.notStarted && boxMeter(meterEntries, "missing").total === 0, "unknown box meter");
expect(Object.keys(BOX_ICONS).join() === Object.values(BOX_METER_STATE).join(), `box icon states drifted: ${Object.keys(BOX_ICONS).join()}`);
for (const [stateName, iconPath] of Object.entries(BOX_ICONS)) {
  expect(!iconPath.includes("..") && iconPath.startsWith("assets/icons/boxes/"), `${stateName} icon path is not a local box icon`);
  let svg = "";
  try {
    svg = await readFile(join(root, iconPath), "utf8");
  } catch {
    expect(false, `missing box icon ${iconPath}`);
  }
  expect(svg.includes("<svg") && svg.includes("</svg>"), `${stateName} icon is not an svg`);
  expect(!/<!--/.test(svg) && !/illustrator/i.test(svg), `${stateName} icon still has an Illustrator comment`);
  expect(!/\sid\s*=/i.test(svg), `${stateName} icon still has an id`);
}
const iconSvg = Object.fromEntries(await Promise.all(
  Object.entries(BOX_ICONS).map(async ([stateName, iconPath]) => [stateName, await readFile(join(root, iconPath), "utf8")]),
));
expect(iconSvg[BOX_METER_STATE.notStarted].includes("4.5436141") && !iconSvg[BOX_METER_STATE.notStarted].includes("51.056513"), "not-started icon is the open flat lid");
expect(iconSvg[BOX_METER_STATE.complete].includes("51.056513") && !iconSvg[BOX_METER_STATE.complete].includes("#cf0f2e"), "complete icon is the closed raised lid");
expect(iconSvg[BOX_METER_STATE.inProgress].includes("#cf0f2e"), "in-progress icon keeps the Poké Ball on the lid");
const caughtIds = new Set(catches.caught);
const shinyCaughtIds = new Set(catches.shinyCaught);
const menuEntries = dex.entries.map((entry) => ({
  ...entry,
  caught: caughtIds.has(entry.id),
  shinyCaught: shinyCaughtIds.has(entry.id),
}));
const menuHtml = boxMenuHtml({ spaces, entries: menuEntries, currentViewId: "standard-35" });
expect(!menuHtml.includes("box-menu-section") && !menuHtml.includes("box-menu-label") && !menuHtml.includes("--fill") && !menuHtml.includes("box-icon-fill") && !menuHtml.includes("box-icon-muted"), "box menu is one grid without a meter fill");
expect((menuHtml.match(/box-menu-grid/g) ?? []).length === spaces.length, "each Box Space is a single grid");
expect(menuHtml.indexOf(">Alcremie Forms 3<") < menuHtml.indexOf(">S 0001-0030<"), "shiny boxes follow alt forms in the menu");
expect(menuHtml.indexOf(">0001 - 0030<") < menuHtml.indexOf(">Alolan Forms<"), "standard boxes stay ahead of alt forms in the menu");
function iconFor(viewId) {
  const rest = menuHtml.split(`data-box-id="${viewId}"`)[1] ?? "";
  return rest.match(/assets\/icons\/boxes\/[a-z-]+\.svg/)?.[0] ?? "";
}
for (const view of sequence) {
  const meter = boxMeter(menuEntries, view.boxId, view.variant);
  expect(iconFor(view.id) === BOX_ICONS[meter.state], `${view.id} icon should be ${meter.state}, got ${iconFor(view.id)}`);
}
const hisuian = boxMeter(menuEntries, "alt-03");
const gender1 = boxMeter(menuEntries, "alt-05");
const hisuianCaught = menuEntries.filter((entry) => entry.boxId === "alt-03" && entry.caught).length;
const genderCaught = menuEntries.filter((entry) => entry.boxId === "alt-05" && entry.caught).length;
expect(hisuian.caught === hisuianCaught && hisuian.total === 16 && iconFor("alt-03") === BOX_ICONS[hisuian.state], "Hisuian Forms meter follows the catches file");
expect(gender1.caught === genderCaught && gender1.total === 30 && iconFor("alt-05") === BOX_ICONS[gender1.state], "Gender Forms 1 meter follows the catches file");
const fixtureBox = { id: "short", group: "alt", number: 1, title: "Short Box" };
const emptyBox = { id: "empty", group: "standard", number: 1, title: "Empty", dexStart: 1, dexEnd: 2 };
const fixtureSpaces = [{
  number: 1,
  views: [
    { id: "short", boxId: "short", variant: "normal", box: fixtureBox },
    { id: "empty", boxId: "empty", variant: "normal", box: emptyBox },
    { id: "shiny:short", boxId: "short", variant: "shiny", box: fixtureBox },
  ],
}];
const fixtureEntries = [
  { id: "s1", boxId: "short", slot: 1, caught: true, shinyCaught: false },
  { id: "s2", boxId: "short", slot: 2, caught: true, shinyCaught: true },
  { id: "e1", boxId: "empty", slot: 1, caught: false, shinyCaught: false },
  { id: "e2", boxId: "empty", slot: 2, caught: false, shinyCaught: false },
];
const fixtureHtml = boxMenuHtml({ spaces: fixtureSpaces, entries: fixtureEntries, currentViewId: "short" });
function fixtureIcon(viewId) {
  const rest = fixtureHtml.split(`data-box-id="${viewId}"`)[1] ?? "";
  return rest.match(/assets\/icons\/boxes\/[a-z-]+\.svg/)?.[0] ?? "";
}
expect(fixtureIcon("short") === BOX_ICONS[BOX_METER_STATE.complete], "a short full box uses the closed lid");
expect(fixtureIcon("empty") === BOX_ICONS[BOX_METER_STATE.notStarted], "zero caught uses the open lid");
expect(fixtureIcon("shiny:short") === BOX_ICONS[BOX_METER_STATE.inProgress], "a shiny view reads shinyCaught, not the normal box");
expect(!fixtureHtml.includes("--fill"), "fixture menu has no meter fill");
expect(standardPlacement(1025).boxNumber === 35 && standardPlacement(1025).slot === 5, "final box");

const prepared = dex.entries.map((entry) => ({
  ...entry,
  box: boxById.get(entry.boxId),
  locationText: locationText(boxById.get(entry.boxId), entry.slot),
}));
expect(searchEntries(prepared, "charizard")[0]?.id === "0006", "search charizard");
expect(searchEntries(prepared, "0006")[0]?.id === "0006", "search 0006");
expect(searchEntries(prepared, "6")[0]?.id === "0006", "search 6");
expect(searchEntries(prepared, "alolan vulpix")[0]?.id === "0037-alola", "alolan vulpix search");
expect(searchEntries(prepared, "19").some((entry) => entry.id === "0019"), "dex 19 includes Rattata");
expect(searchEntries(prepared, "19").some((entry) => entry.id === "0019-alola"), "dex 19 includes Alolan Rattata");
expect(searchEntries(prepared, "869").filter((entry) => entry.nationalDex === 869).length > 60, "dex 869 should return Alcremie forms");
expect(searchEntries(prepared, "walking wake")[0]?.id === "1009", "walking wake search");
expect(searchEntries(prepared, "blaze")[0]?.id === "0128-paldea-blaze", "blaze breed search");
expect(searchEntries(prepared, "nidoran female")[0]?.id === "0029", "nidoran female search");

const byId = new Map(dex.entries.map((entry) => [entry.id, entry]));
expect(byId.get("0058").games.includes("la") === false, "Kantonian Growlithe is not in Legends: Arceus");
expect(byId.get("0058").games.includes("lgp") && !byId.get("0058").games.includes("lge"), "Growlithe Let's Go split");
expect(byId.get("0037").games.includes("lge") && !byId.get("0037").games.includes("lgp"), "Vulpix Let's Go split");
expect(byId.get("0001").games[0] === "fr" && byId.get("0001").games[1] === "lg", "Bulbasaur lists FireRed and LeafGreen first");
expect(byId.get("0058").games.includes("fr") && !byId.get("0058").games.includes("lg"), "Growlithe is FireRed only");
expect(byId.get("0037").games.includes("lg") && !byId.get("0037").games.includes("fr"), "Vulpix is LeafGreen only");
expect(byId.get("0059").games.includes("fr") && !byId.get("0059").games.includes("lg"), "Arcanine is FireRed only");
expect(byId.get("0038").games.includes("lg") && !byId.get("0038").games.includes("fr"), "Ninetales is LeafGreen only");
expect(byId.get("0182").games.includes("fr") && !byId.get("0182").games.includes("lg"), "Bellossom is FireRed only");
expect(byId.get("0212").games.includes("fr") && !byId.get("0212").games.includes("lg"), "Scizor is FireRed only");
expect(byId.get("0199").games.includes("lg") && !byId.get("0199").games.includes("fr"), "Slowking is LeafGreen only");
expect(byId.get("0186").games.includes("fr") && byId.get("0186").games.includes("lg"), "Politoed is in both FireRed and LeafGreen");
expect(byId.get("0106").games.includes("fr") && byId.get("0106").games.includes("lg"), "Hitmonlee is a gift in both");
expect(!byId.get("0237").games.includes("fr") && !byId.get("0237").games.includes("lg"), "Hitmontop is not obtainable without Tyrogue");
expect(!["0196", "0197"].some((id) => byId.get(id).games.includes("fr") || byId.get(id).games.includes("lg")), "Espeon and Umbreon need a clock");
expect(!["0151", "0249", "0250", "0251", "0386"].some((id) => byId.get(id).games.includes("fr") || byId.get(id).games.includes("lg")), "event-ticket Pokémon are not FireRed or LeafGreen");
expect(!byId.get("0179").games.includes("fr") && !byId.get("0179").games.includes("lg"), "Mareep's Altering Cave spawn is an event");
expect(!byId.get("0037-alola").games.includes("fr") && !byId.get("0037-alola").games.includes("lg"), "Alolan Vulpix is not in FireRed or LeafGreen");
expect(!byId.get("0025-female").games.includes("fr") && !byId.get("0025-female").games.includes("lg"), "female Pikachu is not a FireRed or LeafGreen form");
expect(byId.get("0201").games.includes("fr") && byId.get("0201-b").games.includes("lg") && byId.get("0201-em").games.includes("fr") && byId.get("0201-qm").games.includes("lg"), "Unown letters are in both FireRed and LeafGreen");
const frListed = dex.entries.filter((entry) => entry.games.includes("fr")).length;
const lgListed = dex.entries.filter((entry) => entry.games.includes("lg")).length;
const frlgListed = dex.entries.filter((entry) => entry.games.includes("fr") || entry.games.includes("lg")).length;
expect(frListed === 209 && lgListed === 209 && frlgListed === 230, `FireRed/LeafGreen coverage drifted: ${frListed} FireRed, ${lgListed} LeafGreen, ${frlgListed} either`);
expect(byId.get("0037").games.includes("sp") && !byId.get("0037").games.includes("bd"), "Vulpix Brilliant Diamond split");
expect(byId.get("1007").games.join() === "s", "Koraidon is Scarlet only");
expect(byId.get("1008").games.join() === "v", "Miraidon is Violet only");
expect(byId.get("1009").games.length === 0 && byId.get("1009").availabilityNote, "Walking Wake is not currently catchable");
expect(byId.get("1010").games.length === 0, "Iron Leaves is not currently catchable");
expect(byId.get("0037-alola").games.includes("la"), "Alolan Vulpix is obtainable in Hisui");
expect(byId.get("0077-galar").games.join() === "sh", "Galarian Ponyta is Shield only");
expect(!byId.get("0251").games.includes("bd") && !byId.get("0251").games.includes("sp") && byId.get("0251").games.length === 0, "Celebi has no Brilliant Diamond or Shining Pearl");
expect(byId.get("0151").games.length === 0 && byId.get("0385").games.length === 0, "Mew and Jirachi are not save-data or Poké Ball Plus catches");
expect(byId.get("0490").games.join() === "la" && byId.get("0489").games.join() === "la" && byId.get("0493").games.join() === "la", "Manaphy, Phione, and Arceus stay in Legends: Arceus");
expect(byId.get("0491").games.join() === "za" && !byId.get("0491").availabilityNote, "Darkrai is the Mega Dimension static, not the Legends: Arceus save-data bonus");
expect(["0492", "0492-land", "0492-sky"].every((id) => byId.get(id).games.length === 0 && byId.get(id).availabilityNote), "Shaymin forms are not the save-data encounter");
expect(["0647", "0647-ordinary", "0647-resolute"].every((id) => byId.get(id).games.join() === "sw,sh,za"), "Keldeo is caught in Crown Tundra and Mega Dimension");
expect(byId.get("0648").games.join() === "s,v,za", "Meloetta is caught in the Coastal Biome and Mega Dimension");
expect(byId.get("1025").games.join() === "s,v", "Pecharunt stays in the Scarlet and Violet epilogue");
expect(byId.get("0801").games.join() === "za" && byId.get("0801-original").games.length === 0, "Magearna Original Color stays transfer-only");
expect(!byId.get("0808").games.includes("lgp") && byId.get("0808").games.join() === "za" && byId.get("0809").games.join() === "za", "Meltan and Melmetal stay in Legends: Z-A");
expect(["0386", "0494", "0719", "0807", "0893"].every((id) => byId.get(id).games.length === 0), "event-only mythicals stay uncatchable");
expect(byId.get("0001").games.includes("bd") && byId.get("0001").games.includes("sp"), "Bulbasaur is still caught in Brilliant Diamond and Shining Pearl");

expect(caughtIn({ caught: true, shinyCaught: false }, "normal") && !caughtIn({ caught: true, shinyCaught: false }, "shiny"), "shiny mode reads shinyCaught");
expect(caughtIn({ caught: false, shinyCaught: true }, "shiny") && !caughtIn({ caught: false, shinyCaught: true }, "normal"), "normal mode ignores shinyCaught");

const draftEntries = [
  { id: "0001", caught: true, shinyCaught: false },
  { id: "0004", caught: false, shinyCaught: true },
];
const draftBaseline = baselineFromEntries(draftEntries);
expect(!draftDirty(emptyDraft()), "a new draft has no unsaved changes");
let nextDraft = toggleDraft(emptyDraft(), draftBaseline, "0001", "caught");
expect(nextDraft.caught["0001"] === false && draftDirty(nextDraft) && nextDraft.shinyCaught["0001"] === undefined, "a normal toggle overrides caught and leaves shiny alone");
nextDraft = toggleDraft(nextDraft, draftBaseline, "0001", "caught");
expect(!draftDirty(nextDraft), "toggling back to the file clears the override");
nextDraft = toggleDraft(emptyDraft(), draftBaseline, "0004", "shinyCaught");
expect(nextDraft.shinyCaught["0004"] === false && nextDraft.caught["0004"] === undefined, "a shiny toggle overrides shinyCaught only");
nextDraft = toggleDraft(emptyDraft(), draftBaseline, "0004", "caught");
expect(nextDraft.caught["0004"] === true, "a missing normal Pokémon can be marked caught in the draft");
const scrubbedDraft = normalizeDraft({
  caught: { "0001": true, "9999": false, "0004": "yes" },
  shinyCaught: { "0004": true },
}, draftBaseline);
expect(!draftDirty(scrubbedDraft), "draft overrides that match the file, are unknown, or are not booleans are dropped");
const addedDraft = normalizeDraft({ caught: { "0004": true }, shinyCaught: { "0001": true } }, draftBaseline);
const projected = draftEntries.map((entry) => ({ ...entry }));
applyDraft(projected, draftBaseline, addedDraft);
expect(projected[0].caught === true && projected[0].shinyCaught === true && projected[1].caught === true && projected[1].shinyCaught === true, "the draft overlays the committed catches");
const merged = mergedCatchIds(draftEntries, draftBaseline, addedDraft);
expect(merged.caught.join() === "0001,0004" && merged.shinyCaught.join() === "0001,0004", "downloaded catches follow entry order");
const mergedFile = JSON.parse(serializeCatches(merged));
expect(mergedFile.caught.join() === "0001,0004" && Array.isArray(mergedFile.shinyCaught), "the download is a my-catches.json document");
const memoryStorage = {
  value: null,
  getItem() { return this.value; },
  setItem(_key, value) { this.value = value; },
  removeItem() { this.value = null; },
};
saveDraft(memoryStorage, addedDraft);
const storedDraft = loadDraft(memoryStorage, draftBaseline);
expect(storedDraft.caught["0004"] === true && storedDraft.shinyCaught["0001"] === true, "the draft round-trips through storage");
saveDraft(memoryStorage, emptyDraft());
expect(memoryStorage.value === null, "discarding removes the stored draft");
memoryStorage.value = "{";
expect(!draftDirty(loadDraft(memoryStorage, draftBaseline)), "a broken draft is ignored");
const viewEdit = editModeHtml({ editing: false, dirty: false, mode: "normal" });
expect(viewEdit.includes(">Edit<") && !viewEdit.includes("Download catches file") && !viewEdit.includes("Unsaved changes"), "view mode keeps the edit toggle and hides the draft bar");
const dirtyView = editModeHtml({ editing: false, dirty: true, mode: "normal" });
expect(dirtyView.includes("Unsaved changes") && dirtyView.includes("Download catches file") && dirtyView.includes("Discard changes") && dirtyView.includes(">Edit<"), "unsaved changes stay visible with download and discard");
const shinyEdit = editModeHtml({ editing: true, dirty: true, mode: "shiny" });
expect(shinyEdit.includes(">Done<") && shinyEdit.includes("Unsaved changes") && shinyEdit.includes("toggle shiny") && shinyEdit.includes("Download catches file") && shinyEdit.includes("Discard changes"), "edit mode toggles the current shiny or normal list");
const cleanEdit = editModeHtml({ editing: true, dirty: false, mode: "normal" });
expect(cleanEdit.includes("toggle caught") && cleanEdit.includes("disabled"), "discard stays disabled until the draft differs from the file");
expect(page.includes('id="edit-toggle"') && page.includes('id="edit-bar"'), "edit mode has its own controls");
expect(detailCss.includes(".edit-bar") && detailCss.includes(".is-editing"), "edit mode styles stay in the edit bar");

let missingSprites = 0;
let badSprites = 0;
for (const entry of dex.entries) {
  expect(SPRITE_ID_PATTERN.test(String(entry.spriteId)), `${entry.id} sprite id ${entry.spriteId} is not a HOME file stem`);
  const path = join(root, "assets/sprites", `${entry.spriteId}.png`);
  try {
    await access(path);
    const handle = await readFile(path);
    if (handle.length < 400 || handle[0] !== 0x89 || handle[1] !== 0x50) badSprites += 1;
  } catch {
    missingSprites += 1;
  }
}
expect(missingSprites === 0, `${missingSprites} HOME sprites are missing`);
expect(badSprites === 0, `${badSprites} sprite files are not PNGs`);

const shinyManifest = await readJson("data/shiny-sprites.json");
const shinyBySprite = shinyManifest.bySpriteId ?? {};
const spriteIds = [...new Set(dex.entries.map((entry) => String(entry.spriteId)))];
expect(spriteIds.every((id) => shinyBySprite[id]), "every sprite id needs a shiny sprite record");
expect(Object.keys(shinyBySprite).every((id) => spriteIds.includes(id)), "shiny sprite manifest has an unknown sprite id");

const shinyKinds = { dedicated: 0, species: 0, normal: 0 };
const checkedShinyFiles = new Set();
for (const spriteId of spriteIds) {
  const record = shinySpriteRecord(shinyManifest, spriteId);
  const stored = shinyBySprite[spriteId];
  expect(record.file === stored?.file && record.kind === stored?.kind, `shiny resolver drifted for ${spriteId}`);
  expect(record.kind === "dedicated" || record.kind === "species" || record.kind === "normal", `${spriteId} has kind ${record.kind}`);
  expect(typeof record.file === "string" && record.file.startsWith("assets/sprites/") && !record.file.includes(".."), `${spriteId} shiny path is not a local sprite`);
  if (record.kind === "dedicated") {
    expect(record.file === `assets/sprites/shiny/${spriteId}.png`, `${spriteId} dedicated shiny path drifted`);
  } else if (record.kind === "species") {
    expect(record.file === `assets/sprites/shiny/${record.speciesSpriteId}.png`, `${spriteId} species shiny path drifted`);
    expect(record.note, `${spriteId} species fallback is missing a note`);
    const species = shinyBySprite[record.speciesSpriteId];
    expect(species?.kind === "dedicated" && species.file === record.file, `${spriteId} species fallback does not point at a dedicated shiny file`);
  } else {
    expect(record.file === `assets/sprites/${spriteId}.png`, `${spriteId} normal shiny fallback path drifted`);
    expect(record.note, `${spriteId} normal fallback is missing a note`);
  }
  shinyKinds[record.kind] += 1;
  if (checkedShinyFiles.has(record.file)) continue;
  checkedShinyFiles.add(record.file);
  try {
    const handle = await readFile(join(root, record.file));
    expect(handle.length >= 400 && handle[0] === 0x89 && handle[1] === 0x50, `${record.file} is not a PNG`);
  } catch (error) {
    expect(false, error.code === "ENOENT" ? `missing shiny sprite file ${record.file}` : `${record.file} could not be read`);
  }
}

const listedFallbacks = (shinyManifest.fallbacks ?? []).map((item) => String(item.spriteId));
const computedFallbacks = spriteIds.filter((id) => shinyBySprite[id]?.kind !== "dedicated");
expect(listedFallbacks.length === computedFallbacks.length && listedFallbacks.every((id) => computedFallbacks.includes(id)), "shiny fallbacks list drifted from bySpriteId");
for (const item of shinyManifest.fallbacks ?? []) {
  const stored = shinyBySprite[String(item.spriteId)];
  expect(item.note && item.file === stored?.file && item.kind === stored?.kind, `fallback record drifted for ${item.spriteId}`);
  expect(Array.isArray(item.entries) && item.entries.length > 0, `fallback ${item.spriteId} lists no entries`);
  for (const id of item.entries ?? []) {
    const entry = byId.get(id);
    expect(entry && String(entry.spriteId) === String(item.spriteId), `fallback ${item.spriteId} lists ${id}`);
  }
}

const frlgFixture = buildFrlgAvailability({
  versions: [
    { id: "10", identifier: "firered" },
    { id: "11", identifier: "leafgreen" },
  ],
  versionGroups: [
    { id: "1", generation_id: "1" },
    { id: "3", generation_id: "2" },
    { id: "8", generation_id: "4" },
  ],
  evolutionTriggers: [
    { id: "1", identifier: "level-up" },
    { id: "2", identifier: "trade" },
    { id: "3", identifier: "use-item" },
  ],
  encounterMethods: [
    { id: "1", identifier: "walk" },
    { id: "18", identifier: "gift" },
    { id: "36", identifier: "npc-trade" },
    { id: "45", identifier: "colosseum-bonus-disc-jpn" },
  ],
  encounterSlots: [
    { id: "walk", encounter_method_id: "1" },
    { id: "gift", encounter_method_id: "18" },
    { id: "trade", encounter_method_id: "36" },
    { id: "disc", encounter_method_id: "45" },
  ],
  locations: [
    { id: "town", identifier: "pallet-town" },
    { id: "cave", identifier: "kanto-altering-cave" },
    { id: "island", identifier: "birth-island" },
    { id: "center", identifier: "kanto-pokecenter" },
  ],
  locationAreas: [
    { id: "town", location_id: "town" },
    { id: "cave", location_id: "cave" },
    { id: "island", location_id: "island" },
    { id: "center", location_id: "center" },
  ],
  pokemon: [
    ["1", "bulbasaur"],
    ["25", "pikachu"],
    ["37", "vulpix"],
    ["44", "gloom"],
    ["58", "growlithe"],
    ["82", "magneton"],
    ["124", "jynx"],
    ["133", "eevee"],
    ["179", "mareep"],
    ["201", "unown"],
    ["251", "celebi"],
    ["386", "deoxys-normal"],
  ].map(([id, identifier]) => ({ id, identifier, species_id: id })),
  species: [
    ["1", "1", ""],
    ["2", "1", "1"],
    ["25", "1", ""],
    ["37", "1", ""],
    ["44", "1", ""],
    ["58", "1", ""],
    ["82", "1", ""],
    ["124", "1", ""],
    ["133", "1", ""],
    ["134", "1", "133"],
    ["179", "2", ""],
    ["180", "2", "179"],
    ["182", "2", "44"],
    ["196", "2", "133"],
    ["201", "2", ""],
    ["251", "2", ""],
    ["386", "3", ""],
    ["462", "4", "82"],
  ].map(([id, generation, from]) => ({ id, identifier: id, generation_id: generation, evolves_from_species_id: from })),
  evolutions: [
    ["2", "1", "1", ""],
    ["134", "3", "1", ""],
    ["180", "1", "3", ""],
    ["182", "3", "3", ""],
    ["196", "1", "3", "day"],
    ["462", "1", "8", ""],
  ].map(([evolved, trigger, group, time]) => ({
    evolved_species_id: evolved,
    evolution_trigger_id: trigger,
    version_group_id: group,
    region_id: "",
    time_of_day: time,
    location_id: evolved === "462" ? "10" : "",
    known_move_id: "",
    known_move_type_id: "",
    trade_species_id: "",
    needs_overworld_rain: "",
    turn_upside_down: "",
  })),
  encounters: [
    ["10", "town", "gift", "1"],
    ["11", "town", "gift", "1"],
    ["10", "town", "gift", "25"],
    ["11", "town", "gift", "25"],
    ["11", "town", "walk", "37"],
    ["10", "town", "walk", "44"],
    ["10", "town", "walk", "58"],
    ["10", "town", "walk", "82"],
    ["11", "town", "walk", "82"],
    ["10", "town", "trade", "124"],
    ["11", "town", "trade", "124"],
    ["10", "town", "gift", "133"],
    ["11", "town", "gift", "133"],
    ["10", "cave", "walk", "179"],
    ["11", "cave", "walk", "179"],
    ["10", "town", "walk", "201"],
    ["11", "town", "walk", "201"],
    ["10", "center", "disc", "251"],
    ["10", "island", "walk", "386"],
  ].map(([version, area, slot, pokemonId]) => ({
    version_id: version,
    location_area_id: area,
    encounter_slot_id: slot,
    pokemon_id: pokemonId,
  })),
});

function fixtureGames(speciesId) {
  return [...(frlgFixture.get(speciesId) ?? [])].sort().join();
}
expect(fixtureGames(1) === "fr,lg" && fixtureGames(2) === "fr,lg", "FireRed and LeafGreen starters evolve in both versions");
expect(fixtureGames(58) === "fr" && fixtureGames(37) === "lg", "version exclusives stay on the version that encounters them");
expect(fixtureGames(182) === "fr", "Bellossom evolves where Gloom is obtainable");
expect(fixtureGames(134) === "fr,lg" && fixtureGames(124) === "fr,lg", "stones and in-game trades count");
expect(fixtureGames(196) === "", "Espeon is not evolved without a clock");
expect(fixtureGames(462) === "", "Magnezone is not a FireRed or LeafGreen evolution");
expect(fixtureGames(179) === "" && fixtureGames(180) === "", "Altering Cave events are not obtainable");
expect(fixtureGames(386) === "" && fixtureGames(251) === "", "event tickets and the bonus disc are not obtainable");
expect(fixtureGames(201) === "fr,lg", "Unown encounters apply to the species");

function emptyGameSources(frlg) {
  return {
    names: new Map(),
    lg: new Set(),
    swsh: new Set(),
    hisui: new Set(),
    sv: new Set(),
    bdsp: new Set(),
    swshSprites: new Map(),
    hisuiSprites: new Map(),
    svSprites: new Map(),
    exclusives: new Map(),
    regional: new Map(),
    za: new Map(),
    encounters: new Map(),
    defaultBySpecies: new Map(),
    frlg,
  };
}
const frlgSources = emptyGameSources(frlgFixture);
const assigned = (slot) => assignGames(slot, frlgSources).games.join();
expect(assigned({ nationalDex: 1, kind: "standard", speciesSlug: "bulbasaur" }) === "fr,lg", "assignGames adds FireRed and LeafGreen to a base form");
expect(assigned({ nationalDex: 37, kind: "standard", speciesSlug: "vulpix" }) === "lg", "assignGames keeps a LeafGreen exclusive");
expect(assigned({ nationalDex: 37, kind: "regional", region: "alola", speciesSlug: "vulpix", formSuffix: "-alola", formLabel: "Alolan Form" }) === "", "assignGames skips regional forms");
expect(assigned({ nationalDex: 25, kind: "gender", gender: "female", speciesSlug: "pikachu", formSuffix: "-female", formLabel: "Female" }) === "", "assignGames skips gender forms");
expect(assigned({ nationalDex: 201, kind: "variant", speciesSlug: "unown", formSuffix: "-em", formLabel: "!" }) === "fr,lg", "assignGames lists every Unown letter");
expect(!assignGames({ nationalDex: 25, kind: "variant", speciesSlug: "pikachu", formSuffix: "-alolan-cap", formLabel: "Alolan Cap" }, frlgSources).games.includes("fr"), "cap Pikachu is not a FireRed form");

const spritePage = [
  '<img src="/swordshield/pokemon/small/251.png">',
  '<img src="/pokedex-swsh/icon/251.png">',
  '<img src="/pokedex-swsh/icon/490.png">',
  '<img src="/pokedex-sm/icon/019-a.png">',
  '<img src="/pokedex-swsh/icon/144-g.png">',
].join("");
expect([...baseDexesFromSprites(spritePage)].sort((a, b) => a - b).join() === "251,490", "sprite dexes include icon paths and skip form suffixes");
const bdspAvailable = new Set([
  ...baseDexesFromSprites("/small/001.png /small/490.png"),
  ...baseDexesFromSprites("/small/151.png /small/251.png /small/385.png"),
]);
const bdspExcluded = new Set([
  ...baseDexesFromSprites("/pokedex-swsh/icon/251.png /pokedex-swsh/icon/386.png /pokedex-swsh/icon/489.png /pokedex-swsh/icon/490.png"),
  ...baseDexesFromSprites("/pokedex-swsh/icon/019-a.png"),
]);
for (const dex of bdspExcluded) bdspAvailable.delete(dex);
expect(!bdspAvailable.has(251) && !bdspAvailable.has(490) && bdspAvailable.has(1) && bdspAvailable.has(151) && bdspAvailable.has(385), "transfer icons leave the Brilliant Diamond set without dropping base species");

const mythicalSources = emptyGameSources(new Map());
mythicalSources.bdsp = new Set([151, 251, 385, 490]);
mythicalSources.lg = new Set([151]);
mythicalSources.hisui = new Set([489, 490, 491, 492, 493]);
mythicalSources.hisuiSprites = new Map([
  [489, new Set([""])],
  [490, new Set([""])],
  [491, new Set([""])],
  [492, new Set([""])],
  [493, new Set([""])],
]);
const mythicalGames = (slot) => assignGames(slot, mythicalSources);
expect(mythicalGames({ nationalDex: 251, kind: "standard", speciesSlug: "celebi" }).games.join() === "", "Celebi is not catchable from the Brilliant Diamond sprite list");
expect(mythicalGames({ nationalDex: 151, kind: "standard", speciesSlug: "mew" }).games.join() === "", "Mew's Poké Ball Plus and save-data methods are not catches");
expect(mythicalGames({ nationalDex: 385, kind: "standard", speciesSlug: "jirachi" }).games.join() === "", "Jirachi's save-data encounter is not a catch");
expect(mythicalGames({ nationalDex: 490, kind: "standard", speciesSlug: "manaphy" }).games.join() === "la", "Manaphy is the Hisui request, not the Brilliant Diamond event egg");
expect(mythicalGames({ nationalDex: 491, kind: "standard", speciesSlug: "darkrai" }).games.join() === "za", "Darkrai's Legends: Arceus encounter is a save-data bonus");
expect(mythicalGames({ nationalDex: 492, kind: "variant", speciesSlug: "shaymin", formLabel: "Sky Form" }).games.join() === "", "Shaymin forms do not inherit the save-data encounter");
expect(mythicalGames({ nationalDex: 647, kind: "standard", speciesSlug: "keldeo" }).games.join() === "sw,sh,za", "Keldeo is added from Crown Tundra even when the dex page omits it");
expect(mythicalGames({ nationalDex: 648, kind: "standard", speciesSlug: "meloetta" }).games.join() === "s,v,za", "Meloetta is added from the Coastal Biome");
expect(mythicalGames({ nationalDex: 801, kind: "variant", speciesSlug: "magearna", formLabel: "Original Color" }).games.join() === "", "the mythical rule does not put Original Color Magearna back");

if (live) {
  const url = await readDexdbUrl(root);
  expect(url, "DEXDB_URL is not set. Offline check used the committed snapshot. Set DEXDB_URL, or write the address in data/sources/dexdb.url, to compare it with the original box-order reference.");
  if (url) {
    const response = await fetch(url);
    expect(response.ok, `live dex database returned ${response.status}`);
    if (response.ok) {
      const body = await response.text();
      const liveSlots = flattenLayout(layoutFromDexData(loadDexData(body)));
      const same = liveSlots.length === expected.length && liveSlots.every((slot, index) => entryId(slot) === entryId(expected[index]) && slot.boxId === expected[index].boxId && slot.slot === expected[index].slot);
      expect(same, "live box-order reference differs from data/sources/dexdb.js — re-run node scripts/sync-data.mjs");
    }
  }
}

async function browserSources() {
  const files = [join(root, "index.html"), join(root, "css/app.css")];
  async function walk(dir) {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else if (entry.name.endsWith(".js")) files.push(path);
    }
  }
  await walk(join(root, "js"));
  return files;
}

// A leading slash would resolve from the host root, so a fork served at
// /<user>/<repo>/ would miss its sprites and data. CDN addresses stay absolute.
const rootAbsolutePath = /["'`]\/[A-Za-z0-9._]|url\(\s*\/(?!\/)/;
for (const path of await browserSources()) {
  const text = await readFile(path, "utf8");
  const line = text.split("\n").find((item) => rootAbsolutePath.test(item));
  expect(!line, `${relative(root, path)} uses a root-absolute path${line ? `: ${line.trim()}` : ""}`);
}

if (failures.length) {
  console.error(failures.join("\n"));
  process.exit(1);
}

const fallbacks = dex.entries.filter((entry) => entry.spriteNote).length;
console.log(`Catalog ok: ${dex.entries.length} Pokémon (${standard.length} standard, ${alt.length} alt), ${boxes.boxes.length} boxes, ${spaces.length} Box Spaces, ${fallbacks} sprite fallbacks, ${catches.caught.length} caught, ${catches.shinyCaught.length} shiny caught, shiny sprites ${shinyKinds.dedicated} dedicated / ${shinyKinds.species} species fallback / ${shinyKinds.normal} normal fallback${live ? ", live box order matches" : ""}.`);
