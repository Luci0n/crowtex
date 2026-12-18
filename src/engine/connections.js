"use strict";

// Project files carry generator snapshots. Restrict nesting to one level so
// importing a material cannot recursively allocate more full-size render jobs.
const wallSources = ["brick","concrete","plaster","wallpaper","stone","wood","panel","tile","metal","flat","marble","plastic","checker","cobble","asphalt","leather","fabric","rubber"];
const objectSources = ["electrical","hardware","fixture","mechanical","decal","foliage","fence"];
function materialConnection(raw, wall=false) {
  const child=raw?.generator;
  if (!(wall ? wallSources : objectSources).includes(child?.type)) return null;
  const generator=validateGenerator(child,true);
  const name=String(raw.name || materials[generator.type].label).trim().slice(0,64);
  if (wall) return {generator,name,repeat:Math.round(safeNum(raw.repeat,1,1,8))};
  if (["mechanical","fence"].includes(generator.type))
    generator.surfaceCutout=raw.cutout!==false;
  return {generator,name,cutout:raw.cutout!==false,wrapEdges:raw.wrapEdges===true,
    x:safeNum(raw.x,50,0,100),y:safeNum(raw.y,50,0,100),
    size:safeNum(raw.size,32,3,100),rotation:safeNum(raw.rotation,0,-180,180),
    contact:safeNum(raw.contact,70,0,100),offsetMM:safeNum(raw.offsetMM,0,-50,50),depth:safeNum(raw.depth,100,0,200)};
}

function flatConnection(source) {
  return source.type==="decal" && !["metalSign","sign"].includes(source.surfacePattern);
}

function renderConnection(link,W,wall=false) {
  const size=wall ? 1/link.repeat : link.size/100;
  const N=Math.max(32,Math.round(W*size));
  const source={...link.generator,surfaceCutout:!wall && (link.cutout ?? true)};
  // Placement and rotation do not change the child texture. Keep a bounded
  // preview cache per worker and never retain native-size export buffers.
  const cache=renderConnection.cache ??= new Map();
  const key=N<=512 ? N+":"+JSON.stringify(source) : "";
  let data=key && cache.get(key);
  if (!data) {
    const maps=makeSurfaceBuffers(N);
    data={maps,pixels:makeProcedural(source,N,maps)};
    if (key) {
      if (cache.size>=4) cache.delete(cache.keys().next().value);
      cache.set(key,data);
    }
  }
  const {maps,pixels}=data;
  const angle=(link.rotation || 0)*Math.PI/180;
  const cs=Math.cos(angle)/size,sn=Math.sin(angle)/size;
  const flat=flatConnection(source);
  // Height samples are stored normalized to each generator's own range.
  // Decode to metres before combining them with the parent height field.
  const range=maps.heightCalibration.range;
  const extent=(Math.abs(cs)+Math.abs(sn))*size*size*.5;
  function sample(x,y) {
    const a=Math.floor((.5+x*cs+y*sn)*N),b=Math.floor((.5+y*cs-x*sn)*N);
    return a<0||b<0||a>=N||b>=N ? -1 : b*N+a;
  }
  return {maps,pixels,range,flat,
    index(u,v) {
      if(wall) return Math.floor(frac(v*link.repeat)*N)*N+Math.floor(frac(u*link.repeat)*N);
      let x=u-link.x/100,y=v-link.y/100;
      if (!link.wrapEdges) return sample(x,y);
      // Wrap in parent UV space before inverse rotation. A large rotated
      // square can reach past the nearest copy, including through cutouts.
      x-=Math.floor(x+.5);
      y-=Math.floor(y+.5);
      const i=sample(x,y);
      if (extent<=.5 || (i>=0 && pixels[i*4+3])) return i;
      if (1-Math.abs(x)<=extent) {
        const j=sample(x-Math.sign(x),y);
        if (j>=0 && pixels[j*4+3]) return j;
      }
      if (1-Math.abs(y)<=extent) return sample(x,y-Math.sign(y));
      return i;
    }
  };
}
