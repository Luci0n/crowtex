"use strict";

// One partition describes placement only. Traces and solder mask cross region
// boundaries. These are visual arrangements, not electrical netlists.
const boardParts={
  chip:"Controller IC", die:"GPU and memory", socket:"CPU socket", memory:"Memory chips",
  dimm:"DIMM slots", slot:"Expansion slots", phases:"Power stages", cans:"Capacitors",
  coil:"Tuning coils", transformer:"Transformer", shield:"RF shield", sensor:"Image sensor",
  ribbon:"Flex connector", header:"Pin header", ports:"I/O ports", fingers:"Gold contacts",
  crystal:"Quartz oscillator", fuse:"Cartridge fuse", dip:"DIP switches", cell:"Coin cell",
  cooler:"Finned heatsink", trimmer:"Trim potentiometer", diode:"Axial diodes",
  relay:"Relay bank", smd:"Passives", blank:"Bare board"
};
const boardLayouts={
  pcbDesktop:[["ports",0,0,16,58],["phases",16,0,52,16],["socket",16,16,52,42],["dimm",68,0,32,58],
    ["slot",0,58,68,42],["chip",68,58,19,27],["cell",87,58,13,27],["header",68,85,32,15]],
  pcbGraphics:[["ports",0,0,14,100],["die",14,0,60,69],["phases",74,0,26,69],
    ["fingers",14,69,60,31],["cans",74,69,26,31]],
  pcbProcessor:[["smd",0,0,100,16],["phases",0,16,17,68],["socket",17,16,66,68],
    ["cans",83,16,17,68],["header",0,84,100,16]],
  pcbRadio:[["coil",0,0,62,23],["shield",62,0,38,45],["chip",0,23,34,45],["trimmer",34,23,28,23],["crystal",34,46,28,22],
    ["cans",62,45,38,23],["transformer",0,68,37,32],["cans",37,68,36,32],["ports",73,68,27,32]],
  pcbDisc:[["ports",0,0,68,18],["header",68,0,32,18],["memory",0,18,22,56],["chip",22,18,56,56],
    ["phases",78,18,22,56],["ribbon",0,74,52,26],["crystal",52,74,26,26],["cans",78,74,22,26]],
  pcbCamera:[["ribbon",0,0,56,17],["shield",56,0,44,39],["sensor",0,17,56,56],
    ["chip",56,39,44,34],["smd",0,73,35,27],["ribbon",35,73,45,27],["ports",80,73,20,27]],
  pcbVehicle:[["header",0,0,54,23],["header",54,0,46,23],["phases",0,23,20,77],["chip",20,23,45,48],
    ["relay",65,23,35,48],["memory",20,71,24,29],["dip",44,71,21,29],["cans",65,71,35,29]],
  pcbPower:[["fuse",0,0,26,22],["coil",26,0,42,22],["cans",68,0,32,49],["transformer",0,22,39,49],
    ["chip",39,22,29,27],["relay",39,49,61,22],["cans",0,71,34,29],["diode",34,71,24,29],["header",58,71,42,29]],
  pcbTV:[["ports",0,0,19,100],["shield",19,0,33,32],["ports",52,0,48,32],["cooler",19,32,48,48],
    ["memory",67,32,33,26],["phases",67,58,33,22],["ribbon",19,80,81,20]],
  pcbCustom:[["blank",0,0,100,100]]
};

function boardCount(type,w,h,k,turn=false) {
  const L=(turn?Math.min(w,h):Math.max(w,h))*.91,D=(turn?Math.max(w,h):Math.min(w,h))*k;
  const defaults={diode:4,dip:6,cooler:13,dimm:4,slot:3,phases:6,memory:4,relay:3,cans:5,coil:2,smd:8,
    ports:Math.max(2,Math.round(L/123)),header:Math.min(36,Math.floor(L/14)),
    ribbon:Math.min(56,Math.floor(L/14)),fingers:Math.min(64,Math.floor(L/14))};
  return defaults[type] ?? clamp(Math.round(D/9),6,type==="shield"?24:32);
}

