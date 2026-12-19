"use strict";

const surfaceFamilies = {
  building: [
    "brick",
    "wood",
    "panel",
    "concrete",
    "tile",
    "stone",
    "roof",
    "checker",
    "plaster",
    "wallpaper",
    "window",
    "door",
    "ceiling",
    "fixture",
    "hardware",
    "electrical",
  ],
  industrial: ["metal", "asphalt", "road", "fence", "mechanical", "rubber", "plastic"],
  nature: [
    "cobble",
    "dirt",
    "grass",
    "leaves",
    "foliage",
    "bark",
    "rock",
    "sand",
    "snow",
    "ice",
    "moss",
    "lava",
    "water",
  ],
  other: ["fabric", "cane", "upholstery", "glass", "leather", "paper", "marble", "organic", "crystal", "flat"],
  decals: Object.keys(decalGroups).map((k) => "decal:" + k),
};
function currentSurfaceChoice() {
  return gen.type === "decal" ? "decal:" + decalGroupKey(gen.surfacePattern) : gen.type;
}
function syncSurfaceDiscovery() {
  const choice = currentSurfaceChoice(),
    name = surfaceChoiceLabel(choice);
  const layout =
    gen.type === "road" ? roadLayouts[gen.roadLayout]?.label : surfacePatterns[gen.type]?.[gen.surfacePattern];
  const count = presetFolders.get(choice)?.recipes.length || 0;
  $("surfacePickerName").textContent = name;
  $("surfacePickerLayout").textContent = layout || "";
  $("surfacePickerLayout").hidden = !layout;
  const presets = $("materialPresets"),
    label = count ? count + (count === 1 ? " preset for " : " presets for ") + name : "Browse material presets";
  $("materialPresetQuickCount").textContent = count ? String(count) : "";
  presets.setAttribute("aria-label", label);
  presets.title = label;
  updateSurfaceThumb(choice);
}
const layerFamilies = {
  "Paint & color": ["paint","camo","gilding","coats","peel","gradient"],
  "Wear & damage": ["cracks","scratches","edge","pits","rust","patina"],
  "Water & ice": ["rain","puddle","water","damp","frost","snow"],
  "Organic growth": ["ivy","moss","lichen","mold"],
  "Dirt & deposits": ["oil","soot","stains","salt","dust","mud","sand","gravel"],
  "Texture": ["noise","speckles"],
};

// Build the proposal once. Its seed, defaults and pattern are also used on click.
function proposedLayer(type,pattern,id) {
  const layer={...layerDefaults[type],id,type,enabled:true,maskSeed:id,
    coverage:layerDefaults[type].coverage ?? 55,softness:45,gradientMode:"repeat",pattern};
  if (type==="camo") Object.assign(layer,camoPaintSettings(pattern));
  return layer;
}

// One isolated worker retains the base and the entire existing layer prefix.
// It never evicts the main editor's incremental render or queues full-size jobs.
function layerGallerySession(base,cache) {
  let worker, previous, stopped=false, busy=false, timer;
  const queue=[], w=256;
  const scratch=document.createElement("canvas");
  scratch.width=scratch.height=w;
  function draw(canvas,image) {
    canvas.width=canvas.height=image.width;
    canvas.getContext("2d").drawImage(image,0,0);
    canvas.dataset.rendered="lit";
    canvas.parentNode.removeAttribute("aria-busy");
  }
  function pump() {
    if (busy || stopped) return;
    while (queue.length && !queue[0].current()) queue.shift();
    if (!queue.length) return;
    const {canvas,layer,current,key}=queue.shift();
    if (cache.has(key)) {
      draw(canvas,cache.get(key));
      return pump();
    }
    const g=validateGenerator({...base,layers:[...base.layers,layer]});
    busy=true;
    let retrying=false;
    function finish(data) {
      clearTimeout(timer);
      if (stopped) return;
      try {
        if (!data || data.error) throw Error(data?.error || "Missing preview");
        const {rgba,left=0,top=0,side=w}=data;
        if (rgba?.length!==4*w*w) throw Error("Incomplete preview");
        const image=document.createElement("canvas");
        image.width=image.height=176;
        const ctx=image.getContext("2d");
        scratch.getContext("2d").putImageData(new ImageData(rgba,w,w),0,0);
        // A previous worker version can return a full tile without crop coordinates.
        const visible=()=>ctx.getImageData(0,0,176,176).data.some((value,i)=>i%4===3 && value);
        ctx.drawImage(scratch,left,top,side,side,0,0,176,176);
        if (!visible()) {
          ctx.drawImage(scratch,0,0,176,176);
          if (!visible()) throw Error("Empty layer preview");
        }
        if(data.data && current())window.fitLightCard?.(canvas,data,w); cache.set(key,image);
        if (current()) draw(canvas,image);
      } catch (error) {
        if (!retrying) return fallback();
        if (current()) {
          console.warn("Layer preview",layer.type,error);
          canvas.dataset.rendered="unavailable";
          canvas.parentNode.removeAttribute("aria-busy");
          canvas.parentNode.querySelector("span").textContent+=" · Preview unavailable";
        }
      }
      busy=false;
      pump();
    }
    function fallback() {
      if (retrying || stopped) return;
      retrying=true;
      clearTimeout(timer);
      worker?.terminate();
      worker=null;
      requestAnimationFrame(()=>{
        if (stopped) return;
        try {
          const sf=makeSurfaceBuffers(w), cp=layerCheckpoint(g,w,previous);
          const rgba=makeProcedural(g,w,sf,0,w,null,cp);
          cp.input=null;
          previous=cp;
          finish(typeof layerDetailPreview==="function" ? layerDetailPreview(rgba,sf,cp,w,layer.type) : {rgba});
        } catch (error) { previous=null; finish({error}); }
      });
    }
    try {
      if (worker===undefined) worker=createGeneratorWorker();
      if (!worker) return fallback();
      worker.onmessage=({data})=>{if (!retrying) finish(data);};
      worker.onerror=worker.onmessageerror=fallback;
      timer=setTimeout(fallback,8000);
      worker.postMessage({g,W:w,start:0,end:w,incremental:true,layerPreview:canvas.closest(".studioQuick")?"inspect":true});
    } catch { fallback(); }
  }
  return {
    paint({canvas,layer},current) {
      const key=layer.type+":"+layer.pattern;
      if (cache.has(key)) return draw(canvas,cache.get(key));
      queue.push({canvas,layer,current,key});
      pump();
    },
    stop() { stopped=true; clearTimeout(timer); worker?.terminate(); queue.length=0; }
  };
}

