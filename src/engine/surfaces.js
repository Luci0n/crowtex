"use strict";

function patternCell(T, P, u, v, cols, rows, seed, stagger, widthVar = 0, lengthVar = 0) {
  let x = u,
    y = v,
    cn = cols,
    rn = rows,
    flip = false,
    offset = 0;
  if (P === "vertical" || P === "horizontal" || P === "lap") {
    x = v;
    y = u;
    flip = true;
  }
  if (P === "diagonal") {
    x = u + v;
    y = v - u;
    flip = true;
  }
  if (P === "chevron") {
    const n = Math.max(1, Math.round(rows / 2)),
      z = frac(v * n),
      zig = 1 - Math.abs(z * 2 - 1);
    x = u + (zig / n) * 0.42;
    y = v;
  }
  if (P === "herringbone") {
    const k = 3,
      n = Math.max(6, 6 * Math.round(cols / 3)),
      px = u * n,
      py = v * n,
      ix = Math.floor(px),
      iy = Math.floor(py),
      part = mod(ix + iy, 2 * k),
      turn = part < k,
      sx = turn ? ix - part : ix,
      sy = turn ? iy : iy - (part - k),
      fx = turn ? frac(py) : frac(px),
      fy = turn ? (px - sx) / k : (py - sy) / k;
    return {
      ix: mod(sx, n),
      row: mod(sy, n),
      fx,
      fy,
      ex: Math.min(fx, 1 - fx),
      ey: Math.min(fy, 1 - fy) * k,
      flip: turn,
      x: turn ? v : u,
      y: turn ? u : v,
      parity: mod(sx + sy, 2),
    };
  }
  if (P === "basket") {
    const n = Math.max(2, 2 * Math.round(cols / 2)),
      bx = Math.floor(u * n),
      by = Math.floor(v * n),
      a = frac(u * n),
      b = frac(v * n),
      turn = mod(bx + by, 2) === 1;
    const cross = turn ? b : a,
      along = turn ? a : b,
      j = Math.floor(cross * 2),
      fx = frac(cross * 2),
      fy = along;
    return {
      ix: mod(bx, n) * 2 + j,
      row: mod(by, n),
      fx,
      fy,
      ex: Math.min(fx, 1 - fx) * 0.5,
      ey: Math.min(fy, 1 - fy),
      flip: turn,
      x: turn ? v : u,
      y: turn ? u : v,
      parity: mod(bx + by + j, 2),
    };
  }
  if (P === "hex" || P === "random") {
    // Toroidal nearest-center polygons. The runner-up gives a joint-distance
    // estimate, so polygon silhouettes have actual recessed seams and relief.
    if (P === "hex") rn = Math.max(2, 2 * Math.round(rows / 2));
    const px = u * cn,
      py = v * rn,
      bx = Math.floor(px),
      by = Math.floor(py),
      jitter = P === "random" ? 0.68 : 0;
    let d1 = 1e9,
      d2 = 1e9,
      ix = 0,
      row = 0,
      fx = 0.5,
      fy = 0.5;
    for (let j = -1; j <= 1; j++)
      for (let i = -1; i <= 1; i++) {
        const cx = bx + i,
          cy = by + j,
          wx = mod(cx, cn),
          wy = mod(cy, rn),
          off = P === "hex" ? mod(cy, 2) * 0.5 : 0,
          dx = px - (cx + 0.5 + off + (hash2(wx, wy, seed + 31) - 0.5) * jitter),
          dy = py - (cy + 0.5 + (hash2(wx, wy, seed + 32) - 0.5) * jitter),
          d = dx * dx + dy * dy;
        if (d < d1) {
          d2 = d1;
          d1 = d;
          ix = wx;
          row = wy;
          fx = clamp(0.5 + dx, 0, 1);
          fy = clamp(0.5 + dy, 0, 1);
        } else if (d < d2) d2 = d;
      }
    const edge = clamp((Math.sqrt(d2) - Math.sqrt(d1)) * 0.47, 0, 0.5);
    return { ix, row, fx, fy, ex: edge, ey: edge, flip: false, x: u, y: v, parity: mod(ix + row, 2) };
  }
  if (P === "endgrain") rn = Math.max(2, rows === 1 ? cols : rows);
  if (P === "batten" || P === "ribbed") rn = 1;
  if (P === "slats") {
    cn = Math.min(48, cols * 3);
    rn = 1;
  }
  if (P === "ledge") {
    rn = Math.min(32, rows * 2);
    cn = Math.max(2, Math.round(cols * 0.75));
  }
  if (P === "stagger") rn = Math.max(2, 2 * Math.round(rn / 2));
  const wood = T === "wood";
  let woodCol = mod(Math.floor(x * cn), cn);
  if (wood && rn > 1 && P !== "endgrain")
    offset = P === "aligned" ? 0 : P === "staggered" ? mod(woodCol, 2) * 0.5 : hash2(woodCol, 0, seed + 38);
  if (wood && !["endgrain", "chevron"].includes(P)) {
    const shift = (i) => (hash2(mod(i, cn), 0, seed + 442) - 0.5) * widthVar * 0.85,
      px = x * cn,
      raw = Math.floor(px);
    let col = raw;
    if (px < raw + shift(raw)) col--;
    else if (px >= raw + 1 + shift(raw + 1)) col++;
    woodCol = mod(col, cn);
    const left = col + shift(col),
      right = col + 1 + shift(col + 1),
      fw = clamp((px - left) / (right - left), 0, 1);
    if (P === "lap") rn = 1;
    offset =
      rn > 1
        ? P === "aligned"
          ? 0
          : P === "staggered"
            ? mod(woodCol, 2) * 0.5
            : hash2(woodCol, 0, seed + 38)
        : 0;
    const sy = y * rn + offset,
      j = Math.floor(sy),
      jitter = (i) => (rn > 1 ? (hash2(woodCol, mod(i, rn), seed + 443) - 0.5) * lengthVar * 0.75 : 0);
    let rr = j;
    if (sy < j + jitter(j)) rr--;
    else if (sy >= j + 1 + jitter(j + 1)) rr++;
    const top = rr + jitter(rr),
      bottom = rr + 1 + jitter(rr + 1),
      fy = clamp((sy - top) / (bottom - top), 0, 1);
    return {
      ix: woodCol,
      row: mod(rr, rn),
      fx: fw,
      fy,
      ex: Math.min(px - left, right - px),
      ey: rn === 1 ? 1 : Math.min(sy - top, bottom - sy),
      flip,
      x,
      y,
      parity: mod(woodCol + rr, 2),
    };
  }
  const py = y * rn + offset,
    row = mod(Math.floor(py), rn),
    fy = frac(py);
  let shift = P === "stack" ? 0 : P === "stagger" ? 0.5 : stagger;
  if (P === "english") {
    if (row % 2) cn *= 2;
    shift = 0.5;
  }
  if (P === "flemish") {
    const groups = Math.max(1, Math.round(cn / 2)),
      p = x * groups + mod(row, 2) * 0.5,
      j = frac(p) * 3,
      short = j >= 2,
      ix = mod(Math.floor(p), groups) * 2 + (short ? 1 : 0),
      fx = short ? j - 2 : j / 2;
    return {
      ix,
      row,
      fx,
      fy,
      ex: Math.min(fx, 1 - fx) * (short ? 0.66 : 1.32),
      ey: Math.min(fy, 1 - fy),
      flip,
      x,
      y,
      parity: mod(ix + row, 2),
    };
  }
  if (P === "chevron") {
    shift = 0;
    offset = 0;
  }
  const px = x * cn + mod(row, 2) * shift,
    ix = mod(Math.floor(px), cn),
    fx = frac(px);
  return {
    ix,
    row,
    fx,
    fy,
    ex: Math.min(fx, 1 - fx),
    ey: rn === 1 && (P === "slats" || P === "batten" || P === "ribbed") ? 1 : Math.min(fy, 1 - fy),
    flip,
    x,
    y,
    parity: mod(ix + row, 2),
  };
}

// Measure both joints in units of the short side, including rotated pavers.
function clayBrick(tile, layout, cols, rows, gap, p, W, cell, kiln, a, f, q, tex, fb, grain, wear) {
  const basket = layout === "basket", paving = layout === "herringbone";
  const size = basket ? 4 * Math.round(cols / 2) : paving ? 6 * Math.max(1, Math.round(cols / 3)) : Math.max(rows, cols);
  const aa = Math.min(0.045, size * 0.48 / W);
  const aspect = layout === "english" && tile.row % 2 ? rows / (2 * cols) : rows / cols;
  const sx = basket ? 2 : paving ? 1 : Math.max(1, aspect);
  const sy = basket ? 2 : paving ? 1 : Math.max(1, 1 / aspect);
  const x = tile.ex * sx, y = tile.ey * sy;
  const chips = p[1] / 100, pores = p[2] / 100, depth = p[4] / 100, face = p[6] / 100;
  const radius = gap + 0.008 + p[5] * 0.00145;
  const corner = Math.hypot(Math.max(0, radius - x), Math.max(0, radius - y));
  const fracture = smoothstep(0.58, 0.86, f * 0.67 + a * 0.33) * (0.032 + q * 0.058);
  const edge = (corner ? radius - corner : Math.min(x, y)) -
    chips * (fracture + (q - 0.5) * 0.014 + (f - 0.5) * 0.024);
  const bed = gap * 1.08;
  const mask = gap ? 1 - smoothstep(bed - aa - 0.004, bed + aa + 0.004, edge) : 0;
  const bevel = smoothstep(bed - 0.006, bed + 0.026 + chips * 0.034, edge);
  const pinholes = smoothstep(0.66, 0.86, q * 0.74 + f * 0.26) * pores;
  const cutAxis = paving || basket ? tile.fx : tile.fy;
  const cuts = Math.sin(cutAxis * 145 + f * 3 + kiln * 25) * p[8] * 0.01 * (1 - mask);
  const salt = smoothstep(0.61, 0.82, a * 0.34 + f * 0.22 + fb * 0.6 + 0.29) * p[7] * 0.01;
  const clay = (a - 0.5) * 0.066 + (f - 0.5) * 0.039 + (kiln - 0.5) * 0.096;
  return {
    edge, mask,
    tone: clamp(0.06 + (cell * 0.8 + kiln * 0.11) * p[3] / 100 + fb * 0.32, 0, 1),
    detail: tex * (11 + grain * 31) + (a - 0.5) * 14 + cuts * 6 - pinholes * 48 +
      salt * 72 - (1 - bevel) * (9 + 12 * wear),
    height: 0.54 + mix(-depth * (0.49 + 0.16 * (1 - smoothstep(0, bed + 0.001, edge))),
      clay * face - fracture * chips, bevel),
    micro: mix(tex * 0.028, (tex * grain * 0.041 - pinholes * 0.045 + cuts * 0.003), bevel),
    rough: 0.72 + pores * 0.09 + pinholes * 0.17 - kiln * 0.055,
  };
}

// Profile the rails and the field independently. A continuous slat has no end joint.
function panelProfile(tile, layout, cols, rows, gap, p, cell, f, a, tex, vertical, grainField, seed) {
  const {fx, fy, ex, ey} = tile;
  const batten = layout === "batten", fluted = layout === "ribbed", slat = layout === "slats";
  const strip = batten || fluted || slat;
  const ratio = strip ? 1 : cols / rows;
  const dx = ex * Math.max(1, 1 / ratio), dy = ey * Math.max(1, ratio);
  const edge = Math.min(dx, dy), depth = p[0] / 100, bevel = p[1] / 100;
  const border = 0.055 + p[4] * 0.0017;
  const seam = gap * 0.53;
  const mask = gap && !fluted && !batten ? 1 - smoothstep(seam * 0.45, seam + 0.004, edge) : 0;
  const lip = 1 - smoothstep(seam, seam + 0.008 + bevel * 0.044, edge);
  const d = edge - border, width = 0.009 + bevel * 0.053;
  const field = smoothstep(-width, width, d);
  const groove = 1 - smoothstep(0, 0.007 + bevel * 0.009, Math.abs(d));
  let profile = -field * 0.26 - groove * 0.09, contour = -groove * 22 - field * 6;
  if (layout === "raised") {
    const crown = smoothstep(0.019, 0.065 + width, d);
    const bead = 1 - smoothstep(0, 0.017, Math.abs(d + 0.029));
    profile += crown * 0.37 + bead * 0.064;
    contour += crown * 13 + bead * 11;
  } else if (layout === "shaker") {
    profile = -field * 0.41;
    contour = -field * 11 - groove * 25;
  } else if (fluted) {
    const t = Math.abs(frac(fx * 3) - 0.5);
    const rib = 1 - smoothstep(border * 0.6, border + 0.04 + bevel * 0.17, t);
    profile = (rib - 0.5) * 0.72;
    contour = 27 * (rib - 0.5);
  } else if (batten || slat) {
    const rail = 1 - smoothstep(border - width * 0.5, border + width * 0.5, edge);
    profile = batten ? rail * 0.51 : -rail * 0.18;
    contour = (batten ? 9 : -12) * rail - groove * 17;
  }
  const across = layout === "horizontal" || (!strip && dy < dx && dy < border && dx > border);
  const gu = across ? tile.y : tile.x, gv = across ? tile.x : tile.y;
  const timber = p[5] ? ((vertical(gu, gv) - 0.5) * 0.62 +
    (grainField(gu + cell + f * 0.002, gv) - 0.5) * 0.78) * p[5] / 100 : 0;
  const sx = strip ? fx - 0.5 : dx - border * 0.48;
  const sy = strip ? Math.min(fy, 1 - fy) - 0.09 : dy - border * 0.48;
  const x = batten ? (fx > 0.5 ? fx - 1 : fx) : sx, y = strip ? sy * Math.min(cols, 10) : sy;
  const r = Math.hypot(x, y), radius = 0.009 + p[3] * 0.00018;
  const screw = p[3] ? 1 - smoothstep(radius * 0.74, radius, r) : 0;
  const rim = p[3] ? 1 - smoothstep(0, 0.005, Math.abs(r - radius)) : 0;
  const anchor = batten ? mod(tile.ix + Number(fx > 0.5), cols) : tile.ix * 2 + Number(fx > 0.5);
  const angle = screw ? hash2(anchor, tile.row * 2 + Number(fy > 0.5), seed) * Math.PI : 0;
  const slot = screw * (1 - smoothstep(0.001, 0.003, Math.abs(x * Math.cos(angle) + y * Math.sin(angle))));
  const erosion = smoothstep(0.63, 0.8, a * 0.28 + f * 0.72 + Math.abs(contour) * 0.005) * p[2] * 0.01;
  const joint = fluted || batten ? 0 : lip;
  return {
    mask, edge, screw, erosion,
    trim: (fluted || batten ? Math.max(0, profile / (fluted ? 0.36 : 0.51)) :
      slat ? 1 - field : groove) * (1 - mask) * (1 - erosion) * (1 - screw),
    tone: 0.07 + cell * p[7] * 0.007,
    height: 0.57 + depth * profile - joint * 0.15 - mask * 0.1 + screw * 0.035,
    micro: timber * 0.012 - slot * 0.018 - rim * 0.009 - erosion * 0.011,
    detail: contour * depth - joint * 14 + timber * 56 + tex * 6 - rim * 46 + screw * 52 - slot * 83,
    rough: mix(0.79 - p[6] * 0.006, 0.33, screw),
  };
}

