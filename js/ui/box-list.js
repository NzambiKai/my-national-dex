import { BOX_METER_STATE, boxMeter } from "../model/catalog.js";
import { isShinyMode } from "../model/mode.js";
import { boxListName, spaceLabel } from "../model/spaces.js";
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

export function boxViewSwitchHtml(boxView) {
  const list = boxView === "list";
  return `
    <div class="box-card-tools">
      <div class="box-view-toggle" role="group" aria-label="Box display">
        <button type="button" class="box-view-btn${list ? "" : " is-active"}" data-box-view="box" aria-pressed="${list ? "false" : "true"}">Box</button>
        <button type="button" class="box-view-btn${list ? " is-active" : ""}" data-box-view="list" aria-pressed="${list ? "true" : "false"}">Box List</button>
      </div>
    </div>
  `;
}

function listItem(box, entries, currentBoxId, mode) {
  const meter = boxMeter(entries, box.id, mode);
  const name = boxListName(box, mode);
  const label = accessibleLabel(name, meter);
  const current = box.id === currentBoxId;
  const fill = fillPercent(meter.ratio);
  const tone = fill <= 0 ? " is-empty" : fill >= 100 ? " is-full" : "";
  const icon = BOX_ICONS[meter.state];
  return `
    <button type="button" class="box-list-item${current ? " is-current" : ""}" data-box-id="${escapeHtml(box.id)}" data-box-state="${meter.state}" aria-current="${current ? "true" : "false"}" aria-label="${escapeHtml(label)}" title="${escapeHtml(label)}">
      <span class="box-list-art${tone}" style="--fill: ${fill}%" aria-hidden="true">
        <img class="box-list-art-muted" src="${icon}" alt="" width="70" height="70" draggable="false" decoding="async">
        <img class="box-list-art-fill" src="${icon}" alt="" width="70" height="70" draggable="false" decoding="async">
      </span>
      <span class="box-list-name">${escapeHtml(name)}</span>
    </button>
  `;
}

function listCells(boxes, entries, currentBoxId, mode) {
  const shiny = isShinyMode(mode);
  let html = "";
  boxes.forEach((box, index) => {
    const previous = boxes[index - 1];
    if (box.group !== "standard" && (!previous || previous.group === "standard")) {
      const section = shiny ? "S Alt Forms" : "Alt Forms";
      html += `<p class="box-list-section">${section}</p>`;
    }
    html += listItem(box, entries, currentBoxId, mode);
  });
  return html;
}

export function renderBoxList(root, { space, entries, currentBoxId, mode = "normal", viewSwitch = "" }) {
  const boxes = space?.boxes ?? [];
  const summary = space ? spaceLabel(space, mode) : "";
  const groupLabel = space
    ? `Boxes in Box Space ${space.number}${summary ? `, ${summary}` : ""}`
    : "Boxes";
  const heading = space ? `Box Space ${space.number}` : "Box List";

  root.innerHTML = `
    <section class="card box-card box-list-card">
      <div class="card-body">
        ${viewSwitch}
        <h2 class="visually-hidden">${escapeHtml(heading)}</h2>
        <div class="box-list-grid" role="group" aria-label="${escapeHtml(groupLabel)}">
          ${listCells(boxes, entries, currentBoxId, mode)}
        </div>
      </div>
    </section>
  `;
}
