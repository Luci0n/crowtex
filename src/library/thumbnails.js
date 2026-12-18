"use strict";

// Virtual surface choices organize decals without changing saved generator IDs.
const decalGroups = {
  graffiti: { label: "Graffiti & lettering", patterns: ["graffiti", "graffitiTag", "graffitiThrow", "graffitiFlare", "graffitiHollow", "stencil"] },
  signs: {
    label: "Signs & markings",
    patterns: ["hazard", "hazardTile", "warning", "arrow", "sign", "metalSign", "poster", "assetLabel", "roller"],
  },
  damage: {
    label: "Surface damage",
    patterns: ["cracks", "fissure", "paintChips", "scratches", "bullet", "impact", "scorch", "blast"],
  },
  dirt: { label: "Dirt & runoff", patterns: ["grime", "dust", "oil", "oilDrips", "leaks", "rustLeaks", "bootPrint", "tireTrack", "cupRing"] },
  blood: {
    label: "Bloodstains",
    patterns: [
      "classic",
      "spray",
      "bloodSpatter",
      "bloodArc",
      "bloodDrops",
      "dripping",
      "bloodTrail",
      "smear",
      "bloodWipe",
      "bloodPool",
      "bloodPerimeter",
      "bloodAbsorb",
      "bloodTransfer",
    ],
  },
};
function decalGroupKey(pattern) {
  return Object.keys(decalGroups).find((k) => decalGroups[k].patterns.includes(pattern)) || "blood";
}
function decalGroupRecipe(group) {
  return builtinMaterials.decal.find((card) => card.settings.surfacePattern === decalGroups[group].patterns[0]);
}
function surfaceChoiceLabel(choice) {
  return choice.startsWith("decal:") ? decalGroups[choice.split(":")[1]].label : materials[choice].label;
}
let surfaceRenderVersion = 0,
  surfaceThumbnailObserver = null;
const thumbnailSize = 112,
  renderedThumbnails = new Map();
