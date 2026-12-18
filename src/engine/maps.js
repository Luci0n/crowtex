"use strict";

const mapDefaults = {
  litSource: "simple",
  litOrientation: "auto",
  litReflection: "camera",
  litEffects: "grade",
  litDirection: "315",
  litElevation: "42",
  litAmbient: "38",
  litShadows: "78",
  litHighlights: "85",
  mapAOStrength: "100",
  mapAORadius: "8",
  metallicMode: "auto",
  metallicAmount: "100",
  emissionMode: "auto",
  emissionThreshold: "70",
  emissionAmount: "100",
  thicknessMode: "auto",
  thicknessAmount: "100",
  packR: "metallic",
  packG: "occlusion",
  packB: "zero",
  packA: "smoothness",
  heightSource: "auto",
  materialPhysicalScale: "100",
  heightStrength: "100",
  heightSmooth: "1",
  heightInvert: false,
  normalStrength: "100",
  normalFormat: "gl",
  roughnessBase: "0",
  roughnessVariation: "100",
  roughnessInvert: false,
};
function resizeField(data, sw, sh, w, h) {
  if (sw === w && sh === h) return data;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let xa = Math.floor((x * sw) / w),
        xb = Math.max(xa + 1, Math.floor(((x + 1) * sw) / w)),
        ya = Math.floor((y * sh) / h),
        yb = Math.max(ya + 1, Math.floor(((y + 1) * sh) / h)),
        sum = 0,
        count = 0;
      for (let yy = ya; yy < Math.min(sh, yb); yy++)
        for (let xx = xa; xx < Math.min(sw, xb); xx++) {
          sum += data[yy * sw + xx];
          count++;
        }
      out[y * w + x] = sum / Math.max(1, count);
    }
  return out;
}
function blurField(data, w, h, r, wrap = true) {
  if (!r) return new Float32Array(data);
  const tmp = new Float32Array(w * h),
    out = new Float32Array(w * h),
    ix = (n) => (wrap ? mod(n, w) : clamp(n, 0, w - 1)),
    iy = (n) => (wrap ? mod(n, h) : clamp(n, 0, h - 1)),
    den = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let d = -r; d <= r; d++) sum += data[y * w + ix(d)];
    for (let x = 0; x < w; x++) {
      tmp[y * w + x] = sum / den;
      sum += data[y * w + ix(x + r + 1)] - data[y * w + ix(x - r)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let d = -r; d <= r; d++) sum += tmp[iy(d) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / den;
      sum += tmp[iy(y + r + 1) * w + x] - tmp[iy(y - r) * w + x];
    }
  }
  return out;
}
function createMaps(
  {
    w,
    h,
    luminance,
    geometry,
    microGeometry, normalGeometry, normalDetail, occlusionGeometry, occlusionDetail,
    paneTiltX,
    paneTiltY,
    fittingGeometry,
    contactShadow,
    glassProfile,
    roughness,
    alpha,
    wrap,
    heightCalibration,
  },
  cfg,
) {
  const input = cfg.heightSource === "auto" && geometry ? geometry : luminance,
    blur = blurField(input, w, h, +cfg.heightSmooth, wrap),
    height = new Float32Array(w * h),
    normal = new Uint8ClampedArray(w * h * 4),
    heightPNG = new Uint8ClampedArray(w * h * 4),
    roughPNG = new Uint8ClampedArray(w * h * 4);
  const micro =
    input === geometry && microGeometry
      ? blurField(microGeometry, w, h, Math.floor(+cfg.heightSmooth / 3), wrap)
      : null;
  const displacement =
    input === geometry && (heightCalibration || contactShadow || glassProfile) ? new Float32Array(w * h) : null;
  const fittingSmooth = Math.floor(+cfg.heightSmooth / 3);
  const fittingInput =
    input === geometry && fittingGeometry
      ? fittingSmooth
        ? blurField(fittingGeometry, w, h, fittingSmooth, wrap)
        : fittingGeometry
      : null;
  const strength = +cfg.heightStrength / 100,
    normalStrength = +cfg.normalStrength / 100,
    roughBias = +cfg.roughnessBase / 100,
    roughVar = +cfg.roughnessVariation / 100;
  const sizeMultiplier = (+cfg.materialPhysicalScale || 100) / 100;
  const measured = input === geometry && heightCalibration;
  const rangeMultiplier = measured ? Math.max(1, strength) : 1,
    encodedStrength = strength / rangeMultiplier;
  const calibration = measured
    ? {
        width: heightCalibration.width * sizeMultiplier,
        height: heightCalibration.height * sizeMultiplier,
        range: heightCalibration.range * sizeMultiplier * rangeMultiplier,
      }
    : null;
  const normalScale =
    input === geometry &&
    ["fluted", "hammered", "block", "cracked", "broken", "tempered", "stained"].includes(glassProfile)
      ? Math.max(w, h) * 0.34
      : 6;
  // At default strength a full-scale tilt of 100 is a slope of 0.16 (~9 degrees).
  const tilt = input === geometry && paneTiltX && paneTiltY ? (cfg.heightInvert ? -0.0016 : 0.0016) : 0;
  const normalRange=measured && normalGeometry ? measured.normalRange*sizeMultiplier*rangeMultiplier : calibration?.range;
  const nxScale = calibration ? (w * normalRange) / calibration.width : normalScale,
    nyScale = calibration ? (h * normalRange) / calibration.height : normalScale;
  const fittingDisplacement = fittingInput && encodedStrength ? new Float32Array(w * h) : null,
    fittingAxes = fittingDisplacement ? [new Float32Array(w), new Float32Array(h)] : null;
  const reliefEdges = input === geometry ? [new Float32Array(w), new Float32Array(h)] : null;
  let mean = 0;
  for (let i = 0; i < height.length; i++) mean += roughness ? roughness[i] : 0.58;
  mean /= height.length;
  for (let i = 0; i < height.length; i++) {
    const structural = 0.5 + (blur[i] - 0.5) * encodedStrength,
      fitting = (fittingInput?.[i] ?? 0) * encodedStrength;
    const withDetail = clamp(structural + (micro?.[i] ?? 0) * encodedStrength + fitting, 0, 1);
    height[i] = cfg.heightInvert ? 1 - withDetail : withDetail;
    if (displacement) {
      const level = clamp(structural, 0, 1);
      displacement[i] = cfg.heightInvert ? 1 - level : level;
    }
    if (fittingDisplacement) {
      fittingDisplacement[i] = cfg.heightInvert ? -fitting : fitting;
      const x = i % w,
        y = h - 1 - Math.floor(i / w);
      fittingAxes[0][x] = Math.max(fittingAxes[0][x], Math.abs(fitting));
      fittingAxes[1][y] = Math.max(fittingAxes[1][y], Math.abs(fitting));
    }
  }
  // Alternate relief inputs exist only when the user split these channels.
  function channelField(field, detail) {
    if (input!==geometry || !field) return null;
    const structural=blurField(field,w,h,+cfg.heightSmooth,wrap);
    const small=detail && blurField(detail,w,h,fittingSmooth,wrap);
    const out=new Float32Array(w*h);
    for(let i=0;i<out.length;i++) {
      const value=clamp(.5+(structural[i]-.5+(small?.[i]||0))*encodedStrength,0,1);
      out[i]=cfg.heightInvert?1-value:value;
    }
    return out;
  }
  const gradients=channelField(normalGeometry,normalDetail) || height;
  const occlusionField=channelField(occlusionGeometry,measured?.structuralHeight?null:occlusionDetail);
  // Gradients and roughness share one readback. Keep full precision
  // displacement and mesh edge reductions on the CPU.
  const packed = typeof materialGPU!=="undefined" && (roughness || luminance) instanceof Float32Array &&
    !tilt && w*h>=65536 && Math.max(w,h)<=2048 &&
    materialGPU.run("gradients",w,h,wrap,gradients,roughness || luminance,-nxScale*normalStrength,
      nyScale*normalStrength*(cfg.normalFormat==="dx"?-1:1),roughVar,mean*(1-roughVar)+roughBias,!roughness);
  const at = (x, y) =>
    gradients[(wrap ? mod(y, h) : clamp(y, 0, h - 1)) * w + (wrap ? mod(x, w) : clamp(x, 0, w - 1))];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = i * 4,
        hv = height[i],
        gx = packed ? 0 :
          (at(x + 1, y - 1) +
            2 * at(x + 1, y) +
            at(x + 1, y + 1) -
            at(x - 1, y - 1) -
            2 * at(x - 1, y) -
            at(x - 1, y + 1)) /
          8,
        gy = packed ? 0 :
          (at(x - 1, y + 1) +
            2 * at(x, y + 1) +
            at(x + 1, y + 1) -
            at(x - 1, y - 1) -
            2 * at(x, y - 1) -
            at(x + 1, y - 1)) /
          8;
      if (reliefEdges) {
        const base = displacement || height;
        if (x > 0)
          reliefEdges[0][x] = Math.max(
            reliefEdges[0][x],
            Math.abs(
              base[i] -
                base[i - 1] +
                (fittingDisplacement ? fittingDisplacement[i] - fittingDisplacement[i - 1] : 0),
            ),
          );
        if (y > 0)
          reliefEdges[1][h - y] = Math.max(
            reliefEdges[1][h - y],
            Math.abs(
              base[i] -
                base[i - w] +
                (fittingDisplacement ? fittingDisplacement[i] - fittingDisplacement[i - w] : 0),
            ),
          );
      }
      let rv;
      if (packed) {
        normal[k]=packed[k];
        normal[k+1]=packed[k+1];
        normal[k+2]=packed[k+2];
        rv=packed[k+3]/255;
      } else {
        const sx = (-gx * nxScale + (tilt ? paneTiltX[i] * tilt : 0)) * normalStrength,
          sy = (gy * nyScale + (tilt ? paneTiltY[i] * tilt : 0)) * normalStrength * (cfg.normalFormat === "dx" ? -1 : 1),
          len = Math.hypot(sx, sy, 1);
        normal[k] = Math.round(((sx / len) * 0.5 + 0.5) * 255);
        normal[k + 1] = Math.round(((sy / len) * 0.5 + 0.5) * 255);
        normal[k + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        rv = roughness
          ? roughness[i]
          : clamp(0.58 + Math.abs(luminance[i] - 0.5) * 0.28 + Math.hypot(gx, gy) * 0.22, 0, 1);
        rv = clamp(mean + (rv - mean) * roughVar + roughBias, 0, 1);
      }
      normal[k + 3] = alpha[i];
      if (cfg.roughnessInvert) rv = 1 - rv;
      heightPNG[k] = heightPNG[k + 1] = heightPNG[k + 2] = Math.round((measured?.structuralHeight ? displacement[i] : hv) * 255);
      heightPNG[k + 3] = alpha[i];
      roughPNG[k] = roughPNG[k + 1] = roughPNG[k + 2] = Math.round(rv * 255);
      roughPNG[k + 3] = alpha[i];
    }
  return {
    height: heightPNG,
    normal,
    roughness: roughPNG,
    // Packed channels and 16-bit PNGs must use the same relief as the
    // 8-bit height image and displaced mesh. Fine detail stays in normals.
    heightField: measured?.structuralHeight ? displacement : height,
    occlusionField,
    displacement,
    fittingDisplacement,
    fittingAxes,
    reliefEdges,
    calibration,
    w,
    h,
  };
}

