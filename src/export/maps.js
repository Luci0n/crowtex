"use strict";

function pngBytes(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(async (b) => {
      if (!b) {
        reject(new Error("PNG encoding failed"));
        return;
      }
      try {
        resolve(new Uint8Array(await b.arrayBuffer()));
      } catch (e) {
        reject(e);
      }
    }, "image/png"),
  );
}
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let bit = 0; bit < 8; bit++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes) {
  let c = 0xffffffff;
  for (const v of bytes) c = crcTable[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function makeMaterialZip(files) {
  const encoder = new TextEncoder(),
    chunks = [],
    directory = [];
  let offset = 0,
    centralSize = 0;
  for (const [name, bytes] of files) {
    const nm = encoder.encode(name),
      crc = crc32(bytes),
      local = new Uint8Array(30 + nm.length),
      lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x800, true);
    lv.setUint16(12, 33, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, bytes.length, true);
    lv.setUint32(22, bytes.length, true);
    lv.setUint16(26, nm.length, true);
    local.set(nm, 30);
    const central = new Uint8Array(46 + nm.length),
      cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x800, true);
    cv.setUint16(14, 33, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, bytes.length, true);
    cv.setUint32(24, bytes.length, true);
    cv.setUint16(28, nm.length, true);
    cv.setUint32(42, offset, true);
    central.set(nm, 46);
    chunks.push(local, bytes);
    directory.push(central);
    offset += local.length + bytes.length;
    centralSize += central.length;
  }
  const end = new Uint8Array(22),
    dv = new DataView(end.buffer);
  dv.setUint32(0, 0x06054b50, true);
  dv.setUint16(8, files.length, true);
  dv.setUint16(10, files.length, true);
  dv.setUint32(12, centralSize, true);
  dv.setUint32(16, offset, true);
  return new Blob([...chunks, ...directory, end], { type: "application/zip" });
}
async function rawRGBApng(pixels, w, h) {
  const raw = new Uint8Array(h * (1 + w * 4));
  for (let y = 0; y < h; y++) raw.set(pixels.subarray(y * w * 4, (y + 1) * w * 4), y * (1 + w * 4) + 1);
  return encodeRawPNG(raw, w, h, 8, 6);
}
async function calibratedHeightPNG(m) {
  const stride = 1 + m.w * 4,
    raw = new Uint8Array(m.h * stride),
    view = new DataView(raw.buffer);
  for (let y = 0; y < m.h; y++)
    for (let x = 0; x < m.w; x++) {
      const pixel = y * m.w + x,
        offset = y * stride + 1 + x * 4;
      view.setUint16(offset, Math.round(m.heightField[pixel] * 65535));
      view.setUint16(offset + 2, m.source.alpha[pixel] * 257);
    }
  const { width, height, range } = m.calibration;
  return encodeRawPNG(
    raw,
    m.w,
    m.h,
    16,
    4,
    new TextEncoder().encode(
      "CrowTex Height\0Width " +
        width.toFixed(4) +
        " m; height " +
        height.toFixed(4) +
        " m; black to white " +
        range +
        " m; reference surface at 0.5.",
    ),
  );
}
async function encodeRawPNG(raw, w, h, depth, colorType, metadata) {
  let compressed;
  if (typeof CompressionStream !== "undefined")
    compressed = new Uint8Array(
      await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream("deflate"))).arrayBuffer(),
    );
  else {
    const pieces = [new Uint8Array([0x78, 0x01])];
    let a = 1,
      b = 0;
    for (let off = 0; off < raw.length; off += 65535) {
      const n = Math.min(65535, raw.length - off),
        head = new Uint8Array([off + n === raw.length ? 1 : 0, n & 255, n >>> 8, ~n & 255, (~n >>> 8) & 255]);
      const part = raw.subarray(off, off + n);
      pieces.push(head, part);
      for (const v of part) {
        a = (a + v) % 65521;
        b = (b + a) % 65521;
      }
    }
    pieces.push(new Uint8Array([b >>> 8, b & 255, a >>> 8, a & 255]));
    compressed = new Uint8Array(await new Blob(pieces).arrayBuffer());
  }
  const chunk = (type, bytes) => {
    const out = new Uint8Array(bytes.length + 12),
      dv = new DataView(out.buffer);
    dv.setUint32(0, bytes.length);
    out.set(new TextEncoder().encode(type), 4);
    out.set(bytes, 8);
    dv.setUint32(out.length - 4, crc32(out.subarray(4, out.length - 4)));
    return out;
  };
  const ihdr = new Uint8Array(13),
    dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr[8] = depth;
  ihdr[9] = colorType;
  const chunks = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr)];
  if (metadata) chunks.push(chunk("tEXt", metadata));
  chunks.push(chunk("IDAT", compressed), chunk("IEND", new Uint8Array(0)));
  return new Uint8Array(await new Blob(chunks).arrayBuffer());
}
async function mapPNGBytes(m, kind) {
  if(kind==="lit")await prepareLinkedLighting();
  if (kind === "packed") return rawRGBApng(getMapPixels(m, kind), m.w, m.h);
  if (kind === "height" && m.calibration) return calibratedHeightPNG(m);
  const canvas = getMapCanvas(m, kind),
    bytes = await pngBytes(canvas);
  if (m.w * m.h > 512 * 512 && mapTab !== kind) {
    delete m.canvases[kind];
    canvas.width = canvas.height = 1;
    if (!["height", "normal", "roughness"].includes(kind)) delete m[kind];
  }
  return bytes;
}
function mapFileName(kind) {
  return (
    filename +
    "-" +
    kind +
    (kind === "normal" ? "-" + $("normalFormat").value : kind === "packed" ? "-" + $("packPreset").value : "") +
    "-" +
    result.width +
    "x" +
    result.height +
    ".png"
  );
}
async function exportMap(kind) {
  if (!(await ensureFullRender())) return;
  const maps = getMaps();
  if (!maps) return;
  try {
    download(new Blob([await mapPNGBytes(maps, kind)], { type: "image/png" }), mapFileName(kind));
  } catch (err) {
    console.error(err);
    notify("Map export failed");
  }
}

