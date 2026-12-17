"use strict";

function makeAggregateSampler(seed, grid, density) {
  const stones = Array.from({ length: grid * grid }, (_, index) => {
    const x = index % grid,
      y = Math.floor(index / grid),
      r = (salt) => hash2(x, y, seed + salt);
    const angle = r(3) * Math.PI * 2,
      rx = mix(0.3, 0.64, r(4)) * density,
      ry = rx * mix(0.64, 1, r(5));
    const c = Math.cos(angle),
      s = Math.sin(angle),
      a = 1 / (rx * rx),
      b = 1 / (ry * ry);
    return {
      x: mix(0.13, 0.87, r(1)),
      y: mix(0.13, 0.87, r(2)),
      xx: c * c * a + s * s * b,
      xy: 2 * c * s * (a - b),
      yy: s * s * a + c * c * b,
      tone: r(6),
      rise: mix(0.46, 1, r(7)),
    };
  });
  const sample = { distance: 0, tone: 0, rise: 0 };
  return (u, v) => {
    const px = frac(u) * grid,
      py = frac(v) * grid,
      x = Math.floor(px),
      y = Math.floor(py);
    let distance = Infinity,
      closest = null;
    for (let oy = -1; oy <= 1; oy++) {
      const row = mod(y + oy, grid) * grid;
      for (let ox = -1; ox <= 1; ox++) {
        const stone = stones[row + mod(x + ox, grid)],
          dx = px - x - ox - stone.x,
          dy = py - y - oy - stone.y;
        const d = dx * dx * stone.xx + dx * dy * stone.xy + dy * dy * stone.yy;
        if (d < distance) {
          distance = d;
          closest = stone;
        }
      }
    }
    sample.distance = distance;
    sample.tone = closest.tone;
    sample.rise = closest.rise;
    return sample;
  };
}
// Trowel passes and branching fissures live in periodic material space.
// Bin the primitives once so each worker can sample arbitrary row ranges.
function mineralMarks(seed, strokes, damage, scale) {
  const N=32, bins=Array.from({length:N*N},()=>[]);
  let index=0;
  const rand=()=>hash2(index++,83,seed+313);
  function place(x,y,angle,a,b,tone) {
    const c=Math.cos(angle),s=Math.sin(angle);
    const dx=Math.abs(a*c)+Math.abs(b*s)+.008,dy=Math.abs(a*s)+Math.abs(b*c)+.008;
    const mark={x:frac(x),y:frac(y),a,b,c,s,tone};
    for(let j=Math.floor((y-dy)*N);j<=Math.floor((y+dy)*N);j++)
      for(let i=Math.floor((x-dx)*N);i<=Math.floor((x+dx)*N);i++)
        bins[mod(j,N)*N+mod(i,N)].push(mark);
  }
  if(strokes) {
    const size=.55+scale;
    for(let i=0;i<210/(size*size);i++) {
      const a=(.047+.12*rand())*size;
      place(rand(),rand(),(rand()-.5)*2.4,a,a*(.18+.31*rand()),rand()-.5);
    }
  } else {
    // Subdivide between fixed endpoints. Every fork shares a displaced vertex
    // with its parent, including across a tile boundary.
    function fracture(x,y,dx,dy,width,level,depth) {
      const length=Math.hypot(dx,dy);
      const vertices=[[x,y]];
      function divide(x,y,X,Y,depth) {
        if(!depth) { vertices.push([X,Y]); return; }
        const t=.36+rand()*.28;
        const offset=(rand()-.5)*(depth>4 ? .43 : .28);
        const u=x+(X-x)*t-(Y-y)*offset, v=y+(Y-y)*t+(X-x)*offset;
        divide(x,y,u,v,depth-1);
        divide(u,v,X,Y,depth-1);
      }
      // Fixed subdivision per generation keeps the same path as damage grows.
      divide(x,y,x+dx,y+dy,depth);
      const last=vertices.length-1;
      let radius=level ? width : 0;
      let fork=Math.floor(last*(.14+.27*rand()));
      for(let i=1;i<=last;i++) {
        const [a,b]=vertices[i-1], [u,v]=vertices[i];
        const t=i/last;
        const taper=level ? 1-t : Math.min(1,t*3.7,(1-t)*2.7);
        const next=width*Math.sqrt(taper)*(.72+rand()*.42);
        place((a+u)/2,(b+v)/2,Math.atan2(v-b,u-a),Math.hypot(u-a,v-b)/2,radius,next);
        radius=next;
        if(i===fork && level<2 && t<.88) {
          const [px,py]=vertices[Math.max(0,i-6)];
          const angle=Math.atan2(v-py,u-px)+(rand()<.5?-1:1)*(.68+rand()*.81);
          const reach=length*(.1+.32*rand());
          fracture(u,v,Math.cos(angle)*reach,Math.sin(angle)*reach,radius*(.41+.29*rand()),level+1,depth-2);
          fork+=Math.max(2,Math.round(last*(.19+.34*rand())));
        }
      }
    }
    for(let i=0;i<Math.ceil(damage*3);i++) {
      index=i*10000;
      const angle=rand()*Math.PI*2;
      const length=(.19+damage*1.19)*(i ? .51+rand()*.42 : 1);
      const cx=frac(rand()+i*.38),cy=frac(rand()+i*.21);
      fracture(cx-Math.cos(angle)*length*.5,cy-Math.sin(angle)*length*.5,
        Math.cos(angle)*length,Math.sin(angle)*length,
        (.00046+damage*.00168)*(i ? .78 : 1)*smoothstep(0,.16,damage-i/3),0,i ? 7 : 8);
    }
  }
  return (u,v,aa,grit)=>{
    u=frac(u);v=frac(v);
    let value=0;
    const filter=aa*1.34;
    for(const m of bins[Math.floor(v*N)*N+Math.floor(u*N)]) {
      const x=u-m.x-Math.round(u-m.x),y=v-m.y-Math.round(v-m.y);
      const along=x*m.c+y*m.s,across=y*m.c-x*m.s;
      if(strokes) {
        const t=along/m.a, z=across/m.b+.32*t*t;
        const d=1-t**4-z*z+grit*.34;
        if(d>0) value=mix(value,m.tone+Math.exp(-d*12)*.37,smoothstep(0,.68,d)*.64);
      } else {
        const tail=Math.max(0,Math.abs(along)-m.a);
        if(Math.abs(across)>filter+.003 || tail>filter+.003) continue;
        const d=Math.sqrt(tail*tail+across*across);
        // Interpolate the aperture along each segment. Integrate both sides
        // of narrow fissures so subpixel branches fade without dotted gaps.
        const radius=mix(m.b,m.tone,clamp(.5+along/(2*m.a),0,1))*(1+grit*.45);
        const coverage=smoothstep(-filter,filter,d+radius)-smoothstep(-filter,filter,d-radius);
        value=Math.max(value,coverage);
      }
    }
    return value;
  };
}

