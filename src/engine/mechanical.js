"use strict";

// Centerline lettering for a printed instrument scale. Bake strokes once per dial
// so row workers and the offline renderer need neither fonts nor a DOM.
const gaugeUnits=["Auto","None","BAR","PSI","RPM","°C","°F","V","A","%","kPa","Custom"];
const customDialUnit=11;
function cleanDialText(value) {
  return typeof value==="string" ? value.replace(/[^A-Za-z0-9 °%+./_-]/g,"").slice(0,12) : "";
}

// Display ranges are independent of the number of engraved divisions.
const dialRanges=[[0,10],[0,100],[0,10],[0,160],[0,6000],[-20,120],[0,250],[0,300],[0,50],[0,100],[0,1000],[0,100]];
function validDialRange(range) {
  return Array.isArray(range) && range.length===2 &&
    range.every(n=>Number.isFinite(n) && n>=-9999 && n<=99999 && Math.abs(n*100-Math.round(n*100))<1e-7) &&
    range[1]-range[0]>=.009999;
}
// Store endpoints as fractions of the sweep so changing units preserves the markings.
const dialBands = [[0,.65,"#288459",false],[.65,.82,"#e0a126",false],[.82,1,"#a23120",true]];
function validDialBands(bands) {
  return Array.isArray(bands) && bands.length===3 && Array.from(bands).every(b=>
    Array.isArray(b) && b.length===4 && Number.isFinite(b[0]) && Number.isFinite(b[1]) &&
    b[0]>=0 && b[0]<b[1] && b[1]<=1 && typeof b[2]==="string" && /^#[0-9a-f]{6}$/i.test(b[2]) &&
    typeof b[3]==="boolean");
}
function dialLabels(count,range) {
  const [min,max]=range, span=max-min;
  // Prefer whole numbers on major ticks. Fall back to subdivisions for odd scales.
  const ticks=count*(count>15?4:count<7?10:5);
  let best=Infinity, labels;
  for(let divisions=1;divisions<=8;divisions++) {
    if (ticks%divisions) continue;
    const next=Array.from({length:divisions+1},(_,i)=>String(+(min+span*i/divisions).toFixed(2)));
    if (new Set(next).size!==next.length) continue;
    const digits=Math.max(...next.map(s=>s.length));
    const score=(count%divisions?2:0)+Math.abs(Math.min(6,Math.floor(24/digits))-divisions)
      +(divisions<3?7:0)+next.slice(1,-1).filter(s=>s.includes(".")).length*1.6;
    if (score<best) {best=score; labels=next;}
  }
  return labels;
}