let mapExportBusy = false;
function selectedExportMaps() {
  if(["gif","webp"].includes($("materialFormat").value))return [$("animationMap").value];
  return mapKinds.filter((kind) => $("exportUse_" + kind).checked);
}
function syncMapExport(save = false) {
  scheduleMapProof();
  const kinds = selectedExportMaps(),
    n = kinds.length;
  if (animationFormat()) return syncAnimationExport(kinds);
  $("mapExportStatus").textContent = mapExportBusy
    ? "Preparing native-resolution maps…"
    : n
      ? n + " PNG" + (n === 1 ? "" : "s") + " selected"
      : "Select at least one map.";
  $("downloadMapZip").disabled = mapExportBusy || !n;
  $("downloadMapZip").querySelector("span").textContent = mapExportBusy
    ? "Preparing…"
    : "Export ZIP" + (n ? " · " + n + " PNG" + (n === 1 ? "" : "s") : "");
  if (save)
    try {
      localStorage.setItem("crowtex.exportMaps", JSON.stringify(kinds));
    } catch {}
}
function showMapExport() {
  selectImageExportKind("maps");
  if (!$("exportDialog").open) $("exportDialog").showModal();
  scheduleMapProof();
}
async function exportBundle() {
  const kinds = selectedExportMaps();
  if (!kinds.length || mapExportBusy) return;
  if (animationFormat()) return exportAnimation(kinds);
  mapExportBusy = true;
  syncMapExport();
  let failure = "";
  try {
    if (!(await ensureFullRender())) {
      failure = "Render failed. Try a smaller resolution.";
      return;
    }
    const maps = kinds.some((k) => k !== "albedo") ? getMaps() : null;
    if (kinds.some((k) => k !== "albedo") && !maps) throw Error("Maps unavailable");
    const name = filename + "-material-" + result.width + "x" + result.height + ".zip",
      files = [];
    for (const kind of kinds)
      files.push([mapFileName(kind), kind === "albedo" ? await pngBytes(result) : await mapPNGBytes(maps, kind)]);
    download(makeMaterialZip(files), name);
    if (imageExportKind === "maps") $("exportDialog").close();
    notify("Material ZIP export started");
  } catch (err) {
    failure = "Material export failed. Try a smaller resolution.";
    console.error(err);
  } finally {
    mapExportBusy = false;
    syncMapExport();
    if (failure) $("mapExportStatus").textContent = failure;
  }
}

