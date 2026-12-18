"use strict";

// Make edits the child by reference. The renderer, history and portable project
// always see the complete root, even while the child has its own layer selected.
let connectionEdit = null;
function projectGenerator() {
  return connectionEdit?.root ?? gen;
}
function activeConnection(root) {
  if (!connectionEdit) return null;
  return connectionEdit.wall ? root.wallLink : root.layers[connectionEdit.index]?.link;
}
function syncConnectionEdit() {
  if (!connectionEdit) return;
  const {root,index,wall}=connectionEdit;
  // Reset and Shuffle can replace the entire editor generator.
  const link=activeConnection(root);
  link.generator=gen;
  $("connectionBar").refreshThumb?.(link,wall,180);
  if (!wall && ["mechanical","fence"].includes(gen.type)) link.cutout=!!gen.surfaceCutout;
  if (!wall) root.layers[index].color=gen.base;
}
function bindConnection(root) {
  const link=activeConnection(root);
  if (link && root.type===connectionEdit.root.type && link.generator.type===connectionEdit.type && link.name===connectionEdit.name) {
    connectionEdit.root=root;
    gen=link.generator;
    const parent=materials[root.type].label;
    $("connectionParent").textContent=parent;
    $("finishConnection").title="Back to "+parent;
    $("finishConnection").setAttribute("aria-label","Back to "+parent);
    $("connectionScope").textContent=connectionEdit.wall ? "Editing wall" : "Editing layer";
    $("connectionTitle").textContent=link.name || materials[gen.type].label;
    $("connectionTitle").title=link.name+" · "+materials[gen.type].label;
    $("connectionBar").refreshThumb?.(link,connectionEdit.wall,0);
  } else {
    connectionEdit=null;
    gen=root;
  }
  $("connectionBar").hidden=!connectionEdit;
  $("panel-generate").classList.toggle("editing-connection",!!connectionEdit);
}
function editConnection(wall) {
  const link=wall ? gen.wallLink : gen.layers[selectedLayer]?.link;
  if (!link || connectionEdit) return;
  historyCommit();
  connectionEdit={root:gen,index:selectedLayer,wall,type:link.generator.type,name:link.name,serial:layerSerial};
  bindConnection(gen);
  selectedLayer=-1;
  editingLayer=false;
  layerSerial=Math.max(0,...gen.layers.flatMap(l=>[l.id,l.maskSeed]));
  updateGenControls();
  setGenPage("pattern");
  $("finishConnection").focus({preventScroll:true});
}
function finishConnection() {
  if (!connectionEdit) return;
  syncConnectionEdit();
  historyCommit();
  const {root,index,wall,serial}=connectionEdit;
  connectionEdit=null;
  bindConnection(root);
  layerSerial=serial;
  selectedLayer=wall ? -1 : index;
  editingLayer=!wall;
  updateGenControls();
  setGenPage(wall ? "material" : "layers");
  if (!wall) openLayer(index);
  $(wall ? "editWall" : "editMaterial").focus({preventScroll:true});
}

// Picking always addresses the displayed parent, even while the inspector
// is editing a child. Only leave the child after a valid placement hit.
function resolvePlacement(index) {
  const layer=projectGenerator().layers[index];
  if (!layer?.enabled || layer.type!=="placed" || !layer.opacity) return null;
  if (connectionEdit) finishConnection();
  return layer;
}