function makeDialPrint(count,radius,pixel,unitIndex,range=dialRanges[unitIndex || 2],customText) {
  const paths=[
    "30 50 71 82 88 79 5A 3A 19 08 02 11 30","13 40 4A","02 11 20 50 71 82 83 74 0A 8A",
    "01 20 70 44 64 85 87 79 5A 2A 09","6A 60 07 87","80 10 15 34 54 75 86 88 79 6A 2A 09",
    "71 50 30 11 02 08 19 3A 5A 79 88 86 75 54 34 15 06","00 80 2A",
    "34 12 11 30 50 71 72 54 15 06 08 19 3A 5A 79 88 86 75 34",
    "09 2A 5A 79 88 82 71 50 30 11 02 04 15 36 56 75 84",
    "07 00 30 51 53 34 04 34 55 56 37 07","07 20 47/15 35","07 00 30 51 53 34 04/24 57"
  ];
  const letters={
    D:"07 00 30 51 56 37 07", E:"50 00 07 57/03 43", G:"51 40 10 01 06 17 47 56 54 34",
    H:"00 07/50 57/03 53", J:"50 56 47 17 06 05", K:"00 07/50 04/23 57",
    L:"00 07 57", N:"07 00 57 50", O:"10 40 51 56 47 17 06 01 10", Q:"10 40 51 56 47 17 06 01 10/35 57",
    T:"00 40/20 27", U:"00 06 17 47 56 50", W:"00 17 24 47 50", X:"00 57/50 07", Y:"00 24 50/24 27", Z:"00 50 07 57",
    b:"00 07 47 56 53 42 12 03", c:"53 42 12 03 06 17 47 56", d:"50 57 17 06 03 12 42 53",
    e:"04 54 53 42 12 03 06 17 47 56", f:"50 30 21 27/03 43", g:"56 47 17 06 03 12 52 59 4A 1A",
    h:"00 07/03 12 42 53 57", i:"20 21/23 27", j:"30 31/33 39 2A 0A", l:"10 16 27 47",
    m:"07 02 22 27/22 52 57", n:"07 02 42 53 57", o:"12 42 53 56 47 17 06 03 12",
    p:"0A 02 42 53 56 47 07", q:"5A 52 12 03 06 17 57", r:"07 02/04 22 52",
    s:"52 12 03 14 45 56 47 07", t:"20 26 37 57/02 42", u:"02 06 17 57 52",
    v:"02 27 52", w:"02 17 24 47 52", x:"02 57/07 52", y:"02 27/52 1A", z:"02 52 07 57",
    "-":"04 54", "+":"04 44/22 26", ".":"26 27", "/":"50 07", "_":"07 57", " ":"00",
    B:paths[10], A:paths[11], R:paths[12],
    P:"07 00 30 51 53 34 04", S:"51 40 10 01 02 13 44 55 56 47 17 06",
    I:"00 40/20 27/07 47", M:"07 00 24 50 57", "°":"10 20 31 32 23 13 02 01 10",
    C:"51 40 10 01 06 17 47 56", F:"07 00 50/03 43", V:"00 27 50",
    "%":"07 50/00 20 22 02 00/35 55 57 37 35", k:"00 07/52 04 57",
    a:"03 12 42 53 57/54 14 05 06 17 37 56"
  };
  const text=unitIndex===customDialUnit ? cleanDialText(customText).trim() || "UNIT" : gaugeUnits[unitIndex || 2];
  const lettering=unitIndex===1 ? [] : [...text].map(c=>letters[c] ? paths.push(letters[c])-1 : Number(c));
  const longLabel=lettering.length>4;
  const baseline=longLabel ? .258 : .122;
  const step=Math.min(longLabel ? .039 : .032,.272/lettering.length);
  const strokes=paths.map((path,index)=>path.split("/").flatMap(piece=>{
    let points=piece.split(" ").map(p=>[parseInt(p[0],16),parseInt(p[1],16)]);
    // Soften the curved figures while keeping straight stems and square terminals.
    if ([0,3,6,8,9].includes(index)) {
      for (let pass=0;pass<2;pass++) {
        const smoothed=[points[0]];
        for (let i=1;i<points.length;i++) {
          const [x,y]=points[i-1], [a,b]=points[i];
          smoothed.push([.75*x+.25*a,.75*y+.25*b],[.25*x+.75*a,.25*y+.75*b]);
        }
        points=[...smoothed,points.at(-1)];
      }
    }
    return points.slice(1).map(([x,y],i)=>{
      const [a,b]=points[i], dx=x-a, dy=y-b;
      return [a,b,dx,dy,1/(dx*dx+dy*dy)];
    });
  }));
  const labels=dialLabels(count,range);
  const digits=Math.max(...labels.map(s=>s.length));
  const h=radius*Math.min(.131,.354/digits);
  const advance=h*.91;
  const marks=labels.map((text,i)=>{
    const theta=((i/(labels.length-1)-.5)*.75-.25)*Math.PI*2;
    return [Math.cos(theta)*radius*.553,Math.sin(theta)*radius*.553,text];
  });
  function ink(x,y,index,unit) {
    let best=Infinity;
    for(const [a,b,dx,dy,inv] of strokes[index]){
      const u=x/unit-a,v=y/unit-b,t=clamp((u*dx+v*dy)*inv,0,1);
      best=Math.min(best,(u-t*dx)**2+(v-t*dy)**2);
    }
    return Math.max(.69*unit,Math.min(pixel*.35,unit)) - unit*Math.sqrt(best);
  }
  return (x,y,r)=>{
    if (pixel<h*.32 && Math.abs(r-radius*.553)<radius*.24) {
      for(const [cx,cy,text] of marks) {
        const left=x-cx+advance*text.length*.5;
        if(left<0 || left>=advance*text.length || Math.abs(y-cy)>h*.7) continue;
        const i=Math.floor(left/advance), xx=left-(i+.5)*advance;
        if(text[i]==="-") return Math.min(h*.28-Math.abs(xx),h*.059-Math.abs(y-cy));
        if(text[i]===".") return h*.086-Math.hypot(xx,y-cy-h*.45);
        const unit=h/10;
        return ink(xx*1.2+4*unit,y-cy+h*.5,+text[i],unit);
      }
    }
    if (lettering.length && pixel<.008 && Math.abs(y-baseline)<.029 && Math.abs(x)<step*.5*lettering.length) {
      const left=x+step*.5*lettering.length;
      const i=Math.min(lettering.length-1,Math.floor(left/step)), idx=lettering[i];
      const u=step/8;
      const dx=left-(i+.5)*step;
      return idx<10 ? ink(dx*1.6+4*u,(y-baseline)*10/7+5*u,idx,u) : ink(dx+2.5*u,y-baseline+3.5*u,idx,u);
    }
    return -1;
  };
}

// Sample in units of the shorter module dimension. Positive distances are
// inside a part. All channels use the same front-to-back coverage boundaries.
const mechanicalMounts = {
  gauge: {bezel:"Bezel only", bare:"Dial only"},
  gear: {bezel:"With housing", bare:"Gear only"},
  turbine: {bezel:"With housing", bare:"Rotor only"},
  classic: {bare:"Grille only"}, honeycomb: {bare:"Screen only"},
  heatsink: {bare:"Heat sink only"}, breaker: {bare:"Breakers only"},
  machinery: {bare:"Hatch only"}, cables: {bare:"Cables only"}, pipes: {bare:"Pipes only"}
};

