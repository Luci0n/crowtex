"use strict";

const layerChannels = {color:"Base color",height:"Height",normal:"Normal",roughness:"Roughness",
  metallic:"Metallic",occlusion:"Ambient occlusion",emission:"Emission",opacity:"Opacity",thickness:"Thickness",materialId:"Material ID"};
const layerValueDefaults={roughness:50,metallic:100,emission:100};
function syncContactControl(layer) {
  const placed=layer.type==="placed";
  const field=placed ? $("placement-contact")?.closest(".field") : $("layerContactField");
  if (!field) return;
  const contributes=key=>!layer.excludedMaps?.includes(key) && layer.mapStrength?.[key]!==0;
  field.hidden=(!placed && layer.type!=="ivy") || !layerContactGain(layer) ||
    !(contributes("color") || contributes("occlusion"));
  field.title="Shadows on the base color and ambient occlusion maps around raised edges";
}
function syncMapRows(choices,layer,target,refresh) {
  const setting=choices.dataset.mode==="values";
  if (!choices.children.length) {
    for (const [key,title] of Object.entries(layerChannels)) {
      const row=document.createElement("div"), label=document.createElement("label"), box=document.createElement("input");
      box.type="checkbox";
      box.value=key;
      label.append(box,title);
      row.append(label);
      box.onchange=()=>{
        const current=target();
        if (!current) return;
        historyCommit();
        if (choices.dataset.mode==="values") {
          if (box.checked) (current.mapValues??={})[key]=layerValueDefaults[key];
          else {
            delete current.mapValues[key];
            if (!Object.keys(current.mapValues).length) delete current.mapValues;
          }
        } else {
          const off=Array.from(choices.querySelectorAll("input[type=checkbox]:not(:checked)"),el=>el.value);
          if (off.length) current.excludedMaps=off;
          else delete current.excludedMaps;
        }
        refresh(current);
        genChange();
        historyCommit();
      };
      if (key!=="materialId") {
        const slider=document.createElement("input"), number=document.createElement("input");
        slider.type="range";
        number.type="number";
        number.inputMode="numeric";
        for (const field of [slider,number]) {
          field.min="0"; field.max="100"; field.step="1";
          field.dataset.channel=key;
          field.setAttribute("aria-label",title+" influence in percent"+(field===number?" exact value":""));
          field.oninput=()=>{
            const current=target();
            if (!current || !field.validity.valid || !field.value) return;
            const prop=choices.dataset.mode==="values"?"mapValues":"mapStrength";
            const next={...current[prop],[key]:+field.value};
            if (prop==="mapStrength" && +field.value===100) delete next[key];
            if (Object.keys(next).length) current[prop]=next;
            else delete current[prop];
            refresh(current);
            genChange();
          };
          field.onchange=()=>{refresh(target());historyCommit();};
          row.append(field);
        }
        number.onblur=()=>{if(target()) refresh(target());};
        row.append("%");
      } else {
        const hint=document.createElement("small");
        hint.textContent="On / off";
        row.append(hint);
      }
      choices.append(row);
    }
  }
  let count=0, total=0, adjusted=false;
  for (const row of choices.children) {
    const box=row.querySelector("input"), key=box.value, amount=layer.mapStrength?.[key]??100;
    const enabled=!layer.excludedMaps?.includes(key);
    const applicable=layer.type==="placed" || (key!=="thickness" &&
      (key!=="opacity" || layer.extendOpacity || (layer.type==="frost" && layer.pattern==="ferns" && ["glass","window","door"].includes(gen.type))));
    if (applicable) {
      total++;
      if (enabled && amount) count++;
      if (enabled && amount>0 && amount<100) adjusted=true;
    }
    row.hidden=!applicable || (setting && !Object.hasOwn(layerValueDefaults,key));
    box.checked=setting ? layer.mapValues?.[key]!=null : enabled;
    box.disabled=setting && (!enabled || !amount);
    const value=setting ? layer.mapValues?.[key] : amount;
    for(const field of row.querySelectorAll("[data-channel]")) {
      field.disabled=box.disabled || !box.checked;
      const exact=field.type==="number";
      field.setAttribute("aria-label",layerChannels[key]+(setting?" value":" influence")+" in percent"+(exact?" exact value":""));
      if (exact) field.placeholder="Auto";
      if(field!==document.activeElement || !exact) field.value=value??(exact?"":layerValueDefaults[key]??0);
    }
  }
  return {count,total,adjusted};
}
function syncLayerChannels(layer) {
  const choices=$("channelChoices"), modes=$("channelMode").children;
  const setting=choices.dataset.mode==="values";
  for (const [i,button] of Array.from(modes).entries()) {
    button.setAttribute("aria-pressed",String(setting===(i===1)));
    button.onclick=()=>{
      choices.dataset.mode=i?"values":"influence";
      syncLayerChannels(gen.layers[selectedLayer]);
      revealUI(choices);
    };
  }
  syncContactControl(layer);
  const {count,total,adjusted:partial}=syncMapRows(choices,layer,()=>gen.layers[selectedLayer],syncLayerChannels);
  const adjusted=partial || !!layer.mapValues;
  $("channelHelp").textContent=setting
    ? finishWarning(layer.mapValues) || "Check a map to set a value. Uncheck for Auto. Disabled maps need influence above 0%."
    : "Choose how strongly this layer affects each map.";
  $("channelCount").textContent=(adjusted?"Custom · ":"")+(count===total?"All maps":count+" / "+total);
}

