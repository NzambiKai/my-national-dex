import { NORMAL_MODE, SHINY_MODE, normalizeMode } from "../model/mode.js";
import { viewIdFor } from "../model/spaces.js";

const STORAGE_KEY = "nld.preferences";

// UI state stays in localStorage so the address bar can stay on the site URL.
// Fields: viewId, selectedId, progressMode ("normal" | "shiny").
// viewId is the place in the combined box sequence. A shiny box is "shiny:"
// plus the physical box id. progressMode only chooses the header totals.
// Older saves stored boxId and mode. mode browsed shiny boxes and shiny totals
// together, so it is copied once into viewId and progressMode, then dropped.
// Older saves may also contain filter, gameId, and boxView. Those are ignored.
const IGNORED_KEYS = ["filter", "gameId", "boxView", "mode", "boxId"];

function legacyMode(value) {
  return value === SHINY_MODE || value === NORMAL_MODE ? value : null;
}

export function scrubPreferences(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next = { ...value };
  const mode = legacyMode(next.mode);
  if (next.progressMode == null && mode) next.progressMode = mode;
  if (typeof next.viewId !== "string" && typeof next.boxId === "string") {
    next.viewId = viewIdFor(next.boxId, mode === SHINY_MODE ? SHINY_MODE : NORMAL_MODE);
  }
  for (const key of IGNORED_KEYS) delete next[key];
  if (next.progressMode != null) next.progressMode = normalizeMode(next.progressMode);
  return next;
}

export function loadPreferences() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return scrubPreferences(JSON.parse(raw));
  } catch {
    return {};
  }
}

export function savePreferences(partial) {
  const next = scrubPreferences({ ...loadPreferences(), ...partial });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}
