#!/usr/bin/env node
/**
 * Replace data/my-catches.json with an empty Living Dex.
 *
 * Use this after forking, before you record your own catches.
 * It does not change the catalog, boxes, games, or sprites.
 *
 *   node scripts/reset-catches.mjs
 */

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATCHES_FILE, emptyCatches, serializeCatches } from "../js/model/catches.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const doc = emptyCatches();
await writeFile(join(root, CATCHES_FILE), serializeCatches(doc));
console.log(`Reset ${CATCHES_FILE} to an empty Living Dex.`);
