import { formatDex, locationDetail } from "../model/location.js";
import { spriteFileFor, spriteNoteFor } from "../model/sprites.js";
import { escapeHtml, gamePill, typePill } from "./html.js";

function locationSection(entry, mode) {
  const place = locationDetail(entry.box, entry.slot, mode);
  return `
    <section class="detail-section">
      <h3>Box location</h3>
      <div class="location-callout">
        <div class="location-line">
          <span class="location-kicker">Box</span>
          <span class="location-value">${escapeHtml(place.boxName)}</span>
        </div>
        <div class="location-line">
          <span class="location-kicker">In this box</span>
          <span class="location-value">${escapeHtml(place.place)}</span>
        </div>
      </div>
    </section>
  `;
}

function gamesSection(entry) {
  if (entry.gamesResolved.length === 0) {
    return `
      <section class="detail-section">
        <h3>Catchable on Nintendo Switch</h3>
        <div class="unavailable">
          <strong>Not currently catchable in any Nintendo Switch main-series game.</strong>
          ${entry.availabilityNote ? `<p>${escapeHtml(entry.availabilityNote)}</p>` : ""}
        </div>
      </section>
    `;
  }

  return `
    <section class="detail-section">
      <h3>Catchable on Nintendo Switch</h3>
      <div class="game-list">${entry.gamesResolved.map(gamePill).join("")}</div>
      <p class="detail-note">Main-series Switch games only. A version that is not listed cannot be obtained in that game without a trade.</p>
      ${entry.availabilityNote ? `<p class="detail-note">${escapeHtml(entry.availabilityNote)}</p>` : ""}
    </section>
  `;
}

export function renderDetail(entry, mode = "normal") {
  if (!entry) {
    return `
      <div class="detail-empty">
        <p class="eyebrow">Pokémon detail</p>
        <h2>No Pokémon in this box yet</h2>
        <p>Sprites for this box are not loaded yet. Open a Box Space that already has artwork, or search by name or Dex number.</p>
      </div>
    `;
  }

  const form = entry.formDetail
    ? `<span class="form-chip">${escapeHtml(entry.formDetail)}</span>`
    : "";

  return `
    <article class="detail-body">
      <div class="detail-hero">
        <img src="${spriteFileFor(entry, mode)}" alt="${escapeHtml(entry.title)}" width="240" height="240">
      </div>
      <p class="detail-dex">${formatDex(entry.nationalDex)}</p>
      <div class="detail-name-row">
        <h2>${escapeHtml(entry.title)}</h2>
        ${form}
      </div>
      <div class="type-row">${entry.types.map(typePill).join("")}</div>
      ${spriteNoteFor(entry, mode) ? `<p class="detail-note">${escapeHtml(spriteNoteFor(entry, mode))}</p>` : ""}
      ${locationSection(entry, mode)}
      ${gamesSection(entry)}
    </article>
  `;
}
