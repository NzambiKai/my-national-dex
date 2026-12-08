import { isShinyMode } from "../model/mode.js";

function statusText({ editing, dirty, mode }) {
  const target = isShinyMode(mode) ? "shiny" : "caught";
  if (editing && dirty) return `Unsaved changes. Click a slot to toggle ${target}.`;
  if (dirty) return "Unsaved changes";
  if (editing) return `Click a slot to toggle ${target}.`;
  return "";
}

export function editToggleHtml({ editing }) {
  const label = editing ? "Done" : "Edit";
  return `<button type="button" class="edit-toggle${editing ? " is-on" : ""}" data-edit-action="toggle" aria-pressed="${editing ? "true" : "false"}" aria-controls="edit-bar">${label}</button>`;
}

export function editBarHtml({ editing, dirty, mode }) {
  const status = statusText({ editing, dirty, mode });
  return `
    <div class="container-xxl">
      <div class="edit-bar${dirty ? " is-dirty" : ""}" role="status">
        <p class="edit-status">${status}</p>
        <button type="button" class="edit-action" data-edit-action="download">Download catches file</button>
        <button type="button" class="edit-action" data-edit-action="discard"${dirty ? "" : " disabled"}>Discard changes</button>
      </div>
    </div>
  `;
}

export function editModeHtml(state) {
  const bar = state.editing || state.dirty ? editBarHtml(state) : "";
  return `${editToggleHtml(state)}${bar}`;
}

export function renderEditMode({ toggleRoot, barRoot, editing, dirty, mode }) {
  const state = { editing, dirty, mode };
  toggleRoot.innerHTML = editToggleHtml(state);
  const showBar = editing || dirty;
  barRoot.hidden = !showBar;
  barRoot.innerHTML = showBar ? editBarHtml(state) : "";
  document.body.classList.toggle("is-editing", editing);
}

export function bindEditMode(roots, onAction) {
  const handler = (event) => {
    const button = event.target.closest("[data-edit-action]");
    if (!button || button.disabled) return;
    onAction(button.dataset.editAction);
  };
  for (const root of roots) root.addEventListener("click", handler);
}

export function downloadCatchesFile(filename, text) {
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