function setLayerPage(name) {
  layerPage = name;
  document
    .querySelectorAll("[data-layer-page]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.layerPage === name)));
  document.querySelectorAll("[data-layer-pane]").forEach((b) => {
    const wasHidden = b.hidden;
    b.hidden = b.dataset.layerPane !== name;
    if (wasHidden && !b.hidden) revealUI(b);
  });
  if (!desktopInspector()) document.querySelector(".settings-grid").scrollTop = 0;
}
function refreshGeometryMaskUI() {
  const mode = $("layerMaskMode").value;
  $("layerGeometrySettings").hidden = mode === "none";
  $("layerMaskRadiusField").hidden = !["convex", "cavity"].includes(mode);
  for (const k of ["Threshold", "Falloff", "Radius"])
    $("layerMask" + k + "Out").textContent = $("layerMask" + k).value + (k === "Radius" ? "" : "%");
}
function refreshPaintFinish(l) {
  const slot=$("layerFinish").value;
  for (const channel of ["Metallic","Roughness"]) {
    const id="layerPaint"+channel;
    $(id).value=l[slot+channel] ?? l["paint"+channel];
    $(id+"Out").textContent=$(id).value+"%";
  }
}

function refreshLayers(animate = false) {
  $("layerCount").textContent = gen.layers.length + "/" + MAX_SURFACE_LAYERS;
  $("placeMaterial").disabled = $("layerAdd").disabled = gen.layers.length >= MAX_SURFACE_LAYERS;
  $("layerEmpty").hidden = gen.layers.length > 0;
  $("baseMaterialName").textContent = materials[gen.type].label;
  $("baseSwatch").style.background = gen.base;
  const list = gen.layers.map((l, i) => {
    const row = document.createElement("div");
    row.className = "layer-row" + (l.enabled ? "" : " is-hidden");
    const eye = layerAction((l.enabled ? "Hide " : "Show ") + l.name, "", () => {
      l.enabled = !l.enabled;
      refreshLayers();
      genChange();
    });
    eye.innerHTML = eyeIcon(l.enabled);
    eye.setAttribute("aria-pressed", String(l.enabled));
    const edit = layerAction("Edit " + l.name, "", () => openLayer(i));
    edit.className = "layer-open";
    const dot = document.createElement(l.type==="placed" ? "canvas" : "span");
    if (l.type==="placed") {
      dot.className="connection-thumb";
      dot.setAttribute("aria-hidden","true");
      if (!editingLayer) paintConnectionThumb(dot,l.link);
    } else {
      dot.className = "layer-color-dot";
      dot.style.background = l.type==="camo"
      ? "linear-gradient(125deg,"+l.color+" 30%,"+l.alt+" 30% 52%,"+l.joint+" 52% 76%,"+l.camo4+" 76%)"
        : l.color;
    }
    const copy = document.createElement("span"),
      title = document.createElement("strong"),
      sub = document.createElement("small");
    copy.className = "layer-text";
    title.textContent = l.name;
    sub.textContent = (l.type==="paint" ? layerPatterns("paint")[l.pattern] : l.type==="camo" ? camoPrints[l.pattern][0] : l.type==="placed" ? materials[l.link.generator.type].label : layerDefaults[l.type].name) + " · " + l.opacity + "%";
    copy.append(title, sub);
    edit.append(dot, copy);
    const up = layerAction("Move " + l.name + " up", "↑", () => moveLayer(i, 1), i === gen.layers.length - 1),
      down = layerAction("Move " + l.name + " down", "↓", () => moveLayer(i, -1), i === 0);
    const duplicate = layerAction(
        "Duplicate " + l.name,
        "",
        () => duplicateLayer(i, false),
        gen.layers.length >= MAX_SURFACE_LAYERS,
      ),
      remove = layerAction("Delete " + l.name, "", () => deleteLayer(i));
    duplicate.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>';
    remove.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 10v7m4-7v7"/></svg>';
    remove.className = "layer-delete";
    row.append(eye, edit, up, down, duplicate, remove);
    return row;
  });
  $("layerList").replaceChildren(...list.reverse());
  const l = gen.layers[selectedLayer];
  if (!l) editingLayer = false;
  const layerTools =
    genSectionHeaders.get("layers")?.tools ||
    document.querySelector('[data-gen-pane="layers"] .gen-section-tools');
  layerTools.querySelectorAll("[data-gen-action]").forEach((button) => {
    const action = button.dataset.genAction === "reset" ? "Reset" : "Shuffle";
    const label = action + (editingLayer ? " selected layer settings" : " settings for all layers");
    button.disabled = gen.layers.length === 0;
    button.setAttribute("aria-label", label);
    button.title = label;
  });
  const switchLayer = $("layerEdit").hidden === editingLayer;
  $("layerEdit").hidden = !editingLayer;
  $("layerStack").hidden = editingLayer;
  if (switchLayer) revealUI($(editingLayer ? "layerEdit" : "layerStack"), 0.1, 0, editingLayer ? 16 : -16);
  if (!l || !editingLayer) return;
  $("edgeWearHint").hidden = l.type !== "edge";
  if ($("layerChannels").dataset.layer!==String(l.id)) {
    $("layerChannels").open=false;
    $("channelChoices").dataset.mode="influence";
    $("layerChannels").dataset.layer=String(l.id);
  }
  $("layerEditingTitle").textContent = l.name;
  $("layerEditingTitle").title = l.name+" · "+(gen.layers.length-selectedLayer)+"/"+gen.layers.length;
  $("layerDuplicate").disabled=gen.layers.length>=MAX_SURFACE_LAYERS;
  $("replaceLayer").hidden=l.type==="placed";
  syncLayerChannels(l);
  $("layerEdit").classList.toggle("placing",l.type==="placed");
  $("placementEditor").hidden=l.type!=="placed";
  $("placementThumb").hidden=l.type!=="placed";
  if (l.type==="placed") {
    paintConnectionThumb($("placementThumb"),l.link);
    syncPlacement(l);
    syncSettingHelp("layer");
    return;
  }
  $("layerName").value = l.name;
  $("layerColor").value = l.color;
  $("layerBlend").value = l.blend;
  $("layerOpacity").value = l.opacity;
  $("layerExtendOpacityField").hidden=!Object.hasOwn(layerDefaults[l.type],"extendOpacity");
  $("layerExtendOpacity").checked=!!l.extendOpacity;
  $("layerOutsideReachField").hidden=!l.extendOpacity;
  $("layerOutsideReach").value=l.outsideReach ?? layerDefaults[l.type].outsideReach ?? 4;
  $("layerOutsideReachOut").textContent=$("layerOutsideReach").value+"%";
  $("layerScale").value = l.scale;
  const running=l.type==="rain" && l.pattern==="runs";
  const angleSlot=running ? $("layerRunLengthField") : $("gradientModeField");
  if(angleSlot.previousElementSibling!==$("layerAngleField"))angleSlot.before($("layerAngleField"));
  $("layerAngle").max=l.type==="rain" ? 360 : 180;
  $("layerAngle").step=running ? 1 : l.type==="paint" ? 45 : 15;
  document.querySelector('label[for="layerAngle"]').textContent=running ? "Flow direction" : "Direction";
  for(const key of ["runLength","pinning","breakup"]){
    const id="layer"+key[0].toUpperCase()+key.slice(1);
    $(id+"Field").hidden=!running;
    if(running){
      $(id).value=l[key] ?? layerDefaults.rain[key];
      $(id+"Out").textContent=$(id).value+"%";
    }
  }
  $("layerAngle").value = l.angle;
  $("layerEnabled").checked = l.enabled;
  $("layerCoverage").value = l.coverage ?? 55;
  $("layerSoftness").value = l.softness ?? 45;
  $("layerGradientMode").value = l.gradientMode || "repeat";
  $("layerMaskMode").value = l.maskMode || "none";
  $("layerMaskThreshold").value = l.maskThreshold ?? 50;
  $("layerMaskFalloff").value = l.maskFalloff ?? 25;
  $("layerMaskRadius").value = l.maskRadius ?? 5;
  $("layerMaskInvert").checked = !!l.maskInvert;
  refreshGeometryMaskUI();
  for (const key of ["Opacity", "Coverage", "Softness", "Scale", "Angle"])
    $("layer" + key + "Out").textContent =
      $("layer" + key).value + (key === "Angle" ? "°" : key === "Scale" ? "" : "%");
  const patterns = layerPatterns(l.type, gen.type),
    pattern = layerPatternValue(l.type, l.pattern, false, gen.type),
    finiteScratch = l.type === "scratches" && pattern !== "parallel";
  $("layerPatternField").hidden = !pattern;
  $("layerPattern").replaceChildren(...Object.entries(patterns).map(([value, label]) => new Option(label, value)));
  $("layerPattern").value = pattern;
  const ivy = l.type === "ivy", cracks = l.type === "cracks";
  const general=l.type==="paint", paint=general || l.type==="camo";
  const patterned=general && pattern!=="solid", paper=patterned && Object.hasOwn(surfacePatterns.wallpaper,pattern);
  const stencil=patterned && !!l.stencil;
  $("layerStencilField").hidden=!patterned;
  $("layerStencil").checked=stencil;
  $("layerColor").hidden=stencil;
  $("layerBlend").style.gridColumn=stencil ? "1 / 3" : "";
  $("layerInks").hidden=!paint || (general && !patterned);
  $("layerFinishField").hidden=$("layerPaintMetallicField").hidden=$("layerPaintRoughnessField").hidden=!paint;
  if (paint) {
    const count=general ? (paper ? 3 : patterned ? 2 : 1) : camoPrints[pattern][2].split(" ").length;
    const selector=$("layerFinish");
    const previous=selector.dataset.layer===String(l.id) ? selector.value : "";
    selector.dataset.layer=l.id;
    const names=general ? ["Ground","Ink","Accent"] : ["Ground","Field","Patches","Dark",count===6?"Shadow":"Flecks","Chips"];
    const slots=["paint","alt","joint","camo4","camo5","camo6"];
    selector.replaceChildren(...names.slice(0,count).map((name,i)=>new Option(name,slots[i])).slice(stencil?1:0));
    if ([...selector.options].some(o=>o.value===previous)) selector.value=previous;
    $("layerFinishField").hidden=selector.options.length<2;
    refreshPaintFinish(l);
    $("inkalt").closest("label").firstChild.textContent=general?"Ink":"Field";
    $("inkjoint").closest("label").firstChild.textContent=general?"Accent":"Patches";
    for (const [i,key] of ["alt","joint","camo4","camo5","camo6"].entries()) {
      const field=$("ink"+key);
      if (l[key]) field.value=l[key];
      field.closest("label").hidden=i+2>count;
    }
    $("inkcamo5").closest("label").firstChild.textContent=count===6?"Shadow":"Flecks";
  }
  $("layerDarkCoverageField").hidden=l.type!=="camo";
  if (l.type==="camo") {
    $("layerDarkCoverage").value=l.darkCoverage;
    $("layerDarkCoverageOut").textContent=l.darkCoverage+"%";
  }
  const crystals = l.type === "frost" && pattern === "ferns";
  const labels = {
    paint: { Pattern:"Design", Scale:"Repeats", MarkWidth:paper?"Line weight":pattern==="dots"?"Dot size":"Stripe width",
      Buildup:"Edge wear", Coverage:"Paint coverage", Softness:"Wear softness" },
    camo: { Pattern:"Print preset", MarkSize:"Patch size", MarkWidth:"Stretch", Detail:"Breakup",
      Buildup:"Edge wear", Coverage:"Paint coverage" },
    frost: crystals ? { Scale: "Seed density", MarkSize: "Crystal size", MarkWidth: "Branch width",
      Coverage: "Growth", Detail: "Branching", Softness: "Tip transparency", Buildup: "Crevice bias" } : null,
    oil: {Detail:pattern==="slick"?"Color bands":"Grease grain"},
    snow: {Detail:"Snow grain"},
    pits: {Detail:"Satellite pits",MarkSize:"Pit size",Scale:"Colony density",Softness:"Oxide spread"},
    gilding: {Detail:"Wrinkles",Buildup:"Crevice wear"},
    sand: {Detail:"Grain density"},
    lichen: { MarkSize: "Colony size", Detail: "Lobes & specks" },
    rain: { Scale:"Drop frequency", MarkWidth:"Trail width", Buildup:"Follow grooves", MarkSize: "Drop size", Coverage: "Drop density", Detail: "Satellite drops", Softness: "Roughness" },
    puddle: { Coverage: "Water level", Detail: "Water roughness", Softness: "Shore softness" },
    coats: { MarkSize: "Undercoat exposure", Coverage: "Paint remaining", Buildup: "Crevice wear" },
    edge: { Scale: "Edge width", Coverage: "Edge coverage", Softness: "Edge softness" },
  }[l.type];
  $("layerCoatsField").hidden = $("layerPrimerField").hidden = l.type !== "coats";
  document.querySelector('label[for="layerColor"]').textContent = stencil ? "Blend" : patterned || l.type==="camo" ? "Ground & blend" : l.type === "coats" ? "Topcoat & blend" : "Color & blend";
  if (l.type === "coats") {
    $("layerUndercoat").value = l.undercoat;
    $("layerPrimer").value = l.primer;
  }
  $("layerScale").closest(".field").hidden = general ? !patterned : paint || pattern === "flood";
  for (const [name, normal, vine, crack] of [
    ["Pattern", "Pattern", "Growth", "Pattern"], ["Scale", "Frequency", "Main vines", "Main cracks"],
    ["MarkWidth", "Scratch width", "Stem width", "Crack width"], ["Detail", "Fine detail", "Branching", "Branching"],
    ["Softness", "Softness", "Leaf density", "Jaggedness"], ["Coverage", "Coverage", "Vine length", "Crack length"],
    ["Buildup", "Crevice bias", "Follow joints", "Follow joints"],
  ]) document.querySelector('label[for="layer' + name + '"]').textContent = ivy ? vine : cracks ? crack : labels?.[name] ?? normal;
  $("layerMarkSizeField").hidden = !labels?.MarkSize && !cracks && !ivy && !finiteScratch && pattern !== "marks";
  document.querySelector('label[for="layerMarkSize"]').textContent = finiteScratch
    ? "Scratch length"
    : ivy ? "Leaf size" : cracks ? "Edge chipping" : labels?.MarkSize ?? "Mark size";
  document.querySelector('label[for="layerRelief"]').textContent = crystals ? "Ice thickness" : "Layer relief";
  $("layerMarkWidthField").hidden = general ? !patterned || pattern==="checker" : !running && !paint && !crystals && !ivy && !cracks && !finiteScratch;
  $("layerBuildupField").hidden = !running && !paint && pattern !== "pools" && !ivy && !cracks && !["snow","sand","oil","gilding","pits","frost", "soot", "patina", "mud", "lichen", "mold", "damp", "salt", "coats", "moss", "rust", "dust", "peel", "stains"].includes(l.type);
  $("layerReliefField").hidden = !ivy && !["snow","sand","oil","gilding","pits","frost", "soot", "patina", "mud", "lichen", "mold", "salt", "coats", "puddle", "rain", "moss", "rust", "dust", "peel", "gravel", "edge", "noise", "cracks", "scratches"].includes(l.type);
  $("layerDetailField").hidden = general || l.type === "gradient";
  $("layerPlacement").value = l.placement || "whole";
  setDisclosure($("layerPlacementSettings"), l.placement === "patch", animate, $("layerPlacement"));
  for (const [key, value] of Object.entries(layerExtraValues)) {
    const id = "layer" + key[0].toUpperCase() + key.slice(1);
    $(id).value = l[key] ?? value;
    $(id + "Out").textContent = $(id).value + "%";
  }
  $("layerAngleField").hidden = running ? false : general ? !patterned : cracks ? pattern !== "directional" : l.type !== "gradient" && (l.type !== "scratches" || pattern === "scattered");
  $("gradientModeField").hidden = l.type !== "gradient";
  $("layerUp").disabled = selectedLayer === 0;
  $("layerDown").disabled = selectedLayer === gen.layers.length - 1;

  syncSettingHelp("layer");
  syncPrecise();
}
let fabricPreviewReturn = null;
function setPreviewOption(id, value, event) {
  const control = $(id);
  control.value = value;
  control.dispatchEvent(new Event(event, { bubbles: true }));
}
function normalizeFabricPreviewReturn(value) {
  if (!value || typeof value !== "object") return null;
  const result = {};
  const mesh = value.mesh === "upright" ? "plane" : value.mesh;
  if ([...$("meshSelect").options].some((option) => option.value === mesh)) result.mesh = mesh;
  if ([...$("meshDetail").options].some((option) => option.value === value.quality))
    result.quality = value.quality;
  const camera = value.camera;
  if (camera && [camera.yaw, camera.pitch, camera.distance].every(Number.isFinite)) {
    result.camera = {
      yaw: clamp(camera.yaw, -10000, 10000),
      pitch: clamp(camera.pitch, -Math.PI / 2, Math.PI / 2),
      distance: clamp(camera.distance, 0.3, 30),
    };
  }
  return Object.keys(result).length ? result : null;
}
function releaseFabricPreview({ mesh = true, quality = true } = {}) {
  const saved = fabricPreviewReturn;
  if (!saved) return;
  if (quality && saved.quality) {
    if ($("meshDetail").value === "64") setPreviewOption("meshDetail", saved.quality, "input");
    delete saved.quality;
  }
  if (mesh) {
    if (meshState.type === "plane") {
      if (saved.mesh) setPreviewOption("meshSelect", saved.mesh, "change");
      if (saved.camera) {
        Object.assign(meshState, saved.camera);
        syncCameraTools();
      }
    }
    fabricPreviewReturn = null;
  }
}
function foliageMesh(kind) {
  return kind === "mushrooms" || kind === "fern" ? "plane" : "crossed";
}
function isCardMesh(type) {
  return type === "crossed";
}
let decalFromCube = false, waterFromCube = false;
function syncGeneratorPreviewMesh(previous, fromPreset = false) {
  if (connectionEdit) return;
  if (previous.type==="water" && gen.type!=="water" && waterFromCube) {
    waterFromCube=false;
    if (meshState.type==="floorPlane") setPreviewOption("meshSelect","cube","change");
  }
  const oldFabric = previous.type === "fabric" ? fabricLayout(previous.surfacePattern) : null;
  const fabric = gen.type === "fabric" ? fabricLayout(gen.surfacePattern) : null;
  const wasFlat = ["curtain", "rug"].includes(oldFabric),
    flat = ["curtain", "rug"].includes(fabric);
  const enteringRug = fabric === "rug" && oldFabric !== "rug",
    leavingRug = oldFabric === "rug" && fabric !== "rug";
  if (wasFlat && !flat) releaseFabricPreview();
  else if (leavingRug) {
    releaseFabricPreview({ mesh: false });
    if (meshState.type === "plane") resetCamera(false);
  }
  if (previous.type === "foliage" && gen.type !== "foliage" &&
      (isCardMesh(meshState.type) || meshState.type === foliageMesh(previous.foliageType)))
    setPreviewOption("meshSelect", "cube", "change");
  if (gen.type === "foliage") {
    decalFromCube = false;
    const target = foliageMesh(gen.foliageType);
    if (
      (fromPreset || previous.type !== "foliage" || previous.foliageType !== gen.foliageType) &&
      meshState.type !== target
    )
      setPreviewOption("meshSelect", target, "change");
  }
  const isSheet = g => (g.type==="mechanical" && g.surfacePattern?.startsWith("pcb")) || g.type === "fixture" || g.type === "electrical" || g.type === "hardware" || g.type === "decal" || (g.type === "glass" && g.surfacePattern === "stained");
  if (isSheet(previous) && !isSheet(gen)) {
    if (decalFromCube && meshState.type === "plane") setPreviewOption("meshSelect", "cube", "change");
    decalFromCube = false;
  }
  if (isSheet(gen) && !isSheet(previous)) {
    decalFromCube = meshState.type === "cube";
    if (decalFromCube) setPreviewOption("meshSelect", "plane", "change");
  }
  if (gen.type==="water" && previous.type!=="water" && meshState.type==="cube") {
    waterFromCube=true;
    setPreviewOption("meshSelect","floorPlane","change");
  }
  const needsPlane = flat && (!wasFlat || fromPreset) && meshState.type !== "plane";
  if (needsPlane || enteringRug) {
    const { yaw, pitch, distance } = meshState;
    const saved = (fabricPreviewReturn ??= {});
    saved.camera ??= { yaw, pitch, distance };
    if (needsPlane) {
      saved.mesh ??= meshState.type;
      setPreviewOption("meshSelect", "plane", "change");
    } else if (meshState.type === "plane") resetCamera(false);
  }
  if (enteringRug && $("meshDetail").value !== "64") {
    fabricPreviewReturn.quality = $("meshDetail").value;
    setPreviewOption("meshDetail", "64", "input");
  }
}
function selectMaterial(t) {
  finishConnection();
  window.rememberMaterial?.(t);
  const group = t.startsWith("decal:") ? t.split(":")[1] : t === "decal" ? "dirt" : null;
  if (group) t = "decal";
  if (!materials[t] || (group && !decalGroups[group])) return;
  const previous = gen,
    detail = detailDefaults(t);
  if (t === "glass") {
    detail[0] = 4;
    detail[4] = 34;
  }
  gen = {
    ...gen,
    ...materials[t],
    type: t,
    surfacePattern: materials[t].surfacePattern || "classic",
    decalText: "",
    decalSubtext: "",
    detail,
    ...(group ? decalGroupRecipe(group).settings : {}),
  };
  if (t!==previous.type || group) delete gen.surfaceFinish;
  if (group) gen.detail = gen.detail.slice();
  updateGenControls();
  genChange();
  if (t !== previous.type || group) revealUI(document.querySelector("[data-gen-pane=material]"));
  syncGeneratorPreviewMesh(previous);
}
const collapsedGenSections = new Set(),
  genSectionHeaders = new Map();
function syncGenSectionTools() {
  const mobile = $("genTabTools"),
    desktop = desktopInspector();
  for (const [name, { row, tools }] of genSectionHeaders) {
    const parent = name === genPage ? mobile : row;
    if (tools.parentElement !== parent) parent.append(tools);
  }
}
function markGenPage(p) {
  genPage = p;
  window.positionDesignMode?.();
  document
    .querySelectorAll("[data-gen-page]")
    .forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.genPage === p)));
  syncGenSectionTools();
}
function desktopInspector() {
  return !compactMedia.matches;
}
function syncGenSections(animate = false) {
  const desktop = desktopInspector();
  document.querySelectorAll("[data-gen-pane]").forEach((pane) => {
    const name = pane.dataset.genPane,
      open = name === genPage;
    const trigger = desktop
      ? genSectionHeaders.get(name)?.head
      : document.querySelector('[data-gen-page="' + name + '"]');
    setDisclosure(pane, open, desktop && animate, trigger);
  });
  document.querySelectorAll("[data-gen-section]").forEach((b) => {
    b.hidden = !desktop;
    b.setAttribute("aria-expanded", String(!collapsedGenSections.has(b.dataset.genSection)));
  });
}
function scrollGenSection(name) {
  const h = document.querySelector('[data-gen-section="' + name + '"]'),
    grid = document.querySelector(".settings-grid");
  if (!h || h.hidden) return;
  const top = grid.querySelector(connectionEdit ? ".make-header" : ".gen-top");
  grid.scrollTop += h.getBoundingClientRect().top - grid.getBoundingClientRect().top - top.offsetHeight;
}
function setGenPage(p) {
  // Older sessions can still request the separate Detail tab.
  if (p === "detail") p = "pattern";
  const order = ["material", "pattern", "layers"],
    dir = Math.sign(order.indexOf(p) - order.indexOf(genPage));
  const pane = document.querySelector('[data-gen-pane="' + p + '"]'),
    wasHidden = pane?.hidden;
  markGenPage(p);
  if (desktopInspector()) collapsedGenSections.delete(p);
  syncGenSections();
  if (p === "layers") refreshLayers();
  if (desktopInspector()) document.querySelector(".settings-grid").scrollTop=0;
  else document.querySelector(".settings-grid").scrollTop = 0;
  if (wasHidden) {
    revealUI(pane, 0.1, 0, desktopInspector() ? 0 : dir * 18);
    if (!desktopInspector()) {
      revealUI(p === "pattern" ? $("designTools") : document.querySelector(".make-header h2"), 0.15, 4);
      revealUI($("genTabTools"), 0.15, 3);
      if (p === "pattern") requestAnimationFrame(() => window.revealPartButton?.());
    }
  }
}
function initDesktopInspector() {
  const inspector = document.querySelector(".inspector"),
    grid = inspector.querySelector(".settings-grid"),
    dock = inspector.querySelector(".dock");
  const surface = $("surfaceField"),
    presets = $("materialPresets"),
    quick = $("makeQuickAccess");
  const surfaceHome = surface.parentElement,
    presetsHome = $("generatorActions");
  document.querySelectorAll("[data-gen-pane]").forEach((pane) => {
    const name = pane.dataset.genPane,
      label = { material: "Base material", pattern: "Design", layers: "Layers" }[name],
      head = document.createElement("button");
    head.type = "button";
    head.className = "gen-section-head";
    head.dataset.genSection = name;
    head.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg><span>' +
      label +
      "</span>";
    pane.id = "generator-section-" + name;
    head.setAttribute("aria-controls", pane.id);
    const row = document.createElement("div"),
      tools = pane.querySelector(".gen-section-tools");
    row.className = "gen-section-row";
    row.append(head, tools);
    pane.before(row);
    genSectionHeaders.set(name, { row, head, tools });
    head.addEventListener("click", () => {
      markGenPage(name);
      if (collapsedGenSections.has(name)) collapsedGenSections.delete(name);
      else collapsedGenSections.add(name);
      syncGenSections(true);
    });
    pane.addEventListener("focusin", () => {
      if (desktopInspector()) markGenPage(name);
    });
    pane.addEventListener("pointerdown", () => {
      if (desktopInspector()) markGenPage(name);
    });
  });
  const sync = () => {
    const desktop = desktopInspector();
    document.body.classList.toggle("desktop-inspector", desktop);
    if (desktop) inspector.insertBefore(dock, grid); else inspector.append(dock);
    quick.append(surface, presets);
    syncGenSections();
    syncGenSectionTools();
  };
  compactMedia.addEventListener?.("change", () => {
    finishDisclosureAnimations();
    sync();
  });
  sync();
}