// One repeat in paper coordinates. Mirror paired foliage around the stem,
// and wrap secondary motifs onto the opposite edges of the repeat.
function wallpaperInk(P,u,v,weight,aa,params) {
  const a=(params?.[7]??50)/100,b=(params?.[8]??50)/100,c=(params?.[9]??50)/100;
  u+=(params?.[10]??0)/100;
  v+=(params?.[11]??0)/100;
  const x=frac(u)-.5,y=frac(v)-.5,X=Math.abs(x),Y=Math.abs(y);
  const w=.005+.017*weight;
  const fill=d=>1-smoothstep(-aa,aa,d);
  const line=(d,k=1)=>fill(Math.abs(d)-w*k);
  let ink=0,accent=0;
  const tau=2*Math.PI;
  if(P==="ogee") {
    const t=Math.cos(y*tau);
    const curve=.25+(.08+.153*a)*t*(1+b*(1-t*t)*.46);
    const d=Math.abs(X-curve);
    ink=Math.max(line(d,1.25),line(d-.031-.043*c,.48));
    accent=line(d-.0155-.0215*c,.62);
  } else if(P==="dahlia") {
    const radius=.25+.217*a,n=5+Math.round(11*b),depth=.055+.15*c;
    const r=Math.hypot(x,y),theta=Math.atan2(y,x);
    for(let j=0;j<4;j++) {
      const size=radius*(1-.211*j);
      const edge=r-size*(1-depth+depth*Math.cos(theta*n+j*Math.PI));
      const inside=fill(edge);
      ink=mix(ink,j%2?.08:.96,inside);
      accent=Math.max(accent*(1-inside),line(edge,.72));
    }
    accent=Math.max(accent,fill(r-radius*.108));
    const corner=Math.hypot(.5-X,.5-Y);
    ink=Math.max(ink,line(corner-.082,.6),fill(corner-.046));
  } else if(P==="atomic") {
    const n=3+Math.round(7*b),angle=Math.atan2(y,x)+.31;
    const r=Math.hypot(x,y),arc=Math.round(angle*n/Math.PI);
    const along=(angle-arc*Math.PI/n);
    const length=(.23+.18*a)*(arc%2?.61:1);
    const dx=r*Math.sin(along),dy=r*Math.cos(along);
    ink=Math.max(line(dx,.72)*fill(dy-length),fill(r-.069),line(r-.11,.45));
    accent=Math.max(fill(Math.hypot(dx,dy-length)-(.015+.039*c)),fill(r-.037),
      line(Math.hypot(.5-X,.5-Y)-.045,.7));
  } else if(P==="wave") {
    const offset=(.03+.29*a)*(Math.sin(tau*x)+.32*Math.sin(tau*x*(2+Math.round(c*4))+.78));
    const d=Math.abs(frac(y+offset+.5)-.5);
    const width=.06+b*.21;
    ink=Math.max(fill(d-width),line(d-width-.104,.75));
    accent=Math.max(line(d-width-.051,1.36),line(d-.035,.51));
  } else if(P==="check") {
    const width=.07+.24*a,threads=7+Math.round(19*b);
    const warp=fill(X-width),weft=fill(Y-width);
    const weave=.5+.5*Math.cos(tau*threads*(x+y))*(1-smoothstep(.18,.42,threads*aa));
    ink=clamp((warp+weft)*(.33+.22*c)+warp*weft*.24,0,1)*(.87+.13*weave);
    accent=Math.max(line(X-width-.04,.69),line(Y-width-.04,.69),line(X-.45,.36),line(Y-.45,.36));
  } else if(P==="zellige") {
    const n=6+2*Math.round(3*b),r=Math.hypot(x,y);
    const outer=.272+.175*a,inner=outer*(.85-.41*c);
    const angle=Math.abs(frac(Math.atan2(y,x)*n/tau+.5)-.5)*tau/n;
    const edge=r*(Math.cos(angle)+Math.sin(angle)*(outer/inner-Math.cos(Math.PI/n))/Math.sin(Math.PI/n))-outer;
    ink=Math.max(fill(edge)*(1-fill(edge+outer*.49)),line(X+Y-.75,1.32));
    accent=Math.max(line(edge,.65),line(edge+outer*.49,.68),line(X+Y-.82,.71),fill(r-.053));
  } else if(P==="stripe") {
    ink=Math.max(fill(X-.085-weight*.086-(a-.5)*.145),line(X-.312-(b-.5)*.145,1.6));
    accent=Math.max(line(X-.204),line(X-.418,.25+.7*c),line(X-.058,.18+.7*c));
  } else if(P==="fan") {
    // Overlapping scallops. Each fan occludes the ribs of the row behind it.
    for(let i=-1;i<=2;i++) {
      const dx=frac(u+i*.5)-.5,dy=(y-i*.5-.25)*(.59+.12*a);
      if(dy>0) continue;
      const r=Math.hypot(dx,dy);
      if(r>.61+aa) continue;
      // Measure the distance to the nearest ray in paper coordinates.
      // A sine of the multiplied angle made each stroke shrink with rib count.
      const count=6+2*Math.round(b*10), pitch=Math.PI/count;
      const distance=r*Math.abs(Math.sin((frac(Math.atan2(dx,-dy)/pitch+.5)-.5)*pitch));
      const half=Math.min(w*.37,r*pitch*.21);
      const filter=Math.max(aa,.00001);
      const rib=clamp((half+filter-distance)/(2*filter),0,Math.min(1,half/filter));
      const rim=fill(r-.61);
      ink=mix(ink,.24+.76*rib,rim);
      accent=mix(accent,Math.max(line(r-.594,1.13),line(r-.55,.44),
        line(r-.322-.18*c,.51),rib*.32),rim);
    }
  } else if(P==="arch") {
    const turn=.12+.26*a, rise=.5/(.5-turn);
    const r=y<0?Math.hypot(X,Math.min(0,y+turn)*rise):Math.hypot(.5-X,Math.max(0,y-turn)*rise);
    const band=Math.abs(r-.25);
    ink=fill(band-w*(1+4*b));
    accent=Math.max(fill(Math.abs(band-.09-.076*c)-w*2.7),line(band-.212,.47));
  } else if(P==="lattice") {
    const d=Math.abs(X+Y-.5);
    ink=fill(d-w*(1.1+3.6*c));
    accent=Math.max(line(d-.057,.48),fill(Math.hypot(X-.5,Y)-.046),fill(Math.hypot(X,Y-.5)-.046));
    const r=Math.hypot(x,y);
    ink=Math.max(ink,line(r-(.06+.09*a)-.033*Math.cos((2+2*Math.round(2*b))*Math.atan2(y,x)),.86));
    accent=Math.max(accent,fill(r-.026));
  } else {
    const floral=P==="botanical";
    const vine=.257-(floral?.15:.10+.10*b)*Math.cos(Math.PI*2*(y+.42));
    ink=line(X-vine,.66);
    if(!floral) accent=line(X-vine-.037,.43);
    // Tapered leaves with a curved vein and a printed secondary color.
    function leaf(a,b,dx,dy,span) {
      span*=leafWidth;
      const l2=dx*dx+dy*dy;
      const t=((X-a)*dx+(y-b)*dy)/l2;
      if(t<=0 || t>=1) return;
      const side=((X-a)*dy-(y-b)*dx)/Math.sqrt(l2);
      const bell=4*t*(1-t), axis=side+span*bell*.32;
      const blade=fill(Math.abs(axis)-span*bell*(.77+weight*.46));
      ink=Math.max(ink,blade);
      accent=Math.max(accent,blade*line(axis,.37)*(1-smoothstep(.5,.93,t)));
    }
    const leafWidth=.55+.9*(floral?c:a);
    leaf(.112,.018,.017,-.238,.042);
    leaf(.126,.157,.16,-.134,.044);
    leaf(.225,.298,.23,-.155,.052);
    leaf(.356,.433,.122,-.079,.027);
    leaf(.31,-.225,-.101,-.161,.039);
    leaf(.24,-.146,.191,-.128,.045);
    if(floral) {
      const flower=(dx,dy,r,n)=>{
        r*=.77+.46*a;
        n+=2*Math.round((b-.5)*4);
        const d=Math.hypot(dx,dy)/r,theta=Math.atan2(dy,dx);
        const petal=fill((d-.78-.19*Math.cos(theta*n))*r);
        accent=Math.max(accent,petal);
        if(petal) ink=mix(ink,fill((d-.27)*r),petal);
        accent*=1-fill((d-.27)*r);
      };
      flower(x,y+.303,.151,8);
      flower(x,y-.209,.102,6);
      flower(.5-X,y+.039,.114,8);
      ink=Math.max(ink,line(x,.55));
    } else {
      leaf(0,.015,.054,-.369,.049);
      leaf(.003,-.038,.176,-.223,.036);
      leaf(0,.361,.136,-.157,.051);
      const r=Math.hypot(x,y-.105);
      accent=Math.max(accent,line(r-.039-.052*c,.72),fill(r-.012-.028*c),fill(Math.hypot(X-.5,y+.036)-.031));
      ink=Math.max(ink,line(Math.hypot(x,.5-Y)-.076,.72),line(Math.hypot(X-.5,y+.036)-.068,.85));
    }
  }
  // The second plate can straddle any boundary of the repeat.
  const stamp=params?.[12];
  if(stamp) {
    const dx=frac(u-(params[14]??50)/100+.5)-.5,dy=frac(v-(params[15]??50)/100+.5)-.5;
    const size=.039+.184*(params[13]??42)/100,r=Math.hypot(dx,dy);
    if(r<size+3*w+aa) {
      const angle=Math.atan2(dy,dx);
      const edge=stamp===2 ? Math.abs(dx)+Math.abs(dy)-size :
        r-size*(stamp===1?.76+.24*Math.cos(angle*8):stamp===3?.7+.3*Math.cos(angle*12):
          stamp===4?.65-.35*Math.cos(angle*4):1);
      const plate=fill(edge+w*.6);
      ink=mix(ink,fill(edge+w*2),plate);
      accent=mix(accent,fill(r-size*.26),plate);
      accent=Math.max(accent,line(edge,.72));
    }
  }
  return [ink,accent];
}

// Print space is independent of the substrate and render size. The same seed
// produces the same ink boundaries in a swatch, a worker band and on cloth.
function camouflageSampler(g, paintPalette) {
  const P=g.surfacePattern, seed=g.seed+6301,
    [scale,stretch,breakup,dark]=g.detail.map(x=>x/100),
    tiger=P==="camoTiger", fleck=P==="camoFleck", chips=P==="camoDesert", digital=P==="camoDigital",
    freq=3+Math.round((1-scale)*10),
    nx=Math.max(2,Math.round(freq*(1.25-stretch*0.83)*(tiger?0.67:1))),
    ny=Math.round(freq*(0.76+stretch*0.86)*(tiger?2.6:1)),
    field=(k,x,y)=>periodicField(seed+k,x,y),
    bend=field(1,freq,freq), bendY=field(2,freq*2,freq*2),
    noise=field(3,nx*5,ny*4), fine=field(4,nx*14,ny*9),
    a=field(5,nx,ny), b=field(6,nx+1,ny+1), c=field(7,nx*2,ny*2),
    steps=Math.round(freq*(7+breakup*9)),
    palette=paintPalette ?? [g.base,g.alt,g.joint,g.camo4||"#23231c",g.camo5||"#879357",g.camo6||"#f2e0c0"].map(color=>hexRGB(color));
  // Nearby satellite marks share a center and pigment. Wrap their footprints
  // before indexing so a cluster can cross both texture boundaries.
  const bins=Array.from({length:1024},()=>[]);
  if (chips || fleck) {
    const rand=(i,k)=>hash2(i,k,seed+101);
    for (let i=0;i<freq*freq*(fleck?5.5:1.45);i++) {
      const cx=rand(i,0),cy=rand(i,1),ink=fleck?Math.floor(rand(i,2)*4.999):5;
      for (let j=0;j<2+breakup*9;j++) {
        const id=i*16+j, theta=rand(id,3)*Math.PI*2, offset=rand(id,4)*0.31/freq,
          x=frac(cx+Math.cos(theta)*offset),y=frac(cy+Math.sin(theta)*offset),
          r=(0.019+rand(id,5)*(fleck?0.098:0.029))/freq,
          mark={x,y,r,ink,aspect:0.72+rand(id,6)*0.57};
        const pad=r*2.2;
        for(let yy=Math.floor((y-pad)*32);yy<=Math.floor((y+pad)*32);yy++)
          for(let xx=Math.floor((x-pad)*32);xx<=Math.floor((x+pad)*32);xx++)
            bins[mod(yy,32)*32+mod(xx,32)].push(mark);
      }
    }
  }
  return (u,v)=>{
    u=frac(u); v=frac(v);
    if (digital) {
      u=(Math.floor(u*steps)+0.5)/steps;
      v=(Math.floor(v*steps)+0.5)/steps;
    }
    const warp=bend(u,v)-0.5, small=bendY(u,v)-0.5,
      n=noise(u,v)-0.5, micro=fine(u,v)-0.5,
      x=u+(warp*0.84+small*0.32+n*breakup*0.42)/nx,
      y=v+(small*0.67+warp*(tiger?1.84:0.65)+n*breakup*(tiger?0.37:0.54))/ny,
      grit=(n*(digital?0.6:0.39)+micro*(digital?0.9:0.27))*breakup,
      main=a(x,y)+grit, second=b(x,y)-grit, deep=c(x,y)+grit*0.71,
      cut=0.89-dark*0.42;
    let ink=main>0.44?1:0;
    if (second>0.61) ink=2;
    if (tiger) {
      if (deep>cut-0.09) ink=3;
      else if (deep>cut-0.13 && main>0.39) ink=0;
    } else if (chips) {
      if (second>cut+0.06) ink=3;
    } else if (deep>cut+0.035) ink=3;
    if (fleck && main<0.30 && second<0.53 && ink!==3) ink=4;
    if (fleck || chips) {
      const list=bins[Math.floor(v*32)*32+Math.floor(u*32)];
      for (let j=list.length-1;j>=0;j--) {
        const m=list[j], dx=(u-m.x-Math.round(u-m.x))/m.r, dy=(v-m.y-Math.round(v-m.y))/m.r*m.aspect;
        if (dx*dx+dy*dy<1+micro*0.42) { ink=m.ink; break; }
        if (chips && (dx-0.46)**2+(dy-0.42)**2<1.06) {ink=4;break;}
      }
    }
    return palette[ink];
  };
}

// Project an even sheet of rays through the low-frequency wave slopes.
// Accumulating flux on the bed gives overlapping folds and soft penumbrae.
// Bound the work per worker independently of export size.
function waterLightField(slopeX,slopeY,N,gain,height,scale,k,chop) {
  const size=256, count=size*2, mask=size-1;
  const flux=new Float32Array(size*size);
  const depth=(2.6+scale*12)*height*size*gain/(2*Math.PI*k*k);
  for(let y=0;y<count;y++){
    const v=y*N/count,j=Math.floor(v),top=j*N,bottom=((j+1)%N)*N,fy=v-j;
    for(let x=0;x<count;x++){
      const u=x*N/count,i=Math.floor(u),right=(i+1)%N,fx=u-i;
      const p=top+i,q=top+right,r0=bottom+i,r1=bottom+right;
      const X=x*.5+depth*mix(mix(slopeX[p],slopeX[q],fx),mix(slopeX[r0],slopeX[r1],fx),fy);
      const Y=y*.5+depth*mix(mix(slopeY[p],slopeY[q],fx),mix(slopeY[r0],slopeY[r1],fx),fy);
      const ix=Math.floor(X),iy=Math.floor(Y),a=X-ix,b=Y-iy;
      const l=ix&mask,r=(ix+1)&mask,t=(iy&mask)*size,d=((iy+1)&mask)*size;
      flux[t+l]+=.25*(1-a)*(1-b);
      flux[t+r]+=.25*a*(1-b);
      flux[d+l]+=.25*(1-a)*b;
      flux[d+r]+=.25*a*b;
    }
  }
  const soft=blurField(flux,size,size,1);
  for(let i=0;i<flux.length;i++) flux[i]=mix(soft[i],flux[i],.22+chop*.38);
  return (u,v)=>{
    const x=frac(u)*size,y=frac(v)*size,l=Math.floor(x),r=(l+1)&mask,
      t=Math.floor(y)*size,d=(t+size)%flux.length;
    return mix(mix(flux[t+l],flux[t+r],x-l),mix(flux[d+l],flux[d+r],x-l),frac(y));
  };
}

// Scatter impacts independently of radius, then index their wrapped footprints.
// Each packet has a short-lived central depression and a dispersing wake.
function makeRainField(seed, density, radius, W, cycle=0) {
  const bins=12, grid=Array.from({length:bins*bins},()=>[]);
  const count=Math.round(8+175*density*density+48*density);
  for(let i=0;i<count;i++){
    const x=hash2(i,5,seed),y=hash2(i,6,seed),age=frac(hash2(i,7,seed)+cycle);
    const mass=.3+.7*hash2(i,8,seed),heading=hash2(i,9,seed)*Math.PI*2;
    const r=(.016+.118*radius)*(.09+.91*age)*(.66+.44*mass);
    const width=.006+.011*mass+.01*age;
    const reach=r+width*.58;
    const power=smoothstep(0,.09,age)*(1-smoothstep(.79,1,age))*mass*(1-.73*age)*smoothstep(1.3,3.6,width*W);
    for(let j=Math.floor((y-reach)*bins);j<=Math.floor((y+reach)*bins);j++)
      for(let k=Math.floor((x-reach)*bins);k<=Math.floor((x+reach)*bins);k++)
        grid[mod(j,bins)*bins+mod(k,bins)].push({
          x:x-Math.floor(k/bins),y:y-Math.floor(j/bins),r,width,power,age,
          ax:Math.cos(heading),ay:Math.sin(heading),reach
        });
  }
  const out={height:0,light:0};
  return (u,v,chop)=>{
    const x=frac(u), y=frac(v);
    let h=0, glint=0;
    for(const p of grid[Math.floor(y*bins)*bins+Math.floor(x*bins)]){
      const dx=x-p.x,dy=y-p.y, d=Math.sqrt(dx*dx+dy*dy);
      if(d>=p.reach)continue;
      const t=(p.r-d)/p.width;
      if(t>3.6)continue;
      const front=smoothstep(-.58,.03,t)*(1-smoothstep(0,1.25+2.35*p.age,t));
      const envelope=front/(1+Math.max(0,t)*.83);
      const alignment=(dx*p.ax+dy*p.ay)/(d+.001);
      // Sheltered arcs fade where the advancing front meets opposing chop.
      const exposure=smoothstep(-.62,.38,chop+alignment*.32);
      const amp=p.power*envelope*(.74+.35*alignment)*(.12+1.12*exposure);
      const phase=t*(5.8-.66*t);
      const edge=smoothstep(0,p.width*.48,d);
      const wave=Math.cos(phase)*amp*edge;
      h+=wave-p.power*(1-edge)*(1-smoothstep(.03,.19,p.age));
      glint+=amp*Math.sin(phase)*edge*(dy*.85-dx*.52)/(d+.0001);
    }
    out.height=h;out.light=glint;
    return out;
  };
}

