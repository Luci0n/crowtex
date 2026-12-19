import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const html = read("index.html");
const scripts = [...html.matchAll(/<script defer src="([^?"]+)\?v=/g)].map((m) => m[1]);
const engine = scripts.filter((s) => s.startsWith("src/engine/"));
const reference = JSON.parse(read("tests/reference.json").replace(/^\uFEFF/, ""));

// Run the same classic scripts, in page order, without an editor or browser.
const context = vm.createContext({URL});
for (const file of [...engine, "src/render/workers.js"]) {
  vm.runInContext(read(file), context, { filename: file });
}
const {
  materials,
  mapDefaults,
  generatorSource,
  validateGenerator,
  makeProcedural,
  makeSurfaceBuffers,
  createMaps,
  blurField,
} = vm.runInContext(
  "({materials,mapDefaults,generatorSource,validateGenerator,makeProcedural,makeSurfaceBuffers,createMaps,blurField})",
  context,
);

test("the page loads all runtime files exactly once, with no inline code", () => {
  assert.doesNotMatch(html, /<style\b|<script(?! defer src=)/);
  assert.equal(new Set(scripts).size, scripts.length);
  for (const file of readdirSync(new URL("../src/", import.meta.url), { recursive: true })) {
    if (file.endsWith(".js")) assert.ok(scripts.includes("src/" + file.replaceAll("\\", "/")), file);
  }
  for (const file of scripts) new vm.Script(read(file), { filename: file });
});

test("every surface has valid, stable defaults", () => {
  for (const type of Object.keys(materials)) {
    const g = validateGenerator({ type });
    assert.equal(g.type, type);
    assert.equal(g.seed, 8241);
    assert.ok(g.detail.every(Number.isFinite), type);
    assert.deepEqual(validateGenerator(g), g, type);
  }
});

test("legacy fire exits migrate and invalid parameters are bounded", () => {
  const g = validateGenerator({
    type: "door",
    surfacePattern: "fire",
    seed: -3,
    grain: 999,
    doorGripColor: "#ABCDEF",
  });
  assert.equal(g.surfacePattern, "steel");
  assert.equal(g.doorHardware, "pad");
  assert.equal(g.doorGripColor, "#abcdef");
  assert.equal(g.seed, 0);
  assert.equal(g.grain, 100);
  assert.throws(() => validateGenerator({ type: "toString" }), /Unknown material/);
});

test("a wrapped blur samples across both tile edges", () => {
  const field = Float32Array.of(1, 0, 0, 0);
  const wrapped = blurField(field, 4, 1, 1, true);
  assert.equal(wrapped[1], wrapped[3]);
  assert.ok(wrapped[3] > 0);
  assert.equal(blurField(field, 4, 1, 1, false)[3], 0);
});

const hash = (data) => data.reduce((h, b) => Math.imul(h ^ b, 16777619) >>> 0, 2166136261);
for (const [type, expected] of Object.entries(reference)) {
  // Road markings use the browser's Canvas API and run in the browser suite.
  if (type === "road") continue;
  test(type + " matches reference color, height, normal and roughness", () => {
    const g = validateGenerator({ ...materials[type], type, seed: 8241, layers: [] });
    const s = makeSurfaceBuffers(64);
    const rgba = makeProcedural(g, 64, s);
    const maps = createMaps(
      {
        w: 64,
        h: 64,
        geometry: s.height,
        microGeometry: s.microHeight,
        fittingGeometry: s.fittingHeight,
        roughness: s.roughness,
        luminance: s.height,
        alpha: rgba.filter((v, i) => i % 4 === 3),
        wrap: true,
      },
      mapDefaults,
    );
    assert.deepEqual([rgba, maps.height, maps.normal, maps.roughness].map(hash), expected);
  });
}

test("metal layouts match worker bands and retain punch-through opacity",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const layouts=vm.runInContext("Object.keys(surfacePatterns.metal)",context);
  for(const surfacePattern of layouts){
    const g=validateGenerator({...materials.metal,type:"metal",surfacePattern,cols:3,rows:5,seed:8241});
    if(surfacePattern==="perforated")g.detail[9]=60;
    const full=makeSurfaceBuffers(64),band=makeSurfaceBuffers(64,32);
    const rgba=makeProcedural(g,64,full);
    assert.deepEqual(Buffer.from(render(g,64,band,32,64)),Buffer.from(rgba.subarray(32*64*4)),surfacePattern);
    for(const key of ["height","roughness","metallic","materialId"])
      assert.deepEqual(band[key],full[key].subarray(32*64),surfacePattern+" "+key);
    const alpha=rgba.filter((_,i)=>i%4===3);
    assert.equal(alpha.includes(0),surfacePattern==="perforated",surfacePattern);
    assert.ok(alpha.includes(255));
  }
});

test("GIF frames carry cumulative timing, transparency and repeat settings",async()=>{
  const ui=vm.createContext({Blob,Uint8Array,Uint8ClampedArray});
  vm.runInContext(read("src/export/gifenc.js")+read("src/export/animation-codecs.js"),ui);
  for(const loop of [true,false]){
    const gif=ui.animatedImage({format:"gif",w:2,fps:24,colors:32,loop});
    for(let i=0;i<6;i++)gif.add(Uint8ClampedArray.of(i*20,45,90,255,0,0,0,0,255,255,255,255,32,90,240,255),i);
    const bytes=Buffer.from(await gif.finish().arrayBuffer());
    assert.equal(bytes.toString("ascii",0,6),"GIF89a");
    assert.equal(bytes.includes("NETSCAPE2.0"),loop);
    const marker=Buffer.from([33,249,4]);
    let duration=0,count=0;
    for(let offset=bytes.indexOf(marker);offset>=0;offset=bytes.indexOf(marker,offset+1)){
      assert.equal(bytes[offset+3]&1,1);
      duration+=bytes.readUInt16LE(offset+4);
      count++;
    }
    assert.equal(count,6);
    assert.equal(duration,25);
    assert.equal(bytes.at(-1),59);
  }
});

test("combined export preview uses selected channels and material orientation",()=>{
  const ui=vm.createContext({
    previewKinds:["albedo","normal","height","opacity"],genActive:true,
    motionKind:g=>g,projectGenerator:()=>"water",meshState:{type:"plane"},
    unit:x=>x,lookAt:x=>x,orthographic:()=>[],matMultiply:()=>[],
    currentLighting:()=>({}),renderPostOptions:()=>({})
  });
  vm.runInContext(read("src/export/map-preview.js"),ui);
  const scene=ui.proofScene(["normal","opacity","packed"]);
  assert.equal(scene.floor,true);
  assert.deepEqual({...scene.mask},{albedo:false,normal:true,height:false,opacity:true});
  ui.projectGenerator=()=>"fan";
  ui.meshState.type="floorPlane";
  assert.equal(ui.proofScene(["albedo"]).floor,false);
});

test("sheet preview shows only the remaining frames on the last page",()=>{
  const draws=[];
  const controls={
    proofFrame:{setAttribute(){}},
    proofCanvas:{getContext:()=>({drawImage:(image,x,y)=>draws.push([image,x,y])})}
  };
  const ui=vm.createContext({$:id=>controls[id]??={}});
  vm.runInContext(read("src/export/map-preview.js"),ui);
  ui.showProofFrame({plan:{cols:3,rows:2,pages:2,count:8},grid:true,index:6,
    frames:Array.from({length:8},(_,i)=>i+1)});
  assert.deepEqual(draws,[[7,0,0],[8,240,0]]);
  assert.equal(controls.proofCounter.textContent,"Page 2 / 2");
  assert.equal(controls.proofFrame.max,1);
});

test("animation sheets paginate all channels together and respect memory limits",()=>{
  const source=read("src/export/maps.js");
  const values={materialFormat:"sheets",animationCount:24,animationFPS:12,animationSize:512,animationColumns:0};
  const plan=vm.runInNewContext(source.slice(source.indexOf("function animationPlan"),source.indexOf("function syncAnimationExport"))+";animationPlan",
    {innerWidth:1200,$:key=>({value:values[key]})});
  const maps=Array(11).fill("map");
  const {pages,cols,rows}=plan(maps);
  assert.equal(pages,Math.ceil(24/(cols*rows)));
  assert.ok(pages>1 && cols*rows*11<=144);
  values.animationSize=2048;
  assert.ok(plan(maps).error);
  values.materialFormat="sequence";
  values.animationCount=8;
  assert.equal(plan(maps).pages,8);
  values.animationCount=120;
  assert.ok(plan(maps).error);
  assert.ok(plan([]).error);
});

test("foam-free ocean relief spreads energy across waves and loops without a seam",()=>{
  const sample=vm.runInContext("makeWaterSampler",context);
  const g=validateGenerator({type:"water",surfacePattern:"waves",seed:8241,grain:83,
    detail:[66,81,0,0,122,67,0,94,19,77]});
  const at=cycle=>sample({...g,previewCycle:cycle},256,[100,150,170],[10,20,50],[255,255,255],g.detail);
  const start=at(0),end=at(1);
  const size=48,values=[];
  for(let y=0;y<size;y++) for(let x=0;x<size;x++){
    const args=[x/size,y/size,.5,.5,.5,.5,.5];
    const h=start(...args).h;
    assert.ok(Math.abs(h-end(...args).h)<1e-6);
    values.push(h-.5);
  }
  // A few full-tile sine waves produce persistent ribbons. Check that
  // no single conjugate frequency pair carries a tenth of the variance.
  const power=values.reduce((sum,h)=>sum+h*h,0)*values.length;
  assert.ok(power>0);
  for(let v=0;v<=12;v++) for(let u=-12;u<=12;u++){
    let real=0,imag=0;
    for(let i=0;i<values.length;i++){
      const t=2*Math.PI*(u*(i%size)+v*Math.floor(i/size))/size;
      real+=values[i]*Math.cos(t);imag+=values[i]*Math.sin(t);
    }
    assert.ok(2*(real*real+imag*imag)<power*.1);
  }
});

test("water settings explain every slider and compare wave height on a shared scale",()=>{
  const ui=vm.createContext({gen:{type:"water"},patternMetalSlots:{}});
  vm.runInContext(read("src/editor/setting-help.js"),ui);
  const names=vm.runInContext("materialDetails.water.map(row=>row[0])",context);
  for(const name of [...names,"Depth variation","Fine ripples","Swirl","Impact strength"]){
    const input={id:"materialDetail1",dataset:{},setAttribute(){},removeAttribute(){}};
    ui.bindSettingHelp(input,{textContent:name,dataset:{}},"detail");
    assert.ok(input.dataset.help,name);
    if(name==="Wave height") assert.equal(input.dataset.exampleMap,"height");
  }
});

test("short waves do not dominate storm water normals",()=>{
  const g=validateGenerator({type:"water",surfacePattern:"waves",seed:8241,grain:83,
    detail:[66,81,76,55,122,67,82,94,19,77]});
  const w=192,s=makeSurfaceBuffers(w),pixels=makeProcedural(g,w,s);
  const maps=createMaps({w,h:w,geometry:s.height,heightCalibration:s.heightCalibration,
    roughness:s.roughness,luminance:s.height,alpha:pixels.filter((_,i)=>i%4===3),wrap:true},mapDefaults);
  const nz=maps.normal.filter((_,i)=>i%4===2).sort();
  // Keep the vast majority of slopes under 45 degrees and retain visible swell.
  assert.ok(nz[Math.floor(nz.length*.05)]>218);
  assert.ok(nz[Math.floor(nz.length*.25)]<254);
});

test("rain and caustics share spectral relief while keeping their own effects",()=>{
  const sample=vm.runInContext("makeWaterSampler",context);
  const g=validateGenerator({type:"water",seed:8241,grain:55});
  const make=(surfacePattern,strength,light,previewCycle)=>{
    const detail=[49,64,51,0,119,75,25,50,6,89,light,41,90,68,strength];
    return sample({...g,surfacePattern,previewCycle,waterRain:surfacePattern==="rain",waterCaustics:surfacePattern==="caustics"},256,[80,190,233],[10,85,155],[245,255,255],detail);
  };
  for(const phase of [0,.375]){
    const plain=make("classic",0,0,phase),quiet=make("rain",0,0,phase),rain=make("rain",90,0,phase);
    const dark=make("caustics",0,0,phase),lit=make("caustics",0,95,phase);
    let drops=0,refraction=0;
    for(let i=0;i<512;i++){
      const args=[i/512,(i*137%512)/512,.5,.5];
      const base=plain(...args),calm=quiet(...args),wet=rain(...args);
      const unlit=dark(...args),sunlit=lit(...args);
      assert.ok(Math.abs(calm.h-.5-(base.h-.5)*.32)<1e-6);
      assert.equal(unlit.h,base.h);
      assert.equal(sunlit.h,base.h);
      assert.equal(sunlit.rough,base.rough);
      if(Math.abs(wet.h-calm.h)>.0001) drops++;
      if(Math.abs(sunlit.rgb[0]-unlit.rgb[0])>1) refraction++;
    }
    assert.ok(drops>5 && refraction>5);
  }
});

test("water effects stack independently and preserve legacy rain intensity",()=>{
  const legacy=validateGenerator({type:"water",surfacePattern:"rain",detail:[49,64,51,0,119,75,25,50,6,89,95,41,90,68,91]});
  assert.equal(legacy.waterRain,true);
  assert.equal(legacy.waterCaustics,false);
  assert.equal(legacy.detail[15],91);
  assert.equal(validateGenerator({type:"water",surfacePattern:"caustics"}).waterCaustics,true);
  const sample=vm.runInContext("makeWaterSampler",context);
  for(const surfacePattern of ["waves","caustics","rain","rapids","eddy","surf","foam","classic"]){
    function make(waterRain,waterCaustics){
      const g=validateGenerator({...legacy,surfacePattern,waterRain,waterCaustics});
      assert.equal(g.waterRain,waterRain);
      assert.equal(g.waterCaustics,waterCaustics);
      assert.equal(g.detail[15],91);
      return sample(g,128,[80,190,233],[10,85,155],[245,255,255],g.detail);
    }
    const base=make(false,false),rain=make(true,false),both=make(true,true);
    let drops=0,light=0;
    for(let i=0;i<256;i++){
      const args=[i/256,(i*137%256)/256,.5,.5];
      const dry=base(...args),wet=rain(...args),lit=both(...args);
      assert.equal(wet.h,lit.h);
      assert.equal(wet.rough,lit.rough);
      if(Math.abs(dry.h-wet.h)>.0001) drops++;
      if(Math.abs(lit.rgb[0]-wet.rgb[0])>1) light++;
    }
    assert.ok(drops>0 && light>0,surfacePattern);
  }
});

test("caustic light follows wave height without embossing the pool bed", () => {
  const sample = vm.runInContext("makeWaterSampler",context);
  const g = validateGenerator({type:"water",surfacePattern:"caustics",seed:8241});
  const at = (height, light) => {
    const params = [...g.detail];
    params[1]=height;
    params[10]=light;
    return sample(g,512,[80,190,233],[10,85,155],[245,255,255],params)(.37,.25,.5,.5,.5,.5,.5);
  };
  assert.deepEqual(at(0,100),at(0,0));
  const lit=at(29,100), unlit=at(29,0);
  assert.notDeepEqual(lit.rgb,unlit.rgb);
  assert.equal(lit.h,unlit.h);
  assert.equal(lit.rough,unlit.rough);
});

test("water spectra repeat, agree with worker bands and distinguish foam from smooth water", () => {
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const {makeWaterSampler, surfacePatterns} = vm.runInContext("({makeWaterSampler,surfacePatterns})", context);
  const render = vm.runInContext("makeProcedural",worker);
  const colors = new Set();
  for (const surfacePattern of Object.keys(surfacePatterns.water)) {
    const g = validateGenerator({type:"water", surfacePattern, seed:8241});
    const sample = makeWaterSampler(g,128,[100,150,170],[10,20,50],[255,255,255],g.detail);
    const at = (x,y) => {
      const z = sample(x,y,.42,.66,.51,.77,.33);
      return [z.h,z.rough,...z.rgb];
    };
    for (let i=0;i<16;i++) {
      const x=i*.031,y=i*.057;
      const a=at(x,y),b=at(x+1,y),c=at(x,y+1);
      assert.ok(a.every((v,j)=>Math.abs(v-b[j])<1e-7 && Math.abs(v-c[j])<1e-7),surfacePattern);
    }
    const surface=makeSurfaceBuffers(48), band=makeSurfaceBuffers(48,24);
    const pixels=makeProcedural(g,48,surface);
    colors.add(hash(pixels));
    assert.deepEqual(Buffer.from(render(g,48,band,24,48)),Buffer.from(pixels.subarray(48*24*4)));
    for(const key of ["height","roughness"]) {
      assert.ok(surface[key].every(Number.isFinite));
      assert.deepEqual(surface[key].slice(48*24),band[key]);
    }
    assert.ok(Math.max(...surface.height)>Math.min(...surface.height));
    if(surfacePattern==="foam") assert.ok(Math.max(...surface.roughness)>Math.min(...surface.roughness));
  }
  assert.equal(colors.size,Object.keys(surfacePatterns.water).length);
});

test("masonry, timber and panel profiles tile and reproduce every worker band", () => {
  const {surfacePatterns, patternCell} = vm.runInContext("({surfacePatterns,patternCell})",context);
  for (const type of ["brick","wood","panel"]) for (const surfacePattern of Object.keys(surfacePatterns[type])) {
    const g = validateGenerator({type, surfacePattern, cols:5, rows:4, seed:8241});
    const name = type + " " + surfacePattern;
    const s = makeSurfaceBuffers(48), band = makeSurfaceBuffers(48, 24);
    const rgba = makeProcedural(g, 48, s);
    assert.deepEqual(makeProcedural(g, 48, band, 24, 48), rgba.slice(24*48*4), name);
    for (const key of ["height", "microHeight", "roughness", "metallic"]) {
      assert.ok(s[key].every(Number.isFinite), name + " " + key);
      assert.deepEqual(band[key], s[key].slice(24*48), name + " " + key);
    }
    for (const [u,v] of [[0.013,0.217],[0.483,0.927],[0.961,0.528]]) {
      const cell = (x,y) => patternCell(type,surfacePattern,x,y,5,4,g.seed,0.5,0.24,0.3);
      const base = cell(u,v);
      for (const neighbor of [cell(u+1,v),cell(u,v+1)]) {
        for (const key of ["ix","row","fx","fy","ex","ey"])
          assert.ok(Math.abs(base[key]-neighbor[key]) < 1e-8, name + " " + key);
      }
    }
  }
});

test("wood oil, recessed mortar and raised fields affect the intended channels", () => {
  function pair(type, surfacePattern, index) {
    const g = validateGenerator({type,surfacePattern});
    return [0,100].map(v => {
      g.detail[index] = v;
      const s = makeSurfaceBuffers(80);
      makeProcedural(g,80,s);
      return s;
    });
  }
  const [dry, oil] = pair("wood","classic",13);
  assert.deepEqual(dry.height,oil.height);
  assert.ok(oil.roughness[120] < dry.roughness[120]);
  const [flush, recessed] = pair("brick","basket",4);
  assert.ok(Math.min(...flush.height) > Math.min(...recessed.height));
  for (const layout of ["raised","shaker","batten","ribbed"]) {
    const [flat, profiled] = pair("panel",layout,0);
    assert.notDeepEqual(flat.height,profiled.height,layout);
  }
});

test("pattern metal uses local masks, keeps relief and survives worker rendering", () => {
  const slots = vm.runInContext("patternMetalSlots", context);
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const renderWorker = vm.runInContext("makeProcedural", worker);
  for (const [type, surfacePattern, channel] of [
    ["brick","basket",0], ["wood","endgrain",1], ["panel","raised",0],
    ["tile","classic",0], ["checker","classic",1], ["marble","terrazzo",0],
    ["wallpaper","fan",1], ["fabric","damask",0], ["fabric","laceCurtain",0],
    ["fabric","persianMedallion",1],
  ]) {
    const g = validateGenerator({type,surfacePattern,cols:3,rows:4,gap:8});
    const render = (fn) => {
      const s = makeSurfaceBuffers(80);
      const rgba = fn(g, 80, s);
      return {s,rgba};
    };
    const base = render(makeProcedural);
    g.detail[slots[type]+channel] = 100;
    g.detail[g.detail.length-1] = 8;
    const {s,rgba} = render(renderWorker);
    assert.equal(hash(rgba),hash(base.rgba),surfacePattern);
    assert.deepEqual(s.height,base.s.height,surfacePattern);
    assert.deepEqual(Array.from(s.microHeight ?? []),Array.from(base.s.microHeight ?? []),surfacePattern);
    let changed = 0, untouched = 0;
    for (let i=0;i<s.metallic.length;i++) {
      if (s.metallic[i] > base.s.metallic[i]+25) {
        changed++;
        assert.ok(s.roughness[i] < base.s.roughness[i],surfacePattern);
      }
      if (s.metallic[i] === 0) {
        untouched++;
        assert.equal(s.roughness[i],base.s.roughness[i],surfacePattern);
      }
    }
    assert.ok(changed && untouched,surfacePattern);
  }
});

test("worker row bands match the synchronous generator, including material channels", () => {
  const g = validateGenerator({ type: "door", seed: 1234 });
  const s = makeSurfaceBuffers(64);
  const rgba = makeProcedural(g, 64, s);
  let reply;
  const self = {
    postMessage(data) {
      reply = data;
    },
  };
  vm.runInNewContext(generatorSource(), { self });
  for (const [start, end] of [
    [0, 19],
    [19, 64],
  ]) {
    self.onmessage({ data: { g, W: 64, start, end } });
    assert.ifError(reply.error);
    assert.deepEqual([...reply.rgba], [...rgba.slice(start * 256, end * 256)]);
    for (const [key, value] of Object.entries(s)) {
      if (ArrayBuffer.isView(value))
        assert.deepEqual([...reply.surface[key]], [...value.slice(start * 64, end * 64)], key);
    }
  }
});

test("tiled storefront grime and fluorescent rails keep a continuous roughness finish", () => {
  const size = 128;
  for (const seed of [8241, 11]) {
    for (const [type, surfacePattern] of [["glass", "clear"], ["ceiling", "fluorescent"]]) {
      const g = validateGenerator({ ...materials[type], type, seed, surfacePattern, layers: [] });
      if (type === "glass") g.detail = [14, 0, 48, 58, 22, 50, 50, 50, 50, 50, 52, 73, 61, 56];
      const s = makeSurfaceBuffers(size);
      makeProcedural(g, size, s);
      assert.notEqual(s.wrap, false);
      for (const stride of [1, size]) {
        let jump = 0;
        for (let i = 0; i < size; i++) {
          const first = i * (size / stride);
          jump += Math.abs(s.roughness[first] - s.roughness[first + (size - 1) * stride]);
        }
        assert.ok(jump / size < 0.055, type + " seam " + jump / size);
      }
    }
  }
});

test("ceiling layouts produce distinct relief and isolate lighting from ventilation", () => {
  const size = 96;
  const styles = [...vm.runInContext("Object.keys(surfacePatterns.ceiling)", context), "led", "fluorescent", "downlight"];
  const signatures = new Set();
  function render(surfacePattern, vents = 0, brightness = 95) {
    const g = validateGenerator({ type: "ceiling", seed: 34, cols: 3, rows: 4,
      surfacePattern, detail: [38, 70, 40, 25], layers: [] });
    assert.equal(g.detail.length, vm.runInContext("materialDetails.ceiling.length",context));
    g.detail[4] = brightness;
    g.detail[6] = vents;
    if(vents) g.ceilingVent="diffuser";
    const s = makeSurfaceBuffers(size);
    makeProcedural(g, size, s);
    return s;
  }
  for (const style of styles) {
    const s = render(style);
    assert.ok(s.height.every(Number.isFinite), style);
    assert.ok(Math.max(...s.height) > Math.min(...s.height), style);
    assert.ok(s.roughness.every((x) => x >= 0 && x <= 1), style);
    assert.equal(s.emission.some(Boolean), ["linear", "led", "downlight", "fluorescent"].includes(style), style);
    signatures.add(s.height.join(","));
  }
  assert.equal(signatures.size, styles.length);
  const panel = render("led"), ventilated = render("led", 100);
  assert.deepEqual(panel.emission, ventilated.emission);
  assert.notDeepEqual(panel.height, ventilated.height);
  assert.equal(render("led", 100, 0).emission.some(Boolean), false);
  assert.ok(render("perforated").metallic.some((x) => x > 128));
});

test("fixture plans work on every ceiling and standalone cutouts have clear margins", () => {
  const styles = vm.runInContext("surfacePatterns", context);
  for (const surfacePattern of Object.keys(styles.ceiling)) {
    const g = validateGenerator({ type: "ceiling", surfacePattern, cols: 2, rows: 2,
      ceilingPlan: "12".padEnd(256,"0"), ceilingLight: "downlight", ceilingVent: "grille", layers: [] });
    const s = makeSurfaceBuffers(64);
    makeProcedural(g,64,s);
    assert.ok(s.emission[16*64+16] > 0, surfacePattern);
    assert.ok(s.metallic[16*64+48] > 0, surfacePattern);
    for (const [i,pixel] of s.emission.entries()) {
      if (i%64>=32 || i>=32*64) assert.equal(pixel,0);
    }
  }
  for (const surfacePattern of Object.keys(styles.fixture)) {
    const g = validateGenerator({type:"fixture",surfacePattern,layers:[]});
    const s = makeSurfaceBuffers(64);
    const pixels = makeProcedural(g,64,s);
    assert.equal(pixels[3],0,surfacePattern);
    assert.equal(pixels[4*(32*64+32)+3],255,surfacePattern);
    assert.equal(s.emission.some(Boolean),["classic","led","strip","fluorescent"].includes(surfacePattern));
    assert.ok(s.height.every(Number.isFinite));
  }
});

