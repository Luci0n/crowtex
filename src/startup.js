"use strict";

initFx();
initActiveEffects();
initMaps();
initGenerator();
initPrecision();
initMaterialHistory();
initCompactUI();
initDesktopInspector();
initStablePreview();
if (matchMedia("(max-width: 900px) and (orientation: portrait), (max-width: 600px)").matches)
  selectView("converted");
initInspector();