// Physical profiles share a finish pass. Keep tool marks mostly in roughness
// so a smooth surface stays planar even under a bright studio reflection.
function makeMetalSampler(g,W,base,alt,joint,params){
  const P=g.surfacePattern, seed=g.seed, tau=2*Math.PI;
  const [brush,rivets,corrosion,dents,rough,metal,scale,bevel,profile,spacing,
    scuffs,polish,grainDirection,coating]=params.map(v=>v/100);
  const plates=["classic","stagger","bolted","welded"].includes(P);
  const form=["ribbed","corrugated","boxRib"].includes(P);
  const tread=P==="tread" || P==="fiveBar";
  const cols=g.cols,rows=P==="stagger"?Math.max(2,Math.round(g.rows/2)*2):g.rows;
  const sx=Math.max(cols,rows)/cols,sy=Math.max(cols,rows)/rows;
  const grain=g.grain/100,wear=g.wear/100;
  const lines=Math.round(64+scale*356);
  const streak=periodicField(seed+917,9,lines),hair=periodicField(seed+918,19,lines*2);
  const scratches=periodicField(seed+919,13,177);
  const cells=Math.round(7+scale*35), zinc=P==="galvanized";
  const result={rgb:[0,0,0],h:0,rough:0,metallic:0,alpha:1,id:8};
  return (u,v,n,m,a,f,q,tex,fb)=>{
    let h=0,t=.19,shade=0,edge=0,seam=0,hardware=0,finish=0,alpha=1;
    let line=mix(streak(u,v),hair(u,v),.34)-.5;
    if(grainDirection)line=mix(line,mix(streak(v,u),hair(v,u),.34)-.5,grainDirection);
    if(plates){
      const py=v*rows,j=Math.floor(py),px=u*cols+(P==="stagger"?mod(j,2)*.5:0);
      const x=frac(px),y=frac(py),ix=mod(Math.floor(px),cols),iy=mod(j,rows);
      const tone=hash2(ix,iy,seed+220);
      const dx=Math.min(x,1-x)*sx,dy=Math.min(y,1-y)*sy;
      const aa=.48*Math.max(cols,rows)/W;
      const d=Math.min(dx,dy),gap=g.gap*.0025;
      const lip=.007+.056*bevel;
      t+=.56*(tone-.25);
      h+=(tone-.5)*.044*smoothstep(gap,gap+lip+aa,d);
      if(P==="welded"){
        const along=dx<dy?py:px;
        const r=d/(.018+gap+aa);
        const bead=1-smoothstep(.38,1,r);
        const scallop=Math.cos(tau*(along*Math.round(14+spacing*30)+r*r*.42));
        h+=bead*(.16+.024*scallop)*profile;
        shade+=bead*(24*scallop+13);
        seam=smoothstep(.64,1,r)*(1-smoothstep(1,1.4,r))*.63;
        edge=bead;
        finish+=bead*.11;
        t+=(1-smoothstep(1,3.6,r))*.43;
      }else{
        const land=smoothstep(gap-aa,gap+lip+aa,d);
        seam=1-smoothstep(gap-aa,gap+aa+.003,d);
        edge=4*land*(1-land);
        h-=profile*(.26*(1-land)+.12*seam);
        shade+=edge*16;
        if(rivets>0){
          const inset=gap+lip+.071,rad=.016+.04*rivets;
          const count=1+Math.round(spacing*4);
          const dist=(s,span)=>{
            const step=(span-2*inset)/count;
            return s-inset-clamp(Math.round((s-inset)/step),0,count)*step;
          };
          const horizontal=Math.abs(dy-inset)<Math.abs(dx-inset);
          const X=horizontal?dist(x*sx,sx):dx-inset,Y=horizontal?dy-inset:dist(y*sy,sy);
          const r=Math.hypot(X,Y)/rad;
          if(r<1.65){
            const soft=Math.min(.54,aa/rad+.06);
            const disc=R=>1-smoothstep(R-soft,R+soft,r);
            const washer=disc(1.21), ring=disc(1.46)-washer;
            const hex=Math.max(Math.abs(X),Math.abs(X)*.5+Math.abs(Y)*.866)/rad;
            const head=P==="bolted"?1-smoothstep(.73-soft,.73+soft,hex):disc(.83);
            const socket=P==="bolted"?1-smoothstep(.3-soft*.58,.3+soft*.58,hex):0;
            hardware=washer;
            h+=.041*washer+.16*head*(P==="bolted"?1:Math.sqrt(Math.max(0,1-r*r)))-.07*socket;
            shade+=washer*15-ring*39-head*9-socket*65+(disc(1.08)-disc(.88))*-24;
            edge=Math.max(edge,head);
          }
        }
      }
    }else if(form){
      const x=Math.abs(frac(u*cols*(P==="ribbed"?1:3))-.5)*2;
      const w=.05+spacing*.45,b=.045+bevel*.23;
      const rib=P==="corrugated"?Math.pow(.5+.5*Math.cos(Math.PI*x),.75+spacing*1.8):
        1-smoothstep(w,w+b,x);
      const fold=P==="ribbed"?smoothstep(w*.54,w*.86,x)*(1-smoothstep(w,w+b,x)):0;
      h+=(rib-.32-fold*.21)*profile*.69;
      edge=4*rib*(1-rib);
      shade+=rib*9-fold*20;
      t+=.16*(1-rib);
    }else if(tread){
      const nx=Math.max(4,2*Math.round(cols*1.5)),ny=Math.max(4,2*Math.round(rows*1.5));
      const x=frac(u*nx)-.5,y=frac(v*ny)-.5;
      const sign=mod(Math.floor(u*nx)+Math.floor(v*ny),2)?1:-1;
      const len=Math.abs(x+y*sign)*.7071,cross=Math.abs(x-y*sign)*.7071;
      const bars=P==="fiveBar";
      const offset=bars?Math.abs(cross-Math.min(2,Math.round(cross/.115))*.115):cross;
      const size=bars?.018+.022*spacing:.056+spacing*.082;
      const r=Math.hypot(offset,Math.max(0,len-(bars?.285:.407)+size));
      const raised=1-smoothstep(size*(.93-bevel*.48),size+.45*nx/W,r);
      h+=raised*profile*.53;
      edge=raised;
      shade+=raised*24;
    }else if(P==="perforated"){
      const ny=2*Math.max(1,Math.round(rows*1.5)),nx=cols*3;
      const x=frac(u*nx+.5*mod(Math.floor(v*ny),2))-.5,y=frac(v*ny)-.5;
      const d=Math.hypot(x,y)-(.095+spacing*.31);
      const feather=Math.max(nx,ny)*.45/W;
      alpha=smoothstep(-feather,feather,d);
      edge=1-smoothstep(0,.025+.056*bevel,d);
      h-=edge*.18*profile;
      shade-=edge*41;
    }else if(zinc || P==="hammered"){
      const X=u*cells+fb*.36,Y=v*cells+(a-.5)*.29;
      let best=9,next=9,face=0;
      for(let j=Math.floor(Y)-1;j<=Math.floor(Y)+1;j++)
        for(let i=Math.floor(X)-1;i<=Math.floor(X)+1;i++){
          const I=mod(i,cells),J=mod(j,cells);
          const dx=X-i-.06-.88*hash2(I,J,seed+5),dy=Y-j-.06-.88*hash2(I,J,seed+6);
          const d=dx*dx+dy*dy;
          if(d<best){next=best;best=d;face=hash2(I,J,seed+7)}
          else next=Math.min(next,d);
        }
      const facet=(face-.5)*smoothstep(0,.08,next-best);
      if(zinc){
        t+=.74*facet+.18;shade+=facet*49;
        finish+=facet*.25;
        h+=facet*.008;
      }else{
        const dish=1-smoothstep(.012,.49,best);
        h-=dish*.24*profile;
        edge=1-dish;
        shade+=facet*15-dish*18;
        finish+=dish*.08;
      }
    }else if(P==="turned" || P==="perlage"){
      // Overlapping circular tool passes. Wrap row parity for odd repeat counts.
      const py=v*rows,j=Math.floor(py);
      const center=row=>frac(u*cols+.5*mod(mod(row,rows),2))-.5;
      let x=frac(u*cols)-.5,y=frac(py)-.5;
      if(P==="perlage"){
        x=center(j);
        const next=center(j+1);
        if(next*next+(y-1)**2<.66**2){x=next;y-=1}
        else if(x*x+y*y>.66**2){x=center(j-1);y+=1}
      }
      const r=Math.hypot(x,y);
      const freq=9+scale*49;
      const grooves=Math.sin(tau*r*freq)*smoothstep(1.8,4,W/(Math.max(cols,rows)*freq));
      const glint=(x*x-y*y)/(.001+r*r);
      const rings=P==="perlage"?glint*glint-.5:glint;
      line=.31*grooves+.46*rings+.26*line;
      finish+=rings*.115;
      if(P==="perlage")h+=(1-smoothstep(.34,.52,r))*.036;
    }else if(P==="mill"){
      const skin=smoothstep(.37,.51,a*.47+m*.32+n*.21+tex*.15);
      t+=skin*.54;finish+=skin*.18;h+=skin*.03;
      edge=4*skin*(1-skin);
    }
    const scratch=smoothstep(.78,.96,mix(scratches(u,v),scratches(v,u),grainDirection))*scuffs;
    const pit=smoothstep(.64,.86,f*.5+a*.32+q*.18);
    const dent=smoothstep(.56,.89,m*.72+a*.28)*dents;
    const rust=corrosion*smoothstep(.69-corrosion*.29,.89-corrosion*.29,
      m*.34+a*.28+n*.23+f*.15+tex*.19+seam*.29+dent*.14);
    const exposed=clamp(edge*polish+scratch+.32*hardware,0,1);
    const paint=coating*(1-exposed);
    const smooth=P==="polished";
    if(!smooth)h-=.074*dent+pit*.013*wear+scratch*.004;
    shade+=line*brush*(smooth?10:65)+tex*grain*33+fb*wear*46+scratch*46+exposed*13-pit*wear*52;
    for(let i=0;i<3;i++){
      const body=mix(base[i],alt[i],clamp(t+fb*.23,0,1));
      const iron=mix(body,190,clamp(coating*exposed+hardware*.31,0,1));
      result.rgb[i]=mix(mix(iron+shade,joint[i],seam),[148,74,36][i]+tex*71+fb*47,rust);
    }
    result.h=.5+h;
    result.alpha=alpha;
    result.metallic=metal*(1-seam*.91)*(1-rust)*(1-paint);
    result.rough=clamp(mix(rough+finish+line*brush*.26+tex*grain*.19+dent*.09-exposed*.19,.84,
      Math.max(rust,seam)),.035,.99);
    result.id=seam>.5?2:hardware>.45?3:rust>.5?10:paint>.5?6:8;
    return result;
  };
}

// Integral wave vectors keep the spectrum periodic even at oblique wind angles.
// Periodic directional wave spectrum. Synthesize the height and the three
// independent entries of the horizontal compression tensor with two packed
// complex inverse FFTs. The spatial fields are reused for every output pixel.
function waveSpectrum(W,k,angle,spread,grain,seed,cycle,river,refraction) {
  const N=W<=128 ? 128 : 256, mask=N-1, tau=Math.PI*2;
  const field=()=>new Float32Array(N*N);
  const elevation=field(),xx=field(),xy=field(),yy=field();
  const slopeX=refraction && field(),slopeY=refraction && field();
  const windX=Math.cos(angle),windY=Math.sin(angle);
  const limit=Math.min(N*.36,W*.48,Math.ceil(k*10+8));
  let power=0;
  // A tapered band of swells plus a broader, shorter wind-driven tail.
  // Both directions in each pair share a phase so the fields are real.
  for(let y=0;y<limit;y++) for(let x=y ? -Math.floor(limit) : 1;x<limit;x++){
    const r=Math.sqrt(x*x+y*y);
    if(r>=limit) continue;
    const d=(x*windX+y*windY)/r,ratio=r/k;
    const width=(river ? .12 : .17)+spread*(river ? .38 : .68);
    const alignment=Math.exp((d*d-1)/(2*width*width));
    const tail=smoothstep(1.1,3.2,ratio);
    const dir=mix(alignment,.38+.62*alignment,tail);
    const amp=Math.exp(-.34/(ratio**4))/(ratio**2)*dir*
      mix(1,grain*.63,tail)*(1-smoothstep(.66,1,r/limit))*
      Math.sqrt(-Math.log(Math.max(1e-7,hash2(x,y,seed+44))));
    const harmonic=Math.max(1,Math.round(1.6*Math.sqrt(ratio)));
    const phase=tau*(hash2(x,y,seed+45)-Math.sign(d)*cycle*harmonic);
    const a=amp*Math.cos(phase),b=amp*Math.sin(phase);
    const weight=1/(k*r),tx=x*x*weight,ty=y*y*weight,txy=x*y*weight;
    const p=y*N+(x&mask),q=(-y&mask)*N+(-x&mask);
    // Pack H + iDxx and Dxy + iDyy before the transform.
    elevation[p]=a-b*tx; elevation[q]=a+b*tx;
    xx[p]=b+a*tx; xx[q]=-b+a*tx;
    xy[p]=a*txy-b*ty; xy[q]=a*txy+b*ty;
    yy[p]=b*txy+a*ty; yy[q]=-b*txy+a*ty;
    if(refraction){
      // Differentiate these same modes for refraction. Suppress short waves
      // that would scatter the projected light into subpixel speckles.
      const low=1-smoothstep(.9,2.3,ratio);
      slopeX[p]=(-b*x-a*y)*low; slopeX[q]=(-b*x+a*y)*low;
      slopeY[p]=(a*x-b*y)*low; slopeY[q]=(-a*x-b*y)*low;
    }
    power+=2*amp*amp;
  }
  const gain=power ? .33/Math.sqrt(power) : 0;
  const reverse=new Uint16Array(N),cos=new Float32Array(N),sin=new Float32Array(N);
  for(let i=0;i<N;i++){
    reverse[i]=(reverse[i>>1]>>1)|((i&1)*(N>>1));
    cos[i]=Math.cos(tau*i/N);sin[i]=Math.sin(tau*i/N);
  }
  function inverse(re,im,stride){
    for(let line=0;line<N;line++){
      const base=stride===1 ? line*N : line;
      for(let j=0;j<N;j++) if(reverse[j]>j){
        const p=base+j*stride,q=base+reverse[j]*stride;
        const a=re[p],b=im[p]; re[p]=re[q];im[p]=im[q];re[q]=a;im[q]=b;
      }
      for(let half=1;half<N;half*=2){
        const step=N/(2*half);
        for(let start=0;start<N;start+=2*half) for(let j=0;j<half;j++){
          const p=base+(start+j)*stride,q=p+half*stride,c=cos[j*step],s=sin[j*step];
          const a=c*re[q]-s*im[q],b=s*re[q]+c*im[q];
          re[q]=re[p]-a;im[q]=im[p]-b;re[p]+=a;im[p]+=b;
        }
      }
    }
  }
  for(const stride of [1,N]){
    inverse(elevation,xx,stride);
    inverse(xy,yy,stride);
    if(refraction) inverse(slopeX,slopeY,stride);
  }
  const bed=refraction && waterLightField(slopeX,slopeY,N,gain,refraction.height,refraction.scale,k,refraction.chop);
  // Cubic interpolation avoids grid seams in derivatives at high resolution.
  const cubic=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)));
  const result={};
  let l,i,j,r,t,top,mid,next,bottom,s;
  function row(f,y){return cubic(f[y+l],f[y+i],f[y+j],f[y+r],t);}
  function sample(f){return gain*cubic(row(f,top),row(f,mid),row(f,next),row(f,bottom),s);}
  function sampleWave(u,v){
    const x=frac(u)*N,y=frac(v)*N;
    i=Math.floor(x);l=(i-1)&mask;j=(i+1)&mask;r=(i+2)&mask;t=x-i;
    const m=Math.floor(y);
    top=((m-1)&mask)*N;mid=m*N;next=((m+1)&mask)*N;bottom=((m+2)&mask)*N;s=y-m;
    result.h=sample(elevation);result.xx=sample(xx);result.xy=sample(xy);result.yy=sample(yy);
    return result;
  }
  return {sampleWave,bed};
}

function makeWaterSampler(g, W, base, deep, white, params) {
  const [frequency, height, distortion, foam, direction, spread, chop, breakup,
    roughness, contrast, light, scale, density, radius, strength] = params.map(x=>x/100);
  const P=g.surfacePattern, seed=g.seed, tau=2*Math.PI;
  const rain=g.waterRain ?? (P==="rain"), caustics=g.waterCaustics ?? (P==="caustics");
  const impactStrength=params[15]==null ? (P==="rain" ? strength : .78) : params[15]/100;
  const river=P==="rapids", ocean=P==="waves", surf=P==="surf", swirl=P==="eddy";
  const k=(ocean?1.6:river?5:3)+frequency*(ocean?6:14);
  const cycle=g.previewCycle || 0;
  const angle=direction*tau/3.6, grain=g.grain/100, variation=g.wear/100;
  const refraction=caustics && height && light ? {height,scale,chop} : null;
  const {sampleWave,bed}=waveSpectrum(W,k,angle,spread,grain,seed,cycle,river,refraction);
  const impacts=rain ? makeRainField(seed,density,radius,W,cycle) : null;
  const crosswind=rain ? periodicField(seed+87,17) : null;
  const waveScale=Math.min(1,(ocean?3.1:river?6:surf?6.5:10)/k);
  const warp=periodicField(seed+73,6), drift=periodicField(seed+77,4);
  // Integer rotations of periodic domains preserve both seams while avoiding
  // aligned rows of foam. Fade out octaves too fine for the output resolution.
  const bubbles=periodicField(seed+89,27), froth=periodicField(seed+90,13);
  const spray=periodicField(seed+91,37), eddies=periodicField(seed+92,9);
  const fine=1-smoothstep(.25,.55,185/W), middle=1-smoothstep(.25,.55,85/W);
  const flowX=Math.cos(angle)*.016,flowY=Math.sin(angle)*.016;
  const driftPhase=Math.sin(tau*cycle), driftCross=Math.cos(tau*cycle)-1;
  const color=[0,0,0], result={rgb:color,h:0,rough:0,id:1};
  return (u,v,n,m)=>{
    let dx=warp(u,v)-.5, dy=drift(u,v)-.5;
    if(swirl){
      const x=frac(u)-.5,y=frac(v)-.5;
      const turn=strength*5*(1-smoothstep(0,.49,Math.hypot(x,y)));
      const c=Math.cos(turn),s=Math.sin(turn);
      u=.5+x*c-y*s; v=.5+x*s+y*c;
    }
    const U=u+distortion*dx*.046,V=v+distortion*dy*.046;
    const {h:swell,xx,xy,yy}=sampleWave(U,V);
    let crest=swell+chop*(swell*swell-.14)*.68;
    let relief=(swell+(crest-swell)*.62)*waveScale;
    let focus=0, breaker=0;
    // Keep the sheltered rain layout quiet. Adding drops to another layout
    // must not attenuate its underlying swell, current or breaking waves.
    if(P==="rain"){
      relief*=.32;
      crest*=.24+.25*(rain ? density : 0);
    }
    let rainLight=0;
    if(impacts && impactStrength){
      const wind=crosswind(u,v)-.5;
      const ripple=.22*(xx+yy-swell);
      const impact=impacts(u+distortion*(dx*.047+wind*.012+swell*.009),
                           v+distortion*(dy*.048+wind*.007-ripple*.011),wind+swell+ripple);
      relief+=impact.height*impactStrength*1.32;
      rainLight=impactStrength*height*(impact.light*1.74+impact.height*.36);
    }
    if(bed){
      const gain=bed(U,V)-1;
      focus=light*(gain>0 ? gain/(gain+2.1) : gain*.15);
    }
    if(surf || river){
      // Break where overlapping swells steepen over shallows. Use the
      // existing wave phases so foam and displacement follow the same crests.
      const shoal=smoothstep(-.34,.34,dx*.52+dy*.63+(n-.5)*.46);
      const lift=mix(swell-.24*(xx+yy),swell,river?.78:.38);
      const energy=lift*(.54+.64*shoal)+.24*(m-.5);
      breaker=strength*smoothstep(.03,.69,energy)*(.46+.54*shoal);
      const surge=strength*lift*(shoal-.25)*(river?.31:.68);
      crest+=surge;
      relief+=surge*waveScale;
    }
    // Largest compressive strain (1 - minimum eigenvalue of the horizontal
    // Jacobian). Crossing waves can concentrate foam away from the highest peak.
    const compression=.5*(xx+yy+Math.sqrt((xx-yy)**2+4*xy*xy));
    const energy=height*(.59+.51*chop);
    const X=U-flowX*(swell+driftPhase)+flowY*driftCross;
    const Y=V-flowY*(swell+driftPhase)-flowX*driftCross;
    const eddy=eddies(2*X+Y,2*Y-X)-.5;
    const x=X+.026*eddy, y=Y+.021*(m-.5)-.013*eddy;
    const lace=froth(2*x-y,2*y+x)-.5;
    const flecks=middle ? middle*(bubbles(3*x+y,3*y-x)-.5) : 0;
    const mist=fine ? fine*(spray(4*x-3*y,4*y+3*x)-.5) : 0;
    const bits=.5+flecks*.55+mist*.45;
    const turbulence=.38*eddy+.39*lace+.31*flecks+.25*mist;
    const breaking=energy*(.56*compression+.18*crest)+breaker*.57;
    const field=breaking+breakup*turbulence;
    const cut=(P==="foam"?.46:.69)-foam*.68;
    const cap=smoothstep(cut-.18,cut+.2,field)*Math.min(1,foam*5);
    const foamMask=cap*(1-breakup*.74*smoothstep(-.12,.43,flecks*.55+mist*.45-lace*.32));
    const tone=(P==="rain" ? crest : crest*.76+(xx+yy)*.095)+rainLight;
    const depth=clamp(.54-contrast*(tone*.72+breaker*.24)+variation*((n-.5)*.66+(m-.5)*.31+eddy*.22),0,1);
    const shine=focus*.89+foamMask*(1-focus*.89);
    for(let i=0;i<3;i++)color[i]=mix(mix(base[i],deep[i],depth),white[i],shine)+foamMask*(bits-.5)*31;
    result.h=clamp(.5+height*(relief*.44+foamMask*(.003+bits*.001)),.02,.98);
    result.rough=mix(roughness,.61+.13*bits,foamMask);
    result.id=foamMask>.5?2:1;
    return result;
  };
}

