"use strict";

const MAX_SURFACE_LAYERS=16;

function safeNum(v, def, min, max) {
  return Number.isFinite(Number(v)) ? clamp(Number(v), min, max) : def;
}
function safeHex(v, def) {
  return typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : def;
}
// Only follow a glazing change while the finish still uses the previous default.
function glazingDefault(g) {
  if (g.type === "door")
    return g.doorGlass === "frosted" || ((!g.doorGlass || g.doorGlass === "auto") && g.surfacePattern === "glazed")
      ? 55
      : 12;
  return !facadeProfile(g.surfacePattern) && g.windowGlass === "frosted" ? 57 : 12;
}

function boardLink(value) {
  if(typeof value!=="string" || !/^https?:\/\/[^/]/i.test(value) || /\s|\\/.test(value)) return "";
  try {
    const url=new URL(value);
    return url.username || url.password ? "" : url.href;
  } catch { return ""; }
}

function validateGenerator(raw, nested = false) {
  if (!raw || !Object.hasOwn(materials, raw.type)) throw Error("Unknown material type");
  // Expand the former fire layout before validating saved presets and autosaves.
  if (raw.type === "door" && raw.surfacePattern === "fire") {
    raw = {
      ...raw,
      surfacePattern: "steel",
      doorFrameProfile: "slim",
      doorPane: "narrow",
      doorHardware: !raw.doorHardware || ["auto", "panic"].includes(raw.doorHardware) ? "pad" : raw.doorHardware,
      doorGlass: !raw.doorGlass || raw.doorGlass === "auto" ? "clear" : raw.doorGlass,
    };
  }
  const type = raw.type,
    g = { ...materials[type], type, seed: Math.round(safeNum(raw.seed, 8241, 0, 999999999)), layers: [] };
  for (const part of ["all","1","2","3","4","5","6","7","8","9"]) {
    for (const key of ["roughness","metallic","emission"]) {
      const value=raw.surfaceFinish?.[part]?.[key];
      if (Number.isFinite(value)) ((g.surfaceFinish??={})[part]??={})[key]=Math.max(0,Math.min(100,Math.round(value)));
    }
  }
  for (const k of ["base", "alt", "joint"]) g[k] = safeHex(raw[k], g[k]);
  for (const [k, a, b] of [
    ["cols", 1, 16],
    ["rows", 1, 16],
    ["gap", 0, 30],
    ["wear", 0, 100],
    ["grain", 0, 100],
  ])
    g[k] = Math.round(safeNum(raw[k], g[k], a, b));
  if (["cane", "fence", "glass", "window", "door", "plastic", "decal", "fabric", "mechanical"].includes(type))
    g.surfaceCutout =
      type === "decal" ||
      (typeof raw.surfaceCutout === "boolean" ? raw.surfaceCutout : !!materials[type].surfaceCutout);
  if (type === "glass") {
    g.glassReflection = ["strips", "softbox", "window"].includes(raw.glassReflection)
      ? raw.glassReflection
      : "none";
    g.glassPaneAspect = ["portrait2x3", "portrait1x2", "landscape3x2", "landscape2x1"].includes(raw.glassPaneAspect)
      ? raw.glassPaneAspect
      : "square";
    g.glassCrackReach = ["frame", "release"].includes(raw.glassCrackReach) ? raw.glassCrackReach : "mixed";
  }
  if (type === "decal") {
    g.decalText = typeof raw.decalText === "string" ? raw.decalText.slice(0, 32) : "";
    g.decalSubtext = typeof raw.decalSubtext === "string" ? raw.decalSubtext.slice(0, 40) : "";
  }
  if (["door", "window"].includes(type))
    g.openingPlacement =
      raw.openingPlacement === "leafBottom" && type === "door"
        ? "leafBottom"
        : raw.openingPlacement === "bottom"
          ? "bottom"
          : "center";
  if (type === "door" || type === "window") {
    g.wallMaterial = ["smooth", "brick", "stone", "concrete", "stucco", "timber", "metal", "tile"].includes(
      raw.wallMaterial,
    )
      ? raw.wallMaterial
      : openingWallDefaults.wallMaterial;
    for (const key of ["wallScale", "wallRelief"])
      g[key] = Math.round(safeNum(raw[key] ?? openingWallDefaults[key], openingWallDefaults[key], 0, 100));
  }
  if (type === "door") {
    g.doorTrim = safeHex(raw.doorTrim, g.joint);
    g.garageProfile = ["flat", "raised", "ribbed"].includes(raw.garageProfile) ? raw.garageProfile : "standard";
    g.doorStraps = ["spear", "lily", "scroll", "none"].includes(raw.doorStraps) ? raw.doorStraps : "auto";
    g.doorKeyhole = raw.doorKeyhole === "off" ? "off" : "on";
    for (const part of ["Grip", "Mount", "Lock", "Hinge", "Plate", "Strap"]) {
      const key = "door" + part + "Color",
        color = safeHex(raw[key], null);
      if (color) g[key] = color;
    }
    for (const key of ["doorWall", "doorMetal", "doorTint"]) g[key] = safeHex(raw[key], g[key]);
    for (const [key, values] of Object.entries({
      doorHead: ["auto", "flat", "round", "pointed"],
      doorMaterial: ["auto", "wood", "painted", "paintedMetal", "metal"],
      doorOuterMaterial: ["auto", "wood", "painted", "paintedMetal", "metal", "stone"],
      doorFrameMaterial: ["auto", "wood", "painted", "paintedMetal", "metal", "stone"],
      doorFrameProfile: ["standard", "slim"],
      doorPane: ["auto", "narrow", "wide", "half", "full"],
      doorHardware: [
        "auto",
        "knob",
        "flutedKnob",
        "lever",
        "squareLever",
        "scrollLever",
        "pull",
        "knurledPull",
        "ring",
        "thumb",
        "cupPull",
        "pad",
        "panic",
        "none",
      ],
      doorGlass: ["auto", "none", "clear", "frosted", "wired", "warm", "stained", "boarded"],
      doorHingeStyle: ["visible", "hidden"],
      doorHinge: ["left", "right"],
      doorKick: ["auto", "none", "metal"],
      doorGlazingShape: ["auto", "flat", "round", "pointed", "circle", "diamond"],
      doorDetailStyle: ["realistic", "stylized"],
      doorFinish: ["matte", "satin", "gloss"],
    }))
      g[key] = values.includes(raw[key]) ? raw[key] : materials.door[key];
  }
  if (type === "window") {
    g.facadeACType = ["window", "split", "mixed"].includes(raw.facadeACType) ? raw.facadeACType : "none";
    g.facadeACMount = ["left", "right"].includes(raw.facadeACMount) ? raw.facadeACMount : "varied";
    g.apartmentBayLayout = ["estate", "tower"].includes(raw.apartmentBayLayout) ? raw.apartmentBayLayout : "mixed";
    g.balconyColor = safeHex(raw.balconyColor, safeHex(raw.windowWall, facadeDefaults.balconyColor));
    g.balconyRecess = Math.round(
      safeNum(raw.balconyRecess ?? facadeDefaults.balconyRecess, facadeDefaults.balconyRecess, 0, 100),
    );
    g.facadeACPosition = ["window", "above", "below", "beside", "ledge"].includes(raw.facadeACPosition)
      ? raw.facadeACPosition
      : "auto";
    for (const [key, min, max] of [
      ["facadeACCoverage", 0, 100],
      ["facadeACProjection", 0, 100],
      ["facadeACSize", 0, 100],
    ]) {
      g[key] = Math.round(safeNum(raw[key] ?? facadeDefaults[key], facadeDefaults[key], min, max));
    }
  }
  const glazing = type === "window" || type === "glass" || type === "door";
  const panelOffset = type === "door" ? 8 : 0;
  if (glazing) {
    g.stainColors = materials.window.stainColors.map((v, i) => safeHex(raw.stainColors?.[i], v));
    for (const [k, values] of Object.entries({
      stainPalette: ["auto", "azure", "fire", "forest", "pearl", "custom", "personal"],
      roseMotif: ["rosette", "star", "lace", "garden"],
      roseFlower: ["rose", "lily", "poppy"],
      stainPattern: ["auto", "plain", "diamond", "jewel", "flower", "rose", "dawn", "deco"],
      windowLight: ["auto", "on", "top", "center", "off"],
    }))
      g[k] = values.includes(raw[k]) ? raw[k] : values[0];
  }
  if (type === "window") {
    g.windowWall = safeHex(raw.windowWall, g.windowWall);
    g.windowTrim = safeHex(raw.windowTrim, g.windowTrim);
    for (const [k, values] of Object.entries({
      windowHead: ["auto", "flat", "round", "segmental", "pointed", "circle"],
      windowOuterMaterial: ["auto", "plain", "timber", "stone", "brick", "molded", "steel", "metal", "upvc"],
      windowFrame: ["auto", "plain", "timber", "stone", "brick", "molded", "steel", "metal", "upvc"],
      windowGlass: ["auto", "daylight", "dark", "warm", "frosted", "stained", "stainedLit", "boarded"],
    }))
      g[k] = values.includes(raw[k]) ? raw[k] : values[0];
  }
  g.surfacePattern =
    surfacePatterns[type] && Object.hasOwn(surfacePatterns[type], raw.surfacePattern)
      ? raw.surfacePattern
      : "classic";
  if (type === "ceiling") {
    g.fixtureFinish = safeHex(raw.fixtureFinish, g.fixtureFinish);
    const legacy = ["fluorescent", "led", "downlight"].includes(raw.surfacePattern);
    if (legacy) g.surfacePattern = "suspended";
    const lamp = legacy ? raw.surfacePattern : raw.ceilingLight ?? (g.surfacePattern === "linear" ? "strip" : "none");
    g.ceilingLight = ["downlight", "fluorescent", "fluorescentTile", "led", "ledTile", "strip"].includes(lamp) ? lamp : "none";
    const vent = raw.ceilingVent ?? (g.surfacePattern === "suspended" && lamp !== "downlight" ? "diffuser" : "none");
    g.ceilingVent = ["diffuser", "grille", "roundVent", "fan", "diffuserTile", "grilleTile", "roundVentTile", "fanTile"].includes(vent) ? vent : "none";
    if (typeof raw.ceilingPlan === "string" && /^[012]{256}$/.test(raw.ceilingPlan)) g.ceilingPlan = raw.ceilingPlan;
  }
  if (type === "door" && g.stainPattern === "auto") g.stainPattern = "rose";
  if (type === "glass" && !raw.stainPattern && g.surfacePattern !== "stained") g.stainPattern = "diamond";
  if ((type==="flat" || type==="fabric") && g.surfacePattern.startsWith("camo")) {
    g.camo4=safeHex(raw.camo4,"#23231c");
    g.camo5=safeHex(raw.camo5,"#879357");
    g.camo6=safeHex(raw.camo6,"#f2e0c0");
  }
  if (type === "fabric") {
    g.curtainEdges = ["tile", "hemmed"].includes(raw.curtainEdges)
      ? raw.curtainEdges
      : g.surfacePattern === "drawnCurtains"
        ? "tile"
        : "hemmed";
    g.rugAccent = safeHex(raw.rugAccent, materials.fabric.rugAccent);
    for (const [key, value] of Object.entries(fabricDesignDefaults)) {
      const choices = fabricDesignOptions[key];
      g[key] = choices
        ? choices.includes(raw[key])
          ? raw[key]
          : value
        : Math.round(safeNum(raw[key], value, 0, 100));
    }
  }
  const finishIndex = type === "door" ? 22 : type === "window" ? 29 : -1;
  g.detail = detailDefaults(type).map((v, i) =>
    Math.round(
      safeNum(
        raw.detail?.[i],
        i === finishIndex ? glazingDefault(g) : v,
        glazing && i === 25 + panelOffset ? 4 : glazing && i === 15 + panelOffset && type !== "window" ? 1 : 0,
        type === "water" && i === 4 ? 360 : glazing && i === 25 + panelOffset
          ? 12
          : glazing && i === 20 + panelOffset
            ? 400
            : glazing && i === 15 + panelOffset && type !== "window"
              ? 6
              : 100,
      ),
    ),
  );
  if (type === "water") {
    g.waterRain = typeof raw.waterRain === "boolean" ? raw.waterRain : g.surfacePattern === "rain";
    g.waterCaustics = typeof raw.waterCaustics === "boolean" ? raw.waterCaustics : g.surfacePattern === "caustics";
    // Older rain presets shared slot 14 with currents and eddies.
    if (g.surfacePattern === "rain" && raw.detail?.[15] == null) {
      g.detail[15] = g.detail[14];
      g.detail[14] = detailDefaults(type)[14];
    }
  }
  if (type === "fabric") {
    g.detail[24]=Math.min(3,g.detail[24]);
    g.detail[25]=Math.min(7,g.detail[25]);
  }
  if (type === "electrical") {
    const mark=raw.plateMark;
    if (mark && (mark.type==="text" || mark.type==="logo")) {
      const {type,w,h,bits}=mark;
      if (Number.isInteger(w) && w>0 && w<=256 && Number.isInteger(h) && h>0 && h<=72 &&
          typeof bits==="string" && bits.length===w*h && /^[0-9a-f]+$/.test(bits)) {
        g.plateMark={type,w,h,bits};
        if(type==="text") g.plateMark.text=typeof mark.text==="string"?mark.text.slice(0,24):"";
      }
    }
    if (Array.isArray(raw.electricalSlots)) {
      const slots = raw.electricalSlots.slice(0,3).map(value => {
        const slot = {};
        if (!value || typeof value !== "object") return slot;
        if (typeof value.kind === "string" && Object.hasOwn(surfacePatterns.electrical,value.kind))
          slot.kind = value.kind;
        for (const key of ["insert","trim"]) if (safeHex(value[key])) slot[key]=safeHex(value[key]);
        if (value.on === 0 || value.on === 1) slot.on=value.on;
        if (Number.isFinite(value.depth)) slot.depth=Math.round(clamp(value.depth,0,100));
        return slot;
      });
      if (slots.some(slot=>Object.keys(slot).length)) g.electricalSlots=slots;
    }
    for (const [index,max] of [[1,4],[2,3],[5,2],[7,1]]) g.detail[index]=Math.min(max,g.detail[index]);
  }
  if (type === "wallpaper") g.detail[12]=Math.min(5,g.detail[12]);
  if (type === "mechanical") {
    const link=boardLink(raw.qrLink);
    if (link && link.length<=256 && g.surfacePattern.startsWith("pcb")) g.qrLink=link;
    const mounts=mechanicalMounts[g.surfacePattern];
    if (mounts && Object.hasOwn(mounts,raw.mounting)) g.mounting=raw.mounting;
    if (g.detail[16]===customDialUnit && cleanDialText(raw.dialText)) g.dialText=cleanDialText(raw.dialText);
    if (validDialBands(raw.dialBands)) g.dialBands=raw.dialBands.map(b=>b.slice());
    if (validDialRange(raw.dialRange)) g.dialRange=raw.dialRange.slice();
    if (Object.hasOwn(mechanicalPanels,g.surfacePattern) && validPanelPlan(raw.panelPlan,g.surfacePattern.startsWith("pcb")?boardParts:panelComponents))
      g.panelPlan=raw.panelPlan.map(rect=>{
        const copy=rect.slice(0,5), settings=cleanComponent(rect[0],rect[5]);
        if (Object.keys(settings).length) copy.push(settings);
        return copy;
      });
    for (const i of [4,9,13,14,16,17,19]) {
      const [,def,min,max] = materialDetails.mechanical[i];
      g.detail[i] = Math.round(safeNum(raw.detail?.[i], def, min, max));
    }
  }
  if (type === "fixture" || type === "ceiling") {
    // Fixed 16-column addresses match ceilingPlan even after the grid is resized.
    g.lightLevels = {};
    for (const [key, levels] of Object.entries(raw.lightLevels || {})) {
      if (!/^(0|[1-9]\d{0,2})$/.test(key) || +key > (type === "fixture" ? 0 : 255) || !Array.isArray(levels)) continue;
      const values = levels.slice(0, 7).map(n => typeof n === "number" ? Math.round(safeNum(n, 100, 0, 100)) : 100);
      if (values.some(n => n !== 100)) g.lightLevels[key] = values;
    }
    const offset = g.detail.length - fixtureDetails.length;
    fixtureDetails.forEach(([, def, min, max], index) => {
      const i = offset + index;
      g.detail[i] = Math.round(safeNum(raw.detail?.[i], def, min, max));
    });
    // Preserve the old density slider when loading standalone vent projects.
    if (type === "fixture" && raw.detail?.[6] != null) {
      const key = g.surfacePattern === "grille" ? "slats" : "vanes";
      const index = offset + fixtureDetails.findIndex(d => d[7] === key);
      if (raw.detail[index] == null) g.detail[index] = key === "slats"
        ? Math.round(7 + g.detail[6] * 0.19) : Math.round(2 + g.detail[6] * 0.05);
    }
    // Older standalone fans used a 0–100 density control shared with vents.
    if (type === "fixture" && g.surfacePattern === "fan" && raw.detail?.[offset] == null)
      g.detail[offset] = Math.round(4 + g.detail[6] * 0.06);
  }
  if (type === "ceiling" && raw.surfacePattern === "downlight") g.detail[10] = 22 + g.detail[7] * 0.54;
  if (type === "fabric" && raw.detail?.[21] == null) g.detail[21] = g.detail[13];
  // Old projects ignored pane opacity unless the wall was cut out.
  if (type === "window" && !raw.independentGlassOpacity && !g.surfaceCutout) g.detail[13] = 100;
  if (type === "road") {
    g.roadLayout = Object.hasOwn(roadLayouts, raw.roadLayout) ? raw.roadLayout : "dashed";
    for (const d of Object.values(roadControlDefs)) {
      if (d.key === "wear" || d.key === "grain") continue;
      if (d.options) {
        const vals = d.options.map((x) => (Array.isArray(x) ? x[0] : x));
        g[d.key] = vals.includes(+raw[d.key]) ? +raw[d.key] : (g[d.key] ?? (d.key === "roadSpeed" ? 30 : vals[0]));
      } else if (d.toggle) g[d.key] = typeof raw[d.key] === "boolean" ? raw[d.key] : g[d.key];
      else g[d.key] = safeNum(raw[d.key], g[d.key], d.min, d.max);
    }
    if (!roadLayouts[g.roadLayout].allowEdges) g.roadEdges = false;
    g.roadColorMode = raw.roadColorMode === "custom" ? "custom" : "auto";
    g.roadCutout = raw.roadCutout === true;
    g.roadFullSpan = raw.roadFullSpan === true;
  }
  if (["grass", "leaves"].includes(type)) g.terrainCutout = raw.terrainCutout === true;
  if (type === "grass") g.grassStyle = Object.hasOwn(grassStyles, raw.grassStyle) ? raw.grassStyle : "natural";
  if (type === "leaves")
    g.leafShape = ["mixed", "oval", "lance", "birch", "oak", "maple", "ginkgo", "heart", "needle"].includes(
      raw.leafShape,
    )
      ? raw.leafShape
      : raw.leafShape === undefined
        ? "oval"
        : "mixed";
  if (type === "foliage")
    g.flowerType = ["poppy", "cosmos", "sunflower", "cornflower", "foxglove", "lace"].includes(raw.flowerType)
      ? raw.flowerType
      : "daisy";
  if (type === "foliage")
    g.foliageType = [
      "grass",
      "reeds",
      "fern",
      "broadleaf",
      "clover",
      "wildflower",
      "ivy",
      "bush",
      "branches",
      "vines",
      "mushrooms",
    ].includes(raw.foliageType)
      ? raw.foliageType
      : "grass";
  if (!nested && (type==="window" || type==="door") && raw.wallLink) {
    const link=materialConnection(raw.wallLink,true);
    if (link) g.wallLink=link;
  }
  if (Array.isArray(raw.layers))
    for (const [i, l] of raw.layers.slice(0, MAX_SURFACE_LAYERS).entries()) {
      const excluded=Array.isArray(l?.excludedMaps)?[...new Set(l.excludedMaps.filter(k=>
        ["color","height","normal","roughness","metallic","occlusion","emission","opacity","thickness","materialId"].includes(k)))]:[];
      const options=excluded.length?{excludedMaps:excluded}:{};
      for(const key of ["color","height","normal","roughness","metallic","occlusion","emission","opacity","thickness"]) {
        const value=l?.mapStrength?.[key];
        if(Number.isFinite(value) && value<100) (options.mapStrength??={})[key]=Math.max(0,Math.round(value));
      }
      for (const key of ["roughness","metallic","emission"]) {
        const value=l?.mapValues?.[key];
        if (Number.isFinite(value)) (options.mapValues??={})[key]=Math.max(0,Math.min(100,Math.round(value)));
      }
      if (!nested && l?.type==="placed") {
        const link=materialConnection(l.link);
        if (link) g.layers.push({...options,type:"placed",id:i+1,maskSeed:i+1,link,
          name:link.name,enabled:l.enabled!==false,color:link.generator.base,
          opacity:safeNum(l.opacity,100,0,100)});
        continue;
      }
      if (!l || !Object.hasOwn(layerDefaults, l.type)) continue;
      const d = layerDefaults[l.type],
        n = {
          ...d,...options,
          type: l.type,
          id: i + 1,
          maskSeed: Math.round(safeNum(l.maskSeed ?? l.id, i + 1, 0, 999999999)),
          name: typeof l.name === "string" ? l.name.trim().slice(0, 36) || d.name : d.name,
          enabled: l.enabled !== false,
          color: safeHex(l.color, d.color),
          blend: ["normal", "multiply", "screen", "overlay", "softlight", "add", "subtract"].includes(l.blend)
            ? l.blend
            : d.blend,
          gradientMode: l.gradientMode === "linear" ? "linear" : "repeat",
        };
      for (const [k, a, b, def] of [
        ["opacity", 0, 100, d.opacity],
        ["scale", 1, 48, d.scale],
        ["angle", 0, l.type==="rain" ? 360 : 180, d.angle],
        ["coverage", 0, 100, d.coverage ?? 55],
        ["softness", 0, 100, 45],
      ])
        n[k] = Math.round(safeNum(l[k], def, a, b));
      n.maskMode = ["none", "height", "low", "convex", "cavity"].includes(l.maskMode) ? l.maskMode : "none";
      n.maskThreshold = Math.round(safeNum(l.maskThreshold, 50, 0, 100));
      n.maskFalloff = Math.round(safeNum(l.maskFalloff, 25, 0, 100));
      n.maskRadius = Math.round(safeNum(l.maskRadius, 5, 1, 16));
      n.maskInvert = l.maskInvert === true;
      if(l.type==="rain")for(const key of ["runLength","pinning","breakup"])
        n[key]=Math.round(safeNum(l[key],d[key],0,100));
      if (Object.hasOwn(d,"extendOpacity")) {
        n.extendOpacity = l.extendOpacity === true;
        n.outsideReach=Math.round(safeNum(l.outsideReach,d.outsideReach,0,100));
      }
      if (l.type === "coats") {
        n.undercoat = safeHex(l.undercoat, d.undercoat);
        n.primer = safeHex(l.primer, d.primer);
      }
      n.pattern = layerPatternValue(l.type, l.pattern, false, g.type);
      n.placement = l.placement === "patch" ? "patch" : "whole";
      for (const [key, def] of Object.entries(layerExtraValues)) n[key] = Math.round(safeNum(l[key], d[key] ?? def, 0, 100));
      if (l.type==="camo") {
        const print=camoPaintSettings(n.pattern);
        for (const key of ["color","alt","joint","camo4","camo5","camo6"])
          n[key]=safeHex(l[key],print[key]);
        for (const key of ["markSize","markWidth","detail","darkCoverage","paintRoughness","buildup"])
          n[key]=Math.round(safeNum(l[key],print[key] ?? d[key],0,100));
      }
      if (l.type==="paint") {
        for (const key of ["alt","joint"]) n[key]=safeHex(l[key],d[key]);
        for (const key of ["markWidth","buildup","paintRoughness"])
          n[key]=Math.round(safeNum(l[key],d[key],0,100));
        n.stencil=l.stencil===true;
        n.angle=Math.round(n.angle/45)*45;
      }
      if (l.type==="paint" || l.type==="camo") {
        n.paintMetallic=Math.round(safeNum(l.paintMetallic,0,0,100));
        // Older projects used one finish for all inks.
        for (const slot of l.type==="paint" ? ["alt","joint"] : ["alt","joint","camo4","camo5","camo6"]) {
          for (const channel of ["Metallic","Roughness"]) {
            const key=slot+channel;
            n[key]=Math.round(safeNum(l[key],n["paint"+channel],0,100));
          }
        }
      }
      g.layers.push(n);
    }
  return g;
}
