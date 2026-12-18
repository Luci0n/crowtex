"use strict";

function geometryBase(g, W) {
  // The mask source depends on the bare material only. Hold at most one per worker.
  const N = Math.min(W, 256),
    // Anchor paths and masks to the still surface. Sampling moving waves or
    // blades here would route vines and fractures differently on every frame.
    bare = { ...g, layers: [], previewCycle: undefined },
    key = N + ":" + JSON.stringify(bare);
  if (geometryBase.last?.key === key) return geometryBase.last;
  const sf = { height: new Float32Array(N * N), roughness: new Float32Array(N * N) },
    rgba = makeProcedural(bare, N, sf);
  const calibration = sf.heightCalibration;
  // Match the generator-relative thresholds used by saved layer masks.
  if (calibration?.relief)
    for (let i = 0; i < sf.height.length; i++)
      sf.height[i] = clamp(0.5 + ((sf.height[i] - 0.5) * calibration.range) / calibration.relief, 0, 1);
  return (geometryBase.last = { key, N, raw: sf.height, rgba, wrap: sf.wrap ?? true });
}
function geometryLayerSampler(base, l) {
  const { N, raw, wrap } = base,
    mode = l.maskMode,
    r = Math.max(1, Math.round(((l.maskRadius ?? 5) * N) / 256)),
    f = mode === "height" || mode === "low" ? raw : blurField(raw, N, N, 1, wrap),
    out = new Float32Array(N * N),
    index = (x, y) => (wrap ? mod(y, N) : clamp(y, 0, N - 1)) * N + mod(x, N),
    at = (x, y) => f[index(x, y)],
    cut = (l.maskThreshold ?? 50) / 100,
    fall = Math.max(0.005, ((l.maskFalloff ?? 25) / 100) * 0.32);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * N + x,
        h = f[i];
      let v = h;
      if (mode === "low") v = 1 - h;
      if (mode === "convex" || mode === "cavity") {
        const ring =
          (at(x + r, y) +
            at(x - r, y) +
            at(x, y + r) +
            at(x, y - r) +
            at(x + r, y + r) +
            at(x - r, y + r) +
            at(x + r, y - r) +
            at(x - r, y - r)) /
          8;
        v = clamp((mode === "convex" ? h - ring : ring - h) * 5, 0, 1);
      }
      let m = smoothstep(cut - fall, cut + fall, v);
      if ((mode === "convex" || mode === "cavity") && v < 0.0001) m = 0;
      out[i] = l.maskInvert ? 1 - m : m;
    }
  return (u, v) => {
    const x = frac(u) * N - 0.5,
      y = frac(v) * N - 0.5,
      ix = Math.floor(x),
      iy = Math.floor(y),
      a = x - ix,
      b = y - iy,
      read = (x, y) => out[index(x, y)];
    return mix(mix(read(ix, iy), read(ix + 1, iy), a), mix(read(ix, iy + 1), read(ix + 1, iy + 1), a), b);
  };
}
function structuralEdgeSampler(g, W, base) {
  const { N, raw, rgba, wrap } = base || geometryBase(g, W),
    h = new Float32Array(N * N),
    alphaDist = alphaEdgeDistance(rgba, N, 24, wrap);
  const coord = wrap ? x=>mod(x,N) : x=>clamp(x,0,N-1);
  const index = (x,y)=>coord(y)*N+coord(x);
  for (let y=0;y<N;y++) for (let x=0;x<N;x++) {
    const i=y*N+x;
    h[i]=(raw[i]*4+raw[index(x-1,y)]+raw[index(x+1,y)]+raw[index(x,y-1)]+raw[index(x,y+1)])/8;
  }
  // Interpolate both the silhouette and the relief. Stepping by whole mask
  // pixels produces square chips, especially when a 256px mask drives a 2K map.
  function read(field,x,y) {
    const ix=Math.floor(x),iy=Math.floor(y),a=x-ix,b=y-iy;
    const left=coord(ix), right=coord(ix+1), top=coord(iy)*N, bottom=coord(iy+1)*N;
    return mix(mix(field[top+left],field[top+right],a),mix(field[bottom+left],field[bottom+right],a),b);
  }
  return (u,v,width,soft,alpha)=>{
    if (alpha<=0) return 0;
    const x=u*N-.5,y=v*N-.5,r=Math.max(.8,width*N),here=read(h,x,y);
    let low=here,high=here;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;
      const d=dx&&dy ? r*.7071 : r;
      const val=read(h,x+dx*d,y+dy*d);
      low=Math.min(low,val);
      high=Math.max(high,val);
    }
    const cliff=smoothstep(.035,.14,here-low)*(1-smoothstep(.022,.105,high-here));
    const silhouette=(1-smoothstep(r*(.55-soft*.4),r+.5,read(alphaDist,x,y)))*smoothstep(.08,.65,alpha);
    return Math.max(cliff,silhouette);
  };
}
function makeScratchMask(l, W, salt) {
  const mask = new Uint8Array(W * W),
    rand = (i, k) => hash2(i, k, salt);
  const count = Math.round(2 + l.scale * 2.2),
    coverage = (l.coverage ?? 55) / 100,
    detail = (l.detail ?? 50) / 100;
  const lengthScale = mix(0.012, 0.27, ((l.markSize ?? 48) / 100) ** 1.32) * W;
  const widthScale = mix(0.00019, 0.0043, ((l.markWidth ?? 27) / 100) ** 1.65) * W;
  const soft = (l.softness ?? 45) / 100,
    angle = (l.angle * Math.PI) / 180,
    scattered = l.pattern === "scattered";
  for (let i = 0; i < count; i++) {
    if (rand(i, 0) >= coverage) continue;
    const heading = scattered
      ? rand(i, 1) * Math.PI * 2
      : angle + (rand(i, 1) - 0.5) * mix(0.12, 0.82, detail) + (rand(i, 2) < 0.5 ? Math.PI : 0);
    const ux = Math.cos(heading),
      uy = Math.sin(heading),
      length = lengthScale * mix(0.3, 1.28, rand(i, 3)),
      width = Math.max(0.14, widthScale * mix(0.48, 1.35, rand(i, 4))),
      x0 = rand(i, 5) * W,
      y0 = rand(i, 6) * W,
      strength = mix(0.49, 0.98, rand(i, 7));
    let x = x0 - ux * length * 0.5,
      y = y0 - uy * length * 0.5;
    for (let segment = 1; segment <= 5; segment++) {
      const t = segment / 5,
        jog = (rand(i, 8 + segment) - 0.5) * length * detail * 0.061,
        bx = x0 + ux * length * (t - 0.5) - uy * jog,
        by = y0 + uy * length * (t - 0.5) + ux * jog;
      const dx = bx - x,
        dy = by - y,
        len2 = Math.max(0.001, dx * dx + dy * dy),
        pad = width + 1,
        rough = rand(i, 21 + segment);
      for (let py = Math.floor(Math.min(y, by) - pad); py <= Math.ceil(Math.max(y, by) + pad); py++)
        for (let px = Math.floor(Math.min(x, bx) - pad); px <= Math.ceil(Math.max(x, bx) + pad); px++) {
          const cx = px + 0.5 - x,
            cy = py + 0.5 - y,
            along = clamp((cx * dx + cy * dy) / len2, 0, 1),
            progress = (segment - 1 + along) / 5;
          const distance = Math.hypot(cx - dx * along, cy - dy * along);
          if (distance > pad) continue;
          const taper = 0.16 + 0.84 * Math.sin(progress * Math.PI) ** 0.58,
            r = width * taper * mix(0.78, 1, rough);
          const grain = mix(1, 0.48 + 0.52 * hash2(Math.floor(progress * 27), i, salt + 81), detail);
          const value =
            (1 - smoothstep(Math.max(0, r - 0.51 - soft * 0.21), r + 0.57 + soft * 0.27, distance)) *
            strength *
            grain;
          const index = mod(py, W) * W + mod(px, W);
          mask[index] = Math.max(mask[index], Math.round(value * 255));
        }
      x = bx;
      y = by;
    }
  }
  return mask;
}
// Follow the actual bond. The candidate grid contains every possible joint
// endpoint. patternCell rejects edges that would cross the face of a brick.
function brickCrackRoute(layout, cols, rows, stagger, gap, layer, salt, chips = null) {
  const follow = (layer.buildup ?? 60) / 100;
  if (!gap || !follow) return null;
  const vertical = layout === "vertical", stacked = layout === "stack",
    paving = layout === "basket" || layout === "herringbone",
    offset = !stacked && (layout === "classic" || vertical) ? stagger % 1 : 0,
    nx = layout === "basket" ? 4*Math.round(cols/2) :
      layout === "herringbone" ? 6*Math.max(1,Math.round(cols/3)) :
      layout === "flemish" ? 6*Math.max(1,Math.round(cols/2)) :
      layout === "english" ? 4*cols : offset ? 2*cols : cols,
    ny = paving ? nx : rows,
    X = i => (i + (offset && mod(i,2) ? 1-2*offset : 0))/nx,
    point = (i,j) => vertical ? [j/ny,X(i)] : [X(i),j/ny],
    directions = [[1,0],[0,1],[-1,0],[0,-1]],
    rand = (i,j) => hash2(i,j,salt+422),
    // Header courses have twice as many joints as stretcher courses.
    jointCols = layout === "english" ? 2*cols :
      layout === "flemish" ? 2*Math.max(1,Math.round(cols/2)) : cols,
    width = gap/(paving ? nx : Math.max(cols,jointCols,rows,layout === "flemish" ? rows*jointCols/cols : 0)),
    jagged = (layer.softness ?? 45)/100,
    jitter = width * (0.22 + 1.45*jagged) * (1.16-follow*0.24);
  function walk(i,j,angle,length,key) {
    const nodes = [], dx=Math.cos(angle), dy=Math.sin(angle);
    let [x,y]=point(i,j), travelled=0, previous=-1;
    nodes.push([x,y,i,j]);
    for(let step=0; travelled<length && step<4*(nx+ny); step++) {
      let best=-Infinity, next;
      for(let d=0;d<4;d++) {
        if (previous>=0 && (previous+2)%4===d) continue;
        const [di,dj]=directions[d], [u,v]=point(i+di,j+dj);
        const cell=patternCell("brick",layout,(x+u)/2,(y+v)/2,cols,rows,salt,stagger);
        if (Math.min(cell.ex,cell.ey)>1e-7) continue;
        const dist=Math.hypot(u-x,v-y);
        const progress=((u-x)*dx+(v-y)*dy)/dist;
        const lag=Math.abs((u-nodes[0][0])*dy-(v-nodes[0][1])*dx);
        const score=progress - lag*Math.min(nx,ny)*0.88 + rand(key+step,40+d)*0.37;
        if (score>best) { best=score; next=[u,v,i+di,j+dj,d,dist]; }
      }
      if (!next) break;
      const [u,v,ii,jj,d,dist]=next, part=Math.min(1,(length-travelled)/dist);
      nodes.push([mix(x,u,part),mix(y,v,part),ii,jj]);
      travelled+=dist;
      x=u; y=v; i=ii; j=jj; previous=d;
    }
    const line=[nodes[0]];
    for(let k=1;k<nodes.length;k++) {
      const [a,b]=nodes[k-1], [u,v]=nodes[k], len=Math.hypot(u-a,v-b);
      if (len<1e-8) continue;
      // Drift between uneven anchor points, then fracture the short spans.
      // Pin ends to the graph so forks stay joined and corners don't detach.
      const n=Math.max(1,Math.ceil(len*230)),
        spans=Math.max(2,Math.round(len*(25+rand(key+k,84)*38))),
        anchor=j=>j===0 || j===spans ? 0 : rand(key+k*509,j)*2-1,
        limit=Math.min(0.84*width,len*0.32);
      for(let t=1;t<=n;t++) {
        const f=t/n, p=f*spans, h=Math.floor(p),
          drift=mix(anchor(h),anchor(h+1),p-h),
          grit=(rand(key+k*257,t)-0.5)*(0.38+0.48*jagged),
          wobble=t===n ? 0 : clamp(jitter*(drift+grit),-limit,limit);
        line.push([mix(a,u,f)+(v-b)*wobble/len,mix(b,v,f)-(u-a)*wobble/len]);
      }
    }
    return {line,nodes};
  }
  function damageTurns(nodes,key) {
    if (!chips) return;
    for(let k=1;k<nodes.length-1;k++) {
      const [x,y]=nodes[k], [ax,ay]=nodes[k-1], [bx,by]=nodes[k+1];
      // Only the quadrant between the incoming and outgoing legs is damaged.
      if ((ax-x)*(by-y)===(ay-y)*(bx-x)) continue;
      chips.corner(x,y,Math.sign(ax+bx-2*x),Math.sign(ay+by-2*y),
        width,Math.min(Math.abs(ax-bx),Math.abs(ay-by)),key+k);
    }
  }
  return (id,length) => {
    // At the normal setting, route the full network. Lower settings let
    // secondary splits leave the bed without changing the chosen staircase.
    if ((id ? rand(id,1) : 0.025) >= follow/0.55) return null;
    const angle=layer.pattern==="directional" ? layer.angle*Math.PI/180 :
        (rand(id,4)<0.5 ? -1 : 1)*(0.56+rand(id,5)*0.47)+(rand(id,6)<0.5 ? 0 : Math.PI);
    // Aim the longest split through the tile. Secondary splits can wrap freely.
    const x=id ? rand(id,2) : 0.38+0.24*rand(id,2)-0.46*length*Math.cos(angle),
      y=id ? rand(id,3) : 0.38+0.24*rand(id,3)-0.46*length*Math.sin(angle),
      i=Math.round((vertical ? y : x)*nx),
      j=paving ? 2*Math.round(y*ny/2) : Math.round((vertical ? x : y)*ny),
      key=10007*(id+1), paths=[],
      main=walk(i,j,angle,length*1.35,key);
    paths.push(main.line);
    damageTurns(main.nodes,key);
    const forks=(layer.detail ?? 50)/100;
    for(let k=1;k<main.nodes.length-1 && paths.length<4;k++) {
      if (rand(key,k)>forks*0.48) continue;
      const [x,y,ii,jj]=main.nodes[k], a=main.nodes[k-1], b=main.nodes[k+1];
      const branch=walk(ii,jj,angle+(rand(key,k+81)<0.5?-1:1)*1.57,
        length*(0.13+rand(key,k+93)*0.25),key+k*1009);
      const tip=branch.nodes[1];
      if (!tip || [a,b].some(p=>(p[0]-x)*(tip[0]-x)+(p[1]-y)*(tip[1]-y)>0)) continue;
      paths.push(branch.line);
      damageTurns(branch.nodes,key+k*1009);
    }
    return paths;
  };
}

