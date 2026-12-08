/**
 * Personal Living Dex catches.
 *
 * data/my-catches.json is the only file that records what this copy has caught.
 * The catalog (data/dex.json, data/boxes.json, data/games.json, sprites) is shared
 * and is not edited to mark a catch.
 *
 * Shape:
 * {
 *   "instructions": string,          // optional notes for people editing by hand
 *   "caught": ["0001", "0037-alola"], // normal Living Dex, entry ids from data/dex.json
 *   "shinyCaught": ["0004"]          // shiny Living Dex, same ids, in data/dex.json order
 * }
 *
 * An id is caught only when it is listed. Remove it to mark that Pokémon missing.
 */

export const CATCHES_FILE = "data/my-catches.json";

export const CATCHES_INSTRUCTIONS = "Personal catches for this Living Dex. Ids are entry ids from data/dex.json, such as \"0001\" for Bulbasaur or \"0037-alola\" for Alolan Vulpix. \"caught\" is the normal Living Dex. \"shinyCaught\" is the shiny Living Dex and stays in data/dex.json order (box, then slot). Add an id when that Pokémon is caught. Remove an id to mark it missing. Every id that is not listed is missing.";

const CATCHES_KEYS = new Set(["instructions", "caught", "shinyCaught"]);

export function emptyCatches() {
  return {
    instructions: CATCHES_INSTRUCTIONS,
    caught: [],
    shinyCaught: [],
  };
}

function idList(value, name) {
  if (!Array.isArray(value)) {
    throw new Error(`Catches file "${name}" must be an array of entry ids.`);
  }
  const seen = new Set();
  const ids = [];
  for (const id of value) {
    if (typeof id !== "string" || id.trim() === "" || id !== id.trim()) {
      throw new Error(`Catches file "${name}" must list non-empty entry ids.`);
    }
    if (seen.has(id)) {
      throw new Error(`Catches file "${name}" lists ${id} more than once.`);
    }
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export function parseCatches(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Catches file must be a JSON object with caught and shinyCaught arrays.");
  }
  for (const key of Object.keys(value)) {
    if (!CATCHES_KEYS.has(key)) {
      throw new Error(`Catches file has unknown key "${key}". Use instructions, caught, and shinyCaught.`);
    }
  }
  if ("instructions" in value && typeof value.instructions !== "string") {
    throw new Error("Catches file instructions must be a string.");
  }
  const instructions = typeof value.instructions === "string" && value.instructions.trim()
    ? value.instructions
    : CATCHES_INSTRUCTIONS;
  return {
    instructions,
    caught: idList(value.caught, "caught"),
    shinyCaught: idList(value.shinyCaught, "shinyCaught"),
  };
}

export function serializeCatches({ caught, shinyCaught }) {
  const parsed = parseCatches({
    instructions: CATCHES_INSTRUCTIONS,
    caught,
    shinyCaught,
  });
  return `${JSON.stringify({
    instructions: CATCHES_INSTRUCTIONS,
    caught: parsed.caught,
    shinyCaught: parsed.shinyCaught,
  }, null, 2)}\n`;
}

/**
 * Read a catches export. This is optional: the site never calls it.
 * Accepted shapes:
 *   { caught: string[], shinyCaught?: string[] }
 *   { entries: [{ id: string, caught?: boolean, shinyCaught?: boolean }] }
 */
export function catchesFromExport(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Catch export must be a JSON object.");
  }
  if (Array.isArray(value.caught) || Array.isArray(value.shinyCaught)) {
    return parseCatches({
      caught: Array.isArray(value.caught) ? value.caught : [],
      shinyCaught: Array.isArray(value.shinyCaught) ? value.shinyCaught : [],
    });
  }
  if (!Array.isArray(value.entries)) {
    throw new Error("Catch export needs caught and shinyCaught arrays, or an entries list.");
  }
  const caught = [];
  const shinyCaught = [];
  for (const entry of value.entries) {
    if (!entry || typeof entry.id !== "string" || entry.id.trim() === "") {
      throw new Error("Catch export entries need an id string.");
    }
    if (entry.caught === true) caught.push(entry.id);
    if (entry.shinyCaught === true) shinyCaught.push(entry.id);
  }
  return parseCatches({ caught, shinyCaught });
}

export function orderIds(ids, entries) {
  const index = new Map(entries.map((entry, position) => [entry.id, position]));
  return [...ids].sort((left, right) => {
    const leftAt = index.get(left);
    const rightAt = index.get(right);
    if (leftAt === undefined || rightAt === undefined) return 0;
    return leftAt - rightAt;
  });
}
