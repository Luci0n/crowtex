"use strict";

// Move only the connected section of a partition. Corners that merely touch
// do not tie two independent dividers together.
function panelDivider(plan, index, axis, far) {
  const other=3-axis, rect=plan[index], pos=rect[axis]+(far ? rect[axis+2] : 0);
  if (pos===0 || pos===100) return null;
  let start=rect[other], end=start+rect[other+2];
  const sides=new Map();
  let previous;
  do {
    previous=sides.size;
    plan.forEach((r,i)=>{
      if (r[other]>=end || r[other]+r[other+2]<=start) return;
      if (r[axis]!==pos && r[axis]+r[axis+2]!==pos) return;
      sides.set(i,r[axis]===pos);
      start=Math.min(start,r[other]);
      end=Math.max(end,r[other]+r[other+2]);
    });
  } while (previous!==sides.size);
  let min=0,max=100;
  for (const [i,right] of sides) {
    const r=plan[i];
    if (right) max=Math.min(max,pos+r[axis+2]-12);
    else min=Math.max(min,pos-r[axis+2]+12);
  }
  return {min,max,pos,move(value){
    const next=plan.map(r=>r.slice()), delta=clamp(value,min,max)-pos;
    for (const [i,right] of sides) {
      if (right) next[i][axis]+=delta;
      next[i][axis+2]+=right ? -delta : delta;
    }
    return next;
  }};
}

// Keep painted housings, accent finishes and switch groups coordinated.
const panelFinishes = [
  ["#384957","#d89539","#cd513e","#e0d9bc"],
  ["#d8d2bf","#29383b","#9d382c","#587974"],
  ["#445b53","#c9b078","#ad4536","#283630"],
  ["#343539","#ce4834","#d29c3f","#d1d5d6"],
  ["#82604a","#e0c18f","#3c5255","#b53e28"],
  ["#768990","#254956","#d77d36","#e3e1ce"],
  ["#224944","#e8d5ac","#b75737","#6fa99a"],
  ["#b27a37","#2c3539","#f0d79d","#882f22"],
];
function shufflePanelColors(type,settings,base,count) {
  const palettes=panelFinishes.filter(([housing])=>housing!==base);
  const [housing,accent,signal,secondary]=palettes[Math.floor(Math.random()*palettes.length)];
  const next={...settings,base:housing};
  if (type!=="blank") next.accent=accent;
  if (type==="breaker") {
    const switches=next.switches?.slice() || [];
    const group=Math.ceil(count/3);
    for (let i=0;i<count;i++) {
      const sw={...switches[i]};
      if (i<group) delete sw.color; // Follow later bank tint edits.
      else sw.color=i<group*2 ? signal : secondary;
      switches[i]=sw;
    }
    next.switches=switches;
  }
  return next;
}

// Shuffle complete parts, leaving the region boundaries and blank plates intact.
function shufflePanelParts(plan) {
  const slots=plan.map((r,i)=>r[0]==="blank"?-1:i).filter(i=>i>=0);
  // Bias toward proportions that keep round instruments and long cable runs legible.
  let bag=slots, best=Infinity;
  for (let attempt=0;attempt<36;attempt++) {
    const order=slots.slice();
    for (let i=order.length-1;i>0;i--) {
      const j=Math.floor(Math.random()*(i+1));
      [order[i],order[j]]=[order[j],order[i]];
    }
    if (order.every((id,k)=>id===slots[k])) continue;
    let score=Math.random();
    order.forEach((id,k)=>{
      const [old,,,w,h]=plan[slots[k]], type=plan[id][0];
      const ratio=w/h;
      if (type===old) score+=.55;
      if (["gauge","turbine","gear"].includes(type)) score+=2*Math.abs(Math.log(ratio));
      if (type==="loom" && Math.max(ratio,1/ratio)<1.7) score+=1.5;
      if (type==="breaker" && ratio<1.25) score+=2;
    });
    if (score<best) {best=score;bag=order;}
  }
  const result=plan.slice();
  slots.forEach((index,k)=>{
    const part=plan[bag[k]];
    result[index]=[part[0],...plan[index].slice(1,5),...part.slice(5)];
  });
  return result;
}