// Scatter small breakaways on one bank of the fracture at a time. Use a
// separate hash stream so changing edge damage never moves the main split.
function crackChips(type, pattern, l, W, salt, cavity) {
  const amount = (l.markSize ?? 48) / 100;
  if (!amount) return null;
  const plaster = type === "plaster",
    masonry = ["brick", "stone", "cobble", "tile", "checker", "roof"].includes(type),
    wood = ["wood", "bark", "panel"].includes(type),
    gritty = ["concrete", "asphalt", "road", "rock", "dirt"].includes(type),
    grainAngle = type === "bark" || pattern === "classic" ? Math.PI/2 :
      ["horizontal", "aligned", "staggered", "lap"].includes(pattern) ? 0 : null,
    scale = plaster ? 1.44 : gritty ? 1.06 : masonry ? 0.97 : wood ? 0.8 : 0.46,
    N = 48, bins = Array.from({length:N*N}, () => []),
    grain = periodicField(salt+611, 227), grit = periodicField(salt+612, 483),
    result = {};
  function add(x, y, a, b, angle, tone, corner = null) {
    const chip = { x:frac(x), y:frac(y), a, b, c:Math.cos(angle), s:Math.sin(angle), tone, corner };
    const pad = Math.max(a,b)*1.85 + Math.min(0.012, 0.7/W);
    for (let j=Math.floor((y-pad)*N); j<=Math.floor((y+pad)*N); j++)
      for (let i=Math.floor((x-pad)*N); i<=Math.floor((x+pad)*N); i++)
        bins[mod(j,N)*N+mod(i,N)].push(chip);
  }
  function corner(x,y,sx,sy,width,span,key) {
    const rand=j=>hash2(key,j,salt+655);
    if (rand(0)>amount*0.68 || span<width*3) return;
    const reach=Math.min(span*0.45,0.052,(width+0.003)*(1.8+2.6*amount)*(0.78+rand(1)*0.61)),
      a=reach*(0.74+rand(2)*0.48), b=reach*(0.74+rand(3)*0.48);
    add(x,y,a,b,0,rand(4),{sx,sy,width});
    // Small pits at the newly exposed diagonal fracture face.
    for (let j=0;j<4;j++) {
      const t=rand(5+j), r=reach*(0.07+rand(11+j)*0.11);
      add(x+sx*(width+a*t),y+sy*(width+b*(1-t)),r,r*0.65,rand(21+j)*Math.PI,rand(31+j));
    }
  }
  function scatter(x,y,angle,radius,key) {
    const rand = j => hash2(key,j,salt+610);
    if (radius < 0.00012 || rand(0) > amount*0.76) return;
    const side = rand(1)<0.5 ? -1 : 1,
      size = Math.min(0.024,scale*(0.45+1.6*amount)*Math.sqrt(radius*0.021)*(0.34+rand(2)**2*1.55)),
      offset = side*(radius+size*0.28),
      cx = x - Math.sin(angle)*offset, cy = y + Math.cos(angle)*offset,
      axis = wood ? (grainAngle ?? Math.round(angle/(Math.PI/2))*Math.PI/2) : angle+(rand(3)-0.5)*1.5;
    add(cx,cy,size*(wood?1.75:1.1),size*(wood?0.24:0.51+rand(4)*0.47),axis,rand(5));
    for(let j=0;j<(gritty?5:2);j++) {
      const a=angle+side*rand(7+j)*Math.PI, d=size*(0.68+rand(13+j)*0.73),
        r=size*(0.11+rand(19+j)*0.25);
      add(cx+Math.cos(a)*d,cy+Math.sin(a)*d,r,r*0.76,a,rand(25+j));
    }
  }
  function sample(u,v,edge,joint) {
    const list=bins[Math.floor(v*N)*N+Math.floor(u*N)];
    if (!list.length) return null;
    const granule=grain(u,v)*0.62+grit(u,v)*0.38-0.5,
      mortar=masonry ? clamp(joint,0,1) : 0,
      recess=cavity ? cavity(u,v)*(l.buildup ?? 60)/100 : 0,
      weakness=masonry ? 0.83+0.4*(1-smoothstep(0,0.08,edge))+0.2*mortar : 1+0.32*recess;
    let cut=0, lip=0, tone=0, depth=0, cornerDepth=0;
    for(const m of list) {
      const x=u-m.x-Math.round(u-m.x), y=v-m.y-Math.round(v-m.y),
        a=(x*m.c+y*m.s)/m.a, b=(y*m.c-x*m.s)/m.b;
      if (m.corner) {
        const {sx,sy,width}=m.corner, dx=x*sx, dy=y*sy;
        if (dx<0 || dy<0) continue;
        const rim=1-(dx-width)/m.a-(dy-width)/m.b+granule*0.69,
          aa=Math.min(1,0.78/(W*Math.min(m.a,m.b))),
          inside=smoothstep(-aa,aa,rim)*(1-mortar);
        lip=Math.max(lip,(1-mortar)*(1-smoothstep(0,aa+0.1,Math.abs(rim))));
        const plane=clamp(0.28+0.75*rim+granule*0.36,0.12,1);
        cornerDepth=Math.max(cornerDepth,inside*plane);
        if (inside>cut) {
          cut=inside;
          tone=m.tone;
          depth=plane;
        }
        continue;
      }
      // Intersect uneven planes to give each missing flake a broken edge.
      const d=Math.max(Math.abs(a+b*0.13),Math.abs(b-a*0.17),
        Math.abs(a*0.76+b*0.72),Math.abs(a*0.81-b*0.56));
      const rim=weakness*(0.88+granule*(gritty?0.88:0.54))-d,
        aa=Math.min(0.012,0.62/W)/m.b, weight=Math.min(1,1/aa);
      if (rim < -aa-0.21) continue;
      const inside=smoothstep(-aa,aa,rim)*weight;
      lip=Math.max(lip,(1-smoothstep(0,0.19+aa,Math.abs(rim+0.06)))*weight);
      if (inside>cut) {
        cut=inside;
        tone=m.tone;
        depth=clamp(0.23+rim*0.41+tone*0.16+granule*0.25,0.08,0.83);
      }
    }
    if (!cut && !lip) return null;
    const fresh=lip*(1-cut);
    result.coverage=cut;
    result.cornerDepth=cornerDepth;
    result.shade=fresh*25-cornerDepth*17+cut*((plaster?-44:-23)+granule*(gritty?122:74)+(tone-0.5)*46);
    result.warm=cut*(plaster?13:type==="brick"?17*(1-mortar):wood?12:2);
    result.depth=cut*depth*(plaster?0.76:wood?0.6:1);
    return result;
  }
  return {scatter,corner,sample};
}