let connectionPicker = null;
function configureConnectionPicker(purpose) {
  connectionPicker=purpose;
  const wall=purpose==="wall", filter=$("connectionFilter");
  $("presetDialogTitle").textContent=wall ? "Choose wall material" : purpose ? "Place material" : "Material presets";
  filter.hidden=!purpose;
  if (purpose) {
    const types=(wall ? wallSources : objectSources).filter(t=>materials[t]);
    filter.replaceChildren(new Option(wall ? "All wall materials" : "All objects and decals",""),
      ...types.map(type=>new Option(materials[type].label,type)));
  }
}
function connectionAllowed(type) {
  if (!connectionPicker) return true;
  const filter=$("connectionFilter").value;
  return (!filter || type===filter) && (connectionPicker==="wall" ? wallSources : objectSources).includes(type);
}
function acceptConnection(name,generator) {
  const wall=connectionPicker==="wall";
  if (!connectionAllowed(generator.type)) return;
  if (generator.wallLink || generator.layers.some(l=>l.type==="placed")) {
    notify("Choose a preset without nested materials.");
    return;
  }
  const link=materialConnection({name,generator},wall);
  if (!link) return;
  historyCommit();
  const replace=connectionPicker==="replace";
  $("materialPresetDialog").close();
  if (wall) {
    link.repeat=gen.wallLink?.repeat || 1;
    gen.wallLink=link;
    updateGenControls();
  } else {
    if (replace) {
      const l=gen.layers[selectedLayer];
      Object.assign(l.link,{generator:link.generator,name:link.name,cutout:link.cutout});
      l.name=link.name;
      l.color=link.generator.base;
    } else {
      if (gen.layers.length>=MAX_SURFACE_LAYERS) return;
      const id=++layerSerial;
      gen.layers.push({type:"placed",id,maskSeed:id,link,name:link.name,enabled:true,color:link.generator.base,opacity:100});
      selectedLayer=gen.layers.length-1;
    }
    openLayer(selectedLayer);
  }
  genChange();
  historyCommit();
}
function syncWallConnection(visible) {
  $("wallConnection").hidden=!visible;
  $("editWall").hidden=$("unlinkWall").hidden=$("wallRepeatField").hidden=!gen.wallLink;
  $("pickWall").textContent=gen.wallLink?.name || "Use wall preset";
  $("pickWall").title=gen.wallLink ? "Replace "+gen.wallLink.name : "Choose a built-in or saved material";
  $("wallRepeat").value=gen.wallLink?.repeat || 1;
}
function syncPlacement(layer) {
  const parent=$("placementFields");
  parent.replaceChildren();
  const wrapLabel=document.createElement("label"), wrapInput=document.createElement("input");
  wrapLabel.className="map-check";
  wrapInput.type="checkbox";
  wrapInput.id="placement-wrap";
  wrapInput.checked=!!layer.link.wrapEdges;
  wrapInput.oninput=()=>{
    layer.link.wrapEdges=wrapInput.checked;
    placementChange();
  };
  wrapLabel.append(wrapInput,"Wrap across tile edges");
  parent.append(wrapLabel);
  for (const [key,label,min,max] of [
    ["size","Size",3,100],["x","Horizontal",0,100],["y","Vertical",0,100],
    ["rotation","Rotation",-180,180],["offsetMM","Height (mm)",-50,50],["opacity","Opacity",0,100],["depth","Relief",0,200],["contact","Contact shadows",0,100],
  ]) {
    const target=key==="opacity" ? layer : layer.link;
    const field=document.createElement("div"), group=document.createElement("div"),
      input=document.createElement("input"), lab=document.createElement("label"), out=document.createElement("output");
    field.className="field";
    group.className="range-set";
    input.id=lab.htmlFor="placement-"+key;
    lab.textContent=label;
    input.type="range";
    if (["x","y","size","offsetMM"].includes(key)) input.step="0.1";
    input.min=min;
    input.max=max;
    input.value=target[key];
    const sync=()=>out.value=input.value+(key==="offsetMM"?" mm":key==="rotation"?"°":"%");
    sync();
    input.oninput=()=>{
      target[key]=+input.value;
      if (key==="offsetMM" || key==="depth") syncContactControl(layer);
      sync();
      placementChange();
    };
    group.append(input,out);
    field.append(lab,group);
    parent.append(field);
    augmentSlider(input);
  }
  syncContactControl(layer);
  const child=layer.link.generator;
  if (child.type==="mechanical" && !child.surfacePattern.startsWith("pcb")) {
    const single=document.createElement("button");
    single.type="button";
    single.textContent="Use one component";
    single.disabled=child.cols===1 && child.rows===1;
    single.onclick=()=>{
      child.cols=child.rows=1;
      paintConnectionThumb($("placementThumb"),layer.link);
      single.disabled=true;
      genChange();
    };
    parent.append(single);
  }
  const colors=document.createElement("div");
  colors.className="placed-colors";
  for(const [key,title] of [["base","Base"],["alt","Accent"],["joint","Detail"]]){
    const label=document.createElement("label"), input=document.createElement("input");
    input.type="color";
    input.value=child[key];
    input.oninput=()=>{
      child[key]=input.value;
      layer.color=child.base;
      paintConnectionThumb($("placementThumb"),layer.link,false,150);
      genChange();
    };
    label.append(title,input);
    colors.append(label);
  }
  const shuffle=document.createElement("button");
  shuffle.type="button";
  shuffle.id="shufflePlacedColors";
  shuffle.title="Shuffle object colors";
  shuffle.setAttribute("aria-label",shuffle.title);
  shuffle.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-shuffle" /></svg>';
  shuffle.onclick=()=>{
    historyCommit();
    const keys=["base","alt","joint"];
    const next=shuffledColorway(keys,keys.map(key=>child[key]),child);
    colors.querySelectorAll("input").forEach((input,i)=>input.value=child[keys[i]]=next[i]);
    layer.color=child.base;
    paintConnectionThumb($("placementThumb"),layer.link,false,0);
    genChange();
    historyCommit();
  };
  colors.append(shuffle);
  parent.append(colors);
}
function initConnections() {
  $("connectionBar").refreshThumb=(link,wall,delay)=>paintConnectionThumb($("connectionThumb"),link,wall,delay);
  initTransformView();
  $("editWall").onclick=()=>editConnection(true);
  $("editMaterial").onclick=()=>editConnection(false);
  $("finishConnection").onclick=finishConnection;
  $("materialPresetDialog").addEventListener("close",()=>{
    if (!$("materialPresetDialog").open) configureConnectionPicker(null);
  });
  $("connectionFilter").onchange=refreshPresetSearch;
  $("pickWall").onclick=()=>showMaterialPresets(null,"wall");
  $("placeMaterial").onclick=()=>showMaterialPresets(null,"place");
  $("replaceMaterial").onclick=()=>showMaterialPresets(null,"replace");
  $("unlinkWall").onclick=()=>{
    historyCommit();
    delete gen.wallLink;
    updateGenControls();
    genChange();
    historyCommit();
  };
  for (let n=1;n<=8;n++) $("wallRepeat").add(new Option(n+" × "+n,n));
  $("wallRepeat").onchange=()=>{
    gen.wallLink.repeat=+$("wallRepeat").value;
    genChange();
  };
}

