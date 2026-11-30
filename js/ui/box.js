import { caughtIn } from "../model/catalog.js";
import { formatDex, locationText } from "../model/location.js";
import { spriteFileFor } from "../model/sprites.js";
import { boxTitle } from "../model/spaces.js";
import { escapeHtml } from "./html.js";
import { boxMenuHtml } from "./box-menu.js";

function chevron(direction) {
  const points = direction === "left" ? "14 4 6 12 14 20" : "10 4 18 12 10 20";
  return `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"></polyline></svg>`;
}

function header({ box, spaces, catalogEntries, mode }) {
  return `
    <div class="box-header">
      <button type="button" class="box-nav" data-action="prev" aria-label="Previous box">${chevron("left")}</button>
      ${boxMenuHtml({ spaces, entries: catalogEntries, currentBoxId: box.id, mode })}
      <button type="button" class="box-nav" data-action="next" aria-label="Next box">${chevron("right")}</button>
    </div>
  `;
}

function slotButton(entry, { selected, highlighted, mode }) {
  const caught = caughtIn(entry, mode);
  const place = locationText(entry.box, entry.slot, mode);
  const classes = [
    "slot",
    caught ? "is-caught" : "is-missing",
    selected ? "is-selected" : "",
    highlighted ? "is-highlighted" : "",
  ]
    .filter(Boolean)
    .join(" ");
  const form = entry.formName ? `<span class="slot-form">${escapeHtml(entry.formDetail || entry.formName)}</span>` : "";
  return `
    <button type="button" class="${classes}" data-mon-id="${escapeHtml(entry.id)}" aria-pressed="${selected ? "true" : "false"}" aria-label="${escapeHtml(`${entry.title}, ${formatDex(entry.nationalDex)}, ${caught ? "caught" : "missing"}, ${place}`)}">
      <span class="slot-sprite">
        <img src="${spriteFileFor(entry, mode)}" alt="" width="128" height="128" draggable="false" loading="lazy" decoding="async">
      </span>
      <span class="slot-meta">
        <span class="slot-dex">${formatDex(entry.nationalDex)}</span>
        <span class="slot-name">${escapeHtml(entry.name)}</span>
        ${form}
      </span>
    </button>
  `;
}

export function renderBox(root, { box, entries, spaces, catalogEntries, selectedId, highlightId, mode = "normal" }) {
  const boxHeader = header({ box, spaces, catalogEntries, mode });

  if (!box.catalogued) {
    const title = boxTitle(box, mode);
    root.innerHTML = `
      <section class="card box-card">
        <div class="card-body">
          ${boxHeader}
          <div class="pending">
            <p class="eyebrow">Catalog pending</p>
            <h3>This box is reserved on the Living Dex map</h3>
            <p>${escapeHtml(title)} is reserved. Sprites for this range are not loaded yet.</p>
          </div>
        </div>
      </section>
    `;
    return;
  }

  const cells = entries
    .map((entry) => slotButton(entry, {
      selected: entry.id === selectedId,
      highlighted: entry.id === highlightId,
      mode,
    }))
    .join("");

  root.innerHTML = `
    <section class="card box-card">
      <div class="card-body">
        ${boxHeader}
        <div class="box-tray">
          <div class="box-grid">${cells}</div>
        </div>
      </div>
    </section>
  `;
}
