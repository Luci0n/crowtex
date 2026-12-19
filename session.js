"use strict";

// Small edit journals are synchronous so refresh/pagehide can flush them.
// Imported images and pinned material buffers live in IndexedDB, outside the journal.
const APP_VERSION=document.querySelector('meta[name="crowtex-version"]').content,SESSION_KEY="crowtex.session.v1",SESSION_BACKUP_KEY="crowtex.session.backup.v1";
const sessionInitialState=captureMaterialState();
let sessionReady=false,sessionWritable=true,sessionTimer=0,sessionLastSignature="",sessionLastSaved=0;
let originalImport=null;
let sessionSourceRevision=0,sessionSourceBlob=null,sessionSourcePending=false;
let sessionAssets=null,sessionAssetWrite=null,sessionDatabase=null,sessionErrorShown=false;

function sessionStatus(message,state="saved"){
 const node=$("sessionStatus");node.textContent=message;node.dataset.state=state;
}
function sessionError(message){
 sessionStatus(message,"error");if(!sessionErrorShown){sessionErrorShown=true;notify(message);}
}
function openSessionDatabase(){
 if(sessionDatabase)return sessionDatabase;
 sessionDatabase=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(Error("Image storage is unavailable"));return;}
  const request=indexedDB.open("crowtex-workspace-v1",1);
  request.onupgradeneeded=()=>request.result.createObjectStore("assets");
  request.onsuccess=()=>{const db=request.result;db.onversionchange=()=>{db.close();sessionDatabase=null;};resolve(db);};
  request.onerror=()=>reject(request.error||Error("Storage could not open"));
  request.onblocked=()=>reject(Error("Close other CrowTex tabs to finish opening storage"));
 });
 return sessionDatabase;
}
async function sessionAssetTransaction(mode,action){
 const db=await openSessionDatabase();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction("assets",mode),request=action(tx.objectStore("assets"));
  tx.oncomplete=()=>resolve(request?.result);tx.onerror=()=>reject(tx.error||Error("Image storage failed"));tx.onabort=()=>reject(tx.error||Error("Image storage was interrupted"));
 });
}
function sessionFingerprint(){return [genActive?null:sessionSourceRevision,scenePins.wall,scenePins.floor];}
function sameSessionAssets(a,b){return !!a&&a.length===b.length&&a.every((v,i)=>v===b[i]);}
function sessionPinData(material){
 if(!material)return null;
 return Object.fromEntries(["w","h","albedo","normal","roughness","height","aux","flip","name","glassProfile","hasGlazing"].map(key=>[key,material[key]]));
}
function validSessionPin(pin){
 if(!pin)return null;
 if(!Number.isInteger(pin.w)||!Number.isInteger(pin.h)||pin.w<1||pin.h<1||pin.w>2048||pin.h>2048)throw Error("Invalid pinned material size");
 for(const key of ["albedo","normal","roughness","height"])if(!ArrayBuffer.isView(pin[key])||pin[key].BYTES_PER_ELEMENT!==1||pin[key].length!==pin.w*pin.h*4)throw Error("Invalid pinned material data");
 return pin;
}
function captureSession(){
 const state=captureMaterialState();
 // Number/text fields may not have blurred before the user refreshes.
 const target=activeConnection(state.generator)?.generator ?? state.generator;
 if(genActive)Object.assign(target,validateGenerator({...gen,seed:$("genSeed").value,decalText:$("decalText").value,decalSubtext:$("decalSubtext").value}));
 if(editingLayer&&target.layers[selectedLayer]&&target.layers[selectedLayer].type!=="placed")target.layers[selectedLayer].name=$("layerName").value.trim().slice(0,36)||layerDefaults[target.layers[selectedLayer].type].name;
 return {version:1,state,source:{name:filename,width:originalW,height:originalH},ui:{panel:activePanel,view:$("previews").dataset.view,tile:e.tile.checked,zoom:e.zoom.value,genPage,previewTab,mapTab,mapReturnView,selectedLayer:connectionEdit?.index ?? selectedLayer,editingLayer:connectionEdit ? !connectionEdit.wall : editingLayer,camera:{pan:panOffset.slice(),mode:meshState.cameraMode,pos:meshState.walkPos.slice(),walkYaw:meshState.walkYaw,walkPitch:meshState.walkPitch,yaw:meshState.yaw,pitch:meshState.pitch,distance:meshState.distance,spin:meshState.spin}},assetKey:null};
}
function writeSessionJournal(snapshot){
 const signature=JSON.stringify(snapshot);if(signature===sessionLastSignature)return true;
 const saved={...snapshot,savedAt:Date.now()};
 try{
  const previous=localStorage.getItem(SESSION_KEY);
  if(previous){try{parseSession(previous);localStorage.setItem(SESSION_BACKUP_KEY,previous);}catch{/* Preserve the last valid backup if the primary journal was damaged. */}}
  localStorage.setItem(SESSION_KEY,JSON.stringify(saved));
  sessionLastSignature=signature;sessionLastSaved=saved.savedAt;sessionErrorShown=false;
  sessionStatus("Saved locally · "+new Date(sessionLastSaved).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"}));return true;
 }catch{sessionError("Autosave unavailable. Export a preset to keep your work.");return false;}
}
function persistSession(){
 clearTimeout(sessionTimer);if(!sessionReady||!sessionWritable)return Promise.resolve(false);
 const fingerprint=sessionFingerprint(),needsAssets=fingerprint.some(v=>v!==null);
 if(!needsAssets){const snapshot=captureSession();return Promise.resolve(writeSessionJournal(snapshot));}
 if(sessionAssets&&sameSessionAssets(sessionAssets.fingerprint,fingerprint)){
  const snapshot=captureSession();snapshot.assetKey=sessionAssets.key;return Promise.resolve(writeSessionJournal(snapshot));
 }
 if(sessionSourcePending){sessionStatus("Saving imported image…","saving");return Promise.resolve(false);}
 if(!genActive&&!sessionSourceBlob){sessionError("Imported image could not be autosaved. Export it before closing.");return Promise.resolve(false);}
 if(sessionAssetWrite)return sessionAssetWrite.then(()=>persistSession());
 sessionStatus("Saving images and materials…","saving");
 const key=crypto.randomUUID?.()||Date.now()+"-"+Math.random(),record={original:genActive?null:originalImport,source:genActive?null:sessionSourceBlob,pins:{wall:sessionPinData(scenePins.wall),floor:sessionPinData(scenePins.floor)}};
 sessionAssetWrite=sessionAssetTransaction("readwrite",store=>store.put(record,key)).then(()=>{sessionAssets={key,fingerprint};return true;}).catch(()=>{sessionError("Image autosave unavailable. Export your work before closing.");return false;});
 return sessionAssetWrite.then(async ok=>{
  sessionAssetWrite=null;if(!ok)return false;
  const saved=await persistSession();if(saved)cleanupSessionAssets();return saved;
 });
}
async function cleanupSessionAssets(){
 try{
  const keep=new Set([SESSION_KEY,SESSION_BACKUP_KEY].map(key=>JSON.parse(localStorage.getItem(key)||"null")?.assetKey).filter(Boolean));
  await sessionAssetTransaction("readwrite",store=>{const request=store.openCursor();request.onsuccess=()=>{const cursor=request.result;if(cursor){if(!keep.has(cursor.key))cursor.delete();cursor.continue();}};return null;});
 }catch{/* Cleanup can be retried after the next successful save. */}
}
function queueSessionSave(){
 if(!sessionReady||!sessionWritable)return;
 clearTimeout(sessionTimer);sessionTimer=setTimeout(persistSession,300);
}
function sessionSourceChanged(){
 sessionSourceRevision++;sessionSourceBlob=null;sessionSourcePending=true;
 const revision=sessionSourceRevision;sessionStatus("Saving imported image…","saving");
 source.toBlob(blob=>{if(revision!==sessionSourceRevision)return;sessionSourcePending=false;sessionSourceBlob=blob;if(!blob){sessionError("Image autosave failed. Export it before closing.");return;}persistSession();},"image/png");
}
function parseSession(raw){
 if(!raw)return null;
 const saved=JSON.parse(raw);
 if(saved.version!==1||!saved.state||typeof saved.state.generated!=="boolean"||!Number.isFinite(saved.savedAt))throw Error("Unrecognized session");
 const normalized=normalizePreset({format:"crowtex-material",version:1,name:"Recovered session",state:saved.state}).state;
 normalized.generated=saved.state.generated;
 if(!normalized.generated&&typeof saved.assetKey!=="string")throw Error("Imported image reference is missing");
 return {...saved,state:normalized,ui:saved.ui&&typeof saved.ui==="object"?saved.ui:{},assetKey:typeof saved.assetKey==="string"?saved.assetKey:null};
}
async function decodeSessionImage(blob){
 if(!(blob instanceof Blob)||blob.type!=="image/png")throw Error("Imported image is missing");
 const url=URL.createObjectURL(blob);
 try{return await new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>resolve(image);image.onerror=()=>reject(Error("Imported image could not be read"));image.src=url;});}finally{URL.revokeObjectURL(url);}
}
async function restoreSession(saved,portable=null){
 const assets=portable??(saved.assetKey?await sessionAssetTransaction("readonly",store=>store.get(saved.assetKey)):null);
 if(saved.assetKey&&!assets)throw Error("Saved images are missing");
 const pins={wall:validSessionPin(assets?.pins?.wall),floor:validSessionPin(assets?.pins?.floor)};
 const image=saved.state.generated?null:await decodeSessionImage(assets?.source);
 if(image){
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth>2048||image.naturalHeight>2048)throw Error("Invalid saved image dimensions");
  source.width=image.naturalWidth;source.height=image.naturalHeight;source.getContext("2d").drawImage(image,0,0);
  originalImport=assets.original??null;sessionSourcePending=false;sessionSourceBlob=assets.source;sessionSourceRevision++;generatedSurface=null;
 }
 scenePins=pins;
 originalW=Math.round(safeNum(saved.source?.width,source.width,1,100000));originalH=Math.round(safeNum(saved.source?.height,source.height,1,100000));
 filename=typeof saved.source?.name==="string"?saved.source.name.slice(0,200):"recovered-texture";$("fileinfo").textContent=filename+".png";
 finishConnection();
 if(!saved.state.generated){gen=validateGenerator(saved.state.generator);layerSerial=Math.max(0,...gen.layers.flatMap(layer=>[layer.id,layer.maskSeed]));selectedLayer=-1;editingLayer=false;updateGenControls();}
 restoreMaterialState(saved.state);setVisibility();
 const ui=saved.ui;
 mapReturnView=null;
 e.tile.checked=ui.tile===true;assignControl(e.zoom,ui.zoom);
 if(["material","pattern","detail","layers"].includes(ui.genPage))setGenPage(ui.genPage);
 if(Object.hasOwn(mapNames,ui.mapTab))setMapTabUI(ui.mapTab);
 if(["scene","surface","relief","light","post"].includes(ui.previewTab))setPreviewTab(ui.previewTab);
 const panels=[...document.querySelectorAll("button[data-panel]")].map(node=>node.dataset.panel);
 if(panels.includes(ui.panel))selectPanel(ui.panel);
 if(["source","converted","compare","map","three"].includes(ui.view))selectView(ui.view);
 if(ui.panel==="maps"){
  const key=ui.mapReturnView;
  mapReturnView=Object.hasOwn(mapNames,key)||["source","compare","converted","three"].includes(key)
    ? key : (key===undefined && ui.view==="map" ? "converted" : null);
 }
 if(ui.editingLayer&&Number.isInteger(ui.selectedLayer)&&ui.selectedLayer>=0&&ui.selectedLayer<gen.layers.length)openLayer(ui.selectedLayer);
 const camera=ui.camera||{};meshState.yaw=safeNum(camera.yaw,.65,-10000,10000);meshState.pitch=safeNum(camera.pitch,.32,-Math.PI/2,Math.PI/2);meshState.distance=safeNum(camera.distance,4.1,.3,30);meshState.spin=camera.spin===true;$("meshSpin").checked=meshState.spin;
 panOffset=Array.isArray(camera.pan)&&camera.pan.length===3?camera.pan.map(v=>safeNum(v,0,-100,100)):[0,0,0];
 if(camera.mode==="walk"&&isScene(meshState.type)&&ui.view==="three"&&Array.isArray(camera.pos)&&camera.pos.length===3){
  setCameraMode("walk");meshState.walkPos=camera.pos.map(v=>safeNum(v,0,-100,100));meshState.walkYaw=safeNum(camera.walkYaw,Math.PI,-10000,10000);meshState.walkPitch=safeNum(camera.walkPitch,0,-1.57,1.57);
 }else if(meshState.cameraMode==="walk")setCameraMode("orbit");
 syncCameraTools();syncScenePins();resetMaterialHistory();
 sessionAssets=saved.assetKey?{key:saved.assetKey,fingerprint:sessionFingerprint()}:null;
 sessionLastSaved=saved.savedAt;sessionLastSignature=JSON.stringify({...captureSession(),assetKey:saved.assetKey});
 sessionStatus("Recovered locally · "+new Date(saved.savedAt).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"}));
 if(genActive)$("fileinfo").textContent=gen.type+"-"+gen.seed+".png";
}
async function initSessionRecovery(){
 document.body.inert=true;
 try{
  let primary=null,backup=null,invalid=false;
  try{primary=localStorage.getItem(SESSION_KEY);backup=localStorage.getItem(SESSION_BACKUP_KEY);}catch{sessionWritable=false;sessionError("Autosave unavailable. Export a preset to keep your work.");return;}
  if(primary||backup)$("startupLabel").textContent="Restoring your material";
  let restored=false;
  for(const raw of [primary,backup]){if(!raw)continue;try{const saved=parseSession(raw);
    // Recovery link opens the existing work without starting the 3D renderer.
    if(new URLSearchParams(location.search).get("safePreview")==="1") saved.ui.view="converted";
    await restoreSession(saved);restored=true;break;}catch(error){invalid=true;console.warn("Session recovery",error.message);}}
  if(!restored&&invalid){sessionWritable=false;sessionError("Recovery failed. Previous save kept; use New session to start over.");}
  else if(!restored)sessionStatus("Autosave ready · stored in this browser","ready");
 }finally{
  document.body.inert=false;sessionReady=true;
  // Fresh sessions and unavailable storage still need the default preview.
  if(!queued&&!renderedTarget)render();
 }
}
async function startNewSession(){
 if(!confirm("Start a new session? Your current autosave will be replaced. Save a preset or export your work first."))return;
 if(sessionAssetWrite)await sessionAssetWrite;
 sessionWritable=false;clearTimeout(sessionTimer);sessionSourceRevision++;sessionSourcePending=false;
 try{localStorage.removeItem(SESSION_KEY);localStorage.removeItem(SESSION_BACKUP_KEY);}catch{sessionError("Cannot reset autosave in this browser.");return;}
 sessionAssets=null;originalImport=null;sessionSourceBlob=null;scenePins={wall:null,floor:null};sessionLastSignature="";
 restoreMaterialState(deepCopy(sessionInitialState),true);e.tile.checked=false;e.zoom.value="fit";meshState.yaw=.65;meshState.pitch=.32;meshState.distance=4.1;meshState.spin=false;$("meshSpin").checked=false;selectPanel("generate");setGenPage("material");selectView("converted");syncCameraTools();syncScenePins();resetMaterialHistory();sessionWritable=true;
 await persistSession();cleanupSessionAssets();$("options").open=false;notify("Started a new session");
}