// Grow in tile coordinates, independently of the render band. Rasterize only
// the requested rows so a 2K export doesn't keep a full image per worker.
// Build contact from the visible silhouette in tile space. Two radii keep a
// tight seam near the caster and a softer falloff farther onto the substrate.
function layerContactGain(l) {
  const link=l.link;
  const lift=link?.offsetMM || 0;
  if (link && flatConnection(link.generator) && lift<=0) return 0;
  const relief=link ? link.depth/100 : (l.relief??50)/50;
  return clamp(relief+lift/30,0,1)/(1+Math.max(0,lift)*.022);
}
function layerContact(z,W) {
  const {placed,l,ivy,geometryMask,patch}=z;
  const strength=((placed ? l.link.contact : l.contact) ?? 70)*l.opacity/10000;
  const lift=placed ? (l.link.offsetMM || 0) : 0;
  const relief=placed ? l.link.depth/100 : z.relief;
  const gain=strength*layerContactGain(l);
  if (!gain) return null;
  const n=Math.min(768,W), mask=new Float32Array(n*n);
  const wrap=!!ivy || l.link.wrapEdges;
  const spread=clamp(.5+.5*relief+lift/32,.4,2.4);
  const r=Math.max(1,Math.round(n*.0026*spread));
  const R=Math.max(r+1,Math.round(n*.007*spread));
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const u=(x+.5)/n,v=(y+.5)/n;
    let a;
    if (placed) {
      const i=placed.index(u,v);
      if (i<0) continue;
      a=placed.pixels[i*4+3];
    } else {
      const i=(Math.floor(v*W)*W+Math.floor(u*W))*4;
      a=ivy[i];
      if (!a) continue;
      if (patch) a*=1-smoothstep(1-patch.fade,1,Math.hypot(u-patch.x,v-patch.y)/patch.radius);
      if (geometryMask) a*=geometryMask(u,v);
    }
    mask[y*n+x]=a/255;
  }
  const near=blurField(mask,n,n,r,wrap), soft=blurField(mask,n,n,R,wrap);
  const field=new Uint8ClampedArray(n*n);
  const at=i=>wrap ? mod(i,n) : clamp(i,0,n-1);
  const shift=Math.round(R*.38);
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=y*n+x;
    field[i]=255*gain*(near[i]*1.12+soft[at(y-shift)*n+at(x-shift)]*.83);
  }
  if (W===n) return (x,y)=>field[y*n+x]/255;
  return (x,y)=>{
    const u=(x+.5)*n/W-.5,v=(y+.5)*n/W-.5;
    const a=Math.floor(u),b=Math.floor(v),i=at(a),j=at(a+1),p=at(b)*n,q=at(b+1)*n;
    return mix(mix(field[p+i],field[p+j],u-a),mix(field[q+i],field[q+j],u-a),v-b)/255;
  };
}

// Distances are normalized to texture width. Cache the field with the
// still mask so editing reach and playing an animation reuse the same roots.
function layerSilhouette(base){
  if("layerShape" in base)return base.layerShape;
  const {N,rgba}=base, d=new Float32Array(N*N);
  let count=0,left=N,right=-1;
  for(let y=0;y<N;y++){
    let last=-2*N;
    for(let x=0;x<N;x++){
      const i=y*N+x;
      if(rgba[i*4+3]>24){
        last=x;
        left=Math.min(left,x);
        right=Math.max(right,x);
        count++;
      }
      d[i]=x-last;
    }
    last=3*N;
    for(let x=N-1;x>=0;x--){
      const i=y*N+x;
      if(!d[i])last=x;
      d[i]=Math.min(d[i],last-x)**2;
    }
  }
  if(!count)return base.layerShape={empty:true};
  if(count===N*N)return base.layerShape=null;
  // Lower envelope of squared distances to each row, one column at a time.
  const cost=new Float64Array(N),rows=new Int32Array(N),cuts=new Float64Array(N+1);
  for(let x=0;x<N;x++){
    let k=0;
    rows[0]=0;cuts[0]=-Infinity;cuts[1]=Infinity;
    for(let y=0;y<N;y++){
      cost[y]=d[y*N+x]+y*y;
      if(!y)continue;
      let split;
      while(true){
        const r=rows[k];
        split=(cost[y]-cost[r])/(2*(y-r));
        if(split>cuts[k])break;
        k--;
      }
      rows[++k]=y;cuts[k]=split;cuts[k+1]=Infinity;
    }
    k=0;
    for(let y=0;y<N;y++){
      while(cuts[k+1]<y)k++;
      const r=rows[k];
      d[y*N+x]=Math.sqrt(cost[r]+y*y-2*y*r)/N;
    }
  }
  function distance(u,v){
    if(u<0 || u>=1 || v<0 || v>=1)return Infinity;
    const x=clamp(u*N-.5,0,N-1),y=clamp(v*N-.5,0,N-1);
    const a=Math.floor(x),b=Math.floor(y),i=b*N+a,j=i+(a<N-1?1:0),dy=b<N-1?N:0;
    return mix(mix(d[i],d[j],x-a),mix(d[i+dy],d[j+dy],x-a),y-b);
  }
  function root(u,v){
    const x=left+u*(right-left),y=v*(N-1);
    let best=Infinity,origin;
    for(let i=0;i<d.length;i++)if(!d[i]){
      const dx=i%N-x,dy=Math.floor(i/N)-y;
      const score=dx*dx+dy*dy*.16;
      if(score<best){best=score;origin=[(i%N+.5)/N,(Math.floor(i/N)+.5)/N];}
    }
    return origin;
  }
  return base.layerShape={distance,root};
}