// Cut a complete rectangle at a time. No gaps, overlaps or incomplete cells.
function generatePanelRegions(random=Math.random) {
  const slots=[["blank",0,0,100,100]];
  const target=5+Math.floor(random()*6);
  while(slots.length<target) {
    let best=-1, choice;
    for (const rect of slots) {
      const [,,,w,h]=rect;
      for (const axis of [1,2]) {
        const length=rect[axis+2], across=rect[5-axis];
        if (length<32) continue;
        // Occasionally reserve a long wiring or cooling channel.
        const rail=length>=64 && across>=55 && random()<.22;
        const score=w*h*(.5+random())*(length/across)**.68*(rail?1.6:1);
        if(score>best) { best=score; choice={rect,axis,rail}; }
      }
    }
    if (!choice) break;
    const {rect,axis,rail}=choice, length=rect[axis+2];
    let split=rail ? 16+Math.floor(random()*9) :
      Math.max(16,Math.min(length-16,Math.round(length*(.34+random()*.32))));
    if (random()<.5) split=length-split;
    const second=rect.slice();
    rect[axis+2]=split;
    second[axis]+=split;
    second[axis+2]=length-split;
    slots.push(second);
  }
  return slots;
}

// Pick parts for the physical proportions of each opening. Avoid repeating
// a component throughout the panel or replacing a part with itself.
function fillPanelRegions(slots,cols,rows,random=Math.random,pcb=false) {
  const used=new Map();
  const result=slots.slice();
  const candidates=pcb ? [
    ["chip",1,2],["socket",1,.6],["memory",2,1],["phases",.35,1],["cans",1.6,1],
    ["coil",1.7,.5],["shield",1.2,.7],["ribbon",3,1],["header",3,1],["ports",.5,1],
    ["crystal",2,.6],["cell",1,.5],["dip",2,.6],["diode",1,.7],["cooler",1,.7],["trimmer",1,.5],["fuse",2.5,.5],
    ["relay",1.9,.5],["smd",1.4,1],["slot",2.5,1],["dimm",.6,1]
  ] : [
    ["gauge",1,1.6],["gear",1,1.15],["turbine",1,1.25],
    ["electronic",1.1,1],["machinery",.86,.95],["breaker",1.95,1.55],
    ["classic",1.8,1.15],["honeycomb",1.36,.8],["heatsink",.95,.86],
    ["loom",3.8,1.9],["cables",.54,.85],["pipes",.34,.82]
  ];
  const order=slots.map((_,i)=>i).sort((a,b)=>slots[b][3]*slots[b][4]-slots[a][3]*slots[a][4]);
  for (const i of order) {
    const [old,x,y,w,h]=slots[i], aspect=w*rows/(h*cols);
    let best=Infinity, winner;
    for (const [type,ideal,weight] of candidates) {
      if (old===type) continue;
      const ratio=type==="loom"?Math.max(aspect,1/aspect):aspect;
      const round=["gauge","gear","turbine"].includes(type);
      if (round && (ratio<.69 || ratio>1.46)) continue;
      if (type==="breaker" && ratio<.88) continue;
      if (type==="loom" && ratio<1.6) continue;
      const fit=Math.abs(Math.log(ratio/ideal));
      const cost=-Math.log(Math.max(random(),1e-8))*Math.exp(2.6*fit)*(1+5*(used.get(type)||0))/weight;
      if(cost<best) {winner=type;best=cost;}
    }
    used.set(winner,(used.get(winner)||0)+1);
    result[i]=[winner,x,y,w,h];
  }
  return result;
}

