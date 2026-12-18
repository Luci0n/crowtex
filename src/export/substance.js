"use strict";

// A linked bitmap graph. The source package and local publisher use the
// same graph, with fixed resource names and no external package dependencies.
const painterChannels = [
  ["albedo","baseColor","Base color","1 1 1 1"],
  ["normal","normal","Normal","0.5 0.5 1 1"],
  ["height","height","Height","0.5"],
  ["roughness","roughness","Roughness","0.5"],
  ["metallic","metallic","Metallic","0"],
  ["occlusion","ambientOcclusion","Ambient occlusion","1"],
  ["opacity","opacity","Opacity","0"],
  ["emission","emissive","Emissive","0 0 0 1"]
];

function painterGraph(name,channels,width=512,height=width) {
  // Native bitmap nodes prevent the cooker from baking a 256px intermediate.
  const exponent=n=>Math.max(0,Math.min(12,Math.ceil(Math.log2(n))));
  const nativeSize=exponent(width)+" "+exponent(height);
  const id="CrowTex_"+name.replace(/[^a-zA-Z0-9_]/g,"_").slice(0,55);
  const tag=(key,v)=>`<${key} v="${v}"/>`;
  let uid=100;
  const next=()=>++uid;
  const inputs=[],outputs=[],roots=[],resources=[],nodes=[];
  const param=(key,val,rel=0)=>"<parameter>"+tag("name",key)+tag("relativeTo",rel)+
    "<paramValue>"+val+"</paramValue></parameter>";
  const value=(type,v)=>tag("constantValue"+type,v);
  const layout=(x,y)=>"<GUILayout>"+tag("gpos",x+" "+y+" 0")+"</GUILayout>";
  function input(key,label,initial,group) {
    const color=initial.includes(" "),type=color?2048:256,fn=color?"get_float4":"get_float1";
    const options={default:initial.replaceAll(" ",";"),min:0,max:1,clamp:1,step:.01};
    inputs.push("<paraminput>"+tag("identifier",key)+tag("uid",next())+
      "<attributes>"+tag("label",label)+"</attributes>"+tag("type",type)+
      "<defaultValue>"+value(color?"Float4":"Float1",initial)+"</defaultValue>"+
      "<defaultWidget>"+tag("name",color?"color":"slider")+"<options>"+
      Object.entries(options).map(([k,v])=>"<option>"+tag("name",k)+tag("value",v)+"</option>").join("")+
      "</options></defaultWidget>"+tag("group",group)+"</paraminput>");
    const root=next();
    return "<dynamicValue>"+tag("rootnode",root)+"<paramNodes><paramNode>"+tag("uid",root)+
      tag("function",fn)+tag("type",type)+"<funcDatas><funcData>"+tag("name",fn)+
      "<constantValue>"+value("String",key)+"</constantValue></funcData></funcDatas></paramNode></paramNodes></dynamicValue>";
  }
  function links(ports) {
    if (!ports) return "";
    return "<connections>"+Object.entries(ports).map(([key,ref])=>"<connection>"+tag("identifier",key)+
      tag("connRef",ref.node)+tag("connRefOutput",ref.output)+"</connection>").join("")+"</connections>";
  }
  const masks=channels.filter(k=>/^layer([1-9]|1[0-6])_[A-Za-z0-9]{1,30}$/.test(k));
  const maskNodes=new Map();
  const spacing=384+masks.length*256;
  for (const [kind,usage,label,neutral] of painterChannels) {
    if (!channels.includes(kind)) continue;
    const y=outputs.length*spacing, color=neutral.includes(" ");
    const mode=param("colorswitch",value("Bool",color?1:0));
    const out=next();
    resources.push("<resource>"+tag("identifier",kind)+tag("uid",next())+tag("type","bitmap")+
      tag("format","png")+tag("filepath","maps/"+kind+".png")+"</resource>");
    function filter(x,dy,key,parameters,ports,isColor=color) {
      const node=next(),output=next();
      nodes.push("<compNode>"+tag("uid",node)+layout(x,y+dy)+"<compOutputs><compOutput>"+
        tag("uid",output)+tag("comptype",isColor?1:2)+"</compOutput></compOutputs>"+links(ports)+
        "<compImplementation><compFilter>"+tag("filter",key)+"<parameters>"+parameters+
        "</parameters></compFilter></compImplementation></compNode>");
      return {node,output};
    }
    const size=param("outputsize",value("Int2","0 0"),1);
    const bitmap=filter(0,0,"bitmap",param("bitmapresourcepath",value("String","pkg:///Resources/"+kind+"?dependency=1"))+
      param("outputsize",value("Int2",nativeSize))+mode+(kind==="height"?param("format",value("Int32",1)):""));
    const customize=kind==="albedo" || kind==="roughness";
    const group=customize && masks.length?"Base material":label;
    const fill=customize ? input(kind+"_color",kind==="albedo"?"Tint":"Target roughness",neutral,group)
      : value("Float4",color?neutral:[neutral,neutral,neutral,1].join(" "));
    const base=filter(0,160,"uniform",mode+param("outputcolor",fill)+size);
    const weight=input(kind+"_amount",customize?(kind==="albedo"?"Tint mix":"Override mix"):label+" strength",customize?"0":"1",group);
    let blend=filter(256,0,"blend",param("opacitymult",weight),customize?
      {destination:bitmap,source:base}:{destination:base,source:bitmap});
    // Each adjustment starts from the original composite. An untouched upper
    // layer restores the original pixels over adjustments to lower layers.
    if(customize) masks.forEach((mask,i)=>{
      const dy=320+i*256;
      if(!maskNodes.has(mask)) {
        resources.push("<resource>"+tag("identifier",mask)+tag("uid",next())+tag("type","bitmap")+
          tag("format","png")+tag("filepath","maps/"+mask+".png")+"</resource>");
        maskNodes.set(mask,filter(-256,dy,"bitmap",param("bitmapresourcepath",value("String","pkg:///Resources/"+mask+"?dependency=1"))+
          param("outputsize",value("Int2",nativeSize))+param("colorswitch",value("Bool",0)),null,false));
      }
      const [index,type]=mask.slice(5).split("_");
      const title="Layer "+index+" - "+type[0].toUpperCase()+type.slice(1);
      const key=mask+"_"+kind;
      const target=input(key+"_color",color?"Tint":"Target roughness",neutral,title);
      const amount=input(key+"_amount",color?"Tint mix":"Roughness mix","0",title);
      const solid=filter(0,dy,"uniform",mode+param("outputcolor",target)+size);
      const adjusted=filter(256,dy,"blend",param("opacitymult",amount),{destination:bitmap,source:solid});
      blend=filter(512,dy,"blend",param("opacitymult",value("Float1",1)),
        {destination:blend,source:adjusted,opacity:maskNodes.get(mask)});
    });
    nodes.push("<compNode>"+tag("uid",next())+layout(768,y)+links({inputNodeOutput:blend})+
      "<compImplementation><compOutputBridge>"+tag("output",out)+"</compOutputBridge></compImplementation></compNode>");
    outputs.push("<graphoutput>"+tag("identifier",usage.toLowerCase())+tag("uid",out)+
      "<attributes>"+tag("label",label)+"</attributes><usages><usage>"+tag("components","RGBA")+
      tag("name",usage)+"</usage></usages>"+tag("group","Material")+"</graphoutput>");
    roots.push("<rootOutput>"+tag("output",out)+tag("format",0)+tag("usertag","")+"</rootOutput>");
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<package>'+tag("identifier",id)+
    tag("formatVersion","1.1.0.202302")+tag("updaterVersion","1.1.0.202302")+tag("fileUID","0")+tag("versionUID",0)+
    "<dependencies><dependency>"+tag("filename","?himself")+tag("uid",1)+tag("type","package")+
    tag("fileUID",0)+tag("versionUID",0)+"</dependency></dependencies><content><group>"+tag("uid",2)+
    tag("identifier","Resources")+"<content>"+resources.join("\n")+"</content></group><graph>"+
    tag("identifier",id)+tag("uid",3)+"<attributes>"+tag("label",id.replaceAll("_"," "))+tag("category","CrowTex")+
    "</attributes><paraminputs>"+inputs.join("\n")+"</paraminputs><graphOutputs>"+outputs.join("\n")+
    "</graphOutputs><compNodes>"+nodes.join("\n")+"</compNodes><baseParameters>"+
    param("outputsize",value("Int2","0 0"),1)+"</baseParameters><root><rootOutputs>"+roots.join("")+
    "</rootOutputs></root></graph></content></package>";
}

if (typeof module!=="undefined" && module.exports) module.exports={painterGraph,painterChannels};

function initPainterExport() {
  const select=$("materialFormat");
  if (document.querySelector("script[data-painter]")) select.add(new Option("Substance 3D Painter (.sbsar)","sbsar"));
  select.onchange=()=>{
    const available=genActive && !!motionKind(projectGenerator());
    for (const opt of select.querySelectorAll('[value="sheets"],[value="sequence"],[value="gif"],[value="webp"]')) opt.hidden=opt.disabled=!available;
    if (!available && animationFormat()) select.value="maps";
    const maps=select.value==="maps" || animationFormat(),source=select.value==="source";
    $("animationOptions").hidden=!animationFormat();
    const single=select.value==="gif" || select.value==="webp";
    for(const el of $("mapZipOptions").querySelectorAll(".map-export-grid,.map-export-actions,#animationZipHelp")) el.hidden=single;
    $("animationMapField").hidden=$("animationLoopField").hidden=!single;
    $("animationQualityField").hidden=select.value!=="webp";
    $("animationColorsField").hidden=select.value!=="gif";
    $("staticMapHelp").hidden=animationFormat();
    syncMapExport();
    $("mapZipOptions").hidden=!maps;
    $("painterOptions").hidden=maps;
    $("painterProjectField").hidden=!source;
    $("painterLayersField").hidden=!genActive || !projectGenerator().layers.some(l=>l.enabled);
    $("painterLayerHelp").hidden=$("painterLayersField").hidden || !$("painterLayers").checked;
    $("painterDescription").textContent=source
      ? "Unzip, open the .sbs in Substance 3D Designer and publish as .sbsar for Painter. Includes the linked textures."
      : "Import the .sbsar as a base material in Painter. Uses the local Designer installation.";
    $("painterDownload").textContent=source?"Export Designer ZIP":"Export .sbsar";
  };
  $("painterLayers").onchange=select.onchange;
  $("painterDownload").onclick=exportPainter;
}

async function painterFiles(maps) {
  const files=[];
  for(const [kind] of painterChannels) {
    if(kind==="opacity" && !maps.source.alpha.some(a=>a<255)) continue;
    if(kind==="emission" && !sampleScalar(maps,"emission").some(Boolean)) continue;
    const data=kind==="albedo"?await pngBytes(result):await mapPNGBytes(maps,kind);
    files.push(["maps/"+kind+".png",data]);
  }
  return files;
}

async function painterMasks(g,w,h) {
  const size=source.width;
  let masks;
  if(typeof Worker!=="undefined" && typeof OffscreenCanvas!=="undefined") {
    ({masks}=await renderBand(g,size,0,size,false,undefined,null,true));
  } else {
    const surface=makeSurfaceBuffers(size);
    surface.layerMasks=g.layers.map(l=>l.enabled?new Uint8Array(size*size):null);
    makeProcedural(g,size,surface);
    masks=surface.layerMasks;
  }
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(size,size),data=image.data;
  const output=size===w && size===h?canvas:document.createElement("canvas");
  if(output!==canvas) {
    output.width=w;output.height=h;
    output.getContext("2d").imageSmoothingEnabled=e.filter.value==="smooth";
  }
  const files=[];
  for(let i=0;i<masks.length;i++) {
    const mask=masks[i];
    if(!mask?.some(Boolean)) continue;
    for(let j=0,k=0;j<mask.length;j++,k+=4) {
      data[k]=data[k+1]=data[k+2]=mask[j];
      data[k+3]=255;
    }
    ctx.putImageData(image,0,0);
    if(output!==canvas) output.getContext("2d").drawImage(canvas,0,0,w,h);
    const type=g.layers[i].type.replace(/[^a-zA-Z0-9]/g,"").slice(0,30);
    files.push(["maps/layer"+(i+1)+"_"+type+".png",await pngBytes(output)]);
    masks[i]=null;
  }
  return files;
}

async function exportPainter() {
  if(mapExportBusy) return;
  const select=$("materialFormat"),button=$("painterDownload"),status=$("painterStatus");
  const source=select.value==="source",includeProject=source && $("painterProject").checked;
  mapExportBusy=button.disabled=select.disabled=true;
  syncMapExport();
  status.textContent="Preparing native maps...";
  try {
    if(!await ensureFullRender()) throw Error("Full render interrupted. Try again after editing.");
    const name=filename.replace(/[^a-zA-Z0-9_-]/g,"_").slice(0,55) || "Material";
    const layered=genActive && $("painterLayers").checked && projectGenerator().layers.some(l=>l.enabled);
    const revision=job;
    const files=await painterFiles(getMaps());
    if(revision!==job) throw Error("Material changed. Export again.");
    if(layered) {
      status.textContent="Preparing layer masks...";
      files.push(...await painterMasks(projectGenerator(),result.width,result.height));
      if(revision!==job) throw Error("Material changed. Export again.");
    }
    if(source) {
      const channels=files.map(([path])=>path.slice(5,-4));
      files.push([name+".sbs",new TextEncoder().encode(painterGraph(name,channels,result.width,result.height))]);
      if(includeProject) files.push([name+".crowtex",new Uint8Array(await (await projectBlob()).arrayBuffer())]);
      download(makeMaterialZip(files),name+"-Designer.zip");
    } else {
      status.textContent="Publishing with Substance 3D Designer...";
      const response=await fetch("/__painter/"+name,{
        method:"POST",headers:{"Content-Type":"application/zip"},body:makeMaterialZip(files)
      });
      if (!response.ok) throw Error("Could not publish this material. Export the Designer ZIP to publish manually.");
      download(await response.blob(),name+".sbsar");
    }
    status.textContent="";
    $("exportDialog").close();
    notify("Substance material export started");
  } catch(error) {
    status.textContent=error.message;
  } finally {
    mapExportBusy=button.disabled=select.disabled=false;
    syncMapExport();
  }
}