function ivyLayer(l, W, salt, cavity, start, end, base) {
  const shape=base && layerSilhouette(base),reach=(l.outsideReach ?? 4)/100;
  const ink = new Uint8ClampedArray(W * (end - start) * 4),
    length = (l.coverage ?? 55) / 100,
    size = 0.017 + 0.098 * ((l.markSize ?? 48) / 100) ** 1.4,
    radius = 0.0009 + 0.0048 * (l.markWidth ?? 27) / 100,
    branches = (l.detail ?? 50) / 100,
    density = (l.softness ?? 45) / 100,
    follow = (l.buildup ?? 60) / 100,
    random = (i, j) => hash2(i, j, salt),
    leaves = [];
  if(shape?.empty)return ink;
  // Coverage, lightness, tint and relief. Overlapping leaves cover older ones.
  function paint(i, a, shade, tint, height) {
    if(shape && reach){
      const p=i/4,dist=shape.distance((p%W+.5)/W,(Math.floor(p/W)+start+.5)/W);
      if(dist>=reach)return;
      a*=1-smoothstep(reach-Math.min(.006,reach*.4),reach,dist);
    }
    const prev = (1 - a) * ink[i] / 255, total = a + prev;
    if (total <= 0) return;
    ink[i] = total * 255;
    ink[i+1] = ((128 + shade) * a + ink[i+1] * prev) / total;
    ink[i+2] = ((128 + tint) * a + ink[i+2] * prev) / total;
    ink[i+3] = (height * 255 * a + ink[i+3] * prev) / total;
  }
  function stem(x, y, dx, dy, r) {
    x *= W; y *= W; dx *= W; dy *= W; r *= W;
    const pad = r + 1, den = Math.max(1e-8, dx*dx + dy*dy);
    for (let j = Math.floor(y + Math.min(0, dy) - pad); j <= y + Math.max(0, dy) + pad; j++) {
      const row = (shape ? j : mod(j, W)) - start;
      if (row < 0 || row >= end - start) continue;
      for (let i = Math.floor(x + Math.min(0, dx) - pad); i <= x + Math.max(0, dx) + pad; i++) {
        if(shape && (i<0 || i>=W))continue;
        const u = i + 0.5 - x, v = j + 0.5 - y, t = clamp((u*dx + v*dy)/den, 0, 1),
          d = Math.sqrt((u-t*dx)**2 + (v-t*dy)**2), a = clamp(r + 0.55 - d, 0, 1);
        if (a) paint((row*W + mod(i,W))*4, a, -22 + 12*(1-d/r), 22, 0.27 - 0.1*d/(r+0.5));
      }
    }
  }
  function leaf(x, y, angle, L, id, youth) {
    const cs = Math.cos(angle), sn = Math.sin(angle),
      breadth = 0.39 + random(id, 21)*0.33, bend = (random(id,22)-0.5)*0.42,
      tone = -34 + random(id,23)*41 + youth*23, tint = random(id,24)*18 - 8 + youth*12,
      lift = 0.33 + random(id,25)*0.27, aa = Math.min(0.42, 0.8/L),
      lobes = 0.39 + random(id,26)*0.16,
      cut = 0.56 + random(id,27)*0.37,
      skew = (random(id,28)-0.5)*0.2;
    for (let j = Math.floor(y-L-1); j <= y+L+1; j++) {
      const row = (shape ? j : mod(j,W))-start;
      if (row < 0 || row >= end-start) continue;
      for (let i = Math.floor(x-L-1); i <= x+L+1; i++) {
        if(shape && (i<0 || i>=W))continue;
        const u = (i+0.5-x)/L, v = (j+0.5-y)/L, t = u*cs + v*sn;
        if (t < -0.23-aa || t > 1+aa) continue;
        const side = (v*cs-u*sn-bend*t*t)/breadth, s = Math.abs(side),
          // Three tapered lobes plus two smaller basal points.
          h = t - skew*side,
          center = (1-t)*(0.58 + (1-cut)*0.48 + 0.28*Math.sin(4.6*t)),
          wing = 1 - cut*Math.pow(Math.abs(h-lobes)/(h<lobes ? 0.61 : 0.23), 0.76),
          base = 0.74 - cut*Math.pow(Math.abs(h+0.105)/0.49, 0.75),
          hub = 0.72 - 3.5*(h-0.22)**2,
          width = Math.max(center, wing, base, hub),
          edge = Math.min((width-s)*breadth, h+0.21*s+0.055*Math.sin(s*5), (1-t)*0.48),
          alpha = smoothstep(-aa, aa, edge);
        if (!alpha) continue;
        const ribs = Math.min(s*breadth, Math.abs(h-lobes*s), Math.abs(h+0.165*s),
            Math.abs(t-0.34-0.53*s)+Math.max(0,s-0.32)),
          vein = (1-smoothstep(0,0.018+aa*0.65,ribs))*Math.min(1,L/13),
          dome = smoothstep(0,0.24,edge),
          fold = side/(0.15+s),
          shade = tone + 14*dome + 12*fold + 41*vein + 7*t + 6*(random(mod(i,W),mod(j,W))-0.5);
        paint((row*W+mod(i,W))*4, alpha, shade, tint+vein*8, lift+0.23*dome+0.08*fold+0.055*vein);
      }
    }
  }
  function grow(x, y, heading, steps, id, lateral) {
    let angle = heading, sign = random(id,1)<0.5 ? -1 : 1, next = 1;
    const step = 0.015, phase = 6.28*random(id,2);
    for (let j=0; j<steps; j++) {
      const key = id*257+j, age = j/steps,
        drift = heading + 0.6*Math.sin(phase+j*0.17) + 0.38*(random(key,3)-0.5),
        aim = mix(angle, drift, 0.32);
      let best = -Infinity;
      for (let k=-4; k<=4; k++) {
        const a = aim+k*0.21, dx = step*Math.cos(a), dy = step*Math.sin(a),
          joint = cavity && follow ? 0.65*cavity(x+dx,y+dy)+0.35*cavity(x+2*dx,y+2*dy) : 0,
          overhang=shape ? shape.distance(x+dx,y+dy) : 0,
          score = follow*joint - 0.018*k*k - 0.19*(a-heading)**2
            - (shape ? 2.4*overhang/Math.max(.012,reach) : 0);
        if (score>best) { best=score; angle=a; }
      }
      if(shape && (best===-Infinity || shape.distance(x+step*Math.cos(angle),y+step*Math.sin(angle))>Math.max(.004,reach*.8)))break;
      const dx = step*Math.cos(angle), dy = step*Math.sin(angle),
        r = radius*(lateral ? 0.6 : 1)*(1-0.73*age);
      stem(x,y,dx,dy,r);
      x+=dx; y+=dy;
      if (!lateral && j>4 && j<steps-5 && random(key,4)<branches*0.17)
        grow(x,y,heading+sign*(0.68+random(key,5)*0.69),
          Math.ceil(Math.min(steps-j,8+random(key,6)*19)),key+90000,true);
      if (j<next || !density) continue;
      sign = -sign;
      const a = angle+sign*(0.65+random(key,7)*1.14);
      let L = size*(0.72+random(key,8)*0.65)*(1-0.55*age**3)*(lateral ? 0.83 : 1);
      // Shorten outward leaves before rasterizing to preserve their lobes.
      if(shape && reach){
        const cs=Math.cos(a),sn=Math.sin(a);
        // Test the petiole, broad lobes and tip. Checking only the tip can
        // bridge a cutout and leave an isolated leaf on the next blade.
        const fits=(along,across)=>shape.distance(x+L*(along*cs-across*sn),
          y+L*(along*sn+across*cs))<=reach*.94;
        while(L>size*.23 && !(fits(.39,0) && fits(.67,.52) && fits(.67,-.52) &&
          fits(1,.32) && fits(1,-.32) && fits(1.36,0)))L*=.82;
        if(L<=size*.23)continue;
      }
      const px = L*0.39*Math.cos(a), py = L*0.39*Math.sin(a);
      stem(x,y,px,py,r*0.43);
      leaves.push([(x+px)*W,(y+py)*W,a+Math.cos(a)*0.47+0.7*(random(key,9)-0.5),L*W,key,age]);
      next = j + (0.72+random(key,10)*0.82)*(0.75+0.94*Math.sqrt(size/0.045))/(0.18+1.85*density);
    }
  }
  for (let i=0; i<l.scale && length; i++) {
    const spread = l.pattern==="spread", up = l.pattern!=="trail",
      x = (i+random(i,31))/l.scale, y = spread ? random(i,32) : up ? 0.99 : 0.01,
      a = spread ? random(i,33)*Math.PI*2 : (up ? -1 : 1)*Math.PI/2 + (random(i,34)-0.5)*0.87;
    const [sx,sy]=shape ? shape.root(x,y) : [x,y];
    grow(sx,sy,a,Math.ceil(length*(52+random(i,35)*80)),i+1,false);
  }
  for (const args of leaves) leaf(...args);
  return ink;
}

// A thin dielectric coat retains the substrate profile. Sample only the bare
// geometry for edge wear so the mask is stable when the palette is edited.
function paintPalette(l) {
  const slots=l.type==="paint" ? ["paint","alt","joint"] : ["paint","alt","joint","camo4","camo5","camo6"];
  return slots.map(slot=>[
    ...hexRGB(l[slot==="paint" ? "color" : slot]), 1,
    (l[slot+"Metallic"] ?? l.paintMetallic ?? 0)/100,
    (l[slot+"Roughness"] ?? l.paintRoughness)/100
  ]);
}

function paintedPattern(l,W) {
  const [ground,ink,accent]=paintPalette(l);
  if (l.pattern==="solid") return ()=>ground;
  const rgb=[0,0,0,1,0,0];
  // Integer basis vectors keep diagonal prints periodic across both tile seams.
  const [dx,dy]=[[1,0],[1,1],[0,1],[-1,1],[-1,0]][l.angle/45];
  const aa=.65*l.scale*Math.hypot(dx,dy)/W, weight=l.markWidth/100;
  const band=t=>1-smoothstep(-aa,aa,Math.abs(frac(t)-.5)-(.025+.45*weight));
  return (u,v)=>{
    const x=(dx*u+dy*v)*l.scale, y=(dx*v-dy*u)*l.scale;
    let a,b=0;
    switch(l.pattern) {
      case "stripes": a=band(x); break;
      case "chevron": a=band(y-Math.abs(frac(x)-.5)); break;
      case "dots": a=1-smoothstep(-aa,aa,Math.hypot(frac(x)-.5,frac(y)-.5)-(.04+.44*weight)); break;
      case "checker": {
        const h=smoothstep(-aa,aa,.25-Math.abs(frac(x)-.5));
        const k=smoothstep(-aa,aa,.25-Math.abs(frac(y)-.5));
        a=h+k-2*h*k;
        break;
      }
      default: [a,b]=wallpaperInk(l.pattern,x,y,weight,aa);
    }
    const mask=l.stencil ? Math.max(a,b) : 1;
    rgb[3]=mask;
    // The finish follows exactly the same antialiased edges as the pigments.
    if (mask) for(let i=0;i<6;i++) {
      if (i===3) continue;
      rgb[i]=mix(mix(ground[i],ink[i],a/mask),accent[i],b/mask);
    }
    return rgb;
  };
}

