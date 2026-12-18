"use strict";

// Keep both stages alive so swatches, magnification and keyboard focus survive a wipe.
const previews = $("previews"),
  split = $("splitHandle");
function syncSplit() {
  const on = previews.dataset.view === "compare" && $("splitToggle").getAttribute("aria-pressed") === "true";
  previews.classList.toggle("split", on);
  split.setAttribute("aria-valuetext", split.value + "% source");
  previews.style.setProperty("--wipe", split.value + "%");
  if (!on) {
    if (e.before.dataset.wipe) {
      delete e.before.dataset.wipe;
      const b = e.before,
        s = Math.min(1, 1024 / Math.max(source.width, source.height));
      b.width = Math.round(source.width * s);
      b.height = Math.round(source.height * s);
      b.getContext("2d").drawImage(source, 0, 0, b.width, b.height);
      updateZoom();
    }
    return;
  }
  e.before.dataset.wipe = "1";
  const b = e.before,
    ctx = b.getContext("2d"),
    n = e.tile.checked ? 3 : 1;
  // Keep the original detail even when the processed image is reduced to a few pixels.
  const factor = Math.max(
    1,
    (Math.min(1024, Math.max(source.width, source.height)) * n) / Math.max(e.after.width, e.after.height),
  );
  b.width = Math.round(e.after.width * factor);
  b.height = Math.round(e.after.height * factor);
  const crop = e.sizing.value === "crop",
    w = crop ? Math.min(source.width, source.height) : source.width,
    h = crop ? w : source.height;
  for (let x = 0; x < n; x++)
    for (let y = 0; y < n; y++)
      ctx.drawImage(
        source,
        (source.width - w) / 2,
        (source.height - h) / 2,
        w,
        h,
        (x * b.width) / n,
        (y * b.height) / n,
        b.width / n,
        b.height / n,
      );
  updateZoom();
}
split.oninput = () => {
  previews.style.setProperty("--wipe", split.value + "%");
  split.setAttribute("aria-valuetext", split.value + "% source");
};
$("splitToggle").onclick = () => {
  const button = $("splitToggle"),
    on = button.getAttribute("aria-pressed") !== "true";
  button.setAttribute("aria-pressed", String(on));
  button.textContent = on ? "Side by side" : "Split";
  syncSplit();
  if (on) split.focus({ preventScroll: true });
};
for (const canvas of [e.before, e.after])
  canvas.parentElement.addEventListener("scroll", () => {
    if (!previews.classList.contains("split")) return;
    const other = (canvas === e.before ? e.after : e.before).parentElement;
    other.scrollTo(canvas.parentElement.scrollLeft, canvas.parentElement.scrollTop);
  });
function preference(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem("crowtex." + key)) ?? fallback;
  } catch {
    return fallback;
  }
}
function remember(key, value) {
  try {
    localStorage.setItem("crowtex." + key, JSON.stringify(value));
  } catch {}
}
let basic = preference("simple", compactMedia.matches) === true;
const makeHeading = document.querySelector(".make-header .gen-top h2");
function positionDesignMode() {
  const tools = $("designTools"),
    inHeader = compactMedia.matches && genPage === "pattern";
  if (inHeader && tools.parentElement !== makeHeading.parentElement) makeHeading.after(tools);
  if (!inHeader && tools.parentElement !== $("partRail").parentElement) $("partRail").before(tools);
  makeHeading.hidden = inHeader;
}
function revealPartButton(animate = false) {
  if (!compactMedia.matches || basic) return;
  const nav = $("designParts"),
    button = nav.querySelector('[aria-pressed="true"]');
  if (!button || !nav.clientWidth) return;
  const left = button.getBoundingClientRect().left - nav.getBoundingClientRect().left;
  if (left < 8 || left + button.offsetWidth > nav.clientWidth - 8)
    nav.scrollBy({
      left: left + (button.offsetWidth - nav.clientWidth) / 2,
      behavior: animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant",
    });
}
compactMedia.addEventListener("change", () => {
  basic = preference("simple", compactMedia.matches) === true;
  positionDesignMode();
  syncMode();
});
positionDesignMode();