test("extractor hub and bezel hide the blades in every surface channel", () => {
  const size = 128;
  function fan(count) {
    const g = validateGenerator({type:"fixture", surfacePattern:"fan", seed:8241, layers:[]});
    g.detail[7] = count;
    const surface = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, surface);
    return {rgba, ...surface};
  }
  const a = fan(3), b = fan(16);
  assert.notDeepEqual(a.height, b.height);
  assert.notDeepEqual(a.microHeight, b.microHeight);
  for (let i = 0; i < size * size; i++) {
    const radius = Math.hypot(i % size + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2);
    if (radius > 10 && radius < 52) continue;
    for (const key of ["height","roughness","metallic","materialId"]) assert.equal(a[key][i], b[key][i], key);
    for (let j = 4*i; j < 4*i+4; j++) assert.equal(a.rgba[j], b.rgba[j]);
  }
});

test("export zoom keeps an off-center anchor fixed after panning",()=>{
  const source=read("src/export/image.js");
  const zoom=vm.runInNewContext("("+source.slice(source.indexOf("function zoomExportPan"),source.indexOf("function exportYaw"))+")");
  const pan=[.18,-.12],cursor=[-.2,.32];
  for(const factor of [.5,1.4,2]){
    const moved=zoom(pan,cursor,factor);
    for(let i=0;i<2;i++)assert.ok(Math.abs((cursor[i]-pan[i])*factor+moved[i]-cursor[i])<1e-9);
  }
});

test("export camera fits displaced corners independently of viewport pan and zoom",()=>{
  const gl=read("src/preview/webgl.js"),camera=read("src/preview/camera.js"),geometry=read("src/preview/geometry.js");
  const meshState={type:"plane",distance:75,yaw:1,pitch:.4};
  const ui=vm.createContext({meshState,sceneDefinitions:{},panOffset:[50,10,0]});
  vm.runInContext(geometry.slice(geometry.indexOf("const cross ="),geometry.indexOf("const sceneDefinitions"))+
    gl.slice(0,gl.indexOf("const meshVS"))+
    camera.slice(camera.indexOf("function orbitTarget"),camera.indexOf("function backgroundSampler")),ui);
  const vertices=[];
  for(const x of [-1,1])for(const y of [-1,1])for(const z of [-.1,.25])vertices.push(x,y,z,0,0,0,0,0,0,0,0);
  for(const ortho of [false,true])for(const pitch of [-Math.PI/2,.5,Math.PI/2])for(const w of [256,1024]){
    const {mvp}=ui.cameraProjection({vertices},w,512,{yaw:.78,pitch,ortho,fill:.94,fov:38});
    let extent=0;
    for(let i=0;i<vertices.length;i+=11){
      const at=j=>mvp[j]*vertices[i]+mvp[j+4]*vertices[i+1]+mvp[j+8]*vertices[i+2]+mvp[j+12];
      assert.ok(at(3)>0 && Math.abs(at(2))<=at(3));
      extent=Math.max(extent,Math.abs(at(0)/at(3)),Math.abs(at(1)/at(3)));
    }
    assert.ok(Math.abs(extent-.94)<1e-5);
    const zoomed=ui.cameraProjection({vertices},w,512,{yaw:.78,pitch,ortho,fill:.94,fov:38,
      crop:{scale:1.5,x:.1,y:-.2}}).mvp;
    for(let i=0;i<16;i+=4){
      assert.ok(Math.abs(zoomed[i]-(mvp[i]-.1*mvp[i+3])*1.5)<1e-5);
      assert.ok(Math.abs(zoomed[i+1]-(mvp[i+1]+.2*mvp[i+3])*1.5)<1e-5);
      assert.equal(zoomed[i+3],mvp[i+3]);
    }
  }
  assert.deepEqual(meshState,{type:"plane",distance:75,yaw:1,pitch:.4});
  assert.deepEqual(ui.panOffset,[50,10,0]);
});

test("orbit yaw stays fixed through off-center zoom at either pole",()=>{
  const gl=read("src/preview/webgl.js"),camera=read("src/preview/camera.js");
  const state={yaw:1.23,type:"plane",fov:60};
  const geometry=read("src/preview/geometry.js");
  const ui=vm.createContext({meshState:state,sceneDefinitions:{},clamp:vm.runInContext("clamp",context)});
  vm.runInContext(geometry.slice(geometry.indexOf("const cross ="),geometry.indexOf("const sceneDefinitions"))+
    gl.slice(0,gl.indexOf("const meshVS"))+
    camera.slice(camera.indexOf("function movePivot"),camera.indexOf("function easeCamera"))+
    camera.slice(camera.indexOf("function orbitTarget"),camera.indexOf("function backgroundSampler"))+
    camera.slice(camera.indexOf("function orbitZoomLimits"),camera.indexOf("function sceneGroupVisible")),ui);
  const stage={clientWidth:800,clientHeight:600,getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})};
  for(const sign of [-1,1])for(const projection of ["orthographic","perspective"]){
    Object.assign(state,{pitch:sign*Math.PI/2,distance:4,projection});
    ui.panOffset=[2,0,-3];
    for(const distance of [1,7,2.5,4]){
      ui.focusZoom(stage,600,180,distance);
      const view=ui.cameraProjection({},800,600).skyView;
      assert.ok(Math.abs(view[0]-Math.cos(state.yaw))<1e-6);
      assert.ok(Math.abs(view[8]+Math.sin(state.yaw))<1e-6);
    }
    assert.ok(ui.panOffset.every((v,i)=>Math.abs(v-[2,0,-3][i])<1e-6));
  }
});

test("fan settings migrate and clamp, and zero spokes remove the entire guard", () => {
  function fan(detail) {
    return validateGenerator({type:"fixture", surfacePattern:"fan", seed:8241, layers:[], detail});
  }
  const legacy = [94,100,85,38,42,55,100];
  assert.equal(fan(legacy).detail[7],10);
  assert.equal(fan([...legacy, 99]).detail[7],16);
  const g = fan([...legacy, 3, 55, -35, 60, 40, 7, 90, 0]);
  assert.equal(g.detail[9], -35);
  assert.equal(g.detail[14],0);
  const a = makeSurfaceBuffers(128), b = makeSurfaceBuffers(128);
  const pixels = makeProcedural(g,128,a);
  assert.ok(a.height.every(Number.isFinite));
  g.detail[15] = 0;
  assert.deepEqual(makeProcedural(g,128,b),pixels);
  g.detail[14] = 9;
  makeProcedural(g,128,b);
  // The guard adds shallow crowns and fine normal detail.
  assert.notDeepEqual(a.height,b.height);
  assert.notDeepEqual(a.microHeight,b.microHeight);
});

test("fluorescent glass curves in color and height independently of power",()=>{
  const controls=vm.runInContext("fixtureDetails",context);
  const sampler=vm.runInContext("makeCeilingSampler",context);
  for(const type of ["fixture","ceiling"]){
    const g=validateGenerator({type,surfacePattern:type==="fixture"?"fluorescent":"coffer",
      cols:1,rows:1,ceilingLight:"fluorescentTile",ceilingPlan:"1".padEnd(256,"0"),layers:[]});
    for(const [key,value] of Object.entries({tubes:3,bars:0,frost:0,lightAxis:1,diameter:45})){
      g.detail[g.detail.length-controls.length+controls.findIndex(row=>row[7]===key)]=value;
    }
    function section(power){
      g.lightLevels={0:[100,100,power,100]};
      const gray=[188,188,188];
      const sample=sampler(g,2048,gray,gray,[48,48,48],g.detail);
      return Array.from({length:200},(_,i)=>sample(.5,.5+i/2048,0,0,0,0,0));
    }
    const lit=section(100),off=section(0);
    const radius=lit.findIndex(p=>p.emission<.05);
    assert.ok(radius>10);
    const side=Math.floor(radius*.85);
    for(const points of [lit,off]){
      assert.ok(points[0].h-points[side].h>.035);
      assert.ok(points[0].rgb[0]-points[side].rgb[0]>18);
      assert.ok(points[0].h>points[side>>1].h && points[side>>1].h>points[side].h);
    }
    assert.equal(off[0].emission,0);
    assert.deepEqual(off.map(p=>p.h),lit.map(p=>p.h));
  }
});

test("fluorescent fixtures have separate tubes and opaque, unlit sockets and baffles", () => {
  const size = 128;
  const controls = vm.runInContext("fixtureDetails", context);
  function render(type, options) {
    const g = validateGenerator({ type, surfacePattern:type==="fixture" ? "fluorescent" : "coffer",
      cols:1, rows:1, ceilingLight:"fluorescent", layers:[] });
    for (const [key, value] of Object.entries(options)) {
      const i = controls.findIndex(row => row[7] === key);
      assert.ok(i >= 0);
      g.detail[g.detail.length - controls.length + i] = value;
    }
    const s = makeSurfaceBuffers(size);
    makeProcedural(g,size,s);
    return s;
  }
  for(const type of ["ceiling","fixture"]) {
    for(const axis of [1,2]) {
      const options = {tubes:3, bars:0, frost:0, lightAxis:axis};
      const s=render(type,options);
      const at=(field,x,y)=>field[axis===1?y*size+x:x*size+y];
      let tubes=0;
      for(let y=1;y<size;y++) if(at(s.emission,64,y)>64 && at(s.emission,64,y-1)<=64) tubes++;
      assert.equal(tubes,3);
      assert.ok(at(s.emission,64,64)>100);
      assert.equal(at(s.emission,1,64),0);
      const blocked=render(type,{...options,bars:1});
      assert.ok(at(blocked.emission,64,64)<at(s.emission,64,64)/2);
      assert.ok(at(blocked.height,64,64)>at(s.height,64,64));
    }
  }
});

test("every lighting and ventilation profile renders both standalone and mounted at control limits", () => {
  const controls=vm.runInContext("fixtureDetails",context);
  for(const kind of ["downlight","fluorescent","led","strip","grille","diffuser","roundVent","fan"]) {
    const lamp=["downlight","fluorescent","led","strip"].includes(kind);
    for(const type of ["ceiling","fixture"]) for(const limit of [2,3]) {
      const g=validateGenerator({type,seed:29,layers:[],rows:1,cols:2,
        surfacePattern:type==="ceiling"?"woodslats":kind==="downlight"?"classic":kind,
        ceilingLight:lamp?kind:"none",ceilingVent:lamp?"none":kind});
      controls.forEach((row,i)=>g.detail[g.detail.length-controls.length+i]=row[limit]);
      const s=makeSurfaceBuffers(64);
      makeProcedural(g,64,s);
      assert.ok(s.height.every(Number.isFinite) && s.roughness.every(Number.isFinite),kind);
      assert.equal(s.emission.some(Boolean),lamp,kind);
    }
  }
});

test("tempered fracture coverage stays consistent when downsampled", () => {
  const fracture = vm.runInContext("makeGlassFracture", context);
  const coverage = (size) => {
    const { lines } = fracture({ seed: 8241, surfacePattern: "tempered", detail: [0, 85, 62] }, size);
    return lines.reduce((sum, value) => sum + value, 0) / (255 * lines.length);
  };
  const preview = coverage(128);
  assert.ok(preview > 0.05 && Math.abs(preview - coverage(512)) < 0.025);
});

test("grass strips reuse blade data on recolor and invalidate it on growth changes", () => {
  const fields = [];
  const g = validateGenerator({ type: "grass", seed: 381 });
  const strip = () => {
    const s = makeSurfaceBuffers(64, 21);
    const rgba = makeProcedural(g, 64, s, 9, 30, fields);
    return { rgba, ...s };
  };
  strip();
  const cached = fields.grass.data;
  assert.equal(cached.coverage.length, 64 * 21);
  g.base = "#ad8b60";
  const colored = strip();
  assert.equal(fields.grass.data, cached);
  g.detail[0] = 0;
  const sparse = strip();
  assert.notEqual(fields.grass.data, cached);
  assert.notDeepEqual(colored.rgba, sparse.rgba);
  const full = makeSurfaceBuffers(64);
  const rgba = makeProcedural(g, 64, full);
  for (const [key, data] of Object.entries({ rgba, ...full })) {
    if (!ArrayBuffer.isView(data)) continue;
    const stride = key === "rgba" ? 256 : 64;
    assert.deepEqual(sparse[key], data.slice(9 * stride, 30 * stride), key);
  }
});

test("idle resolution upgrade waits for release, joins exports and cancels on new edits",async()=>{
  let timer,finish,aborted=false,calls=0;
  const state=vm.createContext({
    genActive:true,genDirty:false,gen:{},queued:false,job:1,renderSequence:1,fullRendering:false,
    renderedFull:false,renderedTarget:2048,historyDragging:true,PREVIEW_MAX:512,source:{width:512},
    e:{resolution:{value:2048}},Worker:class {},OffscreenCanvas:class {},AbortController,
    setTimeout(fn){timer=fn;return 1;},clearTimeout(){},afterPaint(fn){fn();},
    showRenderHint(){},finishRenderHint(){},console,
    generateInWorker(g,w,stale,signal) {
      calls++;
      return new Promise((resolve,reject)=>{
        finish=resolve;
        signal.addEventListener("abort",()=>{aborted=true;reject(signal.reason);});
      });
    }
  });
  vm.runInContext(read("src/editor/connections.js"),state);
  vm.runInContext(read("src/render/pipeline.js"),state);
  state.syncResolution=()=>{};
  state.applyGeneratedPreview=(_,size)=>state.source.width=size;
  state.render=full=>state.renderedFull=full;
  state.queueUpgrade();
  timer();
  assert.equal(calls,0);
  state.historyDragging=false;
  timer();
  await new Promise(setImmediate);
  const first=state.ensureFullRender();
  assert.equal(calls,1);
  state.cancelUpgrade();
  assert.ok(aborted);
  assert.equal(await first,false);
  assert.equal(state.source.width,512);
  state.queueUpgrade();
  timer();
  await new Promise(setImmediate);
  const joined=state.ensureFullRender();
  finish({});
  assert.equal(await joined,true);
  assert.equal(calls,2);
  assert.equal(state.source.width,2048);
});

test("continuous edits display a draft, then settle on the latest recipe", async () => {
  let timer, finish, badgeUpdates = 0;
  const frames = [];
  const state = vm.createContext({
    genActive: true, genDirty: true, gen: { type: "door", seed: 2, wear: 1 },
    queued: false, renderedFull: false, job: 1, renderSequence: 0, fullRendering: false, historyDragging: true,
    previewWorkerBusy: false, lastRenderMs: 0, PREVIEW_MAX: 512,
    e: { resolution: { value: 512 } }, navigator: { deviceMemory: 8 },
    Worker: class {}, OffscreenCanvas: class {}, structuredClone, console,
    scheduleDockChanges() { badgeUpdates++; }, historySchedule() {}, showRenderHint() {}, finishRenderHint() {},
    afterPaint: (fn) => fn(), setTimeout(fn) { timer = fn; return 1; }, clearTimeout() {},
    generateInWorker: (recipe, w) => new Promise((resolve) => {
      finish = () => resolve({ rgba: new Uint8Array(4), surface: {}, wear: recipe.wear, w });
    }),
  });
  vm.runInContext(read("src/editor/connections.js"),state);
  vm.runInContext(read("src/render/pipeline.js"), state);
  state.applyGeneratedPreview = (frame) => { frames.push([frame.w, frame.wear]); state.genDirty = false; };
  state.render = () => {};
  state.schedule();
  const first = timer;
  state.gen.wear = 2;
  state.schedule();
  assert.equal(timer, first);
  timer();
  state.gen.wear = 3;
  state.job++;
  state.schedule();
  assert.equal(badgeUpdates, 3);
  finish();
  await new Promise(setImmediate);
  assert.equal(state.genDirty, true);
  state.historyDragging = false;
  timer();
  finish();
  await new Promise(setImmediate);
  assert.deepEqual(frames, [[256, 2], [512, 3]]);
  assert.equal(state.queued, false);
  assert.equal(state.genDirty, false);
});

test("crack layers taper, tile and reproduce partial worker renders", () => {
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const render = vm.runInContext("makeProcedural", worker);
  const w=96, g=validateGenerator({type:"brick",seed:8241,layers:[{type:"cracks",id:1}]});
  const l=g.layers[0];
  assert.equal(l.pattern,"fracture");
  const bare=makeSurfaceBuffers(w);
  const original=makeProcedural({...g,layers:[]},w,bare);
  const outputs=[];
  for(const pattern of ["fracture","directional","hairline","staircase"]) {
    l.pattern=pattern;
    const sf=makeSurfaceBuffers(w), band=makeSurfaceBuffers(w,39);
    const color=makeProcedural(g,w,sf);
    outputs.push(color);
    assert.deepEqual(Array.from(render(g,w,band,57,w)),Array.from(color.slice(57*w*4)));
    assert.deepEqual(band.height,sf.height.slice(57*w));
    assert.deepEqual(band.roughness,sf.roughness.slice(57*w));
    assert.notDeepEqual(original,color);
    const sample=vm.runInContext("mineralMarks",context)(123,false,0.75,0,l);
    let hits=0;
    for(let i=0;i<512;i++) {
      const y=i/512, v=sample(0,y,0.003,0);
      if(v>0) hits++;
      assert.equal(v,sample(1,y,0.003,0));
      assert.equal(sample(y,0,0.003,0),sample(y,1,0.003,0));
    }
    assert.ok(hits>0);
  }
  assert.notDeepEqual(outputs[0],outputs[1]);
  assert.notDeepEqual(outputs[0],outputs[2]);
  assert.notDeepEqual(outputs[0],outputs[3]);
  assert.equal(validateGenerator(g).layers[0].pattern,"staircase");
  assert.equal(validateGenerator({...g,type:"plaster"}).layers[0].pattern,"fracture");
  l.coverage=0;
  assert.deepEqual(original,makeProcedural(g,w));
});

test("staircase cracks stay in mortar on every brick bond, including wrapped joints", () => {
  const {brickCrackRoute,patternCell,surfacePatterns} =
    vm.runInContext("({brickCrackRoute,patternCell,surfacePatterns})",context);
  const layer={buildup:60,softness:45,detail:55,pattern:"fracture"};
  assert.equal(brickCrackRoute("classic",4,8,0.5,0.045,{...layer,buildup:0},42),null);
  for (const layout of Object.keys(surfacePatterns.brick)) {
    for (const [cols,rows,offset] of [[4,8,0.5],[5,6,0.31],[3,4,0]]) {
      const route=brickCrackRoute(layout,cols,rows,offset,0.045,layer,42);
      let turns=0;
      for(let id=0;id<7;id++) {
        for(const line of route(id,0.92)) {
          let prev;
          assert.ok(line.length>1);
          for(const [x,y] of line) {
            const tile=patternCell("brick",layout,x,y,cols,rows,42,offset);
            assert.ok(Math.min(tile.ex,tile.ey)<0.045,layout+" crossed face at "+x+","+y);
            if (prev) {
              assert.ok(Math.hypot(x-prev[0],y-prev[1])<0.015);
              if (Math.abs(x-prev[0])>0.002) turns|=1;
              if (Math.abs(y-prev[1])>0.002) turns|=2;
            }
            prev=[x,y];
          }
        }
      }
      assert.equal(turns,3,layout);
    }
  }
});

test("brick cracks wander inside the bed and lose corners only on the inside of turns", () => {
  const {brickCrackRoute,crackChips}=vm.runInContext("({brickCrackRoute,crackChips})",context);
  const l={buildup:60,softness:45,markSize:72,detail:0};
  const route=(softness,chips)=>brickCrackRoute("classic",4,8,0.5,0.045,{...l,softness},42,chips)(0,1)[0];
  const events=[];
  const line=route(45,{corner:(...args)=>events.push(args)});
  assert.ok(events.length>0);
  assert.deepEqual(line,route(45));
  const smooth=route(0);
  assert.ok(line.some(([x,y],i)=>Math.hypot(x-smooth[i][0],y-smooth[i][1])>0.001));
  const ink=crackChips("brick","classic",l,512,42,null);
  assert.equal(crackChips("brick","classic",{...l,markSize:0},512,42,null),null);
  for(let key=0;key<12;key++) ink.corner(0,0,1,-1,0.005,0.125,key);
  const depth=(x,y)=>ink.sample(x,y,0.02,0)?.cornerDepth ?? 0;
  assert.ok(depth(0.008,0.992)>0);
  assert.equal(depth(0.992,0.992),0);
  assert.equal(depth(0.008,0.008),0);
});

test("crack paths and fork density depend on the substrate without chips or cavity steering", () => {
  const marks=vm.runInContext("mineralMarks",context);
  function paths(type,detail) {
    const l={scale:1,pattern:"fracture",detail,buildup:0,markSize:0};
    const segments=[];
    let forks=0;
    const sampler=marks(8241,false,0.55,0,l,null,{scatter(x,y,angle,radius,key,level,first) {
      segments.push([x,y]);
      if (first && level>0) forks++;
    }},type);
    for(let i=0;i<128;i++) {
      const t=i/128;
      assert.equal(sampler(0,t,.004,0),sampler(1,t,.004,0));
      assert.equal(sampler(t,0,.004,0),sampler(t,1,.004,0));
    }
    return {segments,forks};
  }
  const concrete=paths("concrete",50), plaster=paths("plaster",50);
  assert.deepEqual(plaster,paths("plaster",50));
  assert.ok(plaster.forks>concrete.forks);
  assert.equal(paths("plaster",0).forks,0);
  assert.equal(paths("concrete",0).forks,0);
  assert.notDeepEqual(paths("plaster",0),paths("concrete",0));
});

test("crack chipping changes local color, relief and roughness without shifting the split", () => {
  const w=128;
  for (const type of ["brick","concrete","plaster","wood"]) {
    const draw = (markSize,relief=50,opacity=100) => {
      const g=validateGenerator({type,seed:8241,layers:[{type:"cracks",id:1,markSize,relief,opacity}]});
      const sf=makeSurfaceBuffers(w);
      return {color:makeProcedural(g,w,sf),sf};
    };
    const clean=draw(0), chipped=draw(80), flat=draw(80,0);
    assert.notDeepEqual(clean.color,chipped.color);
    assert.deepEqual(flat.color,chipped.color);
    assert.notDeepEqual(clean.sf.roughness,chipped.sf.roughness);
    assert.ok(chipped.sf.height.some((v,i)=>v<clean.sf.height[i]));
    assert.ok(chipped.sf.height.every((v,i)=>v<=clean.sf.height[i]));
    assert.deepEqual(draw(80,50,0),draw(0,50,0));
  }
});

test("paint finishes follow individual inks, including worn and stenciled regions", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const size=96, base={...materials.metal,type:"metal",surfacePattern:"classic",seed:8241};
  const bare=makeSurfaceBuffers(size);
  makeProcedural(validateGenerator(base),size,bare);
  for (const [type,pattern,slot] of [["paint","classic","alt"],["paint","fan","joint"],["camo","desert","camo6"]]) {
    const old=validateGenerator({...base,layers:[{type,pattern,paintRoughness:88,buildup:0,scale:2}]});
    const l=old.layers[0];
    assert.equal(l[slot+"Roughness"],88);
    assert.equal(l[slot+"Metallic"],0);
    const original=makeProcedural(old,size,makeSurfaceBuffers(size));
    const next=validateGenerator({...base,layers:[{...l,[slot+"Metallic"]:100,[slot+"Roughness"]:18}]});
    const maps=makeSurfaceBuffers(size);
    assert.deepEqual(Buffer.from(render(next,size,maps)),Buffer.from(original));
    assert.deepEqual(maps.height,bare.height);
    assert.ok(maps.metallic.some(v=>v>190),pattern);
    assert.ok(maps.metallic.some(v=>v===0));
    for(let i=0;i<maps.metallic.length;i++)
      assert.ok(Math.abs(maps.roughness[i]-(.88-.7*maps.metallic[i]/255))<.05);
    const layer=next.layers[0];
    layer.buildup=90;
    layer.coverage=48;
    layer.stencil=type==="paint";
    render(next,size,maps);
    assert.ok(maps.metallic.some((v,i)=>v===bare.metallic[i] && maps.roughness[i]===bare.roughness[i]));
  }
});

test("paint patterns tile in workers and stencil gaps retain the substrate", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const sample=vm.runInContext("paintedPattern",worker);
  const options=vm.runInContext('layerPatterns("paint")',context);
  const size=96, base={...materials.metal,type:"metal",surfacePattern:"classic",seed:8241};
  const bare=makeSurfaceBuffers(size);
  makeProcedural(validateGenerator(base),size,bare);
  for (const pattern of Object.keys(options)) {
    const g=validateGenerator({...base,layers:[{type:"paint",pattern,angle:45,stencil:true,
      buildup:0,paintRoughness:72,scale:3}]});
    const layer=g.layers[0], f=sample(layer,size);
    assert.equal(layer.pattern,pattern);
    for (let i=0;i<24;i++) {
      const x=i/32,y=5/32, pixel=[...f(x,y)];
      assert.deepEqual([...f(x+1,y)],pixel);
      assert.deepEqual([...f(x,y+1)],pixel);
    }
    const maps=makeSurfaceBuffers(size);
    const pixels=render(g,size,maps);
    assert.deepEqual(maps.height,bare.height);
    assert.deepEqual(maps.microHeight,bare.microHeight);
    assert.deepEqual(Buffer.from(pixels),Buffer.from(makeProcedural(g,size,makeSurfaceBuffers(size))));
    if (pattern==="solid") {
      assert.ok(maps.metallic.every(x=>x===0));
      assert.ok(maps.roughness.every(x=>Math.abs(x-.72)<.05));
    } else if (pattern==="stripes") {
      assert.ok(maps.metallic.some((x,i)=>x===0 && bare.metallic[i]>100));
      assert.ok(maps.metallic.some((x,i)=>x>100 && x===bare.metallic[i] && maps.roughness[i]===bare.roughness[i]));
    }
  }
});

