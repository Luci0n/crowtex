# CrowTex script map

[Development guide](architecture.md) · [Procedural algorithms](algorithms.md) · [Testing](testing.md)

Start with the path of an edit. The arrows show requests and data, including work that crosses a worker boundary. The numbered index below gives the actual loading order in [index.html](../index.html). These are classic scripts sharing a scope, so an arrow does not imply an ES module import.

## From opening the editor to exporting

```mermaid
flowchart TB
    Boot["startup.js → session.js<br/>Initialize and recover"] --> Editor
    Project["project.js · history.js<br/>Open or undo"] --> Editor
    Library["library/browser.js<br/>Apply a preset"] --> Editor
    Editor["editor/state.js · controls.js<br/>Current material and edits"] --> Pipeline["render/pipeline.js<br/>Schedule and check cache"]
    Pipeline -->|Cache miss| Workers["render/workers.js<br/>Build and run worker jobs"]
    Compute["render/compute.js<br/>Test and run WebGL 2 passes"] -.->|Optional periodic noise| Workers
    Compute -.->|Optional gradients and roughness| Map
    Compute -.->|Optional occlusion| Source
    Editor --> Motion["render/interaction.js<br/>Schedule interactive draws"]
    Motion --> View
    Workers --> Gen["engine/generate.js<br/>Sample the material"]
    Pipeline -.->|Local fallback| Gen
    Gen --> Raw["RGBA and surface channels"]
    Pipeline -->|Cache hit| Raw
    Raw --> Proc["engine/processing.js<br/>Color, palette and FX"]
    Raw --> Source["editor/maps.js<br/>Capture map source"]
    Proc -.->|Output alpha| Source
    Source --> Map["engine/maps.js<br/>Derive material maps"]
    Map --> Pack["export/maps.js<br/>Encode channels and ZIP"]
    Map --> View["preview/webgl.js<br/>Draw the lit mesh"]
    Proc --> View
    View -.->|Fallback| CPU["preview/software.js"]
    CPU --> Image["export/image.js<br/>Texture or rendered image"]
    View --> Image
    Proc --> Image
```

