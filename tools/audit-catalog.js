// Run in an isolated CrowTex page. Return thumbnails and metrics in batches.
async function auditCatalog(start,count){
 const jobs=Object.keys(materials).map(t=>[t,"Default",validateGenerator({...materials[t],type:t,seed:8241,layers:[]})]);
 for(const id of surfaceDiscovery.keys())if(id.startsWith("decal:"))jobs.push(["decal",id,surfaceThumbnailRecipe(id)]);
 for(const [t,cards] of Object.entries(builtinMaterials))for(const card of cards)jobs.push([t,card.name,builtinGenerator(t,card)]);
 const sheet=exportCanvas(1024,128*count),ctx=sheet.getContext("2d"),rows=[];
 function stats(a,step=1){
  let lo=Infinity,hi=-Infinity;
  for(let i=0;i<a.length;i+=step){if(!Number.isFinite(a[i]))throw Error("Nonfinite value");lo=Math.min(lo,a[i]);hi=Math.max(hi,a[i])}
  return [lo,hi];
 }
 for(const [type,name,g] of jobs.slice(start,start+count)){
  const row={type,name,n:start+rows.length},y=128*rows.length;rows.push(row);
  try{
   const begin=performance.now(),w=256,{surface:s,rgba:a}=await generateInWorker(g,w),small=(await generateInWorker(g,128)).rgba;
   const source={...s,w,h:w,geometry:s.height,microGeometry:s.microHeight,fittingGeometry:s.fittingHeight,luminance:Float32Array.from(s.height,(_,i)=>luma(...a.subarray(i*4,i*4+3))/255),alpha:Uint8Array.from(s.height,(_,i)=>a[4*i+3]),wrap:s.wrap??true};
   const maps={...createMaps(source,mapDefaults),source,cfg:mapDefaults,scalars:{}},ao=sampleScalar(maps,"occlusion");
   const lit=await renderMaterialThumbnail(g,false,128);
   row.ms=Math.round(performance.now()-begin);row.wrap=source.wrap;
   for(const [key,data] of Object.entries({normal:maps.normal,ao,rough:maps.roughness,height:maps.height,displacement:maps.displacement,alpha:source.alpha,lit:lit.data}))row[key]=stats(data,key==="normal"||key==="rough"||key==="height"||key==="lit"?4:1);
   row.normalY=stats(maps.normal.subarray(1),4);
   let dx=0,dy=0,xedge=0,yedge=0,scale=0;
   for(let i=0;i<w*w;i++)for(let c=0;c<4;c++){
    const k=4*i+c,x=i%w,v=i>>8;
    const d=Math.abs(a[k]-a[x?k-4:k+4*(w-1)]),e=Math.abs(a[k]-a[v?k-w*4:k+w*4*(w-1)]);
    if(x)dx+=d;else xedge+=d;if(v)dy+=e;else yedge+=e;
    if(!(x%2||v%2))scale+=Math.abs((a[k]+a[k+4]+a[k+w*4]+a[k+w*4+4])/4-small[4*((v>>1)*128+(x>>1))+c]);
   }
   row.seams=[xedge*255/(dx+w*w),yedge*255/(dy+w*w)].map(v=>+v.toFixed(2));row.scale=+(scale/(w*w)).toFixed(2);
   const [low,high]=row.displacement;
   const disp=Uint8ClampedArray.from(a,(_,i)=>i%4===3?255:high===low?128:255*(maps.displacement[i>>2]-low)/(high-low));
   const tile=exportCanvas(w,w),tc=tile.getContext("2d");
   [a,lit.data,maps.normal,ao,maps.roughness,disp].forEach((data,j)=>{
    const size=j===1?128:w;tile.width=tile.height=size;
    const pixels=j===3?Uint8ClampedArray.from(a,(_,i)=>i%4===3?255:data[i>>2]):new Uint8ClampedArray(data);
    tc.putImageData(new ImageData(pixels,size,size),0,0);ctx.drawImage(tile,j*128,y,128,128);
    if(!j)for(let u=0;u<3;u++)for(let v=0;v<3;v++)ctx.drawImage(tile,768+42*u,y+42*v,42,42);
   });
   ctx.fillStyle="white";ctx.font="11px sans-serif";ctx.fillText(row.n+" "+type,900,y+42);ctx.fillText(name,900,y+64,120);
  }catch(e){row.error=String(e)}
 }
 return {total:jobs.length,rows,image:sheet.toDataURL("image/webp",.9).split(",")[1]};
}