test("camouflage paint coats metal without replacing its relief or exposed finish", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const checkpoint=vm.runInContext("layerCheckpoint",context);
  const size=96, base={...materials.metal,type:"metal",surfacePattern:"classic",seed:8241};
  const bare=makeSurfaceBuffers(size), original=makeProcedural(validateGenerator(base),size,bare);
  const g=validateGenerator({...base,layers:[{type:"camo",pattern:"desert",buildup:0,paintRoughness:64}]});
  const painted=makeSurfaceBuffers(size);
  const first=checkpoint(g,size);
  const rgba=makeProcedural(g,size,painted,0,size,[],first);
  assert.ok(!Buffer.from(rgba).equals(Buffer.from(original)));
  assert.deepEqual(painted.height,bare.height);
  assert.deepEqual(painted.microHeight,bare.microHeight);
  assert.ok(bare.metallic.some(x=>x>100));
  assert.ok(painted.metallic.every(x=>x===0));
  assert.ok(painted.roughness.every(x=>Math.abs(x-0.64)<0.05));
  const layer=g.layers[0];
  layer.buildup=85;
  layer.camo6="#efacda";
  const worn=makeSurfaceBuffers(size), band=makeSurfaceBuffers(size,32);
  const result=makeProcedural(g,size,worn,0,size,[],checkpoint(g,size,first));
  assert.deepEqual(worn.height,bare.height);
  assert.ok(worn.metallic.some(x=>x>100));
  assert.ok(worn.metallic.some(x=>x===0));
  assert.deepEqual(Buffer.from(render(g,size,band,64,size)),Buffer.from(result.slice(64*size*4)));
  assert.deepEqual(band.metallic,worn.metallic.slice(64*size));
  assert.deepEqual(band.roughness,worn.roughness.slice(64*size));
  layer.coverage=0;
  const off=makeSurfaceBuffers(size);
  assert.deepEqual(makeProcedural(g,size,off),original);
  assert.deepEqual(off.metallic,bare.metallic);
  assert.deepEqual(off.roughness,bare.roughness);
});

test("camouflage shares periodic inks across flat and fabric exports", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const sample=vm.runInContext("camouflageSampler",context);
  const size=64;
  for (const family of ["Woodland","Tiger","Digital","Fleck","Desert"]) {
    const settings={surfacePattern:"camo"+family,seed:8241,detail:[60,51,62,52],
      base:"#9c7548",alt:"#676440",joint:"#524323",camo4:"#232620",camo5:"#454640",camo6:"#fffabe",layers:[]};
    const g=validateGenerator({...settings,type:"flat"});
    const cloth=validateGenerator({...settings,type:"fabric",grain:65,wear:16});
    const ink=sample(g), print=sample(cloth);
    for(let i=0;i<123;i++){
      const u=(i+0.42)/123,v=(i*39%123+0.27)/123;
      assert.deepEqual(ink(u,v),print(u+1,v-1));
    }
    for (const recipe of [g,cloth]) {
      const sf=makeSurfaceBuffers(size),band=makeSurfaceBuffers(size,21);
      const rgba=makeProcedural(recipe,size,sf);
      assert.deepEqual(Buffer.from(render(recipe,size,band,43,size)),Buffer.from(rgba.slice(43*size*4)));
      assert.deepEqual(band.height,sf.height.slice(43*size));
      assert.deepEqual(band.roughness,sf.roughness.slice(43*size));
      if(recipe===cloth) {
        assert.ok(Math.max(...sf.height)>Math.min(...sf.height));
      } else {
        assert.equal(new Set(sf.height).size,1);
        assert.equal(new Set(sf.roughness).size,1);
        const colors=new Set();
        for(let j=0;j<rgba.length;j+=4) colors.add("#"+Buffer.from(rgba.slice(j,j+3)).toString("hex"));
        assert.equal(colors.size,family==="Desert"?6:family==="Fleck"?5:4);
        for(const color of colors) assert.ok(Object.values(settings).includes(color),color);
      }
    }
  }
});

test("quilted leather tiles, exports trim separately and matches worker rows", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker), pixel=vm.runInContext("advancedPixel",context);
  for (const surfacePattern of ["chester","diamond","doubleDiamond","ventilated","chevron"]) {
    const g=validateGenerator({...materials.leather,type:"leather",surfacePattern,cols:3,rows:5,seed:8241,layers:[]});
    g.detail[9]=95;
    const w=128,sf=makeSurfaceBuffers(w),band=makeSurfaceBuffers(w,32);
    const rgba=makeProcedural(g,w,sf);
    assert.deepEqual(Buffer.from(render(g,w,band,96,w)),Buffer.from(rgba.slice(96*w*4)));
    assert.deepEqual(band.height,sf.height.slice(96*w));
    assert.deepEqual(band.roughness,sf.roughness.slice(96*w));
    assert.equal(sf.metallic.some(v=>v>100),surfacePattern==="chester");
    const sample=(u,v)=>pixel(g,u,v,0.5,0.5,0.5,0.5,0.5,0,0,0,0,0,0,0,0,0,0.5,0.5,0.5,0.5,512);
    for (let i=0;i<41;i++) {
      const u=(i+0.37)/41,v=(i*17%41+0.19)/41,z=sample(u,v);
      for (const next of [sample(u+1,v),sample(u,v+1)])
        for (const key of ["t","mask","h","microHeight","shade","rough","ornament"])
          assert.ok(Math.abs(z[key]-next[key])<1e-7,surfacePattern+" "+key);
    }
  }
});

test("woven cane and padded upholstery tile across odd repeats and match worker bands", () => {
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render = vm.runInContext("makeProcedural",worker);
  const pixel = vm.runInContext("advancedPixel",context);
  for (const type of ["cane","upholstery"]) {
    for (const surfacePattern of type==="cane"?["classic","basket","twill"]:["classic","square","channel"]) {
      const g=validateGenerator({...materials[type],type,surfacePattern,cols:5,rows:3,seed:8241,layers:[]});
      const w=96, sf=makeSurfaceBuffers(w), band=makeSurfaceBuffers(w,32);
      const rgba=makeProcedural(g,w,sf);
      assert.deepEqual(Buffer.from(render(g,w,band,64,w)),Buffer.from(rgba.slice(64*w*4)));
      assert.deepEqual(band.height,sf.height.slice(64*w));
      assert.deepEqual(band.roughness,sf.roughness.slice(64*w));
      assert.ok(Math.max(...sf.height)-Math.min(...sf.height)>0.05);
      if(type==="cane"){
        assert.ok(rgba.some((v,i)=>i%4===3&&v<200));
        assert.ok(makeProcedural({...g,surfaceCutout:false},w).every((v,i)=>i%4!==3||v===255));
      }
      const sample=(u,v)=>pixel(g,u,v,0.5,0.5,0.5,0.5,0.5,0,0,0,0,0,0,0,0,0,0.5,0.5,0.5,0.5,512);
      for (let i=0;i<41;i++) {
        const u=(i+0.37)/41,v=(i*17%41+0.19)/41,z=sample(u,v);
        for (const next of [sample(u+1,v),sample(u,v+1)])
          for (const key of ["t","mask","h","alpha","shade","rough"])
            assert.ok(Math.abs(z[key]-next[key])<1e-7,surfacePattern+" "+key);
      }
    }
  }
});

test("branching ice spreads, changes glass alpha and survives cached edits", () => {
  const size = 128, checkpoint = vm.runInContext("layerCheckpoint",context);
  const g = validateGenerator({...materials.glass,type:"glass",seed:8241,layers:[
    {type:"frost",pattern:"ferns",detail:75,scale:11,markSize:72,coverage:28},
    {type:"dust",opacity:0}
  ]});
  const bare = makeProcedural({...g,layers:[]},size);
  const count = image => image.reduce((n,v,i)=>n+(i%4===3 && v>bare[i]+4),0);
  const early = count(makeProcedural(g,size));
  assert.ok(early>0);
  g.layers[0].coverage=82;
  const saved=checkpoint(g,size), sf=makeSurfaceBuffers(size);
  const later = makeProcedural(g,size,sf,0,size,[],saved);
  assert.ok(count(later)>early*1.3);
  g.layers[1].opacity=25;
  const next=checkpoint(g,size,saved);
  assert.deepEqual(makeProcedural(g,size,makeSurfaceBuffers(size),0,size,[],next),makeProcedural(g,size));
  const grow = vm.runInContext("frostGrowth",context);
  const draw = (options,type="glass")=>Buffer.from(grow({...g.layers[0],...options},91,size,null,type,0,size));
  for (const key of ["detail","markSize","markWidth","softness","scale"])
    assert.ok(!draw({[key]:1}).equals(draw({})),key);
  assert.ok(!draw({},"wood").equals(draw({},"stone")));
});

test("water keeps substrate color and produces low roughness and curved drop normals", () => {
  const size = 128;
  for (const type of ["rain","puddle"]) {
    const g = validateGenerator({type:"flat",seed:8241,layers:[{type,coverage:72,opacity:100}]});
    const s = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g,size,s);
    const bare = makeProcedural({...g,layers:[]},size);
    const maps = createMaps({w:size,h:size,geometry:s.height,heightCalibration:s.heightCalibration,
      microGeometry:s.microHeight,roughness:s.roughness,luminance:s.height,wrap:s.wrap,
      alpha:rgba.filter((v,i)=>i%4===3)},mapDefaults);
    let wet=0, tilted=0;
    for (let i=0;i<size*size;i++) {
      if (maps.roughness[i*4]>26) continue;
      wet++;
      assert.ok(rgba[i*4]>=bare[i*4]*0.68-1);
      if (Math.abs(maps.normal[i*4]-128)>5) tilted++;
    }
    assert.ok(wet>32,type);
    if (type==="rain") assert.ok(tilted>12,"droplets must bend reflections");
  }
});

test("running drops respond to flow settings and wrap on both axes",()=>{
  const run=vm.runInContext("runningDrops",context);
  const g=validateGenerator({type:"flat",layers:[{type:"rain",pattern:"runs",angle:280,breakup:55}]});
  const layer=g.layers[0];
  assert.equal(layer.angle,280);
  const render=changes=>{
    const sample=run({...layer,...changes},823,256,(u,v)=>.5+.5*Math.cos(40*Math.PI*u),.01,1);
    const values=[];
    for(let y=0;y<96;y++)for(let x=0;x<96;x++){
      const u=x/96,v=y/96,d=sample(u,v)?.depth??0;
      assert.ok(Number.isFinite(d));
      if(!x || !y)assert.ok(Math.abs(d-(sample(u+1,v+1)?.depth??0))<1e-8);
      values.push(d);
    }
    return values;
  };
  const baseline=render({});
  for(const key of ["runLength","pinning","breakup","markWidth","buildup","angle"])
    assert.notDeepEqual(render({[key]:0}),baseline,key);
  assert.deepEqual(render({runLength:0}),render({runLength:0,angle:30}));
});

test("surface finishes match export bands and cached edits", () => {
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const render = vm.runInContext("makeProcedural", worker);
  const checkpoint = vm.runInContext("layerCheckpoint", context);
  const patterns = vm.runInContext("layerPatterns", context);
  const w = 64, bare = makeProcedural(validateGenerator({type:"brick",seed:8241}),w);
  for (const type of ["frost","soot","patina","mud","lichen","mold","damp","salt","puddle","rain","coats","gilding","pits","sand","snow","oil"]) {
    let prev;
    for (const pattern of Object.keys(patterns(type))) {
      const g = validateGenerator({type:"brick",seed:8241,layers:[{type,pattern,id:1}]});
      const sf = makeSurfaceBuffers(w), band = makeSurfaceBuffers(w,17);
      const rgba = makeProcedural(g,w,sf);
      assert.ok(!Buffer.from(rgba).equals(Buffer.from(bare)),pattern);
      if (prev) assert.ok(!Buffer.from(rgba).equals(Buffer.from(prev)),pattern);
      prev = rgba;
      assert.deepEqual(Buffer.from(render(g,w,band,47,w)),Buffer.from(rgba.slice(47*w*4)));
      assert.deepEqual(band.height,sf.height.slice(47*w));
      assert.deepEqual(band.roughness,sf.roughness.slice(47*w));
      g.layers[0].coverage = 0;
      assert.deepEqual(makeProcedural(g,w),bare);
    }
  }
  const g = validateGenerator({type:"wood",layers:[{type:"cracks"},{type:"puddle",pattern:"flood"},{type:"coats",primer:"#867530"}]});
  assert.equal(g.layers[2].primer,"#867530");
  const saved = checkpoint(g,w);
  makeProcedural(g,w,makeSurfaceBuffers(w),0,w,[],saved);
  g.layers[2].undercoat = "#00ff83";
  const next = checkpoint(g,w,saved);
  const sf = makeSurfaceBuffers(w), cached = makeSurfaceBuffers(w);
  const expected = makeProcedural(g,w,sf);
  assert.deepEqual(makeProcedural(g,w,cached,0,w,[],next),expected);
  assert.deepEqual(makeProcedural(g,w),expected);
  assert.deepEqual(cached.microHeight,sf.microHeight);
  assert.deepEqual(cached.height,sf.height);
});

test("optional layer coverage grows beyond a fan cutout and obeys opacity influence",()=>{
  const size=96,worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const draw=vm.runInContext("makeProcedural",worker);
  const g=validateGenerator({type:"fixture",surfacePattern:"fan",seed:8241,
    layers:[{type:"ivy",scale:6,coverage:75,extendOpacity:true,opacity:60}]});
  g.detail[vm.runInContext('materialDetails.fixture.findIndex(d=>d[7]==="fanParts")',context)]=1;
  const sf=makeSurfaceBuffers(size), bare=makeProcedural({...g,layers:[]},size);
  const extended=makeProcedural(g,size,sf);
  assert.deepEqual(Array.from(draw(g,size,makeSurfaceBuffers(size))),Array.from(extended));
  const ivy=g.layers[0];
  const drawLayer=changes=>makeProcedural({...g,layers:[{...ivy,...changes}]},size);
  const clipped=drawLayer({extendOpacity:false}),excluded=drawLayer({excludedMaps:["opacity"]});
  const partial=drawLayer({mapStrength:{opacity:50}});
  let outside=0;
  for(let i=3;i<bare.length;i+=4){
    assert.equal(clipped[i],bare[i]);
    assert.equal(excluded[i],bare[i]);
    assert.ok(Math.abs(partial[i]-(extended[i]+bare[i])/2)<=1);
    if(bare[i]===0 && extended[i]>0){
      outside++;
      assert.ok(extended[i]<=153);
      if(extended[i]>6)assert.ok(sf.materialId[i>>2]>=16);
    }
  }
  assert.ok(outside>100);
  assert.equal(validateGenerator(g).layers[0].extendOpacity,true);
  const checkpoint=vm.runInContext("layerCheckpoint",context);
  const stack=validateGenerator({...g,layers:[{type:"moss",extendOpacity:true},{type:"dust"}]});
  const first=checkpoint(stack,size);
  makeProcedural(stack,size,makeSurfaceBuffers(size),0,size,[],first);
  stack.layers[1].opacity=5;
  const next=checkpoint(stack,size,first);
  assert.deepEqual(makeProcedural(stack,size,makeSurfaceBuffers(size),0,size,[],next),
    makeProcedural(stack,size,makeSurfaceBuffers(size)));
});

test("outside reach bounds every extendable layer against the base cutout",()=>{
  const size=48,base={type:"fixture",surfacePattern:"fan",seed:8241};
  const bare=makeProcedural(validateGenerator(base),size);
  const types=vm.runInContext('Object.keys(layerDefaults).filter(t=>layerDefaults[t].extendOpacity===false)',context);
  const solid=[];
  for(let i=0;i<size*size;i++)if(bare[4*i+3]>24)solid.push([i%size,Math.floor(i/size)]);
  const near=Array.from({length:size*size},(_,i)=>solid.some(([x,y])=>
    (x-i%size)**2+(y-Math.floor(i/size))**2<=(size*.08)**2));
  for(const type of types){
    const g=validateGenerator({...base,layers:[{type,extendOpacity:true,coverage:90,outsideReach:8}]});
    assert.equal(g.layers[0].outsideReach,8,type);
    const pixels=makeProcedural(g,size,makeSurfaceBuffers(size));
    let added=0;
    for(let i=0;i<near.length;i++){
      if(bare[i*4+3] || !pixels[i*4+3])continue;
      assert.ok(near[i],type+" exceeded reach");
      added++;
    }
    if(type==="paint" || type==="moss") assert.ok(added>0,type);
  }
});

test("ivy reach follows blade silhouettes, including gaps and cached reach edits",()=>{
  const size=96,checkpoint=vm.runInContext("layerCheckpoint",context);
  const g=validateGenerator({type:"fixture",surfacePattern:"fan",seed:8241,detail:[75,100,85,38,42,55,50],
    layers:[{type:"ivy",extendOpacity:true,coverage:60,buildup:0}]});
  g.detail[vm.runInContext('materialDetails.fixture.findIndex(d=>d[7]==="fanParts")',context)]=1;
  const bare=makeProcedural({...g,layers:[]},size);
  const solid=[];
  for(let i=0;i<size*size;i++)if(bare[4*i+3]>24)solid.push([i%size,Math.floor(i/size)]);
  assert.equal(g.layers[0].outsideReach,4);
  let cache;
  for(const reach of [4,0,10,100]){
    g.layers[0].outsideReach=reach;
    cache=checkpoint(g,size,cache);
    const rgba=makeProcedural(g,size,makeSurfaceBuffers(size),0,size,[],cache);
    assert.deepEqual(rgba,makeProcedural(g,size,makeSurfaceBuffers(size)));
    let outside=0,far=0;
    for(let i=0;i<size*size;i++){
      if(bare[4*i+3] || !rgba[4*i+3])continue;
      outside++;
      const x=i%size,y=Math.floor(i/size);
      if(!solid.some(([a,b])=>(x-a)**2+(y-b)**2<=(size*reach/100)**2))far++;
    }
    assert.equal(far,0);
    assert.equal(outside>0,reach>0);
  }
});

test("ivy follows the substrate and matches worker bands and cached edits", () => {
  const worker = vm.createContext({self:{}});
  vm.runInContext(generatorSource(), worker);
  const render = vm.runInContext("makeProcedural", worker);
  const checkpoint = vm.runInContext("layerCheckpoint", context);
  const w = 80, g = validateGenerator({type:"brick", seed:8241, layers:[{type:"ivy", id:1}]});
  const l = g.layers[0];
  assert.equal(l.pattern, "climb");
  let prev;
  for (const pattern of ["climb", "trail", "spread"]) {
    l.pattern = pattern;
    const sf = makeSurfaceBuffers(w);
    const rgba = makeProcedural(g, w, sf);
    const band = makeSurfaceBuffers(w, 33);
    assert.deepEqual(Array.from(render(g, w, band, 47, w)), Array.from(rgba.slice(47*w*4)));
    assert.deepEqual(band.height, sf.height.slice(47*w));
    assert.deepEqual(band.roughness, sf.roughness.slice(47*w));
    assert.notDeepEqual(prev, rgba);
    prev = rgba;
  }
  l.buildup = 0;
  const saved = checkpoint(g, w);
  assert.notDeepEqual(prev, makeProcedural(g,w,makeSurfaceBuffers(w),0,w,[],saved));
  l.color = "#628033";
  const next = checkpoint(g,w,saved);
  assert.deepEqual(makeProcedural(g,w,makeSurfaceBuffers(w),0,w,[],next),makeProcedural(g,w,makeSurfaceBuffers(w)));
  assert.equal(saved.ivy.ink, next.ivy.ink);
  l.coverage = 0;
  assert.deepEqual(makeProcedural(g,w),makeProcedural({...g,layers:[]},w));
});

test("weathering respects layer relief, coverage, crevices and partial worker rows", () => {
  const w = 64;
  for (const type of ["moss", "rust", "peel", "dust", "stains"]) {
    const render = (options, start = 0) => {
      const g = validateGenerator({type: type === "rust" ? "metal" : "brick", seed: 8241,
        layers: [{type, id: 1, opacity: 100, ...options}]});
      const sf = makeSurfaceBuffers(w, w - start);
      const color = makeProcedural(g, w, sf, start, w);
      return { sf, color };
    };
    const full = render({}), flat = render({relief: 0}), bare = render({enabled: false});
    assert.deepEqual(full.color, flat.color);
    assert.deepEqual(flat.sf.height, bare.sf.height);
    assert.deepEqual(render({coverage: 0}).color, bare.color);
    assert.notDeepEqual(full.color, render({buildup: 0}).color);
    assert.notDeepEqual(full.sf.roughness, bare.sf.roughness);
    if (type !== "stains") assert.notDeepEqual(full.sf.height, flat.sf.height);
    if (type === "rust") assert.ok(full.sf.metallic.some((v, i) => v < bare.sf.metallic[i]));
    const marks = render({pattern: "marks"}), half = render({pattern: "marks"}, w / 2);
    assert.deepEqual(half.color, marks.color.slice(w * w * 2));
    assert.deepEqual(half.sf.height, marks.sf.height.slice(w * w / 2));
  }
});

test("layer gallery previews reuse the current painted stack and frame the changed area", () => {
  const w=96;
  let result;
  const worker=vm.createContext({self:{postMessage(data){ result=data; }}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("layerDetailPreview",worker);
  const checkpoint=vm.runInContext("layerCheckpoint",worker);
  for (const type of ["brick","metal"]) {
    for (const effect of ["edge","pits","cracks","scratches"]) {
      const g=validateGenerator({type,seed:8241,layers:[
        {type:"paint",pattern:"stripes",angle:45,maskSeed:3},
        {type:effect,maskSeed:23,placement:"patch",positionX:77,positionY:22,patchSize:33}
      ]});
      result=null;
      worker.self.onmessage({data:{g,W:w,start:0,end:w,incremental:true,layerPreview:true}});
      assert.ok(result?.rgba,result?.error);
      const sf=makeSurfaceBuffers(w), cp=checkpoint(g,w);
      const original=makeProcedural(g,w,sf,0,w,[],cp);
      const fresh=render(original,sf,cp,w,effect);
      assert.deepEqual(Buffer.from(result.rgba),Buffer.from(fresh.rgba));
      assert.equal(result.left,fresh.left);
      assert.equal(result.top,fresh.top);
      assert.equal(result.side,w/2,effect);
      assert.ok(result.left>=w/4 && result.top<=w/4,effect);
    }
  }
});

test("incremental layer edits match fresh rendering after mask, order, visibility and base changes", () => {
  const { layerDefaults, layerCheckpoint } = vm.runInContext("({layerDefaults, layerCheckpoint})", context);
  const g = validateGenerator({ type: "door", seed: 543 });
  g.layers = ["dust", "rust", "scratches"].map((type, i) => ({
    ...layerDefaults[type], id: i + 1, type, enabled: true, coverage: 67, softness: 44,
    pattern: type === "scratches" ? "directional" : "classic",
  }));
  let checkpoint;
  function compare(start, reused = true) {
    const size = 32;
    checkpoint = layerCheckpoint(g, size, checkpoint);
    assert.equal(checkpoint.start, start);
    assert.equal(!!checkpoint.input, reused);
    const actual = makeSurfaceBuffers(size), expected = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, actual, 0, size, [], checkpoint);
    assert.deepEqual(rgba, makeProcedural(g, size, expected));
    assert.deepEqual(actual, expected);
    // Simulate postMessage transferring all output buffers away from the worker.
    structuredClone(actual, { transfer: Object.values(actual).filter(ArrayBuffer.isView).map((v) => v.buffer) });
  }
  compare(0, false);
  g.layers[2].opacity = 12;
  compare(2);
  g.layers[1].maskMode = "cavity";
  compare(0);
  g.layers[1].maskInvert = true;
  compare(1);
  g.layers[1].enabled = false;
  compare(1);
  g.layers.reverse();
  compare(0);
  g.layers.splice(1, 1);
  compare(0);
  g.layers.push({ ...layerDefaults.edge, type: "edge", id: 8, enabled: true });
  compare(1);
  g.layers[2].scale = 19;
  compare(2);
  g.seed++;
  compare(0, false);
  g.layers[2].color = "#fdfaf0";
  compare(2);
});


test("weather decals keep seeded coverage and surface properties at preview and export scales", () => {
  const render = (surfacePattern, size, seed = 8241) => {
    const g = validateGenerator({ ...materials.decal, type: "decal", surfacePattern, surfaceCutout: true, seed });
    const s = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, s);
    const alpha = rgba.filter((_, i) => i % 4 === 3);
    const coverage = alpha.reduce((sum, a) => sum + a, 0) / (255 * alpha.length);
    assert.ok(coverage > 0 && coverage < 1, surfacePattern);
    assert.ok(s.height.every(Number.isFinite) && s.roughness.every(Number.isFinite));
    return { alpha, coverage, roughness: s.roughness };
  };
  for (const pattern of ["oil", "scorch", "rustLeaks", "impact", "paintChips"]) {
    const a = render(pattern, 64);
    assert.deepEqual(a.alpha, render(pattern, 64).alpha);
    assert.notDeepEqual(a.alpha, render(pattern, 64, 9876).alpha);
    assert.ok(Math.abs(a.coverage - render(pattern, 192).coverage) < 0.025, pattern);
  }
  const core = pattern => {
    const { alpha, roughness } = render(pattern, 64);
    const pixels = roughness.filter((_, i) => alpha[i] > 100);
    return pixels.reduce((sum, r) => sum + r, 0) / pixels.length;
  };
  assert.ok(core("oil") < core("scorch"));
});

