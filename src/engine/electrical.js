"use strict";

// Socket profiles are visual references. Work in local plate units so the contacts
// keep their proportions when fitting a multi-gang plate to a square texture.
function makeElectricalSampler(g, W, base, insert, trim, p) {
  const vertical = p[1] > 2, count = [1,2,3,2,3][p[1]] || 1;
  // A common pitch leaves room for the tallest insert, including duplex outlets.
  const modules = Array.from({length:count}, (_,i) => {
    const slot = (count > 1 && g.electricalSlots?.[i]) || {};
    const kind = slot.kind || g.surfacePattern;
    const duplex = kind === "classic" || kind === "japan" || kind === "tslot";
    const switched = kind === "uk" || kind === "au";
    return {kind, duplex, switched, rocker:kind==="rocker", euro:kind==="schuko" || kind==="france",
      insert:slot.insert ? hexRGB(slot.insert) : insert, trim:slot.trim ? hexRGB(slot.trim) : trim,
      on:slot.on ?? p[7], depth:.35+.009*(slot.depth ?? p[6]),
      hw:duplex ? 35 : switched ? 43 : 39, hh:duplex ? 57 : switched ? 43 : 39,
      pitchX:duplex ? 48 : switched ? 62 : 56, pitchY:duplex ? 100 : switched ? 68 : 56};
  });
  const max = key => Math.max(...modules.map(m=>m[key]));
  const span = max(vertical ? "pitchY" : "pitchX");
  const hw = max("hw") + (vertical ? 0 : count-1)*span/2;
  const hh = max("hh") + (vertical ? count-1 : 0)*span/2;
  const extent = 2*Math.max(hw,hh)/(.42+.0054*p[0]), aa = extent/W*.55;
  const corner = 1+p[3]*.115, bevel = .9+p[4]*.049;
  const metal = p[2] >= 2, brass = [192,145,76], steel = [164,161,154], dark = [23,22,20];
  const wear=g.wear/100, grain=g.grain/100;
  const rect=(x,y,w,h,r)=>{
    const dx=Math.abs(x)-w+r, dy=Math.abs(y)-h+r;
    return Math.min(0,Math.max(dx,dy))+Math.sqrt(Math.max(dx,0)**2+Math.max(dy,0)**2)-r;
  };
  const sat=t=>Math.max(0,Math.min(1,t));
  const angles=Array.from({length:4},(_,i)=>{
    const a=hash2(i,17,g.seed)*Math.PI;
    return [Math.cos(a),Math.sin(a)];
  });
  const sample = (u,v,tex,fb,q)=>{
    const X=(u-.5)*extent,Y=(v-.5)*extent;
    const edge=-rect(X,Y,hw,hh,corner);
    const alpha=sat(.5+edge/(2*aa));
    if (!alpha) return {rgb:base,alpha:0,h:.5,rough:.8,metallic:0,microHeight:0,id:0};
    const index=Math.round(Math.min(count-1,Math.max(0,(vertical?Y:X)/span+(count-1)/2)));
    const center=(index-(count-1)/2)*span;
    const {kind,duplex,switched,rocker,euro,insert,trim,on,depth}=modules[index];
    const x=X-(vertical?0:center),y=Y-(vertical?center:0);
    const lip=sat(edge/bevel), brush=p[2]===2 ? (Math.sin(Y*19+fb*2)*.5+tex)*9 : 0;
    let rgb=base, h=.57+.19*(1-(1-lip)**2), rough=[.41,.22,.32,.21][p[2]], metallic=metal ? .88 : 0;
    let shade=brush-48*(1-lip)+20*Math.sin(lip*Math.PI)-38*sat(1-Math.abs(edge-.85)/.45);
    let id=1,emission=0,contact=0;
    // A fine perimeter joint separates the moulded rim from the backing plate.
    const seam = sat(1-Math.abs(edge-bevel-1.1)/(.22+aa));
    h-=seam*.012;
    shade-=seam*24;
    if (!metal) shade+=(X/hw+Y/hh)*-1.9;
    // Recessed mouldings have a contact line, a chamfer and a rounded inner seat.
    function seat(d,col,level,rim=1.2) {
      if (d > rim+1.4) return;
      const a=sat(1-Math.abs(d)/rim), seam=sat(1-Math.abs(d)/(.34+aa));
      if(d<0){rgb=col;shade=0;h=level;rough=.35;metallic=0;id=3;}
      contact=Math.max(contact,a*.42);
      if(a>0) rgb=rgb.map((c,k)=>mix(c,trim[k],a*.26));
      shade+=-65*seam-26*a+19*sat(1-Math.abs(d+rim)/.5)-12*sat(1-Math.abs(d-rim)/1.3);
      h-=.055*a;
    }
    function opening(d) {
      if(d>1+aa)return;
      const t=sat(.5-d/(2*aa)), rim=sat(1-Math.abs(d-.38)/(.45+aa));
      const b=9+14*sat(d+1.6)+tex*6;
      rgb=rgb.map(c=>(c+shade+12*rim)*(1-t)+b*t);
      shade=0;h=mix(h-.035*rim,.53-.18*depth,t);rough=mix(rough,.76,t);
      metallic*=1-t;
      contact=Math.max(contact,t*.87);
      if(t>.5)id=2;
    }
    function hardware(d,level,col,polish=.28) {
      if(d>.5)return;
      if(d>0){shade-=40*(1-2*d);return;}
      contact=0;
      rgb=col;metallic=.91;rough=polish;h=level-.04*sat(1+d/.6);id=8;
      shade=24*sat(1-Math.abs(d)*1.6)+tex*13;
    }
    if(duplex) {
      const yy=Math.abs(y)-19.2, r=Math.sqrt(x*x+yy*yy);
      seat(Math.max(r-18.2,Math.abs(yy)-14.9),insert,.79);
      const cy=y-(y>0?19.2:-19.2);
      const slots=cy+(kind==="japan"?0:3.6);
      const blade=rect(Math.abs(x)-6.35,slots,1.12,x<0?4.35:3.65,.43);
      opening(kind==="tslot" ? Math.min(blade,rect(x+4.45,slots,2.85,1.14,.4)) : blade);
      if(kind!=="japan")opening(rect(x,cy-8.5,2.75,2.95,cy<8.5?2.7:.65));
    } else if(euro) {
      seat(rect(x,y,26,26,4),insert,.785);
      const r=Math.sqrt(x*x+y*y);
      seat(r-20.1,insert,.76-.22*depth,1.05);
      if(r<20.1) {
        const bowl=sat((r-15)/5.1);
        shade-=bowl*(46+18*depth)-y*.42;
        contact=Math.max(contact,bowl*.45);
        h+=bowl*bowl*.13*depth;
        opening(Math.sqrt((Math.abs(x)-9.5)**2+y*y)-2.65);
        if(kind==="schuko") {
          if(Math.abs(x)<3.3&&Math.abs(y)>15)opening(rect(x,Math.abs(y)-18.2,3.3,2.7,.4));
          hardware(rect(x,Math.abs(y)-18.2,2.12,2.45,.45),.745,steel);
        } else {
          const pin=Math.sqrt(x*x+(y+10)**2);
          shade-=sat(1-Math.abs(pin-2.45)/2.4)*75;
          hardware(pin-2.45,.88,steel,.2);
          if(pin<2.45)shade+=36*sat(1-Math.abs(pin-1.8)/.5)-17*x;
        }
      }
    } else if(kind==="europlug" || kind==="denmark") {
      const danish=kind==="denmark", r=Math.hypot(x,y);
      seat(rect(x,y,24,24,danish?5:11),insert,.78);
      seat(r-(danish?18.5:19.5),insert,.78-depth*(danish?.05:.115),1);
      const lip=sat((r-15)/(danish?3.5:4.5));
      if(r<(danish?18.5:19.5)){
        shade-=lip*34;
        h+=lip*lip*.04*depth;
      }
      opening(Math.hypot(Math.abs(x)-9.5,y+(danish?5:0))-(danish?2.62:2.35));
      // Flattened top and curved lower edge of the Danish earth contact.
      if(danish)opening(Math.max(Math.hypot(x,y-7)-3.55,6.45-y));
    } else if(kind==="israel" || kind==="thai" || kind==="thaiHybrid"){
      const israeli=kind==="israel", hybrid=kind==="thaiHybrid";
      seat(rect(x,y,24,22,israeli?4:7),insert,.785);
      const dx=Math.abs(x)-9.5,dy=y+5;
      let slot=Math.hypot(dx,dy)-2.55, earth=Math.hypot(x,dy-(israeli?9.5:11.9))-2.65;
      if(israeli){
        // Combined round and legacy angled blade openings.
        slot=Math.min(slot,rect((dx-dy)*.707,(dx+dy)*.707,1.05,3.94,.34));
        earth=Math.min(earth,rect(x,dy-10.55,1.05,4.2,.34));
      } else if(hybrid){
        slot=Math.min(slot,rect(Math.abs(x)-6.35,dy,1.13,x<0?4.26:3.7,.4));
        earth=Math.min(earth,rect(x,dy-12.3,2.65,2.9,dy<12?2.6:.55));
      }
      opening(Math.min(slot,earth));
    } else if(kind==="southAfrica"){
      seat(rect(x,y,24,24,6),insert,.78);
      opening(Math.min(Math.hypot(Math.abs(x)-12.7,y-14.3)-3.8,Math.hypot(x,y+14.3)-4.6));
    } else if(kind==="fivePin"){
      seat(rect(x,y,24,25,3),insert,.775);
      const dx=Math.abs(x)-6.9,dy=14-y;
      opening(Math.min(rect(Math.abs(x)-6.35,y+15,1.15,3.85,.45),
        rect(dx*.866-dy*.5,dx*.5+dy*.866,1.28,4,.4),rect(x,y,1.28,4,.36)));
    } else if(rocker) {
      const outer=rect(x,y,25,26,3.7), inner=rect(x,y,21.6,23.1,2.2);
      seat(outer,trim,.715);
      seat(inner,insert,.80);
      // The inset diffuser follows the same rounded boundaries as the molded trim.
      const ring=sat((Math.min(-outer,inner)-.18)/(.65+aa));
      if(on) emission=.56*ring;
      if(inner<0) {
        const tilt=(on?1:-1)*y/23;
        h+=.08*tilt;shade+=tilt*13;
        if(rect(x,y-14,5,.95,.85)<0){rgb=on?trim:dark;emission=on ? .78 : 0;h-=.02;}
      }
    } else if(kind==="usb" || kind==="data") {
      seat(rect(x,y,23,24,3),insert,.78);
      if(kind==="usb"){
        const top=y<0, cy=y+(top?7:-7);
        const d=rect(x,cy,top?8:5.5,top?3.55:2.25,top ? .5 : 2.2);
        hardware(d-.75,.8,steel);
        opening(d);
        if(rect(x,cy-(top?1.15:0),top?6.6:3.9,top?1.1:.49,.3)<0){
          rgb=trim;h=.71;shade=0;id=3;
          if(top&&Math.abs(x)<5&&Math.abs((x+10)%2.5-1.25)<.42)hardware(-1,.72,brass);
        }
      } else {
        seat(rect(x,y+10.8,13,3.5,.4),base,.766,.48);
        if (x < -7 && x > -12 && Math.abs(y+10.8)<2.8) rgb=trim;
        hardware(rect(x,y-3,9.4,7.35,.52),.76,steel);
        opening(Math.min(rect(x,y-3,8.6,6.4,.3),rect(x,y-10,3.8,2,.3)));
        if(Math.abs(x)<6&&y>-3&&y<1.8&&Math.abs((x+6)%1.5-.75)<.29)hardware(-.5,.6,brass);
      }
    } else {
      const cy=y-(switched?8:0);
      if(!switched)seat(rect(x,y,24,["italy","italy16","bipasso"].includes(kind)?16:22,4),insert,.77);
      if(switched) {
        const dy=y+21;
        seat(rect(x,dy,10.8,9,kind==="au"?6:1.9),dark,.73);
        const d=rect(x,dy,8.8,7.6,kind==="au"?5:1.4);
        seat(d,insert,.81,.82);
        if(d<0) {
          const tilt=dy*(on?1:-1);h+=tilt*.009;shade+=tilt*2;
          if(Math.abs(x)<5&&Math.abs(dy+4)<1.15){rgb=trim;emission=on ? .5 : 0;}
        }
      }
      if(kind==="uk") {
        opening(rect(x,cy+10,2.45,4.45,.42));
        opening(rect(Math.abs(x)-11.1,cy-6.2,4.25,2.46,.36));
      } else if(kind==="au"||kind==="china"){
        const dx=Math.abs(x)-6.9,dy=(kind==="au"?cy:-cy)+4.7;
        opening(rect(dx*.866-dy*.5,dx*.5+dy*.866,1.28,4,.4));
        opening(rect(x,(kind==="au"?cy:-cy)-9.3,1.28,4,.36));
      } else if(kind==="italy" || kind==="italy16" || kind==="bipasso") {
        const narrow=Math.hypot(Math.abs(x)-9.5,cy)-2.22,wide=Math.hypot(Math.abs(x)-13,cy)-2.72;
        opening(Math.min(Math.hypot(x,cy)-(kind==="italy"?2.22:2.72),
          kind==="bipasso"?Math.min(narrow,wide):kind==="italy"?narrow:wide));
      } else {
        const india=kind==="india", swiss=kind==="swiss";
        const offset=india?-12.2:swiss?3:kind==="zaCompact"?2:-2;
        const dy=cy-(india?10:swiss?-2:kind==="zaCompact"?-1:1);
        if (!india) {
          const ax=Math.abs(x), ay=Math.abs(cy);
          const lip=kind==="zaCompact" ? rect(x,cy,18,10,6) : Math.max(ay-10,ax-17.7,(ax+ay-21.7)*.707);
          seat(lip,insert,.75-.15*depth);
          if(lip<0) {
            contact=Math.max(contact,sat(1+lip/3)*.55);
            shade-=sat(1+lip/3)*48;
          }
        }
        opening(Math.min(Math.sqrt((Math.abs(x)-9.5)**2+dy*dy)-(india?2.85:2.45),
          Math.sqrt(x*x+(cy-offset)**2)-(india?3.9:2.55)));
      }
    }
    if(p[5]){
      const centerScrew=duplex||euro;
      const dx=centerScrew?x:Math.abs(X)-(hw-6.8),dy=centerScrew?y:Y;
      const r=Math.sqrt(dx*dx+dy*dy);
      if(r<4.5 && (centerScrew || !modules.some(m=>m.duplex||m.euro))) {
        const a=centerScrew?angles[0]:angles[X>0?1:2];
        seat(r-3.35,trim,h-.03,.6);
        if(r<2.94){
          hardware(r-2.94,h+.032,steel);
          const tx=dx*a[0]-dy*a[1],ty=dx*a[1]+dy*a[0];
          shade+=19*(1-r/3);
          if(Math.abs(tx)<.44||(p[5]===2&&Math.abs(ty)<.44)){shade-=104;h-=.055;}
        }
      }
    }
    const soil=wear*(sat((fb-.05)*4)*29+sat((q-.63)*8)*35+sat(1-edge/3)*28);
    shade+=tex*grain*26+fb*wear*18-soil;
    return {rgb:[rgb[0]+shade,rgb[1]+shade-soil*.12,rgb[2]+shade-soil*.36],h:.5+(h-.5)*(.5+.005*p[0]),
      rough:sat(rough+soil*.004),alpha,metallic,emission,id,contact,microHeight:0,fittings:.94};
  };
  sample.bounds = {hw,hh,span,extent};
  return sample;
}

