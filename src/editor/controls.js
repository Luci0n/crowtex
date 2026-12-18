"use strict";

function roadControl(id) {
  const d = roadControlDefs[id],
    row = document.createElement("div"),
    label = document.createElement("label"),
    group = document.createElement("div"),
    input = document.createElement(d.options ? "select" : "input"),
    out = document.createElement("output");
  row.className = "field";
  label.textContent =
    id === "size" && gen.roadLayout === "crosswalk"
      ? "Stripe length"
      : id === "size" && ["hatch", "chevron"].includes(gen.roadLayout) && gen.roadRepeat
        ? "Island width"
        : d.label;
  const mode = gen.roadLayout;
  if (id === "spacing") {
    if (roadLayouts[mode].network) label.textContent = "Shoulder width";
    if (mode === "crossStop") label.textContent = "Stop setback";
  }
  if (id === "size" && roadLayouts[mode].network) label.textContent = "Stop setback";
  if (id === "count" && roadLayouts[mode].network) label.textContent = "Dashes per tile";
  if (id === "count" && ["parking","angleParking"].includes(mode)) label.textContent = "Parking spaces";
  if (id === "size" && ["parking","angleParking"].includes(mode)) label.textContent = "Bay depth";
  if (id === "width" && mode === "yield") label.textContent = "Triangle width";
  label.htmlFor = "roadControl-" + id;
  input.id = label.htmlFor;
  input.setAttribute("aria-label", label.textContent);
  const show = () => {
    const val = roadValue(gen, d.key);
    if (d.toggle) input.checked = !!val;
    else input.value = String(val);
    out.textContent = (d.decimal ? Number(val).toFixed(d.decimal) : val) + (d.suffix || "");
  };
  if (d.options) {
    for (const opt of d.options) {
      const [val, txt] = Array.isArray(opt) ? opt : [opt, String(opt)];
      const directions = mode === "curve" || mode === "corner" ? ["Bottom + right","Bottom + left","Top + left","Top + right"]
        : mode === "tJunction" ? ["Branch up","Branch right","Branch down","Branch left"]
        : mode === "twoLane" || mode === "multiLane" ? ["Vertical","Horizontal","Vertical (180)","Horizontal (270)"] : null;
      input.add(new Option(id==="rotation" && directions ? directions[val/90] : txt, val));
    }
    group.append(input);
  } else if (d.toggle) {
    input.type = "checkbox";
    group.className = "road-toggle";
    group.append(input);
  } else {
    input.type = "range";
    input.min = d.min;
    input.max = d.max;
    input.step = d.step;
    group.className = "range-set";
    group.append(input, out);
  }
  input.addEventListener(d.options || d.toggle ? "change" : "input", () => {
    gen[d.key] = d.toggle ? input.checked : +input.value;
    if (id === "divider") updateGenControls();
    if (id === "edges") $("genjoint").closest("label").hidden = !input.checked;
    show();
    genChange();
  });
  show();
  row.append(label, group);
  return row;
}
function updateRoadUI() {
  const active = gen.type === "road";
  $("roadDetails").hidden = $("roadPattern").hidden = !active;
  $("roadEditPattern").hidden = !active;
  if (!active) return;
  const layout = roadLayouts[gen.roadLayout] || roadLayouts.dashed;
  $("roadLayout").value = gen.roadLayout || "dashed";
  const spans = $("roadSpan"),
    island = ["hatch", "chevron"].includes(gen.roadLayout);
  $("roadSpanField").hidden = !layout.repeat;
  if (layout.repeat) {
    const options =
      gen.roadLayout === "tJunction"
        ? [
            ["standalone", "Closed edges"],
            ["strip", "Open approaches (modular)"],
          ]
        : [
            ["strip", island ? "Continuous strip" : "Continuous row"],
            ...(layout.full ? [["full", "Full tile"]] : []),
            ["standalone", "Standalone"],
          ];
    spans.replaceChildren(...options.map(([value, label]) => new Option(label, value)));
    spans.value = gen.roadRepeat ? (layout.full && gen.roadFullSpan ? "full" : "strip") : "standalone";
  }
  const noSize = gen.roadRepeat && ((layout.full && gen.roadFullSpan) || gen.roadLayout === "stopLine");
  $("roadShape").replaceChildren(...layout.controls.filter(id => {
    if(layout.network && ["count","dash"].includes(id)) return [0,3].includes(gen.roadDivider);
    return id !== "size" || !noSize;
  }).map(roadControl));
  $("roadPlacement").replaceChildren(...["rotation", "x", "y"].map(roadControl));
  const paint = $("roadPaint");
  paint.replaceChildren();
  if (layout.allowEdges) paint.append(roadControl("edges"));
  $("roadHint").textContent = island
    ? gen.roadRepeat
      ? gen.roadFullSpan
        ? "Stripe phase repeats across both axes. No island border."
        : "The island joins continuously along its length. Use Full tile for a borderless repeat in both directions."
      : "A bounded, standalone island."
    : layout.hint ||
      (layout.repeat
        ? "Continuous row joins at the tile edges. Standalone leaves a margin."
        : "Placement wraps across texture boundaries. Individual symbols remain discrete.");
}