function advancedPixel(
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
  glassCracks = null,
  glassIndex = 0,
  reflected = 0,
  brokenMargin = 0,
  rugPalette = null,
  panel = null,
) {
  const T = g.type,
    P = g.surfacePattern || "classic",
    seed = g.seed,
    cols = Math.max(1, g.cols),
    rows = Math.max(1, g.rows),
    fx = frac(u * cols),
    fy = frac(v * rows),
    ix = mod(Math.floor(u * cols), cols),
    iy = mod(Math.floor(v * rows), rows),
    cell = hash2(ix, iy, seed + 541),
    dist = (x) => Math.min(frac(x), 1 - frac(x)),
    wave = (x) => 0.5 - 0.5 * Math.cos(x * Math.PI * 2),
    grid = Math.min(dist(u * cols), dist(v * rows)),
    noise = n * 0.42 + m * 0.34 + a * 0.24,
    rough = materials[T].rough;
  let t = 0.24 + fb * 0.35,
    mask = 0,
    shade = tex * 32,
    h = 0.5 + tex * 0.075,
    alpha = 1,
    rgh = rough,
    emission = 0,
    rgb, paneKey = 0, microHeight = 0, ornament = 0;
  const poly = (nx, ny, jitter = 0.025) =>
    patternCell(T, "random", u + wx * jitter, v + wy * jitter, Math.max(2, nx), Math.max(2, ny), seed, 0);
  const fract = (poly) => 1 - smoothstep(0.012, 0.052, poly.ex);
  const ridge = (val, th) => 1 - smoothstep(th * 0.65, th, val);
  const dots = (x, y, r) => 1 - smoothstep(r * 0.78, r, Math.hypot(frac(x) - 0.5, frac(y) - 0.5));
  switch (T) {
    case "fabric": {
      const layout = fabricLayout(P);
      if (layout === "rug") return persianCarpetPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W, rugPalette);
      if (layout !== "weave") return fabricPatternPixel(g, u, v, tex, fb, q, p1, p2, p3, p4, W);
      const freq = 4 * Math.round((12 + cols * 2 + p1 * 28) / 4),
        f2 = 4 * Math.round((12 + rows * 2 + p1 * 28) / 4),
        x = u * freq,
        y = v * f2,
        dx = frac(x),
        dy = frac(y),
        par = mod(Math.floor(x) + Math.floor(y), 2),
        w = 0.22 + p2 * 0.23,
        warp = 1 - smoothstep(w, w + 0.11, Math.abs(dx - 0.5)),
        weft = 1 - smoothstep(w, w + 0.11, Math.abs(dy - 0.5));
      let weave = par ? warp : weft;
      if (P === "twill") weave = mod(Math.floor(x) + Math.floor(y), 4) < 3 ? warp : weft;
      if (P === "burlap") weave = par ? warp * 0.8 : weft * 0.8;
      if (P === "knit")
        weave =
          1 - smoothstep(0.045 + 0.14 * p2, 0.175 + 0.14 * p2, Math.abs(Math.abs(dx - 0.5) - (0.12 + dy * 0.29)));
      // Integrate yarn crossings over the pixel footprint when only a few samples span a thread.
      if (W < Math.max(freq, f2) * 6 && P !== "carpet") {
        let sum = 0;
        for (const i of [-0.25, 0.25])
          for (const j of [-0.25, 0.25]) {
            const sx = x + (i * freq) / W,
              sy = y + (j * f2) / W,
              ax = Math.abs(frac(sx) - 0.5),
              ay = Math.abs(frac(sy) - 0.5);
            const k = Math.floor(sx) + Math.floor(sy),
              over = P === "twill" ? mod(k, 4) < 3 : mod(k, 2);
            sum +=
              P === "knit"
                ? 1 - smoothstep(0.045 + 0.14 * p2, 0.175 + 0.14 * p2, Math.abs(ax - (0.12 + frac(sy) * 0.29)))
                : (P === "burlap" ? 0.8 : 1) * (1 - smoothstep(w, w + 0.11, over ? ax : ay));
          }
        weave = sum * 0.25;
      }
      if (P === "carpet") {
        const tuft = 0.5 + 0.5 * Math.cos(2 * Math.PI * (x + 0.13 * Math.sin(y * Math.PI * 2)));
        const pile = smoothstep(0.33 - 0.17 * p2, 0.83 - 0.17 * p2, q * 0.48 + f * 0.32 + tuft * 0.2);
        weave = mix(0.5, pile, smoothstep(48, 174, W));
        rgh = 0.93 - 0.08 * pile;
      }
      if (P === "upholstery") weave = weave * 0.7 + 0.3 * wave(u * cols + v * rows) * wave(u * cols - v * rows);
      if (P==="knit" || P==="twill" || P==="burlap" || P==="upholstery") {
        // Curved yarn sections catch light along their length. Filter the
        // finer spun strands independently from the over-under pattern.
        const samples=W/Math.max(freq,f2);
        const over=P==="twill"?mod(Math.floor(x)+Math.floor(y),4)<3:par;
        const strand=over?x:y, along=over?y:x;
        const yarn=wave(strand+.038*Math.sin(Math.PI*2*along));
        const twist=wave(along*4+strand*2);
        const slub=P==="burlap"?.24*(q-.5):0;
        const crown=P==="knit"?weave*(.58+.42*wave(y)):Math.sqrt(yarn)*weave;
        weave=mix(weave, .46*weave+.54*crown+slub+.095*(twist-.5)*smoothstep(6,15,samples),
          smoothstep(2,6,samples));
        rgh=.91-.115*weave;
      }
      t = clamp(0.15 + (0.65 - weave) * p4 * 0.85 + fb * 0.33, 0, 1);
      shade += (weave - 0.5) * 55 + (q - 0.5) * p3 * 35;
      ornament = clamp(weave, 0, 1);
      h = 0.35 + weave * 0.28 + tex * 0.045;
      break;
    }
    case "fence": {
      const count = Math.max(2, Math.round(cols * (1.24 - p2 * 0.38))),
        th = 0.013 + p1 * 0.057;
      const aaX = (0.56 * count) / W;
      let wire = 0,
        body = 0,
        light = 0,
        occlusion = 0;
      const cover = (d, r, aa) => smoothstep(-r - aa, -r + aa, d) - smoothstep(r - aa, r + aa, d);
      const round = (d, r) => Math.sqrt(Math.max(0, 1 - (d / r) ** 2));
      if (P === "classic") {
        // Continuous flattened helices, staggered by half a turn. Adjacent
        // wires cross twice around each bend, exchanging which one is nearer.
        const x = u * count,
          y = v * count,
          angle = y * 2 * Math.PI,
          strand = Math.round(x * 2);
        const sine = Math.sin(angle),
          cosine = Math.cos(angle),
          bend = 0.95 + p2 * 0.03,
          span = 0.28 + p2 * 0.03;
        const waveX = (span * Math.asin(bend * cosine)) / Math.asin(bend);
        const slope =
          (-span * 2 * Math.PI * bend * sine) / (Math.asin(bend) * Math.sqrt(1 - (bend * cosine) ** 2));
        const norm = Math.sqrt(1 + slope * slope);
        let frontAlpha = 0,
          frontHeight = -1,
          frontLight = 0,
          backAlpha = 0,
          backHeight = 0,
          backLight = 0;
        for (let i = strand - 1; i <= strand + 1; i++) {
          const sign = i % 2 === 0 ? 1 : -1,
            d = (x - i * 0.5 - waveX * sign) / norm;
          const alpha = cover(d, th, aaX);
          if (alpha < 0.002) continue;
          const cylinder = round(d, th),
            depth = sine * sign,
            side = clamp(d / th, -1, 1);
          const height = 0.43 + depth * 0.17 + cylinder * 0.25,
            lit = cylinder * 46 - side * 17 + depth * 9 - slope * sign * 3;
          if (height > frontHeight) {
            backAlpha = frontAlpha;
            backHeight = frontHeight;
            backLight = frontLight;
            frontAlpha = alpha;
            frontHeight = height;
            frontLight = lit;
          } else {
            backAlpha = alpha;
            backHeight = height;
            backLight = lit;
          }
        }
        wire = frontAlpha + backAlpha * (1 - frontAlpha);
        if (wire > 0) {
          const edge = frontAlpha / wire;
          body = mix(backHeight, frontHeight, edge);
          light = mix(backLight - 25, frontLight, edge) - backAlpha * edge * 5;
          occlusion = frontAlpha * backAlpha;
        }
      } else if (P === "expanded") {
        const x = u * count,
          y = v * count * 4,
          row = Math.floor(y);
        const dx = frac(x + row * 0.5 + 0.5) - 0.5,
          nextX = frac(x + (row + 1) * 0.5 + 0.5) - 0.5,
          dy = y - row;
        // A slit and stretched sheet has a single solid bond at each bridge.
        const here = Math.hypot(dx, 0.022) * 1.97 + Math.hypot(dy, 0.025) * 0.98;
        const next = Math.hypot(nextX, 0.022) * 1.97 + Math.hypot(1 - dy, 0.025) * 0.98,
          diamond = Math.min(here, next);
        const opening = 0.98 - p1 * 0.44,
          bevel = 0.045 + p3 * 0.075,
          aa = aaX * 3.5;
        wire = smoothstep(opening - aa, opening + aa, diamond);
        const rim = smoothstep(opening, opening + bevel, diamond);
        const face = 0.86 + 0.16 * (1 - rim) * clamp((here <= next ? dx : nextX) * 5, -1, 1);
        body = 0.23 + rim * 0.49 + face * 0.14;
        light = (face - 0.84) * 62 + (1 - rim) * 12;
      } else if (P === "mesh" || P === "grate") {
        const grate = P === "grate",
          ny = grate ? Math.max(2, Math.round(rows / 2)) : Math.max(2, rows),
          aaY = (0.56 * ny) / W;
        const dx = frac(u * count + 0.5) - 0.5,
          dy = frac(v * ny + 0.5) - 0.5;
        const widthX = grate ? 0.044 + p1 * 0.16 : th,
          widthY = ((grate ? 0.02 + p1 * 0.1 : th * 0.86) * ny) / count;
        const cross = cover(dy, widthY, aaY),
          bearing = cover(dx, widthX, aaX);
        const vRound = round(dx, widthX),
          hRound = round(dy, widthY);
        const junction = Math.hypot(dx / widthX, dy / widthY);
        const weld = (1 - smoothstep(0.95, 1.6, junction)) * (grate ? 0.6 : 1);
        const crossDepth = grate ? 0.31 + hRound * 0.27 : 0.34 + hRound * 0.26;
        const bearingDepth = grate
          ? 0.48 + 0.35 * smoothstep(0, 0.45, 1 - Math.abs(dx) / widthX)
          : 0.43 + vRound * 0.28;
        wire = bearing + cross * (1 - bearing);
        wire = Math.max(wire, weld * 0.84);
        const front = bearing / Math.max(wire, 1e-6);
        const twist = grate ? Math.cos(u * count * Math.PI * 4) * cross * (1 - bearing) : 0;
        body = mix(crossDepth, bearingDepth, front) + weld * 0.035 + twist * 0.031;
        light = mix(hRound * (grate ? 25 : 38), vRound * (grate ? 22 : 42), front) + twist * 13 - weld * 11;
        occlusion = weld;
      } else {
        const ny = Math.max(2, rows),
          dx = frac(u * count) - 0.5,
          dy = ((frac(v * ny) - 0.5) * count) / ny,
          r = 0.13 + p2 * 0.27,
          d = Math.hypot(dx, dy);
        wire = smoothstep(r - aaX, r + aaX, d);
        const edge = smoothstep(r, r + 0.04 + p3 * 0.065, d);
        body = 0.42 + 0.31 * edge;
        light = (1 - edge) * (dx + dy) * 57;
      }
      if (g.surfaceCutout !== false) alpha = wire;
      else mask = 1 - wire;
      const corrosion = p4 * smoothstep(0.46, 0.79, noise + occlusion * 0.1);
      h = mix(0.15, 0.24 + body * (0.38 + p3 * 0.28), wire);
      shade = tex * 7 + light - 18 - corrosion * 24;
      t = clamp(0.1 + fb * 0.42 + corrosion * 0.68, 0, 1);
      rgh = clamp(rough + corrosion * 0.28 + occlusion * 0.1 + tex * 0.016, 0.16, 0.91);
      break;
    }

    case "bark": {
      if (P === "birch") {
        const lent = horizontal(u, v),
          dash = smoothstep(0.65, 0.82, lent) * smoothstep(0.49, 0.75, m);
        mask = dash * 0.9;
        shade += fb * 30 + tex * 16;
        h = 0.54 - dash * 0.1 + tex * 0.055;
        t = 0.1 + fb * 0.4;
        break;
      }
      if (P === "stripped") {
        const fibers = wave(u * (12 + Math.round(p1 * 34)) + vertical(u, v) * 1.3);
        shade -= fibers * p2 * 30;
        h = 0.5 + fibers * 0.12 + tex * 0.04;
        break;
      }
      if (P === "classic") {
        const frequency = Math.max(4, Math.round(cols * (0.8 + p1 * 0.7))),
          flow = u * frequency + (vertical(u, v) - 0.5) * 2.15 + (m - 0.5) * 0.58 + wy * 0.22,
          groove = 1 - smoothstep(0.028 + p2 * 0.025, 0.12 + p2 * 0.08, dist(flow)),
          secondary = (1 - smoothstep(0.015, 0.08, dist(flow * 2 + 0.4))) * smoothstep(0.44, 0.72, m),
          fiss = smoothstep(0.42, 0.76, vertical(u, v)),
          plate = wave(flow);
        mask = clamp(groove * 0.86 + secondary * 0.32, 0, 1);
        shade += (plate - 0.5) * 57 - groove * 49 + (f - 0.5) * p4 * 34;
        h = 0.26 + plate * 0.4 + fiss * p3 * 0.13 - groove * p2 * 0.14 + tex * 0.055;
        t = clamp(0.16 + fb * 0.5 + fiss * 0.22, 0, 1);
        break;
      }
      const nx = Math.max(3, Math.round(cols * (0.6 + p1))),
        ny = P === "pine" ? Math.max(4, rows * 2) : Math.max(2, Math.round(rows * (0.25 + p3 * 0.55))),
        c = poly(nx, ny, 0.025),
        groove = 1 - smoothstep(0.018, 0.11, c.ex);
      const fibers = vertical(u, v),
        ridgeH = smoothstep(0.08, 0.4, c.ex);
      mask = groove * (0.45 + p2 * 0.4);
      shade += ridgeH * 35 - groove * 48 + (fibers - 0.5) * p4 * 46;
      h = 0.25 + ridgeH * 0.45 - groove * 0.12 + tex * 0.06;
      t = clamp(0.15 + hash2(c.ix, c.row, seed + 502) * 0.55 + fb * 0.35, 0, 1);
      break;
    }
    case "rock": {
      const nx = Math.round(3 + p1 * 8),
        ny = P === "slate" ? nx * 2 : nx,
        c = poly(nx, ny, 0.04),
        cr = fract(c),
        layer = wave(v * Math.round(4 + p4 * 16) + vertical(u, v) * 1.25),
        stone = hash2(c.ix, c.row, seed + 25);
      const mountain = clamp(0.5 + fb * 0.85 + (a - 0.5) * 0.3, 0, 1),
        ridgeLine = 1 - smoothstep(0.015, 0.07, Math.abs(m - 0.49)),
        fault = cr * smoothstep(0.58, 0.84, n);
      t = clamp(0.13 + mountain * 0.46 + fb * 0.3, 0, 1);
      shade += tex * p3 * 69 - fault * p2 * 55 + (mountain - 0.5) * 65 - ridgeLine * p2 * 24;
      h = 0.26 + mountain * 0.47 + tex * p3 * 0.13 - fault * p2 * 0.15;
      if (P === "granite") {
        const chips = smoothstep(0.51, 0.78, aggregate(u, v)),
          speck = smoothstep(0.7, 0.86, q);
        mask = chips * 0.48;
        shade += chips * 26 - speck * 43;
        h = 0.49 + tex * 0.13 + chips * 0.04;
      }
      if (P === "slate" || P === "sandstone") {
        const strata = wave(v * Math.round(3 + p4 * 11) + cloud(u, v) * 0.65 + vertical(u, v) * 0.28),
          weight = P === "slate" ? 1 : 0.6;
        shade += (strata - 0.5) * 75 * weight;
        h = 0.35 + strata * p4 * 0.4 + mountain * 0.16 + tex * 0.04;
      }
      if (P === "limestone") {
        shade -= smoothstep(0.56, 0.84, noise) * p4 * 38;
        h += ridgeLine * 0.06;
      }
      break;
    }
    case "sand": {
      const frequency = Math.round(3 + p1 * 21),
        r = wave(v * frequency + cloud(u, v) * (0.2 + p4 * 0.55)),
        dune = wave(v * Math.max(2, Math.round(frequency / 4)) + m * 0.55),
        amp = P === "smooth" ? 0 : P === "dunes" ? dune : P === "wet" ? r * 0.32 : r,
        gr = (q - 0.5) * (10 + p3 * 18);
      shade += (amp - 0.5) * p2 * 78 + gr + (P === "wet" ? -22 : 0);
      h = 0.42 + (amp - 0.5) * p2 * 0.39 + tex * 0.08;
      t = clamp(0.14 + fb * 0.36 + (P === "wet" ? 0.22 : 0), 0, 1);
      rgh = P === "wet" ? 0.48 : rough;
      break;
    }
    case "snow": {
      const drift =
          P === "drifts"
            ? wave(v * (3 + Math.round(p1 * 7)) + n * 1.8)
            : smoothstep(0.23, 0.78, n * 0.65 + m * 0.35),
        crystal = smoothstep(0.72, 0.91, q),
        packed = P === "packed" ? 0.38 : P === "slush" ? 0.7 : p4 * 0.18;
      t = clamp(0.06 + (1 - drift) * 0.17 + packed * smoothstep(0.34, 0.68, noise) * 0.85, 0, 1);
      shade += (drift - 0.5) * p2 * 45 + crystal * p3 * 20;
      if (P === "slush") {
        mask = smoothstep(0.38, 0.68, noise) * 0.62;
        shade -= mask * 25;
      }
      h = 0.48 + (drift - 0.5) * p2 * 0.43 + tex * 0.06;
      rgh = P === "slush" ? 0.48 : rough;
      break;
    }
    case "ice": {
      const c = poly(Math.round(3 + p1 * 7), Math.round(4 + p1 * 7), 0.018),
        cr = 1 - smoothstep(0.005 + p2 * 0.014, 0.025 + p2 * 0.045, c.ex),
        frost = smoothstep(0.45, 0.8, noise) * p3,
        bubble = dots(u * Math.round(12 + p4 * 12), v * Math.round(12 + p4 * 12), 0.11) * smoothstep(0.3, 0.8, a);
      const crackStrength = P === "clear" ? 0.12 : P === "frosted" ? 0.24 : 1;
      shade += cr * crackStrength * 72 + bubble * p4 * 40 + frost * 37;
      h = 0.51 - cr * crackStrength * 0.09 + frost * 0.07;
      t = clamp(0.19 + fb * 0.36 - frost * 0.18, 0, 1);
      if (P === "frosted") {
        shade += q * 22 + frost * 24;
        rgh = 0.66;
      }
      if (P === "layered") {
        const z = wave(v * 9 + vertical(u, v) * 1.4);
        shade += (z - 0.5) * 40;
        h += z * 0.1;
      }
      break;
    }
    case "moss": {
      const bed = smoothstep(0.45 - p2 * 0.28, 0.67 - p2 * 0.25, m * 0.7 + n * 0.3),
        // Fold two scales of growth around the same irregular habitat.
        x = u + wx * 0.061 + (a - 0.5) * 0.016,
        y = v + wy * 0.061 + (f - 0.5) * 0.006,
        lobes = aggregate(x, y) * 0.8 + cloud(x, y) * 0.2,
        cushion = smoothstep(0.2, 0.78, lobes * 0.7 + a * 0.21 + f * 0.09);
      const cover = P === "carpet" ? Math.max(0.7, bed) : P === "patches" ? bed * 0.8 : bed;
      mask = 1 - cover;
      shade += (cushion - 0.5) * p4 * 52 + (q - 0.5) * p3 * 62;
      h = 0.21 + cover * (0.24 + cushion * p4 * 0.31);
      t = 0.15 + fb * 0.32;
      if (P === "lichen") {
        shade += cushion * 30;
        h = 0.35 + cover * cushion * 0.13;
      }
      break;
    }
    case "lava": {
      const c = poly(Math.round(3 + p1 * 7), Math.round(3 + p1 * 7), 0.04),
        glow =
          1 - smoothstep(0.009 + p2 * 0.035, 0.043 + p2 * 0.065, c.ex + (f - 0.5) * 0.018 + (m - 0.5) * 0.025),
        flow = wave(v * 5 + cloud(u, v) * 2.8),
        hot = P === "flow" ? Math.max(glow, flow * 0.8) : P === "pahoehoe" ? flow * 0.42 : glow;
      mask = 1 - hot;
      t = clamp(0.06 + (1 - hot) * 0.42 + fb * 0.32, 0, 1);
      shade += hot * p4 * 38 + (q - 0.5) * p3 * 35 + (1 - hot) * (n - 0.5) * 42;
      h = 0.31 + (1 - hot) * 0.34 + tex * 0.08;
      if (P === "cooled") {
        mask = 0.85 + glow * 0.1;
        shade -= glow * 16;
      }
      if (P === "pahoehoe") h = 0.35 + flow * 0.35;
      emission = P === "cooled" ? 0 : hot * p4;
      break;
    }
    case "glass": {
      const scale = Math.round(4 + p3 * 15),
        opacity = (g.detail?.[4] ?? 53) / 100,
        finish = P === "classic" ? "frosted" : P;
      const glassGap = (glassCracks?.gaps?.[glassIndex] ?? 0) / 255;
      t = clamp(0.19 + p1 * 0.12 + (m - 0.5) * 0.09, 0, 1);
      shade = reflected;
      h = 0.5;
      const haze = P === "classic" ? mix(0.46, 0.88, p1) : P === "fluted" ? 0.22 : P === "hammered" ? 0.29 : 0.09;
      alpha = clamp(opacity + (1 - opacity) * haze * 0.34, 0.025, 1);
      rgh = 0.055 + p1 * 0.22;
      if (P === "classic") {
        const acid = (q - 0.5) * 0.62 + (f - 0.5) * 0.38;
        microHeight = acid * (0.018 + p1 * 0.021);
        shade = reflected * 0.56 + acid * (11 + 17 * p1);
        rgh = 0.33 + p1 * 0.42;
      } else if (glassCracks) {
        const crack = glassCracks.lines[glassIndex] / 255,
          edge = glassCracks.edges[glassIndex] / 127,
          facet = glassCracks.facets[glassIndex];
        const core = (glassCracks.core?.[glassIndex] ?? 0) / 255,
          tempered = P === "tempered";
        const rim = P === "broken" && g.surfaceCutout ? smoothstep(0.22, 0.46, brokenMargin) * (1 - glassGap) : 0;
        microHeight =
          (facet * (1 - crack * 0.28) -
            crack * (tempered ? 0.008 : P === "broken" ? 0.0055 : 0.005) +
            edge * (tempered ? 0.007 : 0.0034) -
            core * 0.013) *
            (1 - glassGap) -
          rim * 0.008;
        shade =
          (reflected * (1 - core * 0.38) +
            crack * (tempered ? 32 : P === "broken" ? 9 : 49) +
            edge * (tempered ? 34 : P === "cracked" ? 54 : 23) +
            core * 86) *
            (1 - glassGap) -
          glassGap * 95;
        alpha = mix(alpha, 0.93, Math.max(crack * (tempered ? 0.73 : P === "broken" ? 0.38 : 0.76), core * 0.74));
        rgh = mix(rgh * 0.83, 0.46, Math.max(crack * (tempered ? 0.63 : P === "broken" ? 0.17 : 0.51), core));
        rgh = mix(rgh, 0.22, rim * 0.62);
      } else if (panel) {
        const piece = glassPanelPixel(panel, u, v, W);
        mask = piece.lead;
        paneKey = piece.paneKey;
        const cloud = (m - 0.5) * 0.68 + (f - 0.5) * 0.32;
        const warmth = (panel.warmth - 0.5) * piece.light;
        const neutral = luma(...piece.color);
        const tint = 1 + piece.variation * 0.15 + panel.mottle * cloud * 0.95 + piece.light * 0.21;
        rgb = piece.color.map(
          (value, k) => mix(neutral, value, panel.strength) * tint * (1 + (1 - k) * warmth * 0.65),
        );
        emission = piece.light;
        h += mask * 0.07;
        microHeight = glazingRelief(finish, u, v, f, q) * (1 - mask);
        alpha = mix(alpha, 1, mask);
        rgh = mix(0.09 + 0.4 * p1, 0.53, mask);
      } else if (P === "stained" || P === "wire") {
        const dx = (u + v) * scale,
          dy = (u - v) * scale,
          trace = Math.min(dist(dx), dist(dy));
        const aa = Math.min(0.12, (0.7 * scale) / W),
          width = P === "stained" ? 0.064 : 0.035;
        mask = 1 - smoothstep(Math.max(0, width - aa), width + aa, trace);
        if (P === "stained") {
          t = mix(0.17, 0.9, hash2(mod(Math.floor(dx), scale), mod(Math.floor(dy), scale), seed + 15));
          paneKey = Math.floor(t * 0xffffff);
          h += mask * 0.07;
          microHeight = glazingRelief(finish, u, v, f, q) * 0.7 * (1 - mask);
          alpha = mix(alpha, 1, mask);
          rgh = mix(0.09 + 0.4 * p1, 0.53, mask);
        } else {
          alpha = mix(alpha, 0.95, mask * 0.82);
          rgh = 0.12 + p1 * 0.12;
        }
      } else if (P === "fluted") {
        const profile = wave(u * scale),
          rim = smoothstep(0.72, 0.98, profile);
        h = 0.48 + profile * (0.052 + p1 * 0.059);
        shade += (profile - 0.5) * 5;
        alpha = mix(alpha, 0.78, rim * 0.37);
        rgh = 0.1 + p1 * 0.15;
      } else if (P === "hammered") {
        const ripple = mid(u + wx * 0.013, v + wy * 0.013) - 0.5,
          dent = smoothstep(0.12, 0.91, ripple + 0.5) - 0.5;
        h += dent * (0.058 + p1 * 0.061);
        shade += dent * 7;
        alpha = mix(alpha, 0.83, Math.abs(ripple) * 0.52);
        rgh = 0.11 + p1 * 0.2;
      } else if (P === "block") {
        const cells = Math.max(2, Math.round(2 + p3 * 6)),
          x = dist(u * cells),
          y = dist(v * cells);
        const inset = Math.min(x, y),
          aa = Math.min(0.08, (cells / W) * 0.62);
        mask = 1 - smoothstep(0.033 - aa, 0.033 + aa, inset);
        const shoulder = smoothstep(0.04, 0.17, inset),
          center = smoothstep(0.05, 0.49, x) * smoothstep(0.05, 0.49, y);
        h = mix(0.46 + shoulder * 0.083 + center * 0.041, 0.37, mask);
        shade += (1 - shoulder) * (1 - mask) * 8;
        alpha = mix(alpha + (1 - alpha) * (1 - shoulder) * 0.34, 1, mask);
        rgh = mix(0.11 + p1 * 0.16, 0.74, mask);
      } else if (P === "clear" || P === "tinted") {
        microHeight =
          (Math.sin(u * Math.PI * 2) * Math.sin(v * Math.PI * 2) + Math.sin((u + v) * Math.PI * 2) * 0.28) *
          (0.0015 + p1 * 0.004);
      }
      const grime = (g.detail?.[11] ?? 0) / 100,
        runoff = (g.detail?.[12] ?? 0) / 100,
        buildup = (g.detail?.[13] ?? 0) / 100;
      if (grime || runoff || buildup) {
        const patches = smoothstep(0.32, 0.83, m * 0.51 + a * 0.33 + f * 0.16);
        const tiled = P !== "broken" && P !== "cracked",
          drip = vertical(u + wx * 0.007, v * (tiled ? 1 : 0.64) + 0.13),
          gravity = tiled ? 0.65 - 0.26 * Math.sin(2 * Math.PI * v) : mix(0.39, 0.91, v),
          trail = smoothstep(0.53, 0.8, drip) * smoothstep(0.25, 0.74, n * 0.46 + horizontal(u, v) * 0.54);
        const perimeter = 1 - smoothstep(0.006, P === "broken" ? 0.034 : 0.068, Math.min(u, 1 - u, v, 1 - v));
        const deposit =
          clamp(
            grime * (patches * 0.67 + q * 0.19) +
              runoff * trail * 0.72 +
              buildup *
                Math.max(perimeter * gravity, smoothstep(0.01, 0.45, brokenMargin)) *
                (0.24 + patches * 0.76),
            0,
            0.94,
          ) *
          (1 - glassGap);
        shade = shade * (1 - deposit * 0.66) + deposit * (f - 0.58) * 21;
        mask = mix(mask, 0.77, deposit);
        alpha = mix(alpha, 0.96, deposit * 0.78);
        rgh = mix(rgh, 0.83, deposit * 0.87);
        microHeight += deposit * (0.00035 + q * 0.00055);
      }
      alpha = g.surfaceCutout ? alpha * (1 - glassGap) : 1;
      break;
    }
    case "cane": {
      // A repeat contains a complete over-under cycle, even with odd counts.
      const open = P === "classic", cycle = P === "twill" ? 3 : 2,
        X = u*cols*cycle, Y = v*rows*cycle, x = Math.round(X), y = Math.round(Y),
        width = open ? 0.065+p1*0.135 : 0.23+0.26*p1,
        aa = Math.min(width, Math.max(cols,rows)*cycle*0.45/W),
        phase = mod(x-y,cycle), top = phase === 0;
      let cover = 0, level = -1;
      function reed(offset, along, strand, family, lift, half) {
        const d = Math.abs(offset), visible = 1-smoothstep(half-aa,half+aa,d);
        if (!visible) return;
        cover = Math.max(cover,visible);
        const s = offset/half, crown = Math.sqrt(Math.max(0,1-s*s)),
          raise = lift + (0.04+0.11*p2)*crown;
        if (raise < level) return;
        level = raise;
        const tint = hash2(strand,family,seed+73),
          fibers = wave(s*3.5+0.16*wave(along)+tint)*0.6+wave(s*7+tint)*0.4;
        t = 0.19+(tint-0.3)*p4*0.94+fb*0.12;
        shade = (crown-0.78)*68 - s*9 + (fibers-0.5)*p3*42 + (lift-0.4)*90 + tex*14;
        microHeight = (fibers-0.5)*0.027*p3;
        rgh = 0.41+0.18*tint+(1-crown)*0.19;
      }
      if (open) {
        // Paired rails anchor two diagonal binding strips.
        const A = (X+Y)*0.5, B = (X-Y)*0.5,
          px = mod(X,2)-1, py = mod(Y,2)-1,
          lift = 0.08*Math.cos(Math.PI*X);
        reed((A-Math.floor(A)-0.5)*1.414,B,0,2,0.455+lift,width*0.86);
        reed((B-Math.floor(B)-0.5)*1.414,A,0,3,0.455-lift,width*0.86);
        for (const side of [-1,1]) {
          reed(px-side*0.31,Y,mod(x,cycle*cols),0,0.37+0.12*side*Math.sin(Math.PI*Y),width*0.83);
          reed(py-side*0.31,X,mod(y,cycle*rows),1,0.37-0.12*side*Math.sin(Math.PI*X),width*0.83);
        }
      } else {
        const dx = X-x, dy = Y-y, rise = 0.15*(top?1:-1);
        reed(dx,Y,mod(x,cycle*cols),0,0.34+rise*Math.cos(dy*Math.PI),width);
        reed(dy,X,mod(y,cycle*rows),1,0.34-rise*Math.cos(dx*Math.PI),width);
      }
      h = level<0 ? 0.15 : mix(0.15,level,cover);
      if (g.surfaceCutout) alpha = cover;
      else mask = 1-cover;
      break;
    }
    case "upholstery": {
      const diamond=P==="classic", channel=P==="channel",
        X=u*cols, Y=v*rows, A=diamond?X+Y:X, B=diamond?Y-X:Y,
        dx=A-Math.round(A), dy=B-Math.round(B),
        ax=Math.abs(dx), ay=Math.abs(dy), seam=0.009+p2*0.049,
        radius=Math.hypot(dx,dy), angle=Math.atan2(dy,dx),
        fold=Math.cos(12*angle+0.9*Math.sin(5*angle)+radius*7),
        gathers=p3*Math.exp(-radius*10)*fold,
        aPad=Math.sin(ax*Math.PI), bPad=Math.sin(ay*Math.PI),
        bulge=Math.pow(aPad*(channel?0.88+0.12*bPad:bPad),0.44),
        edge=channel?ax:Math.min(ax,ay),
        crease=ridge(edge,seam), pull=Math.exp(-radius*13)*p3,
        buttonR=p4*0.108, button=p4?ridge(radius,buttonR):0,
        rim=p4?ridge(Math.abs(radius-buttonR),0.012):0,
        stitchStrength=(g.detail?.[4]??64)/100,
        stitch=stitchStrength*ridge(Math.abs(edge-seam*1.3),0.009)*
          smoothstep(0.24,0.57,wave((channel||ax<ay?B:A)*13))*(1-button);
      t = 0.15+0.52*(1-bulge)+0.23*pull+fb*0.13;
      shade = 21*bulge-33*crease-56*pull-27*rim+gathers*60+tex*25;
      h = 0.32+bulge*(0.11+0.51*p1)-crease*0.06-pull*0.17+gathers*0.088;
      if (button) h=mix(h,0.34+0.084*Math.sqrt(Math.max(0,1-(radius/buttonR)**2)),button);
      microHeight=tex*0.004+stitch*0.009;
      mask=Math.max(stitch,button*(0.97-0.28*rim));
      ornament=button;
      rgh=0.51+0.17*(1-bulge)+0.055*noise;
      break;
    }
    case "leather": {
      if (["chester","diamond","doubleDiamond","ventilated","chevron"].includes(P)) {
        const tuft=P==="chester", chevron=P==="chevron", double=P==="doubleDiamond",
          pad=(g.detail?.[4]??70)/100, seam=0.009+0.047*(g.detail?.[5]??37)/100,
          buttonR=tuft?(g.detail?.[6]??56)*0.00125:0, polish=(g.detail?.[7]??52)/100,
          X=u*cols, Y=v*rows, A=chevron?Y+dist(X)*1.16:X+Y, B=chevron?X:Y-X,
          dx=A-Math.round(A), dy=B-Math.round(B), ax=Math.abs(dx), ay=Math.abs(dy),
          edge=chevron?ax:Math.min(ax,ay), radius=Math.hypot(dx,dy),
          aa=Math.min(0.024,0.45*Math.hypot(cols,rows)/W),
          // Thin folds fan out from the anchor and die away into the cushion.
          theta=Math.atan2(dy,dx), phase=Math.sin(theta*5+noise*2+radius*8),
          tuck=tuft?Math.exp(-radius*7.2)*p3:0,
          pleat=tuck*(0.5+0.5*Math.cos(theta*13+phase*2.6))**3,
          trough=1-smoothstep(0,seam+aa,edge),
          lift=Math.pow(Math.sin(ax*Math.PI)*(chevron?1:Math.sin(ay*Math.PI)),tuft?0.34:0.53),
          crease=Math.sin((chevron?B:ax<ay?B:A)*Math.PI*26+fb*8)*p3*Math.exp(-edge*16),
          // Dash spacing is integral per lattice edge. Stitch pairs flank the central groove.
          offset=double?seam+0.032:tuft?seam+0.008:0,
          thread=(d,along)=> {
            const lateral=Math.abs(d-offset), alongDash=dist(13*along)/13;
            return (1-smoothstep(0.005,0.009+aa,lateral))*
              (1-smoothstep(0.019,0.03+aa,alongDash))*Math.min(1,0.012/(aa+0.001));
          },
          stitch=p4*Math.max(thread(ax,B),chevron?0:thread(ay,A)),
          capRadius=Math.hypot((dx-dy)*Math.sqrt(rows/cols),(dx+dy)*Math.sqrt(cols/rows))*Math.SQRT1_2,
          button=buttonR?1-smoothstep(buttonR-aa,buttonR+aa,capRadius):0,
          dome=buttonR?Math.sqrt(Math.max(0,1-(capRadius/buttonR)**2)):0,
          rim=buttonR?ridge(Math.abs(capRadius-buttonR),0.016+aa):0,
          pitch=Math.round(74+p1*129),
          hide=poly(pitch,Math.round(pitch*1.19),0.0035),
          pores=1-smoothstep(0.012,0.115,hide.ex),
          tooth=p2*((pores-0.32)*Math.min(1,W/(pitch*2.5))+tex*0.56),
          holeR=P==="ventilated"?(g.detail?.[8]??64)*0.00033:0,
          bore=holeR?Math.hypot(dist(X*11),dist(Y*11))/11:1,
          perforation=holeR?(1-smoothstep(holeR*0.45,holeR+aa,bore))*smoothstep(seam+0.022,seam+0.07,edge):0;
        t=0.08+(1-lift)*0.49+tuck*0.48+0.07*fb+tooth*0.14;
        shade=lift*13-36*trough-58*pleat-38*rim+crease*14+tex*17-tooth*25-88*perforation;
        h=0.29+(0.13+pad*0.51)*lift-0.052*trough-0.17*tuck-0.065*pleat+crease*0.022;
        h=mix(h,0.30+dome*0.105,button);
        microHeight=(stitch*0.023-tooth*0.01-perforation*0.058)*(tuft?0.32:1);
        mask=Math.max(stitch,button*(0.41+0.59*dome));
        ornament=button;
        rgh=clamp(0.72-0.47*polish+tooth*0.19+0.08*(1-lift)+0.26*perforation+stitch*0.12,0.18,0.96);
        break;
      }
      const size = P === "reptile" ? Math.round(4 + p1 * 9) : Math.round(12 + p1 * 18),
        c = poly(size, size, 0.014),
        grain = smoothstep(0.015, 0.2, c.ex);
      shade += (grain - 0.5) * p2 * 53 - p3 * smoothstep(0.55, 0.82, noise) * 24;
      h = 0.39 + grain * p2 * 0.21 + tex * 0.06;
      t = 0.18 + fb * 0.41;
      if (P === "smooth") {
        h = 0.5 + tex * 0.035;
        shade = tex * 22 - fb * 22;
      }
      if (P === "stitched") {
        const seam = ridge(dist(u * cols), 0.035),
          stitch = ridge(dist(u * cols + 0.1), 0.035) * smoothstep(0.4, 0.69, wave(v * rows * 4));
        mask = stitch * p4;
        shade -= seam * 50;
        h += stitch * 0.1 - seam * 0.07;
      }
      if (P === "reptile") {
        shade += (grain - 0.5) * 45;
        h = 0.26 + grain * 0.46;
      }
      break;
    }
    case "rubber": {
      let tread = 0;
      if (P === "classic") tread = dots(u * cols * 2, v * rows * 2, 0.19 + p2 * 0.18);
      if (P === "tire") {
        const zig = Math.abs(frac(v * rows) * 2 - 1),
          line = dist(u * cols + zig * 0.62);
        tread = smoothstep(0.04 + p2 * 0.07, 0.13 + p2 * 0.13, line) * smoothstep(0.08, 0.19, dist(v * rows));
      }
      if (P === "mat") tread = smoothstep(0.1, 0.2, dist(u * cols * 2));
      h = 0.25 + tread * (0.28 + p1 * 0.42) + tex * 0.06;
      shade += tread * (38 + p1 * 15) + (q - 0.5) * p3 * 30 - p4 * smoothstep(0.5, 0.8, noise) * 17;
      t = 0.1 + fb * 0.35;
      break;
    }
    case "plastic": {
      const line = ridge(grid, 0.024 + p1 * 0.035),
        rib = wave(u * cols * 2),
        scratches = smoothstep(0.83, 0.98, vertical(u, v)) * p3;
      h = 0.53 + (m - 0.5) * 0.002 + (f - 0.5) * p2 * 0.0006;
      shade = (q - 0.5) * p2 * 10 + fb * p4 * 15;
      if (P === "classic") {
        mask = line * 0.55;
        h -= line * 0.15;
      }
      if (P === "ribbed") {
        shade += (rib - 0.5) * 60;
        h = 0.28 + rib * 0.4;
      }
      if (P === "scratch") shade += scratches * 60;
      if (P === "translucent") {
        t = 0.13 + fb * 0.55;
        rgh = 0.23;
        alpha = g.surfaceCutout ? 0.46 : 1;
      }
      break;
    }
    case "wallpaper": {
      const [ink,trim]=wallpaperInk(P,u*cols,v*rows,p1,.55*Math.max(cols,rows)/W,g.detail);
      const fiber=g.detail[4]/100, sheen=g.detail[5]/100, water=g.detail[6]/100;
      const seam=1-smoothstep(0,.006+.6*cols/W,dist(u*cols+(a-.5)*.002));
      const edge=seam*p4;
      const pulp=(q-.5)*.56+tex*.42+(horizontal(u,v)-.5)*.14;
      const damp=water*smoothstep(.48,.79,n*.41+m*.33+vertical(u,v)*.26+tex*.13);
      const fade=clamp(1-p3*(.43+.57*smoothstep(.22,.74,noise+tex*.25)),0,1);
      // The light wash behind Deco ribs and dahlia petals is paper tint.
      const wash = P === "fan" ? 0.24 : P === "dahlia" ? 0.08 : 0;
      ornament = clamp((ink - wash) / (1 - wash), 0, 1) * fade;
      t=ink*fade;
      mask=trim*fade;
      // Ink wash and age stains change pigment, not the paper's profile.
      const print=Math.max(ornament,mask);
      shade=pulp*fiber*19-edge*25-damp*26+fb*7;
      h=.49+print*p2*p2*.14-edge*.074;
      rgh=.88-print*sheen*sheen*.51+fiber*pulp*.028-damp*.024;
      break;
    }
    case "paper": {
      const fibers = vertical(u, v) * 0.6 + horizontal(u, v) * 0.4,
        crease = 1 - smoothstep(0.008, 0.029, Math.abs(mid(u + wx * 0.025, v + wy * 0.025) - 0.5));
      shade += (fibers - 0.5) * p2 * 60 + tex * p1 * 35 - crease * p3 * 24;
      h = 0.48 + tex * 0.05 - crease * p3 * 0.045;
      t = clamp(0.1 + fb * 0.38 + smoothstep(0.43, 0.78, n) * p4 * 0.35, 0, 1);
      if (P === "parchment") {
        shade += (n - 0.5) * 54 - smoothstep(0.65, 0.85, m) * 27;
        h = 0.5 + tex * 0.025;
      }
      if (P === "corrugated") {
        const z = wave(u * cols * 4);
        shade += (z - 0.5) * 51;
        h = 0.29 + z * 0.4;
      }
      if (P === "wallpaper") {
        const petals = wave(u * cols + v * rows) * wave(u * cols - v * rows);
        mask = smoothstep(0.48, 0.65, petals) * 0.8;
        h += mask * 0.025;
      }
      if (P === "torn") {
        const peel = smoothstep(0.45, 0.59, noise);
        mask = peel * 0.85;
        h -= peel * 0.18;
      }
      break;
    }
    case "marble": {
      const scale = Math.round(2 + p1 * 7),
        phase = (u + v) * scale + cloud(u, v) * p3 * 3 + mid(u, v) * p3 * 0.65,
        vein = 1 - smoothstep(0.015 + p2 * 0.025, 0.055 + p2 * 0.11, dist(phase)),
        fineVein = 1 - smoothstep(0.007, 0.035, dist(phase * 2 + 0.15));
      mask = Math.max(vein * 0.92, fineVein * 0.27);
      t = clamp(0.1 + fb * 0.55, 0, 1);
      shade += (q - 0.5) * p4 * 16;
      h = 0.51 + fb * 0.004;
      if (P === "onyx") {
        const z = wave(v * scale + cloud(u, v) * 1.8);
        t = z;
        mask = mix(fineVein, vein, p2) * 0.33;
      }
      if (P === "terrazzo") {
        const c = poly(Math.round(12 + p1 * 12), Math.round(12 + p1 * 12), 0.003 + p3 * 0.022);
        mask = smoothstep(0.022 + p2 * 0.08, 0.082 + p2 * 0.08, c.ex) * (0.38 + hash2(c.ix, c.row, seed) * 0.58);
        h = 0.5 + mask * 0.025;
      }
      break;
    }
    case "organic": {
      const size = Math.round(6 + p1 * 16),
        c = poly(size, size, 0.03),
        plate = smoothstep(0.02, 0.28, c.ex),
        pores = smoothstep(0.71, 0.89, q);
      shade -= pores * p3 * 38;
      h = 0.51 - pores * 0.05;
      if (P === "scales" || P === "chitin") {
        mask = (1 - plate) * 0.8;
        shade += plate * p2 * 45;
        h = 0.24 + plate * p2 * 0.62;
      }
      if (P === "bone") {
        shade += (vertical(u, v) - 0.5) * p2 * 55;
        h = 0.47 + tex * 0.07;
      }
      t = clamp(0.12 + fb * p4 * 1.2, 0, 1);
      break;
    }
    case "crystal": {
      const nx = Math.round(4 + p1 * 8),
        c = poly(nx, nx, 0.025),
        ang = Math.atan2(c.fy - 0.5, c.fx - 0.5),
        facet =
          mod(Math.floor((ang + Math.PI) / (Math.PI / (P === "gem" ? 4 : 3))), P === "gem" ? 8 : 6) /
          (P === "gem" ? 7 : 5),
        body = smoothstep(0.01, 0.28, c.ex);
      mask = (1 - body) * 0.65;
      shade += (facet - 0.5) * p2 * 110 + body * 36 + (q - 0.5) * p3 * 35;
      h = 0.23 + body * (0.32 + p2 * 0.34) + facet * 0.1;
      t = clamp(0.12 + hash2(c.ix, c.row, seed + 40) * p4 * 0.68, 0, 1);
      if (P === "geode") {
        const bands = wave(Math.hypot(c.fx - 0.5, c.fy - 0.5) * 8 + noise * 0.4);
        shade += bands * 45;
        mask = Math.max(mask, bands * 0.33);
        h += bands * 0.06;
      }
      if (P === "gem") {
        rgh = 0.13;
        shade += (facet - 0.5) * 40;
      }
      if (P === "quartz") {
        shade += body * 30;
      }
      break;
    }
  }
  return {
    rgb,
    t: clamp(t, 0, 1),
    mask: clamp(mask, 0, 1),
    shade,
    h: clamp(h, 0, 1),
    alpha: clamp(alpha, 0, 1),
    rough: clamp(rgh, 0, 1),
    emission,
    paneKey,
    ornament,
    microHeight,
  };
}