function paintLayer(l, seed, salt, convex, W) {
  const sample=l.type==="paint" ? paintedPattern(l,W) : camouflageSampler({
    surfacePattern:"camo"+camoPrints[l.pattern][1], seed,
    detail:[l.markSize,l.markWidth,l.detail,l.darkCoverage]
  },paintPalette(l));
  const chips=periodicField(salt+959,148), wear=l.buildup/100,
    paint={depth:0, alpha:0, shift:0, rough:0, metallic:0, color:null};
  return (u,v,A,Q,H)=>{
    const grain=chips(u,v)-0.5, low=0.48*A+0.32*Q+0.2*H,
      edge=convex ? convex(u,v) : 0,
      abrasion=wear*(edge*0.95+0.18+0.24*Q+0.38*grain),
      threshold=1-l.coverage/100, fade=0.006+l.softness*0.0014;
    paint.alpha=l.coverage===0 ? 0 : l.coverage===100 && !wear ? 1 : smoothstep(threshold-fade,threshold+fade,
      low-abrasion+0.18*grain+0.24*(l.coverage/100-0.5));
    if (!paint.alpha) return null;
    paint.color=sample(u,v);
    paint.alpha*=paint.color[3];
    paint.metallic=paint.color[4];
    paint.shift=grain*8+(Q-0.5)*5;
    paint.rough=clamp(paint.color[5]+grain*0.045+(A-0.5)*0.038,0,1);
    return paint;
  };
}

// Grow the entire colony on one periodic grid regardless of export resolution.
// Each worker follows the same fronts but rasterizes only its own output rows.
function frostGrowth(l, salt, W, cavity, type, startRow, endRow) {
  const N = 512, scale = W / N, owned = new Uint16Array(N*N),
    ink = new Uint8ClampedArray((endRow-startRow)*W*4),
    growth = (l.coverage ?? 55)/100, branches = (l.detail ?? 50)/100,
    size = (l.markSize ?? 48)/100, bias = (l.buildup ?? 60)/100,
    thin = (l.softness ?? 45)/100, width = (l.markWidth ?? 27)/100,
    glass = ["glass","window","door"].includes(type), metal = type === "metal",
    wood = type === "wood" || type === "panel",
    reach = (22+size*87)*(glass ? 1.22 : metal ? 1.04 : wood ? 0.95 : 0.83),
    ticks = Math.ceil(growth*(reach+21)), seeds = Math.round(2+l.scale*2.45),
    moisture = periodicField(salt+821, wood ? 42 : 9, wood ? 4 : 9),
    wind = periodicField(salt+822, 5),
    random = (i,j) => hash2(i,j,salt+823),
    cell = (x,y) => mod(Math.floor(y),N)*N+mod(Math.floor(x),N),
    shelter = (x,y) => bias && cavity ? bias*cavity(frac(x/N),frac(y/N)) : 0;
  if (!ticks) return ink;
  // A sloped ridge makes the two sides of a needle reflect differently.
  function stroke(x,y,dx,dy,r,age,facet) {
    x *= scale; y *= scale; dx *= scale; dy *= scale; r *= scale;
    const pad = r+0.65, len = Math.hypot(dx,dy);
    for (let j=Math.floor(y+Math.min(0,dy)-pad); j<=y+Math.max(0,dy)+pad; j++) {
      const row = mod(j,W)-startRow;
      if (row<0 || row>=endRow-startRow) continue;
      for (let i=Math.floor(x+Math.min(0,dx)-pad); i<=x+Math.max(0,dx)+pad; i++) {
        const a=i+0.5-x, b=j+0.5-y, t=clamp((a*dx+b*dy)/(len*len),0,1),
          d=Math.hypot(a-dx*t,b-dy*t);
        if (d>=pad) continue;
        const face=clamp((b*dx-a*dy)/(len*r),-1,1),
          ridge=1-Math.min(1,d/r),
          cover=(1-smoothstep(r-0.58,pad,d))*Math.min(1,r*2.4),
          alpha=cover*(1-thin*(1-age)*0.94), k=4*(row*W+mod(i,W));
        if (ink[k]>=alpha*255) continue;
        ink[k]=alpha*255;
        ink[k+1]=128+facet*27+ridge*25+face*14;
        ink[k+2]=255*(0.12+age*0.71)*(0.29+ridge*0.71+face*facet*0.18);
        ink[k+3]=255*(0.09+age*0.27+0.08*facet);
      }
    }
  }
  let fronts = [];
  for (let id=1;id<=seeds;id++) {
    let x,y,best=-1;
    for (let j=0;j<8;j++) {
      const a=N*random(id,j*2), b=N*random(id,j*2+1),
        score=shelter(a,b)*1.6+moisture(a/N,b/N)*0.33+random(id,30+j)*0.46;
      if (score>best) { best=score; x=a; y=b; }
    }
    const axis=wood ? Math.PI/2+(random(id,40)-0.5)*0.42 : random(id,40)*Math.PI*2;
    for (let arm=0;arm<6;arm++) {
      if (arm && random(id,41+arm)<(metal?0.19:0.44)) continue;
      const dominant=arm===0 || arm===3;
      fronts.push({x,y,id,key:id*8+arm,angle:axis+arm*Math.PI/3,order:0,
        life:reach*(0.47+random(id,51+arm)*0.63)*(dominant?1:wood?0.2:0.65),
        delay:Math.floor(random(id,60+arm)*9),step:0});
    }
  }
  // Advance all active tips once per tick. A neighboring colony blocks
  // the front. Subsequent forks inherit the orientation of their parent.
  const forkLimit = Math.ceil(42000/seeds), spent = new Uint32Array(seeds+1);
  for (let tick=0;tick<ticks && fronts.length;tick++) {
    const next=[];
    for (const tip of fronts) {
      if (tip.delay>tick) { next.push(tip); continue; }
      const {x,y,key,id,order,step,life}=tip;
      if (step>=life || (order===2 && ++spent[id]>forkLimit)) continue;
      const wet=moisture(x/N,y/N), turn=(wind(x/N,y/N)-0.5)*0.069,
        jitter=(random(key,step+100)-0.5)*(glass?0.045:metal?0.025:0.11),
        side=tip.angle+Math.PI/2, ax=Math.cos(side)*3, ay=Math.sin(side)*3,
        steer=(shelter(x+ax,y+ay)-shelter(x-ax,y-ay))*0.19;
      tip.angle+=turn+jitter+steer;
      const dx=Math.cos(tip.angle)*1.55, dy=Math.sin(tip.angle)*1.55,
        nx=x+dx, ny=y+dy, k=cell(nx,ny);
      if (owned[k] && (owned[k]!==id || (step>2 && order && owned[cell(nx+dx,ny+dy)]))) continue;
      // Reserve the immediate neighborhood so two diagonals cannot pass
      // through each other between consecutive growth steps.
      for (let oy=-1;oy<=1;oy++)
        for (let ox=-1;ox<=1;ox++) {
          const near=cell(nx+ox,ny+oy);
          if (!owned[near]) owned[near]=id;
        }
      owned[k]=id;
      const age=Math.min(1,(ticks-tick)/30)*(1-step/life)**0.44*(1-0.25*order),
        radius=(0.48+width*1.96)*(0.29+age*1.11)*(0.83+wet*0.37);
      stroke(x,y,dx,dy,radius,age,random(key,10)*2-1);
      tip.x=nx; tip.y=ny; tip.step++;
      next.push(tip);
      if (order>=2 || !branches || step<2 || life-step<4 || step%2) continue;
      for (const sign of [-1,1]) {
        const fork=Math.floor(hash2(key,step,sign+salt)*2147483647);
        if (random(fork,20)>branches*(order?0.32:0.73)*(0.5+wet)) continue;
        const angle=tip.angle+sign*(Math.PI/3+(random(fork,21)-0.5)*0.15);
        next.push({x:nx,y:ny,id,key:fork,angle,order:order+1,step:0,delay:tick+1,
          life:Math.min(order?9:34,(life-step)*(0.13+random(fork,22)*0.41)*(order?0.52:1))});
      }
    }
    fronts=next;
  }
  return ink;
}