function makeMechanicalSampler(g, W, base, accent, gap, params, proportions = null) {
  if (g.surfacePattern.startsWith("pcb")) return makeBoardSampler(g,W,base,accent,gap,params);
  if (Object.hasOwn(mechanicalPanels, g.surfacePattern)) return makePanelSampler(g,W,base,accent,gap,params);
  const {cols, rows, seed, surfacePattern: layout} = g;
  const [width, relief, bolts, dirt, , bevel, frame, scuff, polish, , power, position, variation] =
    detailDefaults("mechanical").map((v, i) => (params[i] ?? v) / 100);
  const count = params[4] ?? 8;
  // A component embedded in a designed console keeps its backing plate.
  const mounting=!proportions && !g.component && (g.mounting==="bezel" || g.mounting==="bare") ? g.mounting : null;
  const bare=mounting==="bare";
  const settings=g.component;
  const switchColors=settings?.switches?.map(sw=>sw?.color ? hexRGB(sw.color) : accent);
  const fixed=settings?.position!=null;
  const turn = params[9] === 1 && !["gear","turbine","gauge"].includes(layout);
  const span = Math.max(cols, rows), sx = proportions?.[0] ?? span / cols, sy = proportions?.[1] ?? span / rows;
  const X = (turn ? sy : sx) / 2, Y = (turn ? sx : sy) / 2;
  const tau = Math.PI * 2, pixel = span / W, aa = pixel * 0.58;
  const lip = 0.005 + bevel * 0.022, edge = 0.045 + frame * 0.068;
  const bands=layout==="gauge" ? (settings?.bands ?? g.dialBands ?? dialBands)
    .filter(b=>b[3]).map(([lo,hi,color])=>[lo,hi,hexRGB(color)]) : null;
  const dialPrint=layout==="gauge" ? makeDialPrint(count,.402-frame*.053,pixel,params[16],
    settings?.range ?? (settings?.unit ? undefined : g.dialRange),settings?.unit ? settings.label : g.dialText) : null;
  const wear = g.wear / 100, grain = g.grain / 100;
  const metal = [183,186,182], rubber = [23,25,26], ceramic = [222,217,192];
  const gloss = 0.56 - polish * 0.38;
  const cover = d => smoothstep(-aa, aa, d);
  const ring = (r, radius, half) => half - Math.abs(r - radius);
  const wrap = t => frac(t + 0.5) - 0.5;
  function box(x, y, w, h, radius = 0) {
    const a = Math.abs(x) - w + radius, b = Math.abs(y) - h + radius;
    return radius - Math.hypot(Math.max(a,0), Math.max(b,0)) - Math.min(0,Math.max(a,b));
  }
  return (u, v, tex, fb, q) => {
    const ix = Math.floor(frac(u)*cols), iy = Math.floor(frac(v)*rows);
    const x = ((turn ? frac(v*rows) : frac(u*cols)) * 2 - 1) * X;
    const y = ((turn ? 1-frac(u*cols) : frac(v*rows)) * 2 - 1) * Y;
    const ax = Math.abs(x), ay = Math.abs(y);
    const dx = X-ax, dy = Y-ay, d = Math.min(dx,dy);
    const roll = hash2(ix,iy,seed+41), offset = (roll-.5)*variation;
    let red=gap[0], green=gap[1], blue=gap[2], h=.16, rough=.89, metallic=.03;
    let micro=0, contact=.8, emission=0, rim=0, id=2, alpha=1;
    // Keep engraved markings and hardware ridges in the normal map.
    function part(dist,color,z,r,m,shade=0,detail=0,ao=.08,glow=0) {
      if (dist <= -aa) return;
      const a=cover(dist);
      alpha=mix(alpha,1,a);
      red=mix(red,color[0]+shade,a);
      green=mix(green,color[1]+shade,a);
      blue=mix(blue,color[2]+shade,a);
      h=mix(h,z,a);
      rough=mix(rough,r,a);
      metallic=mix(metallic,m,a);
      contact=mix(contact,ao,a);
      micro=mix(micro,detail,a);
      emission=mix(emission,glow,a);
      rim=mix(rim,1-smoothstep(0,lip,dist),a);
      if(a>.5) id=m>.58 ? 8 : ao>.55 ? 2 : 1;
    }
    function screw(px,py,scale=1) {
      if (!bolts) return;
      const radius=(.011+.024*bolts)*scale, r=Math.hypot(px,py);
      if(r>radius*1.32+aa) return;
      const angle=Math.atan2(py,px)+roll*2;
      const socket=r*Math.cos(wrap(angle*6/tau)*tau/6);
      const z=h;
      part(radius*1.3-r,rubber,z,.65,.2,0,-.012,.56);
      part(radius-r,metal,z,gloss,.9,19-38*r/radius,.018*(1-r/radius));
      part(radius*.43-socket,gap,z,.69,.36,-9,-.017,.7);
    }
    function lamp(dist,strength,color=accent) {
      const lum = power * strength;
      part(dist,color,h,.18,.04,lum*77,.006,.02,lum);
    }
    const border=box(x,y,X-.012,Y-.012,.022+lip);
    const raised=smoothstep(0,lip,border);
    part(border,base,.37+.06*raised,.53,.36,offset*35-30*(1-raised));
    const opening = box(x,y,X-edge,Y-edge,.026);
    const w=X-edge, b=Y-edge;
    if (mounting) alpha=0;
    if (layout==="blank") {
      part(opening,base,.43,.53,.36,offset*35);
    } else if (layout==="loom") {
      // A clamped bundle with a smooth dogleg and staggered ferrules at both ends.
      const t=clamp((x+w)/(2*w),0,1);
      const pitch=.46/count;
      const bend=(.115+offset*.09)*(1-2*smoothstep(.27,.73,t));
      part(opening,gap,.25,.78,.14,-8,0,.76);
      const line=(y-bend)/pitch+count*.5;
      const lane=clamp(Math.floor(line),0,count-1);
      const distance=Math.abs(line-lane-.5)*pitch;
      const radius=pitch*(.26+.205*width);
      const crown=Math.sqrt(Math.max(0,1-(distance/radius)**2));
      const wire=lane%3===0?accent:lane%3===1?rubber:ceramic;
      const end=w-ax, socket=end-.21-(lane%2)*.066;
      part(Math.min(opening,radius+.023-distance),rubber,.29,.8,.1,-14,0,.74);
      part(Math.min(opening,radius-distance),wire,.41+.14*crown,.43,.06,
        59*crown-43+6*Math.cos(x*154),.002*Math.cos(x*154));
      part(Math.min(opening,-socket,pitch*.49-distance),rubber,.51,.62,.12);
      part(Math.min(opening,-socket-.016,pitch*.4-distance),metal,.57,gloss,.82,
        25*Math.cos(distance/pitch*7)-14);
      part(Math.min(opening,.021-Math.abs(socket+.07),pitch*.45-distance),accent,.6,.44,.52);
      const clip=ax-w*.52;
      part(box(clip,y,.079,.44,.038),rubber,.56,.64,.13);
      part(box(clip,y,.061,.425,.028),base,.61+.032*Math.cos(clip*26),gloss,.77,27*Math.cos(clip*32));
      screw(clip,ay-.377,1.34);
    } else if (layout==="pipes" || layout==="cables") {
      const cables=layout==="cables", n=cables ? count : 1;
      const channel=(2*X)/n, lane=Math.floor((x+X)/channel);
      const across=(frac((x+X)/channel)-.5)*2;
      const tint=hash2(turn?iy:ix,lane,seed+29);
      const radius=(cables?.59:.38)+width*(cables?.33:.41);
      const ratio=across/radius, crown=Math.sqrt(Math.max(0,1-ratio*ratio));
      const tube=(radius-Math.abs(across))*channel*.5;
      const band=(.032+frame*.084)-ay;
      part(band+.03,accent,.45,.48,.48,-28);
      if(cables) {
        const turns=Math.ceil(2*Y/channel)*2;
        const braid=Math.sin(tau*(y*turns/(2*Y)+ratio*1.7))*Math.sin(tau*(y*turns/(2*Y)-ratio*1.7));
        const weave=braid*clamp(Y/(pixel*turns)-.8,0,1);
        part(tube,tint<.38?accent:tint<.66?rubber:base,.39+.24*crown,.58,.11,
          42*crown-26+weave*14+(tint-.5)*variation*36,weave*.006);
        part(band,metal,.68+.02*crown,gloss,.82,-37+18*crown);
        part(band-.013,base,.68+.02*crown,.43,.46);
        part(Math.min(band+.017,.05-ax),accent,.71,.36,.51);
        if(band>0) screw(x,y);
      } else {
        const z=.33+.33*crown;
        const tintShift=(tint-.5)*variation*40;
        part(tube,base,z,gloss+.08,.73,56*crown-36+tintShift);
        const nBands=Math.ceil(count/4);
        const run=wrap((y/Y*.5+.5)*nBands-.5)*2*Y/nBands;
        const collar=Math.min(.27*Y/nBands,.043+frame*.068)-Math.abs(run);
        const flange=Math.min(tube+.052,collar+.017);
        const fit=Math.sqrt(Math.max(0,1-(x/(radius*X+.05))**2));
        part(flange,rubber,z+.014,.65,.12);
        part(Math.min(tube+.049,collar),accent,.395+.335*fit,gloss,.76,74*fit-48);
        part(Math.min(tube+.046,ring(collar,.012,.007)),metal,h,gloss,.93,0,.008);
        part(Math.min(tube+.044,.005-Math.abs(run)),rubber,h,.6,.12,0,-.007);
        if(collar>-.025) screw(ax-radius*X-.014,run,.84);
      }
    } else if (layout==="classic" || layout==="heatsink" || layout==="honeycomb") {
      const fins=layout==="heatsink";
      part(opening,gap,.22,.85,.09,-8,0,.84);
      if (layout==="honeycomb") {
        const pitch=2*w/count, row=pitch*.8660254, j=Math.round(y/row);
        const hx=Math.abs(wrap(x/pitch+.5*j))*pitch, hy=Math.abs(y-j*row);
        const bx=pitch*.5-hx, by=row-hy;
        const hex=Math.min(Math.max(hx,hx*.5+hy*.8660254),Math.max(bx,bx*.5+by*.8660254));
        const hole=pitch*(.21+.255*width)-hex;
        part(opening,accent,.46,.45,.66,0,.005);
        part(Math.min(opening-.008,-hole),base,.48,.41,.64,0,.006);
        const cut=Math.min(opening-.008,hole);
        part(cut,gap,.32,.86,.06,-18,-.03,.9);
        if(g.surfaceCutout) alpha=(bare?cover(opening):1)*(1-cover(cut));
      } else {
        if (!fins && g.surfaceCutout) alpha=bare?0:1-cover(opening);
        const pitch=2*(fins?w:b)/count, t=frac(((fins?x:y)+(fins?w:b))/pitch);
        const fracWidth=.25+.56*width;
        const dist=Math.min(opening,(fracWidth*.5-Math.abs(t-.5))*pitch);
        const face=smoothstep(-aa,Math.min(lip,pitch*.15),dist);
        const slope=(t-.5)/fracWidth;
        part(dist,base,fins?.35+.34*face:.42+.16*face-.14*slope,
          fins?gloss:.46,fins?.89:.39,face*35-14-(fins?0:59*slope),.008*face);
        part(Math.min(dist,.006-Math.abs(dist-.009)),metal,h,gloss,.88,0,.007);
        if(!fins) part(Math.min(opening,.01+frame*.012-ax),accent,.64,.43,.61,0,.006);
        else part(Math.min(opening,.022-Math.abs(ay-b*.74)),accent,.71,gloss,.76);
      }
    } else if (layout==="gear" || layout==="turbine" || layout==="gauge") {
      const r=Math.hypot(x,y), angle=Math.atan2(y,x), phase=angle/tau-position-(fixed?0:offset*.44);
      const R=.47-frame*.053, inside=R-.054;
      part(R-r,rubber,.42,.65,.16,-8,-.008,.56);
      part(R-.012-r,metal,.54,gloss,.92,Math.cos(angle*2)*23,.01);
      part(R-.029-r,base,.545,.42,.61);
      part(inside+.009-r,gap,.26,.84,.09,-12,-.018,.86);
      if(layout==="gear") {
        if(bare) alpha=0;
        const n=count*2, cog=wrap(phase*n);
        const tooth=inside-.067+(.038+.025*width)*smoothstep(.34,.16,Math.abs(cog));
        const cut=Math.min(tooth-r,Math.max(r-(inside-.13),.154-r,
          (.018+.022*width)-Math.abs(wrap(phase*6))*tau*r/6));
        const bevelFace=smoothstep(-aa,lip,cut);
        part(cut,accent,.47+.15*bevelFace,gloss,.84,34*bevelFace-16,.012*bevelFace);
        part(Math.min(cut,ring(r,inside-.096,.006)),metal,.615,gloss,.95,0,-.009);
        part(.132-r,metal,.65,gloss,.93,-23);
        part(.105-r,base,.69,gloss,.83);
        part(Math.max(.052-r,box(x,y+.046,.014,.018)),gap,.48,.75,.06,-19,-.014,.92);
        const hole=wrap(phase*6)*tau/6;
        screw(r*Math.cos(hole)-.116,r*Math.sin(hole),.49);
      } else if(layout==="turbine") {
        if(bare) alpha=0;
        else if(g.surfaceCutout) alpha=(mounting?cover(R-r):1)*(1-cover(inside-r));
        const t=clamp((r-.08)/(inside-.08),0,1);
        const p=wrap((phase+t*t*.075)*count);
        const blade=Math.min(inside-r,(.19+width*.27-Math.abs(p))*tau*r/count);
        part(blade,base,.42+.115*p+.05*t,gloss,.8,p*101+20*t-23,p*.035);
        part(Math.min(blade,.006-blade),metal,h,gloss,.94,0,.007);
        part(.137-r,rubber,.54,.63,.22);
        part(.123-r,accent,.56+.145*Math.sqrt(Math.max(0,1-(r/.123)**2)),gloss,.76,23-315*r*r);
        part(ring(r,.09,.005),metal,h,gloss,.94,0,.009);
        screw(x,y,1.1);
      } else {
        const a=wrap(angle/tau+.25), dial=inside-.014;
        const t=clamp(position+(fixed?0:offset*.4),0,1);
        const needle=angle-(-.25+(t-.5)*.75)*tau;
        // Rolled stainless lip, stepped gasket and the shadow below the bezel.
        const bevelT=clamp((R-.009-r)/.045,0,1);
        const crown=Math.sin(bevelT*Math.PI);
        const steel=38*Math.cos(angle*2+.6)+15*Math.cos(angle*5)+24*Math.cos(angle*8+bevelT*3)+42*crown-57;
        part(ring(r,R-.031,.022),metal,.48+.084*crown,gloss,.92,steel,.003*crown);
        part(ring(r,R-.042,.0024),gap,.535,.52,.68,0,-.004);
        part(ring(r,inside,.007),rubber,.482,.65,.16,-6,0,.45);
        part(ring(r,inside-.01,.005),metal,.46,.37,.9,steel-22);
        const margin=dial-r;
        if (bare) alpha=0;
        if (margin>-aa) {
          const face=.422;
          const shade=-58*Math.exp(-Math.max(0,margin)*59)*(.8+.32*Math.cos(angle+1.4));
          const ink=[32,35,35];
          part(margin,[225,222,210],face,.245,.02,shade+6*y,0,.08+.4*Math.exp(-Math.max(0,margin)*75));
          const scale=(a+.375)/.75, active=.375-Math.abs(a);
          const subdivisions=count>15?4:count<7?10:5;
          const mark=scale*count*subdivisions, j=Math.round(mark);
          const major=j%subdivisions===0, half=j*2%subdivisions===0;
          const line=(major?.0042:half?.0027:.0019)-Math.abs(mark-j)*.75*tau*r/(count*subdivisions);
          const ticks=Math.min(active+.004,line,margin-.031,(major?.093:half?.071:.057)-margin);

          // Printed ink beneath glass changes color without embossing the scale.
          function print(d,color,s=0) {
            if(d<=-aa) return;
            const k=cover(d);
            red=mix(red,color[0]+s,k);green=mix(green,color[1]+s,k);blue=mix(blue,color[2]+s,k);
          }
          print(ticks,ink);
          print(Math.min(active,ring(r,dial-.021,.0017)),ink);
          const stripe=ring(r,dial-.021,.008);
          if (stripe>-aa) for (const [lo,hi,color] of bands) {
            const end=Math.min(scale-lo,hi-scale)*.75*tau*r;
            print(Math.min(end,stripe),color);
          }
          print(dialPrint(x,y,r),ink);
          print(Math.min(active,ring(r,dial*.355,.0014)),metal,-27);
          const along=r*Math.cos(needle), cross=r*Math.sin(needle);
          const thick=.005+.007*width;
          const pointer=Math.min(dial-.041-along,along+.085,thick*(1-.86*along/dial)-Math.abs(cross));
          const tail=box(along+.071,cross,.026,thick*1.65,.007);
          const shadow=Math.min(dial-.036-along,along+.097,thick*(1-.86*along/dial)+.005-Math.abs(cross-.009));
          print(shadow,[141,137,126]);
          print(Math.max(pointer,tail),ink);
          print(Math.min(pointer-.0012,along-.026),accent);
          print(.038-r,ink);
          print(.028-r,metal,steel*.75+12);
          print(.015-r,rubber);
          print(.008-r,metal,steel);
          for (const side of [-1,1]) {
            const sx=x-side*.072, sy=y-.204, sr=Math.hypot(sx,sy);
            print(.011-sr,ink);
            print(.008-sr,metal,steel);
            print(Math.min(.007-sr,.0018-Math.abs(sx+sy*.6)),ink);
          }
        }
      }
    } else if (layout==="electronic") {
      // Opposite rows of pads meet a chip package via short dogleg traces.
      const chipWidth=w*(.31+width*.29), chipHeight=b*.64;
      const pitch=2*chipHeight/count;
      const lane=Math.floor((y+chipHeight)/pitch);
      const local=wrap((y+chipHeight)/pitch-.5)*pitch;
      const via=w-.052-(lane%2===0?.032:0);
      const track=local-clamp(ax-chipWidth-.05,0,pitch*.2)+clamp(ax-via+pitch*.2,0,pitch*.2);
      const traceX=wrap(x/.065)*.065;
      const end=chipHeight+.046+.028*(Math.round(ax/.065)%2);
      const terminal=Math.hypot(traceX,ay-end);
      part(Math.min(ay-end,.006-Math.abs(traceX),opening),accent,.425,.43,.57,0,.004);
      part(Math.min(.017-terminal,opening),metal,.44,gloss,.84,0,.009);
      part(Math.min(.008-terminal,opening),gap,.415,.67,.05,0,-.01);
      if (lane>=0 && lane<count) {
        part(Math.min(.007-Math.abs(track),via-ax,ax-chipWidth),accent,.44,gloss,.73,0,.007);
        const pad=Math.hypot(ax-via,local);
        part(Math.min(pitch*.34,.025)-pad,metal,.46,gloss,.92,0,.009);
        part(Math.min(pitch*.14,.011)-pad,gap,.43,.67,.05,0,-.01);
        part(box(ax-chipWidth-.031,local,.047,pitch*.215),metal,.48,gloss,.95,0,.014);
      }
      const chip=box(x,y,chipWidth,chipHeight,.016);
      part(chip,rubber,.51+.12*smoothstep(0,lip,chip),.68,.06,11*roll);
      part(.022-Math.hypot(x+chipWidth-.045,y+chipHeight-.045),gap,.62,.49,.18,15,-.017);
      part(Math.min(box(x,y,chipWidth*.6,.05),.006-Math.abs(wrap(x/.024)*.024)),metal,.63,.63,.13,-78);
      lamp(.019-Math.hypot(x-w+.049,y-b+.05),roll>.23?1:.05);
    } else if(layout==="breaker") {
      const step=2*w/count, unit=wrap((x+w)/step-.5)*step;
      const i=Math.floor((x+w)/step), on=settings?.switches?.[i]?.on ?? (hash2(ix*count+i,iy,seed+71)<position);
      const leverColor=switchColors?.[i] ?? accent;
      const vertical=y/b;
      part(opening,rubber,.3,.8,.08);
      const casing=Math.min(opening,step*.46-Math.abs(unit));
      part(casing,base,.47+.06*smoothstep(0,lip,casing),.55,.05,offset*30);
      const slot=box(unit,y,step*(.22+.17*width),b*.53,.009);
      part(Math.min(casing,slot),rubber,.41,.68,.07,0,0,.71);
      const lever=box(unit,y+(on?1:-1)*b*.155,step*(.17+.16*width),b*.292,.008);
      part(Math.min(casing,lever),leverColor,.62+(on?1:-1)*vertical*.13,.42,.13,vertical*33,
        .005*Math.cos(vertical*53));
      const light=box(unit,y+b*.71,step*.24,b*.052);
      lamp(Math.min(casing,light),on?1:.02,leverColor);
      if(casing>0) screw(unit,y-b*.76,Math.min(1,step*8));
    } else {
      const inset=box(x,y,w,b,.028);
      part(inset,rubber,.28,.78,.12,0,-.01,.78);
      const door=inset-.018;
      part(door,base,.42+.118*smoothstep(0,lip,door),.51,.29,offset*33);
      const tray=box(x,y+b*.34,w*.67,b*.33,.016);
      part(tray,accent,.51,.51,.42,-12);
      const period=b*.52/count;
      const slots=period*(.12+width*.27)-Math.abs(wrap((y+b*.34)/period)*period);
      part(Math.min(slots,tray-.028),gap,.47,.7,.15,-8,-.02,.79);
      const handle=box(x,y-b*.44,w*.47,b*.118,.027);
      part(handle,rubber,.44,.72,.1,0,-.02,.7);
      part(box(x,y-b*.47,w*.37,b*.049,.012),metal,.61,gloss,.89);
      part(box(ax-w+.01,ay-b*.58,.032,.075,.009),metal,.59,gloss,.77);
      lamp(.02-Math.hypot(x-w*.72,y-b*.44),roll>.32?1:0);
    }
    if (!mounting && layout!=="pipes" && layout!=="cables") {
      const inset=.034+frame*.033;
      screw(dx-inset,dy-inset,.83);
    }
    const grime=dirt*clamp(contact+.35*rim+fb,0,1);
    const worn=rim*scuff*smoothstep(.21,.69,q+fb*.5);
    const shade=tex*grain*43 + fb*wear*64 - grime*37;
    const rgb=[red,green,blue].map((c,i)=>mix(c,metal[i],worn*.73)+shade);
    return {rgb, h:.5+(h-.5)*(.22+relief*1.12), alpha,
      rough:clamp(rough+grime*.17+tex*grain*.13-worn*.17,.08,.99),
      metallic:mix(metallic,.91,worn), emission, contact, id,
      microHeight:micro*(.24+relief), fittings:.96};
  };
}