// Face-on hardware, with radial turned profiles and a common mounting plane.
function makeHardwareSampler(g,W,mount,grip,metal,p) {
  const kind=g.surfacePattern, bar=kind==="bar", toggle=kind==="toggle", lever=kind==="classic";
  const angle=(p[1]-50)*Math.PI/50, cs=Math.cos(angle),sn=Math.sin(angle);
  const length=42+p[3]*.54, width=4+p[2]*.062;
  const extent=(bar||lever ? 140 : 110)/(.52+.0046*p[0]), aa=extent/W;
  const sat=t=>clamp(t,0,1);
  const box=(x,y,w,h,r)=>{
    const a=Math.abs(x)-w+r,b=Math.abs(y)-h+r;
    return Math.min(0,Math.max(a,b))+Math.hypot(Math.max(0,a),Math.max(0,b))-r;
  };
  return (u,v,tex,fb,q)=>{
    const X=(u-.5)*extent,Y=(v-.5)*extent;
    const x=X*cs+Y*sn,y=Y*cs-X*sn;
    let alpha=0,h=.5,shade=0,color=mount,rough=.43,metallic=.78,id=1,contact=0;
    function part(d,c,level,rim=1.4,tone=0) {
      if(d>aa*.5) return false;
      alpha=Math.max(alpha,sat(.5-d/aa));
      const t=sat(-d/rim);
      color=c; h=level-.047*(1-t)**2; contact=(1-t)*.42;
      shade=tone-42*(1-t)+27*Math.sin(t*Math.PI);
      id=c===grip?3:c===mount?1:8;
      metallic=c===grip?p[4]*.01:c===metal?.93:.72;
      rough=c===grip?.72-p[5]*.0056:c===metal?.25:.46;
      return true;
    }
    function screw(a,b){
      const r=Math.hypot(a,b);
      if(part(r-2.45,metal,.665,.78)&&Math.abs(a*.8+b*.6)<.38&&r<1.83){h-=.032;shade-=110;}
    }
    function rose(a,b,r){
      const d=Math.hypot(a,b);
      if(part(d-r,mount,.62,2,-b*.75)){
        if(Math.abs(d-r+3)<.5){h-=.019;shade-=42;}
        screw(a,Math.abs(b)-r+6);
        part(d-r*.43,metal,.705,1.8);
        part(d-r*.34,mount,.735,1.2);
      }
    }
    if(bar||lever){
      const a=bar ? Math.abs(x)-length*.5 : x+length*.5-9;
      rose(a,y,bar?14:20);
      const along=bar ? Math.abs(x)-length*.5 : Math.abs(a-length*.5)-length*.5;
      const d=Math.hypot(Math.max(0,along),y);
      const crown=Math.sqrt(sat(1-(d/width)**2));
      const band=bar ? -along : Math.min(a,length-a);
      const rib=band>10 && band<length-10 ? Math.sin(x*3.2+y*.45) : 0;
      part(d-width,grip,.785+.1*crown+.004*rib,1.1,26*crown-2*y+rib*8);
      if(band>4&&band<7) part(d-width-.55,metal,.81+.1*crown,.7,27*crown);
    } else if(kind==="ring"){
      const r=Math.hypot(X,Y-7), pin=Math.hypot(X,Y+23);
      rose(X,Y+23,17);
      const d=Math.abs(r-30)/(width*.65), t=Math.sqrt(sat(1-d*d));
      part((d-1)*width*.65,grip,.735+.09*t,.8,32*t-(Y-7)*.41);
      part(box(X,Y+23,7,10,2.1),metal,.87,1.5,-X*2);
      if(pin<3.5) part(pin-3.5,mount,.9,1.2);
    } else if(kind==="button"){
      const r=Math.hypot(X,Y), a=Math.atan2(Y,X), R=17+width;
      part(r-39,mount,.595,2.8,-Y*.38);
      part(r-35,metal,.663,1.8,Math.sin(a*64)*8-Y*.54);
      part(r-31,mount,.635,1.4,-39);
      part(r-R-1.8,metal,.694,.6);
      part(r-R,grip,.762+.057*sat(1-(r/R)**2),3.1,-Y*.64);
      if (r<R && Math.abs(r-R+4)<.52) {shade-=18;h-=.005;}
    } else if(kind==="knob"){
      const r=Math.hypot(X,Y), a=Math.atan2(Y,X), flute=Math.cos(a*32);
      const R=17+width*1.55;
      rose(X,Y,40);
      part(r-R-flute*.65,grip,.745+.105*sat(1-(r/R)**2)+.016*flute,2,flute*26-Y*.83);
      part(r-R*.73,metal,.847,1.25);
      part(r-R*.65,grip,.852+.052*sat(1-(r/(R*.65))**2),2,-Y*1.3);
    } else {
      const r=Math.hypot(X,Y);
      part(box(X,Y,toggle?27:39,42,5),mount,.605,2.8);
      screw(Math.abs(X)-(toggle?20:32),Math.abs(Y)-35);
      if(toggle){
        const a=Math.atan2(Y,X);
        part(r-21,metal,.645,1.5,Math.cos(a*48)*11);
        const hex=Math.max(Math.abs(X),Math.abs(X)*.5+Math.abs(Y)*.866);
        part(hex-14,mount,.69,1.7);
        part(r-11,metal,.715,1.1);
        part(r-8,mount,.63,.9,-68);
        const end=length*.34, t=sat(-y/end);
        const d=Math.hypot(x,y+t*end);
        part(d-width*(.55+.45*t),grip,.735+.12*t,2,-x*4+17*Math.cos(x*.47));
        part(Math.hypot(x,y+end)-width,grip,.885,2,-x*3);
      }else{
        part(r-31,metal,.663,1.8);
        part(r-25,grip,.735,2,-y*.68);
        const L=length*.31;
        part(box(x,y,width+2,L,3),grip,.875,3,-x*1.4+Math.sin(y*2)*5);
        if(Math.abs(x)<1.45&&y<-L+10&&y>-L+3){color=[235,227,205];shade=0;h-=.015;}
      }
    }
    const soil=g.wear*.01*(sat((q-.59)*6)*46+sat(fb*3)*28+contact*55);
    shade+=tex*g.grain*.28-soil;
    return {rgb:[color[0]+shade,color[1]+shade,color[2]+shade],alpha,h,rough:sat(rough+soil*.004),
      metallic,id,contact,microHeight:0,fittings:.95};
  };
}
