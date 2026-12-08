/**
 * Draft overlay for data/my-catches.json.
 *
 * The committed file stays put. This module stores only the ids whose caught
 * or shinyCaught flag differs from that file. localStorage holds the draft.
 * View mode and edit mode both read the merged result; discarding restores
 * the file.
 */

const STORAGE_KEY = "nld.catch-draft";

export function emptyDraft() {
  return { caught: {}, shinyCaught: {} };
}

function copyDraft(draft) {
  return {
    caught: { ...draft.caught },
    shinyCaught: { ...draft.shinyCaught },
  };
}

export function baselineFromEntries(entries) {
  return new Map(entries.map((entry) => [entry.id, {
    caught: entry.caught === true,
    shinyCaught: entry.shinyCaught === true,
  }]));
}

export function draftDirty(draft) {
  return Object.keys(draft?.caught ?? {}).length > 0 || Object.keys(draft?.shinyCaught ?? {}).length > 0;
}

function fieldOf(draft, field) {
  return draft?.[field] && typeof draft[field] === "object" && !Array.isArray(draft[field])
    ? draft[field]
    : {};
}

export function normalizeDraft(value, baseline) {
  const next = emptyDraft();
  if (!value || typeof value !== "object" || Array.isArray(value)) return next;
  for (const field of ["caught", "shinyCaught"]) {
    for (const [id, flag] of Object.entries(fieldOf(value, field))) {
      if (typeof flag !== "boolean") continue;
      const base = baseline.get(id);
      if (!base || flag === base[field]) continue;
      next[field][id] = flag;
    }
  }
  return next;
}

export function effectiveFlag(baseline, draft, id, field) {
  if (Object.prototype.hasOwnProperty.call(fieldOf(draft, field), id)) return draft[field][id] === true;
  return baseline.get(id)?.[field] === true;
}

export function applyDraft(entries, baseline, draft) {
  for (const entry of entries) {
    entry.caught = effectiveFlag(baseline, draft, entry.id, "caught");
    entry.shinyCaught = effectiveFlag(baseline, draft, entry.id, "shinyCaught");
  }
}

export function toggleDraft(draft, baseline, id, field) {
  const next = copyDraft(draft);
  if (!baseline.has(id)) return next;
  const flipped = !effectiveFlag(baseline, draft, id, field);
  if (flipped === baseline.get(id)[field]) delete next[field][id];
  else next[field][id] = flipped;
  return next;
}

export function mergedCatchIds(entries, baseline, draft) {
  const caught = [];
  const shinyCaught = [];
  for (const entry of entries) {
    if (effectiveFlag(baseline, draft, entry.id, "caught")) caught.push(entry.id);
    if (effectiveFlag(baseline, draft, entry.id, "shinyCaught")) shinyCaught.push(entry.id);
  }
  return { caught, shinyCaught };
}

export function loadDraft(storage, baseline) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyDraft();
    return normalizeDraft(JSON.parse(raw), baseline);
  } catch {
    return emptyDraft();
  }
}

export function saveDraft(storage, draft) {
  if (!draftDirty(draft)) {
    storage.removeItem(STORAGE_KEY);
    return;
  }
  storage.setItem(STORAGE_KEY, JSON.stringify({
    caught: draft.caught,
    shinyCaught: draft.shinyCaught,
  }));
}
