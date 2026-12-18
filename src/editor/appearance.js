(()=>{
 const $q=(s,p=document)=>p.querySelector(s);
 const icons={
 generate:'<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M8 5l9 5"/>',
 layers:'<path d="m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5"/>',
 color:'<circle cx="12" cy="8.5" r="5.8"/><circle cx="8.4" cy="15" r="5.8"/><circle cx="15.6" cy="15" r="5.8"/>',
 maps:'<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 12h18M12 3v18M12 12l8-8M15 12l6-6M3 17l5-5"/>',
 size:'<path d="M3 9V4a1 1 0 0 1 1-1h5m6 0h5a1 1 0 0 1 1 1v5m0 6v5a1 1 0 0 1-1 1h-5m-6 0H4a1 1 0 0 1-1-1v-5"/><rect x="8" y="8" width="8" height="8" rx="1.4"/>'
 };
 for(const b of document.querySelectorAll(".studioDest"))$q("svg",b).innerHTML=icons[b.dataset.dest];
 const more=$q(".smoke-pref");
 const row=document.createElement("div");row.className="menu-row";
 row.innerHTML='<label for="finishLook">Appearance</label><select id="finishLook"><option value="graphite">Graphite</option><option value="smoke">Smoked glass</option></select>';
 more.before(row);
 const choose=$q("select",row);
 const theme=new URLSearchParams(location.search).get("look");
 choose.value=theme==="smoke"||theme==="graphite"?theme:preference("finishLook","smoke");
 function apply(){document.body.dataset.finish=choose.value}
 choose.onchange=()=>{apply();const url=new URL(location.href);url.searchParams.delete("look");history.replaceState(history.state,"",url);try{localStorage.setItem("crowtex.finishLook",JSON.stringify(choose.value))}catch{}};
 apply();
 for(const id of ["layerAdd","placeMaterial"]){
 const b=document.getElementById(id);
 b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true" class="icon">'+(id==="layerAdd"?'<path d="M5 12h14M12 5v14"/>':'<path d="M12 3 3 8v9l9 5 9-5V8zM3 8l9 5 9-5M12 13v9"/>')+'</svg>'+b.textContent.replace(/^\+ /,"");
 }
 const tiles=[...document.querySelectorAll("#materialColorControls .gen-colors input[type=color]")];
 function swatches(){
 for(const input of tiles){
 const label=input.parentElement;
 const hex=input.value.toUpperCase();
 if(label.dataset.hex!==hex)label.dataset.hex=hex;
 const [r,g,b]=hex.slice(1).match(/../g).map(v=>{const x=parseInt(v,16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});
 label.style.setProperty("--contrast",.2126*r+.7152*g+.0722*b>.179?"#000":"#fff");
 }
 }
 const sliders=new Set();
 const visible=new IntersectionObserver(items=>{for(const item of items){if(item.isIntersecting){sliders.add(item.target);progress(item.target)}else sliders.delete(item.target)}});
 function progress(n){const a=Number(n.min||0),b=Number(n.max||100);const pct=100*(Number(n.value)-a)/(b-a);n.style.setProperty("--fill",pct+"%")}
 for(const n of document.querySelectorAll(".settings-grid input[type=range]"))visible.observe(n);
 function update(){swatches();for(const n of sliders)progress(n)}
 document.addEventListener("input",ev=>{if(ev.target.type==="range")progress(ev.target);if(ev.target.type==="color")swatches()});
 document.addEventListener("click",()=>requestAnimationFrame(update));
 editorEvents.addEventListener("output-drawn",update);
 update();
})();