test("frameless glass keeps custom colors, repeated leadwork and backlighting independent", () => {
  const recipe = validateGenerator({ ...materials.glass, type: "glass", surfacePattern: "stained",
    stainPattern: "rose", roseMotif: "lace", stainPalette: "personal", seed: 8241,
    stainColors: ["#853542", "#9c2235", "#ff8833", "#e52330", "#ae4110"] });
  recipe.detail[15] = 2;
  recipe.detail[20] = 260;
  recipe.detail[25] = 11;
  const render = (changes = {}) => {
    const g = validateGenerator({ ...recipe, ...changes });
    const surface = makeSurfaceBuffers(96);
    const rgba = makeProcedural(g, 96, surface);
    assert.ok(surface.height.every(Number.isFinite));
    return { surface, rgba };
  };
  const dark = render();
  const lit = render({ windowLight: "on" });
  assert.equal(lit.surface.emissionGain, 2.6);
  assert.ok(!dark.surface.emission.some(Boolean));
  assert.ok(lit.surface.emission.some(Boolean));
  assert.ok(lit.surface.emission.includes(0));
  assert.deepEqual(lit.surface.height, dark.surface.height);
  const changed = render({ stainPalette: "forest" });
  assert.notDeepEqual(dark.rgba, changed.rgba);
  assert.deepEqual(dark.surface.height, changed.surface.height);
  assert.notDeepEqual(dark.surface.height, render({ roseMotif: "star" }).surface.height);
  assert.notDeepEqual(dark.surface.height, render({ stainPattern: "dawn" }).surface.height);
  const old = validateGenerator({ type: "glass", surfacePattern: "stained" });
  assert.equal(old.stainPattern, "auto");
});

test("stained door glass follows the opening and preserves the surrounding leaf", () => {
  const recipe = validateGenerator({ ...materials.door, type: "door", surfacePattern: "flush",
    doorGlass: "stained", doorPane: "full", stainPattern: "rose", seed: 8241 });
  recipe.detail[28] = 240;
  recipe.detail[33] = 11;
  function render(changes) {
    const g = validateGenerator({ ...recipe, ...changes });
    const surface = makeSurfaceBuffers(96);
    const rgba = makeProcedural(g, 96, surface);
    assert.ok(surface.height.every(Number.isFinite));
    return { surface, rgba };
  }
  for (const doorGlazingShape of ["round", "pointed", "circle", "diamond", "flat"]) {
    const lit = render({ doorGlazingShape, windowLight: "on" });
    const dark = render({ doorGlazingShape, stainPalette: "forest" });
    assert.equal(lit.surface.emissionGain, 2.4);
    assert.deepEqual(lit.surface.height, dark.surface.height);
    assert.ok(!dark.surface.emission.some(Boolean));
    assert.ok(lit.surface.emission.some(Boolean));
    assert.notDeepEqual(lit.rgba, dark.rgba);
    assert.deepEqual(lit.rgba.slice(0, 96*4*8), dark.rgba.slice(0, 96*4*8));
  }
  const narrow = render({ doorPane: "narrow", windowLight: "center" });
  assert.ok(narrow.surface.emission.some(Boolean));
  for (const surfacePattern of ["shoji", "koshi", "shutter"])
    assert.ok(!render({ surfacePattern, windowLight: "on" }).surface.emission.some(Boolean));
});

test("Gothic glazing and its dividers move together as inset increases", () => {
  const g = validateGenerator({type: "window", surfacePattern: "gothic", windowGlass: "stained",
    stainPattern: "rose", wallMaterial: "brick", cols: 1, rows: 1});
  const render = inset => {
    g.detail[1] = inset;
    const s = makeSurfaceBuffers(128);
    makeProcedural(g, 128, s);
    return s.height.map(h => (h - 0.5) * s.heightCalibration.range);
  };
  const normal = render(62), deep = render(100);
  assert.ok(Math.min(...normal) > -0.023 && Math.min(...normal) < -0.019);
  assert.ok(Math.min(...deep) > -0.049 && Math.min(...deep) < -0.044);
  let glass = 0, bars = 0;
  for (let y = 75; y < 96; y++) for (let x = 47; x < 81; x++) {
    const i = y * 128 + x;
    assert.ok(Math.abs(deep[i] - normal[i] + 0.0258552) < 0.0001);
    if (normal[i] < -0.019) glass++;
    if (normal[i] > -0.010) bars++;
  }
  assert.ok(glass > 50 && bars > 5);
});

test("stained mottling changes color without adding bumps to glass, windows or doors", () => {
  for (const [type, index, settings] of [
    ["glass", 17, {surfacePattern: "stained"}],
    ["window", 17, {surfacePattern: "gothic", windowGlass: "stained"}],
    ["door", 25, {surfacePattern: "flush", doorGlass: "stained", doorPane: "full"}],
  ]) {
    const g = validateGenerator({type, ...settings, stainPattern: "rose"});
    const render = (amount) => {
      g.detail[index] = amount;
      const s = makeSurfaceBuffers(96);
      return {s, rgba: makeProcedural(g, 96, s)};
    };
    const plain = render(0), mottled = render(100);
    assert.notDeepEqual(plain.rgba, mottled.rgba, type);
    for (const key of ["height", "microHeight", "paneTiltX", "paneTiltY"])
      assert.deepEqual(plain.s[key], mottled.s[key], type + " " + key);
  }
  const relief = vm.runInContext("glazingRelief", context);
  for (const kind of ["stained", "stainedLit"]) {
    const h = relief(kind, 0.36, 0.72, 0, 0);
    assert.equal(h, relief(kind, 0.36, 0.72, 1, 1));
    assert.ok(Math.abs(h - relief(kind, 1.36, 1.72, 0, 0)) < 1e-10);
  }
});

test("pane tilt varies stained normals independently of relief, finish and lighting", () => {
  for (const [type, index, recipe] of [
    ["glass", 29, {surfacePattern: "stained"}],
    ["window", 30, {surfacePattern: "classic", windowGlass: "stained"}],
    ["door", 37, {surfacePattern: "flush", doorGlass: "stained", doorPane: "full"}],
  ]) {
    const g = validateGenerator({type, ...recipe, stainPattern: "plain", windowLight: "on"});
    const size = 96;
    const render = () => {
      const s = makeSurfaceBuffers(size);
      const rgba = makeProcedural(g, size, s);
      const source = { ...s, geometry: s.height, microGeometry: s.microHeight, w:size, h:size,
        alpha: rgba.filter((_, i) => i % 4 === 3), wrap: false };
      return {s, rgba, maps:createMaps(source, mapDefaults)};
    };
    const tilted = render();
    const {paneTiltX:x, paneTiltY:y} = tilted.s;
    assert.ok(new Set(x).size > 3 && new Set(y).size > 3, type);
    if (type === "glass") {
      assert.ok(x[2*size+2] || y[2*size+2]);
      for (const axis of [x,y]) assert.equal(axis[2*size+2], axis[6*size+6]);
    }
    const band = makeSurfaceBuffers(size, 48);
    makeProcedural(g, size, band, 48, 96);
    assert.deepEqual(band.paneTiltX, x.slice(48*size));
    assert.deepEqual(band.paneTiltY, y.slice(48*size));
    g.detail[index] = 0;
    const flat = render();
    assert.equal(flat.s.paneTiltX, undefined);
    assert.deepEqual(tilted.rgba, flat.rgba);
    for (const key of ["height","roughness","emission","metallic"]) assert.deepEqual(tilted.s[key], flat.s[key]);
    assert.notDeepEqual(tilted.maps.normal, flat.maps.normal);
    for(let i=0;i<x.length;i++) {
      if (!x[i] && !y[i]) assert.equal(tilted.maps.normal[4*i], flat.maps.normal[4*i]);
    }
  }
});

test("lace crossings keep the same glass on both sides of each join", () => {
  const { glassLace, stainedRose } = vm.runInContext("({glassLace,stainedRose})", context);
  for (let count = 4; count <= 12; count++) {
    const c = { density: 0.3, petals: count, roseMotif: "lace", head: "flat", medallionScale: 0.62 };
    const sample = (r, phase) => glassLace(c, r, phase, count, 1, 0);
    const cells = new Set();
    for (let k = 0; k < count; k++) {
      const top = sample(0.535, k + 0.5);
      cells.add(top[2]);
      for (const t of [-0.19, 0, 0.25, 0.5, 0.75, 1, 1.19]) {
        const r = 0.535 - (0.196 - 0.002 * count) * Math.cos(Math.PI * t);
        const piece = sample(r, k + t - count);
        assert.ok(piece[0] > 0.01, "crossing cut through ribbon");
        assert.deepEqual(piece.slice(1), top.slice(1));
      }
      assert.equal(sample(0.22, k + 0.5)[0], 0);
      assert.equal(sample(0.91, k + 0.5)[0], 0);
    }
    assert.equal(cells.size, count);
    if (count % 2) {
      const petal = y => stainedRose(c, -0.8, y, 1, 1, 0.2, 0, false, false, 0.001, 1, 0);
      assert.deepEqual(petal(-0.0001).slice(1), petal(0.0001).slice(1));
    }
  }
});

test("fixture power scales only the chosen lamp and tube, preserving the housing", () => {
  for (const type of ["fixture","ceiling"]) {
    const g = validateGenerator({type, surfacePattern:type==="fixture"?"fluorescent":"classic",
      cols:1, rows:2, ceilingLight:"fluorescent", ceilingPlan:"1".padEnd(16,"0")+"1".padEnd(240,"0"), layers:[]});
    const size=128;
    const render = levels => {
      const surface=makeSurfaceBuffers(size);
      makeProcedural(validateGenerator({...g, lightLevels:levels}),size,surface);
      return surface;
    };
    const normal=render({}), dim=render({0:[100,0,25,100]});
    assert.deepEqual(normal.height,dim.height);
    const peaks=[0,0,0];
    for (let i=0; i<size*size; i++) {
      const x=i%size,y=Math.floor(i/size);
      if (type==="ceiling" && y>=64) {
        assert.equal(dim.emission[i],normal.emission[i]);
        continue;
      }
      const lane = type==="fixture" ? x : y*2;
      const j = lane<48 ? 0 : lane<80 ? 1 : 2;
      if(Math.abs(lane-[32,64,96][j])<9) peaks[j]=Math.max(peaks[j],dim.emission[i]);
    }
    assert.equal(peaks[0],0);
    assert.ok(peaks[2]>100 && Math.abs(peaks[1]/peaks[2]-.25)<.03, String(peaks));
  }
});

test("fan height exports include bounded guard relief and match the mesh", () => {
  const size = 128;
  for (const type of ["ceiling", "fixture"]) {
    const g = validateGenerator({type, surfacePattern:type === "fixture" ? "fan" : "classic",
      ceilingVent:"fan", ceilingLight:"none", ceilingPlan:"2".padEnd(256,"0"), cols:1, rows:1, layers:[]});
    const offset = type === "fixture" ? 7 : 12;
    function render(depth, rings) {
      g.detail[offset + 14] = depth;
      g.detail[offset + 8] = rings;
      const s = makeSurfaceBuffers(size);
      const rgba = makeProcedural(g, size, s);
      const m = createMaps({w:size, h:size, geometry:s.height, heightCalibration:s.heightCalibration,
        microGeometry:s.microHeight, roughness:s.roughness, luminance:s.height, wrap:s.wrap,
        alpha:rgba.filter((v,i)=>i%4===3)}, mapDefaults);
      assert.deepEqual(m.heightField, m.displacement);
      assert.ok(m.heightField.every((v,i)=>Math.round(v*255) === m.height[i*4]));
      return m;
    }
    const shallow = render(0,3), deep = render(100,3), dense = render(100,14);
    assert.ok(deep.heightField.some((v,i)=>shallow.heightField[i]-v > .03));
    const wireChanges=deep.heightField.map((v,i)=>Math.abs(v-dense.heightField[i]));
    assert.ok(wireChanges.some(v=>v>.0005));
    assert.ok(wireChanges.every(v=>v<.025));
    assert.notDeepEqual(deep.height,dense.height);
    assert.notDeepEqual(deep.normal,dense.normal);
  }
});

test("office LED fills a rectangular bay, preserves rails and respects individual power", () => {
  const size = 192;
  const g = validateGenerator({type:"ceiling", surfacePattern:"suspended", ceilingLight:"ledTile",
    cols:2, rows:3, ceilingPlan:"11".padEnd(256,"0"), lightLevels:{1:[0]}, layers:[]});
  assert.equal(g.ceilingLight,"ledTile");
  const render = () => {
    const surface=makeSurfaceBuffers(size);
    makeProcedural(g,size,surface);
    return surface;
  };
  const a=render();
  const at=(x,y)=>a.emission[y*size+x];
  for(const [x,y] of [[4,4],[91,59],[48,32]]) assert.ok(at(x,y)>120);
  for(const [x,y] of [[0,32],[95,32],[48,63],[144,32],[48,96]]) assert.equal(at(x,y),0);
  g.detail[10] = 0;
  const b=render();
  assert.deepEqual(a.emission,b.emission);
  assert.deepEqual(a.height,b.height);
  g.lightLevels={};
  const c=render();
  assert.ok(c.emission[32*size+144]>120);
  assert.deepEqual(a.height,c.height);
});

test("full tile lights and vents replace the field, preserve the rail and ignore inset sizes", () => {
  const size = 128;
  for (const ceilingVent of ["grilleTile","diffuserTile","fanTile","roundVentTile"]) {
    const g = validateGenerator({type:"ceiling",surfacePattern:"perforated",cols:2,rows:3,
      ceilingLight:"fluorescentTile",ceilingVent,ceilingPlan:"12".padEnd(256,"0"),layers:[]});
    assert.equal(g.ceilingVent,ceilingVent);
    assert.equal(g.ceilingLight,"fluorescentTile");
    const draw=()=>{
      const s=makeSurfaceBuffers(size);
      makeProcedural(g,size,s);
      return s;
    };
    const a=draw();
    g.detail[10]=g.detail[11]=0;
    const b=draw();
    assert.deepEqual(a.height,b.height);
    assert.deepEqual(a.emission,b.emission);
    assert.ok(a.emission.some(Boolean));
    g.lightLevels={0:[0]};
    assert.ok(!draw().emission.some(Boolean));
    g.ceilingPlan="0".repeat(256);
    const empty=draw();
    for (const x of [0,63,64,127]) assert.equal(a.height[10*size+x],empty.height[10*size+x]);
    for (const x of [3,67]) assert.notEqual(a.height[10*size+x],empty.height[10*size+x]);
  }
});

test("fan housings keep the grille and optional stationary hub without rotor pixels",()=>{
  const ui=vm.createContext({materialDetails:vm.runInContext("materialDetails",context)});
  vm.runInContext(read("src/preview/motion.js"),ui);
  for(const type of ["fixture","ceiling"]){
    const g=validateGenerator({type,surfacePattern:type==="fixture"?"fan":"suspended",
      ceilingLight:"none",ceilingVent:"fanTile",ceilingPlan:"2".padEnd(256,"0"),cols:1,rows:1,layers:[]});
    const parts=ui.materialDetails[type].findIndex(d=>d[7]==="fanParts");
    const start=type==="fixture"?7:12;
    function draw(mode,previewCycle=0){
      g.detail[parts]=mode;
      const maps=makeSurfaceBuffers(96);
      const rgba=makeProcedural({...g,previewCycle},96,maps);
      return {rgba,maps};
    }
    const shell=draw(3);
    assert.equal(ui.motionKind(g),"");
    g.detail[start]=3;
    const moved=draw(3,.35);
    assert.deepEqual(shell.rgba,moved.rgba);
    for(const key of ["height","roughness","metallic","microHeight","contactShadow"])
      assert.deepEqual(shell.maps[key],moved.maps[key]);
    g.detail[start+7]=0;
    const rim=draw(3),fixed=draw(4);
    assert.notDeepEqual(rim.rgba,shell.rgba);
    assert.notDeepEqual(rim.rgba,fixed.rgba);
    if(type==="fixture"){
      const alpha=(frame,x)=>frame.rgba[(48*96+x)*4+3];
      assert.equal(alpha(rim,48),0);
      assert.equal(alpha(fixed,48),255);
      assert.equal(alpha(fixed,69),0);
      assert.ok(rim.rgba.some((v,i)=>i%4===3 && v===255));
    }
    g.detail[parts]=1;
    assert.equal(ui.motionKind(g),"fan");
  }
});

test("detached fan blades animate over transparent gaps or the original ceiling", () => {
  const controls = vm.runInContext("fixtureDetails", context);
  for (const type of ["fixture", "fan", "fanTile"]) {
    const standalone = type === "fixture";
    const g = validateGenerator({type: standalone ? "fixture" : "ceiling", surfacePattern: standalone ? "fan" : "suspended",
      ceilingLight:"none", ceilingVent:type, ceilingPlan:"2".padEnd(256,"0"), cols:1, rows:1, layers:[]});
    const start = g.detail.length - controls.length;
    const parts = start + controls.findIndex(d => d[7] === "fanParts");
    assert.equal(g.detail[parts], 0);
    function render(mode, previewCycle = 0) {
      g.detail[parts] = mode;
      const s = makeSurfaceBuffers(96);
      const rgba = makeProcedural({...g, previewCycle}, 96, s);
      return {s, rgba};
    }
    const center = 48 * 96 + 48;
    const withHub = render(1), blades = render(2), rotated = render(2, .4);
    assert.notDeepEqual(blades.rgba, rotated.rgba);
    assert.notDeepEqual(blades.s.height, rotated.s.height);
    assert.ok(withHub.s.height[center] > blades.s.height[center]);
    g.detail[start + 7] = 0;
    g.detail[start + 12] = 0;
    assert.deepEqual(render(2).rgba, blades.rgba);
    if (standalone) {
      assert.equal(withHub.rgba[center * 4 + 3], 255);
      assert.equal(blades.rgba[center * 4 + 3], 0);
      assert.notDeepEqual(blades.rgba.filter((_,i)=>i%4===3), rotated.rgba.filter((_,i)=>i%4===3));
    } else {
      const bare = makeSurfaceBuffers(96);
      const pixels = makeProcedural({...g, ceilingVent:"none", ceilingPlan:"0".repeat(256)}, 96, bare);
      assert.deepEqual(blades.rgba.slice(center*4,center*4+4), pixels.slice(center*4,center*4+4));
      for (const map of ["height","metallic","roughness","contactShadow","thickness"])
        assert.equal(blades.s[map][center], bare[map]?.[center] ?? 0, type + " " + map);
    }
  }
});

test("fan blades affect the finish and cavity maps on every mounting", () => {
  for (const type of ["fixture","fan","fanTile"]) {
    const standalone=type==="fixture";
    const g=validateGenerator({type:standalone?"fixture":"ceiling",surfacePattern:standalone?"fan":"suspended",
      ceilingLight:"none",ceilingVent:type,ceilingPlan:"2".padEnd(256,"0"),cols:1,rows:1,layers:[]});
    function draw(count){
      g.detail[standalone?7:12]=count;
      const s=makeSurfaceBuffers(96);
      makeProcedural(g,96,s);
      return s;
    }
    const a=draw(3), b=draw(9);
    for(const name of ["roughness","metallic","contactShadow","thickness"]){
      assert.notDeepEqual(a[name],b[name],type+" "+name);
      assert.equal(a[name][48*96+48],b[name][48*96+48]);
    }
  }
});

test("mechanical modules retain relief, material separation and selective openings", () => {
  const patterns = vm.runInContext("surfacePatterns.mechanical", context);
  const sampler = vm.runInContext("makeMechanicalSampler", context);
  for (const surfacePattern of Object.keys(patterns)) {
    const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern,
      surfaceCutout: true, cols: 2, rows: 2, seed: 8241, layers: [] });
    // Resolve the 12-unit PCB margin even at two repetitions.
    const size = surfacePattern.startsWith("pcb") ? 192 : 96;
    const surface = makeSurfaceBuffers(size);
    const rgba = makeProcedural(g, size, surface);
    for (const key of ["height", "roughness", "metallic"]) {
      const data = surface[key];
      assert.ok(data.every(Number.isFinite) && Math.max(...data)-Math.min(...data) > .04,
        surfacePattern + " " + key);
    }
    assert.equal(rgba.some((v,i) => i%4===3 && v<50),
      ["honeycomb", "classic", "turbine"].includes(surfacePattern) || surfacePattern.startsWith("pcb"), surfacePattern);
    assert.deepEqual(makeProcedural(g, size, null, 31, 53), rgba.slice(31*size*4, 53*size*4));
    const sample = sampler(g, 512, [100,100,100], [150,120,90], [20,20,20], g.detail);
    for (const u of [.125, .375, .6875]) {
      assert.deepEqual(sample(u,.375,0,0,.4), sample(u+1,-.625,0,0,.4));
    }
  }
});

test("PCB outlines cut the laminate and mounting holes at every resolution",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  const g=validateGenerator({type:"mechanical",surfacePattern:"pcbCustom",surfaceCutout:true,cols:1,rows:1});
  g.detail[2]=50;
  g.detail[18]=50;
  for(const [profile,x,y] of [[1,40,40],[2,26,26],[3,30,30],[4,50,490],[5,120,950],[6,37,490]]) {
    g.detail[17]=profile;
    for(const size of [512,2048]) {
      const sample=make(g,size,[30,60,55],[176,142,52],[13,17,17],g.detail);
      assert.equal(sample(x/1000,y/1000,0,0,0).alpha,0);
      assert.equal(sample(.5,.5,0,0,0).alpha,1);
      g.surfaceCutout=false;
      assert.equal(sample(x/1000,y/1000,0,0,0).alpha,1);
      g.surfaceCutout=true;
    }
  }
});

test("copper leaves the actual chip pads when pin count and size change",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  for(const [count,width] of [[8,12],[21,48],[32,87]]) {
    const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
      panelPlan:[["chip",0,0,100,100,{count,width}]]});
    g.detail[12]=0;
    const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
    const size=920*(.54+width*.0039);
    for (let i=0;i<count;i++) for(const side of [-1,1]) for(const vertical of [false,true]) {
      const d=((i+.5)/count-.5)*.89*size;
      const read=offset=>{
        const pos=side*(size/2+offset);
        return sample(.5+(vertical?d:pos)/1000,.5+(vertical?pos:d)/1000,0,0,0);
      };
      assert.ok(read(8).metallic>.7);
      assert.ok(read(18).rgb[1]>65,"expected copper at the foot of each lead");
    }
  }
});

test("PCB lid etching stays flush and socket hardware adds relief at 2K",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
    panelPlan:[["socket",0,0,100,100,{width:46}]]});
  const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
  const read=(x,y)=>sample(x/2048,y/2048,0,0,0);
  const d=2048*.92*(.54+.0039*46);
  const lid=read(1024,1024);
  let dark=0,light=0;
  for(let i=0;i<140;i++) for(let j=0;j<62;j++) {
    const pixel=read(Math.round(1024-.155*d)+i,Math.round(1024-.121*d)+j);
    assert.equal(pixel.h,lid.h);
    assert.equal(pixel.metallic,lid.metallic);
    if(pixel.rgb[0]<120) dark++;
    if(pixel.rgb[0]>160) light++;
  }
  assert.ok(dark>50 && light>50);
  const rod=read(1024+Math.round(d*.489),1024);
  assert.ok(rod.h>lid.h && rod.metallic>.7);
});

test("custom PCB links survive project validation, scale with URL length and render in workers",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"pcbDisc",cols:1,rows:1});
  g.detail[19]=4;
  const saved=qrLink=>validateGenerator(JSON.parse(JSON.stringify({...g,qrLink})));
  const project=saved("https://example.org/portfolio?project=42#film");
  assert.equal(project.qrLink,"https://example.org/portfolio?project=42#film");
  assert.equal(project.detail[19],4);
  const off=makeProcedural({...g,detail:[...g.detail.slice(0,19),3]},128);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  for(const board of [project,saved("http://example.org/"+"a".repeat(237))]) {
    const pixels=makeProcedural(board,128);
    assert.ok(pixels.some((v,i)=>v!==off[i]));
    assert.deepEqual(Buffer.from(render(board,128)),Buffer.from(pixels));
  }
  for(const invalid of ["", "javascript:alert(1)", "https://", "https://a:b@example.org", "https://example.org/"+"x".repeat(237)])
    assert.equal(saved(invalid).qrLink,undefined);
  assert.deepEqual(makeProcedural(saved("invalid"),128),off);
});

test("PCB product labels change ink without changing relief and can be removed",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"pcbRadio",cols:1,rows:1});
  const pixels=[0,1,2,3].map(choice=>{
    g.detail[19]=choice;
    const saved=validateGenerator(JSON.parse(JSON.stringify(g)));
    assert.equal(saved.detail[19],choice);
    const maps=makeSurfaceBuffers(160);
    const image=makeProcedural(saved,160,maps);
    return {image,height:maps.height};
  });
  for(const {height} of pixels) assert.deepEqual(height,pixels[3].height);
  assert.equal(new Set(pixels.map(({image})=>Buffer.from(image).toString("base64"))).size,4);
});

test("board layouts share one surface, validate regions and render consistently in workers",()=>{
  const {boardLayouts,boardParts,validPanelPlan}=vm.runInContext("({boardLayouts,boardParts,validPanelPlan})",context);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const results=new Set();
  for(const [surfacePattern,plan] of Object.entries(boardLayouts)) {
    assert.ok(validPanelPlan(plan,boardParts),surfacePattern);
    const g=validateGenerator({type:"mechanical",surfacePattern,cols:1,rows:1});
    const result=Buffer.from(makeProcedural(g,96));
    results.add(result.toString("base64"));
    assert.deepEqual(Buffer.from(render(g,96)),result);
  }
  assert.equal(results.size,Object.keys(boardLayouts).length);
  const raw={type:"mechanical",surfacePattern:"pcbCustom",cols:1,rows:1,
    panelPlan:[["header",0,0,100,50,{count:15,turn:true}],["sensor",0,50,100,50]]};
  const g=validateGenerator(JSON.parse(JSON.stringify(raw)));
  assert.equal(g.panelPlan[0][5].turn,true);
  assert.equal(g.panelPlan[0][5].count,15);
  assert.ok(!validateGenerator({...raw,surfacePattern:"console"}).panelPlan);
  assert.ok(!validateGenerator({...raw,panelPlan:[["gauge",0,0,100,100]]}).panelPlan);
  const a=makeProcedural(g,128);
  g.panelPlan[0][5].turn=false;
  const makeB=makeProcedural(g,128);
  assert.ok(a.some((v,i)=>v!==makeB[i]));
});

