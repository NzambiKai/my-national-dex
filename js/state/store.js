const STORAGE_KEY = "nld.preferences";

// UI state stays in localStorage so the address bar can stay on the site URL.
// Fields: boxId, selectedId, mode ("normal" | "shiny").
// Older saves may still contain filter, gameId, and boxView. Those keys are ignored.
const IGNORED_KEYS = ["filter", "gameId", "boxView"];

export function scrubPreferences(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const next = { ...value };
  for (const key of IGNORED_KEYS) delete next[key];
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