function makeBoardSampler(g,W,base,accent,gap,p) {
  // Board space is 1000 units square. Bin analytic shapes once per render,
  // keeping full precision for high-resolution exports and row workers.
  let bins=Array.from({length:1600},()=>[]);
  const aa=Math.min(5,540*Math.max(g.cols,g.rows)/W);
  const silk=[222,223,203],tin=[176,181,176],gold=[214,165,65],black=[30,33,36],steel=[98,107,111];
  const tone=(color,k)=>color.map(c=>c*k);
  const mask=tone(base,.8), trace=base.map((v,i)=>v*1.06+accent[i]*.085);
  let seq=0;
  const rand=()=>hash2(seq++,79,g.seed);
  const bin=x=>clamp(Math.floor(x/25),0,39);
  function stamp(x,y,w,h,c,z=0,m=0,r=0,angle=0) {
    const cos=Math.cos(angle),sin=Math.sin(angle);
    const a=w*.5,b=h*.5,dx=Math.abs(a*cos)+Math.abs(b*sin)+9,dy=Math.abs(b*cos)+Math.abs(a*sin)+9;
    const shape={x,y,a,b,c,z,m,r:Math.min(r,a,b),cos,sin};
    for(let j=bin(y-dy);j<=bin(y+dy);j++)
      for(let i=bin(x-dx);i<=bin(x+dx);i++) {
        // Reject bins outside a diagonal trace's narrow footprint.
        if(angle && Math.abs((j*25+12.5-y)*cos-(i*25+12.5-x)*sin)>b+27) continue;
        bins[j*40+i].push(shape);
      }
    return shape;
  }
  const disk=(x,y,d,c,z,m)=>stamp(x,y,d,d,c,z,m,d/2);
  function path(x,y,X,Y,w,c,z=.002,m=0) {
    stamp((x+X)/2,(y+Y)/2,Math.hypot(X-x,Y-y)+w,w,c,z,m,w/2,Math.atan2(Y-y,X-x));
  }
  function outline(x,y,w,h,c=silk) {
    for(const s of [-1,1]) {
      stamp(x+s*w/2,y,1.6,h,c,.005);
      stamp(x,y+s*h/2,w,1.6,c,.005);
    }
  }
  function via(x,y,k=1) {
    disk(x,y,6*k,tone(gold,.85),.006,.74);
    disk(x,y,3.4*k,gap,.007);
  }
  const plan=panelLayout(g);
  const profile=p[17] || ({pcbGraphics:5,pcbCamera:4,pcbPower:6,pcbVehicle:3,pcbTV:4,
    pcbRadio:2,pcbDisc:3,pcbProcessor:2})[g.surfacePattern] || 1;
  const size=34+.8*(p[18]??50), hole=6+p[2]*.15;
  // Distances are positive on laminate. Share the profile across packing,
  // copper clearances, routed edges and the export alpha channel.
  function boundary(x,y) {
    const a=Math.min(x,1000-x)-12,b=Math.min(y,1000-y)-12;
    let d=Math.min(a,b);
    if(profile===2 && a<size && b<size) d=size-Math.hypot(size-a,size-b);
    if(profile===3) d=Math.min(d,(a+b-size*.79)*Math.SQRT1_2);
    if(profile===4) d=Math.min(d,Math.hypot(Math.max(0,a-size*.44),y-490)-size*.56);
    if(profile===5) d=Math.min(d,Math.max(x-186,988-size*.84-y),Math.max(754-x,y-12-size*.84));
    if(profile===6) d=Math.min(d,Math.hypot(a-25,Math.max(0,Math.abs(y-500)-size*1.8))-10);
    return d;
  }
  const mounts=[];
  if(p[2]) for(const i of [-1,1]) for(const j of [-1,1]) {
    const inset=Math.max(40,14+hole*1.55)+(profile===3?size*.4:profile===2?size*.3:0);
    const step=profile===5 && i!==j?size*.84:0;
    mounts.push([500+i*(500-inset),500+j*(500-inset-step)]);
  }
  function clearance(x,y) {
    let d=boundary(x,y);
    for(const [u,v] of mounts) if(Math.abs(x-u)<60 && Math.abs(y-v)<60)
      d=Math.min(d,Math.hypot(x-u,y-v)-hole*1.52);
    return d;
  }
  const rects=plan.map(([type,u,v,width,height,settings={}])=>{
    let l=40+9.2*u,r=l+width*9.2,t=40+9.2*v,b=t+height*9.2;
    if((profile===4 && b>490-size*.56 && t<490+size*.56) || (profile===6 && b>480-size*1.8 && t<520+size*1.8)) {
      const margin=profile===4?size+20:56;
      if(!u) l+=Math.min(margin-l,width*4);
      if(u+width===100) r-=Math.min(margin-40,width*4);
    }
    if(profile===5) {
      if(!v && r>754) t+=Math.min(size*.84,height*4);
      if(v+height===100 && l<186 && type!=="fingers") b-=Math.min(size*.84,height*4);
    }
    if((!u || u+width===100) && (!v || v+height===100) && profile!==1) {
      const margin=Math.min(height*2.6,(profile===3?size*.4:profile===2?size*.3:0)+hole*1.45);
      if(!v) t+=margin;
      if(v+height===100) b-=margin;
    }
    return {type,x:(l+r)/2,y:(t+b)/2,w:r-l,h:b-t,settings};
  });
  // Single-stroke silkscreen and laser markings. Ink follows its substrate
  // without changing the height field or casting contact shadows.
  const font={
    0:"100104154554514010",1:"112025",2:"011040515223051555",3:"005022425354451504",
    4:"45400353",5:"50000212425354451504",6:"504010010415455453421203",
    7:"005015",8:"120110405152421203041545545342",9:"0545545140100102124251",
    A:"052055/1343",B:"050040515242024253544505",C:"5140100104154554",
    D:"05003051543505",E:"50000555/0242",F:"500005/0242",G:"51401001041545545333",
    H:"0005/5055/0252",I:"0040/2025/0545",J:"5054451504",K:"0005/50032355",
    L:"000555",M:"0500235055",N:"05005550",O:"100104154554514010",P:"05004051524303",
    Q:"100104154554514010/3355",R:"05004051524303/2355",S:"5140100102124354451504",
    T:"0050/2025",U:"000415455450",V:"002550",W:"0015234550",X:"0055/5005",
    Y:"002350/2325",Z:"00500555","-":"0252",".":"2425","+":"0252/2024"
  };
  function print(str,x,y,size,color) {
    if(size<aa*.42) return;
    for(let i=0;i<str.length;i++) for(const line of (font[str[i]]||"").split("/")) {
      for(let j=2;j<line.length;j+=2) {
        const px=k=>x+(4*i+line[k]*.58)*size,py=k=>y+line[k]*size;
        path(px(j-2),py(j-1),px(j),py(j+1),size*.52,color,0,-1);
      }
    }
  }
  const products=["https://luci0n.github.io/crowtex/","https://luci0n.github.io/crowpsx/"];
  let codeIndex=0;
  function matrix(x,y,d) {
    const link=p[19]===4 ? g.qrLink : products[p[19] ? p[19]-1 : codeIndex++%2];
    if(!link || link.length>256) return;
    const scale=d/Math.max(g.cols,g.rows);
    const label=stamp(x,y,scale*g.cols,scale*g.rows,silk,0,-1);
    label.qr=boardQrModules(link);
  }
  function screw(x,y,d) {
    disk(x,y,d*1.14,gap,.117,.5);
    disk(x,y,d,tin,.14,.91);
    disk(x,y,d*.62,steel,.141,.77);
    const phase=hash2(Math.floor(x),Math.floor(y),g.seed)*Math.PI;
    for(let i=0;i<3;i++) stamp(x,y,d*.55,d*.23,gap,.129,.45,.3,phase+i*Math.PI/3);
  }
  // Build copper beneath the packages after their exact land positions are known.
  // Ports carry an outward direction so the first segment leaves each pad square.
  const pins=[],zones=[];
  let owner=0;
  function pin(x,y,nx,ny,reach,small=false) {
    pins.push({x,y,nx,ny,reach,small,owner:small?-1:owner});
  }
  function routeBoard() {
    const density=p[4]/24, width=.72+p[0]*.019;
    const parts=bins;
    bins=Array.from({length:1600},()=>[]);
    const holes=[],used=new Set();
    // Conservative one-unit routing grid. Reserve package bodies, drill
    // lands and previous tracks before trying the next bundle of pads.
    const busy=new Uint8Array(1000000),seen=new Set();
    for(const bucket of parts) for(const s of bucket) {
      if(s.z<.052 || s.m<0 || seen.has(s)) continue;
      seen.add(s);
      const dx=Math.abs(s.cos)*s.a+Math.abs(s.sin)*s.b;
      const dy=Math.abs(s.cos)*s.b+Math.abs(s.sin)*s.a;
      const l=Math.max(0,Math.floor(s.x-dx)),r=Math.min(1000,Math.ceil(s.x+dx));
      for(let j=Math.max(0,Math.floor(s.y-dy));j<Math.min(1000,s.y+dy);j++)
        busy.fill(1,j*1000+l,j*1000+r);
    }
    // Reserve the lead-in under each pad up to its breakout point.
    for(const a of pins) for(let j=0;j<a.reach-3;j++) {
      const u=Math.round(a.x+j*a.nx),v=Math.round(a.y+j*a.ny);
      if(u>=0 && u<1000 && v>=0 && v<1000) busy[v*1000+u]=1;
    }
    function track(points,w,pad=0) {
      const radius=Math.ceil(w*.5),end=points.length-2;
      for(let i=0;i<end;i+=2) {
        const x=points[i],y=points[i+1],dx=points[i+2]-x,dy=points[i+3]-y;
        const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
        for(let j=0;j<=steps;j++) {
          const u=Math.round(x+dx*j/steps),v=Math.round(y+dy*j/steps);
          const r=i===end-2 && j===steps ? Math.max(pad,radius):radius;
          if(clearance(u,v)<r+2) return false;
          for(let row=v-r;row<=v+r;row++) for(let col=u-r;col<=u+r;col++)
            if(busy[row*1000+col]) return false;
        }
      }
      for(let i=0;i<end;i+=2) {
        const x=points[i],y=points[i+1],dx=points[i+2]-x,dy=points[i+3]-y;
        const steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dy)));
        if(!steps) continue;
        path(x,y,x+dx,y+dy,w,trace);
        for(let j=0;j<=steps;j++) {
          const k=Math.round(x+dx*j/steps)+1000*Math.round(y+dy*j/steps);
          const r=i===end-2 && j===steps ? Math.max(pad,radius):radius;
          for(let row=k-r*1000;row<=k+r*1000;row+=1000) busy.fill(2,row-r,row+r+1);
        }
      }
      return true;
    }
    // Prefer facing pads in adjacent banks. Route the offset at 45 degrees.
    // Spare leads escape to plated vias rather than ending on bare laminate.
    const buckets=new Map();
    for(const a of pins) {
      const key=Math.floor(a.x/100)+16*Math.floor(a.y/100);
      if(!buckets.has(key)) buckets.set(key,[]);
      buckets.get(key).push(a);
    }
    for(const a of pins) {
      if(used.has(a) || a.small) continue;
      const x=a.x+a.nx*a.reach,y=a.y+a.ny*a.reach;
      const w=width*(.86+hash2(Math.round(a.x),Math.round(a.y),g.seed)*.22);
      const targets=[];
      for(let j=0;j<=3;j++) {
        const k=Math.floor((x+a.nx*100*j)/100)+16*Math.floor((y+a.ny*100*j)/100);
        for(const side of [-1,0,1]) {
          const group=buckets.get(k+side*(a.nx?16:1));
          if(!group) continue;
          for(const b of group) {
            if(a.owner===b.owner || used.has(b) || a.nx!==-b.nx || a.ny!==-b.ny) continue;
            const dx=b.x+b.nx*b.reach-x,dy=b.y+b.ny*b.reach-y;
            const forward=dx*a.nx+dy*a.ny,lateral=Math.abs(dx*a.ny-dy*a.nx);
            if(forward<lateral*1.6+2 || forward>105+density*260) continue;
            const cost=forward+4*lateral+(b.small?44:0);
            targets.push({b,cost,forward,lateral});
          }
        }
      }
      targets.sort((a,b)=>a.cost-b.cost);
      attempts: for(const {b,forward,lateral} of targets.slice(0,5)) {
        const u=b.x+b.nx*b.reach,v=b.y+b.ny*b.reach;
        const spare=forward-lateral;
        // Slide the dogleg along the run, then try a parallel bypass.
        for(const ratio of [.5,.16,.84,0,1]) {
          const lead=spare*ratio,tail=spare-lead;
          if(track([x,y,x+a.nx*lead,y+a.ny*lead,u-a.nx*tail,v-a.ny*tail,u,v],w)) {
            used.add(a);used.add(b);break attempts;
          }
          if(!lateral) break;
        }
        for(const off of [10,-10,24,-24]) {
          const du=x+a.nx*Math.abs(off)+a.ny*off,dv=y+a.ny*Math.abs(off)+a.nx*off;
          const last=Math.abs((u-du)*a.ny+(v-dv)*a.nx);
          if(forward>last+Math.abs(off)+3 && track([x,y,du,dv,u-last*a.nx,v-last*a.ny,u,v],w)) {
            used.add(a);used.add(b);break attempts;
          }
        }
      }
    }
    for(const a of pins) {
      if(used.has(a)) continue;
      const roll=hash2(Math.floor(a.x),Math.floor(a.y),g.seed+81);
      const w=a.small?width*.66:width;
      const x=a.x+a.nx*a.reach,y=a.y+a.ny*a.reach;
      for(let len=a.small?3:5+Math.floor(roll*5)*density*8;len>=2;len=Math.max(1,Math.floor(len*.6))) {
        const X=x+len*a.nx,Y=y+len*a.ny;
        if(track([x,y,X,Y],w,a.small?2:3)) {
          holes.push([X,Y,a.small?.42:.65]);used.add(a);break;
        }
      }
    }
    for(const a of used) path(a.x,a.y,a.x+a.nx*a.reach,a.y+a.ny*a.reach,a.small?width*.66:width,trace);
    for(const hole of holes) via(...hole);
    for(let i=0;i<bins.length;i++) bins[i]=bins[i].concat(parts[i]);
  }

  // Place short banks in clear channels around the IC body and its lead rows.
  // Reserve space for each complete bank before emitting any individual pads.
  function populate() {
    const taken=new Uint8Array(250*250);
    function cell(x,y,w,h,mark) {
      const l=Math.floor((x-w/2)/4),r=Math.floor((x+w/2)/4);
      const t=Math.floor((y-h/2)/4),b=Math.floor((y+h/2)/4);
      if(!mark && (l<6||r>243||t<6||b>243)) return false;
      for(let j=Math.max(0,t);j<=Math.min(249,b);j++)
        for(let i=Math.max(0,l);i<=Math.min(249,r);i++) {
          if(mark) taken[j*250+i]=1;
          else if(taken[j*250+i] || clearance(i*4+2,j*4+2)<7) return false;
        }
      return true;
    }
    const visited=new Set();
    for(const bucket of bins) for(const s of bucket) {
      if(visited.has(s)) continue;
      visited.add(s);
      cell(s.x,s.y,2*(Math.abs(s.cos)*s.a+Math.abs(s.sin)*s.b),
        2*(Math.abs(s.cos)*s.b+Math.abs(s.sin)*s.a),true);
    }
    const density=p[12]/100;
    for(const z of zones) {
      if(!density) continue;
      // Small transistor and regulator packages occupy larger gaps. Their
      // exposed feet are registered with the same router as the main ICs.
      for(let j=0;j<Math.floor(z.w*z.h*density/3100);j++) {
        const x=z.x+(rand()-.5)*z.w*.97,y=z.y+(rand()-.5)*z.h*.97;
        const turn=rand()>.5, n=rand()>.57?3:2, k=.72+rand()*.51;
        const w=(turn?32:28)*k,h=(turn?28:32)*k;
        if(!cell(x,y,w,h,false)) continue;
        cell(x,y,w,h,true);
        owner++;
        for(const side of [-1,1]) {
          const count=side<0 && n===2?1:n;
          for(let m=0;m<count;m++) {
            const a=(m-(count-1)/2)*7*k,b=side*10*k;
            const u=x+(turn?b:a),v=y+(turn?a:b);
            stamp(u,v,(turn?10:4)*k,(turn?4:10)*k,tin,.046,.82,.6);
            stamp(u,v,(turn?5:3)*k,(turn?3:5)*k,steel,.064,.75,.3);
            pin(u,v,turn?side:0,turn?0:side,6*k);
          }
        }
        packageFace(x,y,(turn?15:23)*k,(turn?23:15)*k,black,.089);
        print(n===3?"A7":"J3",x-4*k,y-3*k,k,tin);
      }
      for(let i=0;i<Math.ceil(z.w*z.h/(z.body?350:920)*density);i++) {
        const side=rand()<.5?-1:1, vertical=rand()<.5;
        const gap=vertical?z.w:z.h, along=vertical?z.h:z.w;
        const dist=Math.min(gap*.48,z.body*.5+19+rand()**1.7*gap*.42);
        const pos=(rand()-.5)*along*.95;
        const x=z.x+(vertical?side*dist:pos),y=z.y+(vertical?pos:side*dist);
        const n=2+Math.floor(rand()*5), k=.41+rand()*.29;
        const w=vertical?k*23:k*12*n,h=vertical?k*12*n:k*23;
        if(!cell(x,y,w,h,false)) continue;
        cell(x,y,w,h,true);
        const ceramic=rand()<.63;
        for(let j=0;j<n;j++) {
          const d=(j-(n-1)/2)*k*12;
          if(n>3 && rand()<.15) continue;
          passive(x+(vertical?0:d),y+(vertical?d:0),k,!vertical,ceramic);
        }
      }
    }
  }
  function passive(x,y,k,vertical=false,ceramic=rand()<.5) {
    const color=ceramic?[161,119,74]:black;
    const part=(a,w,h,c,z,m)=>stamp(x+(vertical?0:a*k),y+(vertical?a*k:0),k*w,k*h,c,z,m,k*.8,vertical?Math.PI/2:0);
    for(const sign of [-1,1]) {
      pin(x+(vertical?0:sign*7.7*k),y+(vertical?sign*7.7*k:0),vertical?0:sign,vertical?sign:0,5*k,true);
      part(sign*7.7,8,9,steel,.015,.78);
      part(sign*7.3,6.8,7.8,tin,.033,.87);
      part(sign*6,3.8,7.4,silk,.047,.78);
    }
    part(0,10,7.6,color,.048,.03);
    if(!ceramic && k>.85) part(0,1.4,5,steel,0,-1);
  }
  function packageFace(x,y,w,h,c,z) {
    const d=Math.min(w,h), edge=d*.026;
    stamp(x,y,w,h,tone(c,.55),z-.022,.03,edge);
    stamp(x,y,w-edge*2,h-edge*2,c,z,.03,edge);
    disk(x-w*.395,y-h*.395,d*.056,tone(c,.46),z-.005,.04);
    if(d<27) return;
    const k=Math.min(3,d*.017), lot=Math.floor(1000+rand()*8999), ink=[149,155,151];
    print("CT"+lot+"A",x-w*.296,y-h*.18,k,ink);
    print("Q"+Math.floor(rand()*899+100)+" "+lot,x-w*.296,y-h*.18+k*8,k*.76,tone(ink,.82));
    if (d>67) {
      print("TW "+Math.floor(rand()*89999+10000),x-w*.296,y+h*.16,k*.65,steel);
      matrix(x+w*.195,y+h*.176,d*.29);
      for(const sx of [-1,1]) for(const sy of [-1,1]) {
        if(sx+sy===-2) continue;
        disk(x+sx*w*.39,y+sy*h*.39,d*.078,tone(c,.84),z-.002,.03);
      }
    }
  }
  function chip(x,y,w,h,n,c,quad=true) {
    outline(x,y,w+29,h+29);
    for(const side of [-1,1]) for(let i=0;i<n;i++) {
      const t=((i+.5)/n-.5)*.89;
      function lead(vertical) {
        const pitch=(vertical?w:h)*.89/n, reach=(vertical?h:w)/2;
        const pad=(offset,l,b,color,z)=>stamp(x+(vertical?t*w:side*(reach+offset)),
          y+(vertical?side*(reach+offset):t*h),l,b*pitch,color,z,.86,.72,vertical?Math.PI/2:0);
        pin(x+(vertical?t*w:side*(reach+8)),y+(vertical?side*(reach+8):t*h),vertical?0:side,vertical?side:0,11);
        pad(8,17,.66,steel,.015);
        pad(8,14,.53,tin,.031);
        pad(6,7,.39,[122,126,119],.048);
        pad(2,6,.38,[201,201,191],.064);
      }
      lead(false);
      if(quad) lead(true);
    }
    packageFace(x,y,w,h,c,.113);
  }
  let ref=0;
  for(const {type,x,y,w,h,settings:s} of rects) {
    if(type==="blank") continue;
    const c=s.base?hexRGB(s.base):black, trim=s.accent?hexRGB(s.accent):accent;
    const k=.54+(s.width??p[6])*.0039, wide=s.turn ? w<=h : w>h;
    const L=(wide?w:h)*.91,D=(wide?h:w)*k;
    const prefix=({cell:"BT",dip:"SW",trimmer:"RV",crystal:"Y",diode:"D",cooler:"HS",fuse:"F",cans:"C",coil:"L",header:"J",ports:"J",smd:"R",phases:"Q",ribbon:"J",transformer:"T"})[type] || "U";
    print(prefix+(++ref),x-w*.41,y-h*.446,1.89,silk);
    const count=s.count??boardCount(type,w,h,k,s.turn);
    // Rows follow the long dimension of a region.
    const place=(a,b,l,d,col,z,m=0,r=1)=>wide?stamp(x+a,y+b,l,d,col,z,m,r):stamp(x+b,y+a,d,l,col,z,m,r);
    const at=(i,n)=>((i+.5)/n-.5)*L;
    owner++;
    const land=(a,b,side,reach)=>pin(x+(wide?a:b),y+(wide?b:a),wide?0:side,wide?side:0,reach);
    const chipArea=["chip","die","sensor","socket","phases","memory"].includes(type);
    zones.push({x,y,w,h,body:chipArea?D:0});
    if(!chipArea) {
      // Also populate the narrow margins beside connectors and power banks.
      for(let j=0;j<Math.floor((w+h)*p[12]*.00026);j++) {
        const a=(rand()-.5)*L,b=(rand()<.5?1:-1)*(wide?h:w)*.466;
        via(x+(wide?a:b),y+(wide?b:a),.73);
      }
    }
    if(["dip","cooler","fuse","cell","crystal","trimmer","diode"].includes(type)) {
      const dot=(a,b,d,col,z,m=0)=>disk(x+(wide?a:b),y+(wide?b:a),d,col,z,m);
      const d=Math.min(L,D);
      if(type==="dip") {
        const l=Math.min(L,d*count*.33),pitch=l/count;
        place(0,0,l,d*.78,c,.12,0,4);
        place(0,0,l*.98,d*.72,s.accent?trim:[147,39,31],.132,0,3);
        for(let i=0;i<count;i++) {
          const a=at(i,count)*l/L;
          for(const side of [-1,1]) {
            place(a,side*d*.45,pitch*.42,d*.18,tin,.045,.83);
            land(a,side*d*.48,side,d*.08);
          }
          place(a,0,pitch*.67,d*.41,black,.127);
          const shift=(rand()<.5?-1:1)*d*.103;
          place(a,shift,pitch*.56,d*.19,silk,.17);
          for(let j=-1;j<=1;j++) place(a,shift+j*d*.045,pitch*.42,d*.009,tin,.173);
          print(String(i+1),x+(wide?a:d*.26),y+(wide?d*.26:a),Math.min(d*.015,pitch*.066),silk);
        }
      } else if(type==="cooler") {
        place(0,0,L,d,c,.105,.59,5);
        for(let i=0;i<count;i++) {
          const a=at(i,count),pitch=L/count;
          place(a,0,pitch*.53,d*.98,tone(c,1.8),.19,.73);
          place(a-pitch*.14,0,pitch*.16,d*.97,tin,.202,.86);
        }
        for(const side of [-1,1]) {
          dot(side*L*.39,side*d*.39,d*.086,black,.204);
          dot(side*L*.39,side*d*.39,d*.064,tin,.221,.78);
          place(side*L*.39,side*d*.39,d*.043,3,steel,.215);
        }
      } else if(type==="cell") {
        dot(0,0,d,c,.095);
        for(const side of [-1,1]) {
          place(0,side*d*.49,d*.21,d*.12,tin,.056,.82);
          land(0,side*d*.52,side,d*.055);
        }
        dot(0,0,d*.89,steel,.132,.82);
        dot(0,0,d*.83,tin,.146,.77);
        dot(0,0,d*.75,[154,162,161],.15,.68);
        print("CR2032",x-d*.25,y-d*.09,d*.014,steel);
        print("+",x-d*.045,y+d*.084,d*.023,steel);
        place(0,-d*.397,d*.22,d*.21,tin,.165,.92);
        place(0,-d*.395,d*.12,d*.12,steel,.17,.76);
      } else if(type==="trimmer") {
        // Top-adjust cermet package. The wiper exits opposite the two ends of the track.
        const size=d*.69,body=s.accent?trim:[25,83,124],rotor=s.base?c:[216,210,181];
        const angle=rand()*Math.PI, axis=wide?angle:Math.PI/2-angle;
        const part=(a,b,l,h,col,z,m=0,r=0)=>place(a*size,b*size,l*size,h*size,col,z,m,r*size);
        const ring=(diam,col,z,m=0)=>dot(0,0,diam*size,col,z,m);
        for(const [a,side] of [[-.302,1],[.302,1],[0,-1]]) {
          part(a,side*.49,.19,.26,tone(tin,.76),.031,.75,.034);
          part(a,side*.486,.142,.218,tin,.046,.79,.03);
          part(a,side*.46,.094,.186,steel,.061,.85,.014);
          part(a,side*.496,.09,.059,tone(tin,1.18),.067,.82,.012);
          land(a*size,side*.56*size,side,size*.09);
        }
        part(0,0,1,.86,tone(body,.48),.093,0,.074);
        part(0,0,.974,.818,body,.122,0,.062);
        part(0,0,.93,.776,tone(body,1.13),.128,0,.05);
        for(const sign of [-1,1]) {
          part(sign*.434,0,.035,.39,tone(body,.73),.118,0,.014);
          dot(sign*size*.404,sign*size*.305,size*.056,tone(body,.66),.121);
        }
        ring(.694,tone(body,.54),.114);
        ring(.632,steel,.128,.76);
        ring(.593,tone(tin,.92),.136,.83);
        ring(.54,black,.115);
        ring(.498,tone(rotor,.73),.14);
        ring(.455,rotor,.153);
        // A recessed straight slot with a narrow chamfer and a wiper index.
        stamp(x,y,size*.422,size*.098,tone(rotor,.75),.148,0,size*.018,axis);
        stamp(x,y,size*.394,size*.064,[45,42,31],.125,0,size*.012,axis);
        disk(x-Math.sin(axis)*size*.16,y+Math.cos(axis)*size*.16,size*.043,tone(rotor,.44),.146,0);
        print("103",x+size*.25,y-size*.356,size*.016,silk);
      } else if(type==="diode") {
        for(let i=0;i<count;i++) {
          const a=at(i,count),r=Math.min(d*.22,L/count*.64);
          place(a,0,r*.22,d*.95,tin,.047,.87);
          for(const side of [-1,1]) {
            dot(a,side*d*.44,r*.67,tin,.053,.79);
            land(a,side*d*.44,side,d*.066);
          }
          place(a,0,r,d*.57,c,.117,0,r*.16);
          place(a,-d*.18,r,d*.07,trim,.119);
          place(a-r*.21,0,r*.13,d*.51,tone(c,2),.124,.14);
        }
      } else {
        const fuse=type==="fuse",l=Math.min(L,d*(fuse?3.9:2.4)),b=l/(fuse?4:2.5);
        for(const side of [-1,1]) {
          const a=side*l*.405;
          place(a,0,l*.16,b*1.19,tin,.038,.78);
          pin(x+(wide?a:0),y+(wide?0:a),wide?side:0,wide?0:side,l*.11);
        }
        place(0,0,l,b,c,.11,.6,b*.48);
        if(fuse) {
          place(0,0,l*.71,b*.89,tone(trim,.55),.135,.27);
          place(0,0,l*.71,b*.048,silk,.138);
          for(const side of [-1,1]) {
            place(side*l*.403,0,l*.18,b,tin,.153,.88);
            place(side*l*.403,0,l*.085,b*1.12,steel,.165,.79);
          }
          place(0,-b*.23,l*.95,b*.096,silk,.167,.74);
        } else {
          place(0,0,l*.97,b*.92,steel,.121,.74,b*.46);
          place(0,0,l*.91,b*.79,tin,.144,.81,b*.39);
          print("24.000",x-b*.345,y-b*.061,b*.021,steel);
        }
      }
      continue;
    }
    if(type==="chip") {
      const size=Math.min(D,Math.min(w,h)-28);
      chip(x,y,size,size,count,c);
    }
    if(type==="socket" || type==="die" || type==="sensor") {
      const gpu=type==="die",d=gpu?Math.min(.61*D+24,Math.min(w,h)*.48):Math.min(D,Math.min(w,h)*.86);
      stamp(x,y,d*1.11,d*1.11,c,.075,.1,5);
      stamp(x,y,d,d,gpu?[37,91,79]:tin,.115,.7,5);
      for(const a of [-1,1]) for(const b of [-1,1])
        screw(x+a*d*.448,y+b*d*.448,d*.052);
      for(const side of [-1,1]) for(let j=-10;j<=10;j++) {
        const t=j*d*.043;
        // Escape pads on the substrate around the socket or sensor.
        for(const vertical of [true,false]) {
          const a=x+(vertical?t:side*d*.544),b=y+(vertical?side*d*.544:t);
          stamp(a,b,vertical?d*.015:d*.043,vertical?d*.043:d*.015,tin,.081,.78,.6);
          pin(a,b,vertical?0:side,vertical?side:0,d*.031);
        }
      }
      if(type!=="socket") for(const side of [-1,1]) for(let j=-5;j<=5;j++) {
        const offset=j*d*.069,k=Math.min(.92,d*.0029);
        passive(x+offset,y+side*d*.51,k,true);
        passive(x+side*d*.51,y+offset,k);
      }
      if(gpu) {
        for(const side of [-1,1]) for(let i=-1;i<=1;i++) {
          const offset=d*.77;
          owner++;
          for(let n=-4;n<=4;n++) for(const dir of [-1,1]) {
            const t=(i*.435+n*.033)*d, e=side*offset+dir*d*.136;
            pin(x+e,y+t,dir,0,d*.013);
            pin(x+t,y+e,0,dir,d*.013);
          }
          packageFace(x+offset*side,y+i*d*.435,d*.29,d*.365,c,.118);
          packageFace(x+i*d*.435,y+offset*side,d*.365,d*.29,c,.118);
        }
      }
      if(type==="socket") {
        // Stamped load plate, pivot sleeves and bent retention lever.
        const frame=(a,b,l,r,col,z,m=.83)=>stamp(x+a*d,y+b*d,l*d,r*d,col,z,m,d*.008);
        frame(0,0,.85,.84,[57,62,60],.121);
        frame(0,0,.81,.81,steel,.135);
        frame(0,0,.763,.774,[28,39,36],.129,.18);
        frame(0,0,.7,.731,[144,151,148],.148);
        frame(0,0,.674,.706,tin,.156);
        for(const sign of [-1,1]) {
          frame(sign*.355,0,.055,.33,tin,.161);
          frame(sign*.366,0,.032,.25,steel,.165);
          frame(0,sign*.446,.53,.04,steel,.14);
          frame(0,sign*.446,.49,.016,tin,.15);
          frame(-.42,sign*.254,.069,.17,steel,.155);
          frame(-.421,sign*.254,.045,.134,tin,.169);
          frame(.424,sign*.2,.046,.092,steel,.149);
        }
        frame(-.423,0,.018,.72,tin,.153);
        const rod=(a,b,l,r)=>path(x+a*d,y+b*d,x+l*d,y+r*d,d*.016,[204,207,196],.187,.9);
        rod(.19,-.47,.46,-.47);rod(.46,-.47,.489,-.428);rod(.489,-.428,.489,.4);
        rod(.489,.4,.452,.47);rod(.452,.47,.326,.47);
        frame(.487,.292,.057,.039,steel,.2);
        const ink=[94,101,100],u=d*.008;
        print("CROW "+Math.floor(1000+rand()*8000),x-d*.155,y-d*.121,u,ink);
        print("C"+Math.floor(10000+rand()*80000)+" 3.6GHZ",x-d*.155,y-d*.05,u*.73,ink);
        print("REV A  "+Math.floor(10000+rand()*80000),x-d*.155,y+d*.005,u*.63,ink);
        matrix(x+d*.161,y+d*.17,d*.25);
        print("A1",x-d*.27,y+d*.23,u*.55,ink);
      } else {
        stamp(x,y,d*.78,d*.7,gold,.124,.7);
        stamp(x,y,d*.74,d*.66,c,.13);
        stamp(x,y,d*.675,d*.58,gpu?[49,57,65]:[45,60,85],.146,.48,2);
        for(let j=-7;j<=7;j++) {
          for(const side of [-1,1]) {
            stamp(x+j*d*.046,y+side*d*.382,d*.032,d*.025,tin,.139,.84);
            stamp(x+side*d*.413,y+j*d*.047,d*.026,d*.031,tin,.139,.84);
          }
        }
        if(gpu) {
          print("GX "+Math.floor(1000+rand()*8000),x-d*.125,y-d*.056,d*.009,steel);
          print("A2  2451",x-d*.116,y+d*.032,d*.006,steel);
        }
      }
    }
    if(type==="dimm" || type==="slot") {
      const pitch=D/count;
      for(let j=0;j<count;j++) {
        const b=(j+.5-count/2)*pitch, l=type==="slot" && j===1 ? L*.48 : L;
        const a=(l-L)*.5;
        owner++;
        const body=j%2?trim:c, width=Math.min(pitch*.71,42);
        const rail=(t,lateral,len,depth,color,z,m=.06)=>place(a+t,b+lateral*width,len,width*depth,color,z,m);
        rail(0,0,l,.98,tone(body,.66),.112);
        rail(0,0,l*.967,.51,gap,.079);
        for(const side of [-1,1]) {
          rail(0,side*.339,l*.96,.205,body,.15);
          rail(0,side*.373,l*.935,.043,tone(body,1.34),.153);
          const pins=Math.max(2,Math.floor(l/4.8));
          for(let i=0;i<pins;i++) {
            const pos=((i+.5)/pins-.5)*l*.912;
            rail(pos,side*.177,1.45,.155,gold,.11,.77);
            rail(pos,side*.536,1.76,.14,tin,.038,.81);
            land(a+pos,b+side*.536*width,side,4);
          }
          const end=side*l*.478, pad=Math.min(15,l*.073);
          rail(end,0,pad*1.7,1.08,tone(body,.73),.165);
          rail(end,0,pad*1.18,.84,tin,.18);
          rail(end,0,pad*.66,.41,steel,.165);
          for(const t of [-1,1]) rail(end,t*.346,pad*.94,.09,silk,.184);
        }
        rail(-l*.16,0,5,.59,body,.15);
      }
    }
    if(type==="memory" || type==="phases" || type==="relay") {
      const step=L/count;
      for(let i=0;i<count;i++) {
        const a=at(i,count);
        if(type==="memory") {
          const l=step*.7,d=Math.min(D,l*1.6);
          chip(x+(wide?a:0),y+(wide?0:a),wide?l:d,wide?d:l,8,c,false);
        } else if(type==="phases") {
          const size=Math.min(step*.81,D*.4);
          const u=x+(wide?a:-D*.24),v=y+(wide?-D*.24:a);
          place(a,-D*.24,size,size,tone(steel,.61),.161,.3,3);
          place(a,-D*.24,size*.91,size*.91,steel,.19,.32,4);
          print("R22",u-size*.27,v-size*.13,size*.049,tin);
          for(const sign of [-1,1]) {
            place(a+sign*size*.49,-D*.24,size*.1,size*.52,tin,.067,.79);
            for(let j=-2;j<=2;j++) {
              place(a+j*step*.126,D*(.16+sign*.184),step*.079,D*.111,tin,.049,.82);
              land(a+j*step*.126,D*(.16+sign*.184),sign,.065*D);
              place(a+j*step*.126,D*(.16+sign*.15),step*.065,D*.059,steel,.064,.77);
            }
          }
          packageFace(x+(wide?a:D*.16),y+(wide?D*.16:a),wide?step*.73:D*.29,wide?D*.29:step*.73,c,.095);
        } else {
          for(const side of [-1,1]) for(const q of [-1,1]) {
            place(a+step*.24*q,side*D*.5,step*.14,8,tin,.04,.78);
            land(a+step*.24*q,side*D*.5,side,6);
          }
          place(a,0,step*.9,D,c,.177,0,4);
          place(a,0,step*.84,D*.95,trim,.208,0,4);
          place(a,0,step*.78,D*.9,tone(trim,.94),.21,0,3);
          const u=x+(wide?a:0),v=y+(wide?0:a),k=Math.min(step,D)*.019;
          print("RY "+(i+10),u-12*k,v-8*k,k,c);
          // Moulded lip, pin index and a printed relay contact diagram.
          for(const sign of [-1,1]) {
            place(a+sign*step*.364,0,step*.014,D*.68,tone(trim,.8),.204);
            place(a+sign*step*.271,D*.419,step*.076,D*.068,c,.19);
          }
          const l=u+15*k;
          const line=(a,b,e,f)=>path(l+a*k,v+b*k,l+e*k,v+f*k,k*.34,c,0,-1);
          line(0,-7,0,-3);line(-1.6,-3,1.6,-3);line(-1.6,3,1.6,3);
          line(-1.6,-3,-1.6,3);line(1.6,-3,1.6,3);line(0,3,0,7);
          line(4,-7,4,-3);line(4,7,4,3);line(4,3,6,-3);
          print("12V DC",u-12*k,v+k,k*.72,c);
          print("10A 250V",u-12*k,v+6*k,k*.6,c);
          disk(u-10*k,v-12*k,k*2,tone(trim,.72),.205);
        }
      }
    }
    if(type==="coil" || type==="cans") {
      const rows=count>3 && D>L/count*1.6 ? 2 : 1, cols=Math.ceil(count/rows);
      for(let i=0;i<count;i++) {
        const a=at(i%cols,cols),b=((Math.floor(i/cols)+.5)/rows-.5)*D;
        const u=x+(wide?a:b),v=y+(wide?b:a),d=Math.min(L/cols,D/rows)*(.87-rand()*.15);
        for(const side of [-1,1]) {
          stamp(u+side*d*.49,v,d*.149,d*.19,tin,.035,.76,2);
          pin(u+side*d*.49,v,side,0,d*.096);
        }
        disk(u,v,d+4,silk,.014);
        disk(u,v,d,c,.18);
        if(type==="coil") {
          const winding=stamp(u,v,d*.98,d*.98,[162,78,30],.19,.72,d/2);
          winding.turns=24+Math.round(rand()*12);
          winding.phase=rand()*Math.PI*2;
          disk(u,v,d*.306,mask,.012);
        } else {
          disk(u,v,d*.93,steel,.19,.81);
          disk(u,v,d*.895,tin,.222,.88);
          disk(u,v,d*.815,[101,106,102],.207,.83);
          disk(u,v,d*.782,[188,187,177],.215,.78);
          const phase=rand()*Math.PI;
          for(let j=0;j<3;j++) {
            const a=j*2*Math.PI/3+phase;
            path(u,v,u+Math.cos(a)*d*.317,v+Math.sin(a)*d*.317,d*.022,steel,.21,.7);
          }
          for(let j=-5;j<=5;j++) {
            const a=j*.097;
            stamp(u-d*.461*Math.cos(a),v+d*.461*Math.sin(a),d*.065,d*.05,trim,.225,.22,0,-a);
          }
          print("+",u+d*.41,v+d*.36,d*.034,silk);
        }
      }
    }
    if(type==="transformer" || type==="shield") {
      place(0,0,L*.89,D,c,.16,0,5);
      if(type==="transformer") {
        place(0,0,L*.72,D*1.08,tone(trim,.47),.186,0,6);
        place(0,0,L*.64,D*1.12,tone(trim,.82),.201,0,6);
        // Overlapping insulation strips wrapped across the bobbin.
        for(let i=-6;i<=6;i++) {
          const a=i*L*.047;
          const f=1-.28*(i/6)**4+(rand()-.5)*.055;
          place(a,0,L*.048,D*1.071,tone(trim,f),.213,0,1);
          place(a-L*.021,0,L*.004,D*1.068,tone(trim,f*.88),.211);
        }
        for(const sign of [-1,1]) {
          place(sign*L*.337,0,L*.03,D*1.12,tone(c,1.6),.22);
          place(sign*L*.314,0,L*.012,D*1.095,tone(c,.84),.204);
        }
        const label=Math.min(D*.012,L*.014);
        stamp(x,y,31*label,24*label,silk,.215,.02,1);
        print("TR "+Math.floor(100+rand()*899),x-label*11,y-label*9,label,black);
        print("CLASS B",x-label*11,y-label*2,label*.69,steel);
        for(let i=0;i<27;i++) if(i%4===0 || rand()<.59)
          stamp(x+label*(i-13)*.81,y+label*6,label*(.32+rand()*.52),label*4,black,0,-1);
        for(const side of [-1,1]) for(let j=-2;j<=2;j++) {
          pin(x+(wide?side*L*.4:D*j*.17),y+(wide?D*j*.17:side*L*.4),wide?side:0,wide?0:side,L*.06);
          place(side*L*.4,D*j*.17,L*.061,D*.092,steel,.17,.64);
          place(side*L*.4,D*j*.17,L*.048,D*.058,tin,.184,.85);
        }
      } else {
        place(0,0,L*.85,D*.95,steel,.18,.7,7);
        place(0,0,L*.8,D*.89,tin,.189,.82,8);
        for(const side of [-1,1]) {
          place(0,side*D*.415,L*.72,2,steel,.183,.81);
          for(let i=0;i<count;i++) {
            place(at(i,count)*.68,side*D*.35,5,6,steel,.182,.72,2);
            place(at(i,count)*.68,side*D*.35,3,4,c,.163,.21,2);
          }
          for(let j=-1;j<=1;j++) place(L*.3*j,side*D*.455,L*.083,D*.053,tin,.195,.8);
        }
        const id=Math.min(w,h)*.013;
        print("RF 250",x-11*id,y-3*id,id,steel);
        matrix(x,y+13*id,id*18);
      }
    }
    if(["ports","ribbon","header","fingers"].includes(type)) {
      const n=count;
      const step=L/n;
      if(type==="ports") {
        for(let i=0;i<n;i++) {
          const a=at(i,n);
          // Folded metal shell, stamped springs, insulation and pins.
          const port=(u,v,l,d,col,z,m=.81)=>place(a+u*step,v*D,l*step,d*D,col,z,m);
          port(0,0,.91,1,steel,.153);
          port(0,0,.87,.965,tin,.17);
          if (i%3===1) {
            for(const side of [-1,1]) {
              const mid=side*.219;
              port(0,mid,.763,.41,steel,.166);
              port(0,mid,.719,.371,gap,.123,.03);
              port(0,mid+.053,.616,.122,trim,.141,.02);
              for(let j=-2;j<=2;j++) port(j*.103,mid+.018,.044,.102,gold,.146);
              for(const q of [-1,1]) port(q*.31,mid-.062,.051,.153,tin,.161);
            }
          } else {
            port(0,-.292,.85,.212,steel,.153);
            port(0,-.305,.743,.15,c,.118,.06);
            for(let j=-4;j<=4;j++) port(j*.071,-.315,.028,.089,gold,.13);
            port(0,.132,.011,.626,steel,.163);
            for(const sign of [-1,1]) {
              port(sign*.205,.123,.135,.283,steel,.161);
              port(sign*.205,.091,.104,.252,tin,.175);
              port(sign*.205,.32,.164,.028,steel,.167);
              port(sign*.408,.254,.095,.189,steel,.163);
              port(sign*.413,.245,.068,.121,tin,.178);
              port(sign*.336,-.095,.067,.072,c,.144,.05);
            }
          }
          for(const side of [-1,1]) for(const t of [-1,1]) {
            port(.29*side,.49*t,.112,.075,tin,.115);
            land(a+.29*side*step,.49*t*D,t,.05*D);
          }
        }
      } else if(type==="header") {
        place(0,0,L,D,c,.13);
        place(0,0,L*.96,D*.8,gap,.092);
        for(const side of [-1,1]) {
          place(0,side*D*.424,L*.76,.036*D,steel,.138);
          place(side*L*.412,0,L*.085,D*.22,c,.141);
        }
        place(0,-D*.45,L*.172,D*.162,steel,.153);
        place(0,-D*.45,L*.14,D*.074,c,.143);
        for(const side of [-1,1]) for(const sign of [-1,1]) {
          place(side*L*.461,sign*D*.421,L*.048,D*.12,tone(c,1.55),.16);
          place(side*L*.461,sign*D*.421,L*.031,D*.073,gap,.137);
        }
        for(let j=0;j<3;j++) for(let i=0;i<n;i++) {
          const u=at(i,n)*.94,v=(j-1)*D*.237;
          if(j!==1) land(u,v,j-1,D*.29);
          place(u,v,step*.76,D*.204,tone(c,1.5),.115,.08);
          place(u,v,step*.55,D*.163,gap,.105,.04);
          place(u,v,step*.32,D*.105,tone(trim,.7),.163,.79);
          place(u,v,step*.21,D*.073,tone(trim,1.2),.176,.83);
        }
      } else if(type==="ribbon") {
        place(0,0,L,D*.65,silk,.09);
        place(0,0,L*.94,D*.32,c,.106);
        for(let i=0;i<n;i++) {
          place(at(i,n)*.89,D*.13,step*.48,D*.41,gold,.11,.8);
          land(at(i,n)*.89,D*.13,1,D*.23);
        }
        place(0,-D*.26,L*.91,D*.17,trim,.12);
        place(0,-D*.215,L*.87,D*.023,tone(trim,.59),.115);
        for(const side of [-1,1]) {
          place(side*L*.46,0,L*.064,D*.52,steel,.113,.78);
          place(side*L*.46,0,L*.038,D*.41,tin,.128,.85);
        }
      } else {
        const offset=wide ? (y>=500?1:-1)*(h/2+(y+h/2===960 || y-h/2===40?20:0)) :
          (x>=500?1:-1)*w/2;
        for(let i=0;i<n;i++) if(i!==Math.floor(n*.24)) {
          const a=at(i,n),dir=Math.sign(offset)||1;
          land(a,offset-dir*D*.51,-dir,D*.16);
          place(a,offset-dir*D*.29,step*.82,D*.54,tone(trim,.79),.021,.88,2);
          place(a,offset-dir*D*.28,step*.75,D*.51,trim,.024,.86,2);
          place(a,offset-dir*D*.071,step*.72,D*.015,tone(trim,1.12),.024,.83);

        }
      }
    }
    if(type==="smd") for(let i=0;i<count;i++) for(let j=-1;j<=1;j++)
      passive(x+(wide?at(i,count):j*D*.32),y+(wide?j*D*.32:at(i,count)),Math.min(1.6,L/count/24,D/34),!wide);
  }
  for(const [x,y] of mounts) {
    disk(x,y,hole*3,silk,.01);
    disk(x,y,hole*2.7,tin,.016,.84);
    for(let j=0;j<10;j++) disk(x+Math.cos(j*.62832)*hole*1.12,y+Math.sin(j*.62832)*hole*1.12,hole*.21,steel,.011,.6);
    disk(x,y,hole*1.7,gap,-.09);
  }
  populate();
  routeBoard();
  return (u,v,tex,fb,q)=>{
    const x=frac(u*g.cols)*1000,y=frac(v*g.rows)*1000;
    const edge=boundary(x,y)+12;
    let cut=edge-12;
    if(p[2] && (x<125 || x>875)) for(const [u,v] of mounts)
      if(Math.abs(x-u)<26 && Math.abs(y-v)<26) cut=Math.min(cut,Math.hypot(x-u,y-v)-hole*.85);
    let [red,green,blue]=edge<12?gap:edge<16?accent:mask;
    let h=edge<12?-.12:0,metal=edge<16?.76:.04,rough=edge<16?.26:.44,contact=0;
    for(const s of bins[bin(y)*40+bin(x)]) {
      const dx=x-s.x,dy=y-s.y;
      if(!s.sin && (Math.abs(dx)>s.a+8 || Math.abs(dy)>s.b+8)) continue;
      const a=Math.abs(dx*s.cos+dy*s.sin)-s.a+s.r,bx=Math.abs(dy*s.cos-dx*s.sin)-s.b+s.r;
      const d=s.r-(Math.max(a,bx)<=0?Math.max(a,bx):Math.hypot(Math.max(0,a),Math.max(0,bx)));
      if(d< -aa) {
        if(s.z>h+.025 && d> -8) contact=Math.max(contact,(1+d/8)*Math.min(.58,(s.z-h)*4));
        continue;
      }
      const t=smoothstep(-aa,aa,d);
      if(s.qr) {
        // Preserve four blank modules on each side at every QR version.
        const half=(s.qr.length+8)/2;
        const col=Math.floor((dx/s.a+1)*half)-4,row=Math.floor((dy/s.b+1)*half)-4;
        const dark=s.qr[row]?.[col];
        const ink=dark?19:229;
        red=mix(red,ink,t);green=mix(green,ink,t);blue=mix(blue,ink,t);
        rough=mix(rough,.59,t);
        continue;
      }
      if(s.turns) {
        // Cross-section of a ferrite ring. The wire advances around the
        // circumference as it curves over the crown, with a narrow lead gap.
        const radius=Math.hypot(dx,dy)/s.a, section=clamp((radius-.65)/.35,-1,1);
        const crown=Math.sqrt(1-section*section);
        const angle=Math.atan2(dy,dx)+s.phase;
        const pitch=angle*s.turns/(Math.PI*2)+Math.asin(section)*.31+
          .11*Math.sin(angle*7)+.08*Math.cos(angle*11);
        const wire=Math.abs(frac(pitch)-.5)*2;
        const copper=smoothstep(-.93,-.86,Math.cos(angle))*
          (1-smoothstep(.69,1,wire))*smoothstep(.305,.37,radius);
        const lobe=Math.sqrt(1-wire*wire);
        const incidence=clamp((dx*.56+dy*.83)/s.a,-1,1);
        const light=.33+.54*crown+.24*lobe-.28*incidence*section;
        const gloss=Math.pow(crown,9)*lobe**5*85+Math.pow(lobe,11)*19;
        const ferrite=22+29*crown;
        red=mix(red,mix(ferrite,163*light+gloss,copper),t);
        green=mix(green,mix(ferrite,72*light+gloss*.89,copper),t);
        blue=mix(blue,mix(ferrite,27*light+gloss*.66,copper),t);
        h=mix(h,.085+.12*crown+.014*copper*lobe,t);
        metal=mix(metal,.16+.56*copper,t);
        rough=mix(rough,.55-.29*copper,t);
        contact*=1-t;
        continue;
      }
      if(s.m<0) {
        red=mix(red,s.c[0],t);green=mix(green,s.c[1],t);blue=mix(blue,s.c[2],t);
        rough=mix(rough,.59,t);
        continue;
      }
      // Rounded edge gradient in the local frame of each footprint.
      const rim=s.z>.01 ? 1-smoothstep(0,Math.min(.6+p[5]*.046,s.a*.48,s.b*.48),d) : 0;
      let shine=0;
      if(rim>0) {
        const nx=Math.sign(dx*s.cos+dy*s.sin),ny=Math.sign(dy*s.cos-dx*s.sin);
        const ax=Math.max(a,0),ay=Math.max(bx,0),len=Math.hypot(ax,ay);
        const sx=nx*(len?ax/len:+(a>=bx)),sy=ny*(len?ay/len:+(bx>a));
        shine=-rim*(sx*(s.cos*.61+s.sin*.79)+sy*(s.cos*.79-s.sin*.61))*(16+28*s.m);
      }
      red=mix(red,s.c[0]+shine,t);green=mix(green,s.c[1]+shine,t);blue=mix(blue,s.c[2]+shine,t);
      metal=mix(metal,s.m,t);
      h=mix(h,s.z-rim*Math.min(.012,s.z*.22),t);
      rough=mix(rough,.53-s.m*(.14+p[8]*.0026),t);
      contact*=1-t;
    }
    // Fine etched metal striations and matte package grain stay out of displacement.
    const grain=hash2(Math.floor(x*2),Math.floor(y*2),g.seed)-.5;
    const brush=hash2(0,Math.floor(y*2),g.seed)-.5;
    const finish=(grain*(h>.05?11:5)+brush*metal*10)*Math.min(1,.5/aa);
    rough=clamp(rough+finish*.004,.08,.93);
    const light=finish+tex*g.grain*.39+fb*g.wear*.47+q*p[7]*.08-contact*(39+p[3]*.5);
    return {rgb:[red+light,green+light,blue+light],h:.37+h*(.4+p[1]*.013),alpha:g.surfaceCutout?smoothstep(-aa,aa,cut):1,
      rough,metallic:metal,contact,emission:0,id:8,microHeight:0,fittings:.96};
  };
}