// Edit the same normalized, single-tile coordinates used by the compositor.
// Keep the user's 3D camera, map selection, tiling and zoom untouched.
function refreshTransformImage() {
  if ($("transformView").hidden || $("transformView").classList.contains("inline-placement")) return;
  const canvas=$("transformImage");
  canvas.width=result.width;
  canvas.height=result.height;
  canvas.getContext("2d").drawImage(result,0,0);
}

function outputPlacementIndex(surface,u,v,repeat) {
  if (!surface?.placementId || !(u>=0 && u<1 && v>=0 && v<1)) return -1;
  const n=surface.size;
  const x=Math.floor((u*repeat%1)*n),y=Math.floor((v*repeat%1)*n);
  return surface.placementId[y*n+x]-1;
}

// Test triangles in homogeneous screen coordinates. The barycentric weights
// then interpolate the actual mesh UVs without a perspective divide per vertex.
function pickWallPlacement(mesh,m,px,py,repeat,surface) {
  const {vertices:v,indices}=mesh;
  const ray=new Float64Array(v.length/11*3);
  for (let i=0,k=0;i<v.length;i+=11,k+=3) {
    const x=v[i],y=v[i+1],z=v[i+2];
    const w=m[3]*x+m[7]*y+m[11]*z+m[15];
    ray[k]=m[0]*x+m[4]*y+m[8]*z+m[12]-px*w;
    ray[k+1]=m[1]*x+m[5]*y+m[9]*z+m[13]-py*w;
    ray[k+2]=m[2]*x+m[6]*y+m[10]*z+m[14];
  }
  let nearest=Infinity,hit=null;
  for (let i=0;i<indices.length;i+=3) {
    const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
    const A=ray[b]*ray[c+1]-ray[c]*ray[b+1];
    const B=ray[c]*ray[a+1]-ray[a]*ray[c+1];
    const C=ray[a]*ray[b+1]-ray[b]*ray[a+1];
    const sum=A+B+C;
    if (!sum || A*sum<0 || B*sum<0 || C*sum<0) continue;
    const depth=(A*ray[a+2]+B*ray[b+2]+C*ray[c+2])/sum;
    if (depth>=nearest || depth< -1) continue;
    nearest=depth;
    const uv=k=>Math.min(1-1e-9,Math.max(0,
      (A*v[indices[i]*11+k]+B*v[indices[i+1]*11+k]+C*v[indices[i+2]*11+k])/sum))*repeat;
    const u=uv(9),vUp=uv(10);
    const tx=Math.floor(u),ty=Math.floor(vUp),n=surface.size;
    const x=Math.floor((u-tx)*n),y=n-1-Math.floor((vUp-ty)*n);
    const index=surface.placementId[y*n+x]-1;
    hit=index<0 ? null : {index,tx,ty};
    if(hit && mesh.groups?.length>1)
      hit.face=mesh.groups.findIndex(g=>i>=g.start && i<g.start+g.count);
  }
  return hit;
}

function isTexturePlacementView(view) {
  return view==="converted" || view==="map";
}
// The cached sprite contains color only. Data maps need the composed surface
// (including the layer's per-channel influence) throughout a gesture.
function canPreviewPlacement(view,mode) {
  return view!=="map" && (view!=="three" || mode==="lit" || mode==="unlit");
}
function supportsSpatialPlacement(){
  return ["plane","floorPlane","cube"].includes(meshState.type);
}

// Intersect the camera ray with the selected tile's tangent plane. Sample
// the displaced grid at the pivot once per gesture so relief can't feed back
// into pointer movement as the layer regenerates.
function wallTransform(area,link,tile) {
  const mesh=geometryCache?.mesh;
  if (!mesh || (!mesh.plane && meshState.type!=="cube")) return null;
  const canvas=$("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas");
  const rect=canvas.getBoundingClientRect(), bounds=area.getBoundingClientRect();
  const w=rect.width,h=rect.height,left=rect.left-bounds.left,top=rect.top-bounds.top;
  if (!w || !h) return null;
  const {mvp,eye}=cameraProjection(mesh,w,h);
  const group=mesh.groups[tile?.face] || (mesh.plane ? mesh.groups[0] :
    mesh.groups.reduce((a,b)=>dot(a.placementAxes[2],eye)>dot(b.placementAxes[2],eye)?a:b));
  // Express both the projection and the height lookup in face coordinates.
  // The floor uses X and -Z, while each cube face has its own UV directions.
  const axes=group.placementAxes || [[1,0,0],[0,1,0],[0,0,1]];
  const m=Array.from(mvp);
  for(let axis=0;axis<3;axis++){
    const [x,y,z]=axes[axis];
    for(let j=0;j<4;j++)m[4*axis+j]=x*mvp[j]+y*mvp[4+j]+z*mvp[8+j];
  }
  const repeat=meshState.repeat, center=Math.floor((repeat-1)/2);
  const tx=tile?.tx<repeat ? tile.tx : center, ty=tile?.ty<repeat ? tile.ty : center;
  const {uvWidth,uvHeight}=group;
  const sx=uvWidth/(100*repeat), sy=-uvHeight/(100*repeat);
  const ox=uvWidth*(tx/repeat-.5), oy=uvHeight*((ty+1)/repeat-.5);
  // The plane grid is row-major with extra samples around relief edges.
  const vertices=mesh.vertices,start=group.vertexStart || 0;
  const stride=mesh.indices[(group.start || 0)+2]-start-1;
  function coordinate(index,axis){
    const i=(start+index)*11,[x,y,z]=axes[axis];
    return x*vertices[i]+y*vertices[i+1]+z*vertices[i+2];
  }
  function closest(count,step,axis,target) {
    let lo=0,hi=count-1;
    while (lo<hi) {
      const mid=(lo+hi)>>1;
      if (coordinate(mid*step,axis)<target) lo=mid+1;
      else hi=mid;
    }
    return lo && target-coordinate((lo-1)*step,axis)<coordinate(lo*step,axis)-target ? lo-1 : lo;
  }
  const col=closest(stride,1,0,ox+sx*link.x);
  const row=closest((group.vertexCount || vertices.length/11)/stride,stride,1,oy+sy*link.y);
  const z=coordinate(row*stride+col,2);
  const offset=i=>m[i]*ox+m[i+4]*oy+m[i+8]*z+m[i+12];
  const X=offset(0),Y=offset(1),W=offset(3);
  return {
    depth:(x,y)=>W+m[3]*sx*x+m[7]*sy*y,
    screen(x,y) {
      const depth=W+m[3]*sx*x+m[7]*sy*y;
      return [left+w*.5*(1+(X+m[0]*sx*x+m[4]*sy*y)/depth),
        top+h*.5*(1-(Y+m[1]*sx*x+m[5]*sy*y)/depth)];
    },
    local(x,y) {
      const u=2*(x-left)/w-1,v=1-2*(y-top)/h;
      const a=m[0]-u*m[3], b=m[4]-u*m[7], c=m[1]-v*m[3], d=m[5]-v*m[7];
      const det=a*d-b*c;
      if (Math.abs(det)<1e-7) return null;
      const rx=u*W-X,ry=v*W-Y;
      return [(rx*d-b*ry)/(det*sx),(a*ry-c*rx)/(det*sy)];
    }
  };
}

