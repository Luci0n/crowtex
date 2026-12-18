"use strict";

// Worker-side encoders consume one frame at a time. Round cumulative time
// rather than individual durations so fractional frame rates stay in sync.
function animatedImage({format,w,fps,quality,colors,loop}){
  const duration=(i,hz)=>Math.round((i+1)*hz/fps)-Math.round(i*hz/fps);
  if(format==="gif"){
    const {GIFEncoder,quantize,applyPalette}=gifCodec(),gif=GIFEncoder();
    return {
      add(pixels,i,preview=false){
        let alpha=false;
        for(let j=3;j<pixels.length;j+=4){
          if(pixels[j]<128){
            pixels.fill(0,j-3,j+1);
            alpha=true;
          }else pixels[j]=255;
        }
        const format=alpha?"rgba4444":"rgb565";
        const palette=quantize(pixels,colors,{format,oneBitAlpha:true});
        const transparentIndex=alpha ? palette.findIndex(c=>c[3]===0) : -1;
        const indices=applyPalette(pixels,palette,format);
        if(preview) for(let j=0;j<indices.length;j++){
          const color=palette[indices[j]];
          pixels.set(color,j*4);
        }
        gif.writeFrame(indices,w,w,{palette,transparent:alpha,transparentIndex,
          dispose:2,repeat:loop?0:-1,delay:duration(i,100)*10});
      },
      finish(){
        gif.finish();
        return new Blob([gif.bytesView()],{type:"image/gif"});
      }
    };
  }
  // The browser supplies each compressed frame. Mux its image chunks into
  // a RIFF animation, replacing the full canvas even for transparent pixels.
  const canvas=new OffscreenCanvas(w,w),ctx=canvas.getContext("2d");
  const le=n=>[n&255,n>>>8&255,n>>>16&255,n>>>24&255];
  const u24=n=>le(n).slice(0,3);
  function chunk(name,body){
    return new Blob([name,new Uint8Array(le(body.size)),body,new Uint8Array(body.size%2)]);
  }
  const frames=[
    chunk("VP8X",new Blob([new Uint8Array([18,0,0,0,...u24(w-1),...u24(w-1)])])),
    chunk("ANIM",new Blob([new Uint8Array([0,0,0,0,loop?0:1,0])]))
  ];
  return {
    async add(pixels,i,preview=false){
      ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer,pixels.byteOffset,pixels.byteLength),w,w),0,0);
      const blob=await canvas.convertToBlob({type:"image/webp",quality:quality/100});
      if(blob.type!=="image/webp")throw Error("This browser cannot encode WebP. Choose GIF or PNG.");
      if(preview){
        const decoded=await createImageBitmap(blob);
        ctx.clearRect(0,0,w,w);
        ctx.drawImage(decoded,0,0);
        decoded.close();
        pixels.set(ctx.getImageData(0,0,w,w).data);
      }
      const buf=await blob.arrayBuffer(),view=new DataView(buf);
      const parts=[new Uint8Array([0,0,0,0,0,0,...u24(w-1),...u24(w-1),...u24(duration(i,1000)),2])];
      let image=false;
      for(let p=12;p+8<=buf.byteLength;){
        const tag=String.fromCharCode(...new Uint8Array(buf,p,4)),size=view.getUint32(p+4,true);
        const next=p+8+size+(size%2);
        if(tag==="VP8 " || tag==="VP8L")image=true;
        if(image || tag==="ALPH")parts.push(blob.slice(p,next));
        if(image)break;
        p=next;
      }
      if(!image)throw Error("Missing WebP frame.");
      frames.push(chunk("ANMF",new Blob(parts)));
    },
    finish(){
      const body=new Blob(["WEBP",...frames]);
      return new Blob(["RIFF",new Uint8Array(le(body.size)),body],{type:"image/webp"});
    }
  };
}
