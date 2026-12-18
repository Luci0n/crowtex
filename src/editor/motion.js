"use strict";

const DEFAULT_RESOLUTION = 512,
  PREVIEW_MAX = 512,
  MAX_RESOLUTION = 2048;
let renderedTarget = 0,
  renderedFull = false,
  fullRendering = false;
let cueHideTimer = 0,
  lastRenderMs = 0,
  lastMeshMs = 0,
  meshUpdateQueued = false,
  mapUpdateQueued = false,
  previewWorkerBusy = false,
  renderSequence = 0;
let startupCover = $("previewStartup");
let startupUIReady = false;
// The first preview can finish before deferred scripts build the workspace.
document.addEventListener("DOMContentLoaded", () => {
  afterPaint(() => {
    startupUIReady = true;
    finishRenderHint();
  });
}, { once: true });
function showRenderHint(label) {
  if (startupCover) return;
  clearTimeout(cueHideTimer);
  const el = $("renderHint"),
    text = $("renderHintText");
  if (text.textContent !== label) text.textContent = label;
  el.dataset.busy = "true";
}
function finishRenderHint() {
  if (queued || fullRendering || meshUpdateQueued || mapUpdateQueued || previewWorkerBusy) return;
  // Keep the cover through the first map or mesh draw, including worker retries.
  if (startupUIReady && startupCover && renderedTarget) {
    const cover = startupCover;
    startupCover = null;
    cover.style.pointerEvents = "none";
    if (previewMotion.matches || !cover.animate) cover.remove();
    else
      cover.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 210, easing: "ease-out" }).finished.then(
        () => cover.remove(),
        () => cover.remove(),
      );
  }
  clearTimeout(cueHideTimer);
  cueHideTimer = setTimeout(() => {
    if (!queued && !fullRendering && !meshUpdateQueued && !mapUpdateQueued && !previewWorkerBusy)
      $("renderHint").dataset.busy = "false";
  }, 160);
}
function afterPaint(fn) {
  requestAnimationFrame(() => requestAnimationFrame(fn));
}
// Presentation-only snapshots: the texture and exported maps always contain the final pixels.
let previewFrames = new WeakMap();
const previewFades = new Map();
const previewMotion = matchMedia("(prefers-reduced-motion: reduce)");
const uiFades = new Map(),
  uiDisclosures = new Map();
