"use strict";

// The tutorial observes real actions and never applies a preset or downloads a file itself.
function startTutorial() {
  $("options").open = false;
  document.getElementById("tutorialExit")?.click();
  const overlay = document.createElement("div");
  overlay.id = "tutorial";
  overlay.innerHTML = `<svg class="tutorial-shade" aria-hidden="true" width="100%" height="100%">
  <mask id="tutorialMask" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%">
   <rect width="100%" height="100%" fill="white"/>
   <rect class="tutorial-preview" rx="9" fill="black"/>
   <rect class="tutorial-focus" rx="10" fill="black"/>
  </mask>
  <rect width="100%" height="100%" fill="#030508" fill-opacity=".77" mask="url(#tutorialMask)"/>
 </svg>
 <div class="tutorial-ring"></div>
 <aside tabindex="-1" aria-label="Interactive tutorial">
  <header><svg aria-hidden="true" class="icon"><use/></svg><strong></strong><button id="tutorialExit" aria-label="End tutorial" title="End tutorial (Esc)"><svg class="icon"><use href="#i-close"/></svg></button></header>
  <p aria-live="polite" aria-atomic="true"></p>
  <footer><span></span><div aria-hidden="true"></div>
   <button id="tutorialBack" aria-label="Previous step"><svg class="icon"><use href="#i-arrow-left"/></svg></button>
   <button id="tutorialSkip"></button>
  </footer>
 </aside>`;
  document.body.append(overlay);
  const card = overlay.querySelector("aside"),
    ring = overlay.querySelector(".tutorial-ring");
  const focusHole = overlay.querySelector(".tutorial-focus"),
    previewHole = overlay.querySelector(".tutorial-preview");
  function cutout(rect, bounds, pad) {
    rect.setAttribute("x", bounds.left - pad);
    rect.setAttribute("y", bounds.top - pad);
    rect.setAttribute("width", bounds.width + pad * 2);
    rect.setAttribute("height", bounds.height + pad * 2);
  }
  const make = () => {
    selectPanel("generate");
    setGenPage("material");
  };
  const steps = [
    ...(genActive
      ? [
          [
            "#materialPresets",
            "library",
            "Choose a material",
            "Open Presets and pick a texture, or skip to keep your current one.",
            make,
          ],
          [
            "#shuffleMaterialColors",
            "shuffle",
            "Try new colors",
            "Use Shuffle under Colors to change the palette and keep the pattern.",
            make,
          ],
        ]
      : []),
    [
      "#tile",
      "tile",
      "Check the seams",
      "Toggle Tile and look for visible lines where the copies meet.",
      () => selectView("converted"),
    ],
    [
      'button[data-panel="maps"]',
      "relief",
      "Explore material maps",
      "Open Maps to see what gives the surface depth and shine.",
    ],
    [
      "#mapSelector",
      "preview",
      "Compare maps",
      "Choose another map. Try Normal for surface direction or Roughness for shine.",
      () => {
        selectPanel("maps");
        selectView("map");
      },
    ],
    [
      'button[data-view="three"]',
      "cube",
      "Preview in 3D",
      "Select 3D to see how the maps work together under light.",
    ],
    [
      "#previews",
      "orbit",
      "Orbit the model",
      "Drag across the model to see highlights move over its surface.",
      show3DView,
    ],
    ["#export", "save", "Export your work", "Open Export to choose a texture, a set of maps or a 3D render."],
  ];
  const progress = card.querySelector("footer div");
  for (const step of steps) progress.append(document.createElement("i"));
  let index = -1,
    target,
    drag,
    frame;
  const lifetime = new AbortController(),
    opts = { signal: lifetime.signal, capture: true };
  function end() {
    lifetime.abort();
    cancelAnimationFrame(frame);
    overlay.remove();
    if (!document.querySelector("dialog[open]"))
      $("options").querySelector("summary").focus({ preventScroll: true });
  }
  function position() {
    const r = (target.closest(".tile-control") || target).getBoundingClientRect(),
      w = innerWidth,
      h = innerHeight;
    const visible = r.width && r.height && r.bottom > 0 && r.top < h;
    ring.hidden = !visible;
    // Use viewport coordinates so nested scrolling and transformed panels stay aligned.
    const canvas = previews.getBoundingClientRect();
    cutout(focusHole, r, 3);
    cutout(previewHole, canvas, 0);
    overlay.querySelector(".tutorial-shade").style.visibility = visible ? "" : "hidden";
    Object.assign(ring.style, {
      top: r.top - 3 + "px",
      left: r.left - 3 + "px",
      width: r.width + 6 + "px",
      height: r.height + 6 + "px",
    });
    const cw = card.offsetWidth,
      ch = card.offsetHeight;
    let x = (w - cw) / 2,
      above = r.top > h - r.bottom,
      y = above ? r.top - ch - 16 : r.bottom + 16;
    if (compactMedia.matches && above && y < canvas.bottom && r.top > canvas.bottom && r.bottom + ch + 24 < h) {
      above = false;
      y = r.bottom + 16;
    }
    let edge = above ? "bottom" : "top";
    // Leave the canvas clear while comparing tiles and orbiting on phones.
    if (compactMedia.matches && (target.closest(".viewbar") || target === previews)) {
      edge = "";
      y = Math.max(r.bottom, canvas.bottom) + 12;
    } else if (r.left > cw + 28) {
      edge = "right";
      x = r.left - cw - 16;
      y = r.top + (r.height - ch) / 2;
    } else if (w - r.right > cw + 28) {
      edge = "left";
      x = r.right + 16;
      y = r.top + (r.height - ch) / 2;
    }
    if (!compactMedia.matches && r.left > canvas.right && x < canvas.right && w - canvas.right > cw + 24) {
      x = Math.max(canvas.right + 12, r.left + (r.width - cw) / 2);
      y = above ? r.top - ch - 16 : r.bottom + 16;
      edge = above ? "bottom" : "top";
    }
    x = clamp(x, 8, w - cw - 8);
    y = clamp(y, 8, h - ch - 8);
    card.style.left = x + "px";
    card.style.top = y + "px";
    card.dataset.edge = visible ? edge : "";
    card.style.setProperty("--tip-x", clamp(r.left + r.width / 2 - x, 18, cw - 18) + "px");
    card.style.setProperty("--tip-y", clamp(r.top + r.height / 2 - y, 18, ch - 18) + "px");
  }
  function schedulePosition() {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(position);
  }
  function go(n) {
    if (n >= steps.length) {
      end();
      return;
    }
    index = n;
    drag = null;
    const [selector, icon, title, copy, prepare] = steps[n];
    if (selector !== "#previews" && selector !== "#export" && previews.dataset.view === "three")
      selectView("converted");
    prepare?.();
    target = document.querySelector(selector);
    // Keep the result legible while directing attention to the next control.
    previewHole.style.opacity = ["shuffle", "tile", "relief", "preview", "cube"].includes(icon) ? ".86" : "0";
    card.querySelector("header use").setAttribute("href", "#i-" + icon);
    card.querySelector("footer span").textContent = n + 1 + " / " + steps.length;
    [...progress.children].forEach((segment, i) => segment.classList.toggle("filled", i <= n));
    card.querySelector("strong").textContent = title;
    card.querySelector("p").textContent = copy;
    $("tutorialBack").disabled = !n;
    $("tutorialSkip").textContent = n === steps.length - 1 ? "Finish" : "Skip";
    if (target.closest(".settings-grid") && !target.closest(".make-header"))
      target.scrollIntoView({ block: "nearest", behavior: "instant" });
    position();
    schedulePosition();
    revealUI(card, 0.15, 4);
    revealUI(ring, 0.1);
    if (!previewMotion.matches)
      focusHole.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
    if (target !== previews) target.focus({ preventScroll: true });
    else card.focus({ preventScroll: true });
  }
  $("tutorialExit").onclick = end;
  $("tutorialBack").onclick = () => go(index - 1);
  $("tutorialSkip").onclick = () => go(index + 1);
  // The canvas can remain visible for context, but only the orbit step accepts input there.
  function allowed(node) {
    if (card.contains(node)) return true;
    if (target === previews)
      return previews.contains(node) && !node.closest("button,input,select,label,summary,.quick-sheet");
    return (target.closest(".tile-control") || target).contains(node);
  }
  function guard(ev) {
    if (document.querySelector("dialog[open]") || allowed(ev.target)) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  }
  const capture = { ...opts, passive: false };
  for (const name of [
    "pointerdown",
    "mousedown",
    "touchstart",
    "click",
    "auxclick",
    "dblclick",
    "contextmenu",
    "wheel",
    "dragstart",
    "drop",
  ]) {
    window.addEventListener(name, guard, capture);
  }
  window.addEventListener(
    "keydown",
    (ev) => {
      if (document.querySelector("dialog[open]")) return;
      // Suppress editor shortcuts while retaining native select and button behavior.
      ev.stopImmediatePropagation();
      if (ev.key === "Escape") {
        ev.preventDefault();
        end();
        return;
      }
      if (ev.key === "Tab") {
        ev.preventDefault();
        const controls = [target === previews ? card : target, ...card.querySelectorAll("button:enabled")];
        const i = controls.indexOf(document.activeElement);
        controls[(i + (ev.shiftKey ? -1 : 1) + controls.length) % controls.length].focus({ preventScroll: true });
      } else if (!allowed(ev.target)) ev.preventDefault();
    },
    opts,
  );
  document.addEventListener(
    "click",
    (ev) => {
      const advance = () => {
        const step = index;
        setTimeout(() => {
          if (!lifetime.signal.aborted && step === index && !$("materialPresetDialog").open) go(step + 1);
        }, 0);
      };
      if (target === $("materialPresets")) {
        if (!ev.target.closest("#materialPresetDialog .preset-tile .builtin-preset-card,#loadMaterialPreset"))
          return;
        advance();
      } else if (target !== previews && target.tagName === "BUTTON" && target.contains(ev.target)) {
        advance();
      }
    },
    opts,
  );
  document.addEventListener(
    "change",
    (ev) => {
      if (ev.target === target) go(index + 1);
    },
    opts,
  );
  document.addEventListener(
    "pointerdown",
    (ev) => {
      if (
        target === previews &&
        previews.dataset.view === "three" &&
        previews.contains(ev.target) &&
        !ev.target.closest("button,input,select")
      )
        drag = ev;
    },
    opts,
  );
  document.addEventListener(
    "pointerup",
    (ev) => {
      if (
        drag &&
        drag.pointerId === ev.pointerId &&
        Math.hypot(ev.clientX - drag.clientX, ev.clientY - drag.clientY) > 12
      )
        go(index + 1);
      drag = null;
    },
    opts,
  );
  const resize = new ResizeObserver(schedulePosition);
  resize.observe(previews);
  resize.observe(card);
  lifetime.signal.addEventListener("abort", () => resize.disconnect());
  window.addEventListener("resize", schedulePosition, opts);
  document.addEventListener("scroll", schedulePosition, opts);
  document.addEventListener("transitionend", schedulePosition, opts);
  selectView("converted");
  go(0);
}

