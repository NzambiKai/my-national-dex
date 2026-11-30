/**
 * List form-named Pokémon HOME files in PokeAPI/sprites.
 *
 * The git trees API is the directory listing. Numbered files
 * (<pokemon id>.png) and the female/ folders are not form names.
 * Form files sit next to them as <national dex>-<form slug>.png,
 * with the same stems under shiny/.
 */

import { SPRITE_ID_PATTERN } from "./sprites.mjs";

const TREE_API = "https://api.github.com/repos/PokeAPI/sprites/git/trees";

async function fetchTree(sha, { recursive = false } = {}) {
  const url = `${TREE_API}/${sha}${recursive ? "?recursive=1" : ""}`;
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          accept: "application/vnd.github+json",
          "user-agent": "my-national-dex-sync",
        },
      });
      if (!response.ok) throw new Error(`${response.status}`);
      return await response.json();
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    }
  }
  throw lastError;
}

function childSha(tree, name) {
  const entry = tree.tree.find((item) => item.path === name && item.type === "tree");
  if (!entry) throw new Error(`PokeAPI/sprites tree is missing ${name}`);
  return entry.sha;
}

function addFormStem(set, stem, path) {
  if (/^\d+$/.test(stem)) return;
  if (!SPRITE_ID_PATTERN.test(stem)) throw new Error(`Unexpected HOME sprite name ${path}`);
  set.add(stem);
}

export async function loadHomeFormFiles() {
  const root = await fetchTree("master");
  const sprites = await fetchTree(childSha(root, "sprites"));
  const pokemon = await fetchTree(childSha(sprites, "pokemon"));
  const other = await fetchTree(childSha(pokemon, "other"));
  const home = await fetchTree(childSha(other, "home"), { recursive: true });
  if (home.truncated) throw new Error("PokeAPI/sprites HOME tree was truncated");

  const formFiles = new Set();
  const shinyFormFiles = new Set();
  for (const item of home.tree) {
    if (item.type !== "blob" || !item.path.endsWith(".png")) continue;
    const slash = item.path.lastIndexOf("/");
    const dir = slash === -1 ? "" : item.path.slice(0, slash);
    const stem = item.path.slice(slash + 1, -4);
    if (dir === "") addFormStem(formFiles, stem, item.path);
    else if (dir === "shiny") addFormStem(shinyFormFiles, stem, item.path);
  }
  return { formFiles, shinyFormFiles };
}