function makeMineralFinish(g,W,field) {
  const {type,seed,cols,rows,surfacePattern:P}=g, plaster=type==="plaster";
  const [size,pores,damage,water,,strength=.5,coat=.35,rake=.7]=(g.detail || detailDefaults(type)).map(x=>x/100);
  const aa=.58/W, scale=Math.round(136-99*size);
  const courses=Math.max(2,2*Math.round(rows/2));
  const sand=field(50,scale),dust=field(51,237),wash=field(52,72,5),grain=field(53,159,147);
  const streak=field(54,22,Math.round(55+size*199));
  const polished=P==="honed" || P==="venetian";
  const stroke=P==="venetian" || P==="skip" || P==="limewash";
  const passes=stroke?mineralMarks(seed,true,0,size):null;
  const fractures=damage && (!plaster || P==="cracked")?mineralMarks(seed+(plaster?192:0),false,damage,size):null;
  const stones=P==="honed"?makeAggregateSampler(seed+327,Math.round(69-size*45),.98):null;
  const spalled=P==="spalled";
  const grid=Math.round(128-78*size);
  const gravel=spalled?makeAggregateSampler(seed+327,grid,1.07):null;
  const chips=spalled?makeAggregateSampler(seed+842,grid*2+3,.95):null;
  const fractureField=spalled?field(56,42,39):null;
  // Fade in sand below the pore scale as texel spacing permits. Keep both
  // grids fixed in UV space so a 2K export preserves the 1K pattern.
  const resolve=smoothstep(384,1100,W);
  const fines=resolve ? field(55,529,503) : null;
  const result={};
  return (u,v,n,m,a,f,wx,wy,tex,fb,pix)=>{
    const x=u+wx*.035+(a-.5)*.009, y=v+wy*.035+(m-.5)*.009;
    const fine=dust(u,v)-.5, grit=grain(x,y)-.5;
    const fleck=fines ? resolve*((fines(u+grit*.001,v+fine*.001)-.5)*.75+(pix-.5)*.41) : 0;
    const chip=sand(x+fine*.004,y+grit*.004)-.5;
    const mineral=chip*.51+grit*.34+fine*.38+(f-.5)*.3;
    const voids=smoothstep(.48-pores*.22,.61-pores*.22,grit*.55+fine*.4+chip*.38+fb*.25)*Math.min(1,pores*5);
    const runoff=smoothstep(.53,.86,n*.35+m*.31+wash(u+wx*.014,v)*.34+mineral*.11)*water;
    const patina=fb*.79+mineral*.28;
    let t=.22+patina*.51+runoff*.42, mask=0, shade=patina*13+tex*12-runoff*32;
    let h=.53+mineral*(plaster?.026:.043)+fb*.035;
    let rough=polished ? .32 : .78;
    const surfaceTooth=fleck*(.24+g.grain*.012)*(polished ? .58 : 1);
    shade+=surfaceTooth*29;
    h+=surfaceTooth*.022;
    rough+=surfaceTooth*.11;
    if(passes) {
      const pass=passes(x,y,aa,mineral)*strength*(P==="limewash" ? .91 : 1.78);
      t+=pass*.61;
      shade-=pass*13;
      rough+=pass*.2;
      h+=pass*.038;
    }
    if(P==="skip" || P==="stucco" || P==="drag") {
      const cut=P==="drag"?streak(v+wy*.009,u+wx*.006)-.5:0;
      const tooth=P==="drag"?cut*.67+mineral*.44:chip*.65+grit*.39+fine*.31+(a-.5)*.23;
      const top=smoothstep(-.27,.32,tooth);
      const ledge=smoothstep(-.19,-.04,tooth)*(1-smoothstep(-.035,.025,tooth));
      const knock=P==="skip"?smoothstep(-.02,.13,fb*.42+tooth*.67+(m-.5)*.22):0;
      const relief=mix(top*.72+tooth*.31,.83+fine*.04,knock);
      h+=relief*.22-.09;
      shade+=(relief-.45)*27-ledge*7*(1-knock)+fine*11;
      rough+=.125-relief*.065;
    }
    let crackVisibility=1;
    if(spalled) {
      // Fractured paste recedes in stages. Coarse grains remain embedded
      // below the intact face, with small chips and pits between them.
      const weather=(n-.5)*.71+(m-.5)*.34+(a-.5)*.16;
      const fault=fractureField(x,y)-.5;
      const d=weather-.57+damage*.895+mineral*.11+fault*.083+fleck*.045;
      const loss=smoothstep(-.016,.009,d);
      const recess=smoothstep(-.018,.145,d);
      const rim=1-smoothstep(.002,.021,Math.abs(d-.003));
      const fade=Math.min(1,damage*6);
      crackVisibility=fade*(1-smoothstep(-.038,.024,d))*(.18+.82*smoothstep(-.25,-.05,weather-.57+damage*.895));
      if(d>-.019 && fade>0) {
        const stone=gravel(x,y),small=chips(u+wy*.018,v+wx*.021);
        const threshold=.16+strength*.86+fault*.68;
        const r=stone.distance+grit*.61+fine*.39+fleck*.39;
        const s=small.distance+fine*.42+fleck*.23;
        const large=1-smoothstep(threshold-.23,threshold+.21,r);
        const little=(1-large)*(1-smoothstep(threshold-.26,threshold+.33,s));
        const raised=large*stone.rise+little*small.rise*.42;
        const cavity=1-large-little;
        const tone=(stone.tone-.52)*large+(small.tone-.52)*little*.77;
        const cut=loss*fade;
        t+=cut*(.27+recess*.13+tone*.09);
        mask=cut*(.26+.16*cavity);
        shade+=cut*(-6-recess*12+tone*29+raised*12-cavity*13+mineral*35+fleck*35)
          +fade*rim*(-29+49*grit);
        h-=cut*(.125+recess*.163-raised*.103+cavity*.037-grit*.036)+fade*rim*.019;
        rough+=cut*(.151-raised*.17);
      }
    }
    if(P==="peeling" || P==="exposed") {
      const zone=(n-.5)*.71+(m-.5)*.34+(a-.5)*.16+mineral*.094+fine*.035+grit*.031;
      const d=zone-.57+damage*.895+fleck*.039;
      const lost=smoothstep(-.023,.02,d)*Math.min(1,damage*7);
      const lip=(1-smoothstep(.004,.043,Math.abs(d+.02)))*Math.min(1,damage*7);
      const primer=smoothstep(-.064,-.035,d)*(1-lost)*Math.min(1,damage*7);
      t+=primer*.69;
      shade+=lip*15-primer*13-lost*mineral*25;
      mask=lost;
      if(P==="peeling") h+=lip*.067-lost*.16+lost*grit*.049;
      rough+=lost*.115;
      if(P==="exposed") {
        // Use the brick generator's 225 x 75 mm module. Keep mortar width
        // and edge wear in physical units when changing the repeat counts.
        const cell=patternCell("brick","classic",u+(grit*2+wx*4)/(225*cols),
          v+(fine*2+wy*3)/(75*courses),cols,courses,seed,.5);
        const edge=Math.min(cell.ex*225,cell.ey*75)+mineral*1.8;
        const joint=1-smoothstep(3.2,5.7,edge);
        const bevel=1-smoothstep(3,9.5,edge);
        const tone=hash2(cell.ix,cell.row,seed+326);
        mask=lost*(1-joint)*(.68+tone*.32);
        t=mix(t,.81,joint*lost);
        // The brick face is the datum. Blend the worn coat into the masonry
        // instead of carving out the entire patch before cutting the joints.
        const face=(tone-.5)*.095+grit*.041+mineral*.055;
        const masonry=mix(face,-.52*rake+grit*.024,bevel);
        const plasterTop=coat*(.4+lip*.045);
        h+=mix(plasterTop,masonry,lost)-.08;
        shade-=joint*lost*22;
      }
    }
    if(P==="ties") {
      const px=frac(u*cols),py=frac(v*rows);
      const d=Math.min(Math.min(px,1-px)/cols,Math.min(py,1-py)/rows);
      const seam=1-smoothstep(0,.0015+g.gap*.00045+aa,d+mineral*.001);
      const r=Math.hypot((Math.abs(px-.5)-.28)/cols,(Math.abs(py-.5)-.26)/rows);
      const radius=Math.min(.005+strength*.014,.11/Math.max(cols,rows));
      const bore=1-smoothstep(radius*.66-aa,radius+aa,r+mineral*.001);
      const ring=1-smoothstep(0,.0018+aa,Math.abs(r-radius));
      const plug=1-smoothstep(radius*.32-aa,radius*.47+aa,r);
      t+=(hash2(mod(Math.floor(u*cols),cols),mod(Math.floor(v*rows),rows),seed+991)-.5)*.23;
      mask=Math.max(bore*.4+plug*.46,seam*.47);
      shade-=seam*21+bore*24+plug*45-ring*21;
      h+=ring*.021-bore*.095-plug*.16-seam*.082;
    }
    if(P==="fluted") {
      const rib=Math.abs(frac(u*cols)-.5);
      const rise=smoothstep(.068,.32,rib);
      h+=rise*.35-.2;
      shade+=(rise-1)*34;
      rough+=(1-rise)*.083;
    }
    if(P==="broom") {
      const rake=streak(u,v+(a-.5)*.006+wy*.012)-.5;
      h+=rake*.106;
      shade+=rake*33;
    }
    if(stones) {
      const stone=stones(x,y),d=stone.distance+grit*.49+fine*.28+fleck*.23;
      const cover=1-smoothstep(.36+strength*.57,.68+strength*.57,d);
      const tone=stone.tone;
      t=mix(t,.06+tone*.86,cover);
      shade+=cover*((.5-tone)*47+4);
      h=.5+(h-.5)*.19+cover*.002;
      rough-=cover*.13;
    }
    const split=fractures ? fractures(u+grit*.00065,
      v+fine*.00065,aa,fleck)*Math.min(1,damage*8)*crackVisibility : 0;
    // At close range the broken edge catches light and the center is recessed.
    const brokenEdge=split*(1-split)*resolve;
    const groove=split*(1-fleck*.38)-brokenEdge*.27;
    const pit=voids*(polished?.32:.84);
    result.t=clamp(t,0,1);
    result.shade=shade-pit*62-groove*(50+damage*49)+brokenEdge*29;
    result.mask=mask;
    result.fleck=fleck;
    result.h=h-pit*.092-groove*.13+brokenEdge*.026;
    result.rough=rough+pit*.13+split*.12+mineral*.12-runoff*.16;
    return result;
  };
}

