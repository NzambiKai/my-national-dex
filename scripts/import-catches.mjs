#!/usr/bin/env node
/**
 * Optional. Write data/my-catches.json from a catches export.
 *
 * The site and the catalog build do not run this. Use it when you already
 * have a JSON export of caught entry ids. Accepted shapes:
 *
 *   { "caught": ["0001"], "shinyCaught": ["0004"] }
 *   { "entries": [{ "id": "0001", "caught": true, "shinyCaught": false }] }
 *
 * Ids must exist in data/dex.json. Both lists are written in dex order.
 *
 *   node scripts/import-catches.mjs path/to/export.json
 */

import { readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { CATCHES_FILE, catchesFromExport, orderIds, serializeCatches } from "../js/model/catches.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = process.argv[2];

if (!sourcePath || sourcePath.startsWith("-")) {
  console.error("Usage: node scripts/import-catches.mjs <export.json>");
  console.error("Optional. Writes data/my-catches.json. The site reads that file directly and does not need this command.");
  process.exit(1);
}

const exported = catchesFromExport(JSON.parse(await readFile(resolve(sourcePath), "utf8")));
const dex = JSON.parse(await readFile(join(root, "data/dex.json"), "utf8"));
const known = new Set(dex.entries.map((entry) => entry.id));
const unknown = [...new Set([...exported.caught, ...exported.shinyCaught].filter((id) => !known.has(id)))];
if (unknown.length) {
  console.error(`Unknown entry ids: ${unknown.join(", ")}`);
  process.exit(1);
}

const caught = orderIds(exported.caught, dex.entries);
const shinyCaught = orderIds(exported.shinyCaught, dex.entries);
await writeFile(join(root, CATCHES_FILE), serializeCatches({ caught, shinyCaught }));
console.log(`Wrote ${CATCHES_FILE}: ${caught.length} caught, ${shinyCaught.length} shiny.`);