function initLayerPicker() {
  const dialog=$("layerDialog"), grid=$("layerGrid"), filter=$("layerFamily"), search=$("layerSearch");
  let observer, session, cacheKey, version=0, replacing=null;
  const cache=new Map();
  for (const family of Object.keys(layerFamilies)) filter.add(new Option(family,family));

  function renderGallery() {
    observer?.disconnect();
    const ticket=++version, current=()=>dialog.open && version===ticket;
    const words=normalizeDiscoveryText(search.value).split(/\s+/).filter(Boolean);
    const matches=text=>words.every(word=>normalizeDiscoveryText(text).includes(word));
    const pending=new Map();
    grid.replaceChildren();
    grid.closest(".dialog-scroll").scrollTop=0;
    for (const [family,types] of Object.entries(layerFamilies)) {
      if (filter.value!=="all" && filter.value!==family) continue;
      for (const type of types) {
        const {name}=layerDefaults[type], patterns=layerPatterns(type,gen.type);
        const title=name+" "+type;
        // A specific search such as "gold leaf" opens that exact variation.
        const match=matches(title) ? null : Object.entries(patterns).find(([,label])=>matches(title+" "+label));
        if (!match && !matches(title)) continue;
        const pattern=match?.[0] ?? layerPatternValue(type,"",true,gen.type);
        const card=document.createElement("button"), canvas=document.createElement("canvas"),
          caption=document.createElement("span");
        card.type="button";
        card.className="builtin-preset-card";
        card.dataset.layerType=type;
        card.setAttribute("aria-busy","true");
        canvas.width=canvas.height=thumbnailSize;
        canvas.setAttribute("aria-hidden","true");
        if (genActive && source.width && source.height)
          canvas.getContext("2d").drawImage(source,0,0,thumbnailSize,thumbnailSize);
        const layer=proposedLayer(type,pattern,replacing?.id ?? layerSerial+1);
        if (replacing) {
          if (Object.hasOwn(layerDefaults[type],"extendOpacity")) {
            layer.extendOpacity=!!replacing.extendOpacity;
            layer.outsideReach=replacing.outsideReach ?? layer.outsideReach;
          }
          for (const key of ["enabled","opacity","maskSeed","maskMode","maskThreshold","maskFalloff","maskRadius","maskInvert","excludedMaps","mapStrength","mapValues"])
            if (key in replacing) layer[key]=replacing[key];
        }
        caption.textContent=match ? name+" · "+match[1] : name;
        card.append(canvas,caption);
        card.addEventListener("click",()=>{
          const index=replacing?gen.layers.indexOf(replacing):gen.layers.length;
          if (index<0 || index>=MAX_SURFACE_LAYERS) return;
          historyCommit();
          dialog.close();
          if (!replacing) layerSerial=layer.id;
          gen.layers[index]=layer;
          openLayer(index);
          genChange();
          historyCommit();
        });
        grid.append(card);
        pending.set(card,{canvas,layer});
      }
    }
    $("layerMatches").textContent=pending.size+(pending.size===1?" layer":" layers");
    if (!pending.size) {
      const empty=document.createElement("p");
      empty.className="hinttext";
      empty.textContent="No matching layers. Try another search or category.";
      grid.append(empty);
    }
    observer=observeThumbnails(dialog,pending,current,item=>session.paint(item,current));
  }
  $("layerAdd").addEventListener("click",()=>showGallery(null));
  $("replaceLayer").addEventListener("click",()=>showGallery(gen.layers[selectedLayer]));
  function showGallery(target) {
    if (!target && gen.layers.length>=MAX_SURFACE_LAYERS) return;
    replacing=target;
    $("layerDialogTitle").textContent=target?"Replace "+target.name:"Add layer";
    const base=validateGenerator(target?{...gen,layers:gen.layers.slice(0,selectedLayer)}:gen);
    const key=JSON.stringify([base,layerSerial,target]);
    if (cacheKey!==key) { cache.clear(); cacheKey=key; }
    session?.stop();
    session=layerGallerySession(base,cache);
    filter.value="all";
    search.value="";
    dialog.showModal();
    renderGallery();
    revealUI(dialog,0.52,4);
  }
  filter.addEventListener("change",renderGallery);
  search.addEventListener("input",renderGallery);
  dialog.addEventListener("close",()=>{if (!dialog.open) {version++;observer?.disconnect();session?.stop();}});
}