// Animation exports use the recipe itself, never the reduced 3D frame cache.
let animationWorker=null;
function animationFormat() {
  return ["sheets","sequence","gif","webp"].includes($("materialFormat").value);
}
function animationPlan(kinds) {
  const format=$("materialFormat").value, sheets=format==="sheets", count=+$("animationCount").value,
    fps=+$("animationFPS").value, w=+$("animationSize").value || +e.resolution.value;
  const requested=+$("animationColumns").value;
  if (!Number.isInteger(w) || w<1 || w>2048) return {error:"Choose a frame size up to 2048 px."};
  if (!Number.isInteger(count) || count<2 || count>120 || !Number.isFinite(fps) || fps<1 || fps>120)
    return {error:"Choose 2–120 frames and 1–120 fps."};
  if (!kinds.length) return {error:"Select at least one map."};
  if(format==="gif" || format==="webp"){
    const quality=+$("animationQuality").value,colors=+$("animationColors").value;
    if(format==="gif" && fps>50)return {error:"Choose up to 50 fps for reliable GIF playback."};
    if(format==="webp" && (!Number.isInteger(quality) || quality<1 || quality>100))
      return {error:"Choose WebP quality from 1 to 100."};
    if(w*w*count>(innerWidth<600?48:160)*1024**2)return {error:"Reduce frame size or count for this device."};
    return {format,w,count,fps,quality,colors,loop:$("animationLoop").value==="loop",
      cols:1,rows:1,pages:count,kinds};
  }
  // Keep the simultaneously live raw sheet buffers bounded. All maps share
  // page boundaries, including sheets with unused slots in the final row.
  const budget=(innerWidth<600 ? 64 : 144)*1024**2;
  const capacity=Math.max(1,Math.floor(budget/(w*w*4*kinds.length)));
  const limit=Math.min(capacity,Math.floor(8192/w),count);
  if(sheets && requested>limit) return {error:"Use automatic columns or a smaller frame size."};
  // Prefer fewer pages, then fewer empty cells, then a near-square grid.
  let cols=1,rows=1,pages=count;
  if(sheets){
    let best=Infinity;
    for(let x=requested || 1;x<=(requested || limit);x++){
      const maxRows=Math.min(Math.ceil(count/x),Math.floor(capacity/x),Math.floor(8192/w));
      const n=Math.ceil(count/(x*maxRows)),y=Math.ceil(count/(x*n));
      const score=n*1000000+(n*x*y-count)*1000+Math.abs(x-y);
      if(score<=best){best=score;cols=x;rows=y;pages=n}
    }
  }
  if(sheets && cols*rows===1) return {error:"Choose a smaller frame size, fewer maps or PNG sequence."};
  if(pages*cols*rows*w*w*4*kinds.length>3.5*1024**3)
    return {error:"This ZIP could exceed 4 GB. Reduce frames, map count or resolution."};
  return {sheets,w,count,fps,cols,rows,pages,kinds};
}
function syncAnimationExport(kinds) {
  if(animationWorker)return;
  const plan=animationPlan(kinds);
  $("animationColumnsField").hidden=$("materialFormat").value!=="sheets";
  const {error,sheets,w,count,fps,cols,rows,pages}=plan;
  $("animationSummary").textContent=error?"":w+" × "+w+" px per frame · "+(count/fps).toFixed(2)+" s"+
    (sheets?" · "+cols+" × "+rows+" grid · "+pages+" sheet"+(pages===1?"":"s")+" per map":"");
  const format=$("materialFormat").value;
  const label=format==="gif"?"GIF":format==="webp"?"WebP":"";
  $("mapExportStatus").textContent=error || (label ?
    (format==="gif"?"Indexed color and binary transparency.":"Lossy color with transparency.")+" Use PNG for exact map data." :
    pages*kinds.length+" PNG files + manifest");
  $("downloadMapZip").disabled=mapExportBusy || !!error;
  $("downloadMapZip").querySelector("span").textContent=label ? "Export animated "+label : "Export animation ZIP";
}
function stopAnimationExport(message) {
  if(!animationWorker)return;
  animationWorker.terminate();
  animationWorker=null;
  mapExportBusy=false;
  $("cancelAnimationExport").hidden=true;
  for(const el of $("mapExportPanel").querySelectorAll("input,select,button")) el.disabled=false;
  syncMapExport();
  $("mapExportStatus").textContent=message;
}