function refreshWorkspaceMode() {
  const rows = [...document.querySelectorAll("[data-design-part]")];
  const firsts = new Set(),
    primary = [];
  for (const row of rows)
    if (!row.hidden && !firsts.has(row.dataset.designPart)) {
      firsts.add(row.dataset.designPart);
      primary.push(row);
    }
  for (const row of rows) if (!primary.includes(row) && !row.hidden) primary.push(row);
  const preferred = {
    hardware: ["materialDetail0","materialDetail1","materialDetail2","materialDetail3","materialDetail4","materialDetail5"],
    electrical: ["materialDetail1","slotEditor","materialDetail2","materialDetail0","materialDetail7","materialDetail5"],
    wallpaper: ["gencols","genrows","materialDetail7","materialDetail8","materialDetail12","materialDetail0"],
    mechanical: ["gencols","genrows","materialDetail4","materialDetail0","materialDetail1"],
    ceiling: ["ceilingLight","ceilingVent","gencols","genrows","materialDetail4"],
    glass: gen.surfacePattern==="stained" ? ["stainPattern","stainPalette","roseMotif","windowLight","materialDetail19"] : [],
    door: gen.doorGlass === "stained" ? ["doorGlass", "doorGlazingShape", "stainPattern", "stainPalette", "windowLight"] : ["doorMaterial", "doorHardware", "doorGlass", "materialDetail4", "materialDetail5"],
    window: ["windowFrame", "windowGlass", "materialDetail0", "materialDetail2", "materialDetail29"],
  };
  const wanted = (preferred[gen.type] || [])
    .map((id) => $(id)?.closest(".field"))
    .filter((row) => primary.includes(row) || (["electrical","hardware"].includes(gen.type) && rows.includes(row) && !row.hidden));
  const chosen = [...new Set([...wanted, ...primary])].slice(0, 5);
  for (const row of rows) row.classList.toggle("basic-away", basic && !chosen.includes(row));
  $("basicMode").setAttribute("aria-pressed", String(basic));
  $("expertMode").setAttribute("aria-pressed", String(!basic));
  document.body.classList.toggle("simple-design", basic);
}
function syncMode(animate = false) {
  setDisclosure($("partRail"), !basic, animate);
  selectDesignPart(selectedPart.get(designKind));
  if (animate) {
    for (const row of document.querySelectorAll(
      "[data-design-part]:not(.basic-away):not(.design-away):not([hidden])",
    ))
      revealUI(row, 0.15, 5);
  }
  requestAnimationFrame(() => revealPartButton());
}
$("basicMode").onclick = $("expertMode").onclick = (ev) => {
  const next = ev.currentTarget.id === "basicMode";
  if (next === basic) return;
  basic = next;
  remember("simple", basic);
  syncMode(true);
  if (compactMedia.matches) document.querySelector(".settings-grid").scrollTop = 0;
};
syncMode();

const recorded = preference("recent", []),
  recent = Array.isArray(recorded) ? recorded.slice(0, 16) : [];
function rememberMaterial(t, card) {
  const key = card ? builtinPresetCatalog.find((r) => r.card === card)?.key : "surface:" + t;
  rememberKey(key);
}
function rememberKey(key) {
  if (!key) return;
  const i = recent.indexOf(key);
  if (i >= 0) recent.splice(i, 1);
  recent.unshift(key);
  recent.length = Math.min(16, recent.length);
  remember("recent", recent);
}
const commands = document.createElement("dialog");
commands.id = "commands";
commands.setAttribute("aria-label", "Commands and materials");
commands.innerHTML =
  '<header><input type="search" id="findQuery" placeholder="Search actions, surfaces and presets" aria-label="Search commands and materials"><button aria-label="Close search">×</button></header><nav aria-label="Filter results"><button>All</button><button>Favorites</button><button>Recent</button></nav><div id="hits"></div>';
document.body.append(commands);
const query = $("findQuery"),
  hits = $("hits");