// Bay coordinates are percentages of a single assembly, before repetition.
// Each layout leaves a continuous path for the wiring harness.
const mechanicalPanels = {
  ...boardLayouts,
  console: [
    ["gauge",0,0,46,47], ["gauge",46,0,27,26], ["gauge",73,0,27,26],
    ["breaker",46,26,54,21], ["loom",0,47,100,19],
    ["classic",0,66,61,34], ["electronic",61,66,39,34],
  ],
  powerRack: [
    ["turbine",0,0,36,36], ["classic",0,36,36,21], ["electronic",0,57,36,43],
    ["loom",36,0,20,100], ["gauge",56,0,44,42], ["breaker",56,42,44,32],
    ["heatsink",56,74,44,26],
  ],
  driveBay: [
    ["breaker",0,0,63,23], ["gauge",63,0,37,37], ["gear",0,23,63,57],
    ["classic",63,37,37,43], ["loom",0,80,100,20],
  ],
};

const panelComponents = {
  gauge:"Gauge", breaker:"Switches", classic:"Vent", loom:"Harness", gear:"Gear",
  turbine:"Turbine", electronic:"Circuit board", machinery:"Hatch", heatsink:"Heat sink",
  honeycomb:"Screen", pipes:"Pipe", cables:"Cable bundle", blank:"Blank plate",
};