test("mechanical indicator power affects emission independently of relief", () => {
  for (const surfacePattern of ["electronic", "breaker", "machinery", "console", "driveBay", "powerRack"]) {
    const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern,
      cols: 2, rows: 2, seed: 8241, layers: [] });
    const lit = makeSurfaceBuffers(128), dark = makeSurfaceBuffers(128);
    g.detail[11] = 100;
    makeProcedural(g, 128, lit);
    g.detail[10] = 0;
    makeProcedural(g, 128, dark);
    assert.ok(lit.emission.some(Boolean) && !dark.emission.some(Boolean), surfacePattern);
    assert.deepEqual(lit.height, dark.height);
  }
});

test("console harness, switches and slats edit only their own bays", () => {
  const g = validateGenerator({ ...materials.mechanical, type: "mechanical", surfacePattern: "console",
    cols: 1, rows: 1, seed: 8242, layers: [] });
  const size = 128;
  const original = makeProcedural(g, size);
  for (const [index,value,y0,y1] of [[13,7,.47,.66],[4,5,.26,.47],[14,4,.66,1],[15,0,.26,.47]]) {
    const detail = [...g.detail];
    detail[index] = value;
    const changed = makeProcedural({...g,detail}, size);
    let count = 0;
    for (let i=0; i<changed.length; i++) {
      if (original[i] === changed[i]) continue;
      count++;
      const y = ((Math.floor(i/(size*4))+.5)/size-.02)/.96;
      assert.ok(y>=y0 && y<y1, "unrelated part changed at "+y);
    }
    assert.ok(count>10, "inactive control "+index);
  }
});

test("custom mechanical partitions survive validation, seed changes and worker rendering", () => {
  const {validPanelPlan,panelLayout} = vm.runInContext("({validPanelPlan,panelLayout})",context);
  const plan=[["gear",0,0,60,100],["gauge",60,0,40,40],["blank",60,40,40,60]];
  assert.ok(validPanelPlan(plan));
  for (const bad of [[],[["console",0,0,100,100]],plan.slice(1),[...plan,plan[0]],
    [["gauge",0,0,90,100],["blank",90,0,10,100]]]) assert.ok(!validPanelPlan(bad));
  const g=validateGenerator({type:"mechanical",surfacePattern:"console",cols:1,rows:1,panelPlan:plan});
  assert.equal(JSON.stringify(panelLayout(g,3,2)),JSON.stringify(plan));
  assert.equal(JSON.stringify(validateGenerator(JSON.parse(JSON.stringify(g))).panelPlan),JSON.stringify(plan));
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  assert.deepEqual(Buffer.from(render(g,64)),Buffer.from(makeProcedural(g,64)));
  assert.notDeepEqual(makeProcedural(g,64),makeProcedural({...g,panelPlan:null},64));
});

test("panel edges stay watertight across T junctions", () => {
  const code=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const divider=vm.runInContext(code+";panelDivider",context);
  const layouts=vm.runInContext("mechanicalPanels",context);
  const valid=vm.runInContext("validPanelPlan",context);
  for(const plan of Object.values(layouts)) {
    for(const i of plan.keys()) for(const axis of [1,2]) for(const far of [true,false]) {
      const edge=divider(plan,i,axis,far);
      if(edge) for (const v of [0,50,100]) assert.ok(valid(edge.move(v)));
    }
  }
});

test("panel overrides are local, survive serialization and agree with the worker", () => {
  const plan=[["gauge",0,0,50,50],["gauge",50,0,50,50],["classic",0,50,50,50],["breaker",50,50,50,50]];
  const raw={type:"mechanical",surfacePattern:"console",panelPlan:plan,cols:1,rows:1,seed:8242};
  const render=g=>makeProcedural(g,96);
  const original=render(validateGenerator(raw));
  for (const [index,settings] of [[0,{position:0}],[1,{position:100}],[2,{count:12}],[3,{switches:[{color:"#00ff00",on:true}]}]]) {
    const copy=structuredClone(plan);
    copy[index].push(settings);
    const g=validateGenerator({...raw,panelPlan:copy});
    const output=render(g);
    let pixels=0;
    for(let i=0;i<output.length;i++) if (output[i]!==original[i]) {
      const p=Math.floor(i/4);
      assert.equal((p%96>=48?1:0)+(p>=96*48?2:0),index);
      pixels++;
    }
    assert.ok(pixels>5);
    assert.deepEqual(render(validateGenerator(JSON.parse(JSON.stringify(g)))),output);
  }
  plan[3].push({count:3,switches:[{on:true,color:"#ff0000"},{on:false,color:"#00ff00"}]});
  const g=validateGenerator(raw), s=makeSurfaceBuffers(96);
  makeProcedural(g,96,s);
  const peak=x=>Math.max(...Array.from({length:48},(_,i)=>s.emission[(48+i)*96+x]));
  assert.ok(peak(59)>peak(71));
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(g,96)),Buffer.from(render(g)));
});

test("panel shuffles keep boundaries, blank plates, per-part edits and switch states",()=>{
  const source=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const {shufflePanelColors,shufflePanelParts}=vm.runInNewContext(source+";({shufflePanelColors,shufflePanelParts})");
  const plan=[["gauge",0,0,50,50,{position:23}],["blank",50,0,50,50],
    ["classic",0,50,50,50,{count:5}],["breaker",50,50,50,50,{count:4,switches:[{on:false},{on:true}]}]];
  for(let i=0;i<20;i++){
    const result=shufflePanelParts(plan);
    assert.deepEqual(result[1],plan[1]);
    assert.notEqual(JSON.stringify(result),JSON.stringify(plan));
    result.forEach((rect,j)=>{
      assert.deepEqual(Array.from(rect).slice(1,5),plan[j].slice(1,5));
      assert.deepEqual(rect[5],plan.find(r=>r[0]===rect[0])[5]);
    });
    const finish=shufflePanelColors("breaker",plan[3][5],"#384957",4);
    assert.notEqual(finish.base,"#384957");
    assert.equal(finish.count,4);
    assert.equal(finish.switches[0].on,false);
    assert.equal(finish.switches[1].on,true);
    assert.notEqual(finish.switches[3].color,finish.accent);
  }
});

test("panel generator partitions the full sheet and can replace parts independently",()=>{
  const code=read("src/editor/panel.js").split("function initPanelEditor")[0];
  const {generatePanelRegions,fillPanelRegions}=vm.runInNewContext(code+";({generatePanelRegions,fillPanelRegions})");
  const valid=vm.runInContext("validPanelPlan",context);
  let state=333;
  const random=()=>((state=Math.imul(state,1664525)+1013904223)>>>0)/4294967296;
  const layouts=new Set(), types=new Set();
  for(let i=0;i<400;i++){
    const rects=generatePanelRegions(random);
    assert.ok(valid(rects) && rects.length>=5 && rects.length<=10);
    layouts.add(JSON.stringify(rects));
    const first=fillPanelRegions(rects,1+i%4,1+i%3,random);
    const next=fillPanelRegions(first,1+i%4,1+i%3,random);
    assert.ok(valid(first) && valid(next));
    next.forEach((part,j)=>{
      types.add(part[0]);
      assert.notEqual(first[j][0],part[0]);
      assert.deepEqual(part.slice(1),rects[j].slice(1));
    });
  }
  assert.ok(layouts.size>390 && types.size===12);
});

test("printed dial and pointer stay under glass across readings",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",rows:1,cols:1,seed:8241});
  const render=reading=>{
    const s=makeSurfaceBuffers(128);
    g.detail[11]=reading;
    const image=makeProcedural(g,128,s);
    return {image,s};
  };
  const a=render(12),b=render(84);
  assert.notDeepEqual(a.image,b.image);
  for (const k of ["height","roughness","metallic","microHeight"]) assert.deepEqual(a.s[k],b.s[k],k);
});

test("dial labels are distinct, optional and independently saved per gauge",()=>{
  const units=vm.runInContext("gaugeUnits",context);
  const stamps=new Set();
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",rows:1,cols:1});
  const makePrint=vm.runInContext("makeDialPrint",context);
  for (let unit=1;unit<units.length;unit++) {
    const print=makePrint(10,.38,1/512,unit);
    let bits="";
    for (let j=50;j<75;j++) for (let i=-32;i<32;i++)
      bits+=print(i/512,j/512,Math.hypot(i,j)/512)>0?"1":"0";
    assert.equal(bits.includes("1"),unit!==1);
    stamps.add(bits);
    g.detail[16]=unit;
    assert.equal(validateGenerator(g).detail[16],unit);
  }
  assert.equal(stamps.size,units.length-1);
  const panel=validateGenerator({...g,surfacePattern:"console",panelPlan:[
    ["gauge",0,0,50,100,{unit:1}],["gauge",50,0,50,100,{unit:4}]]});
  const restored=validateGenerator(JSON.parse(JSON.stringify(panel)));
  assert.equal(restored.panelPlan[0][5].unit,1);
  assert.equal(restored.panelPlan[1][5].unit,4);
});

test("custom dial lettering renders independently in workers and survives validation",()=>{
  const g=validateGenerator({type:"mechanical",surfacePattern:"gauge",cols:1,rows:1});
  g.detail[16]=11;
  g.dialText="Oil PSI";
  const saved=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.equal(saved.dialText,"Oil PSI");
  const panel=validateGenerator({...saved,surfacePattern:"console",panelPlan:[
    ["gauge",0,0,50,100,{unit:11,label:"L/min"}],["gauge",50,0,50,100]]});
  assert.equal(panel.panelPlan[0][5].label,"L/min");
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(saved,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(saved,256)),Buffer.from(original));
  const other=makeProcedural({...saved,dialText:"kW"},256);
  assert.ok(original.some((v,i)=>v!==other[i]));
});

test("gauge bands persist, override the shared sweep and render in workers",()=>{
  const {validDialBands,dialBands}=vm.runInContext("({validDialBands,dialBands})",context);
  const bands=dialBands.map(([a,b,c])=>[a,b,c,true]);
  assert.ok(validDialBands(bands));
  for(const bad of [[.6,.4,"#ffffff",true],[0,2,"#112233",true],[0,1,"invalid",true]]) {
    assert.ok(!validDialBands([bad,...bands.slice(1)]));
  }
  const g=validateGenerator(JSON.parse(JSON.stringify({type:"mechanical",surfacePattern:"console",cols:1,rows:1,
    dialBands:bands,panelPlan:[["gauge",0,0,50,100],["gauge",50,0,50,100,{bands:dialBands}]]})));
  assert.equal(g.dialBands[0][3],true);
  assert.equal(g.panelPlan[1][5].bands[0][3],false);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(g,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(g,256)),Buffer.from(original));
  delete g.dialBands;
  const changed=makeProcedural(g,256);
  assert.ok(original.some((v,i)=>v!==changed[i]));
  assert.ok(original.every((v,i)=>i%1024<512 || v===changed[i]));
});

test("gauge scales follow units, preserve endpoints at every tick count and survive projects",()=>{
  const {dialLabels,dialRanges,validDialRange}=vm.runInContext("({dialLabels,dialRanges,validDialRange})",context);
  assert.deepEqual(Array.from(dialRanges[4]),[0,6000]);
  assert.deepEqual(Array.from(dialRanges[9]),[0,100]);
  for(const range of [...dialRanges,[-30.5,85],[0,.01],[-9999,99999]]) {
    assert.ok(validDialRange(range));
    for(let count=3;count<=24;count++){
      const labels=dialLabels(count,range).map(Number);
      assert.equal(labels[0],range[0]);
      assert.equal(labels.at(-1),range[1]);
      assert.ok(labels.every((v,i)=>!i || v>labels[i-1]));
    }
  }
  for(const range of [[1,0],[0,0],["3",4],[NaN,1],[0,1.003],[0,100000]]) assert.ok(!validDialRange(range));
  const g=validateGenerator({type:"mechanical",surfacePattern:"console",cols:1,rows:1,
    dialRange:[0,4200],panelPlan:[["gauge",0,0,50,100],["gauge",50,0,50,100,{unit:5,range:[-30.5,85]}]]});
  const restored=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(Array.from(restored.dialRange),[0,4200]);
  assert.deepEqual(Array.from(restored.panelPlan[1][5].range),[-30.5,85]);
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const original=makeProcedural(restored,256);
  assert.deepEqual(Buffer.from(vm.runInContext("makeProcedural",worker)(restored,256)),Buffer.from(original));
  restored.panelPlan[1][5].range=[0,200];
  const changed=makeProcedural(restored,256);
  assert.ok(original.some((v,i)=>v!==changed[i]));
  assert.ok(original.every((v,i)=>v===changed[i] || (i>>2)%256>=128));
});

test("mineral finishes preserve row-worker output and independent height control", () => {
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const paint=vm.runInContext("makeProcedural",worker);
  const patterns=vm.runInContext("surfacePatterns",context);
  for(const type of ["concrete","plaster"]) {
    const distinct=new Set();
    for(const surfacePattern of Object.keys(patterns[type])) {
      const g=validateGenerator({...materials[type],type,surfacePattern,seed:1204,detail:[55,54,52,44]});
      assert.equal(g.detail[4],55);
      const full=makeSurfaceBuffers(48),band=makeSurfaceBuffers(48,8);
      const pixels=makeProcedural(g,48,full);
      distinct.add(hash(pixels));
      assert.deepEqual(Buffer.from(paint(g,48,band,15,23)),Buffer.from(pixels.slice(15*192,23*192)),surfacePattern);
      for(const key of ["height","roughness"]) {
        assert.ok(Math.max(...full[key])-Math.min(...full[key])>.0001,surfacePattern+" "+key);
        assert.deepEqual(band[key],full[key].slice(15*48,23*48));
      }
      g.detail[4]=0;
      const flat=makeSurfaceBuffers(48);
      assert.deepEqual(makeProcedural(g,48,flat),pixels);
      assert.ok(flat.height.every(v=>v===.5),surfacePattern);
    }
    assert.equal(distinct.size,Object.keys(patterns[type]).length);
  }
});

test("mineral marks wrap across both axes",()=>{
  const make=vm.runInContext("mineralMarks",context);
  for(const strokes of [false,true]) {
    const marks=make(501,strokes,.83,.65);
    for(let j=0;j<128;j++) for(let i=0;i<128;i++) {
      const u=i/128,v=j/128;
      assert.equal(marks(u,v,.001,.2),marks(u+1,v-1,.001,.2));
    }
  }
});

test("fine mineral grain matches between adjacent high-resolution bands",()=>{
  for (const [type,surfacePattern] of [["concrete","aggregate"],["concrete","spalled"],["plaster","exposed"]]) {
    const g=validateGenerator({...materials[type],type,surfacePattern,seed:934});
    const full=makeSurfaceBuffers(1024,4);
    const pixels=makeProcedural(g,1024,full,448,452);
    const strip=makeSurfaceBuffers(1024,2);
    assert.deepEqual(makeProcedural(g,1024,strip,450,452),pixels.slice(8192));
    assert.deepEqual(strip.height,full.height.slice(2048));
    assert.deepEqual(strip.roughness,full.roughness.slice(2048));
  }
});

test("mineral cracks retain their coverage when reduced to a preview",()=>{
  const make=vm.runInContext("mineralMarks",context);
  const sample=make(8241,false,.56,.5);
  const coverage=size=>{
    let sum=0;
    for(let y=0;y<size;y++) for(let x=0;x<size;x++)
      sum+=sample((x+.5)/size,(y+.5)/size,.58/size,0);
    return sum/(size*size);
  };
  const preview=coverage(256),full=coverage(1024);
  assert.ok(full>0 && Math.abs(preview/full-1)<.15,JSON.stringify({preview,full}));
});

test("exposed masonry keeps a thin coat over independently recessed mortar",()=>{
  const size=128;
  for(const [cols,rows] of [[4,10],[3,7]]) {
    function render(coat,rake) {
      const g=validateGenerator({type:"plaster",surfacePattern:"exposed",cols,rows,seed:8241,
        detail:[61,66,59,52,69,50,coat,rake]});
      const maps=makeSurfaceBuffers(size);
      const color=makeProcedural(g,size,maps);
      return {color,...maps};
    }
    const base=render(35,70), thin=render(0,70), flush=render(35,0);
    assert.deepEqual(base.color,thin.color);
    assert.deepEqual(base.color,flush.color);
    const scale=base.heightCalibration;
    assert.equal(scale.width,.225*cols);
    assert.equal(scale.height,.075*(rows+rows%2));
    let coat=0,mortar=0;
    for(let i=0;i<base.height.length;i++) {
      const top=(base.height[i]-thin.height[i])*scale.range;
      const joint=(flush.height[i]-base.height[i])*scale.range;
      // Boundary pixels blend the two layers. A fully covered pixel cannot
      // simultaneously receive the full joint recess.
      assert.ok(top>=-1e-7 && joint>=-1e-7);
      assert.ok(top/.0044+joint/.01025<1.01);
      coat=Math.max(coat,top);
      mortar=Math.max(mortar,joint);
    }
    assert.ok(coat>.003 && coat<.0045);
    assert.ok(mortar>.009 && mortar<.011);
  }
});

test("wallpaper prints repeat at both boundaries and render identically in workers",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const {wallpaperInk,surfacePatterns}=vm.runInContext("({wallpaperInk,surfacePatterns})",context);
  const seen=new Set();
  for(const pattern of Object.keys(surfacePatterns.wallpaper)){
    const sample=(x,y)=>wallpaperInk(pattern,x,y,.6,.003);
    for(let i=0;i<157;i++){
      const t=(i+.37)/157;
      for(const [a,b] of [[sample(0,t),sample(1-1e-9,t)],[sample(t,0),sample(t,1-1e-9)]])
        assert.ok(a.every((v,k)=>Math.abs(v-b[k])<.001),pattern+" "+t);
    }
    const g=validateGenerator({type:"wallpaper",surfacePattern:pattern,cols:3,rows:5});
    const maps=makeSurfaceBuffers(96);
    const pixels=Buffer.from(makeProcedural(g,96,maps));
    assert.deepEqual(pixels,Buffer.from(render(g,96)));
    assert.ok(maps.height.every(Number.isFinite) && maps.roughness.every(Number.isFinite));
    seen.add(pixels.toString("base64"));
  }
  assert.equal(seen.size,12);
});

test("decal walls displace on the wall grid at smaller and larger paint resolutions", async () => {
  const src=read("src/preview/geometry.js");
  const scope=vm.createContext({performance,setTimeout});
  const {overlayDecal,displaceMesh}=vm.runInContext(read("src/engine/math.js")+
    read("src/engine/maps.js")+
    src.slice(src.indexOf("function sampleHeight("),src.indexOf("const neutralMaterial ="))+
    src.slice(src.indexOf("async function overlayDecal("),src.indexOf("function viewportMaterial("))+
    "\n;({overlayDecal,displaceMesh})",scope);
  const mesh={plane:true,vertices:new Float32Array([
    0,0,0, 0,0,1, 1,0,0, 0,0,
    1,0,0, 0,0,1, 1,0,0, 1,0,
    0,1,0, 0,0,1, 1,0,0, 0,1]),
    indices:[0,1,2],taper:[1,1,1],groups:[{surface:"main",vertexStart:0,vertexCount:3,uvWidth:1}]};
  const material=w=>{
    const m={w,h:w,flip:1};
    for(const key of ["aux","albedo","normal","roughness","height"])
      m[key]=new Uint8ClampedArray(w*w*4).fill(255);
    return m;
  };
  const wall=material(8);
  wall.maps={source:{wrap:false},calibration:{range:0.1,width:1},
    displacement:Float32Array.from({length:64},(_,i)=>(i%8)/7)};
  const expected=displaceMesh(mesh,{main:wall},0.16,1).vertices;
  for (const size of [4,8,16,32]) {
    const ink=material(size);
    ink.aux[3]=0;
    ink.albedo.fill(35);
    const combined=await overlayDecal(ink,wall,()=>false);
    assert.equal(combined.albedo[0],255);
    assert.equal(combined.albedo[4],35);
    assert.equal(ink.aux[3],0);
    assert.equal(ink.albedo[0],35);
    const actual=displaceMesh(mesh,{main:combined},0.16,1).vertices;
    assert.ok(actual.every(Number.isFinite));
    assert.deepEqual(actual,expected);
  }
});

test("floor plane displaces up with the same UVs and depth as the wall plane",()=>{
  const src=read("src/preview/geometry.js");
  const ui=vm.createContext({});
  const {makeMesh,displaceMesh}=vm.runInContext(read("src/engine/math.js")+
    src.slice(src.indexOf("const cross ="),src.indexOf("const sceneDefinitions"))+
    src.slice(src.indexOf("function reliefGridAxis"),src.indexOf("const neutralMaterial"))+
    "function isScene(){return false} function isComplex(){return false} ;({makeMesh,displaceMesh})",ui);
  const main={w:2,h:1,height:[0,0,0,255,255,0,0,255],maps:{calibration:{range:.1,width:1}}};
  const build=type=>displaceMesh(makeMesh(type,4),{main},.16,1,1).vertices;
  const wall=build("plane"), floor=build("floorPlane");
  assert.equal(floor.length,wall.length);
  for(let j=0;j<floor.length;j+=11){
    assert.equal(floor[j+1],wall[j+2]);
    assert.ok(Math.abs(floor[j+2]+wall[j+1])<1e-6);
    assert.equal(floor[j+9],wall[j+9]);
    assert.equal(floor[j+10],wall[j+10]);
  }
  assert.notEqual(floor[1],0);
});

test("gallery thumbnails share pending work, skip stale cards and repaint synchronously",async()=>{
  const source=read("src/library/thumbnails.js");
  let draws=0,renders=0,open=true;
  const canvas=()=>({dataset:{},getContext:()=>({drawImage(){draws++},putImageData(){}})});
  const ui=vm.createContext({
    renderedThumbnails:new Map(),previewCatalog:Promise.resolve(null),thumbnailQueue:Promise.resolve(),
    navigator:{},innerWidth:1024,document:{createElement:canvas},requestAnimationFrame:fn=>fn(),
    renderPreviewRecipe:async()=>{renders++;return {width:112,height:112}},
  });
  vm.runInContext(source.slice(source.indexOf("const thumbnailJobs"),source.indexOf("function observeThumbnails")),ui);
  const paint=(target,current)=>ui.paintThumbnail(target,"builtin:metal:Steel",()=>({}),current,"#000");
  const first=canvas(),second=canvas(),third=canvas();
  const old=paint(first,()=>open);
  open=false;
  await Promise.all([old,paint(second,()=>true)]);
  assert.equal(first.dataset.rendered,undefined);
  assert.equal(second.dataset.rendered,"lit");
  const hit=paint(third,()=>true);
  assert.equal(third.dataset.rendered,"lit");
  await hit;
  assert.equal(draws,2);
  assert.equal(renders,1);
});

test("Maps inspector previews return to the original canvas selection",()=>{
  const maps=read("src/editor/maps.js"),preview={dataset:{view:"converted"}};
  const ctx=vm.createContext({
    mapTab:"height",mapNames:{normal:true,lit:true,height:true,roughness:true},
    $:()=>preview,selectView:view=>preview.dataset.view=view,
    setMapTabUI:key=>ctx.mapTab=key,syncMapViewToggle(){},
    document:{querySelector:()=>({})}
  });
  vm.runInContext(maps.slice(maps.indexOf("let mapReturnView"),maps.indexOf("function updateMaterialView")),ctx);
  for(const view of ["converted","source","compare","map","three"]){
    preview.dataset.view=view;
    ctx.mapTab="lit";
    ctx.activateMapTab("normal");
    ctx.activateMapTab("roughness");
    if(view==="three"){
      assert.equal(preview.dataset.view,"three");
      ctx.previewInspectorMap(ctx.mapTab);
    }
    assert.equal(preview.dataset.view,"map");
    assert.equal(ctx.mapTab,"roughness");
    ctx.finishMapInspection();
    assert.equal(preview.dataset.view,view);
    if(view==="map")assert.equal(ctx.mapTab,"lit");
  }
});

test("switching editing panels preserves the active texture map",()=>{
  const navigation=read("src/editor/navigation.js");
  const ui=vm.createContext({picking:false,mapTab:"lit",setPanelUI(){},selectView:view=>ui.view=view,
    view:"map",$:()=>({dataset:{view:ui.view}}),activateMapTab:kind=>ui.mapTab=kind});
  vm.runInContext(navigation.slice(navigation.indexOf("function selectPanel("),
    navigation.indexOf("let editorScrollBefore3D")),ui);
  for(const channel of ["lit","height","normal","packed"]){
    ui.mapTab=channel;
    for(const panel of ["generate","palette","maps","resize","fx","texture"]){
      ui.selectPanel(panel);
      assert.equal(ui.view,"map");
      assert.equal(ui.mapTab,channel);
    }
  }
  ui.selectPanel("preview3d");
  assert.equal(ui.view,"three");
});

