import { entriesInBox, loadCatalog } from "./model/catalog.js";
import { serializeCatches } from "./model/catches.js";
import { isShinyMode } from "./model/mode.js";
import { searchEntries } from "./model/search.js";
import { viewIdFor } from "./model/spaces.js";
import {
  applyDraft,
  baselineFromEntries,
  draftDirty,
  emptyDraft,
  loadDraft,
  mergedCatchIds,
  saveDraft,
  toggleDraft,
} from "./state/catch-draft.js";
import { loadPreferences, savePreferences } from "./state/store.js";
import { renderBox } from "./ui/box.js";
import { menuItemForKey, showMenuSpace } from "./ui/box-menu.js";
import { renderDetail } from "./ui/detail.js";
import { bindEditMode, downloadCatchesFile, renderEditMode } from "./ui/edit-mode.js";
import { renderProgress } from "./ui/progress.js";
import { renderSearchResults } from "./ui/search.js";

const $ = (selector) => document.querySelector(selector);

const desktopQuery = window.matchMedia("(min-width: 1200px)");
let catalog;
let state;
let baseline;
let draft = emptyDraft();

function isDesktop() {
  return desktopQuery.matches;
}

function selectedEntry() {
  return catalog.entries.find((entry) => entry.id === state.selectedId) ?? null;
}

function currentView() {
  return catalog.views.find((view) => view.id === state.viewId) ?? catalog.views[0];
}

function remember() {
  savePreferences({
    viewId: state.viewId,
    selectedId: state.selectedId,
  });
}

function applyBoxClass() {
  document.body.classList.toggle("is-shiny-mode", isShinyMode(currentView().variant));
}

function closeSearch() {
  state.query = "";
  state.results = [];
  state.activeIndex = 0;
  $("#search-input").value = "";
  renderSearchResults($("#search-results"), state);
}

function paintEdit() {
  renderEditMode({
    toggleRoot: $("#edit-toggle"),
    barRoot: $("#edit-bar"),
    editing: state.editing,
    dirty: draftDirty(draft),
    mode: currentView().variant,
  });
}

