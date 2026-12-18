"use strict";

const compactMedia = matchMedia("(max-width: 900px) and (orientation: portrait), (max-width: 600px)");
function setPaletteTab(name) {
  document
    .querySelectorAll("[data-palette-tab]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.paletteTab === name)));
  document.querySelectorAll("[data-palette-pane]").forEach((p) => {
    const wasHidden = p.hidden;
    p.hidden = p.dataset.palettePane !== name;
    if (wasHidden && !p.hidden) revealUI(p);
  });
  document.querySelector(".settings-grid").scrollTop = 0;
}
// The split position is deliberately independent of the active inspector or view.
const defaultPreviewRatio = 0.44;
let previewRatio = defaultPreviewRatio;
try {
  const stored = Number(localStorage.getItem("crowtex.previewRatio"));
  if (stored >= 0.15 && stored <= 0.8) previewRatio = stored;
} catch {}
function previewBounds() {
  const available = document.querySelector(".workbench").clientHeight;
  const min = Math.min(146, Math.max(104, available * 0.28));
  const max = Math.max(min, Math.min(available * 0.76, available - 190));
  return { available, min, max };
}
function previewSnapSizes({ available, min, max }) {
  return [
    { height: Math.round(min), label: "Compact" },
    { height: Math.round(Math.max(min, Math.min(max, available * defaultPreviewRatio))), label: "Balanced" },
    { height: Math.round(Math.max(min, Math.min(max, available * 0.62))), label: "Large" },
  ].filter((size, index, sizes) => index === 0 || size.height !== sizes[index - 1].height);
}
function applyPreviewSize() {
  if (!compactMedia.matches) return;
  const bounds = previewBounds(),
    { available, min, max } = bounds;
  if (!available) return;
  const compact = document.body.classList.contains("preview-compact");
  const height = Math.round(
    Math.min(max, Math.max(min, compact ? Math.min(155, available * 0.28) : previewRatio * available)),
  );
  $("workspace").style.setProperty("--workspace-height", height + "px");
  const divider = $("previewDivider");
  divider.setAttribute("aria-valuemin", String(Math.round((min / available) * 100)));
  divider.setAttribute("aria-valuemax", String(Math.round((max / available) * 100)));
  divider.setAttribute("aria-valuenow", String(Math.round((height / available) * 100)));
  const snap = previewSnapSizes(bounds).find((size) => size.height === height);
  divider.setAttribute(
    "aria-valuetext",
    (snap ? snap.label + ", " : "") + Math.round((height / available) * 100) + "% preview height",
  );
}
function setPreviewCompact(compact) {
  document.body.classList.toggle("preview-compact", compact);
  const b = $("compactPreview");
  b.setAttribute("aria-pressed", String(compact));
  b.querySelector("span").textContent = compact ? "Expand" : "Shrink";
  b.setAttribute("aria-label", compact ? "Restore preview height" : "Shrink preview to make room for controls");
  applyPreviewSize();
}
function savePreviewRatio() {
  try {
    localStorage.setItem("crowtex.previewRatio", String(previewRatio));
  } catch {}
}
function setPreviewHeight(height) {
  const { available, min, max } = previewBounds();
  if (!available) return;
  previewRatio = Math.min(max, Math.max(min, height)) / available;
  setPreviewCompact(false);
}
function initStablePreview() {
  const handle = $("previewDivider"),
    movementThreshold = 6;
  let drag = null;
  function snap() {
    const bounds = previewBounds();
    if (!bounds.available) return;
    const sizes = previewSnapSizes(bounds),
      height = $("workspace").offsetHeight;
    const next = sizes.find((size) => size.height > height) || sizes[0];
    setPreviewHeight(next.height);
    savePreviewRatio();
  }
  handle.addEventListener("pointerdown", (e) => {
    if (!compactMedia.matches || e.button !== 0 || !e.isPrimary || drag) return;
    e.preventDefault();
    drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      height: $("workspace").offsetHeight,
      moved: false,
      resizing: false,
    };
    handle.setPointerCapture(e.pointerId);
  });
  function move(e) {
    const dy = e.clientY - drag.y;
    drag.moved ||= Math.hypot(e.clientX - drag.x, dy) >= movementThreshold;
    drag.resizing ||= Math.abs(dy) >= movementThreshold;
    if (drag.resizing) setPreviewHeight(drag.height + dy);
  }
  handle.addEventListener("pointermove", (e) => {
    if (drag?.id === e.pointerId) move(e);
  });
  function end(e) {
    if (drag?.id !== e.pointerId) return;
    if (e.type === "pointerup") move(e);
    const { moved, resizing } = drag;
    drag = null;
    if (e.type === "pointerup" && !moved) snap();
    else if (resizing) {
      savePreviewRatio();
    }
  }
  handle.addEventListener("pointerup", end);
  handle.addEventListener("pointercancel", end);
  handle.addEventListener("lostpointercapture", end);
  handle.addEventListener("keydown", (e) => {
    const { min, max } = previewBounds(),
      h = $("workspace").offsetHeight;
    const target = { ArrowUp: h - 20, ArrowDown: h + 20, Home: min, End: max }[e.key];
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (!e.repeat) snap();
      return;
    }
    if (target !== undefined) {
      e.preventDefault();
      setPreviewHeight(target);
      savePreviewRatio();
    }
  });
  // Changing tabs, palette, layers, material or camera never invokes this sizing routine.
  window.addEventListener("resize", () => applyPreviewSize());
  compactMedia.addEventListener?.("change", () => applyPreviewSize());
  applyPreviewSize();
}
function initCompactUI() {
  initPaletteBrowser();
  document
    .querySelectorAll("[data-palette-tab]")
    .forEach((b) => b.addEventListener("click", () => setPaletteTab(b.dataset.paletteTab)));
}