// Integrate in tile coordinates before sampling. All export bands see the same
// collisions and the same wet paths, independent of render resolution.
function runningDrops(l,salt,W,cavity,relief,span) {
  const freq=l.scale, density=(l.coverage??55)/100, size=(.052+.29*(l.markSize??48)/100)/freq,
    scatter=(l.detail??50)/100, length=(l.runLength??55)/100, pin=(l.pinning??40)/100,
    breakup=(l.breakup??45)/100, width=(l.markWidth??27)/100, follow=(l.buildup??60)/100,
    angle=l.angle*Math.PI/180, gx=Math.sin(angle), gy=Math.cos(angle),
    noise=periodicField(salt+813,32), micro=periodicField(salt+814,119), rand=(i,j)=>hash2(i,j,salt+704),
    capacity=layerReliefMeters("rain",1,false,relief), N=48,
    bins=Array.from({length:N*N},()=>[]), seeds=[], still=Array.from({length:N*N},()=>[]),
    cell=(x,y)=>mod(y,N)*N+mod(x,N);
  function visit(x,y,pad,fn){
    for(let j=Math.floor((y-pad)*N);j<=Math.floor((y+pad)*N);j++)
      for(let i=Math.floor((x-pad)*N);i<=Math.floor((x+pad)*N);i++)fn(cell(i,j));
  }
  function stroke(x,y,r,h,dx=0,dy=0,end=r){
    if(r<=0 && end<=0)return;
    const taper=end-r;
    const m={x,y,r,h,dx,dy,taper,inv:1/(dx*dx+dy*dy-taper*taper||1)};
    visit(x+dx*.5,y+dy*.5,Math.max(r,end)+.5*Math.max(Math.abs(dx),Math.abs(dy))+.6/W,k=>bins[k].push(m));
  }
  function seed(x,y,r,id,moving){
    const drop={x:frac(x),y:frac(y),r,id,moving};
    seeds.push(drop);
    if(!moving)still[cell(Math.floor(drop.x*N),Math.floor(drop.y*N))].push(drop);
  }
  for(let i=0;i<freq*freq;i++){
    if(!density || rand(i,0)>density)continue;
    const x=(i%freq+rand(i,1))/freq,y=(Math.floor(i/freq)+rand(i,2))/freq,
      r=Math.min(.034,size*(.28+rand(i,3)**1.8)), threshold=.25+.67*pin+.33*rand(i,5);
    seed(x,y,r,i,length>0 && r>Math.min(.032,size)*threshold);
    for(let j=0;j<Math.floor(scatter*7);j++){
      const id=4096+i*8+j,a=rand(id,12)*2*Math.PI,d=r*(1.3+3*rand(id,13));
      seed(x+d*Math.cos(a),y+d*Math.sin(a),r*(.14+.33*rand(id,14)),id,false);
    }
  }
  for(const drop of seeds){
    if(!drop.moving)continue;
    let {x,y,r,id}=drop;
    let volume=r**3, lateral=0, speed=.15, last=0;
    const travel=length*(.09+.42*rand(id,8))*Math.min(1.3,r/Math.min(.032,size)),
      steps=Math.ceil(travel/.007), ds=travel/steps;
    for(let i=0;i<steps;i++){
      // A moving head sweeps up pinned beads. Volume scales with radius cubed.
      visit(x,y,r+.036,k=>{
        for(const b of still[k]){
          if(!b.r)continue;
          const dx=b.x-x-Math.round(b.x-x),dy=b.y-y-Math.round(b.y-y);
          if(dx*dx+dy*dy>(r+b.r)**2)continue;
          volume+=b.r**3;
          lateral+=(dx*gy-dy*gx)*b.r**3/volume/r;
          b.r=0;
        }
      });
      r=Math.cbrt(volume);
      const offset=Math.max(.005,r*.72), sample=d=>cavity(frac(x+gy*d),frac(y-gx*d)),
        slope=follow && cavity ? follow*(sample(offset)-sample(-offset)) : 0,
        drag=noise(frac(x),frac(y)), drive=r/Math.min(.032,size)-pin*(.35+drag);
      speed=mix(speed,clamp(drive,0,1),.3);
      if(speed<.06)break;
      lateral=clamp(.68*lateral+.48*slope+.24*(drag-.5),-.95,.95);
      const step=ds/Math.hypot(1,lateral),dx=step*(gx+gy*lateral),dy=step*(gy-gx*lateral),
        age=1-i/steps, film=smoothstep(-.15,.16,.45*drag+.55*micro(frac(x),frac(y))
          +.12*speed-breakup*(.32+age*1.34)),
        next=r*width*(.59+.64*drag)*film*(1-.55*age);
      stroke(x,y,last,.23,dx,dy,next);
      if(last>next*1.6 && last>.0005)stroke(x,y,last*1.36,.44);
      volume-=ds*next*next*.32;
      x+=dx;y+=dy;last=next;
      if(volume<drop.r**3*.18)break;
    }
    r=Math.cbrt(Math.max(volume,0));
    const stretch=r*speed*(.48+.8*rand(id,201));
    stroke(x,y,r*(1-.34*speed),.9,gx*stretch,gy*stretch,r);
  }
  for(const b of seeds)if(!b.moving && b.r)stroke(b.x,b.y,b.r,1);
  const out={color:hexRGB(l.color),warm:0,rough:.012+.19*((l.softness??45)/100)**2};
  return (u,v)=>{
    let alpha=0,depth=0;
    for(const m of bins[cell(Math.floor(u*N),Math.floor(v*N))]){
      const x=u-m.x-Math.round(u-m.x),y=v-m.y-Math.round(v-m.y),
        // Maximize the squared cross section along a tapered segment.
        t=m.inv<0 ? +(m.taper>0) : clamp((x*m.dx+y*m.dy+m.r*m.taper)*m.inv,0,1),
        r=m.r+m.taper*t;
      if(!r)continue;
      const dx=x-t*m.dx,dy=y-t*m.dy,d=Math.sqrt(dx*dx+dy*dy),
        a=(1-smoothstep(r-.6/W,r+.6/W,d))*Math.min(1,r*W*1.6);
      if(!a)continue;
      const dome=Math.max(0,1-d*d/(r*r));
      alpha=Math.max(alpha,a);
      depth=Math.max(depth,a*m.h*Math.min(1,r*span*.54/capacity)*dome*(1.4-.4*dome));
    }
    if(!alpha)return null;
    out.alpha=alpha;out.depth=depth/alpha;out.shift=-8+out.depth*12;
    return out;
  };
}