function showSurfacePicker() {
  $("surfaceFamilyFilter").value = gen.type === "decal" ? "decals" : "all";
  $("surfaceSearch").value = "";
  $("surfaceDialog").showModal();
  renderSurfaceGallery();
  revealUI($("surfaceDialog"), 0.52, 4);
}
function renderSurfaceGallery(animate = false) {
  const family = $("surfaceFamilyFilter").value,
    queryWords = normalizeDiscoveryText($("surfaceSearch").value).trim().split(/\s+/).filter(Boolean);
  const matches = (text) => queryWords.every((word) => text.includes(word));
  const entries = [...surfaceDiscovery].filter(
    ([id, { search }]) => (family === "all" || surfaceFamilies[family]?.includes(id)) && matches(search),
  );
  if (queryWords.length) {
    const order = ([id, { name, topics }]) =>
      matches(normalizeDiscoveryText(id + " " + name)) ? 0 : matches(topics) ? 1 : 2;
    entries.sort((first, second) => order(first) - order(second));
  }
  const current = currentSurfaceChoice();
  $("surfaceCount").textContent = entries.length + " surfaces";
  const grid = $("surfaceGrid"),
    version = ++surfaceRenderVersion,
    pending = new Map(),
    dialog = $("surfaceDialog");
  grid.closest(".dialog-scroll").scrollTop = 0;
  surfaceThumbnailObserver?.disconnect();
  grid.replaceChildren(
    ...entries.map(([type, { name, layouts, examples, presets, matching }]) => {
      const tile = document.createElement("div"),
        choose = document.createElement("button"),
        canvas = document.createElement("canvas");
      const title = document.createElement("span"),
        summary = document.createElement("small");
      const matchingPreset = queryWords.length
        ? presets.find(({ card }) => matches(normalizeDiscoveryText(card.name)))
        : null;
      const match =
        matchingPreset?.card.name ||
        (queryWords.length && matching.find((label) => matches(normalizeDiscoveryText(label))));
      const count = layouts.length;
      tile.className = "surface-choice";
      choose.type = "button";
      choose.className = "builtin-preset-card";
      choose.setAttribute("aria-current", String(current === type));
      canvas.width = canvas.height = thumbnailSize;
      canvas.setAttribute("aria-hidden", "true");
      title.className = "surface-choice-title";
      title.textContent = name;
      summary.textContent = match || examples || (count ? count + (count === 1 ? " layout" : " layouts") : "");
      if (summary.textContent) title.append(summary);
      choose.append(canvas, title);
      tile.append(choose);
      pending.set(choose, { type, c: canvas, matchingPreset });
      choose.addEventListener("click", () => {
        dialog.close();
        if (type !== current) {
          historyCommit();
          selectMaterial(type);
          historyCommit();
        }
      });
      if (presets.length) {
        const browse = document.createElement("button");
        const label = presets.length + (presets.length === 1 ? " preset" : " presets");
        browse.type = "button";
        browse.className = "surface-choice-presets";
        browse.textContent = label;
        browse.setAttribute("aria-label", "Browse " + label + " for " + name);
        browse.insertAdjacentHTML(
          "beforeend",
          '<svg class="icon" aria-hidden="true"><use href="#i-arrow-right"/></svg>',
        );
        browse.addEventListener("click", () => {
          dialog.close();
          showMaterialPresets(type);
        });
        tile.append(browse);
      }
      return tile;
    }),
  );
  if (!entries.length) {
    const empty = document.createElement("p");
    empty.className = "hinttext";
    empty.textContent = "No matching surfaces.";
    grid.append(empty);
  }
  const isCurrent = () => version === surfaceRenderVersion && dialog.open;
  surfaceThumbnailObserver = observeThumbnails(dialog, pending, isCurrent, ({ type, c, matchingPreset }) => {
    if (matchingPreset) {
      const { type: material, card, key } = matchingPreset;
      return paintThumbnail(
        c,
        key,
        () => builtinGenerator(material, card),
        isCurrent,
        card.settings.base || materials[material].base,
      );
    }
    const folder = presetFolders.get(type);
    if (folder?.recipes.length > 1) return paintFolder(c,folder,isCurrent,type);
    return paintThumbnail(
      c,
      "surface:" + type,
      () => surfaceThumbnailRecipe(type),
      isCurrent,
      materials[type.split(":")[0]].base,
    );
  });
  if (animate) revealUI(grid, 0.5, 3);
}
let builtinRenderVersion = 0;
let builtinThumbnailObserver = null;
const presetFavoriteStorageKey = "crowtex.presetFavorites.v1";
let presetFavorites = new Set();
try {
  const saved = JSON.parse(localStorage.getItem(presetFavoriteStorageKey) || "[]");
  if (Array.isArray(saved))
    presetFavorites = new Set(
      saved
        .filter(
          (id) =>
            typeof id === "string" &&
            id.length < 250 &&
            (id.startsWith("builtin:") || id.startsWith("surface:") || id.startsWith("saved:")),
        )
        .slice(0, 1000),
    );
} catch {}
function favoritesOnly() {
  return $("presetFavoritesOnly").getAttribute("aria-pressed") === "true";
}
function presetSearchText(name, g, extra = "") {
  const family = Object.entries(surfaceFamilies).find(([, types]) => types.includes(g.type))?.[0] || "decals";
  const grassStyle = g.type === "grass" ? grassStyles[g.grassStyle]?.label || grassStyles.natural.label : null;
  return [
    name,
    g.type,
    materials[g.type]?.label,
    g.type === "electrical" ? "wall socket outlet receptacle power switch faceplate" : "",
    family,
    {
      building: "architecture",
      industrial: "industrial roads",
      nature: "nature terrain",
      other: "props interiors",
      decals: "decals",
    }[family],
    surfacePatterns[g.type]?.[g.surfacePattern],
    ...(g.electricalSlots || []).map(slot=>surfacePatterns.electrical[slot?.kind]),
    grassStyle,
    g.foliageType,
    ...(g.layers || []).map((l) => layerDefaults[l.type]?.name),
    extra,
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
function matchesPresetSearch(name, g, extra = "") {
  const text = presetSearchText(name, g, extra),
    words = $("presetSearch")
      .value.normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .filter(Boolean);
  return words.every((word) => text.includes(word));
}
const builtinPresetCatalog = Object.entries(builtinMaterials).flatMap(([type, cards]) =>
  cards.map((card) => ({
    type,
    card,
    key: "builtin:" + type + ":" + card.name,
    creator: creatorPresets[type]?.includes(card) || false,
  })),
);
const presetFamilyLabels = {
  building: "Architecture",
  industrial: "Industrial & roads",
  nature: "Nature & terrain",
  other: "Other materials",
  decals: "Decals",
};
const presetFoldersByFamily = new Map();
function presetFolderFor({ type, card }) {
  return type === "decal" ? "decal:" + decalGroupKey(card.settings.surfacePattern) : type;
}
const creatorFolder = {
  id: "collection:creators",
  label: "Creator essentials",
  recipes: builtinPresetCatalog.filter((recipe) => recipe.creator),
};
for (const [family, types] of Object.entries(surfaceFamilies)) {
  const folders = types.map((id) => ({
    id,
    label: surfaceChoiceLabel(id),
    recipes: builtinPresetCatalog.filter((recipe) => presetFolderFor(recipe) === id),
  }));
  presetFoldersByFamily.set(
    family,
    folders.filter((folder) => folder.recipes.length),
  );
}
const presetFolders = new Map(
  [creatorFolder, ...[...presetFoldersByFamily.values()].flat()].map((folder) => [folder.id, folder]),
);
const presetSubfolders = {
  electrical: [
    ["Types A & B", ["classic","japan","tslot"], "USA · Ivory duplex"],
    ["Types C, E & F", ["europlug","schuko","france"], "Germany · White Schuko"],
    ["Types D, M & N", ["india","southAfrica","zaCompact","brazil"], "South Africa · Dual standard"],
    ["Types G, H & I", ["uk","israel","au","china","fivePin"], "UK · Switched double"],
    ["Types J, K & L", ["swiss","denmark","italy","italy16","bipasso"], "Italy · Twin bipasso"],
    ["Universal & hybrid sockets", ["universal","travelMulti","stripUnit","cabin","twinAC","argentina","dualDM","p40","rsaBank"], "Mongolia · Worn universal"],
    ["Type O & hybrids", ["thai","thaiHybrid"], "Thailand · Hybrid pair"],
    ["Switches & ports", ["rocker","usb","data"], "Bedside · USB charging"],
  ],
  flat: [
    ["Camouflage", ["camoWoodland","camoTiger","camoFleck","camoDigital","camoDesert"], "M81 woodland"],
    ["Plain & gradients", null, "Neutral gray"],
  ],
  leather: [
    ["Chesterfield", ["chester"], "Chesterfield tobacco"],
    ["Diamond quilting", ["diamond","doubleDiamond"], "Saddle diamond"],
    ["Perforated & chevron", ["ventilated","chevron"], "Caramel touring seat"],
    ["Hides & stitching", ["classic","smooth","stitched","reptile"], "Pebbled leather"],
  ],
  wallpaper: [
    ["Botanical & damask", ["classic","botanical","dahlia"], "Midnight garden"],
    ["Geometric prints", ["fan","lattice","ogee","zellige"], "Brass scallops"],
    ["Retro", ["arch","atomic","wave"], "Seventies motel"],
    ["Stripes & checks", ["stripe","check"], "Sage ticking"],
  ],
  plaster: [
    ["Paint & lime", ["venetian","classic","limewash"], "Burnished terracotta"],
    ["Stucco & render", ["stucco","drag","skip"], "Ochre courtyard render"],
    ["Weathered walls", ["peeling","exposed","cracked"], "Faded blue over brick"],
  ],
  concrete: [
    ["Cast & formed", ["classic","boardform","ties"], "Museum formwork"],
    ["Slabs & precast", ["slabs","fluted","broom"], "Sandstone ribbed precast"],
    ["Aggregate & wear", ["aggregate","honed","spalled"], "Spalled coastal pier"],
  ],
  mechanical: [
    ["Circuit boards", Object.keys(boardLayouts), "Desktop motherboard"],
    ["Control panels", ["console","powerRack","driveBay"], "Compressor station"],
    ["Drives and instruments", ["gear","gauge"], "Brass reduction drive"],
    ["Airflow and cooling", ["classic","honeycomb","heatsink","turbine"], "Air handler rotor"],
    ["Pipes and cables", ["pipes","cables"], "Braided signal loom"],
    ["Electronics and cabinets", ["electronic","breaker","machinery"], "Circuit panel"],
  ],
  road: [...new Set(Object.values(roadLayouts).map(layout => layout.group))].map(group => {
    const keys = Object.keys(roadLayouts).filter(key => roadLayouts[key].group === group);
    const card = builtinMaterials.road.find(card => keys.includes(card.settings.roadLayout));
    return [group, keys, card.name];
  }),
  fabric: [
    ["Curtains", ["curtain"], "Burgundy tieback curtains"],
    ["Persian Rugs", ["rug"], "Crimson Persian medallion rug"],
    ["Camouflage", ["camouflage"], "Jungle tiger stripe"],
    ["Woven Fabrics", null, "Forest wool tartan"],
  ],
  window: [
    ["Stained Glass", ["artGlass"], "Cobalt rose lancets"],
    [
      "Skyscraper Glazing",
      ["curtainCaptured", "curtainFlush", "curtainFins", "windowWall", "ribbonGlazing"],
      "Silver office curtain wall",
    ],
    ["Apartment Facades", ["apartmentBays"], "Hong Kong tiled flats"],
    [
      "Arched & Decorative",
      ["roman", "segmental", "lancet", "gothic", "fanlight", "palladian", "oculus", "bay", "stained"],
      "Gothic tracery",
    ],
    ["Industrial & Commercial", ["classic", "industrial", "louver"], "Industrial steel window"],
    ["Residential Windows", null, "Georgian divided sash"],
  ],
  door: [
    ["Regional Styles", ["regional", "shoji", "koshi", "frenchPair"], "Cedar shoji screens"],
    ["Panelled & Flush", ["classic", "four", "two", "flush", "double"], "Warm oak six-panel entrance"],
    ["Stained Glass", ["artGlass"], "Chapel rose in oak"],
    ["Glazed Entrances", ["glazed", "fullglass"], "Cottage half-glazed door"],
    ["Arched & Historic", ["plank", "arched", "gothic"], "Arched weathered chapel door"],
    ["Garage Doors & Shutters", ["garage", "shutter"], "Plain galvanized steel garage door"],
    ["Service & Fire Exits", null, "Worn red fire-exit door"],
  ],
  glass: [
    ["Clear & Tinted", ["clear"], "Clear glass"],
    ["Stained Glass", ["stained"], "Cobalt cathedral rose"],
    ["Cracked & Shattered", ["cracked", "broken", "tempered"], "Broken storefront pane"],
    ["Privacy, Wired & Textured", null, "Fluted cabinet glass"],
  ],
  grass: [
    ["Tufts & Sparse Grass", ["tufts", "patchy"], "Grass tufts"],
    ["Wind-Swept Grass", ["wind"], "Coastal dune grass"],
    ["Lawns & Fields", null, "Sports pitch turf"],
  ],
  wood: [
    ["Parquet & End Grain", ["basket", "chevron", "herringbone", "endgrain"], "Herringbone oak"],
    ["Siding & Fences", ["horizontal", "lap"], "Overlapping timber siding"],
    ["Floorboards & Planks", null, "Oak floorboards"],
  ],
  foliage: [
    ["Grasses & Reeds", ["grass", "reeds"], "Dry reeds"],
    ["Ivy & Vines", ["ivy", "vines"], "Climbing ivy card"],
    ["Shrubs & Branches", ["bush", "branches"], "Woodland shrub"],
    ["Mushrooms", ["mushrooms"], "Forest mushrooms"],
    ["Wildflowers", ["wildflower"], "Daisy wildflowers"],
    ["Ground Plants", null, "Broadleaf weeds"],
  ],
  metal: [
    ["Plates & welds", ["classic","stagger","bolted","welded"], "Shipyard steel"],
    ["Roofing & cladding", ["corrugated","ribbed","boxRib"], "Corrugated aluminum"],
    ["Tread & perforations", ["tread","fiveBar","perforated"], "Black diamond tread"],
    ["Machined finishes", ["turned","perlage","brushed","polished"], "Brushed steel"],
    ["Raw & textured metal", null, "Hammered copper"],
  ],
  "decal:blood": [
    ["Spatter & Droplets", ["classic", "spray", "bloodSpatter", "bloodArc", "bloodDrops"], "Scattered spatter"],
    ["Pools & Drips", ["dripping", "bloodPool", "bloodPerimeter", "bloodAbsorb", "bloodTrail"], "Blood pool"],
    ["Smears & Transfers", null, "Contact handprint"],
  ],
};
const presetGroupLabels = new Map();
for (const [id, groups] of Object.entries(presetSubfolders)) {
  const parent = presetFolders.get(id);
  const children = groups.map(([label]) => ({ label, recipes: [], parent }));
  for (const recipe of parent.recipes) {
    const settings = recipe.card.settings;
    const layout =
      (id === "door" && settings.doorGlass === "stained") ||
      (id === "window" && (["stained", "stainedLit"].includes(settings.windowGlass) || settings.surfacePattern === "stained"))
        ? "artGlass"
        : id === "door" && settings.regional
          ? "regional"
          : id === "fabric"
            ? fabricLayout(settings.surfacePattern)
            : id === "foliage"
              ? settings.foliageType
              : id === "road" ? settings.roadLayout : settings.surfacePattern;
    const index = groups.findIndex(([, layouts]) => !layouts || layouts.includes(layout));
    const child = children[index];
    child.recipes.push(recipe);
    presetGroupLabels.set(recipe.key, child.label);
  }
  parent.children = children
    .map((child, index) => ({
      ...child,
      preview: child.recipes.find(({ card }) => card.name === groups[index][2]),
    }))
    .filter((child) => child.recipes.length);
}
const surfaceExamples = {
  hardware: "Door handles · Pulls · Control levers",
  electrical: "Wall outlets · Light switches · USB & data",
  leather: "Chesterfield · Quilted diamonds · Hides",
  wallpaper: "Damask · Florals · Geometric prints",
  plaster: "Limewash · Stucco · Peeling paint",
  concrete: "Formwork · Precast · Aggregate",
  mechanical: "Control panels / Drives / Electronics",
  fabric: "Woven cloth · Curtains · Rugs · Camouflage",
  flat: "Plain · Gradients · Camouflage",
  window: "Sash windows · Arches · Skyscraper façades",
  door: "Panelled · Glazed · Garage doors",
  glass: "Clear · Stained · Shattered",
  metal: "Machined · Sheet · Plates · Tread",
  fence: "Chain link · Welded mesh · Grates",
  foliage: "Fern · Ivy · Wildflowers",
  grass: "Lawns · Meadow · Dry grass",
  road: "Lane lines · Crosswalks · Junctions",
};
function normalizeDiscoveryText(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}
const surfaceDiscovery = new Map(
  Object.values(surfaceFamilies)
    .flat()
    .map((id) => {
      const [type, group] = id.split(":"),
        name = surfaceChoiceLabel(id);
      const layouts =
        type === "road"
          ? Object.values(roadLayouts).map((layout) => layout.label)
          : group
            ? decalGroups[group].patterns.map((key) => surfacePatterns.decal[key])
            : Object.values(surfacePatterns[type] || {});
      const presets = presetFolders.get(id)?.recipes ?? [],
        examples = surfaceExamples[type] || "";
      const matching = [...layouts, ...presets.map(({ card }) => card.name)];
      const aliases = type === "fabric" ? "textile carpets carpet drapery" :
        type === "electrical" ? "wall socket receptacle plug power faceplate outlet" : "";
      const topics = normalizeDiscoveryText(examples + " " + aliases);
      const search = normalizeDiscoveryText([id, name, topics, ...matching].join(" "));
      return [id, { name, layouts, presets, examples, matching, topics, search }];
    }),
);
let currentPresetFolder = null;

function openPresetFolder(folder) {
  currentPresetFolder = folder;
  refreshBuiltinPresets();
  revealUI($("builtinPresetGrid"), 0.5, 3);
  $("presetScroll").scrollTop = 0;
  $("presetFolderTitle").focus({ preventScroll: true });
}

// Select separate subfamilies first. Within a family prefer different shapes and finishes.
function folderCover(folder) {
  const choices = folder.children?.map(group => group.preview || group.recipes[0]) || folder.recipes;
  const selected = [folder.preview || choices[0]];
  const layout = ({type,card:{settings:s}}) => type+":"+(s.roadLayout || s.foliageType || s.surfacePattern);
  const color = ({type,card}) => hexRGB(card.settings.base || materials[type].base);
  while (selected.length < Math.min(3,folder.recipes.length)) {
    const pool = choices.some(item => !selected.includes(item)) ? choices : folder.recipes;
    let score = -1, best;
    for (const item of pool) {
      if (selected.includes(item)) continue;
      const rgb = color(item);
      const distance = Math.min(...selected.map(other => {
        const c = color(other);
        return (layout(item)===layout(other) ? 0 : 500) + Math.hypot(rgb[0]-c[0],rgb[1]-c[1],rgb[2]-c[2]);
      }));
      if (distance>score) { score=distance; best=item; }
    }
    selected.push(best);
  }
  if (selected.length===3) [selected[0],selected[1]]=[selected[1],selected[0]];
  return {
    key:"folder:"+selected.map(item=>item.key).join("|"),
    recipe:()=>selected.map(({type,card})=>builtinGenerator(type,card)),
  };
}

// Keep the gallery quiet at rest. Only request a montage when it is revealed.
for (const toggle of document.querySelectorAll(".coverToggle")) {
  toggle.onclick=()=>{
    const on=toggle.getAttribute("aria-pressed")!=="true";
    for (const button of document.querySelectorAll(".coverToggle")) {
      button.setAttribute("aria-pressed",String(on));
      button.textContent=on ? "Single previews" : "Show variety";
      button.closest("dialog").classList.toggle("show-variety",on);
    }
    if (on) toggle.closest("dialog").querySelectorAll(".has-cover").forEach(card=>card.showVariety());
  };
}

function paintFolder(canvas, folder, isCurrent, surfaceId) {
  const {type,card,key}=folder.preview || folder.recipes[0];
  const fallback=card.settings.base || materials[type].base;
  const button=canvas.parentElement;window.prepareMaterialCard?.(button,folder,surfaceId,isCurrent);
  if (folder.recipes.length>1) {
    button.classList.add("has-cover");
    button.showVariety=()=>{
      if (!isCurrent() || button.querySelector(".cover-overlay")) return;
      const overlay=canvas.cloneNode(false);
      overlay.className="cover-overlay";
      delete overlay.dataset.rendered;
      button.append(overlay);
      const cover=folderCover(folder);
      void paintThumbnail(overlay,cover.key,cover.recipe,isCurrent,fallback);
    };
    button.addEventListener("pointerenter",event=>{
      if (event.pointerType!=="touch") button.showVariety();
    });
    button.addEventListener("focus",button.showVariety);
    if (button.closest(".show-variety") || button.matches(":hover,:focus-visible")) button.showVariety();
  }
  return surfaceId
    ? paintThumbnail(canvas,"surface:"+surfaceId,()=>surfaceThumbnailRecipe(surfaceId),isCurrent,fallback)
    : paintThumbnail(canvas,key,()=>builtinGenerator(type,card),isCurrent,fallback);
}

function presetFolderCard(folder, pending, size) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "builtin-preset-card preset-folder-card";
  button.setAttribute("aria-label", "Open " + folder.label);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  canvas.setAttribute("aria-hidden", "true");
  const title = document.createElement("span");
  title.textContent = folder.label;
  const count = document.createElement("small");
  count.textContent = folder.recipes.length + (folder.recipes.length === 1 ? " preset" : " presets");
  button.append(canvas, title, count);
  button.addEventListener("click", () => openPresetFolder(folder));
  pending.set(button, { folder, canvas });
  return button;
}
function presetCategoryCards(pending, size) {
  // Surface folders are single-type. Creator essentials spans types, so
  // filter its recipes before computing its count and thumbnail.
  const wall=connectionPicker==="wall";
  const creators=wall ? {...creatorFolder,recipes:creatorFolder.recipes.filter(({type})=>connectionAllowed(type))} : creatorFolder;
  const cards = creators.recipes.length ? [presetFolderCard(creators, pending, size)] : [];
  for (const [family, group] of presetFoldersByFamily) {
    const folders=wall ? group.filter(folder=>connectionAllowed(folder.id)) : group;
    if (!folders.length) continue;
    const heading = document.createElement("h4");
    heading.className = "preset-family-heading";
    heading.textContent = presetFamilyLabels[family];
    cards.push(heading, ...folders.map((folder) => presetFolderCard(folder, pending, size)));
  }
  return cards;
}
function togglePresetFavorite(key) {
  if (presetFavorites.has(key)) presetFavorites.delete(key);
  else presetFavorites.add(key);
  try {
    localStorage.setItem(presetFavoriteStorageKey, JSON.stringify([...presetFavorites]));
  } catch {
    notify("Favorites kept for this session. Browser storage is unavailable.");
  }
}
function refreshPresetSearch() {
  $("presetScroll").scrollTop = 0;
  $("clearPresetSearch").hidden = !$("presetSearch").value;
  if ($("builtinPresetPane").hidden) refreshPresetList();
  else refreshBuiltinPresets();
}
function resetPresetFilters() {
  $("presetSearch").value = "";
  $("presetFavoritesOnly").setAttribute("aria-pressed", "false");
  refreshPresetSearch();
}
function revealSavedPreset(id) {
  $("presetSearch").value = "";
  $("clearPresetSearch").hidden = true;
  $("presetFavoritesOnly").setAttribute("aria-pressed", "false");
  refreshPresetList(id);
}
function builtinGenerator(type, card) {
  const g=validateGenerator({ ...materials[type], type, seed: 8241, layers: [], ...card.settings });
  if(type==="electrical" && card.plateText) g.plateMark=plateTextMask(card.plateText);
  return g;
}
function showPresetLibraryTab(name) {
  $("presetScroll").scrollTop = 0;
  const pane = $(name === "builtin" ? "builtinPresetPane" : "savedPresetPane"),
    wasHidden = pane.hidden;
  document
    .querySelectorAll("[data-preset-library]")
    .forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.presetLibrary === name)));
  $("materialPresetDialog").querySelector(".coverToggle").hidden=true;
  if (connectionPicker==="wall") {
    $("connectionFilter").hidden=name==="builtin";
    if (name==="builtin") $("connectionFilter").value="";
  }
  $("builtinPresetPane").hidden = name !== "builtin";
  $("savedPresetPane").hidden = name !== "saved";
  if (name === "builtin") refreshBuiltinPresets();
  else {
    $("presetSearch").placeholder = "Search saved presets";
    builtinRenderVersion++;
    builtinThumbnailObserver?.disconnect();
    refreshPresetList();
    presetStatus();
  }
  if (wasHidden) revealUI(pane);
}
function applyBuiltinPreset(type, card) {
  finishConnection();
  if (connectionPicker && $("materialPresetDialog").open)
    return acceptConnection(card.name,builtinGenerator(type,card));
  historyCommit();
  const previous = gen;
  window.rememberMaterial?.(type, card);
  gen = builtinGenerator(type, card);
  selectedLayer = -1;
  editingLayer = false;
  layerSerial = Math.max(0, ...gen.layers.flatMap((l) => [l.id, l.maskSeed]));
  updateGenControls();
  genChange();
  if (previous.type !== type) revealUI(document.querySelector("[data-gen-pane=material]"));
  syncGeneratorPreviewMesh(previous, true);
  historyCommit();
  $("materialPresetDialog").close();
  notify("Loaded " + card.name);
}
function refreshBuiltinPresets() {
  const folder = currentPresetFolder;
  const browsing = (!connectionPicker || connectionPicker==="wall") && (!folder || !!folder.children) && !$("presetSearch").value.trim() && !favoritesOnly();
  const recipes = browsing
    ? (folder?.recipes ?? [])
    : (folder?.recipes ?? builtinPresetCatalog).filter(({ type, card, key, creator }) => {
        if (!connectionAllowed(type)) return false;
        const group = presetGroupLabels.get(key);
        return (
          matchesPresetSearch(
            card.name,
            { type, ...card.settings },
            [creator ? "creator essentials" : "", group].filter(Boolean).join(" "),
          ) &&
          (!favoritesOnly() || presetFavorites.has(key))
        );
      });
  const grid = $("builtinPresetGrid"),
    version = ++builtinRenderVersion,
    W = thumbnailSize;
  builtinThumbnailObserver?.disconnect();
  $("presetCategories").hidden = !folder;
  $("presetBackLabel").textContent = folder?.parent?.label ?? "Categories";
  $("presetFolderTitle").textContent = folder?.label ?? (browsing ? "Categories" : "All presets");
  $("presetSearch").placeholder = folder ? "Search " + folder.label.toLowerCase() : "Search all presets";
  $("builtinPresetCount").textContent =
    browsing && !folder ? "" : recipes.length + (recipes.length === 1 ? " preset" : " presets");
  const pending = new Map();
  $("materialPresetDialog").querySelector(".coverToggle").hidden=!browsing;
  const folders = browsing
    ? folder
      ? folder.children.map((child) => presetFolderCard(child, pending, W))
      : presetCategoryCards(pending, W)
    : null;
  grid.replaceChildren(
    ...(folders ??
      recipes.map(({ type, card, key }) => {
        const tile = document.createElement("div"),
          button = document.createElement("button"),
          canvas = document.createElement("canvas"),
          label = document.createElement("span"),
          favorite = document.createElement("button");
        tile.className = "preset-tile";
        button.type = "button";
        button.className = "builtin-preset-card";
        button.setAttribute("aria-label", "Load " + card.name);
        canvas.width = canvas.height = W;
        canvas.setAttribute("aria-hidden", "true");
        const syncFavorite = () => {
          const on = presetFavorites.has(key);
          favorite.textContent = on ? "★" : "☆";
          favorite.setAttribute("aria-pressed", String(on));
          favorite.title = (on ? "Remove from favorites: " : "Add to favorites: ") + card.name;
        };
        favorite.type = "button";
        favorite.className = "preset-favorite";
        favorite.setAttribute("aria-label", "Favorite " + card.name);
        syncFavorite();
        favorite.addEventListener("click", () => {
          togglePresetFavorite(key);
          syncFavorite();
          if (favoritesOnly()) {
            refreshBuiltinPresets();
            ($("builtinPresetGrid").querySelector(".preset-favorite") || $("presetFavoritesOnly")).focus();
          }
        });
        label.textContent = card.name;
        button.append(canvas, label);
        button.addEventListener("click", () => applyBuiltinPreset(type, card));
        tile.append(button, favorite);
        pending.set(tile, { type, card, canvas, key });
        return tile;
      })),
  );
  if (!browsing && !recipes.length) {
    const empty = document.createElement("div"),
      message = document.createElement("p"),
      reset = document.createElement("button");
    empty.className = "preset-empty";
    message.textContent = favoritesOnly()
      ? "No favorite presets match. Star a texture or reset the filters to browse more."
      : "No presets match your search.";
    reset.type = "button";
    reset.textContent = "Reset filters";
    reset.addEventListener("click", () => {
      resetPresetFilters();
      $("presetSearch").focus();
    });
    empty.append(message, reset);
    grid.append(empty);
  }
  const dialog = $("materialPresetDialog"),
    isCurrent = () => version === builtinRenderVersion && dialog.open && !$("builtinPresetPane").hidden;
  builtinThumbnailObserver = observeThumbnails(dialog, pending, isCurrent, ({ type, card, canvas, key, folder }) =>
    folder ? paintFolder(canvas,folder,isCurrent) : paintThumbnail(
      canvas,
      key,
      () => builtinGenerator(type, card),
      isCurrent,
      card.settings.base || materials[type].base,
    ),
  );
}
function showMaterialPresets(requestedChoice = null, purpose = null) {
  configureConnectionPicker(purpose);
  historyCommit();
  const choice = currentSurfaceChoice();
  $("materialPresetName").value = surfaceChoiceLabel(choice);
  const folderChoice = purpose ? null : requestedChoice || (genActive ? choice : null);
  currentPresetFolder = presetFolders.get(folderChoice) ?? null;
  $("presetSearch").value = "";
  $("clearPresetSearch").hidden = true;
  $("presetFavoritesOnly").setAttribute("aria-pressed", "false");
  $("materialPresetDialog").showModal();
  showPresetLibraryTab("builtin");
  $("presetScroll").scrollTop = 0;
  revealUI($("materialPresetDialog"), 0.52, 4);
}