function surfaceThumbnailRecipe(type) {
  const [actual, group] = type.split(":");
  if (group) return builtinGenerator(actual, decalGroupRecipe(group));
  const representative = { glass: "clear", window: "georgian", door: "classic", metal: "brushed", ceiling: "suspended" }[type];
  const cards = builtinMaterials[actual],
    card = cards?.find((p) => p.settings.surfacePattern === representative) || cards?.[0];
  if (actual === "glass" && card) {
    const g = builtinGenerator(actual, card);
    g.glassReflection = "window";
    g.base = "#82908b";
    g.alt = "#4d635d";
    [g.detail[3], g.detail[4], g.detail[5], g.detail[6], g.detail[7]] = [100, 48, 67, 75, 43];
    return g;
  }
  return card
    ? builtinGenerator(actual, card)
    : validateGenerator({
        ...materials[actual],
        type: actual,
        seed: 8241,
        detail: detailDefaults(actual),
        layers: [],
        surfacePattern: "classic",
      });
}
async function renderMaterialThumbnail(g, glassSwatch = false, w = thumbnailSize) {
  let surface, rgba;
  if (w === thumbnailSize && typeof Worker !== "undefined" && typeof OffscreenCanvas !== "undefined") {
    try {
      ({ surface, rgba } = await generateInWorker(g, w));
    } catch {
      /* Render locally when workers are unavailable. */
    }
  }
  if (!rgba) {
    surface = makeSurfaceBuffers(w);
    rgba = makeProcedural(g, w, surface);
  }
  const material = generatedPreviewMaps(surface, rgba, w), maps = material.maps;
  const architecture = g.type === "door" || g.type === "window";
  const ground = [
    "grass",
    "leaves",
    "dirt",
    "road",
    "asphalt",
    "cobble",
    "snow",
    "sand",
    "water",
    "lava",
    "moss",
  ].includes(g.type);
  const fabric = g.type === "fabric" ? fabricLayout(g.surfacePattern) : null,
    curtain = fabric === "curtain";
  const flat = architecture
    ? g.surfaceCutout
    : curtain ||
      fabric === "rug" ||
      (g.type === "fabric" && g.surfacePattern === "lace") ||
      ["glass", "decal", "fixture", "electrical","hardware", "foliage", "fence"].includes(g.type);
  const sphere =
    !flat && ["metal", "crystal", "organic", "marble", "plastic", "rubber", "fabric", "leather"].includes(g.type);
  const shape = flat && !glassSwatch ? "plane" : sphere ? "sphere" : "cube",
    textures = { main: material },
    mesh = makeMesh(shape, 16, textures, 1, shape === "plane" ? previewPlaneAspect(material) : 1);
  if (shape === "cube") {
    const edge = glassSwatch ? [139, 202, 183] : hexRGB(g.base).map((c) => c * 0.73);
    textures.edge = decorMaterial(edge, glassSwatch ? 36 : 172, glassSwatch ? "glass" : undefined);
    for (let i = 2; i < mesh.vertices.length; i += 11) mesh.vertices[i] *= glassSwatch ? 0.045 : 0.15;
    for (const group of mesh.groups.slice(1)) group.surface = "edge";
  }
  const relief = displaceMesh(
    mesh,
    textures,
    g.type === "glass" ? 0 : curtain ? 0.2 : maps.calibration ? 0.16 : 0.1,
    1,
    true,
  );
  if (ground)
    for (let i = 0; i < relief.vertices.length; i += 11)
      for (const k of [i + 1, i + 4, i + 7]) {
        const y = relief.vertices[k];
        relief.vertices[k] = relief.vertices[k + 1];
        relief.vertices[k + 1] = -y;
      }
  const eye = glassSwatch
    ? [2.24, 1.56, 4.3]
    : flat
      ? [1.67, 0.91, 5]
      : sphere
        ? [1.3, 1.6, 4.5]
        : architecture
          ? [1.08, 0.74, 5]
          : ground
            ? [2.16, 4.2, 3.28]
            : [2.45, 2.18, 5];
  const extent = glassSwatch ? 1.17 : flat ? 1.59 : sphere ? 1.64 : 1.36;
  const mvp = matMultiply(orthographic(-extent, extent, -extent, extent, 0.05, 16), lookAt(eye, [0, 0, 0]));
  const light = {
    dir: unit([-0.51, 0.74, 0.61]),
    color: [1, 0.96, 0.91],
    power: 1.19,
    ambient: 0.52,
    fill: 0.21,
    studio: g.type === "glass" ? 1.08 : 0.73,
    normalInfluence: 1,
    distance: 3.5,
    shadowStrength: 0,
    aoStrength: 0,
  };
  const bloom = surface.emission.some((v) => v > 28) ? 0.31 : 0,
    sceneRange = bloom ? 2 : 1;
  const image = rasterizeMaterial(
    relief,
    mvp,
    eye,
    light,
    1,
    "lit",
    textures,
    w,
    w,
    false,
    null,
    sceneRange,
    true,
  );
  applyScreenEffects(
    image,
    w,
    w,
    {
      bloom,
      threshold: 0.78,
      radius: 18,
      vignette: 0.28,
      exposure: 0.015,
      gamma: 1.04,
      contrast: 1.04,
      saturation: 1,
      pixel: 1,
      scan: 0,
      chroma: 0,
      grain: 0,
    },
    sceneRange,
  );
  return new ImageData(image, w, w);
}
// Built-in contact sheets are produced by tools/bake-previews.mjs.
const previewRoot = "assets/previews/",
  previewSheets = new Map();
async function loadPreviewAsset(file, json = false) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(previewRoot + file, {
      signal: controller.signal,
      priority: "low",
      cache: json ? "no-cache" : "default",
    });
    if (!response.ok) return null;
    return json ? await response.json() : await createImageBitmap(await response.blob());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
function previewSheet(catalog, index) {
  const file = catalog.files[Math.floor(index / catalog.capacity)];
  if (!file) return null;
  let entry = previewSheets.get(file);
  if (!entry || (entry.retryAt && entry.retryAt < Date.now())) {
    entry = {};
    entry.promise = loadPreviewAsset(file).then((bitmap) => {
      if (!bitmap) entry.retryAt = Date.now() + 30000;
      return bitmap;
    });
  }
  // Keep just four decoded sheets. Other sheets can be reused from HTTP cache.
  previewSheets.delete(file);
  previewSheets.set(file, entry);
  if (previewSheets.size > 4) previewSheets.delete(previewSheets.keys().next().value);
  return entry.promise;
}
const previewCatalog =
  location.protocol === "file:" || !window.createImageBitmap
    ? Promise.resolve(null)
    : loadPreviewAsset(
        "catalog.json?v=" + document.querySelector('meta[name="crowtex-version"]').content,
        true,
      ).then((catalog) => {
        if (!catalog?.entries || !catalog.files?.length) return null;
        void previewSheet(catalog, 0);
        return catalog;
      });
