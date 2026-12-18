"use strict";

const lightingPresets = {
  studio: {
    type: "directional",
    color: "#fff0da",
    power: 100,
    ambient: 38,
    fill: 16,
    azimuth: 45,
    elevation: 40,
    distance: 35,
  },
  day: {
    type: "directional",
    color: "#fff7e8",
    power: 145,
    ambient: 48,
    fill: 24,
    azimuth: 35,
    elevation: 65,
    distance: 35,
  },
  overcast: {
    type: "directional",
    color: "#dbe7ff",
    power: 42,
    ambient: 72,
    fill: 30,
    azimuth: 15,
    elevation: 70,
    distance: 35,
  },
  warm: {
    type: "point",
    color: "#ffac69",
    power: 185,
    ambient: 15,
    fill: 12,
    azimuth: 35,
    elevation: 34,
    distance: 28,
  },
  cold: {
    type: "directional",
    color: "#8caaff",
    power: 75,
    ambient: 12,
    fill: 20,
    azimuth: 135,
    elevation: 30,
    distance: 35,
  },
  flashlight: {
    type: "point",
    color: "#fff6e2",
    power: 240,
    ambient: 8,
    fill: 3,
    azimuth: 20,
    elevation: 17,
    distance: 24,
  },
};
function resetCamera(redraw = true) {
  cancelAnimationFrame(cameraTween);
  panOffset = [0, 0, 0];
  if (meshState.cameraMode === "walk") {
    resetWalk();
    return;
  }
  const room = isScene(meshState.type),
    rug =
      meshState.type === "plane" &&
      genActive &&
      projectGenerator().type === "fabric" &&
      fabricLayout(projectGenerator().surfacePattern) === "rug";
  const decal = meshState.type === "plane" && genActive && ["decal","electrical","hardware"].includes(projectGenerator().type);
  const front = decal || (meshState.type === "plane" && genActive && projectGenerator().type === "foliage");
  meshState.yaw = front ? 0 : meshState.type === "corridor" ? 0.22 : rug ? 0.27 : 0.65;
  meshState.pitch = meshState.type === "floorPlane" ? 0.65 : front ? 0 : room ? 0.48 : rug ? 0.23 : 0.32;
  meshState.distance = decal ? 2.35 : front ? 3.2 : room ? sceneDefinitions[meshState.type].distance : rug ? 3.25 : 4.1;
  if (redraw) drawMesh();
}
function syncLight(event) {
  meshState.light = +$("meshLight").value;
  meshState.elevation = +$("lightElevation").value;
  meshState.lightColor = $("lightColor").value;
  meshState.lightType = $("lightType").value;
  meshState.lightPower = +$("lightPower").value / 100;
  meshState.ambient = +$("lightAmbient").value / 100;
  meshState.fill = +$("lightFill").value / 100;
  meshState.lightDistance = +$("lightDistance").value / 10;
  for (const id of ["lightPower", "lightAmbient", "lightFill"]) $(id + "Out").textContent = $(id).value + "%";
  $("meshLightOut").textContent = meshState.light + "°";
  $("lightElevationOut").textContent = meshState.elevation + "°";
  $("lightDistanceOut").textContent = meshState.lightDistance.toFixed(1);
  setDisclosure($("lightDistanceField"), meshState.lightType === "point", !historyRestoring, $("lightType"));
  if (event) requestLightingDraw(event);
  else drawMesh();
}
function applyLighting(name) {
  const p = lightingPresets[name];
  if (!p) return;
  $("lightType").value = p.type;
  $("lightColor").value = p.color;
  $("lightPower").value = p.power;
  $("lightAmbient").value = p.ambient;
  $("lightFill").value = p.fill;
  $("meshLight").value = p.azimuth;
  $("lightElevation").value = p.elevation;
  $("lightDistance").value = p.distance;
  syncLight();
}
function showShadowLight() {
  const selected=$("shadowSource").value;
  for (const panel of document.querySelectorAll("[data-shadow-light]")) {
    const wasHidden=panel.hidden;
    panel.hidden=panel.dataset.shadowLight!==selected;
    if (wasHidden && !panel.hidden && !historyRestoring) revealUI(panel);
  }
}
function syncShadowSources() {
  const select=$("shadowSource"), old=select.value;
  const lamps=meshState.sceneLights ? sceneAtmospheres[meshState.type]?.lamps ?? [] : [];
  select.replaceChildren(new Option("Main light","0"),...lamps.slice(0,3).map((lamp,i)=>{
    const side=Math.abs(lamp.pos[0])>.4 ? (lamp.pos[0]<0?"Left":"Right") :
      Math.abs(lamp.pos[2])>.4 ? (lamp.pos[2]<0?"Back":"Front") : "Center";
    return new Option("Lamp "+(i+1)+" · "+side,String(i+1));
  }));
  if (+old<select.options.length) select.value=old;
  $("shadowSourceField").hidden=!lamps.length;
  showShadowLight();
}
function syncAtmosphereTab() {
  syncShadowSources();
  const b = document.querySelector('[data-light-tab="atmosphere"]'),
    scene = isScene(meshState.type);
  b.hidden = !scene;
  b.parentElement.style.gridTemplateColumns = "repeat(" + (scene ? 3 : 2) + ",minmax(0,1fr))";
  if (!scene && b.getAttribute("aria-pressed") === "true") {
    document
      .querySelectorAll("[data-light-tab]")
      .forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.lightTab === "key")));
    document.querySelectorAll("[data-light-pane]").forEach((x) => (x.hidden = x.dataset.lightPane !== "key"));
  }
}
function syncReliefControls() {
  const parallax = meshState.reliefMode === "parallax";
  $("parallaxHint").hidden = !parallax;
  $("parallaxHint").textContent = isCardMesh(meshState.type)
    ? "Foliage cards use normal maps for relief."
    : "Parallax shows relief on the surface while keeping the silhouette fixed.";
  $("meshDetail").disabled = parallax;
}
function syncScenePins() {
  syncAtmosphereTab();
  syncReliefControls();
  $("meshRepeat").disabled = isCardMesh(meshState.type);
  $("meshRepeat").title = isCardMesh(meshState.type) ? "Foliage cards use clamped UVs" : "";
  syncPrecise();
  $("sceneSurfaces").hidden = !isScene(meshState.type);
  $("sceneCamera").hidden = !isScene(meshState.type);
  for (const [surface, id] of [
    ["wall", "pinWalls"],
    ["floor", "pinFloor"],
  ]) {
    const pinned = scenePins[surface],
      label = surface === "wall" ? "walls" : "floor";
    $(id).querySelector("span").textContent = pinned ? "Unpin " + label : "Pin " + label;
    $(id).setAttribute("aria-pressed", String(!!pinned));
    $(id).title = pinned ? pinned.name : "Pin current material on " + label;
  }
  const text = [];
  if (scenePins.wall) text.push("Walls: " + scenePins.wall.name);
  if (scenePins.floor) text.push("Floor: " + scenePins.floor.name);
  $("scenePinHint").textContent = text.length
    ? text.join(" · ")
    : "Pin a surface to keep its current material while you edit another.";
}
function setPreviewTab(name) {
  if (name !== "post") lastSettingsTab = name;
  const changed = previewTab !== name;
  previewTab = name;
  document
    .querySelectorAll("[data-preview-tab]")
    .forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.previewTab === name)));
  document.querySelectorAll("[data-preview-pane]").forEach((x) => {
    x.hidden = x.dataset.previewPane !== name;
    if (changed && !x.hidden) revealUI(x);
  });
  document.querySelector(".settings-grid").scrollTop = 0;
  syncViewportTools();
}
// Lighting edits reuse the current material. Redraw at most once per display
// frame and drop any old transition that would hide live rotation feedback.
let environmentFrame = 0, environmentAnimating = false, environmentTime = 0;
function advanceEnvironment(time) {
  const targetYaw = +$("reflectionYaw").value, targetPitch = +$("reflectionPitch").value;
  const [yaw, pitch] = displayedSkyAngles;
  const dx = mod(targetYaw - yaw + 180, 360) - 180, dy = targetPitch - pitch;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < .045) {
    environmentAnimating = false;
    displayedSkyAngles = [targetYaw, targetPitch];
    return;
  }
  // Time-based response avoids stepping on coarse mobile sliders. Limit
  // progress after a slow texture decode so the first frame cannot teleport.
  const elapsed = clamp(time - environmentTime, 1, 32);
  const weight = 1 - Math.exp(-elapsed / 38);
  displayedSkyAngles = [mod(yaw + dx * weight, 360), pitch + dy * weight];
  environmentTime = time;
}
function requestEnvironmentDraw() {
  if (environmentFrame || historyRestoring || $("previews").dataset.view !== "three") return;
  environmentFrame = requestAnimationFrame(time => {
    environmentFrame = 0;
    if (historyRestoring || $("previews").dataset.view !== "three") {
      environmentAnimating = false;
      return;
    }
    if (environmentAnimating) advanceEnvironment(time);
    const stage = $("meshCanvas").parentElement;
    cancelStageFade(stage);
    drawMesh();
    if (environmentAnimating) requestEnvironmentDraw();
  });
}
async function switchSkybox(target) {
  const change = skySwitch = { target };
  if (liveSky?.skybox === target) {
    skySwitch = null;
    return;
  }
  await loadSkybox(target);
  if (change !== skySwitch) return;
  requestAnimationFrame(() => {
    if (change !== skySwitch) return;
    skySwitch = null;
    if (historyRestoring || $("previews").dataset.view !== "three" || $("skyboxPreset").value !== target) return;
    const canvas = () => $("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas");
    const snapshot = environmentAnimating ? null : capturePreviewTransition(canvas(), true);
    drawMesh();
    finishPreviewTransition(canvas(), snapshot, 420);
  });
}
// Keep range feedback live, but never ray trace each intermediate slider position.
// A quiet period also covers keyboard repeats and forwarded quick-menu inputs.
let lightingSettle = 0;
function requestLightingDraw(event) {
  if (historyRestoring || $("previews").dataset.view !== "three") return;
  const {id, type} = event.target;
  const changesRays = ["meshLight", "lightElevation", "lightDistance", "shadowBias", "shadowSoftness", "postAORadius"].includes(id)
    || /^lamp[123]ShadowSoftness$/.test(id);
  const software = !renderer && (type === "range" || type === "color");
  if (changesRays || software) {
    clearTimeout(lightingSettle);
    lightingSettle = setTimeout(() => {
      lightingSettle = 0;
      requestEnvironmentDraw();
    }, 140);
    if (software) return;
  }
  requestEnvironmentDraw();
}
function zoomMeshWheel(ev) {
  if (ev.target.closest("#cameraNavigation,#cameraStepTools,.quick-sheet,#meshToolbar")) return;
  ev.preventDefault();
  if (meshState.cameraMode === "walk") return;
  focusZoom($("meshCanvas").parentElement, ev.clientX, ev.clientY, meshState.distance * Math.exp(ev.deltaY * 0.001));
  requestViewDraw();
}
function initMeshControls() {
  initMaterialMotion();
  syncAtmosphereTab();
  $("meshProjection").addEventListener("input", () => {
    meshState.projection = $("meshProjection").value;
    drawMesh();
  });
  $("meshFov").addEventListener("input", (event) => {
    meshState.fov = +event.target.value;
    $("meshFovOut").textContent = meshState.fov + "°";
    event.target.setAttribute("aria-valuetext", meshState.fov + " degrees");
    drawMesh();
  });
  $("meshAngleStep").addEventListener("input", () => {
    meshState.angleStep = +$("meshAngleStep").value;
    syncCameraTools();
  });
  $("meshSnap").addEventListener("input", () => {
    meshState.snap = $("meshSnap").checked;
  });
  for (const b of document.querySelectorAll("[data-camera-axis]")) {
    b.addEventListener("click", () => snapCameraAxis(b.dataset.cameraAxis));
    b.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        snapCameraAxis(b.dataset.cameraAxis);
      }
    });
  }
  for (const b of document.querySelectorAll("[data-standard-view]"))
    b.addEventListener("click", () => {
      snapCameraAxis(b.dataset.standardView);
      $("standardViews").open = false;
    });
  for (const b of document.querySelectorAll("[data-camera-step]"))
    b.addEventListener("click", () => stepCamera(b.dataset.cameraStep));
  $("cameraIso").addEventListener("click", () => {
    stopCameraSpin();
    meshState.projection = "orthographic";
    easeCamera(Math.PI / 4, Math.atan(1 / Math.sqrt(2)));
  });
  const c = $("meshCanvas").parentElement;
  let lastPinch = 0;
  initViewportTools(c);
  for (const b of document.querySelectorAll("[data-preview-tab]"))
    b.addEventListener("click", () => setPreviewTab(b.dataset.previewTab));
  for (const b of document.querySelectorAll("[data-light-tab]"))
    b.addEventListener("click", () => {
      const name = b.dataset.lightTab;
      document
        .querySelectorAll("[data-light-tab]")
        .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      document.querySelectorAll("[data-light-pane]").forEach((x) => {
        const wasHidden = x.hidden;
        x.hidden = x.dataset.lightPane !== name;
        if (wasHidden && !x.hidden) revealUI(x);
      });
    });
  const wall = $("decalWall"), quickWall = $("quickWall");
  quickWall.replaceChildren(...Array.from(wall.options, option => option.cloneNode(true)));
  quickWall.addEventListener("change", () => {
    wall.value = quickWall.value;
    wall.dispatchEvent(new Event("change", { bubbles: true }));
  });
  wall.addEventListener("change", () => drawMesh());
  $("meshSelect").addEventListener("change", (ev) => {
    if (ev.isTrusted) decalFromCube = false;
    if (ev.isTrusted && fabricPreviewReturn) {
      delete fabricPreviewReturn.mesh;
      delete fabricPreviewReturn.camera;
    }
    meshState.type = $("meshSelect").value;
    if (!isScene(meshState.type) && meshState.cameraMode === "walk") setCameraMode("orbit");
    syncScenePins();
    resetCamera(false);
    updateMaterialView();
  });
  $("sceneTarget").addEventListener("change", () => {
    meshState.sceneTarget = $("sceneTarget").value;
    drawMesh();
  });
  for (const [surface, id] of [
    ["wall", "pinWalls"],
    ["floor", "pinFloor"],
  ])
    $(id).addEventListener("click", () => {
      if (queued) {
        queued = false;
        render();
      }
      scenePins[surface] = scenePins[surface] ? null : getPreviewMaterial();
      syncScenePins();
      drawMesh();
    });
  $("previewMode").addEventListener("change", () => {
    meshState.mode = $("previewMode").value;
    syncOutputLook();
    drawMesh();
  });
  $("meshRepeat").addEventListener("input", () => {
    meshState.repeat = +$("meshRepeat").value;
    $("meshRepeatOut").textContent = meshState.repeat + "×";
    queueMeshUpdate(true);
  });
  const syncAtmosphere = event => {
    meshState.sceneLights = $("sceneLights").checked;
    syncShadowSources();
    meshState.sceneFog = $("sceneFog").checked;
    meshState.lampPower = +$("lampPower").value / 100;
    meshState.fogDensity = +$("fogDensity").value / 100;
    meshState.fogColor = $("fogColor").value;
    $("lampPowerOut").textContent = $("lampPower").value + "%";
    $("fogDensityOut").textContent = $("fogDensity").value + "%";
    document.body.style.setProperty("--walk-fog", meshState.sceneFog ? meshState.fogColor : "#121416");
    requestLightingDraw(event);
  };
  for (const id of ["sceneLights", "sceneFog", "lampPower", "fogDensity", "fogColor"])
    $(id).addEventListener("input", syncAtmosphere);
  $("shadowSource").addEventListener("change",showShadowLight);
  const syncShadow = event => {
    meshState.shadowEnabled = $("castShadows").checked;
    meshState.aoEnabled = $("enableAO").checked;
    meshState.shadowStrength = +$("shadowStrength").value / 100;
    meshState.shadowSoftness = +$("shadowSoftness").value / 100;
    meshState.aoStrength = +$("aoStrength").value / 100;
    meshState.shadowBias=.0005+.018*$("shadowBias").value/100;
    meshState.specularStrength=$("specularOcclusion").checked ? +$("specularStrength").value/100 : 0;
    meshState.lampShadows=[1,2,3].map(i=>({
      strength:$("lamp"+i+"CastShadows").checked ? +$("lamp"+i+"ShadowStrength").value/100 : 0,
      softness:+$("lamp"+i+"ShadowSoftness").value/100,
    }));
    for (const input of document.querySelectorAll('[data-light-pane="shadow"] input[type="range"]')) {
      $(input.id+"Out").textContent=input.value+"%";
      const toggle=input.closest("[data-shadow-light]")?.querySelector('input[type="checkbox"]');
      input.disabled=toggle ? !toggle.checked : input.id==="specularStrength" ? !$("specularOcclusion").checked :
        input.id==="aoStrength" && !meshState.aoEnabled;
    }
    requestLightingDraw(event);
  };
  for (const id of ["castShadows", "enableAO", "shadowStrength", "shadowSoftness", "aoStrength", ...Object.keys(shadowControlDefaults)])
    $(id).addEventListener("input", syncShadow);
  const relief = () => {
    meshState.reliefMode = $("meshReliefMode").value;
    syncReliefControls();
    meshState.displacement = +$("meshDisplacement").value / 100;
    meshState.quality = +$("meshDetail").value;
    meshState.normalInfluence = +$("previewNormal").value / 100;
    meshState.wire = $("meshWire").checked;
    $("meshDisplacementOut").textContent = $("meshDisplacement").value + "%";
    $("previewNormalOut").textContent = $("previewNormal").value + "%";
    requestViewDraw();
  };
  for (const id of ["meshReliefMode", "meshDisplacement", "meshDetail", "previewNormal", "meshWire"])
    $(id).addEventListener("input", (ev) => {
      if (id === "meshDetail" && ev.isTrusted && fabricPreviewReturn) delete fabricPreviewReturn.quality;
      relief();
    });
  $("reliefReset").addEventListener("click", () => {
    if (fabricPreviewReturn) delete fabricPreviewReturn.quality;
    $("meshReliefMode").value = "mesh";
    $("meshDisplacement").value = 16;
    $("meshDetail").value = 32;
    $("previewNormal").value = 100;
    $("meshWire").checked = false;
    relief();
  });
  $("studioReflections").addEventListener("input", event => {
    $("studioReflectionsOut").textContent = $("studioReflections").value + "%";
    requestLightingDraw(event);
  });
  for (const id of ["skyboxPreset", "showSkybox", "skyOnly", "skyShadows", "skyPower", "skyBlur", "reflectionYaw", "reflectionPitch"])
    $(id).addEventListener("input", event => {
      $("skyOnlyField").hidden = $("skyPowerField").hidden = $("skyboxPreset").value === "studio";
      const preset = $("skyboxPreset").value;
      $("skyShadowField").hidden = !skyDiscRadius[preset];
      $("skyShadowLabel").textContent = preset === "night" ? "Moon shadows" : "Sun shadows";
      $("skyPowerOut").textContent = $("skyPower").value + "%";
      $("skyBlurField").hidden = $("skyboxPreset").value === "studio" || !$("showSkybox").checked;
      $("skyBlurOut").textContent = $("skyBlur").value + "%";
      $("reflectionYawOut").textContent = $("reflectionYaw").value + "°";
      $("reflectionPitchOut").textContent = $("reflectionPitch").value + "°";
      if (id === "skyboxPreset") {
        if (historyRestoring || $("previews").dataset.view !== "three") skySwitch = null;
        else switchSkybox($("skyboxPreset").value);
        return;
      }
      if (historyRestoring) environmentAnimating = false;
      else if ((id === "reflectionYaw" || id === "reflectionPitch") && displayedSkyAngles &&
               !previewMotion.matches && $("previews").dataset.view === "three") {
        if (!environmentAnimating) environmentTime = performance.now() - 8;
        environmentAnimating = true;
      }
      if (id === "skyPower" || id === "skyBlur") requestLightingDraw(event);
      else requestEnvironmentDraw();
    });
  $("lightPreset").addEventListener("change", () => applyLighting($("lightPreset").value));
  for (const id of [
    "meshLight",
    "lightElevation",
    "lightColor",
    "lightPower",
    "lightAmbient",
    "lightFill",
    "lightType",
    "lightDistance",
  ])
    $(id).addEventListener("input", event => {
      $("lightPreset").value = "custom";
      syncLight(event);
    });
  $("meshSpin").addEventListener("input", () => {
    meshState.spin = $("meshSpin").checked;
    startMeshSpin();
  });
  $("meshReset").addEventListener("click", resetCamera);
  c.addEventListener("pointerdown", (ev) => {
    if (
      ev.target.closest("#walkHUD button,#walkStick,#meshToolbar,#cameraNavigation,#cameraStepTools,.quick-sheet")
    )
      return;
    if (meshState.cameraMode === "walk" && ev.pointerType === "mouse") return;
    cancelAnimationFrame(cameraTween);
    c.setPointerCapture(ev.pointerId);
    meshState.orbitDrag = {
      tool: ev.altKey ? "light" : ev.button === 1 ? "pan" : viewTool,
      environmentYaw: +$("reflectionYaw").value,
      x: ev.clientX,
      y: ev.clientY,
      yaw: meshState.yaw,
      pitch: meshState.pitch,
    };
    meshState.activePointers.set(ev.pointerId, [ev.clientX, ev.clientY]);
    if (meshState.activePointers.size === 2) {
      const [a, b] = [...meshState.activePointers.values()];
      lastPinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
    }
  });
  c.addEventListener("pointermove", (ev) => {
    if (meshState.cameraMode === "walk" && ev.pointerType === "mouse") return;
    const old = meshState.activePointers.get(ev.pointerId);
    if (!old) return;
    const now = [ev.clientX, ev.clientY];
    meshState.activePointers.set(ev.pointerId, now);
    if (meshState.cameraMode === "walk") {
      if (meshState.activePointers.size === 1) {
        meshState.walkYaw -= (now[0] - old[0]) * 0.006;
        meshState.walkPitch = clamp(meshState.walkPitch - (now[1] - old[1]) * 0.006, -1.3, 1.3);
      }
      requestViewDraw();
      return;
    }
    if (meshState.activePointers.size === 1) {
      const drag = meshState.orbitDrag;
      if (drag?.tool === "pan") movePivot(now[0] - old[0], now[1] - old[1], c);
      else if (drag?.tool === "zoom")
        focusZoom(c, drag.x, drag.y, meshState.distance * Math.exp((now[1] - old[1]) * 0.009));
      else if (drag?.tool === "light") {
        const rot = $("reflectionYaw");
        rot.value = mod(drag.environmentYaw + now[0] - drag.x, 360);
        rot.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      } else if (drag) {
        const step = (meshState.angleStep * Math.PI) / 180,
          snap = meshState.snap || ev.shiftKey,
          yaw = drag.yaw - (now[0] - drag.x) * 0.009,
          pitch = drag.pitch + (now[1] - drag.y) * 0.009;
        meshState.yaw = snap ? Math.round(yaw / step) * step : yaw;
        meshState.pitch = clamp(snap ? Math.round(pitch / step) * step : pitch, -Math.PI / 2, Math.PI / 2);
        // Discard overshoot so reversing the drag leaves the pole immediately.
        if (Math.abs(pitch) > Math.PI / 2) {
          drag.pitch = meshState.pitch;
          drag.y = now[1];
        }
      }
    } else if (meshState.activePointers.size === 2) {
      const [a, b] = [...meshState.activePointers.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastPinch > 0 && d > 0) meshState.distance = clampOrbitZoom((meshState.distance * lastPinch) / d);
      lastPinch = d;
    }
    requestViewDraw();
  });
  c.addEventListener("click", (ev) => {
    if (
      meshState.cameraMode === "walk" &&
      desktopWalk() &&
      !ev.target.closest("#walkHUD button,#walkStick,#meshToolbar,#cameraNavigation,#cameraStepTools,.quick-sheet")
    )
      captureWalkMouse();
  });
  document.addEventListener("pointerlockchange", () => {
    walkLockPending = false;
    walkLookFallback = false;
    if (document.pointerLockElement !== c) meshState.walkKeys.clear();
    else if (meshState.cameraMode !== "walk") document.exitPointerLock?.();
    syncWalkLookHint();
  });
  document.addEventListener("pointerlockerror", () => {
    if (walkLockPending) {
      walkLockPending = false;
      walkLookFallback = meshState.cameraMode === "walk";
      syncWalkLookHint();
    }
  });
  document.addEventListener("mousemove", (ev) => {
    if (meshState.cameraMode === "walk" && document.pointerLockElement === c)
      applyMouseLook(ev.movementX, ev.movementY);
    else if (meshState.cameraMode === "walk" && walkLookFallback && c.contains(ev.target))
      applyMouseLook(ev.movementX, ev.movementY);
  });
  c.addEventListener("contextmenu", (ev) => {
    if (meshState.cameraMode === "walk") ev.preventDefault();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    c.addEventListener(event, (ev) => {
      meshState.activePointers.delete(ev.pointerId);
      const remaining = [...meshState.activePointers.values()][0];
      meshState.orbitDrag = remaining
        ? { tool: viewTool, x: remaining[0], y: remaining[1], yaw: meshState.yaw, pitch: meshState.pitch,
            environmentYaw: +$("reflectionYaw").value }
        : null;
      lastPinch = 0;
    });
  c.addEventListener("wheel",zoomMeshWheel,{passive:false});
  $("meshCanvas").addEventListener("webglcontextlost", (ev) => {
    ev.preventDefault();
    renderer = null;
    meshUnsupported = true;
    drawSoftwareMesh();
  });
  $("meshCanvas").addEventListener("webglcontextrestored", () => {
    renderer = null;
    meshUnsupported = false;
    refreshMeshTextures();
    drawMesh();
  });
  if ("ResizeObserver" in window) new ResizeObserver(() => drawMesh()).observe(c);
  else window.addEventListener("resize", drawMesh);
  syncScenePins();
  syncLight();
  initWalkControls();
}

/* CPU rasterizer fallback for browsers without WebGL. Uses the same meshes,
   depth-tested perspective, tangent-space normal and roughness shading. */
