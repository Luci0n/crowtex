# Developing CrowTex

[Script connections and responsibilities](scripts.md) Ã‚Â· [Procedural algorithms](algorithms.md)

CrowTex runs as a static site. From the repository root, serve the checkout and open [the local editor](http://127.0.0.1:5186/).

```sh
python -m http.server 5186 --bind 127.0.0.1
```

The runtime needs no install or bundler. The [test guide](testing.md) covers Node and browser checks. For project files, shortcuts and day-to-day use, see [the workspace guide](workspace.md).

## Where to start

| Change | Start here |
| --- | --- |
| Page structure, dialogs, control IDs and script order | [index.html](../index.html) |
| Layout and responsive editor styles | [styles/editor.css](../styles/editor.css), then [workspace.css](../workspace.css) for workspace features and glass surfaces |
| Material defaults, pattern choices and parameter indices | [definitions.js](../src/engine/definitions.js) and [validate.js](../src/engine/validate.js) |
| Shape, color and relief | [generate.js](../src/engine/generate.js) dispatches to [surface routines](../src/engine/surfaces.js), [mechanical parts](../src/engine/mechanical.js), [plants](../src/engine/plants.js), [fabric](../src/engine/fabric.js), [glass](../src/engine/glass.js), [windows](../src/engine/windows.js), [doors](../src/engine/doors.js), [roads](../src/engine/roads.js) and [decals](../src/engine/decals.js) |
| Shared frame, wall and depth calculations | [architecture.js](../src/engine/architecture.js) |
| Layers, masks and marks | [layers.js](../src/engine/layers.js) and [generator.js](../src/editor/generator.js) |
| Make controls, visibility and shuffle | [design.js](../src/editor/design.js), [controls.js](../src/editor/controls.js) and [generator.js](../src/editor/generator.js) |
| Preset recipes, categories and thumbnails | [src/library](../src/library) |
| Quantization, dithering, adjustments and color effects | [processing.js](../src/engine/processing.js) and [effects.js](../src/editor/effects.js) |
| Material channels, map display and packing | [engine/maps.js](../src/engine/maps.js) and [editor/maps.js](../src/editor/maps.js) |
| Preview scheduling, cache and full resolution | [pipeline.js](../src/render/pipeline.js) and [workers.js](../src/render/workers.js) |
| Camera, geometry, lighting, WebGL and software rendering | [src/preview](../src/preview) |
| Image exports, map encoding and ZIP output | [src/export](../src/export) |
| Session recovery, projects and undo | [session.js](../session.js), [project.js](../src/editor/project.js), [history.js](../src/editor/history.js) |
| First visit and interactive guide | [tutorial.js](../src/editor/tutorial.js) |
| Commands, recent materials, comparison and gestures | [workspace.js](../workspace.js) |

## Startup and boundaries

The page starts session recovery while the remaining editor tools load. The first rendered preview is the point where those paths meet.

```mermaid
flowchart TD
    Page["index.html"] --> Core["Engine and material definitions"]
    Core --> UI["Editor, rendering and library scripts"]
    UI --> Boot["startup.js initializes controls"]
    Boot --> Session["session.js starts recovery"]
    Session --> Saved{"Valid local save?"}
    Saved -->|Yes| Restore["Restore project"]
    Saved -->|No| Default["Render default material"]
    Session --> Tools["Project, tutorial and workspace bindings"]
    Restore --> Ready["First preview ready"]
    Default --> Ready
    Tools --> Welcome{"First visit?"}
    Ready --> Welcome
    Welcome -->|Yes| Prompt["Offer the optional tutorial"]
    Welcome -->|No| Edit["Continue editing"]
```

The deferred scripts at the end of the page execute in document order. They share a classic-script scope. A file boundary describes responsibility but does not create a private namespace. Check for duplicate top-level names. Keep helpers local when only one function needs them.

1. The engine defines data and calculations. Engine scripts can load in a Node VM without a DOM. Canvas-based generators use the canvas adapter in the worker file at render time.
2. The editor, render, export, preview and library scripts define state and handlers. Some controls bind during script evaluation. A top-level initializer must follow the definitions it reads.
3. [startup.js](../src/startup.js) initializes the main controls and layout. Session recovery then restores the saved work or renders the default material. The final workspace script binds the remaining tools and checks whether to show the welcome prompt.
4. The inspector listens for `before-panel-change` and `output-drawn` on `editorEvents`. These notifications clear search and update the ambient background without replacing application functions.

## From a control to a file

A generator edit updates `gen` and calls `genChange()`. The render pipeline schedules a preview, reuses cached data where possible, and sends eligible jobs to workers. `makeProcedural` produces RGBA pixels and writes material channels into `makeSurfaceBuffers`. The editor keeps source geometry separate from the processed output so a limited palette does not turn into stepped relief.

Follow the two branches when diagnosing a visual problem. If the colors look right but the relief looks wrong, inspect the source channels and map settings before changing the palette.

```mermaid
flowchart TD
    Recipe["Generator settings and seed"] --> Gen["Procedural generator"]
    Gen -->|RGBA| Source["Resize or crop"]
    Import["Imported image"] --> Source
    Source --> Color["Color processing, palette and FX"]
    Source -->|Before color processing| Capture["Capture map source"]
    Gen -->|Geometry and material channels| Capture
    Color -.->|Final alpha| Capture
    Capture --> Maps["Calculate material maps"]
    Color --> Texture["Texture export"]
    Color --> Model["3D preview"]
    Maps --> Model
    Maps --> Files["Map files or ZIP"]
    Model --> Render["3D render export"]
```

The map engine derives normals, roughness and displacement from the source. The preview combines those channels with camera and lighting settings. Export resolves the requested full size, then displays and downloads the same encoded image. Map bundles have a separate packing and encoding path.

## Preview scheduling

A changed recipe can finish rendering after the next edit arrives. The scheduler checks whether the result still belongs to the current edit before drawing it.

```mermaid
sequenceDiagram
    participant E as Editor
    participant P as Preview pipeline
    participant C as Raw cache
    participant W as Worker pool
    E->>P: Schedule a generator edit
    P->>C: Look up recipe and size
    alt Cache hit
        C-->>P: Reuse pixels and channels
    else Cache miss
        P->>W: Render whole image or row bands
        W-->>P: Return pixels and channels
        opt Still current and within budget
            P->>C: Store raw result
        end
    end
    alt Current edit
        P-->>E: Process and display preview
    else Superseded
        P-->>E: Leave the newer preview intact
    end
```

While dragging a generator slider, incoming events share a timer. A draft can finish during the same drag, but the settled preview must match the current revision. A new drag, material switch or full render invalidates the old draft.

Independent rows can run concurrently through 2048 px. Enabled layers and generators that require a whole image stay on one worker. Large renders use at most six workers, or two on devices reporting 4 GB of memory or less. Grass workers retain one preview strip of blade and lighting data for recoloring. Changing the seed, pattern, style, wear, detail or strip coordinates replaces that strip.

### Incremental layer previews

Above 512 px, a settled preview queues a full-resolution render after 850 ms of inactivity. Active slider drags defer the upgrade. New edits cancel the running worker bands. Export and Render now share an in-flight upgrade.

A dedicated worker keeps separate 256 and 512 px snapshots for 30 seconds after its last use. Each size retains one bare recipe and at most one intermediate result below the edited layer. Changing a lower layer replays from the bare snapshot and moves the checkpoint. Reordering, visibility and masks are part of the ordered layer keys. The first layered render and changes to the base recipe require a fresh pass.

The snapshots store unrounded channels and physical depth. Opacity changes can alter the height range of the whole stack, so the compositor normalizes depth again on every edit. The two sizes together use up to 57.5 MiB for pixel data, plus fixed channels and masks. Only the final buffers transfer to the UI. Full exports and thumbnails bypass these snapshots.

This shows one worker-backed request. A draft and a larger preview use separate cache entries. See [the scheduler](../src/render/pipeline.js) for fallback rendering and [the worker pool](../src/render/workers.js) for row splitting.

## Changing a material safely

1. Keep existing surface IDs and detail indices stable. Append new parameters and add validation and defaults for old projects.
2. Change the material routine and its controls together. Check which controls remain meaningful for each layout. Exercise Shuffle and Reset.
3. Workers run a generated script. Register new dependencies in `generatorSource()` under data, helpers or kernels. Functions serialized there cannot capture page state. Use global image coordinates and local output offsets for row bands. Whole-image algorithms must opt out of band splitting.
4. Add a focused regression test. Run the browser checks for Canvas, workers and UI changes. Inspect the material in 2D and 3D at preview and export size.
5. If the catalog artwork changed, follow the instructions in [bake-previews.mjs](../tools/bake-previews.mjs). Review generated assets before publishing.

When adding files, include them in the ordered page manifest and deploy the directory tree intact. See [release versioning](../VERSIONING.md) for cache keys and release checks.
