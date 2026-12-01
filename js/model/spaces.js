import { isShinyMode, NORMAL_MODE, SHINY_MODE } from "./mode.js";

export const BOXES_PER_SPACE = 30;
export const SHINY_VIEW_PREFIX = "shiny:";

export function padDex(number) {
  return String(number).padStart(4, "0");
}

export function homeRange(box) {
  if (box?.dexStart == null || box?.dexEnd == null) return box?.rangeLabel ?? "";
  return `${padDex(box.dexStart)} - ${padDex(box.dexEnd)}`;
}

// Title written by the box-order display labels (Alolan Forms, Gender Forms 1, …).
export function altBoxName(box) {
  if (!box) return "";
  return box.title || box.rangeLabel || `Alt ${box.number}`;
}

export function shinyBoxName(box) {
  if (!box) return "";
  if (box.group === "alt") return `S ${altBoxName(box)}`;
  if (box.dexStart == null || box.dexEnd == null) return `S ${box.rangeLabel ?? box.title ?? box.number}`;
  return `S ${padDex(box.dexStart)}-${padDex(box.dexEnd)}`;
}

export function boxHeading(box, variant = NORMAL_MODE) {
  if (!box) return "";
  if (isShinyMode(variant)) return shinyBoxName(box);
  if (box.group === "alt") return altBoxName(box);
  return `Box ${box.number} · ${homeRange(box)}`;
}

export function spaceTileName(box, variant = NORMAL_MODE) {
  if (isShinyMode(variant)) return shinyBoxName(box);
  if (box.group === "alt") return altBoxName(box);
  return String(box.number);
}

// Short title for the box header and the box menu. Alt boxes use the
// box-order title. Standard boxes use the National Dex range.
export function boxTitle(box, variant = NORMAL_MODE) {
  if (!box) return "";
  if (isShinyMode(variant)) return shinyBoxName(box);
  if (box.group === "alt") return altBoxName(box);
  return homeRange(box);
}

export function isShinyViewId(viewId) {
  return typeof viewId === "string" && viewId.startsWith(SHINY_VIEW_PREFIX);
}

export function boxIdOfView(viewId) {
  return isShinyViewId(viewId) ? viewId.slice(SHINY_VIEW_PREFIX.length) : viewId;
}

export function variantOfView(viewId) {
  return isShinyViewId(viewId) ? SHINY_MODE : NORMAL_MODE;
}

// A view is one place in the browse sequence. Shiny views reuse the physical
// box and prefix its id, so the saved id is the index into that sequence.
export function viewIdFor(boxId, variant = NORMAL_MODE) {
  const physical = boxIdOfView(boxId);
  if (!physical) return physical;
  return isShinyMode(variant) ? `${SHINY_VIEW_PREFIX}${physical}` : physical;
}

export function makeView(box, variant = NORMAL_MODE) {
  return {
    id: viewIdFor(box.id, variant),
    boxId: box.id,
    variant: isShinyMode(variant) ? SHINY_MODE : NORMAL_MODE,
    box,
  };
}

function altSpanLabel(alt, shiny) {
  const name = (box) => (shiny ? `S ${altBoxName(box)}` : altBoxName(box));
  if (alt.length === 1) return name(alt[0]);
  return `${name(alt[0])}–${name(alt.at(-1))}`;
}

function spaceSummary(boxes, variant = NORMAL_MODE) {
  const shiny = isShinyMode(variant);
  const standard = boxes.filter((box) => box.group === "standard");
  const alt = boxes.filter((box) => box.group !== "standard");
  const parts = [];
  if (standard.length) {
    const start = padDex(standard[0].dexStart);
    const end = padDex(standard[standard.length - 1].dexEnd);
    parts.push(shiny ? `S ${start}-${end}` : `${start} - ${end}`);
  }
  if (alt.length) parts.push(altSpanLabel(alt, shiny));
  return parts.join(" · ");
}

function orderedBoxes(boxes) {
  const standard = boxes
    .filter((box) => box.group === "standard")
    .sort((a, b) => a.number - b.number);
  const rest = boxes
    .filter((box) => box.group !== "standard")
    .sort((a, b) => String(a.group).localeCompare(String(b.group)) || a.number - b.number);
  return [...standard, ...rest];
}

function sameRun(previous, view) {
  return previous.variant === view.variant && previous.box.group === view.box.group;
}

function viewsLabel(views) {
  const runs = [];
  for (const view of views) {
    const last = runs.at(-1);
    if (last && sameRun(last[0], view)) last.push(view);
    else runs.push([view]);
  }
  return runs
    .map((run) => spaceSummary(run.map((view) => view.box), run[0].variant))
    .filter(Boolean)
    .join(" · ");
}

export function spaceLabel(space) {
  if (!space) return "";
  return space.label ?? "";
}

// One continuous sequence: standard, alt forms, shiny standard, shiny alt forms.
// Box Spaces are pages of 30 views. The page label describes each run on that page.
export function buildBoxSpaces(boxes, perSpace = BOXES_PER_SPACE) {
  const ordered = orderedBoxes(boxes);
  const sequence = [
    ...ordered.map((box) => makeView(box, NORMAL_MODE)),
    ...ordered.map((box) => makeView(box, SHINY_MODE)),
  ];
  const chunks = [];
  for (let index = 0; index < sequence.length; index += perSpace) {
    chunks.push(sequence.slice(index, index + perSpace));
  }
  return chunks.map((views, index) => ({
    index,
    number: index + 1,
    total: chunks.length,
    views,
    label: viewsLabel(views),
  }));
}

export function spaceIndexForView(spaces, viewId) {
  const index = spaces.findIndex((space) => space.views.some((view) => view.id === viewId));
  return index < 0 ? 0 : index;
}