// Measure profiles in units of the shorter bay side. A rectangular bay
// gets longer rails and fixtures, never elliptical downlights or wider seams.
function ceilingBays(g) {
  const { cols, rows, seed } = g,
    sx = Math.max(cols, rows) / cols,
    sy = Math.max(cols, rows) / rows;
  const lamps = g.ceilingLight !== "none",
    ducts = g.ceilingVent !== "none";
  const frequency = g.detail[3] / 100,
    air = g.detail[6] / 100;
  // Spread fixtures across a repeating grid. Use a separate rank for air
  // returns so changing ventilation never moves the lights.
  const bays = Array.from({ length: cols * rows }, (_, i) => {
    const x = i % cols,
      y = Math.floor(i / cols);
    return {
      x,
      y,
      tone: hash2(x, y, seed + 27),
      rank: hash2(x, y, seed + 81),
      vent: hash2(x, y, seed + 233),
      distance: Infinity,
    };
  });
  // Greedily fill the largest remaining gaps, measuring across tile seams.
  function distribute(pool, amount, flag, key) {
    const count = amount > 0 && pool.length ? Math.max(1, Math.round(amount * pool.length)) : 0;
    for (let i = 0; i < count; i++) {
      const next = pool.reduce((a, b) =>
        a.distance > b.distance || (a.distance === b.distance && a[key] > b[key]) ? a : b,
      );
      next[flag] = true;
      for (const bay of pool) {
        const x = Math.abs(next.x - bay.x),
          y = Math.abs(next.y - bay.y);
        bay.distance = Math.min(
          bay.distance,
          (Math.min(x, cols - x) * sx) ** 2 + (Math.min(y, rows - y) * sy) ** 2,
        );
      }
    }
  }
  if (g.ceilingPlan) {
    for (const b of bays) {
      const mark = g.ceilingPlan[b.y * 16 + b.x];
      b.lit = mark === "1" && lamps;
      b.duct = mark === "2" && ducts;
    }
    return bays;
  }
  if (lamps) distribute(bays, frequency, "lit", "rank");
  if (ducts)
    distribute(
      bays.filter((b) => !b.lit),
      air,
      "duct",
      "vent",
    );

  return bays;
}