function paint({ scrollSlot = false } = {}) {
  const restoreAction = document.activeElement?.dataset?.action;
  const view = currentView();
  const box = view.box;
  const entries = entriesInBox(catalog.entries, view.boxId);
  applyBoxClass();
  paintEdit();
  renderProgress($("#progress-root"), $("#progress-meter"), catalog, view.variant);
  renderBox($("#box-root"), {
    box,
    entries,
    spaces: catalog.spaces,
    catalogEntries: catalog.entries,
    selectedId: state.selectedId,
    highlightId: state.highlightId,
    mode: view.variant,
    viewId: view.id,
  });

  const html = renderDetail(selectedEntry(), view.variant);
  $("#detail-desktop").innerHTML = html;
  $("#detail-offcanvas-body").innerHTML = html;
  const selected = selectedEntry();
  $("#detail-offcanvas-title").textContent = selected ? selected.title : "Pokémon";

  if (restoreAction === "prev" || restoreAction === "next") {
    $("#box-root").querySelector(`[data-action="${restoreAction}"]`)?.focus();
  }
  if (scrollSlot && state.highlightId) {
    const slot = document.querySelector(`[data-mon-id="${CSS.escape(state.highlightId)}"]`);
    slot?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  if (state.restoreSlotId) {
    document.querySelector(`[data-mon-id="${CSS.escape(state.restoreSlotId)}"]`)?.focus();
    state.restoreSlotId = null;
  }
  if (state.query.trim()) refreshSearch();
}

function goToView(viewId) {
  const view = catalog.views.find((item) => item.id === viewId);
  if (!view) return;
  const entries = entriesInBox(catalog.entries, view.boxId);
  const keepSelection = entries.some((entry) => entry.id === state.selectedId);
  state.viewId = view.id;
  state.highlightId = null;
  state.selectedId = keepSelection ? state.selectedId : (entries[0]?.id ?? null);
  remember();
  paint();
}

function stepBox(delta) {
  const ids = catalog.views.map((view) => view.id);
  const index = Math.max(0, ids.indexOf(state.viewId));
  goToView(ids[(index + delta + ids.length) % ids.length]);
}

function selectEntry(entry, { pulse = false } = {}) {
  state.selectedId = entry.id;
  state.viewId = viewIdFor(entry.boxId, currentView().variant);
  state.highlightId = pulse ? entry.id : state.highlightId;
  remember();
  closeSearch();
  paint({ scrollSlot: pulse });
  if (!isDesktop()) {
    window.bootstrap.Offcanvas.getOrCreateInstance($("#detail-offcanvas")).show();
  } else {
    window.bootstrap.Offcanvas.getInstance($("#detail-offcanvas"))?.hide();
  }
}

function searchState() {
  return { ...state, mode: currentView().variant };
}

function refreshSearch() {
  state.results = searchEntries(catalog.entries, state.query);
  if (state.activeIndex >= state.results.length) state.activeIndex = 0;
  renderSearchResults($("#search-results"), searchState());
}

function bind() {
  const input = $("#search-input");

  input.addEventListener("input", () => {
    state.query = input.value;
    state.activeIndex = 0;
    refreshSearch();
  });

  input.addEventListener("focus", () => {
    if (state.query.trim()) refreshSearch();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (state.results.length === 0) return;
      event.preventDefault();
      const delta = event.key === "ArrowDown" ? 1 : -1;
      state.activeIndex = (state.activeIndex + delta + state.results.length) % state.results.length;
      renderSearchResults($("#search-results"), searchState());
      return;
    }
    if (event.key === "Enter") {
      const entry = state.results[state.activeIndex] ?? state.results[0];
      if (!entry) return;
      event.preventDefault();
      selectEntry(entry, { pulse: true });
      return;
    }
    if (event.key === "Escape") {
      closeSearch();
      input.blur();
    }
  });

  $("#search-results").addEventListener("mousedown", (event) => {
    const button = event.target.closest("[data-result-id]");
    if (!button) return;
    event.preventDefault();
    const entry = catalog.entries.find((item) => item.id === button.dataset.resultId);
    if (entry) selectEntry(entry, { pulse: true });
  });

  document.addEventListener("click", (event) => {
    if (!$("#search-wrap").contains(event.target)) {
      $("#search-results").hidden = true;
      $("#search-input").setAttribute("aria-expanded", "false");
    }
  });

  $("#box-root").addEventListener("click", (event) => {
    if (event.target.closest("[data-action='prev']")) {
      stepBox(-1);
      return;
    }
    if (event.target.closest("[data-action='next']")) {
      stepBox(1);
      return;
    }
    const step = event.target.closest("[data-space-step]");
    if (step) {
      event.preventDefault();
      event.stopPropagation();
      const menu = step.closest(".box-menu-panel");
      showMenuSpace(menu, Number(menu?.dataset.space || 1) + Number(step.dataset.spaceStep));
      return;
    }
    const picked = event.target.closest("[data-box-id]");
    if (picked) {
      goToView(picked.dataset.boxId);
      return;
    }
    const slot = event.target.closest("[data-mon-id]");
    if (!slot) return;
    const entry = catalog.entries.find((item) => item.id === slot.dataset.monId);
    if (!entry) return;
    if (state.editing) {
      const field = isShinyMode(currentView().variant) ? "shinyCaught" : "caught";
      draft = toggleDraft(draft, baseline, entry.id, field);
      saveDraft(localStorage, draft);
      applyDraft(catalog.entries, baseline, draft);
      state.selectedId = entry.id;
      state.highlightId = null;
      state.restoreSlotId = entry.id;
      remember();
      paint();
      return;
    }
    selectEntry(entry, { pulse: true });
  });

  window.addEventListener("keydown", (event) => {
    const menu = event.target.closest?.(".box-menu-panel");
    if (!menu?.classList.contains("show")) return;
    const key = event.key;
    if (key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      const toggle = menu.parentElement?.querySelector("[data-bs-toggle='dropdown']");
      window.bootstrap.Dropdown.getOrCreateInstance(toggle).hide();
      toggle?.focus();
      return;
    }
    if (key === "Enter") {
      const current = event.target.closest(".box-menu-item");
      if (!current) return;
      event.preventDefault();
      event.stopPropagation();
      current.click();
      return;
    }
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) return;
    const current = event.target.closest(".box-menu-item");
    event.preventDefault();
    event.stopPropagation();
    if (!current) {
      if (key !== "ArrowDown") return;
      const page = menu.querySelector("[data-space-page]:not([hidden])");
      (page?.querySelector("[aria-current='true']") || page?.querySelector(".box-menu-item"))?.focus();
      return;
    }
    menuItemForKey(menu, current, key)?.focus();
  }, true);

  document.addEventListener("shown.bs.dropdown", (event) => {
    const menu = event.target.closest(".box-menu")?.querySelector(".box-menu-panel");
    if (!menu) return;
    const margin = 10;
    const rect = menu.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - margin) {
      menu.style.maxHeight = `${Math.max(180, rect.height - (rect.bottom - (window.innerHeight - margin)))}px`;
    }
    const current = menu.querySelector("[data-space-page]:not([hidden]) [aria-current='true']");
    current?.focus();
  });

  document.addEventListener("hidden.bs.dropdown", (event) => {
    const menu = event.target.closest(".box-menu")?.querySelector(".box-menu-panel");
    if (menu) menu.style.maxHeight = "";
  });

  document.addEventListener("keydown", (event) => {
    const typing = document.activeElement === input || document.activeElement?.tagName === "INPUT";
    if (event.key === "/" && !typing) {
      event.preventDefault();
      input.focus();
      return;
    }
    if (typing || event.altKey || event.metaKey || event.ctrlKey) return;
    const tag = document.activeElement?.tagName;
    if (tag === "BUTTON" || tag === "A" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (event.key === "ArrowLeft") stepBox(-1);
    if (event.key === "ArrowRight") stepBox(1);
  });

  desktopQuery.addEventListener("change", () => {
    if (isDesktop()) {
      window.bootstrap.Offcanvas.getInstance($("#detail-offcanvas"))?.hide();
    }
  });
}

