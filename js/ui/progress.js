import { caughtIn } from "../model/catalog.js";
import { isShinyMode } from "../model/mode.js";

export function progressPhrase(total, mode = "normal") {
  return isShinyMode(mode)
    ? `of ${total} shiny Pokémon caught`
    : `of ${total} Pokémon caught`;
}

export function renderProgress(root, catalog, mode = "normal") {
  const shiny = isShinyMode(mode);
  const total = catalog.entries.length;
  const caught = catalog.entries.filter((entry) => caughtIn(entry, mode)).length;
  const percent = total === 0 ? 0 : Math.round((caught / total) * 100);
  const summary = progressPhrase(total, mode);
  const eyebrow = shiny ? "Shiny Living Dex progress" : "Living Dex progress";

  root.innerHTML = `
    <div class="card progress-card${shiny ? " is-shiny-totals" : ""}">
      <div class="card-body">
        <div class="d-flex flex-wrap justify-content-between align-items-end gap-2">
          <div>
            <p class="eyebrow mb-1">${eyebrow}</p>
            <p class="progress-count mb-0">
              <strong>${caught}</strong>
              <span>${summary}</span>
            </p>
          </div>
          <p class="progress-meta mb-0">${percent}% caught</p>
        </div>
        <div class="progress home-progress mt-3" role="progressbar" aria-valuenow="${percent}" aria-valuemin="0" aria-valuemax="100" aria-label="${eyebrow}">
          <div class="progress-bar" style="width:${percent}%"></div>
        </div>
      </div>
    </div>
  `;
}