test("playback quality respects texture size and device limits",()=>{
  const ui=vm.createContext({});
  vm.runInContext(read("src/preview/motion.js"),ui);
  const plan=ui.motionQualityPlan;
  for(const small of [false,true]){
    for(const quality of ["full","high","auto","fast"]){
      for(const size of [1024,2048]){
        assert.ok(plan("water",quality,size,small).target<=512);
        assert.ok(plan("fan",quality,size,small).target<=512);
      }
    }
  }
  assert.equal(plan("water","high",2048,false).target,512);
  assert.equal(plan("water","high",2048,true).target,320);
  assert.equal(plan("fan","auto",512,true).target,224);
  assert.equal(plan("fan","fast",512,false).target,192);
  assert.equal(plan("water","high",64,false).w,64);
  assert.equal(plan("water","high",64,false).target,64);
});

test("motion prepares complete cycles out of order and releases workers on stop",()=>{
  const workers=[],frames=[],controls={motionSpeed:{value:1}};
  let draws=0;
  const ui=vm.createContext({
    $:key=>controls[key]??={},document:{querySelector:()=>null},navigator:{hardwareConcurrency:8},
    innerWidth:1100,meshState:{type:"floorPlane"},isScene:()=>false,meshParameters:()=>({amount:0}),
    projectGenerator:()=>({type:"water"}),getConfig:()=>({}),getPalette:()=>[],getMapConfig:()=>({}),
    e:{tile:{}},URL,Blob,performance:{now:()=>0},requestAnimationFrame:cb=>frames.push(cb),cancelAnimationFrame:()=>{},
    previewRoughness:()=>null,drawMesh:()=>draws++,
    Worker:class{constructor(){workers.push(this)}postMessage(data){this.cycle=data.cycle}terminate(){this.stopped=true}},
  });
  vm.runInContext(read("src/preview/motion.js"),ui);
  ui.motionWorkerSource=()=>"";
  ui.startMaterialMotion({},"water");
  const complete=w=>w.onmessage({data:{pixels:w.cycle,maps:{},fields:{}}});
  const loop=vm.runInContext("motionLoop",ui);
  for(let i=0;i<9;i++)complete(workers[1]);
  assert.equal(draws,0);
  complete(workers[0]);complete(workers[2]);
  assert.equal(draws,1);
  for(const w of workers)while(!w.stopped)complete(w);
  assert.equal(loop.stride,1);
  assert.ok(loop.frames.every(frame=>frame.w===320 && frame.h===320));
  assert.ok(loop.frames.every((frame,i)=>frame.albedo===i/loop.frames.length));
  controls.surfaceDialog={open:true};
  frames.shift()(150);
  assert.equal(draws,1);
  controls.surfaceDialog.open=false;
  frames.shift()(250);
  assert.equal(draws,2);
  const phase=loop.phase,workerCount=workers.length;
  ui.pauseMaterialMotion();
  frames.shift()(350);
  assert.equal(loop.phase,phase);
  ui.genActive=true;
  controls.animateMaterial={checked:true};
  assert.equal(ui.motionMaterial(loop.ink),loop.frames[loop.index]);
  assert.equal(loop.phase,phase);
  assert.equal(workers.length,workerCount);
  assert.equal(loop.paused,false);
  // An automatic full-resolution replacement supplies a different material
  // object even though all the frame generation inputs are unchanged.
  const nativeInk={w:1024};
  assert.equal(ui.motionMaterial(nativeInk),loop.frames[loop.index]);
  assert.equal(loop.ink,nativeInk);
  assert.equal(workers.length,workerCount);
  ui.projectGenerator=()=>({type:"water",seed:99});
  assert.equal(ui.motionMaterial({w:1024}),null);
  assert.ok(workers.length>workerCount);
  ui.clearMaterialMotion();
  frames.shift()(450);
  assert.equal(draws,2);
});

test("animated substrates keep ivy, cracks and geometry masks anchored across worker frames",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const W=96;
  for(const [type,surfacePattern] of [["water","surf"],["fixture","fan"]]){
    const g=validateGenerator({type,surfacePattern,seed:8241,layers:[
      {type:"ivy",buildup:100},{type:"cracks",buildup:100},
      {type:"noise",maskMode:"height",maskThreshold:50,maskFalloff:80}
    ]});
    function frame(recipe,generate){
      const sf=makeSurfaceBuffers(W);
      sf.layerMasks=g.layers.map(()=>new Uint8Array(W*W));
      const pixels=generate(recipe,W,sf);
      return {pixels,masks:sf.layerMasks};
    }
    const still=frame(g,makeProcedural);
    for(const previewCycle of [.43,.2]){
      const next=frame({...g,previewCycle},render);
      assert.notDeepEqual(next.pixels,still.pixels);
      const changed=next.masks.map((mask,i)=>{
        assert.ok(mask.some(Boolean),g.layers[i].type);
        return mask.reduce((sum,v,j)=>sum+(v!==still.masks[i][j]),0);
      });
      assert.deepEqual([...changed],[0,0,0],type+" changed mask pixels: "+changed);
    }
  }
});

test("material preview loops move water and fan blades without changing the saved recipe",()=>{
  for(const [type,surfacePattern] of [["water","surf"],["water","rain"],["water","caustics"],["fixture","fan"]]){
    const g=validateGenerator({type,surfacePattern,seed:8241});
    const frame=previewCycle=>makeProcedural({...g,previewCycle},96,makeSurfaceBuffers(96));
    const still=makeProcedural(g,96,makeSurfaceBuffers(96));
    assert.deepEqual(still,frame(0));
    assert.notDeepEqual(still,frame(.5));
    assert.deepEqual(still,frame(1));
    assert.equal(g.previewCycle,undefined);
  }
});

test("calibrated mesh normals retain the slope missing from the normal map",()=>{
  const geometry=read("src/preview/geometry.js");
  const displace=vm.runInContext(geometry.slice(geometry.indexOf("function sampleHeight("),
    geometry.indexOf("const neutralMaterial ="))+"\ndisplaceMesh",context);
  const mesh={plane:true,vertices:new Float32Array([
    0,0,0, 0,0,1, 1,0,0, 0,0,
    1,0,0, 0,0,1, 1,0,0, 1,0,
    0,1,0, 0,0,1, 1,0,0, 0,1]),
    indices:[0,1,2],taper:[1,1,1],groups:[{surface:"main",vertexStart:0,vertexCount:3,uvWidth:1}]};
  const main={w:2,h:1,height:[0,0,0,255,255,0,0,255],maps:{calibration:{range:.1,width:1}}};
  function slope(depth,influence) {
    const v=displace(mesh,{main},depth,1,influence).vertices;
    return Math.round(-v[3]/v[5]*1000);
  }
  assert.ok(slope(.16,1)===0);
  assert.equal(slope(.16,0),100);
  assert.equal(slope(.16,.5),50);
  assert.equal(slope(.32,1),100);
  assert.equal(slope(.32,0),200);
});

test("PCB trimmer has three terminals and a recessed insulated adjuster in both orientations",()=>{
  const make=vm.runInContext("makeBoardSampler",context);
  for(const turn of [false,true]){
    const g=validateGenerator({type:"mechanical",cols:1,rows:1,surfacePattern:"pcbCustom",
      panelPlan:[["trimmer",0,0,100,100,{width:46,turn}]]});
    g.detail[12]=0;
    const sample=make(g,2048,[30,60,55],[176,142,52],[13,17,17],g.detail);
    const size=.92*(.54+.0039*46)*.69;
    const read=(a,b)=>sample(.5+(turn?a:b)*size,.5+(turn?b:a)*size,0,0,0);
    for(const [a,b] of [[-.302,.5],[.302,.5],[0,-.5]])
      assert.ok(read(a,b).metallic>.75);
    const slot=read(0,0),face=[read(.12,0),read(0,.12)].sort((a,b)=>b.h-a.h)[0];
    assert.ok(slot.h<face.h && slot.rgb[0]<face.rgb[0]);
    assert.equal(face.metallic,0);
    assert.ok(read(.3,0).metallic>.75 && read(.3,0).rough<face.rough);
  }
});

test("matte wallpaper keeps paper grain out of displacement and separates ink sheen", () => {
  const g = validateGenerator({type:"wallpaper",surfacePattern:"fan",cols:6,rows:6,
    detail:[57,19,44,26,35,8,28]});
  function sample(fiber,sheen) {
    g.detail[4]=fiber;
    g.detail[5]=sheen;
    const s=makeSurfaceBuffers(128);
    return {s,rgba:makeProcedural(g,128,s)};
  }
  const matte=sample(35,8), coarse=sample(100,8), glossy=sample(35,100);
  assert.deepEqual(matte.s.height,coarse.s.height);
  assert.notDeepEqual(matte.rgba,coarse.rgba);
  assert.deepEqual(matte.s.height,glossy.s.height);
  assert.ok(Math.min(...matte.s.roughness) > 0.8);
  assert.ok(Math.min(...glossy.s.roughness) < 0.65);
  assert.ok(!matte.s.metallic.some(Boolean));
});

test("wallpaper shape controls change every layout and offset stamps wrap",()=>{
  const {wallpaperInk,surfacePatterns}=vm.runInContext("({wallpaperInk,surfacePatterns})",context);
  for(const name of Object.keys(surfacePatterns.wallpaper)){
    const g=validateGenerator({type:"wallpaper",surfacePattern:name,detail:[46,38,18,24,46,38,10]});
    assert.equal(g.detail[12],0);
    const sample=(x,y)=>wallpaperInk(name,x,y,.46,.006,g.detail);
    for(const k of [7,8,9]){
      let changed=0;
      for(let j=0;j<1200;j++){
        const x=(j*.75487766)%1,y=(j*.56984029)%1;
        g.detail[k]=0;
        const a=sample(x,y);
        g.detail[k]=100;
        const b=sample(x,y);
        if(a.some((v,i)=>Math.abs(v-b[i])>.02)) changed++;
      }
      assert.ok(changed>2,name+" "+k);
      g.detail[k]=50;
    }
    for(let stamp=1;stamp<=5;stamp++){
      g.detail[12]=stamp;
      g.detail[14]=g.detail[15]=0;
      assert.ok(sample(0,0)[1]>.9);
      for(let i=0;i<101;i++){
        const t=i/101;
        for(const [a,b] of [[sample(0,t),sample(1-1e-9,t)],[sample(t,0),sample(t,1-1e-9)]])
          assert.ok(a.every((v,k)=>Math.abs(v-b[k])<.001),name+" "+stamp+" "+t);
      }
    }
  }
});

test("curtain sampler wraps every channel and keeps sheer embroidery attached",()=>{
  const make=vm.runInContext("makeCurtainSampler",context);
  for(const surfacePattern of ["drawnCurtains","drapes","sheerCurtain","laceCurtain","stripedVoile","dotVoile"]){
    const g=validateGenerator({type:"fabric",surfacePattern,cols:7,rows:1,surfaceCutout:true,curtainEdges:"tile"});
    const sample=make(g,512,[154,120,95],[119,85,76],[188,152,110],g.detail);
    const read=(u,v)=>{
      const s=sample(u,v,0,0,.5);
      return [...s.rgb,s.h,s.microHeight,s.rough,s.alpha,s.thickness];
    };
    for(let i=0;i<93;i++){
      const t=(i+.41)/93;
      for(const [a,b] of [[read(0,t),read(1,t)],[read(t,0),read(t,1)]])
        assert.ok(a.every((n,j)=>Math.abs(n-b[j])<1e-6),surfacePattern+" "+t);
    }
    if(surfacePattern==="drawnCurtains") assert.equal(sample(.5,.6,0,0,.5).alpha,0);
    if(surfacePattern==="laceCurtain"){
      const alpha=Array.from({length:160},(_,i)=>sample((i+.5)/160,.5,0,0,.5).alpha);
      assert.ok(Math.min(...alpha)>.01 && Math.max(...alpha)>.6);
    }
  }
});

test("curtain finishes preserve folds and worker bands reproduce full renders",()=>{
  const worker=vm.createContext({self:{}});
  vm.runInContext(generatorSource(),worker);
  const render=vm.runInContext("makeProcedural",worker);
  const g=validateGenerator({type:"fabric",surfacePattern:"drawnCurtains",cols:6,rows:1,
    curtainEdges:"hemmed",surfaceCutout:true});
  g.detail[25]=4;
  const a=makeSurfaceBuffers(128),b=makeSurfaceBuffers(128);
  const rgba=makeProcedural(g,128,a);
  assert.deepEqual(Buffer.from(rgba),Buffer.concat([Buffer.from(render(g,128,null,0,61)),Buffer.from(render(g,128,null,61,128))]));
  g.detail[24]=3;
  makeProcedural(g,128,b);
  assert.deepEqual(a.height,b.height);
  assert.ok(a.roughness.some((n,i)=>n>b.roughness[i]+.25));
  assert.ok(a.microHeight.some(n=>n>0));
  const meters=(Math.max(...a.height)-Math.min(...a.height))*a.heightCalibration.range;
  assert.ok(meters>.035 && meters<.11, String(meters));
});

test("shadow caching keeps lamps independent and supports specular occlusion without diffuse AO", () => {
  const scope = vm.createContext({ unit: v => v });
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const mesh = {vertices: new Float32Array(11)};
  const calls = [];
  scope.buildRayTree = () => ({});
  scope.bakeAO = () => [0.5];
  scope.bakeShadows = (_, tree, light) => {
    calls.push(light.softness);
    return [light.softness];
  };
  const lamps = [0.25,0.75].map(softness => ({pos:[0,0,1], shadow:{strength:1,softness}}));
  const light = {shadowStrength:0, aoStrength:0, specularStrength:1, lamps, bias:0.005};
  const visibility = () => Array.from(scope.getVisibility(mesh,light));
  assert.deepEqual(visibility(), [1,0.5,0.25,0.75,1]);
  lamps[0].shadow.strength = 0.4;
  lamps[1].shadow.softness = 0.125;
  assert.deepEqual(visibility(), [1,0.5,0.25,0.125,1]);
  assert.deepEqual(calls,[0.25,0.75,0.125]);
  light.bias = 0.01;
  visibility();
  assert.deepEqual(calls.slice(3),[0.25,0.125]);
});

test("panorama backgrounds wrap like reflections and blur without changing the source", () => {
  const scope = vm.createContext({});
  vm.runInContext(read("src/engine/math.js"), scope);
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const camera = read("src/preview/camera.js");
  vm.runInContext(camera.slice(camera.indexOf("function backgroundSampler"), camera.indexOf("function paintSkybox")), scope);
  for (const [id, name] of vm.runInContext("skyboxPhotos", scope)) {
    assert.ok(html.includes('value="' + id + '"'));
    const bytes = readFileSync(new URL("../assets/environments/" + name + ".webp", import.meta.url));
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  }
  const data = new Uint8Array(2048 * 1024 * 4);
  for (let y = 0; y < 1024; y++) data[y * 2048 * 4] = 240;
  const dst = new Uint8ClampedArray(4);
  for (const level of [0, 2, 5]) {
    const sample = scope.backgroundSampler(data, level);
    for (const u of [0, 1]) {
      sample(u, .5, dst, 0, 1);
      assert.equal(dst[0], Math.round(120 / (1 << level)));
    }
  }
  assert.equal(scope.sampleEnvironment(data, 0, 0, -1)[0], 120 / 255);
});

test("HDR atlases preserve bright radiance, independent diffuse light and roughness levels", () => {
  const scope = vm.createContext({});
  vm.runInContext(read("src/engine/math.js"), scope);
  vm.runInContext(read("src/preview/lighting.js"), scope);
  for (const name of vm.runInContext("[...skyboxPhotos.values()]", scope)) {
    const png = readFileSync(new URL("../assets/environments/" + name + ".ibl.png", import.meta.url));
    assert.equal(png.readUInt32BE(16), 1024);
    assert.equal(png.readUInt32BE(20), 768);
  }
  const atlas = new Uint8Array(1024 * 768 * 4);
  const rects = vm.runInContext("skyAtlasRects", scope);
  for (const [level, code] of [[0, 140], [1, 85], [7, 60]]) {
    const [x,y,h] = rects[level];
    for (let j = y; j < y+h; j++) atlas.fill(code, (j*1024+x)*4, (j*1024+x+2*h)*4);
  }
  const sample = r => scope.skyRadiance(atlas, 0, 0, -1, r)[0];
  assert.ok(sample(0) > 1);
  assert.equal(sample(.5), 0);
  assert.ok(Math.abs(sample(1/12) - (sample(0)+sample(1/6))/2) < 1e-6);
  assert.ok(sample() > 0 && sample() < sample(1/6));
});

test("environment drags coalesce redraws and remove only the old mesh fade", () => {
  const controls = read("src/preview/controls.js");
  const stage = {}, other = {}, frames = [], events = [];
  const previewFades = new Map([[other, {}], [stage, {
    animation: {cancel: () => events.push("cancel")},
    overlay: {remove: () => events.push("remove")},
  }]]);
  const scope = vm.createContext({
    historyRestoring: false, previewFades,
    $: id => id === "previews" ? {dataset:{view:"three"}} : {parentElement:stage},
    requestAnimationFrame: cb => frames.push(cb),
    drawMesh: () => events.push("draw"),
  });
  const motion=read("src/editor/motion.js");
  vm.runInContext(motion.slice(motion.indexOf("function cancelStageFade"),motion.indexOf("function capturePreviewTransition")),scope);
  vm.runInContext(controls.slice(controls.indexOf("let environmentFrame"), controls.indexOf("function initMeshControls")), scope);
  for (let i=0; i<10; i++) scope.requestEnvironmentDraw();
  assert.equal(frames.length, 1);
  frames.shift()();
  assert.deepEqual(events, ["cancel","remove","draw"]);
  assert.equal(previewFades.has(stage), false);
  assert.equal(previewFades.has(other), true);
  scope.requestEnvironmentDraw();
  frames.shift()();
  assert.equal(events.length, 4);
});

test("live sky rotation eases over the seam while exports get exact angles", () => {
  const scope = vm.createContext({
    $: id => ({value: id === "reflectionYaw" ? "3" : "30"}),
  });
  vm.runInContext(read("src/engine/math.js"), scope);
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const controls = read("src/preview/controls.js");
  const run = source => vm.runInContext(source, scope);
  run(controls.slice(controls.indexOf("let environmentFrame"), controls.indexOf("function initMeshControls")));
  run("displayedSkyAngles = [359,0]; environmentAnimating = true; advanceEnvironment(1000)");
  const [yaw, pitch] = run("displayedSkyAngles");
  assert.ok(yaw < 3 || yaw > 359);
  assert.ok(pitch > 0 && pitch < 30);
  assert.ok(Math.abs(scope.environmentRotation(true)[3] - .5) < 1e-6);
  assert.ok(scope.environmentRotation()[3] < .5);
  run("for(let i=1; i<=30 && environmentAnimating; i++) advanceEnvironment(1000 + 16*i)");
  assert.equal(run("environmentAnimating"), false);
  assert.deepEqual(Array.from(run("displayedSkyAngles")), [3,30]);
});

test("skybox switches wait for decoding and ignore stale selections", async () => {
  const source = read("src/preview/controls.js");
  const pending = new Map(), frames = [], events = [];
  const scope = vm.createContext({
    skySwitch:null, liveSky:{skybox:"studio"}, environmentAnimating:false, historyRestoring:false,
    $: id => id === "previews" ? {dataset:{view:"three"}} : {value:"night"},
    loadSkybox: key => new Promise(resolve => pending.set(key,resolve)),
    requestAnimationFrame: fn => frames.push(fn),
    capturePreviewTransition: () => events.push("snapshot"),
    drawMesh: () => events.push("draw"),
    finishPreviewTransition: () => events.push("fade"),
  });
  vm.runInContext(source.slice(source.indexOf("async function switchSkybox"), source.indexOf("function initMeshControls")),scope);
  const old = scope.switchSkybox("daylight");
  const latest = scope.switchSkybox("night");
  assert.equal(frames.length,0);
  pending.get("night")();
  await latest;
  pending.get("daylight")();
  await old;
  assert.equal(frames.length,1);
  frames[0]();
  assert.deepEqual(events,["snapshot","draw","fade"]);
  assert.equal(scope.skySwitch,null);
});

test("sky disc follows the visible panorama across yaw, pitch and the texture seam", () => {
  const scope = vm.createContext({});
  vm.runInContext(read("src/engine/math.js"), scope);
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const atlas = new Uint8Array(1024 * 768 * 4);
  atlas.set([255,255,255], (128 * 1024 + 1023) * 4);
  atlas.set([220,0,0], 128 * 1024 * 4);
  const disc = scope.skyDisc(atlas, 2);
  assert.equal(scope.skyDisc(atlas, 2), disc);
  assert.ok(disc.energy[0] > disc.energy[1] && disc.energy[1] > 0);
  assert.ok(disc.dir[1] > 0 && disc.dir[2] < 0);
  for (const [yaw, pitch] of [[0,0], [1.3,-.3], [-2,.7]]) {
    const rotation = [Math.cos(yaw), Math.sin(yaw), Math.cos(pitch), Math.sin(pitch)];
    const light = scope.worldSkyDirection(disc.dir, rotation);
    const sky = scope.rotateEnvironment(...light, rotation);
    disc.dir.forEach((v, i) => assert.ok(Math.abs(v - sky[i]) < 1e-6));
  }
});

test("graphics advice distinguishes software from hardware and hidden renderers",()=>{
  const source=read("src/preview/webgl.js"),tips=[];
  const nodes={graphicsAdvice:{},graphicsStatus:{},previews:{dataset:{view:"three"}}};
  const scope=vm.createContext({$:key=>nodes[key],notify:msg=>tips.push(msg)});
  vm.runInContext(source.slice(source.indexOf("function softwareRenderer"),source.indexOf("function initRenderer")),scope);
  const detect=name=>scope.softwareRenderer({getExtension:()=>({UNMASKED_RENDERER_WEBGL:42}),
    getParameter:key=>key===42?name:"WebGL"});
  for(const name of ["ANGLE (Google, Vulkan SwiftShader Device (Subzero))","llvmpipe (LLVM 17)","Microsoft Basic Render Driver"])
    assert.equal(detect(name),true);
  for(const name of ["ANGLE (Intel, Intel UHD Graphics)","Apple GPU","Mesa Intel","WebGL","Adreno (TM) 740"])
    assert.equal(detect(name),false);
  assert.equal(scope.softwareRenderer({getExtension:()=>null,getParameter:()=>"WebKit WebGL"}),false);
  assert.equal(scope.softwareRenderer({getExtension(){throw Error("blocked")}}),false);
  scope.updateGraphicsAdvice("software");
  scope.updateGraphicsAdvice("fallback");
  assert.equal(tips.length,1);
  assert.equal(nodes.graphicsStatus.textContent,"WebGL preview unavailable");
  scope.updateGraphicsAdvice(null);
  assert.equal(nodes.graphicsAdvice.hidden,true);
});

test("lighting drags reuse shadows until idle while captures always use the latest angle", () => {
  const controls = read("src/preview/controls.js");
  const timers = new Map(), frames = [];
  let next = 0, bakes = 0;
  const mesh = {vertices: new Float32Array(11)};
  const light = {dir:[0,0,1], shadowStrength:1};
  const scope = vm.createContext({
    renderer:{}, historyRestoring:false, previewFades:new Map(),
    $: () => ({dataset:{view:"three"}}),
    setTimeout: cb => { timers.set(++next, cb); return next; },
    clearTimeout: id => timers.delete(id),
    requestAnimationFrame: cb => frames.push(cb),
    drawMesh: () => scope.getVisibility(mesh, light, vm.runInContext("lightingSettle", scope)),
  });
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const motion=read("src/editor/motion.js");
  vm.runInContext(motion.slice(motion.indexOf("function cancelStageFade"),motion.indexOf("function capturePreviewTransition")),scope);
  vm.runInContext(controls.slice(controls.indexOf("let environmentFrame"), controls.indexOf("function initMeshControls")), scope);
  scope.buildRayTree = () => ({});
  scope.bakeShadows = () => { bakes++; return [light.dir[0]]; };
  scope.drawMesh();
  for (let i=1; i<=10; i++) {
    light.dir[0] = i / 10;
    scope.requestLightingDraw({target:{id:"meshLight",type:"range"}});
    if (i % 2 === 0) frames.shift()();
  }
  assert.equal(bakes, 1);
  assert.equal(timers.size, 1);
  timers.get(next)();
  frames.shift()();
  assert.equal(bakes, 2);
  assert.equal(scope.drawMesh()[0], 1);
  light.dir[0] = .5;
  scope.requestLightingDraw({target:{id:"meshLight",type:"range"}});
  assert.equal(scope.getVisibility(mesh, light)[0], .5);
});

test("scene AO rebakes only for radius, ray count or mesh changes", () => {
  const scope = vm.createContext({});
  vm.runInContext(read("src/preview/lighting.js"), scope);
  const calls = [];
  scope.buildRayTree = () => ({});
  scope.bakeAO = (_, tree, radius, rays) => {
    calls.push([radius, rays]);
    return [1 / rays];
  };
  const mesh = {scene:true, vertices:new Float32Array(11)};
  const light = {aoStrength:1, aoRadius:1, aoSamples:6};
  const initial = scope.getVisibility(mesh, light);
  light.aoContrast = 2;
  light.aoStrength = .5;
  assert.equal(scope.getVisibility(mesh, light), initial);
  light.aoRadius = .5;
  assert.notEqual(scope.getVisibility(mesh, light), initial);
  light.aoSamples = 12;
  const fine = scope.getVisibility(mesh, light);
  assert.ok(Math.abs(fine[1] - 1/12) < 1e-6);
  scope.getVisibility({...mesh}, light);
  assert.deepEqual(calls, [[1.15,6],[.575,6],[.575,12],[.575,12]]);
});