A **preset edit** enters at the library. A **camera change** can redraw the mesh using existing textures. An **imported image** enters the processing and map paths without running a procedural kernel. See [preview scheduling](architecture.md#preview-scheduling) for discarded jobs and cache limits.

## Inside a procedural job

Here arrows point from the consumer to the code it uses. The worker assembles a subset of the engine with `generatorSource()`. Follow these paths when an effect works on the main thread but fails in a worker.

```mermaid
flowchart LR
    G["generate.js<br/>makeProcedural"] --> MathLib["math.js<br/>Hash and wrapped fields"]
    G --> ME["mechanical.js<br/>Modular parts and finishes"]
    ME --> PCB["circuit.js<br/>Board layouts and component footprints"]
    G --> S["surfaces.js<br/>Cells and advanced materials"]
    S --> Fabric["fabric.js<br/>Motifs and yarn"]
    G --> Glass["glass.js<br/>Fracture and reflection fields"]
    G --> Plant["plants.js<br/>Turf, litter and cards"]
    G --> Door["doors.js<br/>Leaf and hardware"]
    G --> Win["windows.js<br/>Panes and façades"]
    Door --> Arch["architecture.js<br/>Walls, frames and glass"]
    Win --> Arch
    G --> Road["roads.js<br/>Paint masks"]
    G --> Decal["decals.js<br/>Paint and lettering"]
    Decal --> Font["marker-font.js<br/>Glyph data via math.js"]
    G --> Layer["layers.js<br/>Geometry masks and marks"]
```

For example, changing **woven cloth** starts in `advancedPixel`, which handles the basic weave itself. Changing a **Persian rug** follows its branch into `persianCarpetPixel`. A **glass door** uses the shared glazing helpers, while a **broken pane** uses the standalone fracture routines.

## Runtime index

Use the directory in the link to distinguish the three files named `maps.js` and the two named `controls.js`. The last column gives a useful neighbor to inspect, including shared state and data dependencies.

| Order | Script | Responsibility | Related code |
| ---: | --- | --- | --- |
| 1 | [marker-font.js](../marker-font.js) | Supplies marker glyphs | math → decals |
| 2 | [src/engine/math.js](../src/engine/math.js) | Provides hash, interpolation, periodic noise and channel allocation | generate |
| 3 | [src/engine/processing.js](../src/engine/processing.js) | Applies color adjustments, palette mapping, dithering and baked FX | editor/palette, editor/effects |
| 4 | [src/engine/definitions.js](../src/engine/definitions.js) | Declares surfaces, layouts, layer options and defaults | validate, editor/design |
| 5 | [src/engine/architecture.js](../src/engine/architecture.js) | Shares glazing, frame relief, wall sampling and physical scale | doors, windows |
| 6 | [src/engine/doors.js](../src/engine/doors.js) | Resolves leaf layouts and samples panels, glazing and hardware | generate, architecture |
| 7 | [src/engine/roads.js](../src/engine/roads.js) | Builds road marking coverage and paint defaults | generate, editor/controls |
| 8 | [src/engine/plants.js](../src/engine/plants.js) | Rasterizes terrain blades, fallen leaves and upright foliage | generate |
| 9 | [src/engine/glass.js](../src/engine/glass.js) | Builds baked highlights and crack networks | generate, surfaces |
| 10 | [src/engine/fabric.js](../src/engine/fabric.js) | Evaluates cloth motifs, lace, curtains and rug deformation | surfaces |
| 10a | [src/engine/qr.js](../src/engine/qr.js) | Encodes PCB links locally with the uqr encoder | circuit, workers |
| 11 | [src/engine/circuit.js](../src/engine/circuit.js) | Draws board traces, packages, silkscreen and solder pads | mechanical, workers, editor/panel |
| 12 | [src/engine/mechanical.js](../src/engine/mechanical.js) | Samples mechanical parts, openings, relief and surface finishes | generate, workers |
| 13 | [src/engine/electrical.js](../src/engine/electrical.js) | Generates sockets, switches and mounting hardware | engine/generate |
| 14 | [src/engine/surfaces.js](../src/engine/surfaces.js) | Selects repeating cells and evaluates specialized materials | generate, fabric |
| 15 | [src/engine/windows.js](../src/engine/windows.js) | Builds architectural openings, façades, ACs and stained glass | generate, architecture |
| 16 | [src/engine/decals.js](../src/engine/decals.js) | Draws splashes and marker strokes and measures alpha edges | math, generate |
| 17 | [src/engine/layers.js](../src/engine/layers.js) | Samples bare geometry and builds wear and scratch masks | generate, editor/generator |
| 18 | [src/engine/connections.js](../src/engine/connections.js) | Validates embedded materials and samples wrapped placements | engine/generate, engine/validate |
| 19 | [src/engine/generate.js](../src/engine/generate.js) | Combines fields, material samples and layers into pixels and channels | render/workers |
| 20 | [src/engine/maps.js](../src/engine/maps.js) | Resizes and filters fields and derives normals, height and roughness | editor/maps |
| 21 | [src/engine/validate.js](../src/engine/validate.js) | Normalizes generator input and supplies fallback values | definitions, editor/history |
| 22 | [src/editor/state.js](../src/editor/state.js) | Holds shared editor variables and event state | startup, render/pipeline |
| 23 | [src/editor/palette.js](../src/editor/palette.js) | Reads processing options and manages custom swatches and picking | engine/processing |
| 24 | [src/editor/motion.js](../src/editor/motion.js) | Animates disclosures and render feedback | editor/layout, render/pipeline |
| 25 | [src/render/compute.js](../src/render/compute.js) | Tests GPU performance and accuracy for noise, normals, roughness and AO | render/workers, engine/maps, editor/maps |
| 26 | [src/render/interaction.js](../src/render/interaction.js) | Budgets motion previews and reprojects lit placements | preview/controls, editor/connections |
| 27 | [src/render/workers.js](../src/render/workers.js) | Adapts Canvas, serializes generator code and schedules row bands | engine/generate |
| 28 | [src/render/pipeline.js](../src/render/pipeline.js) | Chooses preview dimensions, caches results and resolves full renders | workers, editor/maps |
| 29 | [src/editor/navigation.js](../src/editor/navigation.js) | Routes view changes and active effect shortcuts | editor/effects, editor/layout |
| 30 | [src/export/image.js](../src/export/image.js) | Composes and previews texture and 3D image downloads | render/pipeline, preview/webgl |
| 31 | [src/editor/controls.js](../src/editor/controls.js) | Translates generator edits into regeneration and binds special inputs | render/pipeline |
| 32 | [src/editor/design.js](../src/editor/design.js) | Chooses applicable design parts and coordinates part variation | engine/definitions, editor/controls |
| 33 | [src/editor/panel.js](../src/editor/panel.js) | Edits mechanical regions and moves shared edges | engine/mechanical, editor/design |
| 34 | [src/editor/connections.js](../src/editor/connections.js) | Edits connected surfaces, handles picking and transforms | render/interaction, editor/generator |
| 35 | [src/editor/generator.js](../src/editor/generator.js) | Manages layer controls, masks and generator-specific preview choices | engine/layers, editor/design |
| 36 | [src/editor/maps.js](../src/editor/maps.js) | Captures map input, derives display channels and updates the output | engine/maps, export/maps |
| 37 | [src/export/maps.js](../src/export/maps.js) | Encodes map pixels, packs channels and writes static and [animated ZIP exports](animation-export.md) | editor/maps |
| 38 | [src/export/substance.js](../src/export/substance.js) | Builds linked Designer graphs and requests local publication | export/maps, tools/painter.py |
| 39 | [src/editor/effects.js](../src/editor/effects.js) | Synchronizes effect controls and animates post effects | engine/processing, preview/webgl |
| 40 | [src/preview/geometry.js](../src/preview/geometry.js) | Builds meshes and applies sampled displacement | editor/maps, preview/webgl |
| 41 | [src/preview/lighting.js](../src/preview/lighting.js) | Samples environments and computes mesh shadows and AO | geometry, software |
| 42 | [src/preview/camera.js](../src/preview/camera.js) | Orbits, zooms and snaps the viewport | preview/controls, webgl |
| 43 | [src/preview/webgl.js](../src/preview/webgl.js) | Uploads geometry and textures, draws and runs post passes | geometry, lighting, software |
| 44 | [src/preview/motion.js](../src/preview/motion.js) | Builds and plays temporary water and fan previews in 3D | geometry, render/workers |
| 45 | [src/preview/controls.js](../src/preview/controls.js) | Binds mesh, lighting, relief and scene pin controls | camera, lighting |
| 46 | [src/preview/software.js](../src/preview/software.js) | Clips and rasterizes a CPU fallback with material lighting | webgl, lighting |
| 47 | [src/editor/history.js](../src/editor/history.js) | Captures and restores undoable material edits | editor/state, editor/controls |
| 48 | [src/library/presets.js](../src/library/presets.js) | Defines recipes and window preset variants | engine/definitions, library/browser |
| 49 | [src/library/thumbnails.js](../src/library/thumbnails.js) | Resolves preview assets and renders material thumbnails | presets, browser |
| 50 | [src/library/browser.js](../src/library/browser.js) | Filters the catalog and handles material selection | presets, thumbnails |
| 51 | [src/editor/layout.js](../src/editor/layout.js) | Sizes the preview and manages responsive workspace layout | editor/navigation, workspace |
| 52 | [src/startup.js](../src/startup.js) | Initializes editor bindings and layout | editor/layout, session |
| 53 | [session.js](../session.js) | Saves and restores browser sessions and handles a fresh start | startup, editor/state |
| 54 | [src/editor/project.js](../src/editor/project.js) | Reads and writes portable .crowtex projects | session, workspace |
| 55 | [src/editor/tutorial.js](../src/editor/tutorial.js) | Manages first-visit choices and guided steps | workspace, editor/controls |
| 56 | [workspace.js](../workspace.js) | Connects commands, favorites, recent materials and comparison gestures | editor/project, editor/tutorial |
| 57 | [src/editor/studio.js](../src/editor/studio.js) | Organizes workspace navigation, Quick add and inspector panels | workspace, editor/generator |
| 58 | [src/editor/appearance.js](../src/editor/appearance.js) | Selects the theme and styles the workspace controls | editor/studio |
| 59 | [src/editor/interactions.js](../src/editor/interactions.js) | Adds interactive previews and lighting controls | editor/studio, editor/appearance |
| 60 | [src/editor/studio-tools.js](../src/editor/studio-tools.js) | Handles layer dragging, map previews and folder transitions | editor/interactions, library/browser |

## Development scripts

These run outside the normal editor startup. See the [test commands](testing.md) for how to run them.

- [release.mjs](../release.mjs) checks release metadata and asset versions. [release.test.mjs](../tests/release.test.mjs) tests the release contract. [engine.test.mjs](../tests/engine.test.mjs) exercises the engine in Node.
- [audit-catalog.mjs](../tools/audit-catalog.mjs) drives Chromium and runs [audit-catalog.js](../tools/audit-catalog.js) for the material catalog, [check-browser.js](../tools/check-browser.js) for smoke checks or [check-workspace.js](../tools/check-workspace.js) for editor workflows.
- [bake-previews.mjs](../tools/bake-previews.mjs) produces the catalog artwork read by the thumbnail loader.