$("tutorialStart").onclick = startTutorial;
const actions = [
  ["Interactive tutorial", "", startTutorial],
  ["Save project", "Ctrl S", saveProject],
  ["Open project", "Ctrl O", () => $("projectOpen").click()],
  ["Choose surface", "", showSurfacePicker],
  ["Browse presets", "", () => showMaterialPresets()],
  [
    "Before / after",
    "Shift C",
    () => {
      selectView("compare");
      if (!previews.classList.contains("split")) $("splitToggle").click();
    },
  ],
  ["3D preview", "Shift D", show3DView],
  ["Reset camera", "Shift R", () => resetCamera()],
  ["Tile preview", "Shift T", () => e.tile.click()],
  ["Simple controls", "", () => $("basicMode").click()],
  ["Advanced controls", "", () => $("expertMode").click()],
  ...Array.from(document.querySelectorAll("button[data-panel]"), (b) => [
    "Panel · " + (b.title || b.textContent.trim()),
    "",
    () => b.click(),
  ]),
];
let filter = "All";
function searchCommands() {
  const words = query.value.toLowerCase().trim().split(/\s+/);
  const choices = [
    ...actions.map(([title, hint, run]) => ({ title, hint, run })),
    ...[...surfaceDiscovery].map(([id, s]) => ({
      key: "surface:" + id,
      title: s.name,
      hint: "Surface",
      run: () => {
        selectPanel("generate");
        selectMaterial(id);
      },
    })),
    ...builtinPresetCatalog.map(({ key, card, type }) => ({
      key,
      title: card.name,
      hint: materials[type].label,
      run: () => {
        applyBuiltinPreset(type, card);
      },
    })),
    ...materialPresets.map((p) => ({
      key: "saved:" + p.id,
      title: p.name,
      hint: "Saved",
      run: () => {
        rememberKey("saved:" + p.id);
        historyCommit();
        restoreMaterialState(p.state, true);
        historyCommit();
      },
    })),
  ];
  const matches = choices.filter(
    (c) =>
      words.every((w) => (c.title + " " + c.hint).toLowerCase().includes(w)) &&
      (filter === "All" || (filter === "Favorites" ? presetFavorites.has(c.key) : recent.includes(c.key))),
  );
  if (filter === "Recent") matches.sort((a, b) => recent.indexOf(a.key) - recent.indexOf(b.key));
  hits.replaceChildren();
  hits.scrollTop = 0;
  for (const c of matches) {
    const row = document.createElement("div"),
      item = document.createElement("button"),
      hint = document.createElement("small");
    item.textContent = c.title;
    hint.textContent = c.hint;
    item.append(hint);
    item.onclick = () => {
      commands.close();
      c.run();
    };
    row.append(item);
    if (c.key) {
      const star = document.createElement("button"),
        on = presetFavorites.has(c.key);
      star.textContent = on ? "★" : "☆";
      star.setAttribute("aria-label", "Favorite " + c.title);
      star.setAttribute("aria-pressed", String(on));
      star.onclick = () => {
        togglePresetFavorite(c.key);
        if (filter === "Favorites") {
          searchCommands();
          query.focus();
        } else {
          const active = presetFavorites.has(c.key);
          star.textContent = active ? "★" : "☆";
          star.setAttribute("aria-pressed", String(active));
        }
      };
      row.append(star);
    }
    hits.append(row);
  }
  if (!matches.length)
    hits.textContent =
      filter === "Recent"
        ? "Choose a material to see it here."
        : filter === "Favorites"
          ? "Star a material to save it here."
          : "No matches";
  for (const b of commands.querySelectorAll("nav button"))
    b.setAttribute("aria-pressed", String(filter === b.textContent));
}
commands.querySelector("header button").onclick = () => commands.close();
for (const b of commands.querySelectorAll("nav button"))
  b.onclick = () => {
    filter = b.textContent;
    searchCommands();
  };
query.oninput = searchCommands;
commands.onkeydown = (ev) => {
  if (ev.key === "Enter" && ev.target === query) {
    ev.preventDefault();
    hits.querySelector("button")?.click();
  }
  if (["ArrowDown", "ArrowUp"].includes(ev.key)) {
    ev.preventDefault();
    const items = [query, ...hits.querySelectorAll("div>button:first-child")],
      i = items.indexOf(ev.target);
    items[clamp(i + (ev.key === "ArrowDown" ? 1 : -1), 0, items.length - 1)].focus();
  }
};
$("findAction").onclick = () => {
  filter = "All";
  query.value = "";
  searchCommands();
  commands.showModal();
  query.focus();
};
document.addEventListener("keydown", (ev) => {
  if (
    ev.defaultPrevented ||
    ev.repeat ||
    ev.altKey ||
    document.querySelector("dialog[open]") ||
    meshState.cameraMode === "walk"
  )
    return;
  const key = ev.key.toLowerCase();
  const act =
    ev.ctrlKey || ev.metaKey
      ? { k: () => $("findAction").click(), s: saveProject, o: () => $("projectOpen").click() }[key]
      : ev.shiftKey && !ev.target.closest("input,textarea,select,[contenteditable]")
        ? actions.find((a) => a[1] === "Shift " + key.toUpperCase())?.[2]
        : null;
  if (act) {
    ev.preventDefault();
    act();
  }
});