test("socket contact centers stay in millimeter space across plate sizes",()=>{
  const make=vm.runInContext("makeElectricalSampler",context);
  const centers={
    classic:[-6.35,-22.65,0,-10.75],
    japan:[-6.35,-15,6.35,15],
    tslot:[-6.35,-22.65,-10,-22.65],
    europlug:[9.5,0],
    india:[9.55,10,0,-12.2],
    france:[9.5,0],
    schuko:[9.5,0],
    uk:[-7.25,-4.7,3.85,17.5],
    israel:[9.5,-2.4,0,7.1],
    au:[21.86,-3.96,15,10.31],
    china:[6.86,3.96,0,-10.31],
    fivePin:[6.86,13.96,6.35,-15],
    swiss:[9.5,0,0,5],
    denmark:[9.5,-5,0,8],
    italy:[9.5,0],
    italy16:[13,0],
    bipasso:[13,0,9.5,0],
    southAfrica:[12.7,14.3,0,-14.3],
    brazil:[9.5,1,0,-2],
    zaCompact:[9.5,-1,0,2],
    thai:[9.5,5,0,-6.9],
    thaiHybrid:[6.35,5,0,-6.9],
  };
  const layouts=vm.runInContext("surfacePatterns.electrical",context);
  assert.deepEqual(Object.keys(centers).sort(),Object.keys(layouts).filter(k=>layouts[k].startsWith("Type ")).sort());
  for(const [kind,points] of Object.entries(centers))for(const size of [60,95]){
    const g=validateGenerator({type:"electrical",surfacePattern:kind,detail:[size,0]});
    const white=[230,230,230],sample=make(g,2048,white,white,white,g.detail);
    const at=(x,y)=>sample(.5+x/sample.bounds.extent,.5+y/sample.bounds.extent,0,0,0).id;
    for(let i=0;i<points.length;i+=2){
      const x=points[i],y=points[i+1];
      assert.equal(at(x,y),2,kind+" opening at "+x+","+y);
      assert.notEqual(at(x,y+5),2,kind+" edge");
    }
    if(kind==="france")assert.equal(at(0,-10),8);
    if(kind==="schuko")assert.equal(at(0,17.7),8);
    if(kind==="tslot")assert.notEqual(at(-3,-22.65),2);
  }
});

test("custom plate marks survive validation, affect relief and reproduce worker bands",()=>{
  const mark={type:"text",text:"X",w:3,h:3,bits:"f0f0f0f0f"};
  const g=validateGenerator({type:"electrical",surfacePattern:"universal",plateMark:mark});
  assert.deepEqual(JSON.parse(JSON.stringify(g.plateMark)),mark);
  for(const bad of [{w:300},{bits:"x"},{type:"other"},{h:0}])
    assert.equal(validateGenerator({...g,plateMark:{...mark,...bad}}).plateMark,undefined);
  const w=192,off=makeSurfaceBuffers(w),on=makeSurfaceBuffers(w);
  makeProcedural(g,w,off);
  g.detail[14]=90;
  const pixels=makeProcedural(g,w,on);
  assert.ok(on.height.some((v,i)=>v>off.height[i]));
  assert.ok(on.roughness.some((v,i)=>v!==off.roughness[i]));
  let reply;
  const self={postMessage:r=>reply=r};
  vm.runInNewContext(generatorSource(),{self});
  self.onmessage({data:{g,W:w,start:128,end:w}});
  assert.equal(hash(reply.rgba),hash(pixels.slice(w*128*4)));
  const logo=validateGenerator({...g,plateMark:{...mark,type:"logo"}});
  assert.equal(logo.plateMark.bits,mark.bits);
  assert.equal(logo.plateMark.text,undefined);
});

test("plate imprints stay centered between the insert and lower seam",()=>{
  const make=vm.runInContext("makeElectricalSampler",context);
  for(const [kind,insert] of [["p40",26],["japan",46.15],["brazil",46.15],["uk",31]]){
    const g=validateGenerator({type:"electrical",surfacePattern:kind,plateMark:{type:"logo",w:10,h:1,bits:"ffffffffff"}});
    const sample=level=>{
      const p=g.detail.slice();p[14]=level;p[4]=100;p[5]=1;
      return make(g,2048,[200,200,200],[200,200,200],[60,60,60],p);
    };
    const on=sample(100),off=sample(0),{hh,extent}=on.bounds;
    const embossed=(x,y)=>on(.5+x/extent,.5+y/extent,0,0,0).h>off(.5+x/extent,.5+y/extent,0,0,0).h;
    const seam=hh-6.9;
    assert.ok(embossed(0,(insert+seam)/2),kind);
    for(let y=insert-1;y<=seam+1;y+=.25){
      assert.equal(embossed(-8,y),embossed(8,y));
      if(y<insert+1 || y>seam-1)assert.ok(!embossed(0,y),kind);
    }
  }
});

test("hybrid socket openings, contact finishes and independent strip switches",()=>{
  const make=vm.runInContext("makeElectricalSampler",context);
  const at=(kind,i,value)=>{
    const g=validateGenerator({type:"electrical",surfacePattern:kind});
    if(i!=null)g.detail[i]=value;
    const white=[225,225,225],s=make(g,2048,white,white,white,g.detail);
    return (x,y)=>s(.5+x/s.bounds.extent,.5+y/s.bounds.extent,0,0,0);
  };
  for(const [kind,points] of Object.entries({
    universal:[[9.5,-19.1],[-6.35,-19.1],[0,3.3],[0,9.9],[11.1,20.4]],
    travelMulti:[[13,9],[0,9]],stripUnit:[[-9,9]],cabin:[[10,9]],
    argentina:[[9.5,-4],[0,10.27]],dualDM:[[0,-12.9],[9.55,9.3],[12.7,15.7]],
    twinAC:[[6.35,0],[9.5,0]],p40:[[0,0],[0,13]],rsaBank:[[-19,-14.3],[20,25],[20,-21]]
  })){
    const sample=at(kind);
    for(const [x,y] of points)assert.equal(sample(x,y).id,2,kind);
  }
  assert.equal(at("p40")(17.7,0).id,8);
  assert.ok(at("cabin")(0,-18.6).emission>0);
  assert.equal(at("cabin",7,0)(0,-18.6).emission,0);
  const plain=at("universal");
  for(const [i,key] of [[8,"h"],[9,"metallic"],[10,"h"],[11,"rough"],[12,"h"],[13,"rgb"],[14,"h"],[15,"h"]]){
    const changed=at("universal",i,100);
    let found=false;
    for(let x=0;x<42 && !found;x+=.22)for(let y=-24;y<43;y+=.24){
      if(String(plain(x,y)[key])!==String(changed(x,y)[key])){found=true;break;}
    }
    assert.ok(found,"inactive control "+i);
  }
  const g=validateGenerator({type:"electrical",surfacePattern:"stripUnit",detail:[93,2],
    electricalSlots:[{on:1},{on:0},{on:1}]});
  const c=[222,222,222],sample=make(g,2048,c,c,c,g.detail);
  assert.deepEqual([-66,0,66].map(x=>sample(.5+(x+20)/sample.bounds.extent,.5-9.6/sample.bounds.extent,0,0,0).emission),[.5,0,.5]);
});

test("socket layouts cover families A through O and survive mixed plate validation",()=>{
  const profiles=vm.runInContext("surfacePatterns.electrical",context);
  const sockets=Object.keys(profiles).filter(k=>profiles[k].startsWith("Type "));
  for(const letter of "ABCDEFGHIJKLMNO")
    assert.ok(sockets.some(k=>profiles[k].startsWith("Type "+letter+" ")),letter);
  for(const kind of sockets){
    const g=validateGenerator({type:"electrical",surfacePattern:"usb",detail:[85,2],
      electricalSlots:[{kind:"rocker"},{kind},{kind:"usb"}]});
    assert.equal(g.electricalSlots[1].kind,kind);
  }
});

test("electrical faceplates retain transparent margins, contacts and map detail in worker strips", () => {
  const types = vm.runInContext("Object.keys(surfacePatterns.electrical)",context);
  const signatures = new Set();
  let reply;
  const self = {postMessage: data => {reply = data;}};
  vm.runInNewContext(generatorSource(), {self});
  for (const surfacePattern of types) {
    const g = validateGenerator({type:"electrical",surfacePattern});
    const W = 128, s = makeSurfaceBuffers(W);
    const pixels = makeProcedural(g,W,s);
    signatures.add(hash(pixels));
    assert.equal(s.wrap,false);
    for (let i=0;i<W;i++) for (const k of [i,i*W,i*W+W-1,W*(W-1)+i])
      assert.equal(pixels[4*k+3],0,surfacePattern);
    assert.ok(s.height.every(Number.isFinite) && Math.max(...s.height)>.53,surfacePattern);
    assert.ok(s.contactShadow.some(x=>x>0),surfacePattern);
    assert.ok(s.metallic.some(x=>x>180),surfacePattern);
    assert.ok(s.roughness.every(Number.isFinite),surfacePattern);
    self.onmessage({data:{g,W,start:32,end:96}});
    assert.equal(hash(reply.rgba),hash(pixels.slice(W*32*4,W*96*4)),surfacePattern);
  }
  assert.equal(signatures.size,types.length);
});

test("mixed electrical slots preserve independent states, colors and worker maps", () => {
  const W=192;
  let reply;
  const self = {postMessage: data => {reply = data;}};
  vm.runInNewContext(generatorSource(), {self});
  for (const arrangement of [2,4]) {
    const raw = {type:"electrical",surfacePattern:"classic",detail:[90,arrangement,2,30,48,1,57,1],
      electricalSlots:[{kind:"rocker",on:0,trim:"#cc7722"},{kind:"italy",depth:80},{kind:"usb",insert:"#121416"}]};
    const g = validateGenerator(raw);
    assert.deepEqual(JSON.parse(JSON.stringify(g.electricalSlots)),raw.electricalSlots);
    const off=makeSurfaceBuffers(W), on=makeSurfaceBuffers(W);
    const pixels=makeProcedural(g,W,off);
    self.onmessage({data:{g,W,start:32,end:160}});
    assert.ifError(reply.error);
    assert.equal(hash(reply.rgba),hash(pixels.slice(W*32*4,W*160*4)));
    g.electricalSlots[0].on=1;
    const lit=makeProcedural(g,W,on);
    assert.ok(on.emission.some(x=>x>0));
    assert.ok(!off.emission.some(x=>x>0));
    // The outer rim and transparent margin put the first slot boundary inside the middle third.
    const boundary = Math.ceil(W * (.5 - 28*(.42+.0054*90)/190));
    for(let i=0;i<W*W;i++){
      if ((arrangement===2 ? i%W : Math.floor(i/W)) >= boundary) {
        assert.equal(off.height[i],on.height[i]);
        assert.equal(off.roughness[i],on.roughness[i]);
        assert.equal(pixels[i*4],lit[i*4]);
      }
    }
  }
});

test("rocker emission follows the four trim edges and indicator only when on", () => {
  const W=256;
  for (const on of [0,1]) {
    const g=validateGenerator({type:"electrical",surfacePattern:"rocker",detail:[80,0,0,31,40,0,57,on]});
    const sf=makeSurfaceBuffers(W);
    makeProcedural(g,W,sf);
    const at=(x,y)=>sf.emission[(128+y)*W+128+x];
    for (const [x,y] of [[65,0],[-65,0],[0,68],[0,-68],[0,39]])
      assert.equal(at(x,y)>0,!!on);
    assert.equal(at(0,0),0);
    assert.equal(at(82,0),0);
  }
});

test("hardware layouts produce separate cutouts and reproduce in worker strips", () => {
  let reply;
  const self={postMessage:data=>{reply=data;}};
  vm.runInNewContext(generatorSource(),{self});
  const patterns=vm.runInContext("Object.keys(surfacePatterns.hardware)",context);
  const unique=new Set(), W=96;
  for (const surfacePattern of patterns) {
    const g=validateGenerator({type:"hardware",surfacePattern});
    const sf=makeSurfaceBuffers(W), pixels=makeProcedural(g,W,sf);
    unique.add(hash(pixels));
    assert.equal(pixels[3],0);
    assert.ok(sf.metallic.some(v=>v>100));
    assert.ok(sf.height.every(Number.isFinite));
    self.onmessage({data:{g,W,start:20,end:76}});
    assert.ifError(reply.error);
    assert.equal(hash(reply.rgba),hash(pixels.slice(W*20*4,W*76*4)));
  }
  assert.equal(unique.size,patterns.length);
});

test("linked lighting keeps the bake orthographic and isolates view effects",()=>{
  const controls={litOrientation:"auto",litEffects:"grade",litReflection:"camera"};
  const ui=vm.createContext({
    $:id=>({value:controls[id]}),meshState:{type:"floorPlane",quality:32,reliefMode:"mesh",displacement:.16},
    currentLighting:()=>({studio:.9,normalInfluence:1}),previewMapUsage:()=>({normal:true,height:true}),
    renderPostOptions:()=>({tone:2,bloom:1,vignette:.5,grainFrame:0}),
    currentCamera:()=>[3,4,0],orbitTarget:()=>[0,0,0],unit:v=>v.map(x=>x/Math.hypot(...v)),
    dot:(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),visibilityCache:{original:true},
    previewMaterialFromMaps:()=>({}),previewPlaneAspect:()=>1,
    makeMesh:type=>({type}),displaceMesh:mesh=>mesh,drawMesh:capture=>capture,
  });
  const src=read("src/editor/maps.js"),gl=read("src/preview/webgl.js");
  vm.runInContext(gl.slice(gl.indexOf("function matMultiply"),gl.indexOf("function lookAt"))+
    "function lookAt(){return orthographic(-1,1,-1,1,.05,16)}\n"+
    src.slice(src.indexOf("function linkedLighting"),src.indexOf("async function prepareLinkedLighting")),ui);
  const bake=()=>ui.renderLinkedTexture({w:256,h:128},null,ui.linkedLighting());
  const camera=bake();
  assert.equal(camera.bake.mesh.type,"floorPlane");
  assert.equal(camera.skybox,false);
  assert.equal(camera.transparent,true);
  assert.equal(camera.bake.post.vignette,0);
  assert.equal(camera.bake.post.tone,2);
  assert.deepEqual([...camera.bake.camera.orthoDirection],[.6,.8,0]);
  controls.litEffects="all";
  controls.litReflection="front";
  const front=bake();
  assert.equal(front.bake.post.vignette,.5);
  assert.deepEqual([...front.bake.camera.orthoDirection],[0,1,0]);
  assert.deepEqual(front.bake.camera.mvp,camera.bake.camera.mvp);
  controls.litEffects="off";
  controls.litReflection="off";
  controls.litOrientation="wall";
  const wall=bake();
  assert.equal(wall.bake.mesh.type,"plane");
  assert.equal(wall.bake.light.studio,0);
  assert.equal(wall.post,false);
});

test("lit textures preserve cutouts, wrap shadows and respect the normal convention",()=>{
  const bake=vm.runInContext("bakeLitMap",context);
  const source=read("src/editor/maps.js");
  vm.runInContext(source.slice(source.indexOf("function sampleScalar"),source.indexOf("function getMapPixels")),context);
  const m={w:64,h:1,source:{alpha:new Uint8Array(64).fill(255),rgb:new Uint8Array(192).fill(96),wrap:true},
    heightField:new Float32Array(64),normal:new Uint8Array(256),roughness:new Uint8Array(256).fill(138),
    scalars:{occlusion:new Uint8Array(64).fill(255),metallic:new Uint8Array(64),emission:new Uint8Array(64)},
    cfg:{...mapDefaults,litDirection:270,litElevation:25}};
  const color=new Uint8ClampedArray(256).fill(96);
  for(let i=0;i<64;i++){
    m.normal.set([128,180,244,255],4*i);
    color[4*i+3]=255;
  }
  color[7]=m.source.alpha[1]=0;
  color[11]=m.source.alpha[2]=82;
  m.heightField[63]=1;
  const wrapped=bake(m,color);
  assert.equal(wrapped[7],0);
  assert.equal(wrapped[11],82);
  m.source.wrap=false;
  assert.ok(bake(m,color)[0]>wrapped[0]);
  m.cfg.litDirection=0;
  const gl=bake(m,color);
  m.cfg.normalFormat="dx";
  for(let p=1;p<256;p+=4)m.normal[p]=255-m.normal[p];
  assert.deepEqual(bake(m,color),gl);
  m.scalars.emission[3]=255;
  assert.ok(bake(m,color)[12]>gl[12]);
  assert.equal(color[12],96);
});

test("fixed palettes recolor emission without changing its peak", () => {
  const source=read("src/editor/maps.js");
  const tint=vm.runInNewContext(source.slice(source.indexOf("function paletteEmissionTint"),source.indexOf("function captureMapSource"))+";paletteEmissionTint");
  const rgb=Uint8Array.from([0,102,255,200,50,50,0,0,0]);
  tint(rgb,[30,40,50,255,0,0,0,255,255,255,255,255]);
  assert.deepEqual([...rgb],[153,204,255,200,200,200,0,0,0]);
});

test("linked walls keep the opening and use the preset's color and maps",()=>{
  const W=96;
  for(const type of ["door","window"]){
    const g=validateGenerator({type,surfaceCutout:false,wallLink:{name:"Brick",generator:{type:"brick",seed:32}}});
    const wall=makeSurfaceBuffers(W), host=makeSurfaceBuffers(W);
    const child=makeProcedural(g.wallLink.generator,W,wall),pixels=makeProcedural(g,W,host);
    const plain=makeProcedural({...g,wallLink:null},W,makeSurfaceBuffers(W));
    const center=(W*W/2+W/2)*4;
    assert.deepEqual(pixels.slice(center,center+4),plain.slice(center,center+4));
    assert.deepEqual(pixels.slice(0,4),child.slice(0,4));
    assert.equal(host.roughness[0],wall.roughness[0]);
    assert.ok(Math.abs((host.height[0]-.5)*host.heightCalibration.range-(wall.height[0]-.5)*wall.heightCalibration.range)<1e-6);
    assert.deepEqual(JSON.parse(JSON.stringify(validateGenerator(g).wallLink)),JSON.parse(JSON.stringify(g.wallLink)));
  }
});
test("a surface finish leaves the linked wall and its own overrides independent",()=>{
  const W=64;
  for (const type of ["door","window"]) {
    const g=validateGenerator({type,surfaceCutout:false,surfaceFinish:{all:{roughness:15,metallic:100}},
      wallLink:{generator:{type:"brick",surfaceFinish:{all:{roughness:82,metallic:0}}}}});
    const s=makeSurfaceBuffers(W);
    makeProcedural(g,W,s);
    assert.ok(Math.abs(s.roughness[0]-.82)<1e-6);
    assert.equal(s.metallic[0],0);
    assert.equal(s.baseMaterialId[0],0);
    const center=(W/2)*W+W/2;
    assert.ok(Math.abs(s.roughness[center]-.15)<1e-6);
    assert.equal(s.metallic[center],255);
  }
});
test("placed hardware moves with maps, including worker and checkpoint renders",()=>{
  const W=128;
  const g=validateGenerator({type:"brick",layers:[{type:"placed",link:{name:"Rocker",size:32,x:25,generator:{type:"electrical",surfacePattern:"rocker",layers:[{type:"placed"}]}}}]});
  assert.equal(g.layers[0].link.generator.layers.length,0);
  const {layerCheckpoint}=vm.runInContext("({layerCheckpoint})",context);
  let old, reply;
  const self={postMessage:data=>{reply=data;}};
  vm.runInNewContext(generatorSource(),{self});
  for(const pos of [25,75,0]){
    g.layers[0].enabled=pos!==0;
    g.layers[0].link.x=pos;
    const ck=layerCheckpoint(g,W,old), sf=makeSurfaceBuffers(W), ref=makeSurfaceBuffers(W);
    const pixels=makeProcedural(g,W,sf,0,W,null,ck);
    assert.equal(hash(pixels),hash(makeProcedural(g,W,ref)));
    for(const key of ["height","metallic","emission","roughness","contactShadow"]) if(ref[key])
      assert.deepEqual(sf[key],ref[key]);
    const lit=sf.emission.findIndex(x=>x>0);
    assert.deepEqual(sf.placementId,ref.placementId);
    if(pos) {
      assert.equal(sf.placementId[lit],1);
      assert.equal(sf.placementId[0],0);
    } else assert.equal(sf.placementId,undefined);
    if(pos) assert.ok(lit>=0 && Math.abs(lit%W-pos*W/100)<W*.16);
    else assert.equal(lit,-1);
    self.onmessage({data:{g,W,start:0,end:W}});
    assert.ifError(reply.error);
    assert.equal(hash(reply.rgba),hash(pixels));
    old=ck;
  }
});

test("editing an embedded generator preserves placement, siblings and the root through history",()=>{
  const root=validateGenerator({type:"door",wallLink:{generator:{type:"brick"}},layers:[
    {type:"placed",link:{name:"Switch",generator:{type:"electrical"},x:15}},
    {type:"placed",link:{name:"Pull",generator:{type:"hardware"}}},
  ]});
  const nodes=new Map();
  const ui=vm.createContext({
    gen:root,selectedLayer:0,editingLayer:true,layerSerial:2,materials,
    $:id=>{
      if (!nodes.has(id)) nodes.set(id,{classList:{toggle(){}},focus(){},setAttribute(){}});
      return nodes.get(id);
    },
    historyCommit(){},updateGenControls(){},setGenPage(){},openLayer(){},
  });
  vm.runInContext(read("src/editor/connections.js"),ui);
  ui.editConnection(false);
  assert.equal(ui.gen.type,"electrical");
  ui.gen={...ui.gen,surfacePattern:"italy",base:"#ff0022"};
  ui.syncConnectionEdit();
  const restored=validateGenerator(ui.projectGenerator());
  ui.bindConnection(restored);
  assert.equal(ui.gen.surfacePattern,"italy");
  assert.equal(ui.resolvePlacement(-1),null);
  assert.equal(ui.gen.type,"electrical");
  assert.equal(ui.resolvePlacement(0),restored.layers[0]);
  assert.equal(ui.gen.type,"door");
  assert.equal(ui.selectedLayer,0);
  assert.equal(ui.gen.layers[0].link.x,15);
  assert.equal(ui.gen.layers[0].link.generator.base,"#ff0022");
  assert.equal(ui.gen.layers[1].link.generator.type,"hardware");
  ui.editConnection(true);
  ui.gen.seed=910;
  assert.equal(ui.resolvePlacement(1),restored.layers[1]);
  assert.equal(ui.gen.wallLink.generator.seed,910);
  assert.equal(ui.gen.layers[0].link.generator.surfacePattern,"italy");
});

test("wall transforms round-trip angled perspective and orthographic drags with relief and repeats",()=>{
  const vertices=new Float32Array(4*11);
  for (let i=0;i<4;i++) vertices.set([i%2?1:-1,i>1?.5:-.5,.125],i*11);
  const mesh={plane:true,vertices,indices:[0,1,3,0,3,2],groups:[{uvWidth:2,uvHeight:1}]};
  const canvas={getBoundingClientRect:()=>({left:30,top:40,width:640,height:480})};
  const area={getBoundingClientRect:()=>({left:10,top:10})};
  for (const perspective of [0,.4]) for (const repeat of [1,3]) {
    const mvp=[.8,.1,0,perspective, .1,.9,0,-perspective, .4,0,1,0, 0,0,0,1];
    const ui=vm.createContext({geometryCache:{mesh},meshState:{repeat},$:()=>canvas,cameraProjection:()=>({mvp})});
    vm.runInContext(read("src/editor/connections.js"),ui);
    const transform=ui.wallTransform(area,{x:50,y:50});
    assert.deepEqual([...transform.screen(50,50)].map(Math.round),[356,270]);
    for (const [x,y] of [[0,0],[45,58],[99,13],[100,100]]) {
      const [u,v]=transform.local(...transform.screen(x,y));
      assert.ok(Math.abs(u-x)<1e-6 && Math.abs(v-y)<1e-6);
    }
  }
});

test("floor and cube placement handles follow the clicked face and vertical repeat",()=>{
  const src=read("src/preview/geometry.js");
  const canvas={getBoundingClientRect:()=>({left:0,top:0,width:400,height:400})};
  const ui=vm.createContext({$:()=>canvas,meshState:{repeat:2}});
  vm.runInContext(read("src/engine/math.js")+
    src.slice(src.indexOf("const cross ="),src.indexOf("const sceneDefinitions"))+
    src.slice(src.indexOf("function reliefGridAxis"),src.indexOf("const neutralMaterial"))+
    "function isScene(){return false} function isComplex(){return false}",ui);
  vm.runInContext(read("src/editor/connections.js"),ui);
  for(const type of ["cube","floorPlane"]){
    ui.meshState.type=type;
    const mesh=ui.makeMesh(type,4);
    ui.geometryCache={mesh};
    for(const [face,g] of mesh.groups.entries()){
      const mvp=[0,1,2].flatMap(i=>[...g.placementAxes.map(axis=>axis[i]*.5),0]);
      mvp.push(0,0,0,1);
      ui.cameraProjection=()=>({mvp});
      const transform=ui.wallTransform(canvas,{x:50,y:50},{face,tx:1,ty:0});
      const [x,y]=transform.screen(50,50);
      assert.ok(x>200 && y>200);
      const [u,v]=transform.local(x,y);
      assert.ok(Math.abs(u-50)<1e-6 && Math.abs(v-50)<1e-6);
    }
  }
});

test("3D picking respects cutouts, overlap, repeated tiles and the nearest displaced face",()=>{
  const ui=vm.createContext({});
  vm.runInContext(read("src/editor/connections.js"),ui);
  const vertices=[];
  for(const z of [.4,-.4]) for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]])
    vertices.push(x,y,z,0,0,1,1,0,0,(1+(z<0?x:-x))/2,(1+y)/2);
  const mesh={vertices,indices:[0,1,3,0,3,2,4,5,7,4,7,6]};
  const matrix=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  const surface={size:2,placementId:[1,2,0,1]};
  const pick=(x,y,n=1)=>ui.pickWallPlacement(mesh,matrix,x,y,n,surface);
  assert.equal(pick(-.5,.5).index,0);
  assert.equal(pick(.5,.5).index,1);
  assert.equal(pick(-.5,-.5),null);
  assert.equal(pick(1.1,0),null);
  assert.deepEqual({...pick(.25,-.25,2)},{index:0,tx:1,ty:0});
});