function initRoadControls() {
  const select = $("roadLayout"),
    groups = new Map();
  for (const [value, layout] of Object.entries(roadLayouts)) {
    if (!groups.has(layout.group)) {
      const group = document.createElement("optgroup");
      group.label = layout.group;
      groups.set(layout.group, group);
      select.append(group);
    }
    groups.get(layout.group).append(new Option(layout.label, value));
  }
  select.addEventListener("change", () => {
    const previous = gen.roadLayout;
    const connected = roadLayouts[previous]?.network && roadLayouts[select.value].network;
    gen.roadLayout = select.value;
    if (connected) {
      if (select.value === "twoLane" || previous === "twoLane") gen.roadLanes = 2;
      if (select.value === "multiLane" && previous === "twoLane") gen.roadLanes = 4;
      gen.roadRepeat = true;
    } else Object.assign(gen, roadLayoutDefaults(select.value));
    if (!connected && gen.roadColorMode !== "custom") {
      Object.assign(gen, roadPaintDefaults(select.value));
      $("genalt").value = gen.alt;
      $("genjoint").value = gen.joint;
    }
    updateGenControls();
    genChange();
  });
  $("roadSpan").addEventListener("change", () => {
    gen.roadRepeat = $("roadSpan").value !== "standalone";
    gen.roadFullSpan = $("roadSpan").value === "full";
    updateGenControls();
    genChange();
  });
  $("roadEditPattern").addEventListener("click", () => setGenPage("pattern"));
}

let layerSerial = 0;
function regenerate(size = +e.resolution.value) {
  if (!genActive || !genDirty) return;
  const W = Math.max(256, size);
  source.width = source.height = W;
  generatedSurface = makeSurfaceBuffers(W);
  source.getContext("2d").putImageData(new ImageData(makeProcedural(projectGenerator(), W, generatedSurface), W, W), 0, 0);
  originalW = originalH = W;
  filename = projectGenerator().type + "-" + projectGenerator().seed;
  $("fileinfo").textContent = filename + ".png";
  genDirty = false;
}
function genChange() {
  syncConnectionEdit();
  if (gen.type === "electrical" && gen.detail[1]) $("slotEditor")?.drawModules?.();
  if (gen.type==="mechanical" && gen.surfacePattern==="gauge") updateDialReading();
  if (gen.type === "ceiling") syncCeilingPlan();
  if (gen.type === "ceiling" || gen.type === "fixture") syncLightPower();
  const wasImported = !genActive;
  genActive = true;
  genDirty = true;
  job++;
  $("genResume").hidden = true;
  $("error").textContent = "";
  schedule();
  if (wasImported) resetMaterialHistory();
}
let layerPage = "look",
  editingLayer = false;
/* Inline exact input for every range control. Reset and random actions use the
   same input event as dragging, so there is only one source of truth. */