// Optional sixth field on each region. Missing values inherit the panel controls.
const componentCounts = {
  chip:["Pins per side",4,32],memory:["Memory chips",1,8],dimm:["DIMM slots",1,6],slot:["Slots",1,6],
  phases:["Power stages",1,12],cans:["Capacitors",1,12],coil:["Coils",1,5],shield:["Perforations",2,24],
  ports:["Ports",1,8],ribbon:["Contacts",4,56],header:["Pin columns",2,36],fingers:["Contacts",4,64],
  dip:["Switches",2,12],diode:["Diodes",1,8],cooler:["Fins",4,28],
  relay:["Relays",1,6],smd:["Columns",1,16],
  gauge:["Divisions",4,24], breaker:["Switches",1,24], classic:["Slats",1,24],
  loom:["Cables",1,8], cables:["Cables",1,8], gear:["Tooth pairs",3,24],
  turbine:["Vanes",3,24], electronic:["Pins per side",3,24], machinery:["Slots",1,16],
  heatsink:["Fins",2,24], honeycomb:["Cells across",3,24], pipes:["Collars",1,6]
};

function cleanComponent(type, raw) {
  const out={};
  if (!raw || typeof raw!=="object") return out;
  const color=v=>typeof v==="string" && /^#[0-9a-f]{6}$/i.test(v);
  for (const k of ["base","accent"]) if (color(raw[k])) out[k]=raw[k];
  for (const k of ["width","power","position","count"]) {
    if (!Number.isFinite(raw[k])) continue;
    const [,min,max]=k==="count" ? componentCounts[type] || [] : ["",0,100];
    if (min!==undefined) out[k]=clamp(Math.round(raw[k]),min,max);
  }
  if (Object.hasOwn(boardParts,type) && raw.turn===true) out.turn=true;
  if (type==="gauge" && validDialBands(raw.bands)) out.bands=raw.bands.map(b=>b.slice());
  if (type==="gauge" && validDialRange(raw.range)) out.range=raw.range.slice();
  if (type==="gauge" && Number.isInteger(raw.unit) && raw.unit>0 && raw.unit<gaugeUnits.length)
    out.unit=raw.unit;
  if (out.unit===customDialUnit && cleanDialText(raw.label)) out.label=cleanDialText(raw.label);
  if (type==="breaker" && Array.isArray(raw.switches)) {
    out.switches=Array.from(raw.switches.slice(0,24),item=>{
      const sw={};
      if (color(item?.color)) sw.color=item.color;
      if (typeof item?.on==="boolean") sw.on=item.on;
      return sw;
    });
  }
  return out;
}