// Flat, orthographic lighting in texture space. Sample the same UV at every
// export size, with no viewport, environment background or camera transform.
function bakeLitMap(m,rgba,cfg=m.cfg,step=1){
  const {w,h,source,normal,roughness,heightField}=m;
  const ao=sampleScalar(m,"occlusion"),metal=sampleScalar(m,"metallic"),emit=sampleScalar(m,"emission");
  const angle=cfg.litDirection*Math.PI/180,elevation=cfg.litElevation*Math.PI/180;
  const dx=Math.sin(angle),dy=Math.cos(angle),z=Math.sin(elevation),side=Math.cos(elevation);
  const flip=m.cfg.normalFormat==="dx"?-1:1,half=1/Math.sqrt(2+2*z);
  const shade=cfg.litShadows/100,shine=cfg.litHighlights/100,fill=cfg.litAmbient/100;
  const scale=Math.max(w,h),range=m.calibration ? m.calibration.range/m.calibration.width : .045;
  const taps=[];
  if(shade && side>.001){
    for(let d=Math.max(1,scale/512);d<=Math.max(1,scale*.055);d*=1.9){
      const x=Math.round(dx*d),y=Math.round(-dy*d);
      taps.push({x,y,rise:d*z/(side*scale*range),soft:1/(.035+2*d/(scale*range))});
    }
  }
  const out=new Uint8ClampedArray(4*Math.ceil(w/step)*Math.ceil(h/step));
  let k=0;
  for(let y=0;y<h;y+=step)for(let x=0;x<w;x+=step,k+=4){
    const i=x+y*w,p=i*4;
    if(!rgba[p+3])continue;
    const nx=(normal[p]-127.5)/127.5,ny=flip*(normal[p+1]-127.5)/127.5,nz=normal[p+2]/127.5-1;
    const facing=(nx*dx+ny*dy)*side+nz*z;
    const gloss=1-roughness[p]/255,metallic=metal[i]/255;
    let blocker=0;
    for(const tap of taps){
      let u=x+tap.x,v=y+tap.y;
      if(u<0||u>=w||v<0||v>=h){
        if(!source.wrap)continue;
        u=(u+w)%w;v=(v+h)%h;
      }
      const j=v*w+u;
      const occluder=(heightField[j]-heightField[i]-tap.rise)*tap.soft;
      if(occluder>0)blocker=Math.max(blocker,Math.min(1,occluder)*source.alpha[j]/255);
    }
    const visibility=1-shade*blocker,cavity=1-shade*(1-ao[i]/255);
    const diffuse=(fill+Math.max(0,facing)*.92*visibility)*cavity*(1-.34*metallic);
    const nh=Math.min(1,Math.max(0,(facing+nz)*half));
    const spec=facing>0 ? shine*visibility*cavity*(.06+gloss*gloss)*Math.pow(nh,5+gloss**3*84) : 0;
    const emission=emit[i]/255;
    for(let c=0;c<3;c++){
      const base=rgba[p+c],tint=source.rgb[3*i+c];
      out[k+c]=Math.sqrt(base*base*diffuse+spec*((1-metallic)*12500+metallic*base*base*2)+emission*tint*tint);
    }
    out[k+3]=rgba[p+3];
  }
  return out;
}

const mapKinds = [
    "albedo",
    "lit",
    "normal",
    "height",
    "roughness",
    "occlusion",
    "metallic",
    "emission",
    "opacity",
    "thickness",
    "materialId",
    "packed",
  ],
  previewKinds = ["albedo", "normal", "height", "roughness", "occlusion", "metallic", "emission", "opacity"],
  previewMapIds = previewKinds.map((kind) => "previewUse_" + kind);
