import { BOX_METER_STATE, boxMeter } from "../model/catalog.js";
import { boxTitle, spaceIndexForBox } from "../model/spaces.js";
import { escapeHtml } from "./html.js";

export const BOX_ICONS = {
  [BOX_METER_STATE.notStarted]: "assets/icons/boxes/not-started.svg",
  [BOX_METER_STATE.inProgress]: "assets/icons/boxes/in-progress.svg",
  [BOX_METER_STATE.complete]: "assets/icons/boxes/complete.svg",
};

export const MENU_COLUMNS = 6;

function fillPercent(ratio) {
  return Math.round(ratio * 1000) / 10;
}

function accessibleLabel(name, meter) {
  if (!meter.total) return `${name}, nothing catalogued yet`;
  return `${name}, ${meter.caught} of ${meter.total} caught`;
}

function chevron(direction) {
  const points = direction === "left" ? "14 5 7 12 14 19" : "10 5 17 12 10 19";
  return `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"></polyline></svg>`;
}

export function boxIconHtml(meter) {
  const fill = fillPercent(meter.ratio);
  const tone = fill <= 0 ? " is-empty" : fill >= 100 ? " is-full" : "";
  const icon = BOX_ICONS[meter.state];
  return `
    <span class="box-icon${tone}" style="--fill: ${fill}%" aria-hidden="true">
      <img class="box-icon-muted" src="${icon}" alt="" width="70" height="70" draggable="false" decoding="async">
      <img class="box-icon-fill" src="${icon}" alt="" width="70" height="70" draggable="false" decoding="async">
    </span>
  `;
}

function menuItem(box, entries, currentBoxId, mode) {
  const meter = boxMeter(entries, box.id, mode);
  const name = boxTitle(box, mode);
  const label = accessibleLabel(name, meter);
  const current = box.id === currentBoxId;
  return `
    <button type="button" class="box-menu-item${current ? " is-current" : ""}" data-box-id="${escapeHtml(box.id)}" aria-current="${current ? "true" : "false"}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      ${boxIconHtml(meter)}
      <span class="box-menu-name">${escapeHtml(name)}</span>
    </button>
  `;
}

function sectionMarkup(id, label, boxes, entries, currentBoxId, mode) {
  const items = boxes.map((box) => menuItem(box, entries, currentBoxId, mode)).join("");
  return `
    <div class="box-menu-section" role="group" aria-labelledby="${id}">
      <p id="${id}" class="box-menu-label">${escapeHtml(label)}</p>
      <div class="box-menu-grid">${items}</div>
    </div>
  `;
}

function pageMarkup(space, entries, currentBoxId, mode, active) {
  const spaceId = `box-space-${space.number}`;
  const standard = space.boxes.filter((box) => box.group === "standard");
  const alt = space.boxes.filter((box) => box.group !== "standard");
  const sections = [
    standard.length ? sectionMarkup(`${spaceId}-standard`, "Standard", standard, entries, currentBoxId, mode) : "",
    alt.length ? sectionMarkup(`${spaceId}-alt`, "Alt Forms", alt, entries, currentBoxId, mode) : "",
  ].join("");
  return `
    <div class="box-menu-page" data-space-page="${space.number}" role="group" aria-labelledby="box-menu-space-label" ${active ? "" : "hidden"}>
      ${sections}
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

// Arrow keys walk the visible Box Space in reading order. Each labelled
// group is its own 6-column grid, so a short row hands off to the next group.
export function nextGridPosition(lengths, position, key, columns = MENU_COLUMNS) {
  const group = position?.group ?? 0;
  const offset = position?.offset ?? 0;
  const len = lengths[group] ?? 0;
  if (!len) return { group: 0, offset: 0 };
  const col = offset % columns;
  const row = Math.floor(offset / columns);
  const rows = Math.ceil(len / columns);
  const stay = { group, offset };

  if (key === "ArrowRight") {
    if (offset + 1 < len) return { group, offset: offset + 1 };
    if (group + 1 < lengths.length) return { group: group + 1, offset: 0 };
    return stay;
  }
  if (key === "ArrowLeft") {
    if (offset > 0) return { group, offset: offset - 1 };
    if (group > 0) return { group: group - 1, offset: lengths[group - 1] - 1 };
    return stay;
  }
  if (key === "ArrowDown") {
    const below = offset + columns;
    if (below < len) return { group, offset: below };
    if (row < rows - 1) return { group, offset: len - 1 };
    if (group + 1 < lengths.length) return { group: group + 1, offset: Math.min(col, lengths[group + 1] - 1) };
    return stay;
  }
  if (key === "ArrowUp") {
    if (row > 0) return { group, offset: offset - columns };
    if (group > 0) {
      const prevLen = lengths[group - 1];
      const lastRowStart = Math.floor((prevLen - 1) / columns) * columns;
      return { group: group - 1, offset: Math.min(lastRowStart + col, prevLen - 1) };
    }
    return stay;
  }
  return stay;
}

export function menuItemForKey(menu, current, key) {
  const page = menu?.querySelector("[data-space-page]:not([hidden])");
  if (!page) return null;
  const groups = [...page.querySelectorAll(".box-menu-section")].map((section) => [...section.querySelectorAll(".box-menu-item")]);
  const lengths = groups.map((group) => group.length).filter((length) => length > 0);
  const filled = groups.filter((group) => group.length);
  if (!filled.length) return null;
  let group = 0;
  let offset = -1;
  for (let index = 0; index < filled.length; index += 1) {
    const found = filled[index].indexOf(current);
    if (found >= 0) {
      group = index;
      offset = found;
      break;
    }
  }
  if (offset < 0) return filled[0][0];
  const next = nextGridPosition(lengths, { group, offset }, key);
  return filled[next.group]?.[next.offset] ?? current;
}

export function boxMenuHtml({ spaces, entries, currentBoxId, mode = "normal" }) {
  const list = spaces ?? [];
  const current = list.flatMap((space) => space.boxes).find((box) => box.id === currentBoxId);
  const name = boxTitle(current, mode);
  const activeNumber = (list[spaceIndexForBox(list, currentBoxId)]?.number) ?? 1;
  const lastNumber = list.at(-1)?.number ?? 1;
  const pages = list.map((space) => pageMarkup(space, entries, currentBoxId, mode, space.number === activeNumber)).join("");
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