let activeValueInput = null;
const preciseScales = { gamma: 100, lightDistance: 10 };
function roadDefault(key) {
  const defaults = roadLayoutDefaults(gen.roadLayout);
  if (Object.hasOwn(defaults,key)) return defaults[key];
  if (key === "roadSpeed") return 30;
  return materials.road[key];
}
// The generator stores plant density as a percentage even for count sliders.
function mushroomSlider(input) {
  return gen.type === "foliage" && gen.foliageType === "mushrooms" && input.id === "materialDetail0";
}
function mushroomDisplay(density) {
  return 1 + Math.round(density * 0.14);
}
function mushroomDensity(count) {
  return Math.round(((count - 1) * 100) / 14);
}
// Wallpaper layouts share normalized shape controls so swapping patterns preserves proportions.
function wallpaperCount(input) {
  if (gen.type!=="wallpaper") return null;
  const index=gen.surfacePattern==="wave"?9:8;
  if(input.id!=="materialDetail"+index) return null;
  return {botanical:[4,12,2],fan:[6,26,2],lattice:[2,6,2],dahlia:[5,16,1],
    atomic:[6,20,2],wave:[2,6,1],check:[7,26,1],zellige:[6,12,2]}[gen.surfacePattern];
}
function wallpaperCountDisplay([min,max,step],percent) {
  return min+step*Math.round((max-min)/step*percent/100);
}
function storedSliderValue(input, value) {
  const count=wallpaperCount(input);
  if(count) return Math.round(100*(value-count[0])/(count[1]-count[0]));
  return mushroomSlider(input) ? mushroomDensity(value) : value;
}
function sliderDefault(input) {
  const id = input.id;
  if (id.startsWith("placement-")) return placementDefaults[id.slice(10)];
  if ((gen.type === "door" && id === "materialDetail22") || (gen.type === "window" && id === "materialDetail29"))
    return glazingDefault(gen);
  const count=wallpaperCount(input);
  if(count) return wallpaperCountDisplay(count,50);
  if (mushroomSlider(input)) return mushroomDisplay(detailDefaults(gen.type)[0]);
  if (id.startsWith("materialDetail")) return detailDefaults(gen.type)[+id.slice(14)];
  if (id.startsWith("roadControl-")) return roadDefault(roadControlDefs[id.slice(12)].key);
  if (id.startsWith("gen")) return materials[gen.type][id.slice(3)];
  if (id.startsWith("layerMask")) return { layerMaskThreshold: 50, layerMaskFalloff: 25, layerMaskRadius: 5 }[id];
  if (id.startsWith("layer")) {
    const l = gen.layers[selectedLayer],
      key = id[5].toLowerCase() + id.slice(6);
    if (l && typeof layerDefaults[l.type]?.[key]==="number" && l.type!=="camo") return layerDefaults[l.type][key];
    if (l?.type==="camo") {
      const value=camoPaintSettings(l.pattern)[key] ?? layerDefaults.camo[key];
      if (typeof value==="number") return value;
    }
    return key === "coverage"
      ? 55
      : key === "softness"
        ? 45
        : (layerExtraValues[key] ?? layerDefaults[l?.type]?.[key]);
  }
  return defaults[id] ?? mapDefaults[id] ?? input.defaultValue ?? input.min;
}
function sliderBounds(input) {
  const min = Number(input.min || 0),
    max = Number(input.max || 100),
    step = Number(input.step) || 1;
  return { min, max, step };
}
function setSlider(input, value) {
  if (!input || input.disabled) return;
  const { min, max, step } = sliderBounds(input);
  if (!Number.isFinite(value)) value = +input.value;
  input.value = String(clamp(Math.round((value - min) / step) * step + min, min, max));
  input.dispatchEvent(new Event("input", { bubbles: true }));
  syncPrecise();
}
function shuffledRange(min, max, step, current) {
  // Uniformly sample valid ticks except the current one. Never clamp an
  // out-of-bounds draw to an endpoint or ping-pong between neighbouring ticks.
  const last = Math.floor((max - min) / step + 1e-7);
  if (last < 1) return min;
  const skip = Math.round((current - min) / step);
  if (skip < 0 || skip > last) return Number((min + Math.floor(Math.random() * (last + 1)) * step).toFixed(6));
  const tick = Math.floor(Math.random() * last);
  return Number((min + (tick + (tick >= skip ? 1 : 0)) * step).toFixed(6));
}
function randomSlider(input) {
  const { min, max, step } = sliderBounds(input);
  setSlider(input, shuffledRange(min, max, step, +input.value));
}
function sliderDisplayScale(input) {
  return input.id === "materialDetail19" && gen.type === "fabric" ? 5 / 9 : preciseScales[input.id] || 1;
}
function inputDisplay(input) {
  const factor = sliderDisplayScale(input);
  return String(Math.round((+input.value / factor) * 10000) / 10000);
}
// Compare with reset values, independent of undo history and the last preset.
const placementDefaults={size:32,x:50,y:50,rotation:0,offsetMM:0,opacity:100,depth:100,contact:70,wrap:false};
let markerFrame=0, markerBase, markerKey;
function scheduleSettingMarkers() {
  if(!markerFrame) markerFrame=requestAnimationFrame(syncSettingMarkers);
}
function syncSettingMarkers() {
  markerFrame=0;
  const grid=document.querySelector(".settings-grid");
  if(!grid) return;
  const layer=gen.layers[selectedLayer];
  const key=gen.type+":"+layer?.type;
  if(key!==markerKey) {
    markerBase=validateGenerator({type:gen.type,layers:layer && layer.type!=="placed"?[{type:layer.type}]:[]});
    markerKey=key;
  }
  const base=markerBase;
  const reference={...base,...defaults,...mapDefaults,...postDefaults,...environmentControlDefaults,
    resolution:DEFAULT_RESOLUTION,genSeed:base.seed,openingWallMaterial:base.wallMaterial,wallRepeat:1};
  const active=new Set();
  for(const input of grid.querySelectorAll("input[id],select[id],textarea[id]")) {
    const id=input.id;
    let def=reference[id];
    if (id.startsWith("placement-")) def=placementDefaults[id.slice(10)];
    else if (id.startsWith("materialDetail") || id.startsWith("roadControl-")) def=sliderDefault(input);
    else if (id.startsWith("gen") && id!=="genSeed") def=base[id.slice(3)];
    else if (id.startsWith("layer") && id.length>5) {
      const key=id[5].toLowerCase()+id.slice(6);
      def=base.layers[0]?.[key];
      if(input.type==="range") def=sliderDefault(input) ?? def;
    } else if(def==null && presetPreviewIds.includes(id)) {
      if(input.type==="checkbox") def=input.defaultChecked;
      else if(input.options) def=Array.from(input.options).find(o=>o.defaultSelected)?.value ?? input.options[0]?.value;
      else def=input.defaultValue;
    }
    if(def==null || typeof def==="object") continue;
    const check=input.type==="checkbox";
    const value=check?input.checked:input.value;
    const changed=input.type==="range" || input.type==="number" ? +value!==+def :
      String(value).toLowerCase()!==String(def).toLowerCase();
    if(!changed) continue;
    // Anchor to the value itself. A field can have several unrelated inputs,
    // and a label can span the whole row or put its swatch before its text.
    const mark=id==="resolution" ? grid.querySelector('[data-resolution][aria-pressed="true"]') :
      input.type==="range" ? input.closest(".range-set")?.querySelector(".precise-number") || input : input;
    const display=check ? (def?"on":"off") : input.options ?
      Array.from(input.options).find(option=>option.value===String(def))?.textContent || def :
      input.type==="range" ? +def/sliderDisplayScale(input) : def;
    const description="Modified. Default "+display;
    if(mark) {
      active.add(mark);
      if(mark.dataset.modified!==description) mark.dataset.modified=description;
    }
    for(const control of [input,input.closest(".range-set")?.querySelector(".precise-number")]) {
      if(!control || (control.hasAttribute("aria-description")&&!control.hasAttribute("data-setting-change"))) continue;
      if(control.getAttribute("aria-description")!==description) {
        control.setAttribute("aria-description",description);
        control.setAttribute("data-setting-change","");
      }
      active.add(control);
    }
  }
  for(const el of grid.querySelectorAll("[data-modified],[data-setting-change]")) {
    if(active.has(el)) continue;
    delete el.dataset.modified;
    if(el.hasAttribute("data-setting-change")) {
      el.removeAttribute("aria-description");
      el.removeAttribute("data-setting-change");
    }
  }
}