// The top tab strip changes sections. A sideways gesture in Design changes
// parts, leaving native selects, scrolling and precision sliders alone.
function bindMakeSwipe(area, buttons, exclude) {
  let origin = null;
  area.addEventListener(
    "touchstart",
    (ev) => {
      origin = null;
      if (!compactMedia.matches || ev.touches.length !== 1 || ev.target.closest(exclude)) return;
      const { clientX: x, clientY: y, identifier: id } = ev.touches[0];
      origin = { x, y, id };
    },
    { passive: true },
  );
  area.addEventListener(
    "touchcancel",
    () => {
      origin = null;
    },
    { passive: true },
  );
  area.addEventListener(
    "touchend",
    (ev) => {
      const start = origin;
      origin = null;
      if (!start || ev.touches.length) return;
      const touch = ev.changedTouches[0];
      if (touch.identifier !== start.id) return;
      const dx = touch.clientX - start.x,
        dy = touch.clientY - start.y;
      if (Math.abs(dx) < 48 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      const items = [...area.querySelectorAll(buttons)].filter((b) => b.offsetWidth && !b.disabled);
      const active = items.findIndex((b) => b.getAttribute("aria-pressed") === "true");
      const next = items[active + (dx < 0 ? 1 : -1)];
      if (active < 0 || !next) return;
      if (ev.cancelable) ev.preventDefault();
      next.click();
      if (area.id === "generator-section-pattern") document.querySelector(".settings-grid").scrollTop = 0;
    },
    { passive: false },
  );
}
bindMakeSwipe(document.querySelector(".make-header .gen-tabs"), "[data-gen-page]", "#genTabTools");
bindMakeSwipe(
  $("generator-section-pattern"),
  "#designParts button",
  "select,input,button,.range-set,#designParts,[contenteditable]",
);

// Move the selection background without moving the buttons or their hit targets.
for (const bar of [$("designTools"), document.querySelector(".make-header .gen-tabs"), $("designParts")]) {
  if (!bar || !window.KeyframeEffect || !("pseudoElement" in KeyframeEffect.prototype)) continue;
  const current = () => bar.querySelector(':scope > button[aria-pressed="true"]');
  let last = current();
  const update = () => {
    const next = current(),
      old = last;
    last = next;
    if (
      !old ||
      !next ||
      next === old ||
      !old.isConnected ||
      previewMotion.matches ||
      !next.animate ||
      !next.offsetWidth
    )
      return;
    const a = old.getBoundingClientRect(),
      b = next.getBoundingClientRect();
    if (!a.width || !b.width) return;
    const from =
      "translate(" + (a.left - b.left) + "px," + (a.top - b.top) + "px) scaleX(" + a.width / b.width + ")";
    const animation = next.animate([{ transform: from }, { transform: "none" }], {
      pseudoElement: "::before",
      duration: 245,
      easing: "cubic-bezier(.22,.76,.22,1)",
    });
    const cancel = () => animation.cancel();
    previewMotion.addEventListener("change", cancel, { once: true });
    animation.finished.catch(() => {}).finally(() => previewMotion.removeEventListener("change", cancel));
  };
  new MutationObserver(update).observe(bar, { attributeFilter: ["aria-pressed"], childList: true, subtree: true });
}

// A layout or glazing choice can reveal several dependent controls at once.
// Snapshot only discrete changes so dragging a slider never forces layout here.
const makePanel = $("panel-generate");
let pendingFields = null;
function trackConditionalFields(event) {
  if (pendingFields || previewMotion.matches || !event.target.matches('select,input[type="checkbox"]')) return;
  const visible = () => [...makePanel.querySelectorAll(".field:not([hidden])")].filter((row) => row.offsetWidth);
  pendingFields = new Set(visible());
  requestAnimationFrame(() => {
    const before = pendingFields;
    pendingFields = null;
    if (previewMotion.matches) return;
    for (const row of visible()) {
      if (!before.has(row) && !uiFades.has(row)) revealUI(row, 0.12, 6);
    }
  });
}
makePanel.addEventListener("input", trackConditionalFields, true);
makePanel.addEventListener("change", trackConditionalFields, true);

welcomeFirstVisit();