// Keep this preference independent of project resets and app versions.
function welcomeFirstVisit() {
  if (preference("welcome", null)) return;
  try {
    if (localStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_BACKUP_KEY)) {
      remember("welcome", "returning");
      return;
    }
  } catch {
    return;
  }
  function show() {
    if (preference("welcome", null) || document.querySelector("dialog[open],#tutorial")) return;
    const welcome = document.createElement("dialog");
    welcome.id = "welcome";
    welcome.setAttribute("aria-labelledby", "welcomeTitle");
    welcome.setAttribute("aria-describedby", "welcomeCopy");
    welcome.innerHTML = `<div aria-hidden="true"></div>
   <h2 id="welcomeTitle">Welcome to CrowTex</h2>
   <p id="welcomeCopy">Learn how to customize a texture, check its seams and preview it in 3D.</p>
   <form method="dialog">
    <button value="tutorial" autofocus>Start tutorial <svg class="icon"><use href="#i-arrow-right"/></svg></button>
    <button value="explore">Explore on my own</button>
   </form>`;
    document.body.append(welcome);
    for (const type of ["leather", "marble", "crystal"]) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 104;
      welcome.firstElementChild.append(canvas);
      void paintThumbnail(
        canvas,
        "surface:" + type,
        () => surfaceThumbnailRecipe(type),
        () => welcome.isConnected,
        materials[type].base,
      );
    }
    function choose(choice) {
      remember("welcome", choice);
      welcome.close();
      welcome.remove();
      if (choice === "tutorial") startTutorial();
    }
    welcome.querySelector("form").onsubmit = (event) => {
      event.preventDefault();
      choose(event.submitter?.value || "explore");
    };
    welcome.oncancel = (event) => {
      event.preventDefault();
      choose("explore");
    };
    welcome.showModal();
    remember("welcome", "shown");
  }
  if (!$("previewStartup")) {
    show();
    return;
  }
  const ready = new MutationObserver(() => {
    if ($("previewStartup")) return;
    ready.disconnect();
    show();
  });
  ready.observe(document.body, { childList: true });
}