function initTransformView() {
  const view=$("transformView"), area=$("transformArea"), box=$("transformBox"),
    image=$("transformImage"), toggle=$("placeCanvas"), status=$("transformBar").querySelector("span"),
    rotate=box.querySelector("[data-tool=rotate]"), size=box.querySelector("[data-tool=size]");
  area.append(rotate,size);
  const compact=matchMedia("(max-width: 600px)");
  let link, drag, projection, axis, initial, frame, spatial, outputMode, tile, previousTap;
  // A drag only changes a projected quad. Bake the stationary layers once
  // and keep the live recipe separate from this temporary preview.
  const sprite=document.createElement("canvas");
  sprite.className="moving-placement";
  sprite.hidden=true;
  const crop=document.createElement("div");
  crop.className="placement-crop";
  crop.append(sprite);
  const copies=[sprite], outlines=[$("wallOutline")];
  function copySprite(index) {
    if (!copies[index]) {
      const copy=sprite.cloneNode(false);
      copy.getContext("2d").drawImage(sprite,0,0);
      crop.append(copy);
      copies.push(copy);
    }
    return copies[index];
  }
  function outline(index) {
    if (!outlines[index]) {
      const polygon=document.createElementNS("http://www.w3.org/2000/svg","polygon");
      polygon.classList.add("wrap-piece");
      $("wallGuide").append(polygon);
      outlines.push(polygon);
    }
    return outlines[index];
  }
  area.insertBefore(crop,box);
  let cache, showing=false, pending=false;
  function prepare() {
    if (!link || !canPreviewPlacement(preview.dataset.view,meshState.mode) ||
        (outputMode && e.tile.checked) || typeof Worker==="undefined" || (spatial && meshState.repeat!==1)) return;
    const recipe=structuredClone(gen), layer=recipe.layers[selectedLayer];
    if (!layer?.enabled || !layer.opacity) return;
    const child={...layer.link.generator,surfaceCutout:layer.link.cutout!==false};
    layer.opacity=0;
    // Reuse the same worker checkpoint and child cache as the settled preview.
    const w=Math.max(256,Math.min(PREVIEW_MAX,+e.resolution.value));
    if (spatial) preparePlacementGPU();
    const n=Math.min(previewBudget.sprite,Math.max(96,Math.round(w*link.size/100)));
    const entry=cache={opacity:gen.layers[selectedLayer].opacity/100,rev:job};
    const stale=()=>cache!==entry || !link;
    Promise.all([rawPreview(recipe,w,stale),rawPreview(child,n,stale)]).then(([base,part])=>{
      if (stale() || !base || !part) return;
      const rgba=base.rgba.slice();
      process(rgba,w,w,getConfig(),getPalette());
      if (spatial) entry.wall=generatedPreviewMaps(base.surface,rgba,w);
      else entry.wall=new ImageData(rgba,w,w);
      entry.part=new ImageData(part.rgba.slice(),n,n);
      if (drag && pending) draw();
    }).catch(error=>{
      if (stale()) return;
      console.warn("Using standard placement rendering",error);
      finishPreview();
      cache=null;
      settle();
    });
  }
  function beginPreview() {
    const {part,wall,opacity}=cache;
    showing=true;
    sprite.width=sprite.height=part.width;
    sprite.style.opacity=opacity;
    const ctx=sprite.getContext("2d");
    let projected=false;
    if (spatial) {
      const canvas=$("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas");
      const source=previewFrames.get(canvas), mask=generatedSurface?.placementId;
      if (source && mask && !genDirty && opacity===1) {
        const bounds=area.getBoundingClientRect(),rect=canvas.getBoundingClientRect();
        try {
          projected=renderer && placementPass?.(ctx,part,source,mask,generatedSurface.size,
            selectedLayer+1,drag,link.wrapEdges,bounds,rect);
        } catch { placementPass=null; }
        if (!projected) {
          const w=source.width,h=source.height,n=part.width,N=generatedSurface.size;
          const pixels=source.getContext("2d").getImageData(0,0,w,h).data;
          const out=new ImageData(part.data.slice(),n,n), start=drag.start;
          const a=start.rotation*Math.PI/180,c=Math.cos(a)*start.size,s=Math.sin(a)*start.size;
          for (let i=0;i<n*n;i++) {
            if (!out.data[4*i+3]) continue;
            const u=(i%n+.5)/n-.5,v=(Math.floor(i/n)+.5)/n-.5;
            let x=start.x+u*c-v*s,y=start.y+v*c+u*s;
            if (link.wrapEdges) { x=(x+100)%100; y=(y+100)%100; }
            if (x<0||x>=100||y<0||y>=100||mask[Math.floor(y*N/100)*N+Math.floor(x*N/100)]!==selectedLayer+1) continue;
            const [px,py]=drag.projection.screen(x,y);
            const col=Math.floor((px+bounds.left-rect.left)*w/rect.width);
            const row=Math.floor((py+bounds.top-rect.top)*h/rect.height);
            if (col<0||row<0||col>=w||row>=h) continue;
            const j=(row*w+col)*4;
            for (let k=0;k<3;k++) out.data[4*i+k]=pixels[j+k];
          }
          ctx.putImageData(out,0,0);
        }
      } else ctx.putImageData(part,0,0);
      placementBackdrop=wall;
      drawMesh();
    } else {
      ctx.putImageData(part,0,0);
      if (outputMode) view.classList.add("show-wall");
      image.width=image.height=wall.width;
      image.getContext("2d").putImageData(wall,0,0);
    }
    sprite.dataset.backend=projected ? "webgl" : "canvas";
    sprite.hidden=false;
  }
  function finishPreview() {
    if (!showing) return;
    showing=false;
    view.classList.remove("show-wall");
    placementBackdrop=null;
    sprite.hidden=true;
    for (const copy of copies.splice(1)) copy.remove();
  }
  function settle() {
    if (!pending) return;
    pending=false;
    placementChange();
    if (cache) cache.rev=job;
  }
  area.finishPlacement=()=>{
    if (!pending) finishPreview();
  };
  const locks=[...view.querySelectorAll("[data-lock]")];
  function draw() {
    if (!link) return;
    const w=area.clientWidth,h=area.clientHeight;
    const side=Math.max(1,Math.min(w,h)-48);
    if (spatial) projection=drag?.projection || wallTransform(area,link,tile);
    else if (outputMode) {
      // Follow the displayed canvas, including its scroll offset and the
      // specific repeat the user clicked. Selection never resizes Output.
      const rect=e.after.getBoundingClientRect(),bounds=area.getBoundingClientRect();
      const repeat=e.tile.checked?3:1;
      const tx=repeat===1?0:tile?.tx??1,ty=repeat===1?0:tile?.ty??1;
      const width=rect.width/repeat,height=rect.height/repeat;
      const left=rect.left-bounds.left+tx*width,top=rect.top-bounds.top+ty*height;
      image.style.width=width+"px";
      image.style.height=height+"px";
      image.style.left=left+"px";
      image.style.top=top+"px";
      projection={
        screen:(x,y)=>[left+x*width/100,top+y*height/100],
        local:(x,y)=>[100*(x-left)/width,100*(y-top)/height]
      };
    } else {
      image.style.width=image.style.height=side+"px";
      projection={
        screen:(x,y)=>[w/2+side*(x/100-.5),h/2+side*(y/100-.5)],
        local:(x,y)=>[50+100*(x-w/2)/side,50+100*(y-h/2)/side]
      };
    }
    box.hidden=rotate.hidden=size.hidden=!projection;
    if (!projection) return;
    const r=link.size/2, angle=link.rotation*Math.PI/180;
    const co=Math.cos(angle),si=Math.sin(angle);
    const point=(x,y,ox=0,oy=0)=>projection.screen(link.x+ox+x*co-y*si,link.y+oy+x*si+y*co);
    const extent=r*(Math.abs(co)+Math.abs(si));
    const offsets=center=>!link.wrapEdges ? [0] : [
      0,...(center<extent?[100]:[]),...(center+extent>100?[-100]:[])
    ];
    const pieces=offsets(link.y).flatMap(y=>offsets(link.x).map(x=>[x,y]));
    const [cx,cy]=point(0,0);
    if (pending && drag && cache?.part && !showing) {
      try { beginPreview(); }
      catch (error) {
        console.warn("Using standard placement rendering",error);
        finishPreview();
        cache=null;
        settle();
      }
    }
    const clip=showing || link.wrapEdges ? "polygon("+[[0,0],[100,0],[100,100],[0,100]].map(([x,y])=>{
      const [u,v]=projection.screen(x,y);
      return u+"px "+v+"px";
    }).join(",")+")" : "";
    $("wallGuide").style.clipPath=link.wrapEdges ? clip : "";
    if (showing) {
      crop.style.clipPath=clip;
      // Project each visible portion from the same cached texture.
      pieces.forEach(([ox,oy],i)=>{
        const depth=(x,y)=>projection.depth?.(link.x+ox+x*co-y*si,link.y+oy+x*si+y*co) ?? 1;
        const p=point(-r,-r,ox,oy), z=depth(-r,-r), n=sprite.width;
        const column=(x,y)=>{
          const q=point(x,y,ox,oy), k=depth(x,y)/z;
          return [(q[0]*k-p[0])/n,(q[1]*k-p[1])/n,0,(k-1)/n];
        };
        const copy=copySprite(i);
        copy.hidden=false;
        copy.style.transform="matrix3d("+[...column(r,-r),...column(-r,r),0,0,1,0,p[0],p[1],0,1].join(",")+")";
      });
      for (let i=pieces.length;i<copies.length;i++) copies[i].hidden=true;
    }
    for (let i=1;i<Math.max(pieces.length,outlines.length);i++) {
      const polygon=outline(i);
      polygon.style.display=pieces[i]?"":"none";
      if (!pieces[i]) continue;
      const [ox,oy]=pieces[i];
      polygon.setAttribute("points",[point(-r,-r,ox,oy),point(r,-r,ox,oy),
        point(r,r,ox,oy),point(-r,r,ox,oy)].join(" "));
    }
    if (spatial || outputMode) {
      const corners=[point(-r,-r),point(r,-r),point(r,r),point(-r,r)];
      const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1]);
      const left=Math.min(...xs),top=Math.min(...ys);
      box.style.left=left+"px";
      box.style.top=top+"px";
      box.style.width=(Math.max(...xs)-left)+"px";
      box.style.height=(Math.max(...ys)-top)+"px";
      box.style.clipPath="polygon("+corners.map(([x,y])=>(x-left)+"px "+(y-top)+"px").join(",")+")";
      $("wallOutline").setAttribute("points",corners.join(" "));
    } else {
      box.style.width=box.style.height=2*r*side/100+"px";
      box.style.left=cx+"px";
      box.style.top=cy+"px";
      box.style.setProperty("--angle",link.rotation+"deg");
    }
    function handle(el,[x,y],extra) {
      const len=Math.max(.001,Math.hypot(x-cx,y-cy));
      const scale=Math.max(36,len+extra)/len;
      const left=Math.min(w-20,Math.max(20,cx+(x-cx)*scale));
      const top=Math.min(h-20,Math.max(20,cy+(y-cy)*scale));
      el.style.left=left+"px";
      el.style.top=top+"px";
      return {left,top};
    }
    let a=handle(size,point(r,r),0);
    if (Math.hypot(a.left-cx,a.top-cy)<30) a=handle(size,point(-r,-r),0);
    let b=handle(rotate,point(0,-r),32);
    if (Math.hypot(a.left-b.left,a.top-b.top)<42 || Math.hypot(b.left-cx,b.top-cy)<28)
      b=handle(rotate,point(0,r),32);
    if (Math.hypot(a.left-b.left,a.top-b.top)<42)
      rotate.style.left=(a.left+(a.left<w/2?48:-48))+"px";
    const tool=drag?.tool || (!drag && document.activeElement?.dataset.tool);
    const shiftHint=!drag ? "10× step" : tool==="rotate" ? "Snap 15°" : "Lock axis";
    view.classList.toggle("sizing-object",drag?.tool==="size");
    const hint=view.querySelector(".shift-key b");
    if (hint.textContent!==shiftHint) hint.textContent=shiftHint;
    status.textContent=drag ? (drag.tool ? link.size+"% · "+link.rotation+"°" : link.x+" / "+link.y)
      : axis ? axis.toUpperCase()+" only" : "Drag to move";
    for (const btn of locks) btn.setAttribute("aria-pressed",String(axis===btn.dataset.lock));
  }
  function trackCamera() {
    if (!link || !spatial) return;
    if (!supportsSpatialPlacement()) return close();
    const key=[meshState.yaw,meshState.pitch,meshState.distance,meshState.fov,meshState.projection,
      meshState.repeat,...orbitTarget()].join();
    if (key!==trackCamera.key || trackCamera.mesh!==geometryCache?.mesh) {
      trackCamera.key=key;
      trackCamera.mesh=geometryCache?.mesh;
      draw();
    }
    frame=requestAnimationFrame(trackCamera);
  }
  function close() {
    settle();
    finishPreview();
    cache=null;
    if (drag) {
      historyDragging=false;
      drag=null;
      historyCommit();
    }
    cancelAnimationFrame(frame);
    tile=null;
    previousTap=null;
    link=null;
    image.style.removeProperty("left");
    image.style.removeProperty("top");
    box.style.clipPath="";
    view.hidden=true;
    if (view.parentElement===document.body) $("previews").prepend(view);
    toggle.setAttribute("aria-pressed","false");
  }
  function check() {
    if (!link) return;
    if (outputMode && isTexturePlacementView(preview.dataset.view)) {
      view.dataset.origin=preview.dataset.view;
    }
    if (gen.layers?.[selectedLayer]?.link!==link || !$("placementEditor").getClientRects().length ||
        $("previews").dataset.view!==view.dataset.origin) close();
  }
  new ResizeObserver(draw).observe(area);
  function syncPlacementMap() {
    if (!link || canPreviewPlacement(preview.dataset.view,meshState.mode)) return;
    cache=null;
    settle();
    finishPreview();
  }
  $("previewMode").addEventListener("change",syncPlacementMap,true);
  const followOutput=()=>{
    if (!link || !outputMode) return;
    syncPlacementMap();
    draw();
  };
  new ResizeObserver(followOutput).observe(e.after);
  e.after.parentElement.addEventListener("scroll",followOutput,{passive:true});
  editorEvents.addEventListener("output-drawn",followOutput);
  area.addEventListener("wheel",ev=>{
    if (spatial) return zoomMeshWheel(ev);
    if (!outputMode || e.zoom.value==="fit" || ev.ctrlKey) return;
    const scale=ev.deltaMode===1?16:ev.deltaMode===2?area.clientHeight:1;
    e.after.parentElement.scrollBy(ev.deltaX*scale,ev.deltaY*scale);
    ev.preventDefault();
  },{passive:false});
  new ResizeObserver(check).observe($("placementEditor"));
  new MutationObserver(check).observe($("previews"),{attributes:true,attributeFilter:["data-view"]});
  new MutationObserver(check).observe($("placementFields"),{childList:true});
  $("placementFields").addEventListener("input",draw);
  const preview=$("previews");
  let editTapTime=-Infinity;
  // A synthesized double-click can reach the camera after the handles close.
  preview.addEventListener("dblclick",ev=>{
    if (ev.timeStamp-editTapTime<500 && connectionEdit) {
      ev.preventDefault();
      ev.stopPropagation();
    }
  },true);
  // The first tap installs handles over the canvas, so a native dblclick
  // may never fire on the original element. Match taps by placement instead.
  function selectPlacement(pick,ev) {
    const last=previousTap;
    previousTap=null;
    if (!pick || !genActive) return;
    const layer=resolvePlacement(pick.index);
    if (!layer) return;
    const touch=ev.pointerType==="touch";
    if (link===layer.link && last?.link===link && last.kind===ev.pointerType &&
        ev.timeStamp-last.time<=(touch?420:500) &&
        Math.hypot(ev.clientX-last.x,ev.clientY-last.y)<=(touch?18:7)) {
      editTapTime=ev.timeStamp;
      close();
      editConnection(false);
      return;
    }
    const record={link:layer.link,time:ev.timeStamp,kind:ev.pointerType,x:ev.clientX,y:ev.clientY};
    if (link===layer.link) {previousTap=record;tile=pick;draw();return;}
    if (link) close();
    previousTap=record;
    tile=pick;
    // Open the inspector without resetting the active texture map.
    setPanelUI("generate");
    setGenPage("layers");
    openLayer(pick.index);
    toggle.click();
  }
  // Only short primary taps select. Keep scrolling, orbit, pinch and the
  // palette eyedropper independent of placement.
  let tap;
  function startTap(ev) {
    tap=null;
    if (!ev.isPrimary || ev.button!==0 || ev.altKey || picking || !genActive ||
        !generatedSurface?.placementId) return;
    const output=isTexturePlacementView(preview.dataset.view);
    if (output) {
      if (!ev.target.matches("#after,#transformBox,#transformArea,.wrap-piece")) return;
    } else if (preview.dataset.view!=="three" || !supportsSpatialPlacement() ||
        !ev.target.matches("#meshCanvas,#meshSoftCanvas,.mesh-stage,#transformBox,.wrap-piece")) return;
    tap={id:ev.pointerId,x:ev.clientX,y:ev.clientY,output};
  }
  function finishTap(ev) {
    if (tap?.id!==ev.pointerId) return;
    const {output,x,y}=tap;
    tap=null;
    if (Math.hypot(x-ev.clientX,y-ev.clientY)>5 || !generatedSurface?.placementId || (genDirty && !connectionEdit) || picking) return;
    if (output) {
      const r=e.after.getBoundingClientRect();
      const u=(ev.clientX-r.left)/r.width,v=(ev.clientY-r.top)/r.height;
      const repeat=e.tile.checked?3:1;
      const index=outputPlacementIndex(generatedSurface,u,v,repeat);
      selectPlacement(index<0 ? null : {index,tx:Math.floor(u*repeat),ty:Math.floor(v*repeat)},ev);
      return;
    }
    const mesh=geometryCache?.mesh;
    if (!mesh || !supportsSpatialPlacement()) return;
    const canvas=$("meshCanvas").hidden ? $("meshSoftCanvas") : $("meshCanvas");
    const r=canvas.getBoundingClientRect();
    const {mvp}=cameraProjection(mesh,r.width,r.height);
    selectPlacement(pickWallPlacement(mesh,mvp,2*(ev.clientX-r.left)/r.width-1,
      1-2*(ev.clientY-r.top)/r.height,meshState.repeat,generatedSurface),ev);
  }
  preview.addEventListener("pointerdown",startTap,true);
  preview.addEventListener("pointermove",ev=>{
    if (tap?.id===ev.pointerId && Math.hypot(tap.x-ev.clientX,tap.y-ev.clientY)>5) {
      tap=null;
      previousTap=null;
    }
  },true);
  preview.addEventListener("pointercancel",()=>{tap=previousTap=null;},true);
  preview.addEventListener("pointerup",finishTap);
  toggle.onclick=()=>{
    if (link) return close();
    link=gen.layers[selectedLayer].link;
    view.dataset.origin=$("previews").dataset.view;
    const {x,y,size,rotation}=link;
    initial={x,y,size,rotation};
    axis=null;
    spatial=view.dataset.origin==="three" && supportsSpatialPlacement();
    if (spatial) {
      cancelStageFade($("meshCanvas").parentElement);
      stopCameraSpin();
    }
    outputMode=isTexturePlacementView(view.dataset.origin);
    if (outputMode) cancelStageFade(e.after.parentElement);
    view.classList.toggle("spatial",spatial);
    view.classList.toggle("output-placement",outputMode);
    view.classList.toggle("inline-placement",outputMode || spatial);
    if (!spatial && !outputMode && compact.matches) document.body.append(view);
    view.hidden=false;
    toggle.setAttribute("aria-pressed","true");
    refreshTransformImage();
    draw();
    prepare();
    if (spatial) trackCamera();
    box.focus({preventScroll:true});
    revealUI(view);
  };
  $("endTransform").onclick=()=>{close();toggle.focus({preventScroll:true});};
  $("cancelTransform").onclick=()=>{
    if (!link) return;
    update(initial);
    $("endTransform").click();
  };
  function update(values) {
    let changed=false;
    for (const [key,value] of Object.entries(values)) {
      const input=$("placement-"+key);
      input.value=link.wrapEdges && (key==="x" || key==="y") && (value<0 || value>100)
        ? ((value%100)+100)%100 : value;
      if (link[key]===+input.value) continue;
      link[key]=+input.value;
      input.parentElement.querySelector(".precise-number").value=input.value;
      input.parentElement.querySelector("output").value=input.value+(key==="rotation"?"°":"%");
      changed=true;
    }
    if (changed) {
      if (drag && cache) {
        if (!pending) cancelUpgrade();
        pending=true;
      } else placementChange();
      draw();
    }
  }
  function pointer(ev,transform) {
    const rect=area.getBoundingClientRect();
    return transform.local(ev.clientX-rect.left,ev.clientY-rect.top);
  }
  area.addEventListener("focusin",()=>{if (link) draw();});
  area.onpointerdown=ev=>{
    if (drag || ev.button!==0 || !ev.isPrimary || !projection) return;
    const p=pointer(ev,projection);
    if (!p) return;
    ev.preventDefault();
    area.setPointerCapture(ev.pointerId);
    if (!cache || cache.rev!==job || !canPreviewPlacement(preview.dataset.view,meshState.mode) || (spatial && meshState.repeat!==1) || (outputMode && e.tile.checked)) {
      cache=null;
      prepare();
    }
    const {x,y,size,rotation}=link;
    drag={id:ev.pointerId,tool:ev.target.dataset.tool,start:{x,y,size,rotation},projection,
      px:p[0],py:p[1],angle:Math.atan2(p[1]-y,p[0]-x),
      distance:Math.max(.01,Math.hypot(p[0]-x,p[1]-y))};
    historyDragging=Symbol("placement");
    draw();
  };
  const wrap=n=>((n+540)%360)-180;
  function move(ev) {
    const {tool,start,px,py,angle,distance,projection}=drag;
    const p=pointer(ev,projection);
    if (!p) return;
    const dx=p[0]-start.x,dy=p[1]-start.y;
    if (tool==="rotate") {
      const step=ev.shiftKey?15:1;
      update({rotation:wrap(Math.round((start.rotation+(Math.atan2(dy,dx)-angle)*180/Math.PI)/step)*step)});
    } else if (tool==="size") update({size:start.size*Math.hypot(dx,dy)/distance});
    else {
      const x=p[0]-px,y=p[1]-py;
      const lock=axis || (ev.shiftKey ? (Math.abs(x)>Math.abs(y)?"x":"y") : null);
      update({x:start.x+(lock==="y"?0:x),y:start.y+(lock==="x"?0:y)});
    }
  }
  area.onpointermove=ev=>{
    if (drag?.id!==ev.pointerId) return;
    if (tap?.id===ev.pointerId && !drag.tool) return;
    drag.last=ev;
    move(ev);
  };
  area.onlostpointercapture=area.onpointerup=area.onpointercancel=ev=>{
    if (drag?.id!==ev.pointerId) return;
    if (ev.type==="pointercancel") update(drag.start);
    settle();
    drag=null;
    historyDragging=false;
    draw();
    historyCommit();
  };
  function lockAxis(key) {
    axis=axis===key ? null : key;
    if (drag?.last && !drag.tool) move(drag.last);
    draw();
  }
  for (const btn of locks) btn.onclick=()=>lockAxis(btn.dataset.lock);
  window.addEventListener("keydown",ev=>{
    if (!link || ev.ctrlKey || ev.metaKey || ev.altKey || document.querySelector("dialog[open]") ||
        ev.target.closest?.("input,textarea,select,[contenteditable=true]")) return;
    const key=ev.key.toLowerCase();
    if (key==="escape" || key==="enter") {
      if (key==="enter" && ev.target.closest?.("#transformBar button")) return;
      $(key==="escape"?"cancelTransform":"endTransform").click();
    } else if (key==="x" || key==="y") {
      if (!ev.repeat) lockAxis(key);
    } else if (ev.key.startsWith("Arrow")) {
      const step=(ev.shiftKey?10:1)*(["ArrowLeft","ArrowDown"].includes(ev.key)?-1:1);
      const tool=ev.target.dataset.tool;
      if (tool==="rotate") update({rotation:wrap(link.rotation+step)});
      else if (tool==="size") update({size:link.size+step});
      else if (ev.key==="ArrowLeft" || ev.key==="ArrowRight") {
        if (axis!=="y") update({x:link.x+step});
      } else if (axis!=="x") update({y:link.y-step});
    } else return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
  },true);
}