let previewWarmTimer;
function warmPresetPreviews(type) {
  clearTimeout(previewWarmTimer);
  previewWarmTimer = setTimeout(async () => {
    const catalog = await previewCatalog;
    if (!catalog || navigator.connection?.saveData) return;
    await previewSheet(catalog, 0);
    if ($("surfaceThumb").dataset.surface !== type) return;
    // The baker packs the folder covers into the leading sheets.
    void previewSheet(catalog, catalog.capacity);
    const folder = presetFolders.get(type);
    for (const item of folder?.recipes.slice(0, 8) ?? []) {
      const index = catalog.entries[item.key];
      if (index != null) void previewSheet(catalog, index);
    }
  }, 180);
}
// Offline copies and new recipes still have the procedural renderer. Serialize
// those jobs so fast scrolling cannot flood the generator worker.
let thumbnailQueue = Promise.resolve();
// Folder covers share the same renderer in the atlas baker and offline editor.
async function renderPreviewRecipe(recipe, glassSwatch=false, size=thumbnailSize) {
  if (!Array.isArray(recipe)) return renderMaterialThumbnail(recipe, glassSwatch, size);
  if (recipe.length===1) return renderMaterialThumbnail(recipe[0], false, size);
  const canvas=document.createElement("canvas"), source=document.createElement("canvas");
  canvas.width=canvas.height=source.width=source.height=size;
  const ctx=canvas.getContext("2d"), n=recipe.length;
  ctx.imageSmoothingQuality="high";
  for (const [i,g] of recipe.entries()) {
    source.getContext("2d").putImageData(await renderMaterialThumbnail(g,false,size),0,0);
    const left=i/n, right=(i+1)/n, skew=.105, gap=.009;
    ctx.save();
    ctx.scale(size,size);
    ctx.beginPath();
    ctx.moveTo(i ? left+skew+gap : 0,0);
    ctx.lineTo(i===n-1 ? 1 : right+skew-gap,0);
    ctx.lineTo(i===n-1 ? 1 : right-skew-gap,1);
    ctx.lineTo(i ? left-skew+gap : 0,1);
    ctx.closePath();
    ctx.clip();
    const zoom = ["foliage","decal","fixture","electrical","hardware"].includes(g.type) ? .98 : 1.31;
    const center = g.type==="fabric" && g.surfacePattern==="drawnCurtains" ? .245 : .5;
    ctx.drawImage(source,(left+right)/2-zoom*center,(1-zoom)/2,zoom,zoom);
    ctx.restore();
  }
  return ctx.getImageData(0,0,size,size);
}