function makeProcedural(g, W = 512, surface = null, startRow = 0, endRow = W, fields = null, checkpoint = null) {
  const reuse = checkpoint?.input;
  const pixelCount = W * (endRow - startRow);
  const rgba = new Uint8ClampedArray(pixelCount * 4),
    base = hexRGB(g.base),
    alt = hexRGB(g.alt),
    joint = hexRGB(g.joint),
    seed = g.seed,
    wear = g.wear / 100,
    grain = g.grain / 100,
    T = g.type,
    P = g.surfacePattern || "classic",
    params = g.detail || detailDefaults(T),
    [p1, p2, p3, p4] = params.map((v) => v / 100);
  // Follow the design masks, independent of the chosen palette or output quantization.
  const metalStart = patternMetalSlots[T],
    metalCount = metalStart === undefined ? 0 : materialDetails[T].length - metalStart - 1,
    metalA = metalCount ? (params[metalStart] ?? 0) / 100 : 0,
    metalB = metalCount === 2 ? (params[metalStart + 1] || 0) / 100 : 0,
    metalRough = metalCount ? (params[metalStart + metalCount] ?? 26) / 100 : 0;
  const rows = ["brick", "cobble", "roof", "checker", "stone"].includes(T)
      ? Math.max(2, 2 * Math.round(g.rows / 2))
      : g.rows,
    cols = T === "checker" ? Math.max(2, 2 * Math.round(g.cols / 2)) : g.cols;
  const advanced = !!materials[T].advanced,
    decalFinish = T === "decal" && !reuse ? {} : null,
    decalInk = decalFinish ? makeDecal(g, W, decalFinish) : null,
    panel =
      T === "glass" && P === "stained" && g.stainPattern && g.stainPattern !== "auto" ? glassPanelConfig(g) : null,
    mechanical = T === "mechanical" ? makeMechanicalSampler(g, W, base, alt, joint, params) : null,
    curtain = T === "fabric" && fabricLayout(P)==="curtain" ? makeCurtainSampler(g,W,base,alt,joint,params) : null,
    ceiling = T === "ceiling" || T === "fixture" ? makeCeilingSampler(g, W, base, alt, joint, params) : null,
    windowCfg = T === "window" ? windowConfig(g) : null,
    doorCfg = T === "door" ? doorConfig(g) : null;
  const architecture = architectureScale(g, windowCfg, doorCfg);
  const calibration = materialHeightScale(g, cols, rows, architecture),
    heightRange = calibration.range;
  const rugPalette =
    T === "fabric" && fabricLayout(P) === "rug" ? [base, alt, joint, hexRGB(g.rugAccent || "#7b8d74")] : null;
  if (surface && mechanical) {
    surface.contactShadow = new Uint8Array(pixelCount);
    surface.microHeight = new Float32Array(pixelCount);
    calibration.structuralHeight = true;
  }
  if (surface && ceiling) {
    surface.emissionGain = Math.max(1, (params[T === "fixture" ? 2 : 4] ?? 86) / 50);
    if (T === "fixture") surface.wrap = false;
    if (T === "fixture" ? P === "fan" : ["fan","fanTile"].includes(g.ceilingVent)) {
      surface.contactShadow = new Uint8Array(pixelCount);
      calibration.structuralHeight = true;
      surface.microHeight = new Float32Array(pixelCount);
    }
  }
  if (surface && doorCfg?.stain?.lit) surface.emissionGain = Math.max(1, doorCfg.stain.intensity);
  if (surface) surface.heightCalibration = calibration;
  if (windowCfg) windowCfg.calibration = calibration;
  // Keep relative luminance in the byte map and carry excess power to both renderers.
  if (surface && windowCfg && (windowCfg.lit || windowCfg.facade))
    surface.emissionGain = Math.max(1, windowCfg.intensity);
  if (
    surface &&
    (windowCfg || doorCfg || T === "brick" || T === "wood" || T === "panel" || T === "glass" || (T === "fabric" && (curtain || fabricLayout(P)==="pattern" || rugPalette)))
  )
    surface.microHeight = new Float32Array(pixelCount);
  // Signed tangent slopes, separate from displacement to avoid steps at the lead.
  const paneTilt = windowCfg?.stained ? params[30] : doorCfg?.stain ? params[37] :
    T === "glass" && P === "stained" ? params[29] : 0;
  if (surface && paneTilt) {
    surface.paneTiltX = new Int8Array(pixelCount);
    surface.paneTiltY = new Int8Array(pixelCount);
  }
  if (surface && T === "glass") {
    surface.glassProfile = P;
    if (P === "stained") surface.glazing = new Uint8Array(pixelCount);
    if (panel?.lit) surface.emissionGain = Math.max(1, panel.intensity);
    if (P === "broken") surface.glassPaneAspect = g.glassPaneAspect;
    if (P === "cracked" || P === "broken") surface.wrap = false;
  }
  if (surface && T === "fabric") {
    const layout = fabricLayout(P);
    if (layout === "curtain") surface.planeAspect = calibration.width / calibration.height;
    if (layout === "curtain" || layout === "rug") surface.wrap = layout === "curtain" && g.curtainEdges === "tile";
  }
  if (surface && (windowCfg || doorCfg)) {
    surface.contactShadow = new Uint8Array(pixelCount);
    surface.glazing = new Uint8Array(pixelCount);
    surface.fittingHeight = new Float32Array(pixelCount);
    surface.wrap = !doorCfg?.leafAtEdge;
  }
  const glassCracks =
      !reuse && T === "glass" && ["cracked", "broken", "tempered"].includes(P) ? makeGlassFracture(g, W) : null,
    glassBake = T === "glass" ? makeGlassBake(g) : null;
  if (surface && g.surfaceCutout && glassCracks?.gaps?.some((value) => value > 127))
    surface.glassCutout = glassCracks.gaps;
  const glassGapBlur =
    glassCracks?.gaps && (g.surfaceCutout || params[13]) && (params[1] ?? 30) > 0 && (params[10] ?? 52) > 0
      ? blurField(glassCracks.gaps, W, W, Math.max(1, Math.round(W * 0.01)), false)
      : null;
  // Geometry, canopy lighting and blade coverage are independent of color,
  // grain and cutout. Keep just the latest preview strip in each worker.
  function grassTerrain() {
    if (!fields || W > 512) return makeGrassTerrain(g, W, startRow, endRow);
    const key = JSON.stringify([W, startRow, endRow, seed, P, g.grassStyle, g.wear, g.detail]);
    if (fields.grass?.key !== key)
      fields.grass = { key, data: makeGrassTerrain(g, W, startRow, endRow) };
    return fields.grass.data;
  }
  const metalSheet = T === "metal" && ["polished", "brushed", "hammered"].includes(P);
  const patterned =
      !advanced &&
      !metalSheet &&
      !["concrete", "asphalt", "road", "dirt", "grass", "leaves", "foliage", "flat"].includes(T),
    gap = g.gap / 200,
    roadInk = reuse ? null : T === "road" ? roadPaintMask(g, W) : null,
    terrain =
      reuse ? null : T === "grass" ? grassTerrain() : T === "leaves" ? makeTerrainStamps(g, W) : null,
    cutout = T === "road" ? !!g.roadCutout : (T === "grass" || T === "leaves") && !!g.terrainCutout,
    foliageFields = surface && T === "foliage" ? {} : null,
    foliageInk = reuse ? null : T === "foliage" ? makeFoliageCard(g, W, foliageFields) : null,
    plant = foliageFields?.pixels;
  if (plant) {
    surface.wrap = false;
    surface.contactShadow = new Uint8Array(pixelCount);
  }
  // Nearby taller plant parts occlude recessed ones. Ignore clear texels
  // so a cutout never casts an artificial rim along the silhouette.
  const reach = Math.max(1, Math.round(W * 0.008));
  function plantContact(x, y) {
    const j = (y * W + x) * 4;
    if (!plant[j + 3]) return 0;
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        let horizon = 0;
        for (let d = reach; d <= 3 * reach; d += 2 * reach) {
          const px = x + d * dx,
            py = y + d * dy;
          if (px < 0 || px >= W || py < 0 || py >= W) continue;
          const k = (py * W + px) * 4;
          horizon = Math.max(horizon, ((((plant[k] - plant[j]) * plant[k + 3]) / 255) * reach) / d);
        }
        sum += Math.min(52, horizon);
      }
    return Math.round(Math.min(255, sum * 1.42));
  }
  // Each worker retains one noise grid per slot. A new seed or scale
  // replaces it, so dragging controls cannot grow the cache indefinitely.
  const field = (k, nx, ny = nx) => {
    if (!fields) return periodicField(seed + k, nx, ny);
    const old = fields[k];
    if (old && old.seed === seed && old.nx === nx && old.ny === ny) return old.sample;
    const sample = periodicField(seed + k, nx, ny);
    fields[k] = { seed, nx, ny, sample };
    return sample;
  };
  // The band profile is invariant along a column. Compute it once per worker band.
  const flatProfile =
    T === "flat" && ["gradient", "bands"].includes(P)
      ? Float64Array.from({ length: W }, (_, x) => {
          const phase = ((x + 0.5) / W) * 2 * Math.PI;
          return P === "gradient"
            ? 0.5 - 0.5 * Math.cos(phase)
            : smoothstep(0.35, 0.65, 0.5 - 0.5 * Math.cos(phase * Math.round(2 + p1 * 10)));
        })
      : null;
  const broad = field(1, 4),
    cloud = field(2, 9),
    mid = field(3, T === "glass" && P === "hammered" ? Math.round(10 + p3 * 16) : 27),
    fine = field(4, 83),
    micro = field(5, T === "fabric" ? 128 : Math.min(256, Math.max(72, W >> 1))),
    warpX = field(6, 12),
    warpY = field(7, 12),
    vertical = field(8, 24, 5),
    horizontal = field(9, 5, 33),
    grainField = field(10, 136, 8),
    brush = field(11, 8, 180);
  const aggregateSize = T === "moss" ? Math.round(6 + p1 * 14) : Math.max(12, Math.round(88 - 58 * p1)),
    aggregate = field(12, aggregateSize),
    aggregateDetail = field(13, Math.min(160, aggregateSize * 2)),
    crackField = field(14, 13),
    knots = field(15, cols * 2, rows * 3),
    flatCloud = field(16, Math.max(2, Math.round(2 + p1 * 22)));
  const mineralFinish = !reuse && (T === "plaster" || T === "concrete") ? makeMineralFinish(g,W,field) : null;
  const boardGrain = T === "concrete" && P === "boardform" ? field(31, 12, 244) : null;
  const exposedAggregate = T === "concrete" && P === "aggregate",
    coarseAsphalt = T === "asphalt" && P === "coarse",
    gravelDirt = T === "dirt" && P === "gravel";
  const mineralStones =
    exposedAggregate || coarseAsphalt || gravelDirt
      ? makeAggregateSampler(
          seed + 174,
          Math.round(exposedAggregate ? mix(76, 34, p1) : coarseAsphalt ? mix(110, 51, p1) : mix(71, 30, p1)),
          exposedAggregate ? 1.12 : coarseAsphalt ? 1.06 : mix(0.72, 1.13, p2),
        )
      : null;
  const roughBase =
    {
      brick: 0.83,
      wood: 0.68,
      panel: 0.48,
      metal: 0.34,
      concrete: 0.87,
      asphalt: 0.92,
      road: 0.9,
      cobble: 0.8,
      tile: 0.29,
      stone: 0.78,
      dirt: 0.92,
      grass: 0.82,
      leaves: 0.84,
      foliage: 0.78,
      roof: 0.76,
      checker: 0.41,
      flat: 0.55,
    }[T] ??
    materials[T].rough ??
    0.72;
  const firstLayer = checkpoint?.start || 0;
  const needsEdge = g.layers.some((l, i) => i >= firstLayer && l.enabled && l.type === "edge"),
    complexEdges =
      needsEdge &&
      ((advanced &&
        [
          "window",
          "door",
          "fence",
          "mechanical",
          "ceiling",
          "bark",
          "crystal",
          "rubber",
          "plastic",
          "plaster",
          "glass",
          "decal",
        ].includes(T)) ||
        (T === "metal" && ["corrugated", "ribbed", "tread"].includes(P)) ||
        (T === "panel" && P === "ribbed") ||
        T === "foliage" ||
        cutout);
  const geometryMasks = g.layers.some((l, i) => i >= firstLayer && l.enabled && l.maskMode && l.maskMode !== "none"),
    baseGeometry = complexEdges || geometryMasks ? geometryBase(g, W) : null,
    edgeSample = complexEdges ? structuralEdgeSampler(g, W, baseGeometry) : null;
  const layerFns = g.layers
    .map((l, index) => {
      if (!l.enabled || index < firstLayer) return null;
      const s = Math.max(1, l.scale),
        freq = l.type === "edge" ? Math.max(8, Math.min(48, Math.max(cols, rows) * 3)) : s,
        salt = seed + 137 + (l.maskSeed ?? l.id) * 31,
        detail = (l.detail ?? 50) / 100,
        n = periodicField(salt, freq),
        n2 = periodicField(salt + 1, Math.min(192, Math.round(freq * (1 + detail * 4)))),
        wide = periodicField(salt + 2, Math.max(1, Math.round(freq / 3))),
        angle = (l.angle * Math.PI) / 180,
        color = hexRGB(l.color),
        op = l.opacity / 100,
        coverage = (l.coverage ?? 55) / 100,
        soft = (l.softness ?? 45) / 100;
      let dx = Math.round(Math.cos(angle) * 3),
        dy = Math.round(Math.sin(angle) * 3);
      if (!dx && !dy) dx = 1;
      const scratches = l.type === "scratches" && (l.pattern === "scattered" || l.pattern === "directional");
      let marks = null;
      if (scratches || l.pattern === "marks") {
        const draw = scratches ? makeScratchMask : makeLayerMarkMask;
        if (index === checkpoint?.target) {
          const key = JSON.stringify({ ...l, opacity: null, color: null, blend: null });
          if (checkpoint.marks?.key !== key) checkpoint.marks = { key, data: draw(l, W, salt) };
          marks = checkpoint.marks.data;
        } else marks = draw(l, W, salt);
      }
      const patch =
        l.placement === "patch"
          ? {
              x: (l.positionX ?? layerExtraValues.positionX) / 100,
              y: (l.positionY ?? layerExtraValues.positionY) / 100,
              radius: mix(0.028, 0.84, ((l.patchSize ?? layerExtraValues.patchSize) / 100) ** 1.33),
              fade: mix(0.035, 0.8, (l.patchFalloff ?? layerExtraValues.patchFalloff) / 100),
            }
          : null;
      const depthAtZero = layerReliefMeters(l.type, 0, scratches),
        depthAtOne = layerReliefMeters(l.type, 1, scratches);
      return {
        l,
        n,
        n2,
        wide,
        dx,
        dy,
        color,
        op,
        s,
        coverage,
        soft,
        detail,
        marks,
        patch,
        depthAtZero,
        depthAtOne,
        geometryMask:
          baseGeometry && l.maskMode && l.maskMode !== "none" ? geometryLayerSampler(baseGeometry, l) : null,
      };
    });
  if (reuse) {
    for (const [name, data] of Object.entries(checkpoint.fixed)) {
      if (surface[name]) surface[name].set(data);
      else surface[name] = data.slice();
    }
    if (T === "foliage") surface.wrap = false;
    const c = checkpoint.context;
    for (let y = 0; y < W; y++)
      for (let x = 0; x < W; x++) {
        const k = y * W + x, j = k * 7, i = k * 8;
        const u = (x + 0.5) / W, v = (y + 0.5) / W,
          wx = warpX(u, v) - 0.5, uu = u + wx * 0.021, vv = v + (warpY(u, v) - 0.5) * 0.021;
        composite(k, x, y, u, v, wx, uu, vv, fine(uu, vv), hash2(x, y, seed + 8),
          c[j], c[j + 1], c[j + 2], c[j + 3], c[j + 4], c[j + 5], c[j + 6],
          reuse[i], reuse[i + 1], reuse[i + 2], reuse[i + 3], reuse[i + 4], reuse[i + 5], reuse[i + 6], reuse[i + 7]);
      }
    return rgba;
  }
  for (let y = startRow; y < endRow; y++)
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W,
        v = (y + 0.5) / W,
        n = broad(u, v),
        m = cloud(u, v),
        wx = warpX(u, v) - 0.5,
        wy = warpY(u, v) - 0.5,
        uu = u + wx * 0.021,
        vv = v + wy * 0.021,
        a = mid(uu, vv),
        f = fine(uu, vv),
        q = micro(u, v),
        pix = hash2(x, y, seed + 8);
      const fb = (n - 0.5) * 0.55 + (m - 0.5) * 0.48 + (a - 0.5) * 0.31,
        tex = (f - 0.5) * 0.48 + (q - 0.5) * 0.37 + (pix - 0.5) * 0.15;
      const pit = smoothstep(0.76, 0.91, q * 0.64 + f * 0.36),
        flake = smoothstep(0.62, 0.82, a * 0.5 + f * 0.5),
        stain = smoothstep(0.54, 0.78, m * 0.64 + a * 0.36),
        crack = advanced ? 0 : Math.abs(crackField(uu + wx * 0.016, vv + wy * 0.016) - 0.5);
      let t = clamp(0.24 + fb * wear, 0, 1),
        shade = 0,
        mask = 0,
        relief = 0,
        detail = 0,
        accent = 0,
        accentR = 0,
        accentG = 0,
        accentB = 0,
        roadPrimary = 0,
        roadSecondary = 0;
      let roofHeight = null,
        shapeHeight = null,
        advancedAlpha = 1,
        advancedRough = null,
        fastener = 0,
        inlay = 0,
        mineralFleck = 0,
        surfaceRGB = null,
        edgeDist = Infinity,
        edgeFace = 0,
        edgeScale = Math.max(1, cols),
        paneKey = 0,
        semantic = null,
        emission = 0,
        microHeight = 0,
        fabricThickness = null;
      if (curtain) {
        const z=curtain(u,v,tex,fb,q);
        surfaceRGB=z.rgb;
        shapeHeight=z.h;
        advancedAlpha=z.alpha;
        advancedRough=z.rough;
        microHeight=z.microHeight;
        fabricThickness=z.thickness;
        inlay = z.ornament * metalA + z.edging * metalB;
      } else if (mineralFinish) {
        const z = mineralFinish(u,v,n,m,a,f,wx,wy,tex,fb,pix);
        mineralFleck = z.fleck;
        t = z.t;
        mask = z.mask;
        detail = z.shade;
        shapeHeight = z.h;
        advancedRough = z.rough;
      } else if (mechanical || ceiling || windowCfg || doorCfg) {
        const z = mechanical ? mechanical(u, v, tex, fb, q) : ceiling ? ceiling(u, v, tex, fb, q, f, vertical) : doorCfg
          ? doorPixel(g, doorCfg, u, v, W, n, m, a, f, q, tex, fb)
          : windowPixel(g, windowCfg, u, v, W, n, m, a, f, q, tex, fb);
        surfaceRGB = z.rgb;
        shapeHeight = z.h;
        advancedAlpha = z.alpha;
        advancedRough = z.rough;
        semantic = z;
        emission = z.emission || 0;
        microHeight = z.microHeight;
      } else if (advanced && T !== "decal") {
        const i = y * W + x,
          z = advancedPixel(
            g,
            u,
            v,
            n,
            m,
            a,
            f,
            q,
            wx,
            wy,
            tex,
            fb,
            vertical,
            horizontal,
            aggregate,
            mid,
            cloud,
            p1,
            p2,
            p3,
            p4,
            W,
            glassCracks,
            i,
            glassBake?.(u, v) ?? 0,
            (glassGapBlur?.[i] ?? 0) / 255,
            rugPalette,
            panel,
          );
        t = z.t;
        mask = z.mask;
        shade = z.shade;
        shapeHeight = z.h;
        advancedAlpha = z.alpha;
        advancedRough = z.rough;
        emission = z.emission || 0;
        microHeight = z.microHeight;
        paneKey = z.paneKey;
        fabricThickness = z.thickness;
        if (T === "wallpaper") inlay = z.ornament * (1 - mask) * metalA + mask * metalB;
        if (T === "fabric") inlay = z.ornament * metalA + (z.edging || 0) * metalB;
        surfaceRGB = z.rgb;
      } else if (T === "roof") {
        // Each course is a separate overlapping sheet. Its lower edge covers part
        // of the course below, rather than leaving a mortar joint on all four sides.
        const rounding = (params[4] ?? 48) / 100,
          crown = (params[5] ?? 34) / 100,
          stagger = (params[6] ?? 50) / 100;
        const py = v * rows + (wy * 0.045 + (f - 0.5) * 0.018) * p2,
          course = Math.floor(py),
          localY = frac(py);
        const courseTile = (row) => {
          const cy = mod(row, rows),
            px = (u + wx * p2 * 0.006) * cols + (cy % 2) * stagger,
            ix = mod(Math.floor(px), cols),
            fx = frac(px),
            variation = hash2(ix, cy, seed + 9),
            end = hash2(ix, cy, seed + 10),
            arch = Math.pow(Math.max(0, Math.sin(Math.PI * fx)), 0.72),
            chip = Math.max(0, f - 0.64) * p2 * 0.1,
            tail =
              0.025 +
              p1 * 0.13 +
              (P === "square" ? rounding * 0.035 : P === "scalloped" ? 0.18 + rounding * 0.22 : rounding * 0.23) *
                arch +
              (end - 0.5) * p2 * 0.045 -
              chip;
          return { fx, variation, tail, cy, ix };
        };
        const upper = courseTile(course - 1),
          covered = localY < upper.tail,
          shingle = covered ? upper : courseTile(course),
          fy = localY + (covered ? 1 : 0),
          fx = shingle.fx,
          tail = shingle.tail,
          endDistance = Math.max(0, 1 + tail - fy),
          underDistance = covered ? 1 : localY - upper.tail,
          side = Math.min(fx, 1 - fx),
          slit = 0.003 + gap * 0.28,
          sideShade = 1 - smoothstep(slit, slit + 0.028, side),
          ridge = P === "barrel" ? Math.pow(Math.sin(Math.PI * fx), 0.45) : Math.pow(Math.sin(Math.PI * fx), 0.82),
          rise = clamp((fy - 0.04) / (1 + tail - 0.04), 0, 1),
          shadow = 1 - smoothstep(0, 0.16 + p1 * 0.18, Math.max(0, underDistance)),
          lip = 1 - smoothstep(0.015, 0.063, endDistance),
          rim = smoothstep(0.004, 0.018, endDistance) * (1 - smoothstep(0.028, 0.065, endDistance));
        // Thin joints are gaps between individual shingles, not horizontal grout.
        mask = sideShade * 0.82;
        edgeDist = Math.min(Math.max(0, side - slit), (endDistance * cols) / rows);
        edgeFace = 1 - mask;
        relief =
          (ridge - 0.5) * Math.max(P === "barrel" ? 0.75 : 0, crown) * 47 +
          rise * p1 * 17 -
          shadow * (24 + p1 * 34) -
          lip * 23 +
          rim * 23;
        t = clamp(0.13 + shingle.variation * (0.2 + p4 * 0.43) + fb * 0.48, 0, 1);
        const flow = vertical(u, v),
          runoff = smoothstep(0.52, 0.8, flow * 0.65 + a * 0.35) * p4;
        detail = tex * (20 + p3 * 39) - pit * p3 * 30 + flake * p3 * 13 - (flow - 0.5) * p4 * 12;
        shade -= runoff * (14 + shadow * 12) + stain * p4 * 17;
        // The height profile ramps towards the exposed lower lip, then drops
        // abruptly to the next course. Crown gives curved tiles their relief.
        roofHeight = clamp(
          0.24 +
            rise * (0.23 + p1 * 0.27) +
            ridge * Math.max(P === "barrel" ? 0.75 : 0, crown) * 0.29 -
            lip * 0.035 +
            detail * 0.0018,
          0,
          1,
        );
        roofHeight = mix(roofHeight, 0.17, mask * 0.8);
      } else if (metalSheet) {
        const polished = P === "polished",
          hammered = P === "hammered",
          striations = brush(u, v) - 0.5;
        t = clamp(0.11 + fb * (polished ? 0.16 : 0.34), 0, 1);
        detail = striations * p1 * (polished ? 4 : hammered ? 8 : 28) + tex * (polished ? 4 : 12);
        const dents = hammered
          ? Math.cos((aggregate(u, v) * 0.64 + aggregateDetail(u, v) * 0.36) * Math.PI) * 0.075
          : 0;
        // Polishing leaves fine directional finish variation without ridges in the normal map.
        shapeHeight = polished ? 0.54 : 0.54 + (a - 0.5) * p4 * 0.1 + striations * p1 * 0.027 + dents;
        advancedRough = clamp(
          (polished ? 0.068 + p1 * 0.1 + (a - 0.5) * p4 * 0.035 : hammered ? 0.25 + p1 * 0.14 : 0.22 + p1 * 0.19) +
            striations * (polished ? 0.012 : 0.11),
          0.045,
          0.62,
        );
        accent = smoothstep(0.54, 0.83, m * 0.48 + a * 0.35 + f * 0.17) * p3 * 0.76;
        accentR = 141;
        accentG = 86;
        accentB = 52;
        advancedRough = mix(advancedRough, 0.79, accent);
      } else if (T === "metal" && ["corrugated", "ribbed", "tread"].includes(P)) {
        const wave = frac(u * Math.max(2, cols * 3)),
          ridge =
            P === "ribbed"
              ? smoothstep(0.34, 0.46, wave) * (1 - smoothstep(0.54, 0.66, wave))
              : 0.5 - 0.5 * Math.cos(wave * Math.PI * 2);
        let h = ridge;
        if (P === "tread") {
          const nx = Math.max(4, 2 * Math.round(cols * 1.5)),
            ny = Math.max(4, 2 * Math.round(rows * 1.5)),
            px = u * nx,
            py = v * ny,
            ix = Math.floor(px),
            iy = Math.floor(py),
            x = frac(px) - 0.5,
            y = frac(py) - 0.5,
            sign = mod(ix + iy, 2) ? 1 : -1,
            along = (x + sign * y) * 0.7071,
            cross = (x - sign * y) * 0.7071;
          h = (1 - smoothstep(0.1, 0.17, Math.abs(cross))) * (1 - smoothstep(0.27, 0.39, Math.abs(along)));
        }
        t = clamp(0.22 + fb * 0.35, 0, 1);
        detail = tex * (18 + grain * 33) + (brush(u, v) - 0.5) * p1 * 32;
        relief = (h - 0.38) * 62;
        shapeHeight = 0.28 + h * 0.48 + detail * (T === "metal" ? 0.00006 : 0.002);
        if (T === "metal") {
          const dent = smoothstep(0.64, 0.93, m * 0.72 + a * 0.28) * p4;
          shapeHeight -= dent * 0.085;
          detail -= dent * 12;
          accent = smoothstep(0.52, 0.8, m * 0.5 + a * 0.35 + f * 0.15) * p3 * 0.48;
          accentR = 137;
          accentG = 80;
          accentB = 43;
        }
      } else if (patterned) {
        const irregular =
          T === "stone"
            ? p1
            : T === "cobble"
              ? p2
              : T === "brick"
                ? p2
                : T === "roof"
                  ? p2
                  : T === "tile" || T === "checker"
                    ? p3
                    : T === "wood"
                      ? p3
                      : 0.1;
        // Warp the seam coordinates before looking up a cell. Periodic fields and wrapped
        // cell indices prevent the geometry from jumping at either texture boundary.
        const edgeWarp = T === "panel" ? 0 : T === "brick" ? irregular * 0.028 / Math.max(cols, rows) :
          irregular * (T === "wood" ? 0.018 / cols : T === "metal" ? 0.006 : 0.03);
        const pu = u + wx * edgeWarp + (f - 0.5) * edgeWarp * 0.13,
          pv = v + wy * edgeWarp + (f - 0.5) * edgeWarp * 0.11;
        // Wood uses fixed long columns. End joints are independently staggered per board,
        // rather than offsetting whole rows like brick. One segment means no end seams.
        const stagger = T === "brick" ? p1 : ["cobble", "stone"].includes(T) ? 0.5 : 0,
          tile = patternCell(
            T,
            P,
            pu,
            pv,
            cols,
            rows,
            seed,
            stagger,
            T === "wood" ? (params[4] ?? 24) / 100 : 0,
            T === "wood" ? (params[5] ?? 30) / 100 : 0,
          ),
          { ix, row, fx, fy } = tile,
          cell = hash2(ix, row, seed + 9),
          cell2 = hash2(ix, row, seed + 10);
        let ex = tile.ex,
          ey = tile.ey,
          edge = Math.min(ex, ey);
        let chip = (f - 0.5) * 0.042 * irregular + Math.max(0, a - 0.62) * 0.18 * irregular;
        if ((T === "cobble" || T === "stone") && !["hex", "random"].includes(P)) {
          const radius =
            T === "cobble" ? (P === "stack" ? 0.012 + p1 * 0.15 : 0.04 + p1 * 0.29) : 0.025 + p1 * 0.11;
          if (ex < radius && ey < radius) edge = Math.min(edge, radius - Math.hypot(radius - ex, radius - ey));
        }
        if (T === "wood") {
          if (P === "basket") { ex *= 2; ey *= 2; }
          ey =
            rows === 1 && !["basket", "herringbone", "endgrain"].includes(P)
              ? 1
              : ["basket", "herringbone", "endgrain"].includes(P)
                ? ey
                : (ey * cols) / rows;
          edge = Math.min(ex, ey);
          chip = (f - 0.5) * 0.008 * p3 + Math.max(0, a - 0.78) * 0.021 * p3;
        }
        edge -= chip;
        const bevel =
          T === "wood"
            ? 0.005 + gap * 0.23 + ((params[6] ?? 24) / 100) * 0.04
            : T === "tile" || T === "checker"
              ? mix(0.012, 0.1, p2)
              : T === "panel"
                ? mix(0.01, 0.09, p2)
                : T === "stone"
                  ? mix(0.025, 0.13, p3)
                  : T === "cobble"
                    ? mix(0.02, 0.12, p3) * (["hex", "random"].includes(P) ? 0.55 + p1 : 1)
                    : Math.max(0.018, gap * 0.65);
        mask =
          gap > 0
            ? 1 - smoothstep(Math.max(0, gap * 0.6), gap + (T === "wood" ? 0.006 : 0.013) + bevel * 0.28, edge)
            : 0;
        edgeDist = Math.max(0, edge - gap - bevel * 0.12);
        edgeFace = 1 - mask;
        const near = 1 - smoothstep(gap * 0.8, gap + bevel * 1.65, edge),
          normal = ex < ey ? (fx < 0.5 ? 1 : -1) : fy < 0.5 ? 1 : -1;
        relief =
          near *
          (normal > 0 ? 15 : -26) *
          (1 - mask) *
          (T === "wood" ? 0.3 : T === "stone" || T === "cobble" ? 1.0 : 0.8);
        const tone = T === "checker" ? tile.parity : clamp(0.16 + (cell - 0.28) * 0.52 + fb * 0.34 * wear, 0, 1);
        t = tone;
        switch (T) {
          case "brick": {
            const z = clayBrick(tile, P, cols, rows, gap, params, W, cell, cell2, a, f, q, tex, fb, grain, wear);
            t = z.tone;
            mask = z.mask;
            edgeDist = Math.max(0, z.edge - gap * 1.08);
            edgeFace = 1 - mask;
            relief = 0;
            detail = z.detail;
            shapeHeight = z.height;
            microHeight = z.micro;
            advancedRough = z.rough;
            break;
          }
          case "wood": {
            // Longitudinal grain follows each ply, with eccentric growth lines, fine
            // open pores and occasional spindle-shaped knots that bend the fibres.
            const knotX = 0.19 + 0.62 * hash2(ix, row, seed + 33),
              knotY = 0.18 + 0.64 * hash2(ix, row, seed + 34),
              hasKnot = hash2(ix, row, seed + 35) < p2 * 0.92;
            const dy0 = fy - knotY,
              parquet = P === "basket" || P === "herringbone",
              lengthRatio = parquet ? (P === "basket" ? 2 : 3) : cols / rows,
              dy = (rows === 1 && !parquet ? mod(dy0 + 0.5, 1) - 0.5 : dy0) * lengthRatio,
              dx = fx - knotX,
              knotRadius = Math.hypot(dx * 1.2, dy * 0.44);
            const knotBend = hasKnot ? dx * 1.65 * Math.exp(-knotRadius * knotRadius * 16) : 0;
            const gu = tile.x,
              gv = tile.y,
              cathedral = params[12] / 100, oil = params[13] / 100, pore = params[14] / 100,
              bend = (vertical(gu, gv) - 0.5) * 0.085 + knotBend,
              flow = fx + bend,
              // Flat-sawn boards cut nested arcs across the trunk. Keep the
              // longitudinal drift periodic on uninterrupted lengths of wood.
              along = Math.cos(2 * Math.PI * (fy + cell2)),
              heart = flow - (0.19 + cell * 0.62) + along * 0.075,
              radial = Math.hypot(heart, 0.17 + 0.11 * along + cell2 * 0.12),
              section = mix(flow, radial * 1.35, cathedral * (0.6 + cell2 * 0.4)),
              phase = section * (3 + p1 * 10) * 2 * Math.PI + cell2 * 6.283;
            const rings = Math.sin(phase + Math.sin(phase * 0.43 + (vertical(gu, gv) - 0.5) * 2) * 0.65),
              fineLines = grainField(gu + bend / cols + cell2, gv);
            const ringDark = Math.pow((rings + 1) * 0.5, 5),
              fiber = smoothstep(0.6, 0.88, fineLines),
              split = smoothstep(0.8, 0.97, fineLines) * smoothstep(0.48, 0.73, knots(u, v));
            detail =
              (fineLines - 0.5) * (26 + grain * 28) -
              ringDark * (5 + p4 * 19) -
              fiber * grain * (7 + pore * 18) +
              tex * 9 -
              split * p3 * 34;
            if (hasKnot)
              detail -=
                Math.exp(-knotRadius * knotRadius * 75) * p2 * 58 +
                Math.pow((Math.sin(knotRadius * 43) + 1) * 0.5, 6) *
                  Math.exp(-knotRadius * knotRadius * 13) *
                  p2 *
                  15;
            const boardTone = (params[7] ?? 62) / 100,
              cup = (params[8] ?? 18) / 100,
              nails = (params[9] ?? 0) / 100,
              saw = (params[10] ?? 12) / 100,
              endWear = (params[11] ?? 28) / 100;
            const cupShape = Math.pow(Math.abs(fx * 2 - 1), 2),
              edgeEnd =
                rows === 1 && !["basket", "herringbone", "endgrain"].includes(P)
                  ? 0
                  : 1 - smoothstep(0.025, 0.16, Math.min(fy, 1 - fy)),
              grainDir = frac(fy * (22 + Math.round(p1 * 30)) + cell2 * 17 +
                (fx - 0.5) ** 2 * 0.68 + (f - 0.5) * 0.19 + (a - 0.5) * 0.47),
              sawMark = (1 - smoothstep(0.02, 0.13, Math.min(grainDir, 1 - grainDir))) * saw * (0.26 + 0.6 * a);
            detail -= sawMark * 26 + edgeEnd * endWear * 18;
            relief += (cupShape - 0.45) * cup * 42;
            let nail = 0;
            if (nails > 0.005 && P !== "endgrain") {
              const nx = Math.min(Math.abs(fx - 0.18), Math.abs(fx - 0.82)),
                ny = Math.min(Math.abs(fy - 0.1), Math.abs(fy - 0.9)),
                rr = Math.hypot(nx, ny * Math.max(1, lengthRatio));
              nail = (1 - smoothstep(0.015, 0.048, rr)) * nails;
              detail -= nail * 76;
              detail += nail * 22 * (fx < 0.5 ? 1 : 0);
            }
            t = clamp(
              0.12 + cell * boardTone * 0.86 + (vertical(gu, gv) - 0.5) * 0.15 + fb * 0.17 + ringDark * 0.12 * p4,
              0,
              1,
            );
            shapeHeight = mix(
              0.57 + (cupShape - 0.45) * cup * 0.19 + (cell - 0.5) * 0.046 - near * 0.055 - nail * 0.052,
              0.31,
              mask,
            );
            if (P === "lap") {
              const rise = fx,
                lip = 1 - smoothstep(0.015, 0.08, fx);
              relief += rise * 31 - lip * 50;
              shapeHeight = mix(0.32 + rise * 0.32, 0.27, mask * 0.55);
            }
            let growthMask = ringDark * p4;
            if (P === "endgrain") {
              // Most blocks intersect only an arc of the original log.
              const dx = fx - 0.5 + (cell2 - 0.5) * 2.8,
                dy = fy - 0.5 + (cell - 0.5) * 2.8,
                eccentricity = hash2(ix, row, seed + 31),
                rad = Math.hypot(dx + dy * (cell - 0.5) * 0.36, dy * (0.77 + eccentricity * 0.46)),
                rings2 = Math.sin(rad * (27 + p1 * 76) * (0.8 + eccentricity * 0.37) +
                  Math.sin(rad * 13 + cell * 6) + (a - 0.5) * 1.8 + wx * 3);
              growthMask = Math.pow((rings2 + 1) * 0.5, 5);
              detail = tex * 27 - growthMask * (16 + p4 * 32);
              t = clamp(0.18 + cell * boardTone * 0.55 + fb * 0.25, 0, 1);
              shapeHeight = mix(0.57 + (cell - 0.5) * 0.11 - near * 0.045, 0.29, mask);
            }
            fastener = nail * (1 - mask);
            if (metalB) inlay = growthMask * (1 - mask) * metalB;
            const pores = P === "endgrain" ? -detail * 0.001 : fiber * 0.027 + ringDark * p4 * 0.012;
            microHeight = (1 - mask) * (-pores * pore - (P === "endgrain" ? 0 : sawMark * 0.012 + split * p3 * 0.045));
            advancedRough = mix(0.71 - oil * 0.43 + pores * 2, 0.32, fastener);
            break;
          }
          case "metal": {
            detail = (brush(u, v) - 0.5) * p1 * 42 + tex * 17 + (a - 0.5) * p4 * 28;
            const rx = Math.min(Math.abs(fx - 0.105), Math.abs(fx - 0.895)),
              ry = Math.min(Math.abs(fy - 0.105), Math.abs(fy - 0.895)),
              rr = Math.hypot(rx, ry),
              rivet = 0.012 + p2 * 0.038;
            const rivetProfile =
              p2 > 0.01 && rr < rivet * 1.45
                ? rr < rivet * 0.48
                  ? 26
                  : rr < rivet
                    ? -19 + (rx < ry ? 12 : 0)
                    : -25
                : 0;
            shapeHeight =
              mix(0.68, 0.12, mask) +
              rivetProfile * 0.004 +
              (m - 0.5) * p4 * 0.075 +
              (brush(u, v) - 0.5) * p1 * 0.001;
            detail += rivetProfile;
            accent = smoothstep(0.48, 0.78, m * 0.45 + a * 0.34 + f * 0.21) * p3 * 0.65;
            accentR = 141 + f * 20;
            accentG = 77 + f * 15;
            accentB = 40 + q * 12;
            break;
          }
          case "panel": {
            const z = panelProfile(tile, P, cols, rows, gap, params, cell, f, a, tex, vertical, grainField, seed);
            t = z.tone;
            mask = z.mask;
            edgeDist = Math.max(0, z.edge - gap * 0.53);
            edgeFace = 1 - mask;
            relief = 0;
            detail = z.detail;
            shapeHeight = z.height;
            microHeight = z.micro;
            advancedRough = z.rough;
            fastener = z.screw;
            inlay = z.trim * metalA + mask * metalB;
            accent = z.erosion * (1 - fastener);
            accentR = joint[0] * 1.45;
            accentG = joint[1] * 1.45;
            accentB = joint[2] * 1.45;
            break;
          }
          case "cobble":
            t = clamp(0.1 + cell * 0.72 + fb * 0.48, 0, 1);
            detail = tex * 41 + fb * 25 - pit * 31;
            relief *= 0.4 + 1.4 * p3;
            accent = smoothstep(0.41, 0.72, a * 0.7 + f * 0.3) * p4 * clamp(mask + near * 0.5, 0, 1);
            accentR = 75;
            accentG = 88;
            accentB = 42;
            break;
          case "stone":
            t = clamp(0.18 + cell * 0.56 + fb * 0.8, 0, 1);
            detail = tex * 42 + fb * p3 * 40 - (1 - smoothstep(0.005, 0.019, crack)) * p2 * 46 * (1 - mask);
            detail += Math.sin((v * rows * (3 + p4 * 8) + a) * 6.283) * p4 * 12;
            relief *= 0.5 + p3;
            break;
          case "tile":
          case "checker":
            if (T === "checker") inlay = tile.parity * (1 - mask) * metalB;
            if (T === "tile") t = clamp(0.2 + (cell - 0.5) * p1 * 0.9 + fb * p1 * 0.6, 0, 1);
            else if (p1 > 0) detail += (cell - 0.5) * p1 * 22;
            shapeHeight = mix(0.68 - near * 0.055, 0.12, mask) + fb * 0.004 - near * pit * p3 * 0.136;
            detail += tex * 12 + flake * p1 * 10 - near * pit * p3 * 34;
            shade -= stain * p4 * 22 * (0.42 + near);
            break;
        }
      } else {
        const agg = aggregate(uu, vv),
          agg2 = aggregateDetail(uu, vv),
          pebbles = smoothstep(0.6, 0.79, agg * 0.72 + agg2 * 0.28),
          smallCrack = 1 - smoothstep(0.005, 0.022, crack),
          damp = smoothstep(0.46, 0.82, m * 0.7 + a * 0.3);
        switch (T) {
          case "asphalt":
            detail = tex * 44 + pebbles * p2 * (32 + 27 * agg2) - pit * 19 - (P === "cracked" ? 0 : smallCrack * p3 * 46);
            shade -= stain * p4 * 25;
            break;
          case "road": {
            const k = (y * W + x) * 4,
              // Chips cluster in the aggregate and along cracks. Use periodic
              // material coordinates so the worn patches survive a resolution change.
              chips = 0.32 * a + 0.26 * f + 0.25 * agg2 + 0.17 * agg + pit * 0.12,
              loss = smoothstep(0.79 - p3 * 0.37, 0.89 - p3 * 0.37, chips),
              damage = (1 - loss * Math.min(1, p3 * 2.4)) * (1 - p4 * smallCrack * 0.78),
              abrasion = 1 - p3 * (0.08 + stain * 0.36 + pebbles * 0.16);
            roadPrimary = (roadInk[k] / 255) * damage * abrasion;
            roadSecondary = (roadInk[k + 1] / 255) * damage * abrasion;
            t = 0;
            detail =
              tex * (14 + p2 * 24) + (pebbles - 0.2) * p2 * (17 + 15 * agg2) - pit * 12 - smallCrack * p4 * 25;
            shade -= damp * wear * 18;
            break;
          }
          case "dirt":
            t = clamp(0.15 + fb * p3 * 1.8, 0, 1);
            detail =
              tex * 44 +
              (pebbles > 0.5 - p2 * 0.4 ? pebbles * (22 + agg2 * 30) * p2 : 0) +
              (a - 0.5) * p3 * 28 -
              pit * 16;
            shade -= damp * p4 * 45;
            break;
          case "grass":
          case "leaves": {
            // Actual overlapping blades/leaves, not periodic sinusoidal streaks.
            t = clamp(0.2 + fb * p4 * 1.6, 0, 1);
            detail = tex * 30 - pit * 12 + pebbles * 9;
            break;
          }
          case "flat":
            t = clamp(0.15 + (flatCloud(u, v) - 0.5) * p2 * 1.8, 0, 1);
            detail = tex * p3 * 48 + fb * p4 * 42;
            break;
        }
      }
      if (boardGrain) {
        const courses = Math.max(4, rows * 3),
          py = v * courses + (a - 0.5) * 0.05 + (f - 0.5) * 0.018,
          course = Math.floor(py),
          fy = frac(py),
          row = mod(course, courses);
        const endX = u * 2 + hash2(row, 0, seed + 802),
          board = mod(Math.floor(endX), 2),
          fx = frac(endX);
        const jointWidth = 0.004 + gap * 0.19,
          across = Math.min(fy, 1 - fy),
          end = Math.min(fx, 1 - fx);
        const endWidth = 0.0015 + gap * 0.018,
          pixel = 1 / W;
        const courseSeam = 1 - smoothstep(jointWidth * 0.42, jointWidth + 0.44 * courses * pixel, across);
        const buttSeam = 1 - smoothstep(endWidth * 0.35, endWidth + 0.85 * pixel, end);
        const tone = hash2(board, row, seed + 803),
          knot = hash2(board, row, seed + 804),
          knotY = 0.22 + 0.55 * knot;
        const knotRadius = Math.hypot((fx - 0.26 - knot * 0.38) * 4.4, (fy - knotY) * 0.83);
        const loop = (1 - smoothstep(0.025, 0.26, knotRadius)) * (knot > 0.37 ? 0.1 : 0);
        const fibers = boardGrain(u, v + (a - 0.5) * 0.0032 + loop / courses);
        const grainFrequency = mix(13, 20, tone),
          resolvable = smoothstep(1.3, 3.6, W / (courses * grainFrequency));
        const grainRidges = 0.5 - 0.5 * Math.cos(2 * Math.PI * (fy * grainFrequency + fibers * 0.86 + loop * 12));
        const transfer = 0.36 + 0.64 * smoothstep(0.28, 0.77, cloud(u, v) * 0.55 + fibers * 0.45);
        const imprint = ((grainRidges ** 5 - 0.2) * 0.58 * resolvable + (fibers - 0.5) * 0.42) * transfer;
        const seam = Math.max(courseSeam, buttSeam * 0.66);
        const shoulder =
          smoothstep(jointWidth, jointWidth + 0.018, across) *
          (1 - smoothstep(jointWidth + 0.024, jointWidth + 0.091, across));
        edgeDist = Math.max(0, across - jointWidth);
        edgeFace = 1 - seam;
        edgeScale = courses;
        mask = seam * 0.54;
        t = clamp(0.2 + (tone - 0.5) * 0.21 + fb * 0.48, 0, 1);
        detail = detail * 0.78 + imprint * (26 + p1 * 26) - loop * 56 + (tone-.5)*13;
        shade += shoulder * 4 - courseSeam * 19 - buttSeam * 9;
        shapeHeight =
          shapeHeight +
          (tone - 0.5) * 0.037 +
          fb * 0.023 +
          imprint * (0.025 + p1 * 0.033) -
          seam * 0.12 +
          shoulder * 0.019;
      } else if (T === "concrete" && P === "slabs") {
        const nx = Math.max(1, cols),
          ny = Math.max(1, rows),
          px = u * nx + (a - 0.5) * 0.016,
          py = v * ny + (f - 0.5) * 0.017;
        const fx = frac(px),
          fy = frac(py),
          edge = Math.min(fx, 1 - fx, fy, 1 - fy);
        const width = 0.009 + gap * 0.3,
          bevel = width + 0.032 + pit * p2 * 0.022,
          seam = 1 - smoothstep(width * 0.45, bevel, edge);
        const cell = hash2(mod(Math.floor(px), nx), mod(Math.floor(py), ny), seed + 802);
        edgeDist = Math.max(0, edge - width);
        edgeFace = 1 - seam;
        edgeScale = Math.max(nx, ny);
        mask = seam * 0.58;
        t = clamp(0.2 + (cell - 0.5) * 0.15 + fb * 0.61, 0, 1);
        shade -= seam * 15;
        shapeHeight += (cell - 0.5) * 0.046 - seam * 0.21;
      }
      if (mineralStones) {
        const stone = mineralStones(u + wx * 0.015 + (exposedAggregate ? (a-.5)*.008 : 0), v + wy * 0.015),
          distance = stone.distance + (f - 0.5) * 0.24 + (q - 0.5) * 0.12 +
            (exposedAggregate ? (q-.5)*.45+(f-.5)*.43+.37+mineralFleck*.29-(params[5]??50)*.005 : 0);
        const cover = 1 - smoothstep(0.76, 1.1, distance),
          shoulder = 1 - smoothstep(1, 1.37, distance);
        const crest = cover * (0.33 + 0.67 * Math.sqrt(Math.max(0, 1 - distance)));
        const contact = shoulder * (1 - cover),
          colorContrast = exposedAggregate ? 67 : coarseAsphalt ? 12 + p2 * 39 : 32;
        const smallCrack = 1 - smoothstep(0.005, 0.022, crack),
          localGrit = tex * (exposedAggregate ? 21 : 32);
        detail = exposedAggregate ? detail + localGrit * .45 : localGrit - pit * 18 - smallCrack * p3 * 24;
        detail += cover * ((stone.tone - 0.51) * colorContrast + 8) + crest * 9 - contact * 12;
        t = clamp(t + cover * (stone.tone - 0.45) * (exposedAggregate ? -.32 : .48), 0, 1);
        shapeHeight =
          (exposedAggregate ? shapeHeight - .08 : coarseAsphalt ? 0.42 : 0.4) +
          crest * stone.rise * (exposedAggregate ? 0.18 : coarseAsphalt ? 0.05 + 0.19 * p2 : 0.23) +
          tex * 0.041 -
          contact * 0.022 -
          pit * 0.018;
        if (exposedAggregate) advancedRough += 0.08 - cover * (0.19 + stone.tone * 0.09) + contact * 0.035;
      }
      if (mineralFinish) shapeHeight = .5 + (shapeHeight-.5)*(params[4] ?? 55)*.017;
      if (T === "asphalt" && P === "patches") {
        // Saw-cut repairs and narrow trenches, chipped along the aggregate.
        const px = u + wx * 0.008,
          py = v + wy * 0.008,
          row = Math.floor(py * 4),
          band = mod(row, 4),
          across = px * 3 + hash2(band, 0, seed + 721),
          col = mod(Math.floor(across), 3),
          size = hash2(col, band, seed + 923),
          offset = (hash2(col, band, seed + 491) - 0.5) * 0.34,
          box = Math.max((Math.abs(frac(across) - 0.5) - 0.14 - size * 0.3) / 3,
            (Math.abs(frac(py * 4) - 0.5 + offset) - 0.28 + size * 0.17) / 4),
          trench = Math.max(Math.abs(frac(px + seed * 0.017) - 0.5) - 0.043,
            Math.abs(frac(py + seed * 0.023) - 0.5) - 0.38),
          cut = Math.min(size < 0.45 ? 1 : box, trench) + (f - 0.5) * 0.011 + (q - 0.5) * 0.006,
          border = 1 - smoothstep(0.001, 0.006, Math.abs(cut)),
          patchMask = 1 - smoothstep(-0.003, 0.003, cut);
        t = clamp(0.16 + patchMask * 0.58 + fb * 0.36, 0, 1);
        detail -= border * 37;
        shapeHeight = 0.44 + patchMask * 0.1 - border * 0.1 + tex * 0.05;
      }
      if (T === "asphalt" && P === "cracked") {
        const joint = patternCell(T, "random", uu + (f - 0.5) * 0.004, vv + (a - 0.5) * 0.012, 8, 8, seed, 0),
          stress = smoothstep(0.3, 0.63, m * 0.6 + a * 0.28 + f * 0.12),
          width = (0.009 + 0.029 * p3) * (0.3 + stress),
          fissure = (1 - smoothstep(width * 0.22, width, joint.ex)) * stress;
        detail -= fissure * 69;
        shapeHeight = 0.5 - fissure * 0.24 + tex * 0.09;
      }
      if (T === "dirt" && P === "cracked") {
        const poly = patternCell(T, "random", u + wx * 0.016, v + wy * 0.016, 10, 10, seed, 0),
          cr = 1 - smoothstep(0.012, 0.048, poly.ex);
        detail -= cr * 78;
        shapeHeight = 0.5 - cr * 0.32 + tex * 0.09;
      }
      if (T === "dirt" && P === "furrows") {
        const wave = 0.5 + 0.5 * Math.cos((v * 10 + wx * 0.32) * Math.PI * 2);
        detail += (wave - 0.5) * 75;
        shapeHeight = 0.24 + wave * 0.42 + tex * 0.08;
      }
      if (T === "flat" && P !== "classic") {
        t = flatProfile
          ? flatProfile[x]
          : clamp(0.5 + 0.47 * Math.sin(2 * Math.PI * (u + v) * Math.round(1 + p1 * 5) + cloud(u, v) * 7), 0, 1);
        t = clamp(0.5 + (t - 0.5) * (0.44 + p2 * 1.6), 0, 1);
      }
      const manufactured =
        (T === "metal" && P === "polished") || T === "plastic" || T === "mechanical" || T === "fence";
      shade +=
        detail +
        relief +
        (T === "wallpaper"
          ? fb * wear * 19 + tex * grain * 8
          : manufactured
          ? fb * wear * 24 + tex * grain * 6
          : T === "glass"
            ? fb * wear * 4 + tex * grain * 5
            : fb * wear * 44 + tex * grain * 25);
      let r = mix(mix(base[0], alt[0], t) + shade, joint[0] + detail * 0.38 + tex * 18, mask),
        gg = mix(mix(base[1], alt[1], t) + shade, joint[1] + detail * 0.38 + tex * 18, mask),
        b = mix(mix(base[2], alt[2], t) + shade, joint[2] + detail * 0.38 + tex * 18, mask);
      if (T==="wallpaper" && mask) {
        // Accent ink lies on the same paper, including its seams and stains.
        const paper=mask*(shade-tex*18);
        r+=paper; gg+=paper; b+=paper;
      }
      if (mineralFinish && mask) {
        const substrate = mask * (tex * 14 + (a - .5) * 21 + mineralFleck * 25);
        r += substrate; gg += substrate; b += substrate;
      }
      if (accent) {
        r = mix(r, accentR, accent);
        gg = mix(gg, accentG, accent);
        b = mix(b, accentB, accent);
      }
      if (panel) {
        const tint = surfaceRGB;
        r = mix(tint[0] + shade, joint[0] + detail * 0.38 + tex * 18, mask);
        gg = mix(tint[1] + shade, joint[1] + detail * 0.38 + tex * 18, mask);
        b = mix(tint[2] + shade, joint[2] + detail * 0.38 + tex * 18, mask);
      } else if (surfaceRGB) {
        [r, gg, b] = surfaceRGB;
      }
      let opacity = advancedAlpha,
        terrainCover = 0;
      if (decalInk) {
        const i = (y * W + x) * 4;
        opacity = decalInk[i + 3] / 255;
        r = decalInk[i] + tex * grain * 25;
        gg = decalInk[i + 1] + tex * grain * 25;
        b = decalInk[i + 2] + tex * grain * 25;
        shapeHeight = 0.5 + opacity * decalFinish.depth[y * W + x];
        advancedRough = decalFinish.rough[y * W + x];
      }
      if (T === "road") {
        const col = clamp(roadPrimary + roadSecondary, 0, 1),
          paintShade = tex * (20 + grain * 16) + fb * wear * 34 - stain * p3 * 23 - pit * p3 * 52,
          primary = roadPrimary / Math.max(roadPrimary + roadSecondary, 1e-6),
          blend = cutout ? 1 : col;
        r = mix(r, mix(joint[0], alt[0], primary) + paintShade, blend);
        gg = mix(gg, mix(joint[1], alt[1], primary) + paintShade, blend);
        b = mix(b, mix(joint[2], alt[2], primary) + paintShade, blend);
        if (cutout) opacity = col;
      }
      const terrainIndex = (y - startRow) * W + x;
      if (terrain) {
        const k = terrainIndex,
          leaf = T === "leaves";
        terrainCover = terrain.coverage[k] / 255;
        const tone = terrain.tone[k] / 255,
          local = terrain.shade[k] - 128;
        const surfaceNoise = tex * (leaf ? 17 : 7);
        const transmitted = (terrain.transmission?.[k] ?? 0) / 255;
        const fg = [
          mix(base[0], alt[0], tone) + local + surfaceNoise + transmitted * 32,
          mix(base[1], alt[1], tone) + local + surfaceNoise + transmitted * 43,
          mix(base[2], alt[2], tone) + local + surfaceNoise + transmitted * 11,
        ];
        const shadow = leaf ? terrain.shadow[k] * 0.14 : 0;
        const bg = [
            joint[0] + shade * 0.58 - shadow,
            joint[1] + shade * 0.58 - shadow,
            joint[2] + shade * 0.58 - shadow,
          ],
          coverage = cutout ? 1 : terrainCover;
        r = mix(bg[0], fg[0], coverage);
        gg = mix(bg[1], fg[1], coverage);
        b = mix(bg[2], fg[2], coverage);
        if (cutout) opacity = terrainCover;
      }
      if (foliageInk) {
        const j = (y * W + x) * 4;
        opacity = foliageInk[j + 3] / 255;
        const tint = tex * grain * 24 + fb * wear * 20;
        r = foliageInk[j] + tint;
        gg = foliageInk[j + 1] + tint;
        b = foliageInk[j + 2] + tint;
      }
      let height = patterned
        ? mix(0.68, 0.12, mask) + detail * 0.004 + fb * 0.055
        : 0.47 + detail * 0.0045 + fb * 0.12;
      if (roofHeight !== null) height = roofHeight;
      if (shapeHeight !== null) height = shapeHeight;
      if (T === "flat") height = 0.5 + detail * 0.005;
      if (T === "road")
        height = cutout
          ? 0.49 + 0.04 * (roadPrimary + roadSecondary) + tex * 0.018
          : 0.42 + detail * 0.003 + (roadPrimary + roadSecondary) * 0.018;
      if (terrain) height = mix(0.32 + tex * 0.065, terrain.relief[terrainIndex] / 255, terrainCover);
      if (foliageInk) {
        const light = (r * 0.26 + gg * 0.64 + b * 0.1) / 255;
        height = mix(0.5, 0.528 + (light - 0.36) * 0.038 + tex * 0.009, opacity);
        if (plant) {
          const j = (y * W + x) * 4;
          height = 0.5 + opacity * (plant[j + 3] ? (plant[j] / 255 - 0.5) * 1.65 : 0.08 + (light - 0.36) * 0.38);
        }
      }
      if (!architecture) {
        height = (height - 0.5) * calibration.relief;
        microHeight *= calibration.relief;
      }
      let materialID = semantic?.id ?? (mask > 0.55 ? 2 : accent > 0.36 ? 3 : 1),
        metallic =
          semantic?.metallic ?? (fastener > 0 ? fastener * 0.85 : null) ??
          (T === "metal" || T === "fence" || T === "mechanical" || (T === "decal" && P === "metalSign")
            ? (1 - mask) * (1 - accent)
            : 0),
        thickness =
          semantic?.thickness ??
          fabricThickness ??
          (["foliage", "grass", "leaves"].includes(T)
            ? 0.12 + opacity * 0.33
            : T === "glass"
              ? 0.18
              : T === "decal"
                ? 0.06
                : 1);
      if (metalA || metalB) {
        if (T === "brick" || T === "wood" || T === "tile" || T === "checker" || T === "marble")
          inlay += mask * metalA;
        inlay = Math.round(clamp(inlay, 0, 1) * 255) / 255;
        metallic = Math.max(metallic, inlay);
      }
      if (T === "grass") thickness = mix(cutout ? 0 : 1, terrain.thickness[terrainIndex] / 255, terrainCover);
      if (T === "road" && roadPrimary + roadSecondary > 0.5) materialID = 6;
      if (terrain && terrainCover > 0.5) materialID = 7;
      if (foliageInk) materialID = 7;
      if (metallic > 0.55 && !semantic) materialID = 8;
      if (emission > 0.18) materialID = 9;
      // Suppress the generic grain pass where the finish already supplies its own texture.
      const finishNoise = semantic
        ? 1 - Math.max(semantic.fittings || 0, metallic * 0.86, semantic.id === 4 ? 0.88 : 0)
        : T === "metal"
          ? mix(P === "polished" ? 0.05 : 0.18, 1, accent)
          : manufactured
            ? T === "plastic"
              ? 0.08
              : 0.16
            : T === "glass" || T === "marble"
              ? 0.14
              : T === "tile" || T === "checker"
                ? mix(0.16, 1, mask)
                : 1;
      let rough = clamp(
        (advancedRough ?? roughBase) +
          (tex * 0.2 + fb * 0.12) * (T === "wallpaper" ? 0.12 : finishNoise) +
          (T==="wallpaper" ? 0 : mask * 0.14) +
          accent * 0.12 -
          (roadPrimary + roadSecondary) * 0.16,
        0,
        1,
      );
      if (plant) {
        const j = (y * W + x) * 4;
        if (plant[j + 3]) {
          rough = plant[j + 1] / 255 + tex * 0.034;
          thickness = plant[j + 2] / 255;
        }
      }
      if (inlay) rough = mix(rough, metalRough, inlay);
      const k = (y - startRow) * W + x;
      if (surface) {
        if (surface.paneTiltX) {
          const coverage = semantic ? semantic.paneCoverage : 1 - mask;
          if (coverage > 0) {
            const key = semantic ? semantic.paneKey : paneKey;
            const tile = semantic ? Math.floor(u * cols) + cols * Math.floor(v * rows) : 0;
            const angle = hash2(key, tile, seed + 1747) * Math.PI * 2;
            const slope = paneTilt * coverage * (0.28 + 0.72 * hash2(key, tile, seed + 1801));
            surface.paneTiltX[k] = Math.round(slope * Math.cos(angle));
            surface.paneTiltY[k] = Math.round(slope * Math.sin(angle));
          }
        }
        if (surface.glazing) {
          const reflectivity = semantic ? semantic.glazing ?? 0 : 0.48 * (1 - mask);
          surface.glazing[k] = Math.round(255 * clamp(reflectivity, 0, 1));
        }
        if (surface.contactShadow)
          surface.contactShadow[k] = plant ? plantContact(x, y) : Math.round(255 * (semantic?.contact ?? 0));
        if (surface.thickness) surface.thickness[k] = Math.round(clamp(thickness, 0, 1) * 255);
      }
      const fitting = semantic?.fittingHeight ?? 0;
      if (checkpoint) {
        saveLayerPixel(checkpoint.base, k, r, gg, b, height, rough, metallic, emission, materialID);
        const c = checkpoint.context, j = k * 7;
        c[j] = opacity;
        c[j + 1] = mask;
        c[j + 2] = edgeFace;
        c[j + 3] = edgeDist;
        c[j + 4] = edgeScale;
        c[j + 5] = microHeight;
        c[j + 6] = fitting;
      }
      composite(k, x, y, u, v, wx, uu, vv, f, pix, opacity, mask, edgeFace, edgeDist, edgeScale,
        microHeight, fitting, r, gg, b, height, rough, metallic, emission, materialID);
    }
  if (checkpoint && !reuse) {
    // Worker result buffers are transferred to the UI. Keep independent copies.
    for (const name of ["glazing", "contactShadow", "thickness", "glassCutout", "paneTiltX", "paneTiltY"])
      if (surface[name]) checkpoint.fixed[name] = surface[name].slice();
  }
  return rgba;

  function composite(k, x, y, u, v, wx, uu, vv, f, pix, opacity, mask, edgeFace, edgeDist, edgeScale,
    microHeight, fitting, r, gg, b, height, rough, metallic, emission, materialID) {
    for (let index = firstLayer; index < layerFns.length; index++) {
      if (checkpoint?.prefix && index === checkpoint.target && index !== checkpoint.start)
        saveLayerPixel(checkpoint.prefix, k, r, gg, b, height, rough, metallic, emission, materialID);
      const z = layerFns[index];
      if (!z) continue;
      // Empty marks leave only blendChannel's input clamp. Avoid sampling
      // three noise fields and any geometry mask across the unmarked area.
      if (z.marks && !z.marks[y * W + x]) {
        r = clamp(r, 0, 255);
        gg = clamp(gg, 0, 255);
        b = clamp(b, 0, 255);
        continue;
      }
      const {
          l,
          n,
          n2,
          wide,
          dx,
          dy,
          color,
          op,
          s,
          coverage,
          soft,
          detail: layerDetail,
          marks,
          patch,
          depthAtZero,
          depthAtOne,
        } = z,
        A = n(uu, vv),
        Q = n2(uu, vv),
        H = wide(u, v),
        threshold = 0.84 - coverage * 0.64,
        softness = 0.025 + soft * 0.25;
      let alpha = 0,
        shift = 0;
      const natural = A * 0.56 + Q * 0.28 + H * 0.16 + (Q - H) * (layerDetail - 0.5) * 0.24;
      const cov = (z) => smoothstep(threshold, threshold + softness, z);
      switch (l.type) {
        case "gradient": {
          const angle = (l.angle * Math.PI) / 180,
            cs = Math.cos(angle),
            sn = Math.sin(angle);
          let D =
            l.gradientMode === "linear"
              ? clamp(0.5 + (u - 0.5) * cs + (v - 0.5) * sn, 0, 1)
              : (1 - Math.cos(2 * Math.PI * ((u * dx) / 3 + (v * dy) / 3) * Math.max(1, s))) * 0.5; // periodic mode uses integer direction below
          if (l.gradientMode !== "linear")
            D = (1 - Math.cos(2 * Math.PI * (u * dx + v * dy) * Math.max(1, Math.round(s / 3)))) * 0.5;
          alpha = op * cov(D);
          break;
        }
        case "noise":
          alpha = op * mix(0.2, 1, coverage);
          shift = (A - 0.5) * 138 + (Q - 0.5) * 65;
          break;
        case "stains":
          alpha = cov(natural) * op;
          shift = (Q - 0.5) * 25;
          break;
        case "scratches": {
          if (marks) break;
          const line = frac((u * dx + v * dy) * Math.max(1, Math.round(s / 3)) + Q * 0.1);
          alpha = (1 - smoothstep(0.006, 0.009 + soft * 0.036, Math.min(line, 1 - line))) * cov(H) * op;
          break;
        }
        case "moss":
          alpha = cov(natural) * op * (patterned ? 0.53 + 0.47 * mask : 1);
          shift = (Q - 0.5) * 61;
          break;
        case "cracks":
          alpha = (1 - smoothstep(0.004, 0.007 + soft * 0.035, Math.abs(A - 0.5))) * cov(H) * op;
          break;
        case "rust":
          alpha = cov(natural) * op;
          shift = (Q - 0.5) * 91 - (f - 0.5) * 23;
          break;
        case "dust":
          alpha = cov(A * 0.44 + Q * 0.56) * op;
          break;
        case "speckles":
          alpha = cov(Q) * op;
          shift = (pix - 0.5) * 32;
          break;
        case "peel":
          alpha = cov(A * 0.44 + Q * 0.56) * op;
          shift = (f - 0.5) * 38;
          break;
        case "edge": {
          const width = (0.012 + (s / 48) * 0.14) * (0.52 + Q * 0.94),
            wearBand = edgeFace * (1 - smoothstep(width * (0.12 + 0.6 * (1 - soft)), width, edgeDist)),
            geometry = edgeSample
              ? edgeSample(
                  u,
                  v,
                  Math.max(0.004, Math.min(T === "window" || T === "door" ? 0.022 : 0.05, width / edgeScale)),
                  soft,
                  opacity,
                )
              : 0;
          // Coverage controls the gaps along the actual edge, never its location.
          const patch =
            coverage <= 0
              ? 0
              : coverage >= 0.995
                ? 1
                : smoothstep(0.73 - coverage * 0.62, 0.88 - coverage * 0.62, A * 0.65 + Q * 0.35);
          alpha = op * Math.max(wearBand, geometry) * patch;
          break;
        }
        case "water": {
          let streak = vertical(u + wx * 0.009, v) * 0.7 + A * 0.3;
          alpha = cov(streak) * op;
          shift = (Q - 0.5) * 20;
          break;
        }
        case "gravel":
          alpha = cov(Q * 0.65 + A * 0.35) * op;
          shift = (Q - 0.5) * 70;
          break;
      }
      if (marks)
        alpha = (marks[y * W + x] / 255) * op * (l.type === "moss" && patterned ? 0.53 + 0.47 * mask : 1);
      if (patch) {
        const distance = Math.hypot(u - patch.x, v - patch.y) / patch.radius;
        alpha *= 1 - smoothstep(1 - patch.fade, 1, distance);
      }
      if (z.geometryMask) alpha *= z.geometryMask(u, v);
      if (
        surface?.materialId &&
        alpha > 0.5 &&
        ["rust", "moss", "dust", "gravel", "peel", "stains"].includes(l.type)
      )
        materialID = 16 + Math.min(7, index);
      if (["rust", "moss", "dust", "peel", "stains"].includes(l.type)) {
        metallic *= 1 - alpha;
        emission *= 1 - alpha * 0.8;
      }
      if (surface) {
        height += alpha * mix(depthAtZero, depthAtOne, l.type === "noise" ? A : Q);
        if (l.type === "water") rough -= alpha * 0.24;
        else if (["rust", "moss", "dust", "gravel", "peel"].includes(l.type)) rough += alpha * 0.19;
        else if (l.type === "edge") rough -= alpha * 0.16;
      }
      r = blendChannel(r, color[0] + shift, l.blend, alpha);
      gg = blendChannel(gg, color[1] + shift, l.blend, alpha);
      b = blendChannel(b, color[2] + shift, l.blend, alpha);
    }
    if (surface) {
      surface.height[k] = clamp(0.5 + height / heightRange, 0, 1);
      if (surface.microHeight) surface.microHeight[k] = microHeight / heightRange;
      if (surface.fittingHeight) surface.fittingHeight[k] = fitting / heightRange;
      surface.roughness[k] = clamp(rough, 0, 1);
      if (surface.materialId) {
        surface.materialId[k] = opacity > 0.02 ? materialID : 0;
        surface.metallic[k] = Math.round(clamp(metallic, 0, 1) * 255);
        surface.emission[k] = Math.round(clamp(emission, 0, 1) * 255);
      }
    }
    const i = k * 4;
    rgba[i] = r;
    rgba[i + 1] = gg;
    rgba[i + 2] = b;
    rgba[i + 3] = Math.round(opacity * 255);
  }
}