// Work in tile coordinates. The sample receives the current stack height
// in metres, including cuts and deposits made by earlier layers.
function surfaceFinishLayer(l, salt, W, cavity, relief, span = 1) {
  if(l.type==="rain" && l.pattern==="runs")return runningDrops(l,salt,W,cavity,relief,span);
  const type=l.type;
  if (!["frost","soot","patina","mud","lichen","mold","damp","salt","puddle","rain","coats","gilding","snow","sand","oil","pits"].includes(type)) return null;
  const freq=l.scale, coverage=(l.coverage ?? 55)/100,
    soft=(l.softness ?? 45)/100, detail=(l.detail ?? 50)/100,
    bias=(l.buildup ?? 60)/100, size=(l.markSize ?? 48)/100,
    pattern=l.pattern, base=hexRGB(l.color),
    old=type==="coats" && hexRGB(l.undercoat || "#b87a49"),
    primer=type==="coats" && hexRGB(l.primer || "#ded6b9"),
    grain=periodicField(salt+701,Math.min(205,freq*15)),
    fine=periodicField(salt+702,Math.min(449,freq*49)),
    flow=(type==="damp" || type==="coats" || pattern==="plumes" || pattern==="runoff") && periodicField(salt+703,freq*7,freq),
    scale=Math.max(0.001,relief || 0.01),
    capacity=layerReliefMeters(type,1,false,relief),
    out={rgb:[0,0,0],shift:0,warm:0,depth:0,rough:0.85,alpha:0};
  // A wrapped spatial index lets colonies overlap and beads coalesce across
  // tile edges. The same seed places the same features in every worker band.
  const pitsLayer=type==="pits", rain=type==="rain", leafy=pattern==="leafy";
  const N=32, bins=rain || pitsLayer || type==="lichen" ? Array.from({length:N*N},()=>[]) : null;
  if (bins && coverage) {
    const random=(i,j)=>hash2(i,j,salt+704);
    function add(x,y,r,id) {
      const stretch=rain ? 1.03 : 0.72+random(id,5)*0.55,
        mark={x:frac(x),y:frac(y),r,stretch,tone:random(id,9),phase:random(id,10)*6.28},
        pad=r*(rain ? 1.2 : 2.35)+0.7/W;
      for(let j=Math.floor((y-pad*stretch)*N);j<=Math.floor((y+pad*stretch)*N);j++)
        for(let i=Math.floor((x-pad)*N);i<=Math.floor((x+pad)*N);i++)
          bins[mod(j,N)*N+mod(i,N)].push(mark);
    }
    // Corrosion starts in colonies. Keep the centers stable when pit size changes.
    if (pitsLayer) {
      const deep=pattern==="cavities", count=Math.min(1800,Math.round(17*freq**1.65));
      for (let i=0;i<count;i++) {
        const x=random(i,1),y=random(i,2), pocket=cavity ? cavity(x,y) : 0;
        if (random(i,0)>coverage*(.75+.6*grain(x,y)+bias*pocket)) continue;
        const radius=(.003+.019*size)*(deep?1.52:1)*(.24+.88*random(i,3)**2)*Math.sqrt(6/freq);
        add(x,y,radius,i);
        for(let j=0;j<2+detail*7;j++) {
          const id=2000+i*10+j, a=random(id,11)*6.2831853, reach=radius*(.52+random(id,13)**2*2.7);
          add(x+Math.cos(a)*reach,y+Math.sin(a)*reach,radius*(.12+.56*random(id,14)**2),id);
        }
      }
    } else for(let i=0;i<freq*freq;i++) {
      if(random(i,0)>coverage) continue;
      const x=(i%freq+random(i,1))/freq, y=(Math.floor(i/freq)+random(i,2))/freq,
        r=Math.min(rain?0.036:0.18,(rain ? 0.052+size*0.29 : 0.18+size*0.69)*
          (0.34+random(i,3)**1.6)/freq);
      add(x,y,r,i);
      for(let j=0;j<Math.floor(detail*7);j++) {
        const k=i*8+j+4096, angle=random(k,12)*Math.PI*2,
          reach=r*(rain ? 1.3+random(k,13)*3 : 0.62+random(k,13)*0.68);
        add(x+Math.cos(angle)*reach,y+Math.sin(angle)*reach,r*(0.14+0.33*random(k,14)),k);
      }
    }
  }
  return (u,v,A,Q,H,height,joint) => {
    if (!coverage) return null;
    const list=bins?.[mod(Math.floor(v*N),N)*N+mod(Math.floor(u*N),N)];
    if (list && !list.length) return null;
    const g=grain(u,v), p=fine(u,v), rough=(g-0.5)*0.62+(p-0.5)*0.38,
      low=clamp(-height/scale*2.8,0,1),
      shelter=rain ? 0 : bias*Math.max(low,joint,cavity ? cavity(u,v) : 0),
      cloud=A*0.49+Q*0.27+H*0.24,
      field=cloud-0.55+(coverage-0.55)*0.94+shelter*0.22,
      edge=0.018+soft*0.13;
    let color=base, shade=0, warm=0, depth=0, alpha=0, matte=0.89;
    if (list) {
      for (const m of list) {
        const dx=(u-m.x-Math.round(u-m.x))/m.r, dy=(v-m.y-Math.round(v-m.y))/m.r,
          aa=Math.min(0.64,0.55/(m.r*W)), weight=Math.min(1,W*m.r*1.6);
        if (pitsLayer) {
          const d=Math.hypot(dx,dy/m.stretch);
          if (d>2.25) continue;
          const theta=Math.atan2(dy,dx);
          const rim=1-d+.08*Math.sin(3*theta+m.phase)+.047*Math.cos(7*theta+m.phase*3.2)
            +rough*(.55+.86*detail)+shelter*.11;
          const core=smoothstep(-aa-.04,aa+.45,rim);
          const halo=smoothstep(-.68-edge-aa,.1,rim);
          const cover=weight*(.52*halo+.48*core);
          if (cover<=alpha) continue;
          alpha=cover;
          const oxide=1-smoothstep(-.18,.47,rim);
          const lip=1-smoothstep(0,.21+aa,Math.abs(rim+.02));
          const bowl=core*(.42+.58*smoothstep(.14,.95,rim));
          depth=(bowl*(.63+.37*m.tone)-lip*.13)*(pattern==="cavities"?1:.68);
          shade=oxide*20+lip*29-bowl*36+rough*59+(m.tone-.5)*27;
          warm=oxide*(33+23*m.tone);
          matte=.68+.21*core+.09*g;
        } else if (rain) {
          const x=dx+Math.sin(dy*0.65+m.phase)*0.075,
            d=Math.hypot(x,dy/m.stretch),
            cover=weight*(1-smoothstep(1-aa,1+aa,d)),
            dome=Math.sqrt(Math.max(0,1-d*d)),
            level=cover*dome*Math.min(1,m.r*span*0.54/capacity);
          if (cover>alpha) {
            shade=-9*(1-dome);
            alpha=cover;
          }
          depth=Math.max(depth,level);
          matte=0.012+soft*soft*0.19;
        } else {
          const theta=Math.atan2(dy,dx), d=Math.hypot(dx,dy/m.stretch),
            lobes=Math.sin(theta*11+m.phase+g*3)*0.1+Math.sin(theta*5+m.phase)*0.086,
            rim=0.9-d+lobes*(leafy?1.36:0.52)+rough*(0.38+0.58*detail)+shelter*0.25,
            cover=smoothstep(-aa-edge,aa+edge,rim)*weight;
          if (cover<=alpha) continue;
          const fringe=1-smoothstep(0,0.23,Math.abs(rim-0.09)),
            pits=smoothstep(0.63,0.85,p*0.77+g*0.23);
          alpha=cover;
          shade=-37+fringe*43+rough*81+32*m.tone-pits*61+(leafy?lobes*116:0);
          warm=(m.tone-0.5)*41;
          depth=clamp(0.34+0.24*fringe+rough*0.49+(leafy?lobes*1.8:0)-0.22*pits,0.04,1);
          matte=0.91-0.12*g;
        }
      }
      if (rain && alpha) depth/=alpha;
    } else if (type==="frost") {
      const ice=smoothstep(-edge-0.04,edge+0.05,field+rough*(0.15+detail*0.3));
      alpha=ice*(0.69+rough*0.54);
      shade=rough*56;
      depth=0.2+0.3*p;
      matte=0.23+0.32*g;
    } else if (type==="soot") {
      const plume=pattern==="plumes", drift=(A-0.5)*0.064+(Q-0.5)*0.018,
        smoke=plume ? flow(u+drift,v)-0.5 : H-0.5,
        burn=field-0.06+smoke*(plume?0.28:0.16)+rough*detail*0.36;
      alpha=smoothstep(-0.09-edge,0.16+edge,burn);
      shade=rough*27+17*(1-alpha);
      warm=24*(1-alpha);
      depth=0.12+0.53*p;
      matte=0.97;
    } else if (type==="patina") {
      const streak=pattern==="runoff" ? (flow(u+(Q-0.5)*0.025,v)-0.5)*0.43 : 0,
        oxide=field+streak+rough*(0.19+0.47*detail),
        mineral=smoothstep(0,0.21,oxide);
      alpha=smoothstep(-edge-0.048,edge,oxide);
      shade=rough*75+mineral*47-40;
      warm=(0.5-g)*32;
      depth=0.15+0.4*mineral+0.28*p;
      matte=0.64+mineral*0.28;
    } else if (type==="mud") {
      const spray=pattern==="spray",
        clod=smoothstep(0.34,0.82,g*0.73+p*0.27),
        thick=field+(clod-0.5)*(spray?0.65:0.23)+rough*0.28*detail;
      alpha=smoothstep(-edge*0.67,edge*0.67,thick-(spray?0.14:0));
      const wet=smoothstep(0.035,0.29,thick);
      shade=rough*35+26*(1-wet)-10*wet;
      depth=0.12+0.33*clod+0.45*wet;
      matte=0.88-0.77*wet;
    } else if (type==="mold") {
      const powder=pattern==="mildew",
        spores=smoothstep(0.43,0.79,p*0.64+g*0.36),
        patch=field+rough*(0.29+detail*0.36);
      alpha=smoothstep(-0.09-edge,0.07+edge,patch)*(0.51+0.49*spores);
      shade=(0.5-g)*21-22*spores+(powder?144:0);
      depth=(0.14+spores*0.64)*smoothstep(-0.2,0.17,patch);
      matte=0.96;
    } else if (type==="damp") {
      const rise=pattern==="rising", wick=flow(u,v)-0.5,
        line=rise ? v-1+coverage*0.78+(cloud-0.5)*0.35+0.1*shelter : field,
        wet=line+detail*wick*0.18+rough*0.06;
      alpha=smoothstep(-edge-0.06,edge+0.12,wet);
      shade=rough*22-27*(1-smoothstep(0,0.07,Math.abs(wet-0.06)));
      matte=0.39+0.09*g;
    } else if (type==="salt") {
      const band=pattern==="tide" ? 0.076-Math.abs(field-0.06) : field-0.057,
        crystals=smoothstep(0.29,0.74,p*0.7+g*0.3);
      alpha=smoothstep(-edge,edge,band+rough*(0.16+detail*0.3))*(0.36+0.64*crystals);
      shade=rough*59-17*(1-crystals);
      depth=0.15+crystals*0.72;
      matte=0.97;
    } else if (type==="snow") {
      const melt=pattern==="thaw", bank=field+rough*detail*.13+shelter*.11;
      const crust=smoothstep(-edge,edge+.14,bank-(melt?.09:0));
      alpha=melt ? .62*smoothstep(-edge,.02,bank)+.38*crust : smoothstep(-edge,edge,bank);
      shade=rough*(15+detail*32)-19*(1-crust)-(melt?78*(1-crust):0);
      depth=crust*(.23+.44*H+.26*low+.07*p*detail);
      matte=melt ? .12+.76*crust : .87+.09*p;
    } else if (type==="sand") {
      const ripple=pattern==="ripples" ? Math.sin(6.2831853*(v*freq*4+1.35*A+.6*H+.09*Q)) : 0;
      const ridge=(.5+.5*ripple)**3, grit=rough*(.14+.45*detail);
      alpha=smoothstep(-edge,edge,field+grit+.12*ridge);
      shade=rough*68+ridge*20-12;
      depth=.19+.41*ridge+.21*g+.18*p*detail;
      matte=.81+.15*g;
    } else if (type==="gilding") {
      const sheets=pattern==="sheets", fold=1-smoothstep(.001,.046,Math.abs(g-.5)),
        seam=sheets ? 1-smoothstep(0,.017,Math.min(Math.abs(frac(u*freq)-.5),Math.abs(frac(v*freq)-.5))) : 0;
      alpha=smoothstep(-edge*.46,edge*.46,field+rough*(sheets?.18:.75)-seam*.09-shelter*.39);
      shade=rough*35+fold*17-seam*25;
      depth=.32+detail*(.46*fold+.21*seam);
      matte=.18+.2*detail*g+.12*fold;
      out.metallic=1;
    } else if (type==="oil") {
      const slick=pattern==="slick", film=field+rough*.028;
      alpha=smoothstep(-edge,edge,film);
      depth=.12+.61*smoothstep(0,.3,film);
      matte=slick ? .055+.06*g : .18+.21*g*detail;
      if (slick) {
        // A thickness-dependent tint in albedo keeps the effect exportable.
        const phase=(film+.17*H)*(19+detail*44);
        color=out.rgb;
        for (let k=0;k<3;k++) color[k]=base[k]+38+46*Math.cos(phase+k*2.094);
      } else shade=rough*31-28*depth;
    } else if (type==="puddle") {
      const level=(coverage-0.39)*0.92*scale,
        pool=pattern==="flood" ? 1 : smoothstep(-edge*0.55,edge*0.55,field+rough*0.046),
        fill=level-height,
        wet=smoothstep(-scale*edge*0.65,scale*0.018,fill);
      alpha=pool*wet;
      depth=clamp(fill/capacity,0,1);
      shade=-17*depth+9*(1-wet);
      matte=0.016+detail*detail*0.16;
    } else {
      const strips=pattern==="strips",
        face=(strips ? flow(u,v)*0.56+cloud*0.44 : cloud)-0.49+(coverage-0.55)*0.92
          -shelter*0.13+rough*(0.035+0.16*detail),
        fade=0.006+soft*0.035, step=0.02+size*0.095,
        top=smoothstep(-fade,fade,face-0.057),
        middle=smoothstep(-fade,fade,face-0.057+step+(g-0.5)*0.07),
        lip=1-smoothstep(0,fade*2,Math.abs(face-0.057-fade));
      alpha=smoothstep(-fade,fade,face-0.057+step*1.56+rough*0.036);
      color=out.rgb;
      for(let k=0;k<3;k++) color[k]=mix(mix(primer[k],old[k],middle),base[k],top);
      shade=rough*26+lip*32-21*middle*(1-top);
      depth=0.12+0.22*middle+0.32*top+0.3*lip;
      matte=0.91-0.19*middle-0.22*top+rough*0.13;
    }
    if (!alpha) return null;
    out.color=color; out.shift=shade; out.warm=warm;
    out.alpha=alpha; out.rough=matte; out.depth=depth;
    return out;
  };
}

