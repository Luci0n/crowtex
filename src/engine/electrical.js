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
    // Nominal dimensions in mm. These surrounds represent particular styles,
    // while the contacts stay at the same pitch for every plate finish.
    const japan=kind==="japan", aussie=kind==="au", uk=kind==="uk";
    const italian=["italy","italy16","bipasso"].includes(kind);
    const compact=kind==="brazil" || kind==="zaCompact";
    const square86=kind==="universal" || kind==="dualDM" || uk || kind==="china" || kind==="fivePin" || kind==="southAfrica";
    return {kind, duplex, switched, italian, compact, rocker:kind==="rocker", euro:kind==="schuko" || kind==="france",
      insert:slot.insert ? hexRGB(slot.insert) : insert, trim:slot.trim ? hexRGB(slot.trim) : trim,
      on:slot.on ?? p[7], depth:.35+.009*(slot.depth ?? p[6]),
      hw:kind==="rsaBank"?50:aussie ? 58 : square86 ? 43 : duplex || compact ? 35 : italian ? 41 : 39,
      hh:kind==="rsaBank"?50:japan ? 60 : duplex || compact ? 57 : aussie ? 38 : square86 ? 43 : 39,
      pitchX:kind==="stripUnit"?66:kind==="rsaBank"?86:aussie ? 74 : uk ? 60.3 : duplex ? 48 : 56,
      pitchY:kind==="rsaBank"?86:duplex ? 100 : switched ? 68 : 56};
  });
  const ukPlate=modules.every(m=>m.kind==="uk");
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
  const [closure,exposure,rounding,grime,scuffs,aging,brand,jointLine]=
    [0,0,50,0,0,0,0,50].map((v,i)=>(p[i+8]??v)/100);
  // Portable 4-bit coverage, shared by the preview, workers and export bands.
  const mark=brand && g.plateMark;
  const mask=mark && Uint8Array.from(mark.bits,c=>parseInt(c,16));
  // Center the imprint on the flat rail between the lowest insert and the seam.
  // Limit the rail depth on tall plates so the mark stays near the lower edge.
  const railEnd=hh-bevel-1.1;
  const railStart=Math.max(railEnd-12,...modules.map((m,i)=>{
    const offset=vertical?(i-(count-1)/2)*span:0;
    if(count===1 && p[5] && (m.compact || m.kind==="japan")) return 46.15;
    return offset+(m.kind==="rsaBank"?33:m.duplex?33:m.kind==="uk"?31:26);
  }));
  const centerY=(railEnd+railStart)/2;
  const markHeight=Math.min(3.6,(railEnd-railStart)*.38);
  const scale=mark && Math.min(markHeight/mark.h,19/mark.w);
  function coverage(x,y){
    if(Math.abs(x)>mark.w*scale/2 || Math.abs(y)>mark.h*scale/2)return 0;
    const u=x/scale+(mark.w-1)/2,v=y/scale+(mark.h-1)/2;
    const i=Math.floor(u),j=Math.floor(v);
    const at=(a,b)=>a<0 || a>=mark.w || b<0 || b>=mark.h ? 0 : mask[b*mark.w+a];
    return mix(mix(at(i,j),at(i+1,j),u-i),mix(at(i,j+1),at(i+1,j+1),u-i),v-j)/15;
  }
  const sample = (u,v,tex,fb,q)=>{
    const X=(u-.5)*extent,Y=(v-.5)*extent;
    const edge=-rect(X,Y,hw,hh,corner);
    const alpha=sat(.5+edge/(2*aa));
    if (!alpha) return {rgb:base,alpha:0,h:.5,rough:.8,metallic:0,microHeight:0,id:0};
    const index=Math.round(Math.min(count-1,Math.max(0,(vertical?Y:X)/span+(count-1)/2)));
    const center=(index-(count-1)/2)*span;
    const {kind,duplex,switched,italian,compact,rocker,euro,insert,trim,on,depth}=modules[index];
    const x=X-(vertical?0:center),y=Y-(vertical?center:0);
    const lip=sat(edge/bevel), brush=p[2]===2 ? (Math.sin(Y*19+fb*2)*.5+tex)*9 : 0;
    let rgb=base, h=.57+.19*(1-(1-lip)**2), rough=[.41,.22,.32,.21][p[2]], metallic=metal ? .88 : 0;
    let shade=brush-48*(1-lip)+20*Math.sin(lip*Math.PI)-38*sat(1-Math.abs(edge-.85)/.45);
    let id=1,emission=0,contact=0;
    // A fine perimeter joint separates the moulded rim from the backing plate.
    const seam = 2*jointLine*sat(1-Math.abs(edge-bevel-1.1)/(.22+aa));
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
    // Rounded entry, moulded throat and a recessed shutter. Keep the
    // bevel in the height field so the rim also catches moving light.
    function opening(d,power=true,travel=y/3) {
      const width=power ? .32+rounding*1.06 : .85;
      if(power && d>0 && d<10 && (grime || scuffs)){
        const fall=(1-d/10)**2;
        const soot=grime*fall*sat(.64+fb*2+tex*.46+q*.28)*(kind==="universal" && y>-9?.42:1);
        // Short, tapered gouges at different angles in neighboring patches.
        let scratch=0;
        if(scuffs){
          const cx=Math.floor(X/5),cy=Math.floor(Y/5);
          const a=hash2(cx,cy,g.seed)*6.28,dx=X-cx*5-2.5+.5*Math.cos(7*a),dy=Y-cy*5-2.5+.5*Math.sin(3*a);
          const along=dx*Math.cos(a)+dy*Math.sin(a),cross=dx*Math.sin(a)-dy*Math.cos(a);
          scratch=scuffs*fall*sat(1-Math.abs(along)/1.85)*sat(1-Math.abs(cross+.17*Math.sin(along))/(.11+aa));
        }
        shade-=soot*81+scratch*92;
        rough=sat(rough+.18*soot-.14*scratch);
        h-=scratch*.019;
      }
      if(d>width+aa)return;
      const t=sat(.5-d/(2*aa)), bevel=sat(.74-d/width), wall=sat(-d/.55);
      const ring=sat(1-Math.abs(d-width*.59)/(.18+aa));
      const bounce=8+19*(1-wall)+5*tex+4*sat(.5-d);
      // A straight shutter sweeps the local slot, independent of its outline.
      const cover=power && closure ? (closure===1?1:sat(.5+(closure*2-1-travel)/(.045+aa*.6))):0;
      const glint=power ? exposure*(1-cover)*sat(1-Math.abs(d+.68)/.43)*sat(.35+.65*Math.sin(x*1.6+y*.32)):0;
      const inside=bounce+cover*(36+tex*5+6*Math.sin(y*.42));
      rgb=rgb.map((c,k)=>(c+shade+ring*12-bevel*34)*(1-t)+(inside+brass[k]*glint)*t);
      shade=0;
      h=mix(h-.044*bevel*bevel,mix(Math.min(h-.055,.54-.175*depth)+.023*(1-wall),h-.095,cover),t);
      rough=mix(rough,.56+.24*wall-.43*glint-.22*cover,t);
      metallic=mix(metallic,glint,t);
      contact=Math.max(contact,t*(.58+.34*wall-.31*cover));
      if(t>.5)id=2;
    }
    function hardware(d,level,col,polish=.28) {
      if(d>.5)return;
      if(d>0){shade-=40*(1-2*d);return;}
      contact=0;
      rgb=col;metallic=.91;rough=polish;h=level-.04*sat(1+d/.6);id=8;
      shade=24*sat(1-Math.abs(d)*1.6)+tex*13;
    }
    function switchKey(dx,dy,round) {
      const w=round?7.55:6.35,b=round?8:12;
      seat(rect(dx,dy,w+1,b+1,round?7:2.5),dark,.73,.68);
      const d=rect(dx,dy,w,b,round?6:1.85);
      seat(d,insert,.81,.64);
      if(d<0) {
        const tilt=(on?dy:-dy)/b;
        h+=tilt*.065-.021*sat(1+d/1.1);
        shade+=tilt*14;
        const lamp=rect(dx,dy+b-2.4,w*.54,.75,.5);
        if(lamp<0){rgb=trim;emission=on?.5:0;h-=.014;}
      }
    }
    if(duplex) {
      const japan=kind==="japan", pitch=japan ? 30 : 38.1;
      const cy=y-(y>0?pitch/2:-pitch/2);
      if(japan){
        seat(rect(x,y,20,30.5,1.4),trim,.721,.74);
        seat(rect(x,cy,19.4,14.65,1.2),insert,.786,.68);
        seat(rect(x,cy,12.5,7.6,6.4),insert,.765,.47);
      }else{
        const face=Math.max(Math.hypot(x,cy)-16.65,Math.abs(cy)-13.25);
        seat(face,insert,.79,.93);
        if(face<0){
          const roll=sat(1+face/1.4);
          h-=.029*roll*roll;
          shade-=roll*12;
        }
      }
      const slots=cy+(japan?0:3.6);
      const blade=rect(Math.abs(x)-6.35,slots,.99,x<0?4.18:3.46,.29);
      opening(kind==="tslot" ? Math.min(blade,rect(x+8.06,slots,2.52,1.02,.26)) : blade,true,slots/4.2);
      if(!japan)opening(rect(x,slots-11.9,2.65,2.82,slots<11.9?2.63:.52),true,(slots-11.9)/3);
    } else if(kind==="universal" || kind==="travelMulti" || kind==="stripUnit" || kind==="cabin"){
      const stacked=kind==="universal", plane=kind==="cabin", strip=kind==="stripUnit";
      const sx=strip?x+9:x, ax=Math.abs(sx);
      if(strip)switchKey(x-20,y,false);
      if(plane){
        seat(Math.hypot(x,y)-25.5,trim,.765,.96);
        seat(Math.hypot(x,y)-22.8,insert,.727,.62);
        const led=Math.hypot(x,y+18.6);
        seat(led-2,dark,.75,.35);
        if(led<1.48){rgb=on?[97,235,102]:[26,54,28];emission=on?.91:0;h=.79-.018*led;}
      }else seat(rect(sx,y,stacked?25:19,stacked?26:21,stacked?.74:2),insert,.769,.72);
      // Stacked plate traced in local coordinates relative to the 19 mm upper pair.
      if(stacked)opening(Math.min(Math.hypot(ax-9.5,y+19.1)-2.83,rect(ax-6.35,y+19.1,1.28,3.48,.18)),true,(y+19.1)/3.5);
      const v=y-(stacked?20.4:9);
      const lower=Math.min(rect(ax-11.1,v,3.49,2.28,.19),Math.hypot(ax-9.5,v)-2.66,
        rect(ax-6.35,v,1.32,3.53,.17),rect((ax-6.86)*.866+(v-.35)*.5,-(ax-6.86)*.5+(v-.35)*.866,1.06,3.65,.22));
      const middle=Math.min(rect(sx,v+19.2,2.3,4.04,.24),Math.hypot(sx,v+17.1)-3.67,
        rect(sx,v+13.5,.98,3,.28),Math.hypot(sx,v+10.5)-2.7);
      const extra=stacked || plane ? 99 : Math.min(Math.hypot(ax-13,v)-2.64,Math.hypot(sx,v)-2.56,rect(sx,v+3,1.99,3.4,.62));
      opening(Math.min(lower,middle,extra),true,v<-7 ? (v+15.5)/8 : v/6.5);
    } else if(kind==="twinAC" || kind==="argentina"){
      const angled=kind==="argentina", dx=Math.abs(x)-6.86, dy=y+(angled?4:0);
      seat(rect(x,y,22,angled?20:12,2),insert,.776,.88);
      const blade=angled?rect(dx*.866-dy*.5,dx*.5+dy*.866,1.14,3.68,.3):rect(Math.abs(x)-6.35,y,1.1,3.62,.24);
      opening(Math.min(blade,Math.hypot(Math.abs(x)-9.5,dy)-2.54,angled?rect(x,y-10.27,1.12,3.55,.28):99),true,angled && y>4?(y-10.27)/3.6:dy/4);
    } else if(kind==="dualDM"){
      seat(rect(x,y,24,26,3),insert,.774);
      const ax=Math.abs(x);
      opening(Math.min(Math.hypot(ax-12.7,y-15.7)-3.78,Math.hypot(ax-9.55,y-9.3)-2.8,Math.hypot(x,y+12.9)-4.57),true,y<0?(y+12.9)/4.6:(y-13)/7);
    } else if(kind==="rsaBank"){
      seat(rect(x+19,y,19.35,24,2.2),insert,.775);
      opening(Math.min(Math.hypot(Math.abs(x+19)-12.7,y-14.3)-3.78,Math.hypot(x+19,y+14.3)-4.57),true,(y-Math.sign(y)*14.3)/4.6);
      const dx=x-20,dy=y-23*Math.max(-1,Math.min(1,Math.round(y/23)));
      const rim=Math.max(Math.abs(dx)-17.7,Math.abs(dy)-9.35,(Math.abs(dx)+Math.abs(dy)-22.4)*.707);
      seat(rim,insert,.748-.14*depth,.83);
      opening(Math.min(Math.hypot(Math.abs(dx)-9.5,dy+1),Math.hypot(dx,dy-2))-2.48,true,dy/4.6);
    } else if(euro || kind==="p40") {
      seat(rect(x,y,26,26,4),insert,.785);
      const r=Math.sqrt(x*x+y*y);
      seat(r-20.1,insert,.76-.22*depth,1.05);
      if(r<20.1) {
        const bowl=sat((r-15)/5.1);
        shade-=bowl*(46+18*depth)-y*.42;
        contact=Math.max(contact,bowl*.45);
        h+=bowl*bowl*.13*depth;
        const p40=kind==="p40";
        opening(p40?Math.min(Math.hypot(x,y)-2.72,Math.hypot(x,Math.abs(y)-9.5)-2.25,Math.hypot(x,Math.abs(y)-13)-2.72):Math.sqrt((Math.abs(x)-9.5)**2+y*y)-2.65,true,p40?x/2.8:y/2.7);
        if(p40 || kind==="schuko") {
          // Side keys and the sprung earth strips on the recessed cup.
          const along=p40?y:x,ax=Math.abs(along),ay=Math.abs(p40?x:y);
          if(ax>14 && ay<6){
            const rail=rect(ax-18.8,y,2.48,4.95,.66);
            seat(rail,insert,.755,.55);
            if(rail<0)shade-=14+ay;
          }
          opening(rect(along,ay-18,3.12,3.12,.53),false);
          const clip=rect(along,ay-17.7,1.92,2.64,.6);
          const arch=sat((ay-15.06)/5.28);
          hardware(clip,.66+.106*arch+.036*Math.sin(arch*Math.PI),steel,.22);
          if(clip<0)shade+=26*Math.sin(arch*Math.PI*2)-18*along;
        } else {
          const pin=Math.sqrt(x*x+(y+10)**2);
          shade-=sat(1-Math.abs(pin-2.45)/2.4)*75;
          hardware(pin-2.4,.88-.035*(pin/2.4)**2,steel,.2);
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
      opening(Math.hypot(Math.abs(x)-9.5,y+(danish?5:0))-(danish?2.62:2.35),true,(y+(danish?5:0))/2.7);
      // Flattened top and curved lower edge of the Danish earth contact.
      if(danish)opening(Math.max(Math.hypot(x,y-7)-3.55,6.45-y),true,(y-8.5)/2.1);
    } else if(kind==="israel" || kind==="thai" || kind==="thaiHybrid"){
      const israeli=kind==="israel", hybrid=kind==="thaiHybrid";
      seat(rect(x,y,25,25,israeli?6:1.4),insert,.785);
      if(israeli)seat(Math.hypot(x,y)-19.6,insert,.777,.55);
      const dx=Math.abs(x)-9.5,dy=israeli?y+2.4:5-y;
      let slot=Math.hypot(dx,dy)-2.55, earth=Math.hypot(x,dy-(israeli?9.5:11.9))-2.65;
      if(israeli){
        // Combined round and legacy angled blade openings.
        slot=Math.min(slot,rect((dx+dy)*.707,(dx-dy)*.707,1.05,3.94,.34));
        earth=Math.min(earth,rect(x,dy-9.5,1.05,3.95,.34));
      } else if(hybrid){
        slot=Math.min(slot,rect(Math.abs(x)-6.35,dy,1.06,x>0?4.18:3.52,.32));
        earth=Math.min(earth,rect(x,dy-11.9,2.66,2.92,dy<11.9?2.6:.55));
      }
      opening(Math.min(slot,earth),true,(dy>5?dy-(israeli?9.5:11.9):dy)/4.2);
    } else if(kind==="southAfrica"){
      seat(rect(x,y,24,25,4),insert,.78);
      opening(Math.min(Math.hypot(Math.abs(x)-12.7,y-14.3)-3.78,Math.hypot(x,y+14.3)-4.57),true,(y-Math.sign(y)*14.3)/4.6);
    } else if(kind==="fivePin" || kind==="china" || kind==="au"){
      const australian=kind==="au", five=kind==="fivePin";
      const sx=australian?x-15:x, sy=australian?y:five?10-y:-y;
      if(australian){
        seat(Math.max(Math.hypot(sx,sy)-15.7,Math.abs(sx)-12.8),insert,.777,.72);
        switchKey(x+14,y,true);
      } else {
        seat(rect(x,y,24,26,1.8),insert,.775);
        if(five){
          const upper=Math.min(rect(Math.abs(x)-6.35,y+15,1.02,3.49,.32),
            Math.hypot(Math.abs(x)-9.5,y+15)-2.42);
          opening(upper,true,(y+15)/3.5);
        }
      }
      // AS/NZS reference circle radius 7.92. The two tilted contacts
      // sit half a radius above its center, earth 10.31 below center.
      const dx=Math.abs(sx)-6.86,dy=sy+3.96;
      opening(Math.min(rect(dx*.8660254-dy*.5,dx*.5+dy*.8660254,1.04,3.45,.33),
        rect(sx,sy-10.31,1.04,3.45,.33)),true,(sy>3?sy-10.31:dy)/3.6);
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
        opening(d,false);
        if(rect(x,cy-(top?1.15:0),top?6.6:3.9,top?1.1:.49,.3)<0){
          rgb=trim;h=.71;shade=0;id=3;
          if(top&&Math.abs(x)<5&&Math.abs((x+10)%2.5-1.25)<.42)hardware(-1,.72,brass);
        }
      } else {
        seat(rect(x,y+10.8,13,3.5,.4),base,.766,.48);
        if (x < -7 && x > -12 && Math.abs(y+10.8)<2.8) rgb=trim;
        hardware(rect(x,y-3,9.4,7.35,.52),.76,steel);
        opening(Math.min(rect(x,y-3,8.6,6.4,.3),rect(x,y-10,3.8,2,.3)),false);
        if(Math.abs(x)<6&&y>-3&&y<1.8&&Math.abs((x+6)%1.5-.75)<.29)hardware(-.5,.6,brass);
      }
    } else {
      if(kind==="uk") {
        const sx=x+7.25;
        switchKey(x-17.2,y+18,false);
        opening(rect(sx,y+4.7,2.28,4.28,.37),true,(y+4.7)/4.3);
        opening(rect(Math.abs(sx)-11.1,y-17.5,3.47,2.27,.32),true,(y-17.5)/2.3);
      } else if(italian) {
        seat(rect(x,y,22.4,14.6,1.35),insert,.777,.78);
        const narrow=Math.hypot(Math.abs(x)-9.5,y)-2.22,wide=Math.hypot(Math.abs(x)-13,y)-2.72;
        opening(Math.min(Math.hypot(x,y)-(kind==="italy"?2.22:2.72),
          kind==="bipasso"?Math.min(narrow,wide):kind==="italy"?narrow:wide));
      } else if(kind==="india") {
        seat(rect(x,y,25,22,2),insert,.77);
        opening(Math.min(Math.hypot(Math.abs(x)-9.55,y-10)-2.78,Math.hypot(x,y+12.2)-3.78),true,(y<0?y+12.2:y-10)/3.8);
      } else {
        const swiss=kind==="swiss", za=kind==="zaCompact";
        seat(rect(x,y,swiss?26:22,swiss?26:16,swiss?3:2),insert,.77);
        const ax=Math.abs(x),ay=Math.abs(y);
        const lip=Math.max(ay-10,ax-17.7,(ax+ay-(swiss?21.7:22.6))*.707);
        seat(lip,insert,.75-.15*depth,.82);
        if(lip<0){
          const wall=sat(1+lip/3);
          contact=Math.max(contact,wall*.55);
          shade-=wall*48;
          h+=.07*wall*wall*depth;
        }
        const dy=y+(swiss?0:za?1:-1), radius=swiss||!za?2.22:2.48;
        opening(Math.min(Math.hypot(ax-9.5,dy),Math.hypot(x,dy-(swiss?5:za?3:-3)))-radius,true,(dy-(ax<4?(swiss?5:za?3:-3):0))/radius);
      }
    }
    if(p[5]){
      const centerScrew=(duplex && kind!=="japan") || euro;
      const endScrews=count===1 && (compact || kind==="japan");
      const dx=centerScrew || endScrews ? x : Math.abs(X)-(ukPlate?30.15+(vertical?0:(count-1)*span/2):hw-6.8);
      const dy=centerScrew ? y : endScrews ? Math.abs(y)-41.65 : Y;
      const r=Math.sqrt(dx*dx+dy*dy);
      if(r<4.5 && (centerScrew || !modules.some(m=>(m.duplex&&m.kind!=="japan")||m.euro))) {
        const a=centerScrew?angles[index]:angles[(endScrews?Y:X)>0?1:2];
        const plane=h;
        seat(r-3.35,trim,plane-.033,.58);
        if(r<2.94){
          hardware(r-2.94,plane+.039-.044*(r/2.94)**2,steel,.24);
          const tx=dx*a[0]-dy*a[1],ty=dx*a[1]+dy*a[0];
          const drive=p[5]===2 ? Math.min(rect(tx,ty,.43,2.06,.14),rect(tx,ty,2.06,.43,.14)) : Math.abs(tx)-.37;
          const cut=sat(.5-drive/(2*aa));
          shade+=15*(1-r/3)+8*Math.sin(10*r)+17*sat(1-Math.abs(drive-.14)/.17)-115*cut;
          h-=.048*cut;
          contact=Math.max(contact,cut*.68);
          rough+=.16*cut;
        }
      }
    }
    if(mark && Math.abs(Y-centerY)<markHeight/2+1+aa && Math.abs(X)<mark.w*scale/2+1+aa){
      const mx=X,my=Y-centerY;
      const step=Math.max(.115,aa*.6);
      const top=coverage(mx-step,my-step),bottom=coverage(mx+step,my+step);
      const area=(top+bottom+coverage(mx+step,my-step)+coverage(mx-step,my+step))*.25;
      h+=brand*area*.026;
      shade+=brand*((bottom-top)*44-area*7);
      rough-=brand*area*.07;
    }else if(!mark && brand && Math.abs(Y-centerY)<markHeight){
      const factor=Math.min(1,markHeight/3);
      const mx=X/factor-1.445,my=(Y-centerY)/factor;
      const stroke=rect(Math.abs(mx+my*.55)-1.45,my,.69,1.5,.31);
      const logo=Math.min(stroke,rect(mx+my*.55-4.34,my,.69,1.5,.31));
      const emboss=brand*sat(.55-logo/(.42+aa));
      h+=emboss*.026;
      shade+=emboss*(my*18+mx*2);
      rough-=emboss*.07;
    }
    if(aging && metallic<.5 && id!==2){
      const age=aging*sat(.61+fb*.58+sat(1-edge/8)*.31);
      rgb=[rgb[0],rgb[1]*(1-.13*age),rgb[2]*(1-.37*age)];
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