// Flush the journal synchronously on navigation and mobile backgrounding.
for(const event of ["input","change","click","pointerup","keyup"])document.addEventListener(event,()=>queueMicrotask(queueSessionSave));
window.addEventListener("pagehide",persistSession);
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden")persistSession();else checkAppUpdate(false);});
const renderBeforeAutosave=render;
render=function(...args){const value=renderBeforeAutosave.apply(this,args);queueSessionSave();return value;};
$("newSession").addEventListener("click",startNewSession);

let availableAppVersion=null,lastUpdateCheck=0;
function appVersionParts(version){
 const match=/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(alpha|beta|rc)\.(0|[1-9]\d*))?$/.exec(version);
 if(!match)throw Error("Invalid release version");
 return [+match[1],+match[2],+match[3],match[4]?{alpha:0,beta:1,rc:2}[match[4]]:3,+(match[5]||0)];
}
function newerAppVersion(candidate,current){
 const a=appVersionParts(candidate),b=appVersionParts(current),index=a.findIndex((value,i)=>value!==b[i]);return index>=0&&a[index]>b[index];
}
async function checkAppUpdate(manual=false){
 if(!manual&&Date.now()-lastUpdateCheck<60000)return;lastUpdateCheck=Date.now();
 try{
  const response=await fetch("version.json?check="+Date.now(),{cache:"no-store"});if(!response.ok)throw Error("Update check unavailable");
  const info=await response.json();if(info.scheme!=="public-semver")throw Error("Unrecognized release manifest");
  if(newerAppVersion(info.version,APP_VERSION)){const first=availableAppVersion!==info.version;availableAppVersion=info.version;$("applyUpdate").hidden=false;$("applyUpdate").textContent="Save and update to "+info.version;$("appVersion").textContent="CrowTex "+APP_VERSION+" · update available";if(first)notify("Update available · open More options");}
  else if(manual){$("appVersion").textContent="CrowTex "+APP_VERSION+" · up to date";notify("CrowTex is up to date");}
 }catch{if(manual)notify("Could not check for updates. Your work stays in this browser.");}
}
$("checkUpdates").addEventListener("click",()=>checkAppUpdate(true));
$("applyUpdate").addEventListener("click",async()=>{
 if(!await persistSession()){notify("Save a preset or export your work before updating.");return;}
 const url=new URL(location.href);url.searchParams.set("v",availableAppVersion||APP_VERSION);location.replace(url.href);
});
initSessionRecovery().then(()=>checkAppUpdate(false));