const disclosureSpacing = [
  "paddingTop",
  "paddingBottom",
  "borderTopWidth",
  "borderBottomWidth",
  "marginTop",
  "marginBottom",
];
function measureDisclosure(node) {
  const style = getComputedStyle(node);
  return {
    height: node.getBoundingClientRect().height + "px",
    opacity: style.opacity,
    ...Object.fromEntries(disclosureSpacing.map((key) => [key, style[key]])),
  };
}
const closedDisclosure = {
  height: "0px",
  opacity: 0,
  ...Object.fromEntries(disclosureSpacing.map((key) => [key, "0px"])),
};
function finishDisclosure(node, visible) {
  const current = uiDisclosures.get(node);
  uiDisclosures.delete(node);
  current?.animation.cancel();
  delete node.dataset.uiDisclosure;
  node.hidden = !visible;
  node.inert = !visible;
}
function finishDisclosureAnimations() {
  for (const [node, state] of uiDisclosures) finishDisclosure(node, state.visible);
}
function setDisclosure(node, visible, animate = false, trigger = null) {
  const current = uiDisclosures.get(node);
  if (visible === (current?.visible ?? !node.hidden)) return;
  if (!visible && trigger && node.contains(document.activeElement)) trigger.focus({ preventScroll: true });
  if (!animate || previewMotion.matches || !node.animate || !node.parentElement?.getClientRects().length) {
    finishDisclosure(node, visible);
    return;
  }
  const from = node.hidden ? closedDisclosure : measureDisclosure(node);
  if (current) finishDisclosure(node, true);
  uiFades.get(node)?.cancel();
  node.hidden = false;
  node.inert = !visible;
  const to = visible ? measureDisclosure(node) : closedDisclosure;
  if (from.height === to.height) {
    finishDisclosure(node, visible);
    return;
  }
  node.dataset.uiDisclosure = "";
  const animation = node.animate([from, to], {
    duration: visible ? 225 : 190,
    easing: "cubic-bezier(.2,.75,.28,1)",
    fill: "both",
  });
  const state = { animation, visible };
  uiDisclosures.set(node, state);
  animation.finished.then(
    () => {
      if (uiDisclosures.get(node) === state) finishDisclosure(node, visible);
    },
    () => {},
  );
}
function revealUI(node, opacity = 0.68, offset = 0, slide = 0) {
  if (previewMotion.matches || !node?.animate || node.hidden) return;
  uiFades.get(node)?.cancel();
  const panel = node.matches(
    "[data-inspector],[data-gen-pane],[data-layer-pane],[data-map-pane],[data-preview-pane],[data-light-pane],[data-palette-pane]",
  );
  const frames = [{ opacity: panel ? 0.12 : opacity }, { opacity: 1 }];
  // Individual translate leaves layout, scroll position and other transforms intact.
  if (slide || offset || panel) {
    frames[0].translate = slide + "px " + (offset || (!slide && panel ? 6 : 0)) + "px";
    frames[1].translate = "0px 0px";
  }
  const animation = node.animate(frames, {
    duration: panel || slide ? 255 : 210,
    easing: "cubic-bezier(.22,.74,.22,1)",
  });
  uiFades.set(node, animation);
  const cleanup = () => {
    if (uiFades.get(node) === animation) uiFades.delete(node);
  };
  animation.onfinish = cleanup;
  animation.oncancel = cleanup;
}
function clearPreviewFades() {
  for (const { overlay, animation } of previewFades.values()) {
    animation.cancel();
    overlay.remove();
  }
  previewFades.clear();
}
previewMotion.addEventListener("change", () => {
  finishDisclosureAnimations();
  clearPreviewFades();
  for (const animation of uiFades.values()) animation.cancel();
  uiFades.clear();
  previewFrames = new WeakMap();
});
window.addEventListener("resize", clearPreviewFades);
function rememberPreviewFrame(canvas) {
  canvas.dataset.previewReady = "true";
  if (previewMotion.matches || !canvas.width || !canvas.height) return;
  let frame = previewFrames.get(canvas);
  if (!frame) {
    frame = document.createElement("canvas");
    previewFrames.set(canvas, frame);
  }
  const scale = Math.min(1, 1024 / Math.max(canvas.width, canvas.height));
  const width = Math.max(1, Math.round(canvas.width * scale)),
    height = Math.max(1, Math.round(canvas.height * scale));
  if (frame.width !== width || frame.height !== height) {
    frame.width = width;
    frame.height = height;
  }
  const ctx = frame.getContext("2d");
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(canvas, 0, 0, width, height);
}
function cancelStageFade(stage) {
    const fade = previewFades.get(stage);
    if (fade) {
      fade.animation.cancel();
      fade.overlay.remove();
      previewFades.delete(stage);
    }
}
function capturePreviewTransition(canvas, cached = false) {
  if (startupCover || previewMotion.matches || !canvas.dataset.previewReady || !canvas.animate) return null;
  const stage = canvas.parentElement,
    rect = canvas.getBoundingClientRect(),
    bounds = stage.getBoundingClientRect();
  const width = stage.clientWidth,
    height = stage.clientHeight,
    previous = cached ? previewFrames.get(canvas) : canvas;
  if (!previous || !rect.width || !rect.height || !width || !height) return null;
  const overlay = document.createElement("canvas"),
    scale = Math.min(devicePixelRatio || 1, 2, 1024 / Math.max(width, height));
  overlay.className = "preview-crossfade";
  overlay.setAttribute("aria-hidden", "true");
  overlay.width = Math.max(1, Math.round(width * scale));
  overlay.height = Math.max(1, Math.round(height * scale));
  Object.assign(overlay.style, {
    left: stage.scrollLeft + "px",
    top: stage.scrollTop + "px",
    width: width + "px",
    height: height + "px",
  });
  const ctx = overlay.getContext("2d"),
    x = rect.left - bounds.left - stage.clientLeft,
    y = rect.top - bounds.top - stage.clientTop;
  ctx.scale(overlay.width / width, overlay.height / height);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = getComputedStyle(stage).backgroundColor;
  ctx.fillRect(0, 0, width, height);
  // The cached 3D frame contains only the mesh. Composite its separate
  // sky canvas before the mesh so the fade never exposes the dark stage.
  if (cached) {
    const sky = $("meshSkybox");
    if (!sky.hidden) {
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(sky, 0, 0, width, height);
      ctx.imageSmoothingEnabled = false;
    }
  } else {
    // Match the transparency checker behind 2D textures without changing their alpha.
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, rect.width, rect.height);
    ctx.clip();
    ctx.fillStyle = "#151515";
    ctx.fillRect(x, y, rect.width, rect.height);
    ctx.fillStyle = "#202020";
    for (
      let row = Math.max(0, Math.floor(-y / 8));
      row < Math.min(Math.ceil(rect.height / 8), Math.ceil((height - y) / 8));
      row++
    )
      for (
        let col = Math.max(0, Math.floor(-x / 8));
        col < Math.min(Math.ceil(rect.width / 8), Math.ceil((width - x) / 8));
        col++
      )
        if ((row + col) % 2 === 0) ctx.fillRect(x + col * 8, y + row * 8, 8, 8);
    ctx.restore();
  }
  ctx.drawImage(previous, x, y, rect.width, rect.height);
  const active = previewFades.get(stage);
  if (active) {
    const old = active.overlay.getBoundingClientRect();
    ctx.globalAlpha = Number(getComputedStyle(active.overlay).opacity);
    ctx.drawImage(
      active.overlay,
      old.left - bounds.left - stage.clientLeft,
      old.top - bounds.top - stage.clientTop,
      old.width,
      old.height,
    );
    active.animation.cancel();
    active.overlay.remove();
    previewFades.delete(stage);
  }
  return { stage, overlay };
}
function finishPreviewTransition(canvas, snapshot, duration = 240) {
  canvas.dataset.previewReady = "true";
  if (!snapshot || previewMotion.matches) return;
  const { stage, overlay } = snapshot;
  stage.append(overlay);
  const animation = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration,
    easing: "ease-out",
    fill: "forwards",
  });
  const fade = { overlay, animation };
  previewFades.set(stage, fade);
  const cleanup = () => {
    overlay.remove();
    if (previewFades.get(stage) === fade) previewFades.delete(stage);
  };
  animation.onfinish = cleanup;
  animation.oncancel = cleanup;
}