function dialBandEditor(inherited,custom,onChange) {
  const box=document.createElement("details");
  box.className="dial-bands";
  box.innerHTML=`<summary>Color bands<span></span></summary>
    <div class="dial-actions"><button type="button">Three colors</button><button type="button">Clear</button><button type="button">Reset</button></div>
    <div class="dial-zones"><span></span><span></span><span>Start</span><span>End</span></div>
    <small role="status"></small>`;
  const track=box.querySelector("summary span"), grid=box.querySelector(".dial-zones");
  const [all,clear,reset]=box.querySelectorAll("button"), hint=box.querySelector("small");
  let bands=custom || inherited, min, span;
  function paintTrack() {
    track.replaceChildren();
    for (const [lo,hi,color,on] of bands) if (on) {
      const mark=document.createElement("span");
      Object.assign(mark.style,{left:lo*100+"%",width:(hi-lo)*100+"%",background:color});
      track.append(mark);
    }
    reset.disabled=!custom;
    hint.textContent=bands.some(([a,b,,on],i)=>on && bands.slice(i+1).some(([c,d,,show])=>show && a<d && b>c))
      ? "Where bands overlap, the lower row takes priority." : "";
  }
  function commit(next) {
    custom=next;
    bands=next || inherited;
    paintTrack();
    onChange(next);
  }
  const rows=bands.map((_,i)=>{
    const inputs=["enabled","color","start","end"].map((key,j)=>{
      const el=document.createElement("input");
      el.type=["checkbox","color","number","number"][j];
      el.setAttribute("aria-label",`Band ${i+1} ${key}`);
      if (j>1) el.step="any";
      grid.append(el);
      return el;
    });
    const [check,color,from,to]=inputs;
    function refresh() {
      const [lo,hi,tint,on]=bands[i];
      check.checked=on;
      color.value=tint;
      for (const el of [color,from,to]) el.disabled=!on;
      for (const el of [from,to]) {
        el.min=min;
        el.max=min+span;
        el.removeAttribute("aria-invalid");
        el.value=+(min+span*(el===from?lo:hi)).toFixed(6);
      }
    }
    function update(index,value) {
      const next=bands.map(b=>b.slice());
      next[i][index]=value;
      commit(next);
    }
    check.onchange=()=>{ update(3,check.checked); refresh(); };
    color.oninput=()=>update(2,color.value);
    for (const el of [from,to]) {
      el.oninput=()=>{
        const a=from.valueAsNumber,b=to.valueAsNumber;
        if (!(a>=min && a<b && b<=min+span+1e-9)) {
          hint.textContent="Use values within the dial scale, with Start below End.";
          el.setAttribute("aria-invalid","true");
          return;
        }
        const next=bands.map(b=>b.slice());
        next[i][0]=(a-min)/span;
        next[i][1]=Math.min(1,(b-min)/span);
        from.removeAttribute("aria-invalid");
        to.removeAttribute("aria-invalid");
        commit(next);
      };
      el.onblur=()=>{if (el.hasAttribute("aria-invalid")) { refresh(); paintTrack(); }};
      el.onkeydown=e=>{if (e.key==="Enter") {e.preventDefault();el.blur();}};
    }
    return refresh;
  });
  function refresh() { rows.forEach(fn=>fn()); paintTrack(); }
  all.onclick=()=>{commit(dialBands.map(([a,b,c])=>[a,b,c,true]));refresh();};
  clear.onclick=()=>{commit(bands.map(([a,b,c])=>[a,b,c,false]));refresh();};
  reset.onclick=()=>{commit(undefined);refresh();};
  return {box,scale(range) {min=range[0];span=range[1]-min;refresh();}};
}

function dialRangeEditor(defaults,custom,onChange,bandOptions) {
  const box=document.createElement("div"), reset=document.createElement("button");
  box.className="dial-range";
  const fields=["Minimum","Maximum"].map((name,i)=>{
    const label=document.createElement("label"), field=document.createElement("input");
    label.textContent=name;
    field.type="number";
    field.step="0.01";
    field.min="-9999";
    field.max="99999";
    field.value=(custom || defaults)[i];
    field.setAttribute("aria-label","Dial "+name.toLowerCase());
    label.append(field);
    box.append(label);
    return field;
  });
  reset.type="button";
  reset.title="Restore default scale";
  reset.setAttribute("aria-label",reset.title);
  reset.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-reset"/></svg>';
  reset.disabled=!custom;
  const hint=document.createElement("small");
  hint.setAttribute("role","status");
  box.append(reset,hint);
  let current=custom || defaults;
  const editor=dialBandEditor(...bandOptions);
  box.append(editor.box);
  editor.scale(current);
  function invalid(message="") {
    hint.textContent=message;
    hint.hidden=!message;
    fields.forEach(input=>input.setAttribute("aria-invalid",String(!!message)));
  }
  invalid();
  for (const input of fields) {
    input.oninput=()=>{
      const next=fields.map(f=>f.valueAsNumber);
      if (!validDialRange(next)) {
        invalid(next[0]>=next[1] ? "Maximum must exceed minimum." : "Use −9999 to 99999, up to two decimal places.");
        return;
      }
      invalid();
      current=next;
      editor.scale(current);
      reset.disabled=false;
      onChange(next);
    };
    input.onkeydown=e=>{ if (e.key==="Enter") {e.preventDefault(); input.blur();} };
  }
  box.onfocusout=e=>{
    if (!box.contains(e.relatedTarget) && !hint.hidden) {
      fields.forEach((field,i)=>field.value=current[i]);
      invalid();
    }
  };
  reset.onclick=()=>{
    fields.forEach((field,i)=>field.value=defaults[i]);
    current=defaults;
    editor.scale(current);
    invalid();
    reset.disabled=true;
    onChange(undefined);
  };
  return box;
}

