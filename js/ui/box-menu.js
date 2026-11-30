import { BOX_METER_STATE, boxMeter } from "../model/catalog.js";
import { boxTitle } from "../model/spaces.js";
import { escapeHtml } from "./html.js";

export const BOX_ICONS = {
  [BOX_METER_STATE.notStarted]: "assets/icons/boxes/not-started.svg",
  [BOX_METER_STATE.inProgress]: "assets/icons/boxes/in-progress.svg",
  [BOX_METER_STATE.complete]: "assets/icons/boxes/complete.svg",
};

function fillPercent(ratio) {
  return Math.round(ratio * 1000) / 10;
}

function accessibleLabel(name, meter) {
  if (!meter.total) return `${name}, nothing catalogued yet`;
  return `${name}, ${meter.caught} of ${meter.total} caught`;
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
    <button type="button" class="dropdown-item box-menu-item${current ? " is-current" : ""}" data-box-id="${escapeHtml(box.id)}" aria-current="${current ? "true" : "false"}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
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
      ${items}
    </div>
  `;
}

function spaceMarkup(space, entries, currentBoxId, mode) {
  const spaceId = `box-space-${space.number}`;
  const standard = space.boxes.filter((box) => box.group === "standard");
  const alt = space.boxes.filter((box) => box.group !== "standard");
  const sections = [
    standard.length ? sectionMarkup(`${spaceId}-standard`, "Standard", standard, entries, currentBoxId, mode) : "",
    alt.length ? sectionMarkup(`${spaceId}-alt`, "Alt Forms", alt, entries, currentBoxId, mode) : "",
  ].join("");
  return `
    <div class="box-menu-group" role="group" aria-labelledby="${spaceId}">
      <p id="${spaceId}" class="box-menu-space">Box Space ${space.number}</p>
      ${sections}
    </div>
  `;
}

export function boxMenuHtml({ spaces, entries, currentBoxId, mode = "normal" }) {
  const current = (spaces ?? []).flatMap((space) => space.boxes).find((box) => box.id === currentBoxId);
  const name = boxTitle(current, mode);
  const groups = (spaces ?? []).map((space) => spaceMarkup(space, entries, currentBoxId, mode)).join("");
  return `
    <div class="dropdown box-menu">
      <h2 class="visually-hidden">${escapeHtml(name)}</h2>
      <button type="button" class="box-menu-toggle dropdown-toggle" id="box-menu-toggle" data-bs-toggle="dropdown" data-bs-auto-close="true" aria-expanded="false" aria-controls="box-menu" aria-label="${escapeHtml(`${name}, choose a box`)}">
        <span class="box-title">${escapeHtml(name)}</span>
      </button>
      <div class="dropdown-menu box-menu-panel" id="box-menu" aria-labelledby="box-menu-toggle">
        ${groups}
      </div>
    </div>
  `;
}