// Worker-only. Write RGBA or big-endian gray16/alpha16 directly into PNG
// scanlines so transparent packed channels survive without premultiplication.
async function bakeAnimation({data}) {
  const {g,config,palette,tile,mapConfig,w,count,fps,kinds,cols,rows,pages,sheets}=data;
  const width=w*cols,height=w*rows,stride=1+4*width, perPage=cols*rows;
  const encoder=data.format ? animatedImage(data) : null;
  const manifest={version:1,format:sheets?"sheets":"sequence",frameCount:count,fps,
    duration:count/fps,loop:true,frameWidth:w,frameHeight:w,columns:cols,rows,
    order:"row-major",origin:"top-left",normalFormat:mapConfig.normalFormat,
    packedChannels:[mapConfig.packR,mapConfig.packG,mapConfig.packB,mapConfig.packA],files:[]};
  const files=[];
  // Finish scalar channels first so the frame can transfer to the shared
  // 3D renderer without copying its full set of typed arrays.
  const linked=kinds.includes("lit") && mapConfig.litSource==="scene";
  if(linked)kinds.push(...kinds.splice(kinds.indexOf("lit"),1));
  for(let page=0;page<pages;page++){
    const start=page*perPage,end=Math.min(start+perPage,count);
    const buffers=encoder || data.preview?[]:kinds.map(()=>new Uint8Array(stride*height));
    for(let frame=start;frame<end;frame++){
      const surface=makeSurfaceBuffers(w);
      const rgba=makeProcedural({...g,previewCycle:frame/count},w,surface);
      const source=finishPixels(rgba,w,w,surface,config,palette,tile);
      const maps={...createMaps(source,mapConfig),source,cfg:mapConfig,scalars:{}};
      if(data.preview && data.combined){
        // Wait for the renderer before generating another set of channels.
        const packet={sceneFrame:true,maps,rgba};
        await new Promise(resolve=>{
          self.onmessage=resolve;
          self.postMessage(packet,[...imageBuffers(packet)]);
        });
        continue;
      }
      manifest.calibration=maps.calibration;
      const left=(frame%cols)*w,top=Math.floor((frame-start)/cols)*w;
      for(let j=0;j<kinds.length;j++){
        const kind=kinds[j], raw=buffers[j];
        if(!data.preview && !encoder && kind==="height" && maps.calibration){
          const view=new DataView(raw.buffer);
          for(let y=0;y<w;y++) for(let x=0;x<w;x++){
            const offset=(top+y)*stride+1+4*(left+x), i=y*w+x;
            view.setUint16(offset,Math.round(maps.heightField[i]*65535));
            view.setUint16(offset+2,source.alpha[i]*257);
          }
        }else{
          let pixels;
          if(kind==="lit" && linked){
            maps.aux=previewAux(maps);
            pixels=await new Promise(resolve=>{
              self.onmessage=event=>resolve(event.data.pixels);
              const packet={litFrame:true,maps,rgba};
              self.postMessage(packet,[...imageBuffers(packet)]);
            });
          }else pixels=kind==="albedo"?rgba:kind==="lit"?bakeLitMap(maps,rgba):getMapPixels(maps,kind);
          if(data.preview){
            if(encoder) await encoder.add(pixels,frame,true);
            self.postMessage({frame,pixels},[pixels.buffer]);
          }else if(encoder) await encoder.add(pixels,frame);
          else for(let y=0;y<w;y++) raw.set(pixels.subarray(4*y*w,4*(y+1)*w),(top+y)*stride+1+left*4);
        }
      }
      self.postMessage({progress:frame+1});
    }
    if(encoder || data.preview)continue;
    for(let j=0;j<kinds.length;j++){
      const kind=kinds[j], high=kind==="height" && manifest.calibration;
      const suffix=kind==="normal"?"-"+mapConfig.normalFormat:"";
      const name=kind+"/"+kind+suffix+"_"+String(page).padStart(4,"0")+".png";
      const bytes=await encodeRawPNG(buffers[j],width,height,high?16:8,high?4:6);
      buffers[j]=null;
      files.push([name,bytes]);
      manifest.files.push({map:kind,file:name,firstFrame:start,frames:end-start,bitDepth:high?16:8});
    }
  }
  if(data.preview)return self.postMessage({complete:true,bytes:encoder?.finish().size});
  if(encoder)return self.postMessage({image:encoder.finish()});
  files.push(["animation.json",new TextEncoder().encode(JSON.stringify(manifest,null,2))]);
  self.postMessage({zip:makeMaterialZip(files)});
}
function animationWorkerSource(){
  return nativeWorkerSource()+"\n(()=>{\n"+generatorSource()+"\n"+
    "const idPalette="+JSON.stringify(idPalette)+",crcTable=Uint32Array.from("+JSON.stringify([...crcTable])+");\n"+
    [idColor,getMapPixels,bakeLitMap,crc32,encodeRawPNG,makeMaterialZip,gifCodec,animatedImage,bakeAnimation].map(fn=>fn.toString()).join("\n")+
    '\nself.onmessage=ev=>bakeAnimation(ev).catch(err=>self.postMessage({error:err.message}));})();';
}
async function exportAnimation(kinds){
  const plan=animationPlan(kinds);
  if(plan.error || !genActive || !motionKind(projectGenerator()))return;
  const material=projectGenerator();
  const name=material.type+"-"+material.seed+"-"+(plan.format ? kinds[0]+"."+plan.format : $("materialFormat").value+".zip");
  const url=URL.createObjectURL(new Blob([animationWorkerSource()],{type:"text/javascript"}));
  try{
    clearMapProof();
    const worker=animationWorker=new Worker(url);
    mapExportBusy=true;
    for(const el of $("mapExportPanel").querySelectorAll("input,select,button")) el.disabled=true;
    $("cancelAnimationExport").hidden=$("cancelAnimationExport").disabled=false;
    $("mapExportStatus").textContent="Preparing animation…";
    worker.onerror=worker.onmessageerror=()=>{
      if(worker===animationWorker)stopAnimationExport("Export failed. Try a smaller frame size.");
    };
    const mapConfig=getMapConfig();
    let lighting=null;
    if(kinds.includes("lit") && mapConfig.litSource==="scene"){
      await prepareLinkedLighting();
      if(worker!==animationWorker)return;
      lighting=linkedLighting();
    }
    worker.onmessage=({data})=>{
      if(worker!==animationWorker)return;
      if(data.litFrame){
        try{
          const canvas=renderLinkedTexture(data.maps,data.rgba,lighting);
          const pixels=canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
          worker.postMessage({pixels},[pixels.buffer]);
        }catch(err){
          stopAnimationExport("Lighting failed. "+err.message);
        }
        return;
      }
      if(data.error) return stopAnimationExport("Export failed. "+data.error);
      if(data.zip || data.image){
        download(data.image || data.zip,name);
        stopAnimationExport("");
        $("exportDialog").close();
        notify("Animation download started");
      }else $("mapExportStatus").textContent=data.progress===plan.count?"Encoding maps…":"Frame "+data.progress+" of "+plan.count;
    };
    worker.postMessage({...plan,g:material,config:getConfig(),palette:getPalette(),tile:e.tile.checked,mapConfig});
  }catch(err){
    stopAnimationExport(err.message);
    $("mapExportStatus").textContent=err.message;
  }finally{URL.revokeObjectURL(url)}
}
