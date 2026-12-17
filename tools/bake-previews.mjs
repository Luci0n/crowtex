// Node 22+. Serve the repo locally and launch a dedicated Chromium with
// --remote-debugging-port=9234. Run node tools/bake-previews.mjs [site URL] [port].
import { mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const site = process.argv[2] || 'http://127.0.0.1:5186/';
const endpoint = 'http://127.0.0.1:' + (process.argv[3] || 9234);
const output = new URL('../assets/previews/', import.meta.url);
const size = 208, columns = 7, capacity = columns * 7;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((resolve,reject) => {ws.onopen=resolve;ws.onerror=reject;});
  const pending = new Map();
  let id=0;
  ws.onmessage = ({data}) => {
    const msg=JSON.parse(data), wait=pending.get(msg.id);
    if (!wait) return;
    pending.delete(msg.id);
    if(msg.error) wait.reject(Error(msg.error.message));
    else wait.resolve(msg.result);
  };
  const send=(method,params={})=>new Promise((resolve,reject)=>{
    pending.set(++id,{resolve,reject});
    ws.send(JSON.stringify({id,method,params}));
  });
  async function evaluate(expression){
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  }
  return {send,evaluate,close:()=>ws.close()};
}

// Executed inside CrowTex. Reuse its exact recipes, mesh selection and post effects.
function inventory(){
  const jobs = new Map();
  for (const folder of presetFolders.values()) {
    const cover=folderCover(folder);
    jobs.set(cover.key,cover.recipe());
  }
  for (const folder of presetFolders.values()) {
    for (const group of folder.children||[]) {
      const cover=folderCover(group);
      jobs.set(cover.key,cover.recipe());
    }
  }
  for(const id of surfaceDiscovery.keys()) jobs.set('surface:'+id,surfaceThumbnailRecipe(id));
  const add=({key,type,card})=>jobs.set(key,builtinGenerator(type,card));
  for(const entry of builtinPresetCatalog) add(entry);
  window.bakeJobs=jobs;
  return Array.from(jobs,([key,g])=>[key,JSON.stringify([g,key==='surface:glass'])]);
}

async function bake(keys,size,columns){
  const atlas=document.createElement('canvas'),tile=document.createElement('canvas');
  atlas.width=size*columns;atlas.height=size*Math.ceil(keys.length/columns);
  tile.width=tile.height=Math.round(size*1.5);
  const ctx=atlas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  for(const [i,key] of keys.entries()){
    const data=await renderPreviewRecipe(window.bakeJobs.get(key),key==='surface:glass',tile.width);
    if(!data.data.some((v,k)=>k%4===3 && v))throw Error('Empty preview '+key);
    tile.getContext('2d').putImageData(data,0,0);
    ctx.drawImage(tile,i%columns*size,Math.floor(i/columns)*size,size,size);
  }
  return atlas.toDataURL('image/webp',.91).split(',')[1];
}

const browser=await connect((await (await fetch(endpoint+'/json/version')).json()).webSocketDebuggerUrl);
const {browserContextId}=await browser.send('Target.createBrowserContext');
try {
  await mkdir(output,{recursive:true});
  async function open(){
    const {targetId}=await browser.send('Target.createTarget',{url:'about:blank',browserContextId});
    const tabs=await (await fetch(endpoint+'/json/list')).json();
    const tab=await connect(tabs.find(t=>t.id===targetId).webSocketDebuggerUrl);
    await tab.send('Page.navigate',{url:site});
    for(let i=0;i<200;i++){
      if(await tab.evaluate("typeof sessionReady!=='undefined' && sessionReady")) return tab;
      await sleep(100);
    }
    throw Error('Editor did not start');
  }
  const tabs=await Promise.all(Array.from({length:3},open));
  const inventories=await Promise.all(tabs.map(tab=>tab.evaluate('('+inventory+')()')));
  const entries={},unique=new Map(),keys=[],files=[];
  for(const [key,signature] of inventories[0]){
    if(!unique.has(signature)){unique.set(signature,keys.length);keys.push(key);}
    entries[key]=unique.get(signature);
  }
  console.log('Keys',Object.keys(entries).length,'unique images',keys.length);
  let cursor=0;
  await Promise.all(tabs.map(async tab=>{
    while(cursor<keys.length){
      const start=cursor;cursor+=capacity;
      const args=JSON.stringify([keys.slice(start,start+capacity),size,columns]);
      const data=Buffer.from(await tab.evaluate('('+bake+')(...'+args+')'),'base64');
      const file=createHash('sha256').update(data).digest('hex').slice(0,16)+'.webp';
      await writeFile(new URL(file,output),data);
      files[start/capacity]=file;
      console.log(start/capacity,file,data.length);
    }
  }));
  await writeFile(new URL('catalog.json',output),JSON.stringify({size,columns,capacity,files,entries})+'\n');
} finally {
  await browser.send('Target.disposeBrowserContext',{browserContextId});
  browser.close();
}