// Finish overrides belong to the active generator, including a linked child.
let finishIds,finishOwner;
function finishWarning(values) {
  for (const key of ["metallic","emission"]) {
    if (values?.[key]==null) continue;
    const source=$(key+"Mode");
    if (source.value!=="auto") return "To see "+key+" values, set Source to "+source.options[0].text+".";
    if (+$(key+"Amount").value===0) return "Raise "+key+" intensity above zero to see this value.";
  }
  return "";
}
function currentFinishTarget() {
  return {mapValues:gen.surfaceFinish?.[$("finishPart").value]};
}
function applySurfaceFinish({mapValues}) {
  const part=$("finishPart").value;
  if (mapValues) (gen.surfaceFinish??={})[part]=mapValues;
  else if (gen.surfaceFinish) {
    delete gen.surfaceFinish[part];
    if (!Object.keys(gen.surfaceFinish).length) delete gen.surfaceFinish;
  }
  syncSurfaceFinish();
}
function syncSurfaceFinish() {
  const panel=$("surfaceFinish");
  panel.hidden=!genActive;
  if (!genActive) return;
  const count=Object.keys(gen.surfaceFinish||{}).length;
  $("finishCount").textContent=count?"Custom":"Auto";
  if (!panel.open) return;
  const part=$("finishPart"), ids=connectionEdit?null:generatedSurface?.baseMaterialId??generatedSurface?.materialId;
  if (finishIds!==ids || finishOwner!==gen || !part.options.length) {
    const selected=finishOwner===gen ? part.value : "all";
    finishIds=ids;
    finishOwner=gen;
    const present=new Uint8Array(10);
    if (ids) for (let i=0;i<ids.length;i++) present[ids[i]]=1;
    const options=[new Option("Whole surface","all")];
    for (let id=1;id<=9;id++) {
      if (!present[id] && !gen.surfaceFinish?.[id]) continue;
      const label=$("idLegend").children[id].textContent;
      options.push(new Option(label+(present[id]?"":" (unused)"),String(id)));
    }
    if (options.length!==part.options.length || options.some((o,i)=>o.text!==part.options[i].text))
      part.replaceChildren(...options);
    part.value=options.some(o=>o.value===selected)?selected:"all";
  }
  syncMapRows($("finishValues"),currentFinishTarget(),currentFinishTarget,applySurfaceFinish);
  part.closest(".field").hidden=part.options.length===1;
  const warning=finishWarning({...gen.surfaceFinish?.all,...gen.surfaceFinish?.[part.value]});
  $("finishHint").textContent=warning || (part.value==="all"
    ?"Only this surface changes. Layers and connected materials keep their own finishes."
    :"Only this material ID changes. Uncheck to inherit the surface finish.");
}
function initGenerator() {
  $("surfaceFinish").ontoggle=syncSurfaceFinish;
  $("finishPart").onchange=syncSurfaceFinish;
  for (const id of ["metallicMode","metallicAmount","emissionMode","emissionAmount"])
    $(id).addEventListener("input",syncSurfaceFinish);
  $("glassReflection").addEventListener("change", () => {
    gen.glassReflection = $("glassReflection").value;
    materialDetailsUI();
    syncPrecise();
    genChange();
  });
  for (const id of ["glassPaneAspect", "glassCrackReach"])
    $(id).addEventListener("change", () => {
      gen[id] = $(id).value;
      updateGenControls();
      genChange();
    });
  $("facadeACType").addEventListener("change", () => {
    gen.facadeACType = $("facadeACType").value;
    updateGenControls();
    genChange();
  });
  for (const id of ["apartmentBayLayout", "facadeACPosition", "facadeACMount"])
    $(id).addEventListener("change", () => {
      gen[id] = $(id).value;
      genChange();
    });
  for (const id of ["facadeACCoverage", "facadeACProjection", "facadeACSize"])
    $(id).addEventListener("input", () => {
      gen[id] = +$(id).value;
      $(id + "Out").value = gen[id] + "%";
      genChange();
    });
  $("openingWallMaterial").addEventListener("change", () => {
    gen.wallMaterial = $("openingWallMaterial").value;
    updateGenControls();
    genChange();
  });
  for (const id of ["wallScale", "wallRelief"])
    $(id).addEventListener("input", () => {
      gen[id] = +$(id).value;
      $(id + "Out").value = gen[id] + "%";
      genChange();
    });
  $("genwear").addEventListener("input", () => {
    if (gen.type !== "door") return;
    const target = $("materialDetail16").closest(".field"),
      hide = +$("genwear").value === 0;
    if (target.hidden !== hide) {
      target.hidden = hide;
      syncDesignParts("door");
    }
  });
  $("openingPlacement").addEventListener("change", () => {
    gen.openingPlacement = $("openingPlacement").value;
    if (gen.type === "door") {
      materialDetailsUI();
      syncPrecise();
    }
    genChange();
  });
  for (const id of [
    "doorHead",
    "doorMaterial",
    "doorFrameMaterial",
    "doorOuterMaterial",
    "doorFrameProfile",
    "doorPane",
    "doorHardware",
    "doorKeyhole",
    "doorStraps",
    "garageProfile",
    "doorGlass",
    "doorHingeStyle",
    "doorHinge",
    "doorKick",
    "doorGlazingShape",
    "doorDetailStyle",
    "doorFinish",
  ])
    $(id).addEventListener("change", () => {
      if (id === "doorGlass") updateGlazingDefault(id, $(id).value);
      gen[id] = $(id).value;
      materialDetailsUI();
      syncPrecise();
      genChange();
    });
  $("doorPartsToggle").addEventListener("click", () => {
    const toggle = $("doorPartsToggle"),
      open = toggle.getAttribute("aria-expanded") !== "true";
    toggle.setAttribute("aria-expanded", String(open));
    setDisclosure($("doorPartColors"), open, true, toggle);
  });
  $("doorLinkColors").addEventListener("click", () => {
    for (const input of $("doorPartSwatches").querySelectorAll("input")) delete gen[input.id];
    syncDoorSwatches(doorConfig(gen));
    genChange();
  });
  for (const id of ["doorTrim", "doorWall", "doorMetal", "doorTint"])
    $(id).addEventListener("input", () => {
      gen[id] = $(id).value;
      if (id === "doorMetal") refreshDoorPalette();
      genChange();
    });

  initRoadControls();
  $("materialType").replaceChildren(...Object.entries(materials).map(([value, p]) => new Option(p.label, value)));
  initLayerPicker();
  $("surfacePicker").addEventListener("click", showSurfacePicker);
  $("decalText").addEventListener("change", () => {
    gen.decalText = $("decalText").value.slice(0, 32);
    genChange();
  });
  $("decalSubtext").addEventListener("change", () => {
    gen.decalSubtext = $("decalSubtext").value.slice(0, 40);
    genChange();
  });
  for (const k of [
    "windowHead",
    "windowFrame",
    "windowOuterMaterial",
    "windowGlass",
    "stainPalette",
    "stainPattern",
    "roseMotif",
    "roseFlower",
    "windowLight",
  ])
    $(k).addEventListener("change", () => {
      if (k === "roseMotif") gen.stainPattern = $("stainPattern").value = "rose";
      if (k === "windowGlass") updateGlazingDefault(k, $(k).value);
      gen[k] = $(k).value;
      materialDetailsUI();
      syncPrecise();
      genChange();
    });
  $("stainColors").addEventListener("input", () => {
    gen.stainColors = Array.from($("stainColors").children, (input) => input.value);
    gen.stainPalette = $("stainPalette").value = "personal";
    if(gen.type==="glass") $("genbase").closest("label").hidden=$("genalt").closest("label").hidden=true;
    genChange();
  });
  for (const k of ["windowWall", "windowTrim", "balconyColor"])
    $(k).addEventListener("input", () => {
      gen[k] = $(k).value;
      genChange();
    });
  $("balconyRecess").addEventListener("input", () => {
    gen.balconyRecess = +$("balconyRecess").value;
    $("balconyRecessOut").value = gen.balconyRecess + "%";
    genChange();
  });
  $("surfaceDialog").addEventListener("close", () => {
    if (!$("surfaceDialog").open) {
      surfaceRenderVersion++;
      surfaceThumbnailObserver?.disconnect();
    }
  });
  $("surfaceFamilyFilter").addEventListener("change", () => renderSurfaceGallery(true));
  $("surfaceSearch").addEventListener("input", () => renderSurfaceGallery());
  $("shuffleLayout").onclick = () => {
    const select=$("surfacePattern");
    const choices=[...select.options].filter(o=>!o.disabled && !o.hidden && o.value!==select.value);
    if (!choices.length) return;
    select.value=choices[Math.floor(Math.random()*choices.length)].value;
    select.dispatchEvent(new Event("change",{bubbles:true}));
  };
  for (const key of ["waterRain","waterCaustics"]) {
    $(key).addEventListener("change",()=>{
      historyCommit();
      gen[key]=$(key).checked;
      updateGenControls();
      genChange();
      historyCommit();
    });
  }
  $("surfacePattern").addEventListener("change", () => {
    const pattern = $("surfacePattern").value;
    const previousMaterial = { type: gen.type, surfacePattern: gen.surfacePattern };
    if (gen.type==="mechanical" && pattern.startsWith("pcb") && !gen.surfacePattern.startsWith("pcb")) { gen.cols=gen.rows=1; gen.surfaceCutout=true; }
    if (gen.type === "mechanical" && Object.hasOwn(mechanicalPanels, pattern) &&
        !Object.hasOwn(mechanicalPanels, gen.surfacePattern) && gen.cols === 4 && gen.rows === 4) {
      gen.cols = gen.rows = 1;
    }
    if (gen.type === "window" && facadeProfile(pattern) && !facadeProfile(gen.surfacePattern)) {
      if (gen.cols === 1 && gen.rows === 1) {
        gen.cols = 5;
        gen.rows = 3;
      }
      [gen.detail[6], gen.detail[8], gen.detail[9], gen.detail[10], gen.detail[11]] = [
        0,
        38,
        15,
        facadeProfile(pattern).slab ? 42 : 12,
        48,
      ];
    }
    if (gen.type === "fabric") {
      const previous = fabricLayout(gen.surfacePattern),
        next = fabricLayout(pattern);
      if (previous !== next) {
        if (next === "curtain") gen.cols = pattern === "drawnCurtains" ? 5 : 9;
        else if (next === "pattern" || next === "rug") {
          gen.cols = 6;
          gen.rows = next === "rug" ? 9 : 6;
        }
      }
      if (next === "curtain" && pattern !== gen.surfacePattern)
        gen.curtainEdges = pattern === "drawnCurtains" ? "tile" : "hemmed";
      if (next === "curtain" || next === "rug" || pattern === "lace") gen.surfaceCutout = true;
      else gen.surfaceCutout = false;
    }
    if (gen.type==="mechanical" && pattern!==gen.surfacePattern) delete gen.panelPlan;
    if (pattern.startsWith("camo") && !gen.surfacePattern?.startsWith("camo")) {
      const print=builtinMaterials[gen.type].find(card=>card.settings.surfacePattern===pattern).settings;
      for (const key of ["base","alt","joint","camo4","camo5","camo6","grain","wear"])
        gen[key]=print[key];
      gen.detail.splice(0,4,...print.detail.slice(0,4));
    } else if (pattern.startsWith("camo")) {
      const print=builtinMaterials[gen.type].find(card=>card.settings.surfacePattern===pattern).settings;
      gen.camo5 ??= print.camo5;
      gen.camo6 ??= print.camo6;
    }
    updateGlazingDefault("surfacePattern", pattern);
    if (gen.surfacePattern!==pattern) delete gen.mounting;
    if (gen.type==="water") {
      if (pattern==="rain") gen.waterRain=true;
      if (pattern==="caustics") gen.waterCaustics=true;
    }
    gen.surfacePattern = pattern;
    updateGenControls();
    genChange();
    if (["fabric","glass","fixture","electrical","hardware","mechanical"].includes(gen.type)) syncGeneratorPreviewMesh(previousMaterial);
  });
  $("materialType").addEventListener("change", (ev) => selectMaterial(ev.target.value));
  $("genSeed").addEventListener("change", (ev) => {
    gen.seed = clamp(Math.floor(Number(ev.target.value) || 0), 0, 999999999);
    ev.target.value = gen.seed;
    genChange();
  });
  $("grassStyle").replaceChildren(
    ...Object.entries(grassStyles).map(([key, style]) => new Option(style.label, key)),
  );
  $("grassStyle").addEventListener("change", () => {
    if (gen.type !== "grass") return;
    gen.grassStyle = $("grassStyle").value;
    genChange();
  });
  $("curtainEdges").addEventListener("change", () => {
    gen.curtainEdges = $("curtainEdges").value;
    updateGenControls();
    genChange();
  });
  for (const key of Object.keys(fabricDesignDefaults)) {
    const control = $(key),
      range = control.type === "range";
    control.addEventListener(range ? "input" : "change", () => {
      gen[key] = range ? +control.value : control.value;
      if (range) $(key + "Out").textContent = control.value + "%";
      genChange();
    });
  }
  for (const id of ["camo4","camo5","camo6"]) $(id).addEventListener("input",()=>{
    gen[id]=$(id).value;
    genChange();
  });
  $("rugAccent").addEventListener("input", () => {
    gen.rugAccent = $("rugAccent").value;
    genChange();
  });
  $("shuffleMaterialColors").addEventListener("click", () => changeMaterialColors());
  $("resetMaterialColors").addEventListener("click", () => changeMaterialColors(true));
  document.querySelectorAll("[data-gen-action]").forEach((button) => {
    const pane = button.closest("[data-gen-pane]");
    button.addEventListener("click", () => {
      markGenPage(pane.dataset.genPane);
      varyGeneratorSection(pane, button.dataset.genAction === "reset");
    });
  });
  $("leafShape").addEventListener("change", () => {
    if (gen.type !== "leaves") return;
    gen.leafShape = $("leafShape").value;
    genChange();
  });
  $("foliageTypeField").after($("flowerTypeField"));
  $("flowerType").addEventListener("change", () => {
    gen.flowerType = $("flowerType").value;
    materialDetailsUI();
    genChange();
  });
  $("foliageType").addEventListener("change", () => {
    if (gen.type !== "foliage") return;
    const previous = { type: gen.type, foliageType: gen.foliageType };
    gen.foliageType = $("foliageType").value;
    materialDetailsUI();
    syncPrecise();
    genChange();
    syncGeneratorPreviewMesh(previous);
  });
  $("mechanicalMount").addEventListener("change",event=>{
    historyCommit();
    if (event.target.value==="panel") delete gen.mounting;
    else gen.mounting=event.target.value;
    updateGenControls();
    genChange();
  });
  $("genCutout").addEventListener("change", () => {
    if (gen.type === "road") gen.roadCutout = $("genCutout").checked;
    else if (["grass", "leaves"].includes(gen.type)) gen.terrainCutout = $("genCutout").checked;
    else if (["cane", "fence", "glass", "window", "door", "plastic", "fabric", "mechanical"].includes(gen.type))
      gen.surfaceCutout = $("genCutout").checked;
    else return;
    updateGenControls();
    genChange();
  });
  $("randomSeed").addEventListener("click", () => {
    gen.seed = Math.floor(Math.random() * 999999999);
    $("genSeed").value = gen.seed;
    genChange();
  });
  $("genResume").addEventListener("click", () => {
    genChange();
    selectView("converted");
  });
  $("compactPreview").addEventListener("click", () =>
    setPreviewCompact(!document.body.classList.contains("preview-compact")),
  );
  for (const key of ["base", "alt", "joint", "cols", "rows", "gap", "wear", "grain"]) {
    $("gen" + key).addEventListener("input", (ev) => {
      gen[key] = ["base", "alt", "joint"].includes(key) ? ev.target.value : +ev.target.value;
      if (gen.type === "wood" && key === "rows") {
        materialDetailsUI();
        syncPrecise();
      }
      if (gen.type === "road" && ["alt", "joint"].includes(key)) gen.roadColorMode = "custom";
      const out = $("gen" + key + "Out");
      if (out) out.textContent = gen[key] + (["cols", "rows"].includes(key) ? "" : "%");
      genChange();
    });
  }
  document
    .querySelectorAll("[data-gen-page]")
    .forEach((b) => b.addEventListener("click", () => setGenPage(b.dataset.genPage)));
  document
    .querySelectorAll("[data-layer-page]")
    .forEach((b) => b.addEventListener("click", () => setLayerPage(b.dataset.layerPage)));
  $("layerBack").addEventListener("click", closeLayer);
  $("layerRemove").addEventListener("click", () => deleteLayer(selectedLayer));
  $("shuffleLayerColors").onclick=()=>{
    const layer=gen.layers[selectedLayer];
    if (!layer || layer.type==="placed") return;
    historyCommit();
    if (!$("layerColor").hidden) layer.color=varyColor(layer.color,55);
    if (layer.type==="coats") {
      layer.undercoat=varyColor(layer.undercoat,50);
      layer.primer=varyColor(layer.primer,35);
    }
    if (!$("layerInks").hidden) {
      for (const input of $("layerInks").querySelectorAll('input[type="color"]')) {
        if (!input.closest("label").hidden) layer[input.id.slice(3)]=varyColor(input.value,48);
      }
    }
    refreshLayers();
    genChange();
    historyCommit();
  };
  $("layerDuplicate").addEventListener("click", () => duplicateLayer(selectedLayer, true));
  $("layerUp").addEventListener("click", () => moveLayer(selectedLayer, -1));
  $("layerDown").addEventListener("click", () => moveLayer(selectedLayer, 1));
  $("layerName").addEventListener("change", () => {
    const l = gen.layers[selectedLayer];
    if (!l) return;
    l.name = $("layerName").value.trim().slice(0, 36) || layerDefaults[l.type].name;
    refreshLayers();
  });
  for (const key of [
    "Color",
    "Undercoat",
    "Primer",
    "Blend",
    "Opacity",
    "Scale",
    "Angle",
    "Coverage",
    "Softness",
    "Enabled",
    "GradientMode",
  ]) {
    const el = $("layer" + key);
    el.addEventListener("input", () => {
      const l = gen.layers[selectedLayer];
      if (!l) return;
      const k = key === "GradientMode" ? "gradientMode" : key.toLowerCase();
      l[k] =
        key === "Enabled"
          ? el.checked
          : ["Opacity", "Scale", "Angle", "Coverage", "Softness"].includes(key)
            ? +el.value
            : el.value;
      const out = $("layer" + key + "Out");
      if (out) out.textContent = el.value + (key === "Angle" ? "°" : key === "Scale" ? "" : "%");
      genChange();
    });
  }
  $("layerFinish").addEventListener("change",()=>refreshPaintFinish(gen.layers[selectedLayer]));
  for (const channel of ["Metallic","Roughness"]) {
    const id="layerPaint"+channel;
    $(id).addEventListener("input",()=>{
      const l=gen.layers[selectedLayer];
      if (l?.type!=="paint" && l?.type!=="camo") return;
      // Newly added layers may not yet have passed through project validation.
      const slots=l.type==="paint" ? ["alt","joint"] : ["alt","joint","camo4","camo5","camo6"];
      for (const slot of slots) l[slot+channel] ??= l["paint"+channel];
      l[$("layerFinish").value+channel]=+$(id).value;
      $(id+"Out").textContent=$(id).value+"%";
      genChange();
    });
  }
  for (const key of [...Object.keys(layerExtraValues),"darkCoverage","outsideReach","runLength","pinning","breakup"]) {
    const id = "layer" + key[0].toUpperCase() + key.slice(1),
      el = $(id);
    el.addEventListener("input", () => {
      const l = gen.layers[selectedLayer];
      if (!l) return;
      l[key] = +el.value;
      if (key==="relief") syncContactControl(l);
      $(id + "Out").textContent = el.value + "%";
      genChange();
    });
  }
  $("layerExtendOpacity").addEventListener("change",ev=>{
    const l=gen.layers[selectedLayer];
    if(!l || !Object.hasOwn(layerDefaults[l.type],"extendOpacity"))return;
    l.extendOpacity=ev.target.checked;
    $("layerOutsideReachField").hidden=!l.extendOpacity;
    syncPrecise();
    syncLayerChannels(l);
    genChange();
  });
  $("layerStencil").addEventListener("change",ev=>{
    const l=gen.layers[selectedLayer];
    if (l?.type!=="paint") return;
    l.stencil=ev.target.checked;
    refreshLayers(true);
    genChange();
  });
  for (const key of ["alt","joint","camo4","camo5","camo6"])
    $("ink"+key).addEventListener("input",ev=>{
      const l=gen.layers[selectedLayer];
      if (l?.type!=="camo" && l?.type!=="paint") return;
      l[key]=ev.target.value;
      genChange();
    });
  for (const key of ["Pattern", "Placement"])
    $("layer" + key).addEventListener("change", (ev) => {
      const l = gen.layers[selectedLayer];
      if (!l) return;
      if (key==="Pattern" && l.type==="camo") Object.assign(l,camoPaintSettings(ev.target.value));
      else l[key.toLowerCase()] = ev.target.value;
      refreshLayers(true);
      genChange();
    });
  for (const key of ["Mode", "Threshold", "Falloff", "Radius", "Invert"]) {
    const el = $("layerMask" + key);
    el.addEventListener("input", () => {
      const l = gen.layers[selectedLayer];
      if (!l) return;
      l["mask" + key] = key === "Mode" ? el.value : key === "Invert" ? el.checked : +el.value;
      refreshGeometryMaskUI();
      genChange();
    });
  }
  updateGenControls();
  setGenPage("material");
  e.resolution.value = String(DEFAULT_RESOLUTION);
  selectPanel("generate");
  selectView("converted");
  // Session recovery schedules the first texture once the saved source is known.
  document.addEventListener(
    "DOMContentLoaded",
    () => {
      if (typeof initSessionRecovery === "undefined" && !renderedTarget && !queued) render();
    },
    { once: true },
  );
}