function normalizePreset(raw) {
  if (!raw || raw.format !== "crowtex-material" || raw.version !== 1 || !raw.state)
    throw Error("Not a compatible CrowTex material preset");
  const state = raw.state;
  return {
    id: crypto.randomUUID?.() || String(Date.now()) + "-" + Math.random(),
    format: "crowtex-material",
    version: 1,
    name: typeof raw.name === "string" ? raw.name.trim().slice(0, 48) || "Imported material" : "Imported material",
    state: {
      generator: validateGenerator(state.generator),
      generated: true,
      ...(Object.hasOwn(state, "fabricPreviewReturn")
        ? { fabricPreviewReturn: normalizeFabricPreviewReturn(state.fabricPreviewReturn) }
        : {}),
      processing:
        state.processing && typeof state.processing === "object"
          ? Object.fromEntries(paramIds.map((id) => [id, state.processing[id]]))
          : {},
      palette: Array.isArray(state.palette)
        ? state.palette.filter((v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v)).slice(0, 64)
        : [],
      maps:
        state.maps && typeof state.maps === "object"
          ? Object.fromEntries(Object.keys(mapDefaults).map((id) => [id, state.maps[id]]))
          : {},
      preview:
        state.preview && typeof state.preview === "object"
          ? Object.fromEntries(presetPreviewIds.map((id) => [id, state.preview[id]]))
          : {},
    },
  };
}
function initMaterialHistory() {
  initConnections();
  document
    .querySelectorAll("[data-preset-library]")
    .forEach((b) => b.addEventListener("click", () => showPresetLibraryTab(b.dataset.presetLibrary)));
  $("presetCategories").addEventListener("click", () => openPresetFolder(currentPresetFolder?.parent ?? null));
  let presetSearchTimer = 0;
  $("presetSearch").addEventListener("input", () => {
    clearTimeout(presetSearchTimer);
    $("clearPresetSearch").hidden = !$("presetSearch").value;
    presetSearchTimer = setTimeout(() => {
      if ($("materialPresetDialog").open) refreshPresetSearch();
    }, 120);
  });
  $("presetSearch").addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && $("presetSearch").value) {
      ev.preventDefault();
      ev.stopPropagation();
      clearTimeout(presetSearchTimer);
      $("presetSearch").value = "";
      refreshPresetSearch();
    }
  });
  $("clearPresetSearch").addEventListener("click", () => {
    clearTimeout(presetSearchTimer);
    $("presetSearch").value = "";
    refreshPresetSearch();
    $("presetSearch").focus();
  });
  $("presetFavoritesOnly").addEventListener("click", () => {
    $("presetFavoritesOnly").setAttribute("aria-pressed", String(!favoritesOnly()));
    refreshPresetSearch();
  });
  $("favoriteSavedPreset").addEventListener("click", () => {
    const id = $("materialPresetList").value;
    if (!id) return;
    togglePresetFavorite("saved:" + id);
    refreshPresetList(id);
  });
  $("materialPresetDialog").addEventListener("close", () => {
    if (!$("materialPresetDialog").open) {
      builtinRenderVersion++;
      builtinThumbnailObserver?.disconnect();
    }
  });
  historyReady = true;
  resetMaterialHistory();
  document.addEventListener(
    "pointerdown",
    (ev) => {
      if (historyRestoring) return;
      historyCommit();
      historyDragging = ev.target.matches("input[type=range]") ? Symbol("slider drag") : false;
    },
    true,
  );
  for (const kind of ["pointerup", "pointercancel"])
    document.addEventListener(
      kind,
      () => {
        historyDragging = false;
        historyCommit();
      },
      true,
    );
  document.addEventListener("input", historySchedule);
  document.addEventListener("change", historySchedule);
  document.addEventListener("click", () => queueMicrotask(historyCommit));
  window.addEventListener("keydown", (ev) => {
    if (
      !(ev.ctrlKey || ev.metaKey) ||
      ev.altKey ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
    )
      return;
    if (ev.key.toLowerCase() === "z" || ev.key.toLowerCase() === "y") {
      ev.preventDefault();
      historyTravel(ev.shiftKey || ev.key.toLowerCase() === "y" ? 1 : -1);
    }
  });
  for (const id of ["undoMaterial", "undoMenu"]) $(id).addEventListener("click", () => historyTravel(-1));
  for (const id of ["redoMaterial", "redoMenu"]) $(id).addEventListener("click", () => historyTravel(1));
  for (const id of ["materialPresets", "presetMenu"])
    $(id).addEventListener("click", () => {
      $("options").open = false;
      showMaterialPresets();
    });
  try {
    const saved = JSON.parse(localStorage.getItem(presetStorageKey) || "[]");
    if (Array.isArray(saved))
      for (const p of saved.slice(0, 100)) {
        try {
          const n = normalizePreset(p);
          n.id = typeof p.id === "string" ? p.id : n.id;
          materialPresets.push(n);
        } catch {}
      }
  } catch {}
  $("materialPresetList").addEventListener("change", () => refreshPresetList($("materialPresetList").value));
  $("saveMaterialPreset").addEventListener("click", () => {
    if (!genActive) {
      presetStatus("Choose a procedural material before saving. Imported images are not embedded.");
      return;
    }
    const name = $("materialPresetName").value.trim().slice(0, 48);
    if (!name) {
      presetStatus("Enter a preset name.");
      return;
    }
    if (materialPresets.length >= 100) {
      presetStatus("Preset library is full; export or remove a preset.");
      return;
    }
    const p = {
      id: crypto.randomUUID?.() || String(Date.now()),
      format: "crowtex-material",
      version: 1,
      name,
      state: captureMaterialState(),
    };
    materialPresets.unshift(p);
    presetStatus();
    persistPresetList();
    revealSavedPreset(p.id);
    notify("Preset saved");
  });
  const chosen = () => materialPresets.find((x) => x.id === $("materialPresetList").value);
  $("loadMaterialPreset").addEventListener("click", () => {
    const p = chosen();
    if (!p) return;
    historyCommit();
    if (connectionPicker) return acceptConnection(p.name,p.state.generator);
    window.rememberKey?.("saved:" + p.id);
    restoreMaterialState(p.state, true);
    historyCommit();
    $("materialPresetDialog").close();
    notify("Loaded " + p.name);
  });
  $("exportMaterialPreset").addEventListener("click", () => {
    const p = chosen();
    if (p)
      download(
        new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }),
        p.name.replace(/[^a-zA-Z0-9_-]+/g, "-") + ".crowtex.json",
      );
  });
  $("deleteMaterialPreset").addEventListener("click", () => {
    const p = chosen();
    if (!p || !confirm("Remove saved preset “" + p.name + "”?")) return;
    materialPresets = materialPresets.filter((x) => x.id !== p.id);
    if (presetFavorites.has("saved:" + p.id)) togglePresetFavorite("saved:" + p.id);
    persistPresetList();
    refreshPresetList();
  });
  $("importMaterialPreset").addEventListener("click", () => $("presetFile").click());
  $("presetFile").addEventListener("change", async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = "";
    if (!f) return;
    try {
      if (f.size > 1000000) throw Error("Preset file is too large");
      if (materialPresets.length >= 100) throw Error("Preset library is full");
      const p = normalizePreset(JSON.parse(await f.text()));
      materialPresets.unshift(p);
      presetStatus();
      persistPresetList();
      revealSavedPreset(p.id);
      historyCommit();
      restoreMaterialState(p.state, true);
      historyCommit();
      $("materialPresetDialog").close();
      notify("Imported " + p.name);
    } catch (err) {
      presetStatus(err.message || "Could not read preset");
    }
  });
}
