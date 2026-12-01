import { caughtIn } from "../model/catalog.js";
import { isShinyMode } from "../model/mode.js";

export function progressPhrase(total, mode = "normal") {
  return isShinyMode(mode)
    ? `of ${total} shiny Pokémon caught`
    : `of ${total} Pokémon caught`;
}

function progressLabel(mode) {
  return isShinyMode(mode) ? "Shiny Living Dex progress" : "Living Dex progress";
}

export function progressState(catalog, mode = "normal") {
  const total = catalog.entries.length;
  const caught = catalog.entries.filter((entry) => caughtIn(entry, mode)).length;
  const percent = total === 0 ? 0 : Math.round((caught / total) * 100);
  return {
    caught,
    total,
    percent,
    phrase: progressPhrase(total, mode),
    label: progressLabel(mode),
  };
}

export function renderProgress(countRoot, meterRoot, catalog, mode = "normal") {
  const state = progressState(catalog, mode);
  countRoot.innerHTML = `<span class="header-count"><strong>${state.caught}</strong> ${state.phrase}</span> <span class="header-percent">${state.percent}% caught</span>`;
  meterRoot.setAttribute("role", "progressbar");
  meterRoot.setAttribute("aria-valuenow", String(state.percent));
  meterRoot.setAttribute("aria-valuemin", "0");
  meterRoot.setAttribute("aria-valuemax", "100");
  meterRoot.setAttribute("aria-label", state.label);
  const fill = meterRoot.querySelector(".header-meter-fill");
  if (fill) fill.style.width = `${state.percent}%`;
}
