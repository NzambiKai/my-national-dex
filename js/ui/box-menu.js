import { BOX_METER_STATE, boxMeter } from "../model/catalog.js";
import { boxTitle, spaceIndexForView } from "../model/spaces.js";
import { escapeHtml } from "./html.js";

export const BOX_ICONS = {
  [BOX_METER_STATE.notStarted]: "assets/icons/boxes/not-started.svg",
  [BOX_METER_STATE.inProgress]: "assets/icons/boxes/in-progress.svg",
  [BOX_METER_STATE.complete]: "assets/icons/boxes/complete.svg",
};

export const MENU_COLUMNS = 6;

function accessibleLabel(name, meter) {
  if (!meter.total) return `${name}, nothing catalogued yet`;
  return `${name}, ${meter.caught} of ${meter.total} caught`;
}

function chevron(direction) {
  const points = direction === "left" ? "14 5 7 12 14 19" : "10 5 17 12 10 19";
  return `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></polyline></svg>`;
}

export function boxIconHtml(meter) {
  const icon = BOX_ICONS[meter.state];
  return `
    <span class="box-icon" aria-hidden="true">
      <img src="${icon}" alt="" width="70" height="70" draggable="false" decoding="async">
    </span>
  `;
}

function menuItem(view, entries, currentViewId) {
  const meter = boxMeter(entries, view.boxId, view.variant);
  const name = boxTitle(view.box, view.variant);
  const label = accessibleLabel(name, meter);
  const current = view.id === currentViewId;
  return `
    <button type="button" class="box-menu-item${current ? " is-current" : ""}" data-box-id="${escapeHtml(view.id)}" aria-current="${current ? "true" : "false"}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      ${boxIconHtml(meter)}
      <span class="box-menu-name">${escapeHtml(name)}</span>
    </button>
  `;
}

function pageMarkup(space, entries, currentViewId, active) {
  const items = space.views.map((view) => menuItem(view, entries, currentViewId)).join("");
  return `
    <div class="box-menu-page" data-space-page="${space.number}" role="group" aria-labelledby="box-menu-space-label" ${active ? "" : "hidden"}>
      <div class="box-menu-grid">${items}</div>
    </div>
  `;
}

export function showMenuSpace(menu, spaceNumber) {
  if (!menu) return 1;
  const pages = [...menu.querySelectorAll("[data-space-page]")];
  const numbers = pages.map((page) => Number(page.dataset.spacePage));
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const next = Math.min(max, Math.max(min, spaceNumber));
  for (const page of pages) page.hidden = Number(page.dataset.spacePage) !== next;
  menu.dataset.space = String(next);
  const label = menu.querySelector(".box-menu-space");
  if (label) label.textContent = `Box Space ${next}`;
  const prev = menu.querySelector("[data-space-step='-1']");
  const nextButton = menu.querySelector("[data-space-step='1']");
  if (prev) prev.disabled = next <= min;
  if (nextButton) nextButton.disabled = next >= max;
  return next;
}

// Arrow keys walk the visible Box Space in reading order, one 6-column grid.
export function nextGridOffset(length, offset, key, columns = MENU_COLUMNS) {
  if (!length) return 0;
  const index = Number.isInteger(offset) ? offset : 0;
  const clamped = Math.min(Math.max(index, 0), length - 1);
  const row = Math.floor(clamped / columns);
  const rows = Math.ceil(length / columns);

  if (key === "ArrowRight") return Math.min(clamped + 1, length - 1);
  if (key === "ArrowLeft") return Math.max(clamped - 1, 0);
  if (key === "ArrowDown") {
    const below = clamped + columns;
    if (below < length) return below;
    if (row < rows - 1) return length - 1;
    return clamped;
  }
  if (key === "ArrowUp") {
    if (row > 0) return clamped - columns;
    return clamped;
  }
  return clamped;
}

export function menuItemForKey(menu, current, key) {
  const page = menu?.querySelector("[data-space-page]:not([hidden])");
  if (!page) return null;
  const items = [...page.querySelectorAll(".box-menu-item")];
  if (!items.length) return null;
  const offset = items.indexOf(current);
  if (offset < 0) return items[0];
  return items[nextGridOffset(items.length, offset, key)] ?? current;
}

export function boxMenuHtml({ spaces, entries, currentViewId }) {
  const list = spaces ?? [];
  const views = list.flatMap((space) => space.views ?? []);
  const current = views.find((view) => view.id === currentViewId);
  const name = current ? boxTitle(current.box, current.variant) : "";
  const activeNumber = (list[spaceIndexForView(list, currentViewId)]?.number) ?? 1;
  const lastNumber = list.at(-1)?.number ?? 1;
  const pages = list.map((space) => pageMarkup(space, entries, currentViewId, space.number === activeNumber)).join("");
  return `
    <div class="dropdown box-menu">
      <h2 class="visually-hidden">${escapeHtml(name)}</h2>
      <button type="button" class="box-menu-toggle dropdown-toggle" id="box-menu-toggle" data-bs-toggle="dropdown" data-bs-auto-close="outside" aria-expanded="false" aria-controls="box-menu" aria-label="${escapeHtml(`${name}, choose a box`)}">
        <span class="box-title">${escapeHtml(name)}</span>
      </button>
      <div class="dropdown-menu box-menu-panel" id="box-menu" data-space="${activeNumber}" aria-labelledby="box-menu-toggle">
        <div class="box-menu-bar">
          <button type="button" class="box-menu-step" data-space-step="-1" aria-label="Previous Box Space" ${activeNumber <= 1 ? "disabled" : ""}>${chevron("left")}</button>
          <p class="box-menu-space" id="box-menu-space-label">Box Space ${activeNumber}</p>
          <button type="button" class="box-menu-step" data-space-step="1" aria-label="Next Box Space" ${activeNumber >= lastNumber ? "disabled" : ""}>${chevron("right")}</button>
        </div>
        ${pages}
      </div>
    </div>
  `;
}