function makeCeilingSampler(g, W, base, alt, trim, params) {
  const standalone = g.type === "fixture";
  const fixtureFinish = standalone ? base : hexRGB(g.fixtureFinish || "#c6c5bf");
  const { seed, surfacePattern: style } = g,
    cols = standalone ? 1 : g.cols,
    rows = standalone ? 1 : g.rows;
  const [width, depth, pores, , power, temperature, , scale, profileRelief, variation] = detailDefaults(
    "ceiling",
  ).map((value, i) => (params[i] ?? value) / 100);
  const span = Math.max(cols, rows),
    sx = span / cols,
    sy = span / rows;
  const pixel = span / W,
    wear = g.wear / 100,
    grain = g.grain / 100;
  const step = (d, bevel = 0) => {
    const r = Math.max(pixel * 0.55, bevel);
    return smoothstep(-r, r, d);
  };
  const brightness = standalone ? params[2] / 100 : power,
    warmth = standalone ? params[3] / 100 : temperature,
    relief = standalone ? params[5] / 100 : profileRelief;
  const lampColor = [mix(204, 255, warmth), mix(231, 195, warmth), mix(255, 120, warmth)];
  const offset = materialDetails[g.type].length - fixtureDetails.length;
  const opt = {};
  const controls = fixtureDetails.map(([, def, min, max, , , , key], i) => {
    const value = clamp(Math.round(params[offset + i] ?? def), min, max);
    if (key) opt[key] = value;
    return value;
  });
  const [
    count,
    chordWidth,
    sweepAngle,
    pitchAmount,
    tipRound,
    clearancePct,
    rotation,
    guardSpokes,
    rings,
    wireWidth,
    guardAngle,
    hubSize,
    hubBolts,
    rimScrews,
    depthPct,
  ] = controls;
  const detached = opt.fanParts === 1 || opt.fanParts === 2;
  const spokes = detached ? 0 : guardSpokes;
  const rad = Math.PI / 180,
    tau = Math.PI * 2;
  const hubRadius = hubSize / 100,
    tipRadius = 1 - clearancePct / 100;
  const ringSpacing = (0.97 - hubRadius) / Math.max(1, rings);
  const wireRadius = Math.min(0.003 + wireWidth * 0.00012, ringSpacing * 0.33);
  // Nearest fastener in a circular array, measured in the same units as r.
  const boltDistance = (r, angle, n, orbit) => {
    if (!n) return Infinity;
    const delta = ((frac((angle * n) / tau + 0.5) - 0.5) * tau) / n;
    return Math.hypot(r - orbit, 2 * Math.sqrt(r * orbit) * Math.sin(delta / 2));
  };
  // Tile fixtures share their grid seat and preserve the layout's trim.
  const lampKind = g.ceilingLight === "fluorescentTile" ? "fluorescent" : g.ceilingLight;
  const ventKind = g.ceilingVent?.replace(/Tile$/, "");
  const coffer = style === "coffer", slatted = style === "woodslats" || style === "linear";
  const railWidth = coffer ? 0.033 + width * 0.13 + 0.14 :
    style === "openCell" ? 0.025 + width * 0.112 : slatted ? 0.036 : 0.007 + width * 0.05;
  const railLevel = coffer ? 0.72 - depth * 0.54 : slatted ? 0.65 :
    style === "openCell" ? 0.63 : 0.55 + depth * 0.11;
  const bays = standalone ? [{ tone: 0.4, x: 0, y: 0 }] : ceilingBays(g);
  for (const bay of bays) {
    bay.fullTile = !standalone && (bay.lit ? g.ceilingLight : g.ceilingVent)?.endsWith("Tile");
    bay.levels = g.lightLevels?.[bay.y * 16 + bay.x];
    bay.power = (bay.levels?.[0] ?? 100) / 100;
  }
  return (u, v, tex, fb, q, f, vertical) => {
    const ix = Math.floor(u * cols),
      iy = Math.floor(v * rows),
      bay = bays[iy * cols + ix];
    const x = (frac(u * cols) - 0.5) * sx,
      y = (frac(v * rows) - 0.5) * sy;
    const dx = sx / 2 - Math.abs(x),
      dy = sy / 2 - Math.abs(y),
      d = Math.min(dx, dy);
    const dirt = wear * (smoothstep(0.045, 0.27, fb) * 32 + bay.tone * 10);
    let tone = 0.06 + variation * bay.tone * 0.72,
      shade = tex * grain * 59 - dirt,
      h = 0.5,
      rough = 0.82,
      metal = 0,
      edge = 0,
      light = 0,
      lens = 0,
      lensTint = 1;
    if (standalone) {
      h = 0.5;
      shade = 0;
    } else if (style === "woodslats" || style === "linear") {
      const pitch = 2 + Math.round(5 * scale),
        pos = u * cols * pitch,
        slat = Math.floor(pos),
        across = frac(pos),
        side = Math.min(across, 1 - across) / pitch,
        gap = (0.05 + 0.24 * width) / pitch,
        face = step(side - gap, 0.009),
        lip = step(side - gap - 0.012, 0.01),
        timber = style === "woodslats";
      const carrier = 1 - step(dy - 0.036);
      edge = 1 - face;
      h = mix(0.36 - depth * 0.27 + carrier * 0.08, 0.55 + 0.1 * lip, face);
      shade = mix(
        22 * carrier - 13 + tex * 10,
        shade + 17 * (1 - lip) - 12 * (1 - face) + wear * bay.tone * 10,
        face,
      );
      tone = 0.12 + variation * hash2(slat, 1, seed) * 0.78;
      rough = mix(0.9, timber ? 0.54 : 0.34, face);
      if (timber) {
        const flow = vertical(u, v) - 0.5,
          rings = Math.sin(48 * across + flow * 19 + fb * 4);
        shade += face * grain * (flow * 58 + rings * 11 + Math.sin(across * 137 + flow * 34) * 5);
        h += grain * face * rings * 0.006;
      } else {
        metal = face * 0.74;
      }
    } else if (style === "coffer") {
      const rim = 0.033 + width * 0.13,
        t = d - rim;
      // Raised beam, bead, cove and a second fillet around the recessed field.
      const bead = step(t) - step(t - 0.025),
        fillet = step(t - 0.1) - step(t - 0.121),
        inset = step(t - 0.07, 0.041),
        field = step(t - 0.14, 0.015);
      h = 0.72 + bead * 0.06 - depth * (inset * 0.4 + field * 0.14) + fillet * 0.067;
      edge = 0.8 * bead + 0.62 * fillet;
      tone *= 0.2 + 0.8 * field;
      shade +=
        bead * 10 + fillet * 12 - depth * (step(t - 0.024) * 36 - 25 * inset + 22 * (step(t - 0.12) - field));
      const miter = 1 - step(Math.abs(dx - dy) - 0.003);
      const grainAxis = dx < dy ? dx : dy;
      shade += (1 - field) * (Math.sin(grainAxis * 322 + fb * 11) * grain * 12 - 33 * miter);
      h -= miter * (1 - field) * 0.017;
      rough = 0.58;
    } else if (style === "openCell") {
      const bar = 0.025 + width * 0.112,
        face = 1 - step(d - bar),
        bevel = 1 - step(d - bar + 0.014);
      h = mix(0.39 - 0.33 * depth, 0.63 + bevel * 0.038, face);
      edge = 1 - face;
      shade = mix(-depth * 26 * (1 - step(d - bar - 0.13, 0.13)) + tex * 7, shade + 12 * (1 - bevel), face);
      metal = face * 0.75;
      rough = mix(0.89, 0.32, face);
    } else {
      const rail = 0.007 + width * 0.05,
        rim = d - rail;
      const flange = 1 - step(rim),
        groove = step(rim) - step(rim - 0.014),
        bevel = step(rim - 0.016, 0.014),
        shadow = 1 - step(rim - 0.044, 0.048);
      const reveal = style === "classic" ? 0.065 : 0.19;
      const speck = smoothstep(0.63, 0.86, q * 0.7 + f * 0.3) * pores;
      h = 0.52 - depth * reveal - speck * 0.039;
      if (style !== "perforated") shade -= speck * 68;
      if (style === "perforated") {
        const nx = Math.round(sx * (7 + scale * 20)),
          ny = Math.round(sy * (7 + scale * 20));
        const hole = Math.hypot(((frac(u * cols * nx) - 0.5) * sx) / nx, ((frac(v * rows * ny) - 0.5) * sy) / ny);
        const puncture = (1 - step(hole - ((0.11 + pores * 0.23) * sx) / nx)) * step(rim - 0.049);
        edge = puncture;
        h = 0.54 - depth * 0.1 - puncture * 0.086;
        shade -= 24 * puncture;
        rough = 0.36 + puncture * 0.48;
        metal = 0.76 * (1 - puncture);
      }
      shade =
        shade * (1 - flange) -
        shadow * (13 + depth * 27) * (1 - flange) -
        groove * 48 +
        flange * (9 * (1 - step(d - rail * 0.6)) + tex * 5);
      edge = mix(edge, 1, flange);
      h = mix(h, 0.55 + depth * 0.11, flange) - groove * 0.078 - (1 - bevel) * (1 - flange) * 0.043;
      rough = mix(rough, 0.42, flange);
      metal = mix(metal, 0.48, flange);
    }
    const kind = standalone
      ? style === "classic"
        ? "downlight"
        : style
      : bay.lit
        ? lampKind
        : bay.duct
          ? ventKind
          : "none";
    let output = bay.power, fanDetail = 0, contact = 0, thickness = 1;
    let alpha = standalone ? 0 : 1,
      hardware = 0;
    if (kind === "ledTile") {
      // A lay-in diffuser replaces the whole field between the existing
      // rails. Use distances in bay units so rectangular panels fit too.
      const inside = d - railWidth;
      const seat = step(inside - 0.002);
      const diffuser = step(inside - 0.012);
      const edgeLight = step(inside - 0.038, 0.032);
      const prism = opt.prism / 100 * clamp(1 / (pixel * 68) - 0.45, 0, 1) *
        Math.sin(tau * x * 34) * Math.sin(tau * y * 34);
      const level = railLevel;
      hardware = seat;
      tone *= 1 - seat;
      edge = mix(edge, 0.045, seat);
      shade = mix(shade, -27 + diffuser * (39 + prism * 9) - dirt * 0.3, seat);
      h = mix(h, level - 0.016 - diffuser * 0.012 + prism * 0.001, seat);
      metal = mix(metal, 0.55 * (1 - diffuser), seat);
      rough = mix(rough, 0.33 + 0.09 * opt.prism / 100, seat);
      lens = diffuser * (0.79 + 0.18 * edgeLight + prism * 0.035);
    } else if (kind && kind !== "none") {
      // Fit the mounting plate inside the clear opening, leaving beams and tees intact.
      const clearance = bay.fullTile ? railWidth + 0.004 : standalone
        ? 0.028
        : style === "coffer"
          ? 0.19 + width * 0.13
          : style === "openCell"
            ? 0.045 + width * 0.112
            : style === "woodslats" || style === "linear"
              ? 0.055
              : 0.044 + width * 0.05;
      const round = ["downlight", "roundVent", "fan"].includes(kind);
      const size = bay.fullTile ? 1 : 0.18 + 0.82 * (standalone ? params[0] / 100 : (params[bay.lit ? 10 : 11] ?? 80) / 100);
      const halfX = (sx / 2 - clearance) * size,
        halfY = (sy / 2 - clearance) * size;
      const aspect = bay.fullTile ? 1 : 0.24 + 0.0076 * (standalone ? params[1] : bay.lit ? opt.lightAspect : opt.ventAspect);
      const strip = kind === "strip",
        radius = Math.min(halfX, halfY);
      const horizontal = opt.lightAxis === 1 || (!opt.lightAxis && sx > sy);
      const rx = strip && !horizontal ? (radius * opt.barWidth) / 100 : halfX;
      const ry = strip ? (horizontal ? (radius * opt.barWidth) / 100 : halfY) : round ? halfY : halfY * aspect;
      const short = round ? radius : Math.min(rx, ry);
      const scaleAt = Math.max(0.001, short * 2);
      const inset = round ? radius - Math.hypot(x, y) : Math.min(rx - Math.abs(x), ry - Math.abs(y));
      const border =
        (0.025 + 0.078 * ((standalone ? params[4] : bay.lit ? opt.lightTrim : opt.ventTrim) / 100)) * scaleAt;
      const rotorOnly = kind === "fan" && detached;
      const housingOnly = kind === "fan" && opt.fanParts >= 3;
      let cover = step(inset),
        inner = step(inset - border);
      const rim = step(inset - border * 0.27) - step(inset - border * 0.62);
      const mounting =
        style === "coffer"
          ? 0.72 - 0.54 * depth
          : style === "woodslats" || style === "linear" || style === "openCell"
            ? 0.65
            : 0.52;
      const plate = bay.fullTile ? railLevel - 0.008 : standalone ? 0.64 : mounting + 0.044;
      // Round terminals sit on a solid rectangular replacement tile.
      if (round && bay.fullTile && !rotorOnly && !housingOnly) {
        const seat = step(d - clearance);
        hardware = seat;
        edge = mix(edge, 0.085, seat);
        shade = mix(shade, tex * grain * 14 - dirt * 0.4, seat);
        h = mix(h, plate - 0.018, seat);
        metal = mix(metal, 0.36, seat);
        rough = mix(rough, 0.44, seat);
      }
      const center = Math.hypot(x, y) / radius;
      let fanRough = 0, fanMetal = 0, ventFace = 0;
      let recess = 0.13,
        body = 0.82,
        value = -32;
      // All distances below are measured inside the trim. Inset the light
      // sources separately so the frame, sockets and dividers never glow.
      const ax = rx - border,
        ay = ry - border,
        boreSize = short - border;
      const axEdge = ax - Math.abs(x),
        ayEdge = ay - Math.abs(y);
      const alongX = opt.lightAxis === 1 || (!opt.lightAxis && rx > ry);
      const along = alongX ? x : y,
        across = alongX ? y : x;
      const length = alongX ? ax : ay,
        breadth = alongX ? ay : ax;
      const lensEdge = inset - border;
      let glass = 0;
      if (kind === "downlight") {
        const aperture = (boreSize * opt.aperture) / 100;
        const ring = boreSize - aperture;
        const radial = clamp(lensEdge / ring, 0, 1);
        const groove = opt.baffles
          ? Math.sin(radial * tau * opt.baffles) * clamp(ring / (2 * pixel * opt.baffles) - 0.4, 0, 1)
          : 0;
        const depth = opt.cone / 100;
        const lip = step(lensEdge - ring * 0.08) - step(lensEdge - ring * 0.17);
        glass = step(lensEdge - ring);
        lens = glass * (0.79 + 0.21 * step(lensEdge - ring - aperture * 0.08, aperture * 0.1));
        value = (-14 + (26 * y) / radius + 19 * groove - radial * depth * 41 + lip * 38) * (1 - glass);
        body = mix(0.43 + depth * 0.32 - lip * 0.24, 0.2, glass);
        const dome = glass * Math.max(0, 1 - ((boreSize - lensEdge) / aperture) ** 2);
        lensTint = 0.85 + 0.15 * dome;
        value += 31 * dome - 12 * glass;
        recess = 0.035 + radial * depth * 0.19 + (groove * 0.009 - lip * 0.018) * (1 - glass)
          - dome * (0.018 + depth * 0.08);
      } else if (kind === "fluorescent") {
        // One parabolic reflector per tube, with a cylindrical lamp and
        // non-emitting porcelain sockets at both ends.
        const lane = breadth / opt.tubes;
        const position = across / (2 * lane) + opt.tubes / 2;
        const lateral = Math.abs(frac(position) - 0.5) * 2;
        const tubeIndex = clamp(Math.floor(position), 0, opt.tubes - 1);
        output *= (bay.levels?.[tubeIndex + 1] ?? 100) / 100;
        const tubeRadius = Math.min(lane * (0.14 + opt.diameter * 0.0055), length * 0.32);
        const fromEnd = length - Math.abs(along);
        const socket = Math.min(length * 0.32, (0.05 + opt.socket * 0.0024) * boreSize);
        const distance = lateral * lane;
        const tube = step(tubeRadius - distance);
        const normalized = distance / tubeRadius;
        const crown = Math.sqrt(Math.max(0, 1 - normalized ** 2));
        const sleeve = Math.min(boreSize * 0.055, tubeRadius * 0.55, length * 0.09);
        const end = fromEnd - socket;
        const porcelain = step(-end);
        const socketBody = step(tubeRadius * 1.24 - distance) * porcelain;
        const collar = step(tubeRadius * 1.07 - distance) * (step(end) - step(end - sleeve));
        const active = tube * step(end - sleeve);
        const reflector = 1 - lateral * lateral,
          depth = opt.reflector / 100;
        const dividerDist = lane * (1 - lateral);
        const dividerWidth = Math.min(0.014 * boreSize, lane * 0.08);
        const divider = step(dividerWidth - dividerDist);
        const endShadow = 1 - step(end, socket);
        // Keep the cylinder tangent to the socket and below the front grille.
        // Its radius is a distance in the same tile coordinates as the bore.
        const rise = clamp(tubeRadius * (standalone ? 8 : 14), 0.055, 0.23);
        const axisDepth = 0.062 + rise;
        const back = 0.095 + depth * 0.065 + reflector * (rise + depth * 0.18);
        const bayTone = 0.16 + depth * (0.4 * reflector + 0.16 * endShadow);
        const occluded = 1 - smoothstep(tubeRadius, tubeRadius * 1.7, distance);
        value = 19 - reflector * 41 - endShadow * 31 - occluded * 29;
        body = bayTone;
        recess = back;
        // Opal glass retains a lighter crown even when the electrodes are off.
        const shoulder = smoothstep(0, sleeve * 0.55, end - sleeve);
        value = mix(value, -78 + 98 * crown - 16 * (1 - shoulder), tube);
        body = mix(body, 0.1, tube);
        recess = mix(recess, axisDepth - rise * crown * (0.94 + 0.06 * shoulder), tube);
        const crimp = step(0.095 * sleeve - Math.abs(end - 0.72 * sleeve));
        const cap = Math.sqrt(Math.max(0, 1 - (normalized / 1.07) ** 2));
        value = mix(value, -76 + 113 * cap - 38 * crimp, collar);
        body = mix(body, 0.43, collar);
        recess = mix(recess, axisDepth - (rise + 0.009) * cap + 0.012 * crimp, collar);
        const holder = Math.sqrt(Math.max(0, 1 - (normalized / 1.24) ** 2));
        const bevel = smoothstep(0, Math.min(socket * 0.32, tubeRadius * 0.4), -end);
        value = mix(value, -67 + 86 * holder - 25 * (1 - bevel), socketBody);
        body = mix(body, 0.12, socketBody);
        recess = mix(recess, axisDepth - (rise + 0.017) * holder + 0.021 * (1 - bevel), socketBody);
        const spacing = (2 * length) / (opt.bars + 1);
        const ribDist = Math.abs(
          along + length - spacing * clamp(Math.round((along + length) / spacing), 1, opt.bars),
        );
        const ribWidth = Math.min(spacing * 0.12, boreSize * 0.022);
        const crossbar = opt.bars ? step(ribWidth - ribDist) : 0;
        const rib = Math.min(dividerDist / dividerWidth, opt.bars ? ribDist / ribWidth : 1);
        const ridge = Math.sqrt(Math.max(0, 1 - rib * rib));
        const grille = Math.max(divider, crossbar);
        const frost = opt.frost / 100;
        body = mix(mix(body, 0.18, frost), 0.26, grille);
        // A failed lamp keeps its curved glass and darkened electrode ends.
        const aging = (1 - output) * (1 - frost);
        value -= aging * active * (12 + 60 * (1 - step(fromEnd - socket - boreSize * 0.12, boreSize * 0.09)));
        const contactShade = 1 - smoothstep(1, 2.1, rib);
        value = mix(value * (1 - frost) - 23 * contactShade, -54 + 80 * ridge, grille);
        recess = mix(mix(recess, 0.038, frost), 0.034 - 0.032 * ridge, grille);
        lensTint = mix(0.56 + 0.44 * crown, 1, frost);
        glass = inner * mix(active, 1, frost) * (1 - grille);
        lens =
          inner *
          mix(
            active * (0.47 + crown * 0.49) * (1 - 0.36 * endShadow),
            0.64 + 0.26 * reflector - 0.13 * endShadow,
            frost,
          ) *
          (1 - grille);
      } else if (kind === "led" || strip) {
        const cap = strip ? length * (0.025 + opt.caps * 0.0026) : 0;
        const ex = ax - (strip && alongX ? cap : 0),
          ey = ay - (strip && !alongX ? cap : 0);
        const nx = strip ? (alongX ? opt.segments : 1) : opt.panelsX;
        const ny = strip ? (alongX ? 1 : opt.segments) : opt.panelsY;
        const w = (2 * ex) / nx,
          hCell = (2 * ey) / ny;
        const px = Math.abs(frac((x + ex) / w) - 0.5),
          py = Math.abs(frac((y + ey) / hCell) - 0.5);
        const dist = Math.min((0.5 - px) * w, (0.5 - py) * hCell, ex - Math.abs(x), ey - Math.abs(y));
        const lip = Math.min(0.07 * Math.min(w, hCell), 0.035 * boreSize);
        glass = step(dist - lip);
        const falloff = Math.min(w, hCell) * 0.11;
        const scatter = 0.87 - 0.23 * (px * px + py * py);
        lens = glass * scatter * (0.59 + 0.41 * step(dist - falloff, falloff));
        value = mix(-27, 14, step(dist)) + tex * 3;
        body = mix(0.38, 0.12, glass);
        recess = 0.013 + glass * 0.05;
        if(strip){
          // A curved diffuser runs across the narrow axis of a light bar.
          const arch = Math.sqrt(Math.max(0, 1 - (across / breadth) ** 2));
          recess -= glass * arch * 0.049;
          value += glass * (arch * 47 - 38);
          lensTint = 0.78 + 0.22 * arch;
        }
      } else if (kind === "fan") {
        // Work inside the bezel, so trim changes cannot clip the rotor or cage.
        const bore = radius - border,
          r = Math.hypot(x, y) / bore;
        const angle = Math.atan2(y, x);
        const aa = (d) => step(d * bore);
        const wireProfile = (distance, width) => {
          const z = Math.min(1, distance / width);
          return Math.sqrt(1 - z * z);
        };

        // Swept paddles have narrow roots, a pitched face and rounded tips.
        const t = clamp((r - hubRadius) / (tipRadius - hubRadius), 0, 1);
        const sweep = sweepAngle * rad * (1.33 * t * t - 0.33 * t);
        const phase = frac(((angle - rotation * rad - sweep) * count) / tau - (g.previewCycle || 0) + 0.5) - 0.5;
        // A fraction of one blade sector keeps even wide blades from overlapping.
        const halfChord = (0.16 + chordWidth * 0.0031) * (0.524 + 0.476 * Math.sin(2.45 * t));
        const chord = phase / halfChord;
        const side = ((halfChord - Math.abs(phase)) * 2 * Math.PI * r) / count;
        const tip = tipRadius - r - 0.00094 * tipRound * chord * chord;
        const bladeMask = aa(Math.min(side, tip) - 0.42 * Math.max(0, 0.0021 * tipRound - side - tip));
        // Detached parts use silhouette coverage once, at composition time.
        const blade = rotorOnly ? 1 : housingOnly ? 0 : bladeMask;
        // A twisted airfoil has a round leading edge and a thinner trailing edge.
        const span = clamp(chord, -1, 1);
        const pitch = span * pitchAmount * 0.02 * (1.25 - 0.55 * t);
        const camber = Math.sqrt(1 - span * span) * (1 - 0.25 * span);
        const lip = 1 - smoothstep(0, 0.018, Math.min(side, tip));
        const faceCurve = camber * (1 - 0.44 * lip) * (0.72 + 0.28 * t);
        const shroud = smoothstep(0.93, 1, r);
        body = mix(0.98 - 0.46 * shroud, 0.46, blade);
        value = mix(-12 + 10 * shroud, 31 * pitch + 82 * faceCurve - 48 - 27 * (1 - t) + 9 * lip, blade);
        recess = mix(
          0.33 + 0.001 * depthPct - 0.1 * shroud,
          0.165 + depthPct * 0.001 + pitch * 0.032 - 0.068 * faceCurve,
          blade,
        );

        // The radial stays sit behind the concentric wires. Each foreground
        // part replaces the underlying color and height, including at the hub.
        const delta = frac(((angle - guardAngle * rad) * spokes) / tau + 0.5) - 0.5;
        const stayDist = spokes ? (Math.abs(delta) * tau * r) / spokes : Infinity;
        const ringIndex = clamp(Math.floor((r - hubRadius) / ringSpacing), 0, rings - 1);
        const ringDist = spokes && rings ? Math.abs(r - hubRadius - (ringIndex + 0.5) * ringSpacing) : Infinity;
        const stay = aa(wireRadius * 1.5 - stayDist),
          ring = aa(wireRadius - ringDist);
        const guardMask = Math.max(stay, ring);
        const guard = housingOnly ? 1 : guardMask;
        const crown = mix(wireProfile(stayDist, wireRadius * 1.5), wireProfile(ringDist, wireRadius), ring);
        const shadow = 1 - smoothstep(wireRadius, wireRadius + 0.026, Math.min(stayDist, ringDist));
        body = mix(body, 0.19, guard);
        value = mix(value - shadow * 37, -71 + crown * 108 - 16 * (1 - ring), guard);
        recess = mix(recess, 0.064 - 0.034 * crown - 0.012 * ring, guard);

        const hubMask = aa(hubRadius - r),
          hub = opt.fanParts === 2 || opt.fanParts === 3 ? 0 : hubMask,
          hr = r / hubRadius;
        if (rotorOnly) cover = inner = mix(bladeMask, opt.fanParts === 2 ? 0 : 1, hubMask);
        if (housingOnly) {
          // Keep only the rim and wire silhouettes. Never bake the dark duct
          // into the foreground pass or it would hide the moving rotor.
          const rimMask = cover - inner;
          const visible = mix(guardMask, 1, hub);
          inner *= visible;
          cover = rimMask + inner;
        }
        const rimBand = smoothstep(0.79, 0.86, hr) - smoothstep(0.915, 0.98, hr);
        const seam = aa(0.006 - Math.abs(r - hubRadius * 0.775));
        const bevel = smoothstep(0.64, 0.775, hr);
        const bolt = aa(
          Math.min(0.016, 0.055 * hubRadius) - boltDistance(r, angle - Math.PI / 4, hubBolts, hubRadius * 0.65),
        );
        body = mix(body, 0.22 + 0.25 * bevel, hub);
        const dome = Math.max(0, 1 - (hr / 0.79) ** 2);
        value = mix(value, -28 + 58 * dome + rimBand * 51 - seam * 44 - bolt * 57, hub);
        const hubDepth = 0.024 - dome * 0.048 + bevel * 0.022 - rimBand * 0.028 + seam * 0.014 + bolt * 0.013;
        recess = mix(recess, hubDepth, hub);
        // Blend in occlusion order, so hidden blades cannot change the
        // finish of a wire or the front of the hub.
        const bladeRough = 0.42 + 0.12 * wear - 0.09 * lip;
        fanRough = mix(mix(mix(0.93, bladeRough, blade), 0.25 + 0.08 * wear, guard),
          0.34 + 0.07 * bevel - 0.13 * rimBand + 0.14 * seam, hub);
        fanMetal = mix(mix(mix(0.025, 0.43 + 0.09 * lip, blade), 0.82, guard),
          0.62 + 0.23 * rimBand + 0.12 * bolt, hub);
        contact = inner * mix(mix(mix(0.87, 0.10 + 0.24 * (1 - t), blade)
          + 0.3 * shadow, 0.04, guard), 0.21 * seam + 0.13 * bolt, hub);
        thickness = mix(1, mix(mix(mix(0.04, 0.32, blade), 0.14, guard), 0.86, hub), inner);
        // Flare the recess into the bezel and hub. Limit the relief of
        // narrow blades by local chord width so they cannot form spikes.
        // Bound wire lift by diameter so a single mesh vertex never spans
        // the full air gap. The normal map carries the remaining profile.
        const bowl = smoothstep(hubRadius, hubRadius + 0.16, r) *
          (1 - smoothstep(0.77, 1, r));
        const depth = 0.095 + 0.0017 * depthPct;
        const chordWidthAtR = halfChord * tau * r / count;
        const shoulder = Math.min(0.12, chordWidthAtR * 0.9);
        const bladeFace = smoothstep(-0.012, shoulder, Math.min(side, tip));
        const lift = Math.min(depth * 0.76, chordWidthAtR * 0.82) *
          clamp(0.27 + 0.72 * faceCurve - 0.22 * pitch, 0.08, 1.08);
        const wireLift = Math.min(0.048, wireRadius * 4.2) * guard * (0.25 + 0.75 * crown);
        const shell = mix(0.009 * (1 - smoothstep(0.84, 1, r)), depth - bladeFace * lift, bowl);
        const housing = mix(shell - wireLift, hubDepth, hub);
        if (housingOnly) {
          recess = mix(-wireLift, hubDepth, hub);
        } else if (rotorOnly) {
          // Lift the exposed rotor above the mount instead of carving a duct.
          recess = mix(-0.028 - 0.065 * faceCurve + pitch * 0.016, hubDepth - 0.14, hub);
        } else {
          fanDetail = (housing - recess) * inner * 0.34;
          recess = housing;
        }
      } else {
        const grille = kind === "grille";
        const verticalSlats = opt.ventAxis === 1;
        const cross = verticalSlats ? x : y,
          run = verticalSlats ? y : x;
        const crossSize = verticalSlats ? ax : ay,
          runSize = verticalSlats ? ay : ax;
        const centerSize = (boreSize * opt.core) / 100;
        const activeWidth = boreSize - centerSize;
        const period = grille ? (2 * crossSize) / opt.slats : activeWidth / opt.vanes;
        const coord = grille ? cross + crossSize : lensEdge;
        const phase = frac(coord / period);
        const gap = opt.opening / 100;
        const mid = (phase - gap) / (1 - gap);
        const edgeDist = Math.min(phase - gap, 1 - phase) * period;
        // Average very fine vanes when they fall below the pixel footprint.
        const resolved = clamp(period / pixel - 1, 0, 1);
        const fin = mix(1 - gap, step(edgeDist), resolved);
        const tilt = Math.sin(opt.tilt * rad),
          depth = opt.drop / 100;
        const hub = grille ? 0 : step(lensEdge - activeWidth);
        const fold = grille ? 0.25 : round ? y / radius : axEdge < ayEdge ? Math.sign(x) : 0.55 * Math.sign(y);
        const pitch = 2 * clamp(mid, 0, 1) - 1;
        const roll = Math.sqrt(Math.max(0, 1 - pitch * pitch));
        const endShade = 1 - smoothstep(0, Math.min(period, boreSize * 0.13), runSize - Math.abs(run));
        const spacing = (2 * runSize) / (opt.braces + 1);
        const supportDist = Math.abs(
          run + runSize - spacing * clamp(Math.round((run + runSize) / spacing), 1, opt.braces),
        );
        const braceWidth = 0.032 * boreSize;
        const brace = grille && opt.braces ? step(braceWidth - supportDist) : 0;
        const braceCrown = Math.sqrt(Math.max(0, 1 - (supportDist / braceWidth) ** 2));
        const braceShade = grille && opt.braces ? 1 - smoothstep(braceWidth, 2 * braceWidth, supportDist) : 0;
        const centerCurve = smoothstep(0, centerSize, lensEdge - activeWidth);
        const face = Math.max(brace, hub);
        ventFace = mix(fin, 1, face);
        thickness = mix(1, mix(0.05, 0.42, ventFace) + 0.25 * face, inner);
        body = mix(0.96 - 0.83 * fin, 0.14, face);
        const bend = resolved * (roll - 0.7);
        const finTone = -12 + tilt * fold * 32 + resolved * pitch * tilt * 38 + 98 * bend;
        value = mix(mix(-49, finTone, fin) - 32 * braceShade - 26 * endShade,
          grille ? -61 + 89 * braceCrown : -28 + 47 * centerCurve, face);
        const arch = Math.min(0.091, period * (1 - gap) * 2.8);
        const finDepth = 0.086 + depth * 0.036 - arch * bend - resolved * pitch * tilt * 0.05;
        // A sharp step down to the duct produces saw teeth where a circular
        // vane crosses a coarse displacement grid. Roll the gap into a trough.
        const trough = round ? 0.117 + 0.042 * depth : 0.19 + depth * 0.19;
        const profile = round ? smoothstep(-gap * 0.48, (1-gap) * 0.26, edgeDist / period) : fin;
        recess = mix(mix(trough, finDepth, profile),
          grille ? 0.046 - 0.052 * braceCrown : 0.054 - 0.059 * centerCurve, face);
      }
      if (glass && kind !== "fluorescent") {
        const cells = 24;
        const freq = (Math.PI * cells) / boreSize;
        const visibility = clamp(boreSize / (cells * pixel) - 0.6, 0, 1);
        const prism =
          ((1 - 2 * Math.max(Math.abs(Math.sin(x * freq)), Math.abs(Math.sin(y * freq)))) *
            opt.prism *
            visibility) /
          100;
        lens *= 1 - 0.12 * (prism + opt.prism / 100);
        recess += glass * prism * 0.004;
      }
      const screws = (standalone ? ["grille", "roundVent", "diffuser"].includes(kind) : bay.duct)
        ? opt.ventScrews
        : opt.lightScrews;
      // Evenly space the fasteners along the perimeter rather than stretching
      // a corner pattern when the fixture aspect changes.
      const bx = rx - border / 2,
        by = ry - border / 2;
      const perimeter = 4 * (bx + by);
      const side = Math.abs(x) - bx > Math.abs(y) - by;
      const path = side ? (x > 0 ? 2 * bx + by + y : perimeter - by - y) : y < 0 ? bx + x : 3 * bx + 2 * by - x;
      const alongRim = Math.min(bx - Math.abs(x), by - Math.abs(y));
      const rectangularDistance =
        screws === 4
          ? Math.hypot(bx - Math.abs(x), by - Math.abs(y))
          : screws
            ? Math.hypot(alongRim, ((frac(((path - bx) * screws) / perimeter + 0.5) - 0.5) * perimeter) / screws)
            : Infinity;
      const screwDistance = round
        ? boltDistance(
            center * radius,
            Math.atan2(y, x),
            kind === "fan" ? rimScrews : screws,
            radius - border * 0.5,
          )
        : rectangularDistance;
      const screw = 1 - step(screwDistance - border * 0.19);
      hardware = Math.max(hardware, cover);
      const frameTone = 0.07;
      const fill = inner / Math.max(cover, 0.00001);
      if (!rotorOnly && !housingOnly && (!bay.fullTile || round)) shade -= (step(inset + 0.018) - cover) * 42;
      shade = mix(shade, mix(11 + rim * 28 - screw * 106, value, fill) + tex * grain * 22 - dirt * 0.4, cover);
      tone = mix(tone, 0.14, cover);
      edge = mix(edge, mix(frameTone, body, fill), cover);
      const trimDetail = rim * 0.023 - screw * 0.02;
      if (kind === "fan") {
        if (!rotorOnly) fanDetail += trimDetail * cover;
        // Extend the mounting plane under the transparent margin so mesh
        // triangles don't pull the silhouette backwards at the alpha edge.
        const mount = rotorOnly && !standalone ? Math.max(h, plate) : plate;
        h = mix(standalone ? plate : h, mount - recess * fill, cover);
      } else h = mix(h, plate + trimDetail - recess * fill, cover);
      if (kind === "fan") {
        rough = mix(rough, mix(0.36, fanRough, fill), cover);
        metal = mix(metal, mix(0.66, fanMetal, fill), cover);
      } else if (kind === "grille" || kind === "diffuser" || kind === "roundVent") {
        rough = mix(rough, mix(0.36, mix(0.86, 0.41 + wear * 0.12, ventFace), fill), cover);
        metal = mix(metal, mix(0.66, mix(0.04, 0.52, ventFace), fill), cover);
      } else {
        rough = mix(rough, mix(0.34 + 0.12 * body, 0.28, glass), cover);
        metal = mix(metal, 0.66 * (1 - glass), cover);
      }
      if (standalone) alpha = cover;
    }
    light = lens * brightness * output;
    // Unpowered lenses still reflect the housing and ambient light.
    shade -= lens * (1 - output) * 49;
    lens *= Math.sqrt(output);
    const rgb = base.map((value, i) =>
      mix(
        mix(
          mix(mix(value, alt[i], tone), trim[i], edge),
          mix(fixtureFinish[i], 27, edge),
          standalone ? 0 : hardware,
        ) + shade,
        lampColor[i] * lensTint * (0.49 + 0.51 * brightness * output) + tex * 4,
        lens,
      ),
    );
    return {
      rgb,
      h: 0.5 + (h - 0.5) * (0.4 + relief * 1.2),
      alpha,
      rough,
      metallic: metal,
      emission: light,
      id: metal > 0.55 ? 8 : edge > 0.55 ? 2 : 1,
      contact: clamp(contact, 0, 1), thickness,
      microHeight: fanDetail * (0.4 + relief * 1.2),
      fittings: 0.86,
    };
  };
}