test("placement uses the displayed texture and keeps color sprites off data maps",()=>{
  const ui=vm.createContext({});
  vm.runInContext(read("src/editor/connections.js"),ui);
  assert.ok(ui.isTexturePlacementView("converted"));
  assert.ok(ui.isTexturePlacementView("map"));
  for (const view of ["source","compare","three"]) assert.equal(ui.isTexturePlacementView(view),false);
  assert.equal(ui.canPreviewPlacement("map","lit"),false);
  assert.ok(ui.canPreviewPlacement("converted","normal"));
  for (const mode of ["lit","unlit"]) assert.ok(ui.canPreviewPlacement("three",mode));
  for (const mode of ["normal","roughness","height","occlusion","metallic","emission","opacity","thickness","materialId","packed"])
    assert.equal(ui.canPreviewPlacement("three",mode),false);
});

test("setting comparisons isolate the selected layer and preserve the original material",()=>{
  const gen={seed:42,detail:[12],layers:[
    {type:"ivy",coverage:60},
    {type:"placed",enabled:false,link:{size:40}},
    {type:"paint",paintRoughness:34}
  ]};
  const original=structuredClone(gen);
  const ctx=vm.createContext({gen,structuredClone,selectedLayer:1,$:()=>({value:"paint"}),storedSliderValue:(_,v)=>v});
  vm.runInContext(read("src/editor/setting-help.js"),ctx);
  const sample=(id,exampleScope="layer")=>ctx.settingExample({id,dataset:{exampleScope}},75);
  const placed=sample("placement-size");
  assert.equal(placed.layers.length,2);
  assert.equal(placed.layers[0].coverage,60);
  assert.equal(placed.layers[1].enabled,true);
  assert.equal(placed.layers[1].link.size,75);
  assert.equal(sample("placement-opacity").layers[1].opacity,75);
  ctx.selectedLayer=2;
  const paint=sample("layerPaintRoughness").layers[2];
  assert.equal(paint.paintRoughness,75);
  assert.equal(paint.altRoughness,34);
  const base=sample("materialDetail0","detail");
  assert.equal(base.layers.length,0);
  assert.equal(base.detail[0],75);
  assert.equal(base.seed,42);
  assert.equal(sample("gencols","surface").cols,75);
  assert.deepEqual(gen,original);
});

test("output selection maps scaled and tiled canvas coordinates to visible placements",()=>{
  const ui=vm.createContext({});
  vm.runInContext(read("src/editor/connections.js"),ui);
  const surface={size:2,placementId:[1,2,0,1]};
  const pick=(x,y,n=1)=>ui.outputPlacementIndex(surface,x,y,n);
  assert.equal(pick(.25,.25),0);
  assert.equal(pick(.75,.25),1);
  assert.equal(pick(.25,.75),-1);
  assert.equal(pick(1,.25),-1);
  assert.equal(pick(-.1,.25),-1);
  assert.equal(pick(1.75/3,2.25/3,3),1);
});

test("wrapped placements preserve cutouts and material channels across both seams",()=>{
  const W=128;
  const g=validateGenerator({type:"brick",layers:[{type:"placed",link:{name:"Rocker",size:40,
    rotation:37,x:0,y:0,wrapEdges:true,generator:{type:"electrical",surfacePattern:"rocker"}}}]});
  const restored=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.equal(restored.layers[0].link.wrapEdges,true);
  const sf=makeSurfaceBuffers(W);
  const pixels=makeProcedural(restored,W,sf);
  for (const i of [0,W-1,W*(W-1),W*W-1]) assert.equal(sf.placementId[i],1);
  const link=restored.layers[0].link;
  link.x=link.y=100;
  const other=makeSurfaceBuffers(W);
  assert.equal(hash(makeProcedural(restored,W,other)),hash(pixels));
  for(const channel of ["height","metallic","roughness","emission","placementId"])
    assert.deepEqual(sf[channel],other[channel]);
  let response;
  const self={postMessage:r=>response=r};
  vm.runInNewContext(generatorSource(),{self});
  self.onmessage({data:{g:restored,W,start:0,end:W}});
  assert.ifError(response.error);
  assert.equal(hash(response.rgba),hash(pixels));
  link.wrapEdges=false;
  const clipped=makeSurfaceBuffers(W);
  makeProcedural(restored,W,clipped);
  assert.equal(clipped.placementId[0],0);
  assert.equal(clipped.placementId[W*W-1],1);
});

test("sixteen surface layers survive validation, serialization and rendering",()=>{
  const layers=Array.from({length:17},(_,i)=>({type:"placed",link:{name:"Switch "+i,x:10+i*5,
    size:8,generator:{type:"electrical",surfacePattern:"rocker"}}}));
  const g=validateGenerator(JSON.parse(JSON.stringify(validateGenerator({type:"brick",layers}))));
  assert.equal(g.layers.length,16);
  assert.equal(g.layers[15].link.name,"Switch 15");
  const surface=makeSurfaceBuffers(128);
  makeProcedural(g,128,surface);
  assert.ok(surface.placementId.includes(16));
});

test("motion budget coalesces draws, adapts between gestures and restores full quality", () => {
  const frames=[], timers=new Map(), draws=[];
  let id=0;
  const ui=vm.createContext({
    navigator:{deviceMemory:4}, performance:{now:()=>0},
    requestAnimationFrame:cb=>frames.push(cb),
    setTimeout:cb=>{timers.set(++id,cb);return id;},
    clearTimeout:key=>timers.delete(key),
    drawMesh:()=>draws.push(vm.runInContext("motionLimit",ui)),
  });
  vm.runInContext(read("src/render/interaction.js")+";this.request=requestViewDraw;this.budget=previewBudget",ui);
  for (let i=1;i<=26;i++) {
    ui.request(); ui.request();
    assert.equal(frames.length,1);
    frames.shift()(i*16);
  }
  assert.equal(ui.budget.limit,1024);
  assert.ok(draws.every(n=>n===768));
  assert.equal(timers.size,1);
  [...timers.values()][0]();
  assert.equal(draws.at(-1),1400);
  ui.request(); frames.shift()(1000);
  assert.equal(draws.at(-1),1024);
  for (let i=0;i<4;i++) ui.budget.sample(50);
  assert.equal(ui.budget.limit,768);
  assert.equal(vm.runInContext("motionLimit",ui),1400);
});

test("placement height offsets are physical and independent of relief",()=>{
  const w=96,g=validateGenerator({type:"brick",layers:[{type:"placed",link:{
    size:64,depth:0,generator:{type:"electrical",surfacePattern:"rocker"}}}]});
  const link=g.layers[0].link;
  assert.equal(link.offsetMM,0);
  function render(offsetMM) {
    link.offsetMM=offsetMM;
    const surface=makeSurfaceBuffers(w);
    makeProcedural(validateGenerator(JSON.parse(JSON.stringify(g))),w,surface);
    return surface;
  }
  const a=render(-10),b=render(15),i=w*w/2+w/2;
  assert.equal(a.placementId[i],1);
  assert.ok(Math.abs((b.height[i]-a.height[i])*a.heightCalibration.range-.025)<1e-6);
  assert.equal(a.height[0],b.height[0]);
  assert.deepEqual(a.roughness,b.roughness);
});

test("compute skips constrained devices and falls back without WebGL 2",()=>{
  for (const cores of [2,8]) {
    let attempts=0;
    const env=vm.createContext({
      navigator:{hardwareConcurrency:cores,deviceMemory:8},
      window:{addEventListener:(name,fn)=>fn()},
      document:{createElement:()=>({getContext:()=>{attempts++;return null;}})},
      requestIdleCallback:fn=>fn(),
    });
    vm.runInContext(read("src/render/compute.js")+";this.api=materialGPU",env);
    assert.equal(attempts,cores===2?0:1);
    assert.equal(env.api.enabled.size,0);
    assert.equal(env.api.run("gradients",512,512),null);
  }
});

test("precomputed noise strips use local indices and preserve worker material output",()=>{
  const W=96,start=23,end=67,g=validateGenerator({type:"brick",seed:3456});
  const field=vm.runInContext("periodicField",context);
  const fs=[1,2,6,7].map((k,i)=>field(g.seed+k,[4,9,12,12][i]));
  const noise=new Float32Array(W*(end-start)*4);
  for(let y=start;y<end;y++) for(let x=0;x<W;x++) for(let j=0;j<4;j++)
    noise[4*((y-start)*W+x)+j]=fs[j]((x+.5)/W,(y+.5)/W);
  let result;
  const self={postMessage:r=>result=r};
  vm.runInNewContext(generatorSource(),{self});
  self.onmessage({data:{g,W,start,end}});
  const cpu=result;
  self.onmessage({data:{g,W,start,end,noise}});
  assert.ok(!result.error);
  for(const [a,b,tolerance] of [[cpu.rgba,result.rgba,1],[cpu.surface.height,result.surface.height,1e-6]]) {
    assert.equal(a.length,b.length);
    for(let i=0;i<a.length;i++) assert.ok(Math.abs(a[i]-b[i])<=tolerance);
  }
  noise.fill(0);
  self.onmessage({data:{g,W,start,end,noise}});
  assert.notEqual(hash(cpu.rgba),hash(result.rgba));
});

test("ivy and mounted objects shade the receiver without moving it or staining the next edit",()=>{
  const w=96,checkpoint=vm.runInContext("layerCheckpoint",context);
  for(const layer of [{type:"ivy",coverage:95,markSize:65},
    {type:"placed",link:{size:48,rotation:28,generator:{type:"electrical",surfacePattern:"rocker"}}}]) {
    const g=validateGenerator({type:"door",layers:[layer]});
    const l=g.layers[0],control=l.link || l;
    const render=previous=>{
      const state=checkpoint(g,w,previous),sf=makeSurfaceBuffers(w);
      const color=makeProcedural(g,w,sf,0,w,[],state);
      return {state,sf,color};
    };
    control.contact=0;
    const off=render();
    control.contact=85;
    const on=render(off.state);
    let shaded=0;
    for(let i=0;i<w*w;i++){
      if (on.sf.contactShadow[i]<=off.sf.contactShadow[i] || on.sf.placementId?.[i]) continue;
      if(on.color[i*4]<off.color[i*4]) shaded++;
    }
    assert.ok(shaded>5,layer.type);
    assert.deepEqual(on.sf.height,off.sf.height);
    assert.deepEqual(on.sf.roughness,off.sf.roughness);
    control.contact=0;
    const reverted=render(on.state);
    assert.deepEqual(reverted.sf.contactShadow,off.sf.contactShadow);
    assert.deepEqual(reverted.color,off.color);
  }
});

test("native finishing worker processes palette, maps, displacement and shadow buffers",()=>{
  const ui=vm.createContext({});
  for(const file of [...engine,"src/render/compute.js","src/render/workers.js","src/editor/maps.js","src/preview/lighting.js"])
    vm.runInContext(read(file),ui);
  const geometry=read("src/preview/geometry.js"),palette=read("src/editor/palette.js");
  vm.runInContext(geometry.slice(geometry.indexOf("const cross ="),geometry.indexOf("const sceneDefinitions"))+
    geometry.slice(geometry.indexOf("const isComplex ="),geometry.indexOf("const approvedPropData"))+
    geometry.slice(geometry.indexOf("function reliefGridAxis"),geometry.indexOf("const neutralMaterial"))+
    geometry.slice(geometry.indexOf("function previewAux"),geometry.indexOf("let previewHeightSource"))+
    geometry.slice(geometry.indexOf("function previewPlaneAspect"),geometry.indexOf("function meshParameters"))+
    palette.slice(palette.indexOf("function topPalette"),palette.indexOf("function updatePalette"))+
    'function isCardMesh(type){return type==="crossed"}',ui);
  let result;
  const job=vm.createContext({self:{postMessage:(r,transfer)=>{result=structuredClone(r,{transfer});}},
    ImageData:class {constructor(data){this.data=data;}},
    OffscreenCanvas:class {getContext(){return this;} putImageData(im){this.im=im;} getImageData(){return this.im;}}});
  vm.runInContext(ui.nativeWorkerSource(),job);
  const w=48,surface=makeSurfaceBuffers(w);
  const rgba=makeProcedural(validateGenerator({type:"brick"}),w,surface);
  const cfg={mode:"palette",method:"diffusion",bits:4,dither:.5,scale:1,alpha:0,contrast:1,sat:1,gamma:1,bright:1};
  const colors=[[0,0,0],[255,255,255]],ref=rgba.slice();
  ui.process(ref,w,w,cfg,colors);
  const params={type:"plane",q:8,amount:.16,repeat:1,mappedInfluence:1};
  job.self.onmessage({data:{generated:{rgba,surface},w,h:w,config:cfg,palette:colors,mapConfig:mapDefaults,
    kernels:[],params,light:{dir:[0,0,1],shadowStrength:1,aoStrength:1}}});
  assert.equal(hash(result.pixels),hash(ref));
  assert.equal(result.stats.count,2);
  assert.equal(result.maps.aux.length,w*w*4);
  const mesh=result.maps.preparedMesh.mesh;
  assert.equal(mesh.baked.values.length,mesh.vertices.length/11*5);
  assert.equal(result.fields.geometry,result.generated.surface.height);
});

test("Substance graphs only reference packaged maps and expose connected controls", () => {
  const ui = vm.createContext({});
  vm.runInContext(read("src/export/substance.js"), ui);
  const kinds = ["albedo", "normal", "height", "roughness", "metallic", "occlusion"];
  for (const channels of [kinds, [...kinds, "opacity", "emission"]]) {
    const graph = ui.painterGraph('test&"<', channels, 2048, 1024);
    assert.equal(graph.split('<constantValueInt2 v="11 10"/>').length - 1, channels.length);
    assert.ok(!graph.includes('test&'));
    assert.deepEqual([...graph.matchAll(/<filepath v="maps\/(\w+)\.png"/g)].map(m => m[1]), channels);
    const ids = [...graph.matchAll(/<uid v="(\d+)"/g)].map(m => m[1]);
    assert.equal(new Set(ids).size, ids.length);
    for (const [, id] of graph.matchAll(/<(?:connRef|connRefOutput|rootnode|output) v="(\d+)"/g))
      assert.ok(ids.includes(id));
    for (const key of [...channels.map(k => k + "_amount"), "roughness_color", "albedo_color"]) {
      assert.ok(graph.includes('<identifier v="' + key + '"/>'));
      assert.ok(graph.includes('<constantValueString v="' + key + '"/>'));
    }
  }
});

test("Substance layer masks preserve the composite and isolate stacked adjustments", () => {
  const w=96, g=validateGenerator({type:"brick", layers:[
    {type:"ivy",coverage:90}, {type:"rust",enabled:false},
    {type:"placed",link:{size:50,generator:{type:"electrical",surfacePattern:"rocker"}}}
  ]});
  const sf=makeSurfaceBuffers(w);
  sf.layerMasks=g.layers.map(l=>l.enabled?new Uint8Array(w*w):null);
  assert.deepEqual(makeProcedural(g,w,sf),makeProcedural(g,w,makeSurfaceBuffers(w)));
  assert.equal(sf.layerMasks[1],null);
  for(const i of [0,2]){
    assert.ok(sf.layerMasks[i].some(a=>a===255));
    assert.ok(sf.layerMasks[i].some(a=>a===0));
  }
  const ui=vm.createContext({});
  vm.runInContext(read("src/export/substance.js"),ui);
  const xml=ui.painterGraph("test",["albedo","roughness","layer1_ivy","layer3_placed"]);
  for(const id of ["layer1_ivy","layer3_placed"]) {
    assert.equal(xml.split("maps/"+id+".png").length-1,1);
    for(const kind of ["albedo","roughness"]) assert.ok(xml.includes(id+"_"+kind+"_amount"));
  }
  assert.equal(xml.split('<identifier v="opacity"/>').length-1,4);
});

test("forged straps stay on timber around glazing and above kick plates", () => {
  const config=vm.runInContext("doorConfig",context);
  for(const surfacePattern of ["plank","arched","gothic"])
    for(const doorStraps of ["lily","scroll","spear"])
      for(const doorGlazingShape of ["circle","diamond","flat","round","pointed"])
        for(const doorPane of ["half","full","narrow","wide"])
          for(const size of [0,50,100]) {
            const g=validateGenerator({type:"door",surfacePattern,doorGlass:"stained",doorStraps,doorGlazingShape,doorPane,doorKick:"metal"});
            for(const i of [8,10,11,13]) g.detail[i]=size;
            const c=config(g);
            for(const {row,scale,end} of c.strapRows) {
              assert.ok(end>0 && scale>0);
              const reach=(doorStraps==="scroll"?.06:.036)*scale;
              if(c.kickHeight>.002) assert.ok(row+reach<c.B-c.frame-c.kickHeight-.004);
              const x=c.leafHalf-end-.024*scale, y=Math.max(0,Math.abs(row-c.paneCenter)-reach);
              if(doorGlazingShape==="circle") assert.ok(Math.hypot(Math.max(0,x),y)>c.paneRadius+.012);
              else if(doorGlazingShape==="diamond") assert.ok(Math.max(0,x)+y>c.paneRadius+.017);
              else assert.ok(x>c.paneHalf+.008 || row+reach<c.paneTop-.008 || row-reach>c.paneBottom+.008);
            }
          }
  const plain=config(validateGenerator({type:"door",surfacePattern:"gothic",doorGlass:"none"}));
  assert.equal(plain.strapRows[0].end,plain.strapRows[1].end);
});

test("Texture FX drag worker samples the original on each update and matches final processing", () => {
  let output;
  const worker=vm.createContext({self:{postMessage:(pixels)=>{output=pixels;}}});
  const ui=vm.createContext({
    Worker:class { constructor(code){ vm.runInContext(code,worker); } },
    Blob:class { constructor(code){ this.js=code.join(""); } },
    URL:{createObjectURL:blob=>blob.js,revokeObjectURL(){}}
  });
  for(const file of [...engine,"src/editor/effects.js"]) vm.runInContext(read(file),ui);
  ui.makeFxWorker();
  const w=48, original=makeProcedural(validateGenerator({type:"brick"}),w,makeSurfaceBuffers(w));
  const palette=[[10,18,24],[187,97,50],[225,211,197]];
  const defaults={mode:"full",bits:4,contrast:1,sat:1,gamma:1,bright:1};
  let pixels=original.slice();
  for(const effect of [{bleed:.72},{blur:.35,grain:.4,jitter:.3,seam:.1},
    {mode:"palette",method:"bayer4",dither:.7,scale:1,hue:70},{}]) {
    const config={...defaults,...effect},expected=original.slice();
    ui.process(expected,w,w,config,palette);
    worker.self.onmessage({data:{pixels,w,h:w,config,palette}});
    assert.equal(hash(output),hash(expected));
    pixels=null;
  }
});

test("mechanical mounting cuts away plates and preserves the dial",()=>{
  const w=96;
  for(const [surfacePattern,options] of Object.entries(vm.runInContext("mechanicalMounts",context))){
    for(const mounting of Object.keys(options)){
      const g=validateGenerator({type:"mechanical",surfacePattern,cols:1,rows:1,mounting});
      assert.equal(g.mounting,mounting);
      const rgba=makeProcedural(g,w,makeSurfaceBuffers(w));
      assert.equal(rgba[3],0,surfacePattern);
      assert.ok(rgba.some((v,i)=>i%4===3&&v===255),surfacePattern);
      if(surfacePattern==="gauge"){
        assert.equal(rgba[(48*w+48)*4+3],255);
        assert.equal(rgba[(48*w+87)*4+3],mounting==="bare"?0:255);
      }
    }
  }
});
test("excluded maps stay on the base for layers and mounted objects",()=>{
  const w=96;
  function sample(layers){
    const g=validateGenerator({type:"brick",layers}),s=makeSurfaceBuffers(w);
    const rgba=makeProcedural(g,w,s);
    return {s,rgba};
  }
  const base=sample([]);
  for(const layer of [{type:"rust",coverage:95},{type:"placed",link:{name:"Meter",size:82,generator:{type:"mechanical",surfacePattern:"gauge",mounting:"bezel",cols:1,rows:1}}}]){
    const {s,rgba}=sample([{...layer,excludedMaps:["height","roughness","metallic","emission","materialId","thickness"]}]);
    assert.notDeepEqual(rgba,base.rgba);
    for (const key of ["height","roughness","metallic","emission","materialId","thickness"]) assert.ok(s[key].every((v,i)=>v===base.s[key][i]),key);
    assert.ok(s.normalGeometry.some((v,i)=>v!==s.height[i]));
    const mapped=({s,rgba})=>createMaps({...s,w,h:w,geometry:s.height,microGeometry:s.microHeight,
      alpha:rgba.filter((_,i)=>i%4===3),luminance:s.height,wrap:true},mapDefaults);
    const ref=mapped(base), changed=mapped({s,rgba});
    assert.equal(hash(changed.height),hash(ref.height));
    assert.notEqual(hash(changed.normal),hash(ref.normal));
    const bare=sample([{...layer,excludedMaps:["color","opacity","normal","occlusion"]}]);
    assert.ok(bare.rgba.every((v,i)=>v===base.rgba[i]));
    assert.ok(bare.s.height.some((v,i)=>v!==bare.s.normalGeometry[i]));
    const other=mapped(bare);
    assert.equal(hash(other.normal),hash(ref.normal));
    assert.notEqual(hash(other.height),hash(ref.height));
  }
});

test("surface finishes target original IDs before objects and survive incremental rendering",()=>{
  const w=96, checkpoint=vm.runInContext("layerCheckpoint",context);
  const g=validateGenerator({type:"brick",surfaceFinish:{all:{roughness:23,metallic:100},2:{metallic:0,emission:80}},
    layers:[{type:"placed",mapValues:{emission:100,metallic:0},link:{size:40,generator:{type:"electrical",surfacePattern:"rocker"}}}]});
  const copy=validateGenerator(JSON.parse(JSON.stringify(g)));
  assert.deepEqual(copy.surfaceFinish,g.surfaceFinish);
  assert.deepEqual(copy.layers[0].mapValues,g.layers[0].mapValues);
  const render=previous=>{
    const state=checkpoint(g,w,previous),s=makeSurfaceBuffers(w);
    const pixels=makeProcedural(g,w,s,0,w,[],state);
    return {state,s,pixels};
  };
  const {s,state,pixels}=render();
  const joint=s.baseMaterialId.findIndex((id,i)=>id===2&&!s.placementId[i]);
  const base=s.baseMaterialId.findIndex((id,i)=>id===1&&!s.placementId[i]);
  const center=w*w/2+w/2;
  assert.equal(s.metallic[joint],0);
  assert.equal(s.emission[joint],204);
  assert.equal(s.metallic[base],255);
  assert.ok(Math.abs(s.roughness[base]-.23)<1e-6);
  assert.equal(s.metallic[center],0);
  assert.equal(s.emission[center],255);
  g.layers[0].mapValues.emission=0;
  const next=render(state);
  assert.equal(next.s.emission[center],0);
  assert.deepEqual(next.s.baseMaterialId,s.baseMaterialId);
  assert.deepEqual(next.pixels,pixels);
  delete g.surfaceFinish;
  delete g.layers[0].mapValues;
  assert.deepEqual(render(next.state).pixels,pixels);
});
test("optional layer values respect masks, opacity and per-map influence",()=>{
  const w=64;
  function render(layer){
    const s=makeSurfaceBuffers(w);
    const pixels=makeProcedural(validateGenerator({type:"brick",layers:[layer]}),w,s);
    return {s,pixels};
  }
  const layer={type:"rust",coverage:88,opacity:70,mapValues:{emission:100,metallic:100}};
  const full=render(layer),partial=render({...layer,mapStrength:{emission:30},excludedMaps:["metallic"]});
  assert.ok(full.s.emission.some(v=>v>30));
  assert.ok(full.s.emission.every(v=>v<=179));
  assert.ok(partial.s.emission.every((v,i)=>Math.abs(v-full.s.emission[i]*.3)<=1));
  assert.ok(partial.s.metallic.every(v=>!v));
  assert.deepEqual(full.pixels,partial.pixels);
});

test("layer channel percentages interpolate relief and finish independently of color",()=>{
  const w=64;
  const render=layers=>{
    const g=validateGenerator({type:"brick",layers});
    const s=makeSurfaceBuffers(w);
    const rgba=makeProcedural(g,w,s);
    return {s,rgba};
  };
  const base=render([]).s;
  for(const item of [{type:"rust",coverage:95},{type:"placed",link:{name:"Gauge",size:80,
      generator:{type:"mechanical",surfacePattern:"gauge",mounting:"bezel",cols:1,rows:1}}}]){
    const full=render([item]);
    const {s,rgba}=render([{...item,mapStrength:{normal:30,roughness:55,metallic:20}}]);
    assert.equal(hash(rgba),hash(full.rgba));
    assert.equal(hash(s.height),hash(full.s.height));
    const baseline=base.heightCalibration.range/s.heightCalibration.range;
    assert.ok(s.normalGeometry.every((v,i)=>Math.abs(v-(.5+(base.height[i]-.5)*baseline)*.7-s.height[i]*.3)<1e-6));
    assert.ok(s.roughness.every((v,i)=>Math.abs(v-base.roughness[i]*.45-full.s.roughness[i]*.55)<1e-6));
    assert.ok(s.metallic.every((v,i)=>Math.abs(v-base.metallic[i]*.8-full.s.metallic[i]*.2)<=1));
    const off=render([{...item,mapStrength:{normal:0,height:0,color:0}}]);
    assert.equal(hash(off.s.height),hash(base.height));
    assert.equal(hash(off.rgba),hash(render([]).rgba));
  }
});