// The large fields place colonies. Smaller, tile-periodic fields describe the
// material within them. Reuse a single sample per layer in the pixel loop.
function weatherLayer(l, salt, W, cavity) {
  const detail = (l.detail ?? 50) / 100,
    bias = (l.buildup ?? 60) / 100,
    coverage = (l.coverage ?? 55) / 100,
    soft = (l.softness ?? 45) / 100,
    freq = Math.min(128, l.scale * 7),
    clump = periodicField(salt + 51, freq),
    grain = periodicField(salt + 52, freq * 3),
    gritFreq = Math.min(640, freq * 8),
    grit = periodicField(salt + 53, gritFreq),
    flow = periodicField(salt + 54, freq * 2, l.scale),
    fineWeight = Math.min(1, W / gritFreq),
    out = {};
  return (u, v, a, q, h, mark, joint) => {
    const shelter = bias * Math.max(joint, cavity ? cavity(u, v) : 0),
      x = u + (q - 0.5) * 0.54 / freq,
      y = v + (a - 0.5) * 0.54 / freq,
      c = clump(x, y),
      g = grain(x, y),
      p = 0.5 + (grit(u, v) - 0.5) * fineWeight,
      grainMix = (g - 0.5) * 0.6 + (p - 0.5) * 0.4,
      breakup = (0.34 + detail) * ((c - 0.5) * 0.22 + grainMix * 0.31),
      field = a * 0.51 + q * 0.29 + h * 0.2,
      source = mark < 0 ? field - 0.59 + (coverage - 0.55) * 1.04 : (mark - 0.39) * 0.58 + (field - 0.5) * 0.35,
      d = source + breakup + shelter * 0.33 - bias * 0.053,
      fade = 0.02 + soft * 0.14,
      body = smoothstep(-fade, fade, d),
      core = smoothstep(0, 0.23, d),
      limit = coverage === 0 ? 0 : mark < 0 ? 1 : smoothstep(0, 0.24, mark);
    out.warm = 0;
    out.depth = 0;
    switch (l.type) {
      case "moss": {
        const tuft = smoothstep(0.17, 0.84, c * 0.54 + g * 0.46),
          tips = smoothstep(0.48, 0.86, p * 0.64 + g * 0.36) * detail;
        out.alpha = body * 0.78 + smoothstep(-fade * 1.9, fade, d) * 0.22;
        out.shift = -42 + tuft * 37 + core * 10 + tips * 74 + grainMix * 41;
        out.warm = -6 + tips * 24;
        out.depth = (0.14 + core * 0.43 + tuft * 0.32 + tips * 0.11);
        out.rough = 0.93 - 0.09 * tuft;
        break;
      }
      case "rust": {
        const pit = smoothstep(0.58, 0.8, g * 0.42 + p * 0.58) * detail,
          scale = smoothstep(0.27, 0.72, c + grainMix * 0.65),
          bleed = smoothstep(-0.16 - fade, 0, d + (flow(x, v) - 0.5) * 0.16);
        out.alpha = body * 0.78 + bleed * 0.22;
        out.shift = 13 - core * 47 - pit * 75 + (scale - 0.5) * 43 + grainMix * 68;
        out.warm = 18 - core * 34 - pit * 14;
        out.depth = (0.15 + scale * 0.55 - pit - core * 0.34) * body;
        out.rough = 0.76 + core * 0.13 + pit * 0.09;
        break;
      }
      case "peel": {
        const lip = 1 - smoothstep(0, 0.023 + soft * 0.024, Math.abs(d));
        out.alpha = smoothstep(-fade * 0.48, fade * 0.25, d);
        out.shift = lip * 54 - 31 * (1 - core) + grainMix * 52;
        out.depth = 0.74 + grainMix * 0.3 - lip * 1.27;
        out.rough = 0.79 + grainMix * 0.16;
        break;
      }
      case "dust":
        out.alpha = smoothstep(-0.19 - fade, 0.29 + fade, d + 0.055) * (0.78 + grainMix * 0.42);
        out.shift = grainMix * 38;
        out.depth = 0.3 + core * 0.49 + grainMix * 0.26;
        out.rough = 0.96;
        break;
      case "stains": {
        const wet = d + (flow(x, v) - 0.5) * 0.085;
        out.alpha = smoothstep(-fade * 1.6, fade, wet) * (0.9 - 0.41 * core);
        out.shift = grainMix * 26 - 19 * (1 - core);
        out.rough = 0.66;
        break;
      }
    }
    out.alpha *= limit;
    return out;
  };
}

function makeLayerMarkMask(l, W, salt) {
  const mask = new Uint8Array(W * W),
    count = l.scale,
    cell = W / count,
    rand = (i, k) => hash2(i, k, salt);
  const coverage = (l.coverage ?? 55) / 100,
    detail = (l.detail ?? 50) / 100,
    soft = (l.softness ?? 45) / 100;
  const radius = mix(0.14, 0.96, ((l.markSize ?? 48) / 100) ** 1.38) * cell;
  const grain = periodicField(salt + 46, Math.min(210, count * 5));
  for (let y = 0; y < count; y++)
    for (let x = 0; x < count; x++) {
      const i = y * count + x;
      if (rand(i, 0) >= coverage) continue;
      const cx = (x + rand(i, 1)) * cell,
        cy = (y + rand(i, 2)) * cell,
        r = radius * mix(0.45, 1.22, rand(i, 3));
      const angle = rand(i, 4) * Math.PI * 2,
        co = Math.cos(angle),
        si = Math.sin(angle),
        aspect = mix(0.5, 1, rand(i, 5));
      const pad = r * (1 + detail * 0.44) + 1,
        strength = mix(0.48, 0.98, rand(i, 6));
      for (let py = Math.floor(cy - pad); py <= Math.ceil(cy + pad); py++)
        for (let px = Math.floor(cx - pad); px <= Math.ceil(cx + pad); px++) {
          const dx = px + 0.5 - cx,
            dy = py + 0.5 - cy,
            d = Math.hypot(dx * co + dy * si, (dy * co - dx * si) / aspect) / Math.max(0.01, r);
          if (d > 1 + detail * 0.44 + 1 / Math.max(0.1, r)) continue;
          const texture = grain((px + 0.5) / W, (py + 0.5) / W),
            cut = d + (texture - 0.5) * detail * 0.81;
          const edge = Math.max(0.55 / Math.max(0.1, r), 0.12 + soft * 0.64);
          const value =
            (1 - smoothstep(1 - edge, 1 + edge, cut)) *
            strength *
            mix(1, 0.39 + 0.61 * smoothstep(0.18, 0.82, texture), detail);
          const index = mod(py, W) * W + mod(px, W);
          mask[index] = Math.max(mask[index], Math.round(value * 255));
        }
    }
  return mask;
}

// Preview workers keep the bare pixels plus one movable checkpoint immediately
// below the edited layer. Never cache normalized height or rounded albedo.
function layerCheckpoint(g, size, previous) {
  const key = size + ":" + JSON.stringify({ ...g, layers: [], mounted:g.layers.some(l=>l.enabled && l.type==="placed"),ivy:g.layers.some(l=>l.enabled && l.type==="ivy") });
  const old = previous?.key === key ? previous : null;
  const keys = g.layers.map((l) => JSON.stringify(l));
  let changed = 0;
  while (changed < keys.length && old?.keys[changed] === keys[changed]) changed++;
  const count = keys.length;
  const target = Math.max(0, Math.min(count - 1, old ? changed : count - 1));
  const start = old?.target && old.target <= target &&
    !g.layers.slice(0,old.target).some(l=>l.type==="placed" || l.type==="ivy" || l.excludedMaps?.length || l.mapStrength) ? old.target : 0;
  const buffer = () => new Float64Array(size * size * 8);
  const base = old?.base || buffer();
  const prefix = target ? old?.prefix || buffer() : null;
  return {
    key, keys, start, target, base, prefix,
    previousOpacity: start ? old.prefixOpacity : null,
    prefixOpacity: target && g.layers.slice(0,target).some(l => l.extendOpacity || (l.type==="frost" && l.pattern==="ferns"))
      ? old?.prefixOpacity || new Float64Array(size*size) : null,
    prefixMicro: target ? old?.prefixMicro || new Float64Array(size*size) : null,
    input: old ? (start ? old.prefix : base) : null,
    context: old?.context || new Float64Array(size * size * 7),
    fixed: old?.fixed || {},
    ivy: old?.ivy,
    frost: g.layers[target]?.type==="frost" ? old?.frost : null,
    marks: old?.marks,
  };
}

function saveLayerPixel(buffer, k, r, g, b, height, rough, metallic, emission, id) {
  const i = k * 8;
  buffer[i] = r;
  buffer[i + 1] = g;
  buffer[i + 2] = b;
  buffer[i + 3] = height;
  buffer[i + 4] = rough;
  buffer[i + 5] = metallic;
  buffer[i + 6] = emission;
  buffer[i + 7] = id;
}