function componentParams(params,type,i,key,ix,iy,surfacePattern,settings) {
  const local=params.slice(), variation=params[12]/100;
  const roll=hash2(ix,iy,key+i+2);
  local[4]=type==="classic" ? params[14] : type==="breaker" ? params[4] :
    type==="loom" || type==="cables" ? params[13] : type==="gauge" ? 10 : 7+Math.floor(roll*7);
  if (type==="breaker") local[11]=params[15];
  if (type==="gauge") {
    const automatic=surfacePattern==="powerRack" ? 7 : surfacePattern==="driveBay" ? 4 : [2,5,3][i%3];
    local[16]=settings.unit || params[16] || automatic;
  }
  if (type==="gauge" && i!==0 && surfacePattern==="console")
    local[11]=clamp(params[11]+(i===1?-31:27)*variation,0,100);
  if (settings.count!=null) local[4]=settings.count*(type==="pipes"?4:1);
  local[0]=settings.width ?? local[0];
  local[10]=settings.power ?? local[10];
  local[11]=settings.position ?? local[11];
  return local;
}

// Only complete, non-overlapping partitions can enter a project or worker.
function validPanelPlan(plan,parts={...panelComponents,...boardParts}) {
  if (!Array.isArray(plan) || !plan.length || plan.length > 32) return false;
  let area=0;
  for (const [i,rect] of plan.entries()) {
    if (!Array.isArray(rect) || (rect.length!==5 && rect.length!==6) || typeof rect[0]!=="string" ||
        !Object.hasOwn(parts,rect[0]) || !rect.slice(1,5).every(Number.isInteger)) return false;
    const [,x,y,w,h]=rect;
    if (x<0 || y<0 || w<12 || h<12 || x+w>100 || y+h>100) return false;
    for (let j=0;j<i;j++) {
      const [,a,b,c,d]=plan[j];
      if (x<a+c && x+w>a && y<b+d && y+h>b) return false;
    }
    area+=w*h;
  }
  return area===10000;
}