// Keep small, independent tiles so changing folders cannot evict the visible
// cards along with their atlas. Never retain a dialog or its canvas here.
const thumbnailJobs=new Map();
let thumbnailBytes=0;
function rememberThumbnail(key,tile){
  const limit=((navigator.deviceMemory || 8)<=4 || innerWidth<600 ? 12 : 32)*1024**2;
  renderedThumbnails.set(key,tile);
  thumbnailBytes+=tile.width*tile.height*4;
  while(thumbnailBytes>limit && renderedThumbnails.size){
    const oldest=renderedThumbnails.keys().next().value;
    const old=renderedThumbnails.get(oldest);
    thumbnailBytes-=old.width*old.height*4;
    renderedThumbnails.delete(oldest);
  }
}
async function loadThumbnail(key,getRecipe,current){
  const catalog=await previewCatalog;
  // The metal atlas predates the new layouts.
  const index=/^(surface:metal$|builtin:metal:)/.test(key)?null:catalog?.entries[key];
  if(!current())return null;
  const sheet=index==null?null:await previewSheet(catalog,index);
  const tile=document.createElement("canvas");
  if(sheet){
    const {size,columns,capacity}=catalog,cell=index%capacity;
    tile.width=tile.height=size;
    tile.getContext("2d").drawImage(sheet,(cell%columns)*size,Math.floor(cell/columns)*size,
      size,size,0,0,size,size);
  }else{
    const job=thumbnailQueue.then(async()=>{
      if(!current())return null;
      await new Promise(requestAnimationFrame);
      if(!current())return null;
      return renderPreviewRecipe(getRecipe(),key==="surface:glass");
    });
    thumbnailQueue=job.catch(()=>{});
    const data=await job;
    if(!data)return null;
    tile.width=data.width;
    tile.height=data.height;
    tile.getContext("2d").putImageData(data,0,0);
  }
  rememberThumbnail(key,tile);
  return tile;
}
async function paintThumbnail(canvas,key,getRecipe,isCurrent,fallback){
  if(!isCurrent())return;
  try{
    let tile=renderedThumbnails.get(key);
    if(tile){
      // A warm gallery paints synchronously, before the next browser frame.
      renderedThumbnails.delete(key);
      renderedThumbnails.set(key,tile);
    }else{
      let job=thumbnailJobs.get(key);
      if(!job){
        const callers=new Set([isCurrent]);
        const current=()=>Array.from(callers).some(valid=>valid());
        const promise=loadThumbnail(key,getRecipe,current).finally(()=>thumbnailJobs.delete(key));
        job={callers,promise};
        thumbnailJobs.set(key,job);
      }else job.callers.add(isCurrent);
      tile=await job.promise;
      if(!isCurrent())return;
      if(!tile)return paintThumbnail(canvas,key,getRecipe,isCurrent,fallback);
    }
    canvas.width=tile.width;
    canvas.height=tile.height;
    canvas.getContext("2d").drawImage(tile,0,0);
    canvas.dataset.rendered="lit";
  }catch{
    if(!isCurrent())return;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle=fallback;
    ctx.fillRect(0,0,canvas.width,canvas.height);
  }
}
function observeThumbnails(dialog, pending, isCurrent, paint) {
  // Fill the leading rows together, without a frame of latency per card.
  const observer =
    typeof IntersectionObserver === "undefined"
      ? null
      : new IntersectionObserver(
          (entries) => {
            if (!isCurrent()) return;
            for (const { target, isIntersecting } of entries)
              if (isIntersecting && pending.has(target)) {
                void paint(pending.get(target));
                pending.delete(target);
                observer.unobserve(target);
              }
          },
          { root: dialog.querySelector(".dialog-scroll"), rootMargin: "180px" },
        );
  let i = 0;
  for (const [target, item] of pending) {
    if (!observer || i++ < 12) {
      void paint(item);
      pending.delete(target);
    } else observer.observe(target);
  }
  return observer;
}
function updateSurfaceThumb(type) {
  const canvas = $("surfaceThumb");
  if (canvas.dataset.surface === type) return;
  canvas.dataset.surface = type;
  delete canvas.dataset.rendered;
  warmPresetPreviews(type);
  const ctx = canvas.getContext("2d"),
    fallback = materials[type.split(":")[0]].base;
  ctx.fillStyle = fallback;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  void paintThumbnail(
    canvas,
    "surface:" + type,
    () => surfaceThumbnailRecipe(type),
    () => canvas.dataset.surface === type,
    fallback,
  );
}

// Placement, rotation and opacity do not change the source thumbnail.
// Reuse the lit preview queue, including its bounded cache and stale checks.
function paintConnectionThumb(canvas,link,wall=false,delay=0) {
  clearTimeout(canvas.thumbTimer);
  const token=canvas.thumbToken=Symbol();
  const current=()=>canvas.isConnected && canvas.thumbToken===token;
  canvas.thumbTimer=setTimeout(()=>{
    if (!current()) return;
    const recipe={...link.generator,surfaceCutout:!wall && link.cutout!==false};
    const key="linked:"+JSON.stringify(recipe);
    if (canvas.thumbKey===key && canvas.dataset.rendered) return;
    canvas.thumbKey=key;
    delete canvas.dataset.rendered;
    void paintThumbnail(canvas,key,()=>recipe,current,recipe.base);
  },delay);
}