function dialTextEditor(value,onChange) {
  const label=document.createElement("label"), input=document.createElement("input");
  label.className="dial-text";
  label.textContent="Custom label";
  input.type="text";
  input.maxLength=12;
  input.placeholder="UNIT";
  input.spellcheck=false;
  input.setAttribute("autocapitalize","off");
  input.value=value || "";
  input.oninput=()=>{
    input.value=cleanDialText(input.value);
    onChange(input.value);
  };
  input.onkeydown=e=>{if (e.key==="Enter") {e.preventDefault();input.blur();}};
  label.append(input);
  return label;
}
function dialReadout(range,value,unit,label) {
  const number=+(range[0]+(range[1]-range[0])*value/100).toFixed(2);
  const suffix=unit===customDialUnit ? label?.trim() || "UNIT" : gaugeUnits[unit || 2];
  return number+(unit===1?"":" "+suffix);
}

function initPanelEditor() {
  const dialog=$("panelEditor"), board=$("panelBoard"), picker=$("panelComponent");
  let plan, selected, action, timer, automatic;
  let parts=panelComponents;
  const fill=slots=>fillPanelRegions(slots,gen.cols,gen.rows,Math.random,parts===boardParts);
  let switchIndex=0;
  function tab(component) {
    $("panelLayoutTab").setAttribute("aria-pressed",String(!component));
    $("panelPartTab").setAttribute("aria-pressed",String(component));
    $("panelSettings").hidden=!component;
    $("panelGeometry").hidden=component;
    action="";
    refresh();
    if (dialog.open) revealUI(component ? $("panelSettings") : $("panelGeometry"),.18,0,component?8:-8);
  }
  $("panelLayoutTab").onclick=()=>tab(false);
  $("panelPartTab").onclick=()=>tab(true);

  let previous;
  function replacePlan(next) {
    previous={plan,selected,automatic};
    $("undoPanelRoll").disabled=false;
    plan=next;
    selected=Math.min(selected,plan.length-1);
    switchIndex=0;
    changed();
  }
  $("shufflePanelParts").onclick=()=>replacePlan(shufflePanelParts(plan));
  $("replacePanelParts").onclick=()=>replacePlan(fill(plan));
  $("newPanelPlan").onclick=()=>{
    let next;
    do {
      next=generatePanelRegions();
    } while(next.length===plan.length && next.every((r,i)=>r.slice(1).every((v,j)=>v===plan[i][j+1])));
    replacePlan(fill(next));
  };
  $("undoPanelRoll").onclick=()=>{
    if (!previous) return;
    ({plan,selected,automatic}=previous);
    previous=null;
    $("undoPanelRoll").disabled=true;
    switchIndex=0;
    action="";
    refresh();
    paint();
  };
  function componentControls() {
    const root=$("panelSettings");
    root.replaceChildren();
    $("panelFooter").querySelector("button[data-reset-part]")?.remove();
    $("panelAuto").hidden=!root.hidden;
    if (root.hidden) return;
    const rect=plan[selected], type=rect[0], custom=rect[5] || {};
    const values=componentParams(gen.detail,type,selected,gen.seed,0,0,gen.surfacePattern,custom);
    const pcb=parts===boardParts;
    if(pcb) {
      values[0]=custom.width ?? gen.detail[6];
      values[4]=custom.count ?? boardCount(type,rect[3]*9.2,rect[4]*9.2,.54+values[0]*.0039,custom.turn);
    }
    const reset=document.createElement("button");
    reset.dataset.resetPart="";
    reset.textContent="Reset component";
    reset.disabled=!rect[5];
    reset.onclick=()=>{ rect.length=5; changed(); };
    function set(key,value) {
      custom[key]=value;
      rect[5]=custom;
      automatic=false;
      reset.disabled=false;
      paint();
    }
    function row() {
      const el=document.createElement("div");
      el.className="panel-row";
      root.append(el);
      return el;
    }
    function field(parent,label,el) {
      const wrapper=document.createElement("label");
      wrapper.textContent=label;
      el.setAttribute("aria-label",label);
      wrapper.append(el);
      parent.append(wrapper);
      return el;
    }
    function tint(parent,label,value,update) {
      const input=field(parent,label,document.createElement("input"));
      input.type="color";
      input.value=value;
      input.oninput=()=>update(input.value);
    }
    function section(title,category,shuffle) {
      const heading=document.createElement("div");
      heading.className="panel-section";
      heading.textContent=title;
      const button=document.createElement("button");
      button.innerHTML='<svg class="icon" aria-hidden="true"><use href="#i-shuffle"/></svg>Shuffle';
      button.id="shufflePanel"+category;
      button.setAttribute("aria-label","Shuffle "+title.toLowerCase()+" for selected component");
      button.onclick=()=>{
        rect[5]=shuffle();
        changed();
        $(button.id).focus({preventScroll:true});
      };
      heading.append(button);
      root.append(heading);
    }
    if (type!=="blank") section("Part settings","Values",()=>{
      const next={...custom};
      for (const input of sliders.querySelectorAll("input")) {
        const key=input.dataset.setting;
        const low=key==="width"?25:key==="power"?20:+input.min;
        const fit={breaker:Math.round(rect[3]/5),classic:Math.round(rect[4]/3),
          electronic:Math.round(rect[4]/3),heatsink:Math.round(rect[3]/3)};
        const high=key==="width"?85:key==="count" && fit[type]
          ? clamp(fit[type],low+2,+input.max) : +input.max;
        next[key]=shuffledRange(low,high,1,+input.value);
      }
      if (type==="breaker") {
        const list=custom.switches?.slice() || [];
        for (let i=0;i<next.count;i++) list[i]={...list[i],on:Math.random()<.65};
        next.switches=list;
      }
      return next;
    });
    let scale,reading;
    if (type==="gauge") {
      const units=field(row(),"Dial label",document.createElement("select"));
      gaugeUnits.forEach((label,i)=>units.add(new Option(i ? label : "Panel default",i)));
      units.value=custom.unit || 0;
      const inherited=custom.unit ? null : gen.dialRange;
      const defaults=inherited || dialRanges[values[16]];
      scale=custom.range || defaults;
      if (custom.unit===customDialUnit) root.append(dialTextEditor(custom.label,text=>{
        set("label",text);
        reading();
      }));
      root.append(dialRangeEditor(defaults,custom.range,next=>{
        scale=next || defaults;
        set("range",next);
        reading();
      },[gen.dialBands || dialBands,custom.bands,next=>set("bands",next)]));
      units.onchange=()=>{
        if (+units.value===customDialUnit) custom.range=scale.slice();
        else delete custom.range;
        set("unit",+units.value);
        componentControls();
      };
    }
    if (pcb && !["blank","chip","die","socket","sensor"].includes(type)) {
      const orientation=field(row(),"Direction",document.createElement("select"));
      orientation.add(new Option("Follow region","auto"));
      orientation.add(new Option("Quarter turn","turn"));
      orientation.value=custom.turn?"turn":"auto";
      orientation.onchange=()=>{set("turn",orientation.value==="turn");componentControls();};
    }
    const sliders=row();
    sliders.classList.add("panel-sliders");
    function slider(key,label,value,min=0,max=100) {
      const input=field(sliders,label,document.createElement("input"));
      input.type="range";
      input.dataset.setting=key;
      input.min=min;
      input.max=max;
      input.value=Math.round(value);
      const output=document.createElement("output");
      input.before(output);
      const read=()=>output.textContent=type==="gauge" && key==="position"
        ? dialReadout(scale,+input.value,values[16],custom.unit ? custom.label : gen.dialText) : input.value+(key==="count"?"":"%");
      if (key==="position") reading=read;
      read();
      input.oninput=()=>{
        set(key,+input.value);
        read();
        if (type==="breaker" && key==="count") switches(+input.value);
      };
    }
    const offset=(hash2(0,0,gen.seed+selected*73+41)-.5)*values[12];
    if (type==="gauge") slider("position","Reading",custom.position ?? clamp(values[11]+offset*.4,0,100));
    if (["gear","turbine"].includes(type)) slider("position","Rotation",custom.position ?? (values[11]+offset*.44+100)%100);
    if (componentCounts[type]) {
      const [name,min,max]=componentCounts[type];
      slider("count",name,type==="pipes"?Math.ceil(values[4]/4):values[4],min,max);
    }
    if (type!=="blank" && type!=="memory") slider("width",pcb?"Package size":type==="classic"?"Slat width":"Part width",values[0]);
    if (["electronic","breaker","machinery"].includes(type)) slider("power","Indicator power",values[10]);
    if (!sliders.childElementCount) sliders.remove();
    if (!pcb || !["blank","smd","coil"].includes(type)) section("Colors","Colors",()=>shufflePanelColors(type,custom,custom.base || gen.base,custom.count ?? values[4]));
    const colors=row();
    if (!pcb || !["blank","smd","coil"].includes(type)) tint(colors,pcb?"Package":"Housing",custom.base || (pcb?"#1e2124":gen.base),v=>set("base",v));
    if (type!=="blank" && (!pcb || ["dimm","slot","relay","transformer","header","ribbon","fingers","cans","dip","diode","trimmer","fuse"].includes(type))) tint(colors,type==="breaker"?"Bank color":"Accent",custom.accent || gen.alt,v=>{
      set("accent",v);
      if (type==="breaker") switches(custom.count ?? values[4]);
    });
    const strip=row();
    strip.classList.add("panel-switches");
    function switches(count) {
      strip.replaceChildren();
      switchIndex=Math.min(switchIndex,count-1);
      const sw=custom.switches?.[switchIndex] || {};
      function patch(key,value) {
        const list=custom.switches || [];
        list[switchIndex]={...list[switchIndex],[key]:value};
        set("switches",list);
      }
      const choose=field(strip,"Switch",document.createElement("select"));
      for (let i=0;i<count;i++) choose.add(new Option(String(i+1),i));
      choose.value=switchIndex;
      choose.onchange=()=>{switchIndex=+choose.value; switches(count);};
      tint(strip,"Lever color",sw.color || custom.accent || gen.alt,v=>patch("color",v));
      const state=field(strip,"State",document.createElement("select"));
      for (const label of ["Auto","On","Off"]) state.add(new Option(label,label));
      state.value=sw.on==null?"Auto":sw.on?"On":"Off";
      state.onchange=()=>patch("on",state.value==="Auto"?null:state.value==="On");
    }
    if (type==="breaker") switches(values[4]);
    else strip.remove();
    $("panelFooter").prepend(reset);
  }

  function bounds(){
    [...board.children].forEach((button,i)=>{
      const [type,x,y,w,h]=plan[i];
      Object.assign(button.style,{left:x+"%",top:y+"%",width:w+"%",height:h+"%"});
      const label=parts[type]+" "+w+" × "+h;
      button.title=label;
      button.setAttribute("aria-label",label);
    });
    $("panelSize").textContent=plan[selected][3]+"% × "+plan[selected][4]+"%";
  }
  function paint() {
    clearTimeout(timer);
    timer=setTimeout(()=>{
      if (!dialog.open) return;
      const g={...gen,cols:1,rows:1,panelPlan:plan,layers:[]};
      const data=makeProcedural(g,320);
      $("panelRender").getContext("2d").putImageData(new ImageData(data,320,320),0,0);
    },75);
  }
  function join(index) {
    const [,x,y,w,h]=plan[selected], [,a,b,c,d]=plan[index];
    if ((x===a && w===c && (y+h===b || b+d===y)) ||
        (y===b && h===d && (x+w===a || a+c===x)))
      return [plan[selected][0],Math.min(x,a),Math.min(y,b),Math.max(x+w,a+c)-Math.min(x,a),Math.max(y+h,b+d)-Math.min(y,b),...plan[selected].slice(5)];
  }
  function choose(i) {
    if (action && i!==selected) {
      if (action==="swap") {
        const a=plan[selected], b=plan[i];
        plan[i]=[a[0],...b.slice(1,5),...a.slice(5)];
        plan[selected]=[b[0],...a.slice(1,5),...b.slice(5)];
      }
      else {
        plan[selected]=join(i);
        plan.splice(i,1);
        i=selected-(i<selected?1:0);
      }
      automatic=false;
      paint();
    }
    selected=i;
    switchIndex=0;
    action="";
    refresh();
    board.children[i].focus({preventScroll:true});
  }
  function refresh() {
    const rect=plan[selected];
    picker.value=rect[0];
    componentControls();
    $("panelHint").classList.toggle("panel-prompt",!!action);
    $("panelHint").textContent=action==="merge" ? "Choose a lit neighbor to absorb it." :
      action==="swap" ? "Choose a second component to swap." :
      $("panelSettings").hidden ? "Select a region to change its part or move its edges." : "Changes affect only the selected component.";
    board.replaceChildren(...plan.map((r,i)=>{
      const button=document.createElement("button");
      button.type="button";
      button.setAttribute("aria-pressed",String(i===selected));
      button.disabled=action==="merge" && i!==selected && !join(i);
      button.onclick=()=>choose(i);
      return button;
    }));
    bounds();
    $("shufflePanelParts").disabled=plan.filter(r=>r[0]!=="blank").length<2;
    $("panelSwap").disabled=plan.length<2;
    $("panelMerge").disabled=!plan.some((_,i)=>join(i));
    $("panelSwap").setAttribute("aria-pressed",String(action==="swap"));
    $("panelMerge").setAttribute("aria-pressed",String(action==="merge"));
    for (const axis of [1,2]) {
      const split=$(axis===1?"panelColumns":"panelRows");
      split.disabled=rect[axis+2]<24 || plan.length>=32;
      split.onclick=()=>{
        const other=rect.slice(0,5);
        rect[axis+2]=Math.floor(rect[axis+2]/2);
        other[axis]+=rect[axis+2];
        other[axis+2]-=rect[axis+2];
        other[0]="blank";
        plan.push(other);
        selected=plan.length-1;
        changed();
        picker.focus();
      };
    }
    const sliders=$("panelEdges");
    sliders.replaceChildren();
    for (const [name,axis,far] of [["Left",1,false],["Right",1,true],["Top",2,false],["Bottom",2,true]]) {
      const edge=panelDivider(plan,selected,axis,far);
      if (!edge) continue;
      const label=document.createElement("label"), slider=document.createElement("input");
      label.textContent=name;
      slider.type="range";
      slider.min=edge.min;
      slider.max=edge.max;
      slider.value=edge.pos;
      slider.disabled=edge.min===edge.max;
      slider.oninput=()=>{
        plan=edge.move(+slider.value);
        automatic=false;
        bounds();
        paint();
      };
      slider.onchange=()=>{
        const focused=document.activeElement===slider;
        refresh();
        if (focused) sliders.querySelector('[aria-label="'+name+'"]')?.focus({preventScroll:true});
      };
      slider.setAttribute("aria-label",name);
      label.append(slider);
      sliders.append(label);
    }
  }
  function changed() { automatic=false; action=""; refresh(); paint(); }
  function reset() {
    plan=panelLayout({...gen,panelPlan:null});
    selected=0;
    changed();
    automatic=true;
  }
  $("editPanel").onclick=()=>{
    parts=gen.surfacePattern.startsWith("pcb") ? boardParts : panelComponents;
    $("panelTitle").textContent=parts===boardParts?"Arrange board":"Arrange panel";
    picker.replaceChildren(...Object.entries(parts).map(([key,label])=>new Option(label,key)));
    selected=0;
    action="";
    automatic=!gen.panelPlan;
    previous=null;
    $("undoPanelRoll").disabled=true;
    plan=structuredClone(panelLayout(gen));
    switchIndex=0;
    tab(false);
    dialog.showModal();
    paint();
  };
  picker.onchange=()=>{ plan[selected].length=5; plan[selected][0]=picker.value; switchIndex=0; changed(); };
  $("panelSwap").onclick=()=>{action=action==="swap"?"":"swap";refresh();};
  $("panelMerge").onclick=()=>{action=action==="merge"?"":"merge";refresh();};
  $("panelAuto").onclick=reset;
  $("panelApply").onclick=()=>{
    if (!validPanelPlan(plan,parts)) return;
    historyCommit();
    if (automatic) delete gen.panelPlan;
    else gen.panelPlan=plan.map(rect=>{
      const settings=cleanComponent(rect[0],rect[5]);
      return Object.keys(settings).length ? [...rect.slice(0,5),settings] : rect.slice(0,5);
    });
    dialog.close();
    updateGenControls();
    genChange();
  };
}
initPanelEditor();