function panelLayout(g, ix=0, iy=0) {
  if (g.panelPlan) return g.panelPlan;
  if (g.surfacePattern.startsWith("pcb")) return mechanicalPanels[g.surfacePattern].map(r=>r.slice());
  const key=g.seed+ix*971+iy*2399, variation=g.detail[12]/100;
  const mirror=hash2(ix,iy,key+37)<variation*.48;
  return mechanicalPanels[g.surfacePattern].map(([type,x,y,w,h],i)=>{
    if (hash2(ix,iy,key+i+2)<variation*.55) {
      if (type==="electronic") type="machinery";
      else if (type==="heatsink") type="honeycomb";
      else if (type==="gauge" && i===2 && g.surfacePattern==="console") type="turbine";
    }
    return [type,mirror ? 100-x-w : x,y,w,h];
  });
}

function makePanelSampler(g, W, base, accent, gap, params) {
  const {cols, rows, seed, surfacePattern} = g;
  const variation = params[12]/100;
  const scale = Math.max(cols, rows);
  const assemblies = new Map();
  function build(ix, iy) {
    const key = seed + ix*971 + iy*2399;
    const pick = n => hash2(ix,iy,key+n);
    const bays = panelLayout(g,ix,iy).map(([type,x,y,w,h,settings={}], i) => {
      const local=componentParams(params,type,i,key,ix,iy,surfacePattern,settings);
      const roll = pick(i+2);
      const bw = w*.0096/cols, bh = h*.0096/rows;
      const unit = Math.min(bw,bh);
      local[9] = type === "loom" && bh > bw ? 1 : 0;
      const tone = type === "electronic" ? [.41,.74,.61] :
        type === "classic" || type === "heatsink" ? [.71,.75,.77] : [1,1,1];
      const enamel = base.map((c,j)=>c*tone[j]*(1+(roll-.5)*variation*.36));
      const sample = makeMechanicalSampler(
        {...g, cols:1, rows:1, seed:key+i*73, component:settings, surfacePattern:type, surfaceCutout:false},
        W*unit, settings.base ? hexRGB(settings.base) : enamel, settings.accent ? hexRGB(settings.accent) : accent, gap, local, [bw/unit,bh/unit]);
      return {left:x, top:y, w, h, sample};
    });
    return bays;
  }
  return (u,v,tex,fb,q) => {
    const ix = Math.floor(frac(u)*cols), iy = Math.floor(frac(v)*rows);
    const id = iy*cols+ix;
    if (!assemblies.has(id)) assemblies.set(id, build(ix,iy));
    const x = frac(u*cols), y = frac(v*rows);
    const px = (x-.02)/.0096, py = (y-.02)/.0096;
    for (const bay of assemblies.get(id)) {
      if (px<bay.left || py<bay.top || px>=bay.left+bay.w || py>=bay.top+bay.h) continue;
      return bay.sample((px-bay.left)/bay.w,(py-bay.top)/bay.h,tex,fb,q);
    }
    const d = Math.min(Math.min(x,1-x)/cols,Math.min(y,1-y)/rows)*scale;
    const bevel = smoothstep(.002,.008,d)*(1-smoothstep(.014,.021,d));
    return {rgb:gap.map((c,i)=>mix(c,base[i]*.74,bevel)+tex*9),
      h:.5+(.21*bevel-.32)*(.22+params[1]*.0112), alpha:1, rough:.42, metallic:.7,
      emission:0,contact:1-bevel,id:8,microHeight:0,fittings:.96};
  };
}