function syncPrecise() {
  scheduleSettingMarkers();
  document.querySelectorAll(".range-set input[type=range]").forEach((input) => {
    const group = input.parentElement;
    if (!group.classList.contains("precise")) augmentSlider(input);
    const number = group.querySelector(".precise-number"),
      menu = group.querySelector(".value-menu");
    if (number && document.activeElement !== number) number.value = inputDisplay(input);
    const label =
      document.querySelector('label[for="' + input.id + '"]')?.textContent.trim() ||
      input.getAttribute("aria-label") ||
      input.id;
    if (number) {
      number.disabled = input.disabled;
      number.setAttribute("aria-label", label + " exact value");
      number.title = "Enter " + label + " directly";
    }
    if (menu) {
      menu.disabled = input.disabled;
      menu.setAttribute("aria-label", label + " value actions");
      menu.title = label + ": reset, randomize or step";
    }
  });
  if (activeValueInput?.isConnected) $("valueCurrent").textContent = inputDisplay(activeValueInput);
}
// Render examples only while the user is inspecting a detail. Use the same
// cached lighting pass as the material browser, without editing the recipe.
async function compareMapExamples(samples,valid,map) {
  const size=160;
  const data=await Promise.all(samples.map(({recipe})=>rawPreview(recipe,size,()=>!valid())));
  if (!valid() || !data.every(Boolean)) return;
  // A shared scale preserves differences in amplitude between the two settings.
  let span=0.001;
  if (map==="height") for (const {surface,rgba} of data)
    for (let i=0;i<surface.height.length;i++)
      if (rgba[4*i+3]) span=Math.max(span,Math.abs(surface.height[i]-.5));
  data.forEach(({surface,rgba},index)=>{
    const {canvas,caption}=samples[index];
    canvas.width=canvas.height=size;
    const image=new ImageData(size,size);
    for (let i=0;i<surface.height.length;i++) {
      const v=map==="height" ? 128+(surface.height[i]-.5)*124/span :
        map==="roughness" ? surface.roughness[i]*255 : surface.metallic[i], j=i*4;
      image.data[j]=image.data[j+1]=image.data[j+2]=v;
      image.data[j+3]=rgba[j+3];
    }
    canvas.getContext("2d").putImageData(image,0,0);
    caption.textContent=map[0].toUpperCase()+map.slice(1)+" · "+caption.textContent;
  });
}
function showValueExamples(input) {
  const examples=$("valueExamples"), help=$("valueHelp");
  examples.replaceChildren();
  examples.hidden=true;
  help.textContent=input.dataset.help || "";
  help.hidden=!help.textContent;
  if (!input.dataset.exampleScope || !genActive) return;
  const {min,max,step}=sliderBounds(input);
  const inset=Math.round((max-min)*.12/step)*step;
  const unit=input.dataset.unit??"";
  const valid=()=>examples.firstChild===first && $("valueActions").open;
  const first=document.createElement("figure"),samples=[];
  examples.hidden=false;
  for (const value of [min+inset,max-inset]) {
    const figure=examples.children.length?document.createElement("figure"):first;
    const canvas=document.createElement("canvas"),caption=document.createElement("figcaption");
    caption.textContent=Number((value/sliderDisplayScale(input)).toFixed(2))+unit;
    canvas.width=canvas.height=128;
    figure.append(canvas,caption);
    examples.append(figure);
    const recipe=settingExample(input,value);
    samples.push({canvas,recipe,caption});
  }
  const showLit=()=>{
    if (!valid()) return;
    for (const {canvas,recipe} of samples)
      paintThumbnail(canvas,"example:"+JSON.stringify(recipe),()=>recipe,valid,recipe.base).then(()=>{
        if (valid() && !canvas.dataset.rendered) examples.hidden=true;
      });
  };
  if (input.dataset.exampleMap) compareMapExamples(samples,valid,input.dataset.exampleMap).catch(showLit);
  else showLit();
}
function augmentSlider(input) {
  const group = input.parentElement;
  if (group.classList.contains("precise")) return;
  group.classList.add("precise");
  const factor = sliderDisplayScale(input),
    { min, max, step } = sliderBounds(input),
    label =
      document.querySelector('label[for="' + input.id + '"]')?.textContent.trim() ||
      input.getAttribute("aria-label") ||
      input.id;
  const num = document.createElement("input");
  num.type = "number";
  num.className = "precise-number";
  num.inputMode = "decimal";
  num.min = min / factor;
  num.max = max / factor;
  num.step = step / factor;
  num.value = inputDisplay(input);
  num.setAttribute("aria-label", label + " exact value");
  num.title = "Enter " + label + " directly";
  num.addEventListener("change", () => {
    const val = num.value.trim();
    setSlider(input, val === "" ? +input.value : Number(val) * factor);
    num.value = inputDisplay(input);
  });
  num.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      num.blur();
    }
    if (ev.key === "Escape") {
      num.value = inputDisplay(input);
      num.blur();
    }
  });
  const menu = document.createElement("button");
  menu.type = "button";
  menu.className = "value-menu";
  menu.textContent = "⋯";
  menu.title = label + ": reset, randomize or step";
  menu.setAttribute("aria-label", label + " value actions");
  menu.addEventListener("click", () => {
    activeValueInput = input;
    $("valueActionTitle").textContent =
      document.querySelector('label[for="' + input.id + '"]')?.textContent.trim() || label;
    $("valueCurrent").textContent = inputDisplay(input);
    $("valueActions").showModal();
    showValueExamples(input);
  });
  group.append(num, menu);
}
function resetGeneratorMaterial() {
  const previous = gen,
    type = gen.type,
    group = type === "decal" ? decalGroupKey(gen.surfacePattern) : null;
  gen = {
    ...gen,
    ...materials[type],
    type,
    seed: 8241,
    surfacePattern: "classic",
    decalText: "",
    decalSubtext: "",
    detail: detailDefaults(type),
    ...(group ? decalGroupRecipe(group).settings : {}),
  };
  delete gen.surfaceFinish;
  if (group) gen.detail = gen.detail.slice();
  updateGenControls();
  genChange();
  syncGeneratorPreviewMesh(previous);
}
const fabricColorways = {
  cloth: [
    ["#dfcba7", "#a84f3d", "#6e3631"],
    ["#819caa", "#203b55", "#ebdfc2"],
    ["#b6bd96", "#4f654b", "#243a35"],
    ["#d0a478", "#633c3a", "#e8d5af"],
    ["#ab9db4", "#53385e", "#dbc7a6"],
    ["#d9d3c8", "#3d3e42", "#201d24"],
    ["#cebd8c", "#445969", "#a34b36"],
    ["#a7bba6", "#2e5758", "#e5bc85"],
  ],
  drapes: [
    ["#903f50", "#4e222f", "#c6915e"],
    ["#376864", "#1f393f", "#b8a372"],
    ["#a47758", "#604236", "#ddab6d"],
    ["#506983", "#2a3b57", "#c6b18c"],
    ["#957d91", "#5c4a63", "#c9a782"],
    ["#b0aca0", "#686f6f", "#a4865d"],
  ],
  sheer: [
    ["#ede2ca", "#fff3dc", "#bba681"],
    ["#e8e8dc", "#fffdf1", "#a6b3af"],
    ["#adc2c6", "#e1edef", "#7b9da9"],
    ["#dae0c2", "#eef2dc", "#9aa98a"],
    ["#e3cad0", "#f7e8e6", "#ae8290"],
    ["#c5b9d1", "#e9deed", "#977ea3"],
  ],
  carpet: [
    ["#892f3d", "#253c57", "#edc99e", "#6c8e73"],
    ["#2f435d", "#983c42", "#ead7ab", "#9a9b5a"],
    ["#946137", "#55384f", "#f0deb1", "#577d77"],
    ["#5d2e41", "#41706b", "#edd5b0", "#c4805b"],
    ["#536346", "#734745", "#e1cc9c", "#527880"],
    ["#b19261", "#314354", "#fbebc9", "#8d5048"],
    ["#854f44", "#35596a", "#e6c997", "#798455"],
    ["#4a536d", "#70383c", "#ebd0a9", "#ac8458"],
  ],
};
const fenceColorways = [
  ["#b4b7b0", "#777e7b", "#393f3c"],
  ["#777e82", "#434e56", "#282f34"],
  ["#515655", "#2b302f", "#1c211f"],
  ["#5d7055", "#354830", "#202b1c"],
  ["#4c6973", "#324951", "#212f34"],
  ["#9a7966", "#634738", "#402c24"],
  ["#a6a08c", "#746c59", "#413b32"],
  ["#aaa39b", "#665c57", "#382f2a"],
];
function materialColorways(material=gen) {
  if (material.surfacePattern?.startsWith("camo"))
    return builtinMaterials[material.type].map(card=>card.settings).filter(s=>s.surfacePattern===material.surfacePattern);
  if (material.type === "fence") return fenceColorways.map(([base, alt, joint]) => ({ base, alt, joint }));
  if (material.type === "fabric") {
    const pattern = material.surfacePattern,
      layout = fabricLayout(pattern);
    const family =
      layout === "rug"
        ? "carpet"
        : fabricIsSheer(pattern) || pattern === "lace"
          ? "sheer"
          : layout === "curtain"
            ? "drapes"
            : "cloth";
    return fabricColorways[family].map(([base, alt, joint, rugAccent]) => ({ base, alt, joint, rugAccent }));
  }
  const palettes = (builtinMaterials[material.type] || []).map((card) => card.settings);
  if (material.type === "road") return palettes.filter((settings) => settings.roadLayout === material.roadLayout);
  if (material.type === "decal")
    return palettes.filter(
      (settings) => decalGroupKey(settings.surfacePattern) === decalGroupKey(material.surfacePattern),
    );
  return palettes;
}
function shuffledColorway(keys, current, material=gen) {
  const reference = current.map(hexRGB);
  const recipes = materialColorways(material),
    defaults = materials[material.type];
  const anchors = recipes.length
    ? recipes
    : [material.type === "road" ? { ...defaults, ...roadPaintDefaults(material.roadLayout) } : defaults];
  const palettes = anchors.map((palette) => keys.map((key, i) => hexRGB(safeHex(palette[key], current[i]))));
  const difference = (palette) =>
    palette.reduce(
      (sum, color, i) =>
        sum + color.reduce((distance, channel, j) => distance + Math.abs(channel - reference[i][j]), 0),
      0,
    ) /
    (keys.length * 3);
  const distinct = palettes.filter((palette) => difference(palette) >= 12);
  const choices = distinct.length ? distinct : palettes;
  const primary = choices[Math.floor(Math.random() * choices.length)];
  const secondary = palettes[Math.floor(Math.random() * palettes.length)];
  const blend = material.type === "road" ? 0 : 0.08 + Math.random() * 0.22;
  const shift = (Math.random() < 0.5 ? -1 : 1) * (0.06 + Math.random() * 0.13);
  const accents = material.type === "road" ? [keys.indexOf("alt"), keys.indexOf("joint")] : [];
  const colors = primary.map((color, i) =>
    rgbHex(
      color.map((channel, j) => {
        const value = mix(channel, secondary[i][j], blend),
          amount = accents.includes(i) ? 0.25 : 1;
        return shift > 0 ? mix(value, 255, shift * amount) : mix(value, 0, -shift * amount);
      }),
    ),
  );
  if (colors.join() !== current.join()) return colors;
  const base = reference[0],
    target = base.reduce((sum, v) => sum + v, 0) > 382.5 ? 0 : 255;
  colors[0] = rgbHex(base.map((value) => mix(value, target, 0.16)));
  return colors;
}
// Keep fittings in one metal family, with contrasting trim and a brighter lock.
function shuffleDoorParts() {
  const inputs = $("doorPartSwatches").querySelectorAll("input");
  if (!inputs.length) return;
  const metal = hexRGB(gen.doorMetal);
  const accent = hexRGB(differentOption(["#d3aa68", "#ced3d6", "#b57855", "#ddd2b5"]));
  const dark = metal.reduce((sum, v) => sum + v, 0) < 360;
  const levels = {
    Grip: dark ? 0.62 : 0.24,
    Mount: dark ? 0.12 : 0.66,
    Lock: 0.85,
    Hinge: 0.36,
    Plate: 0.5,
    Strap: 0.04,
  };
  for (const input of inputs) {
    const part = input.id.slice(4, -5);
    const tone = levels[part] + (Math.random() - 0.5) * 0.06;
    const finish = metal.map((v, i) => mix(v, accent[i], part === "Lock" || part === "Grip" ? 0.62 : 0.17));
    gen[input.id] = rgbHex(finish.map((v) => mix(v, 255 * tone, 0.72)));
  }
}
// The section header also works while the pane is folded. Skip only
// color roles that are hidden for the current material or layout.
function applyMaterialColors(reset) {
  const group = $("materialColorControls");
  const inputs = [...group.querySelectorAll('input[type="color"]')].filter(
    (input) => !input.closest("#doorPartSwatches") && sectionControlAvailable(input, group),
  );
  if (!inputs.length) return;
  const keys = inputs.map((input) => input.id.replace(/^gen/, ""));
  const current = inputs.map((input) => input.value);
  let colors;
  if (reset) {
    const type = gen.type;
    const preset = builtinMaterials[type]?.find(({ settings }) =>
      type === "road"
        ? settings.roadLayout === gen.roadLayout
        : gen.surfacePattern !== "classic" && settings.surfacePattern === gen.surfacePattern,
    );
    const defaults = validateGenerator({ type, ...preset?.settings });
    if (type === "road") Object.assign(defaults, roadPaintDefaults(gen.roadLayout));
    colors = keys.map((key, index) => safeHex(defaults[key], current[index]));
  } else colors = shuffledColorway(keys, current);
  for (const [index, key] of keys.entries()) {
    gen[key] = colors[index];
    inputs[index].value = colors[index];
  }
  if (gen.type === "door") {
    if (reset) for (const input of $("doorPartSwatches").querySelectorAll("input")) delete gen[input.id];
    else shuffleDoorParts();
    refreshDoorPalette();
  }
  if (gen.type === "road" && (reset || keys.some((key, i) => key !== "base" && colors[i] !== current[i])))
    gen.roadColorMode = reset ? "auto" : "custom";
  $("baseSwatch").style.background = gen.base;
}
function changeMaterialColors(reset = false) {
  historyCommit();
  applyMaterialColors(reset);
  genChange();
  historyCommit();
}
function varyColor(hex, amount = 15) {
  return rgbHex(hexRGB(hex).map((v) => clamp(v + (Math.random() - 0.5) * amount * 2, 0, 255)));
}
function varyValue(v, min, max, spread = 0.32, current = v) {
  // Shift the sampling interval at a bound instead of piling draws on the bound.
  const span = Math.max(1, Math.round((max - min) * spread));
  const first = clamp(Math.round(v - span / 2), min, max - span);
  return shuffledRange(first, first + span, 1, current);
}
function varyMaterialValues(randomType = false) {
  if (connectionEdit) randomType=false;
  const previous = { type: gen.type, surfacePattern: gen.surfacePattern, foliageType: gen.foliageType };
  const type = randomType ? differentOption(Object.keys(materials), gen.type) : gen.type;
  const cards = builtinMaterials[type] || [];
  const pool = cards.filter((c) => c.settings.surfacePattern !== gen.surfacePattern);
  const choices = pool.length ? pool : cards;
  const next = choices.length
    ? builtinGenerator(type, choices[Math.floor(Math.random() * choices.length)])
    : validateGenerator({ type });
  next.layers = gen.layers;
  next.seed = Math.floor(Math.random() * 999999999);
  for (const key of ["base", "alt", "joint"]) next[key] = varyColor(next[key], type === "road" ? 4 : 13);
  for (const key of ["wear", "grain"]) next[key] = clamp(next[key] + Math.round(Math.random() * 24) - 12, 0, 100);
  gen = next;
  updateGenControls();
  if (type === "door") {
    shuffleDoorParts();
    refreshDoorPalette();
  }
  genChange();
  syncGeneratorPreviewMesh(previous);
  notify("New " + materials[type].label.toLowerCase() + " variation");
}
function differentOption(choices, current) {
  const alternatives = choices.filter((value) => value !== current);
  return alternatives.length ? alternatives[Math.floor(Math.random() * alternatives.length)] : current;
}
function varySectionControl(input) {
  if (input.tagName === "SELECT") {
    return differentOption(
      [...input.options].filter((option) => !option.hidden && !option.disabled).map((option) => option.value),
      input.value,
    );
  }
  const { min, max, step } = sliderBounds(input),
    current = +input.value;
  return shuffledRange(min, max, step, current);
}
function sectionControlAvailable(input, pane) {
  const hidden = input.closest("[hidden]");
  return !input.disabled && (!hidden || !pane.contains(hidden) || hidden === pane);
}
function varyLayerSettings(reset) {
  const layers = editingLayer ? [gen.layers[selectedLayer]] : gen.layers;
  for (const layer of layers) {
    if(reset) { delete layer.excludedMaps; delete layer.mapStrength; delete layer.mapValues; }
    if (layer.type==="placed") {
      if(reset) {
        Object.assign(layer.link,{x:50,y:50,rotation:0,size:32,depth:100,contact:70,offsetMM:0,wrapEdges:false});
        layer.opacity=100;
      } else {
        for(const key of ["x","y"]) layer.link[key]=varyValue(layer.link[key],15,85,.5);
        layer.link.size=varyValue(layer.link.size,10,75,.35);
      }
      continue;
    }
    if (reset) {
      const { id, maskSeed, name, enabled, type } = layer;
      const [defaults] = validateGenerator({
        type: gen.type,
        layers: [{ type, pattern: layerPatternValue(type, "", true) }],
      }).layers;
      Object.assign(layer, defaults, { id, maskSeed, name, enabled });
    } else {
      if (layer.type==="paint") {
        layer.pattern=differentOption(Object.keys(layerPatterns("paint")),layer.pattern);
        for (const key of ["color","alt","joint"]) layer[key]=varyColor(layer[key],18);
        layer.scale=varyValue(layer.scale,1,12,0.35);
        continue;
      }
      if (layer.type==="camo") {
        const key=differentOption(Object.keys(camoPrints),layer.pattern);
        Object.assign(layer,camoPaintSettings(key));
        layer.buildup=varyValue(layer.buildup,0,100,0.25);
        layer.paintRoughness=varyValue(layer.paintRoughness,0,100,0.25);
        continue;
      }
      layer.color = varyColor(layer.color, 18);
      if (layer.type === "coats") {
        layer.undercoat = varyColor(layer.undercoat, 22);
        layer.primer = varyColor(layer.primer, 15);
      }
      layer.opacity = varyValue(layer.opacity, 0, 100, 0.45);
      layer.scale = varyValue(layer.scale, 1, 48, 0.45);
      layer.pattern = differentOption(Object.keys(layerPatterns(layer.type)), layer.pattern);
      for (const key of ["coverage", "softness", ...Object.keys(layerExtraValues)])
        layer[key] = varyValue(layer[key] ?? layerExtraValues[key] ?? 50, 0, 100, 0.4);
    }
  }
}
function varyGeneratorSection(pane, reset) {
  const section = pane.dataset.genPane,
    previous = { type: gen.type, foliageType: gen.foliageType };
  const defaults = validateGenerator({ type: gen.type });
  if (gen.type === "door" || gen.type === "window")
    defaults.detail[gen.type === "door" ? 22 : 29] = glazingDefault(gen);
  historyCommit();
  if (section === "material") {
    applyMaterialColors(reset);
    gen.seed = reset ? defaults.seed : (gen.seed + 1 + Math.floor(Math.random() * 999999999)) % 1000000000;
    for (const [id, key] of [
      ["leafShape", "leafShape"],
      ["foliageType", "foliageType"],
      ["openingWallMaterial", "wallMaterial"],
      ["wallScale", "wallScale"],
      ["wallRelief", "wallRelief"],
    ]) {
      if (defaults[key] === undefined) continue;
      if (reset) gen[key] = defaults[key];
      else if (sectionControlAvailable($(id), pane)) gen[key] = varySectionControl($(id));
    }
    if (reset)
      for (const key of ["decalText", "decalSubtext", "surfaceCutout", "terrainCutout", "roadCutout"])
        if (defaults[key] !== undefined) gen[key] = defaults[key];
  } else if (section === "pattern") varyDesignPart(reset, defaults);
  else if (section === "layers") varyLayerSettings(reset);
  updateGenControls();
  genChange();
  if (gen.type === "foliage" && gen.foliageType !== previous.foliageType) syncGeneratorPreviewMesh(previous);
  historyCommit();
}
function initPrecision() {
  document.addEventListener("input",event=>{
    if(!fxDrag) scheduleSettingMarkers();
  });
  document.querySelectorAll(".range-set input[type=range]").forEach(augmentSlider);
  document.addEventListener("input", (ev) => {
    const input=ev.target;
    if (!input.matches("input[type=range]")) return;
    if (!fxDrag) return syncPrecise();
    const number=input.closest(".range-set")?.querySelector(".precise-number");
    if(number) {
      number.value=inputDisplay(input);
      if(input.value===defaults[input.id]) delete number.dataset.modified;
      else number.dataset.modified="Modified. Default "+defaults[input.id];
    }
  });
  document.addEventListener("change", () => requestAnimationFrame(syncPrecise));
  document.addEventListener("click", () => requestAnimationFrame(syncPrecise));
  document
    .querySelectorAll("[data-close-dialog]")
    .forEach((b) => b.addEventListener("click", () => $(b.dataset.closeDialog).close()));
  for (const [id, delta] of [
    ["valueMinus", -1],
    ["valuePlus", 1],
  ])
    $(id).addEventListener("click", () => {
      const el = activeValueInput;
      if (el) setSlider(el, +el.value + sliderBounds(el).step * delta);
    });
  $("valueReset").addEventListener("click", () => {
    if (activeValueInput) setSlider(activeValueInput, +sliderDefault(activeValueInput));
    $("valueActions").close();
  });
  $("valueRandom").addEventListener("click", () => {
    if (activeValueInput) randomSlider(activeValueInput);
    $("valueActions").close();
  });
  $("generatorActions").addEventListener("click", () => $("generatorActionDialog").showModal());
  for (const [id, fn] of [
    ["randomMaterialValues", () => varyMaterialValues()],
    ["randomTexture", () => varyMaterialValues(true)],
    ["resetMaterialValues", resetGeneratorMaterial],
  ])
    $(id).addEventListener("click", () => {
      $("generatorActionDialog").close();
      fn();
    });
  syncPrecise();
}