function initInspector() {
  const body = document.body,
    work = document.querySelector(".workbench"),
    inspector = document.querySelector(".inspector"),
    grid = inspector.querySelector(".settings-grid"),
    dock = document.querySelector(".dock");
  const grip = document.createElement("div");
  grip.className = "concept-grip";
  grip.tabIndex = 0;
  grip.setAttribute("role", "separator");
  grip.setAttribute("aria-orientation", "vertical");
  grip.setAttribute("aria-label", "Resize properties panel");
  grip.title = "Drag to resize inspector; double-click to reset";
  work.append(grip);
  const search = document.createElement("div");
  search.className = "concept-search";
  search.innerHTML =
    '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg><input type="search" aria-label="Filter settings" placeholder="Filter settings"><button type="button" aria-label="Clear settings filter" title="Clear filter">×</button>';
  inspector.insertBefore(search, grid);
  const input = search.querySelector("input"),
    empty = document.createElement("p");
  empty.className = "settings-filter-empty";
  empty.hidden = true;
  empty.textContent = "No matching settings in this tool.";
  grid.append(empty);
  // Keep actual section collapse preferences. Search temporarily reveals matching sections.
  let previousCollapsed = null;
  function clearFilterState() {
    document.body.classList.remove("design-search");
    grid.querySelectorAll(".search-excluded").forEach((x) => x.classList.remove("search-excluded"));
    empty.hidden = true;
    if (previousCollapsed) {
      collapsedGenSections.clear();
      for (const name of previousCollapsed) collapsedGenSections.add(name);
      previousCollapsed = null;
      syncGenSections();
    }
  }
  function applyFilter() {
    const filter = input.value.trim().toLowerCase();
    clearFilterState();
    if (!filter || !desktopInspector()) return;
    const panel = grid.querySelector("[data-inspector]:not([hidden])");
    if (!panel) return;
    let count = 0;
    document.body.classList.toggle("design-search", !!designKind && panel.id === "panel-generate");
    // Only search this tool; do not uncover irrelevant or inactive material controls.
    for (const field of panel.querySelectorAll(".field")) {
      if (field.hidden) continue;
      const blocked = [...ancestorChain(field, panel)].some((a) => a.hidden && !a.hasAttribute("data-gen-pane"));
      if (blocked) continue;
      const label = field.querySelector("label");
      const text = [label?.textContent || field.textContent, field.dataset.designPart].join(" ").toLowerCase(),
        matches = text.includes(filter);
      field.classList.toggle("search-excluded", !matches);
      if (matches) count++;
    }
    if (panel.id === "panel-generate") {
      previousCollapsed = new Set(collapsedGenSections);
      for (const pane of panel.querySelectorAll("[data-gen-pane]")) {
        if(pane.dataset.genPane!==genPage) continue;
        const name = pane.dataset.genPane,
          fields = [...pane.querySelectorAll(".field")],
          matches = fields.some(
            (f) =>
              !f.hidden &&
              !f.classList.contains("search-excluded") &&
              ![...ancestorChain(f, pane)].some((a) => a.hidden),
          );
        const head = panel.querySelector('[data-gen-section="' + name + '"]');
        pane.classList.toggle("search-excluded", !matches);
        head?.classList.toggle("search-excluded", !matches);
        if (matches) collapsedGenSections.delete(name);
      }
      syncGenSections();
    }
    empty.hidden = count > 0;
    grid.scrollTop = 0;
  }
  function* ancestorChain(el, limit) {
    for (let p = el.parentElement; p && p !== limit; p = p.parentElement) yield p;
  }
  function clearFilter() {
    input.value = "";
    clearFilterState();
  }
  input.addEventListener("input", applyFilter);
  search.querySelector("button").onclick = clearFilter;
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      clearFilter();
      input.blur();
    }
  });
  editorEvents.addEventListener("before-panel-change", clearFilter);
  let wanted = 430,
    dragging = false;
  try {
    const v = Number(localStorage.getItem("crowtex.inspectorWidth"));
    if (v >= 395 && v <= 610) wanted = v;
  } catch {}
  let resizeFrame = 0;
  function updateWidth(n, remember = true) {
    const low = desktopInspector() && innerWidth < 901 ? Math.min(320, work.clientWidth - 250) : 395,
      high = Math.max(low, Math.min(610, work.clientWidth - 350));
    const w = clamp(n, low, high);
    body.style.setProperty("--inspector-width", w + "px");
    grip.setAttribute("aria-valuemin", Math.round(low));
    grip.setAttribute("aria-valuemax", Math.round(high));
    grip.setAttribute("aria-valuenow", Math.round(w));
    if (remember) {
      wanted = w;
      try {
        localStorage.setItem("crowtex.inspectorWidth", w);
      } catch {}
    }
    if (!resizeFrame)
      resizeFrame = requestAnimationFrame(() => {
        resizeFrame = 0;
        if (document.getElementById("previews").dataset.view === "three") queueMeshUpdate(false);
        else updateZoom();
      });
  }
  grip.addEventListener("pointerdown", (e) => {
    if (!desktopInspector()) return;
    dragging = true;
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  grip.addEventListener("pointermove", (e) => {
    if (dragging) updateWidth(work.getBoundingClientRect().right - e.clientX);
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    grip.addEventListener(event, () => {
      dragging = false;
    });
  grip.addEventListener("dblclick", () => updateWidth(430));
  grip.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight"].includes(e.key)) {
      e.preventDefault();
      updateWidth(Number(grip.getAttribute("aria-valuenow")) + (e.key === "ArrowLeft" ? 16 : -16));
    }
  });
  function syncLayout() {
    if (desktopInspector()) {
      inspector.insertBefore(dock, search);
      updateWidth(wanted, false);
    } else {
      inspector.append(dock);
      clearFilter();
    }
    requestAnimationFrame(() => {
      applyPreviewSize();
      syncViewportTools();
      updateZoom();
    });
  }
  compactMedia.addEventListener?.("change", syncLayout);
  window.addEventListener("resize", () => {
    if (desktopInspector()) updateWidth(wanted, false);
  });
  // A small grayscale copy of the output is used purely as an ambient backdrop.
  const ambient = document.createElement("canvas");
  ambient.className = "concept-ambient";
  ambient.width = 192;
  ambient.height = 128;
  ambient.setAttribute("aria-hidden", "true");
  body.prepend(ambient);
  const blur = document.getElementById("interfaceBlur");
  try {
    blur.checked = localStorage.getItem("crowtex.interfaceBlur") !== "off";
  } catch {}
  let ambientFrame = 0;
  function paintAmbient() {
    ambientFrame = 0;
    if (!blur.checked) return;
    const ctx = ambient.getContext("2d");
    ctx.fillStyle = "#181818";
    ctx.fillRect(0, 0, ambient.width, ambient.height);
    if (result.width && result.height) {
      ctx.imageSmoothingEnabled = true;
      try {
        ctx.drawImage(result, 0, 0, ambient.width, ambient.height);
      } catch {}
    }
  }
  function scheduleAmbient() {
    if (blur.checked && !ambientFrame) ambientFrame = requestAnimationFrame(paintAmbient);
  }
  function syncBlur() {
    body.toggleAttribute("data-no-blur", !blur.checked);
    try {
      localStorage.setItem("crowtex.interfaceBlur", blur.checked ? "on" : "off");
    } catch {}
    scheduleAmbient();
  }
  blur.addEventListener("change", syncBlur);
  editorEvents.addEventListener("output-drawn", scheduleAmbient);
  syncBlur();
  syncLayout();
}