function showError(message) {
  const error = $("#app-error");
  error.hidden = false;
  error.textContent = message;
}

function initialView(prefs) {
  const saved = catalog.entries.find((entry) => entry.id === prefs.selectedId);
  const requested = catalog.views.find((view) => view.id === prefs.viewId) ?? null;
  if (saved) {
    const variant = requested?.variant ?? "normal";
    return { viewId: viewIdFor(saved.boxId, variant), selectedId: saved.id };
  }
  if (requested) {
    return {
      viewId: requested.id,
      selectedId: entriesInBox(catalog.entries, requested.boxId)[0]?.id ?? null,
    };
  }
  const fallback = catalog.views[0];
  return {
    viewId: fallback.id,
    selectedId: entriesInBox(catalog.entries, fallback.boxId)[0]?.id ?? null,
  };
}

async function start() {
  try {
    catalog = await loadCatalog();
  } catch (error) {
    showError(error.message);
    return;
  }

  const prefs = loadPreferences();
  const view = initialView(prefs);
  state = {
    viewId: view.viewId,
    selectedId: view.selectedId,
    highlightId: null,
    restoreSlotId: null,
    editing: false,
    query: "",
    results: [],
    activeIndex: 0,
  };
  baseline = baselineFromEntries(catalog.entries);
  draft = loadDraft(localStorage, baseline);
  applyDraft(catalog.entries, baseline, draft);
  remember();

  bindEditMode([$("#edit-toggle"), $("#edit-bar")], (action) => {
    if (action === "toggle") {
      state.editing = !state.editing;
      paint();
      return;
    }
    if (action === "discard") {
      draft = emptyDraft();
      saveDraft(localStorage, draft);
      applyDraft(catalog.entries, baseline, draft);
      paint();
      return;
    }
    if (action === "download") {
      downloadCatchesFile("my-catches.json", serializeCatches(mergedCatchIds(catalog.entries, baseline, draft)));
    }
  });
  bind();
  paint();
}

start();
