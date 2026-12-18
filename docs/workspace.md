# CrowTex workspace

## What should I save?

```mermaid
flowchart TD
    Goal{"What do you want to keep?"}
    Goal -->|Editable work| Project["Save .crowtex"]
    Goal -->|Reusable material settings| Preset["Save a material preset"]
    Goal -->|Finished files| Export["Open Export"]
    Export -->|Flat image| Texture["Texture"]
    Export -->|Lit model image| Render["3D render"]
    Export -->|Channels for a shader| Maps["Material maps"]
```

Choose a project if you need to reopen an imported image and keep editing its layers. Export a texture when you only need the final pixels.

## Portable projects

Choose **More options → Project → Save .crowtex** or press **Ctrl S**. Use **Open** or **Ctrl O** to restore the file. On macOS, use Command in place of Ctrl. Opening replaces the current workspace and updates local autosave. Save a project first if you want to keep both.

A project stores the active source, seed and generator recipe, layer stack and masks, custom palette, processing, map controls, camera, lighting, post effects, and pinned wall and floor buffers. For an imported image it includes the original file when available and a lossless copy of the canvas used for editing. A legacy session that only saved a PNG cannot recover missing original bytes. Embedded originals can include private metadata. Favorites, recent history, undo steps and browser preferences stay local.

The binary format starts with CTEX and a little-endian 32-bit UTF-8 manifest length. The version 1 JSON manifest is followed by wall and floor buffers in albedo, normal, height, roughness, optional auxiliary order, then the optional PNG and original bytes. Each map uses four bytes per pixel. The reader checks lengths, dimensions and versions. The file contains no external image links.

## Editor

On your first visit, choose **Start tutorial** or **Explore on my own**. CrowTex remembers that choice in your browser. To replay it, open **More options → Interactive tutorial** or search for “tutorial”. The tour changes the current project when you select a preset or shuffle colors. Use Skip to keep your settings or Escape to exit.

**Export** opens on Texture, even from the 3D view. Choose **3D render** for a camera image or **Material maps** for a bundle. The image preview reflects the selected format, background, pixel scale and aspect ratio.


- Choose **Make → Design → Simple** for a small set of controls. Advanced restores the full category list.
- Press **Ctrl K** to search commands, surfaces, saved materials and built-in presets. Use arrow keys and Enter to run a command. Tab reaches the star buttons. Escape closes search. Favorites and Recent are local to the browser.
- **Compare → Split** overlays the source and output. Drag the central handle or use the arrow keys, Home and End. **Side by side** restores the two panes.
- Outside text fields, use **Shift C** for comparison, **Shift D** for 3D, **Shift T** for tiling and **Shift R** to reset the camera.
- Whole-material Shuffle starts from a compatible preset with a new seed and color and finish variations. It retains the current layers. Design Shuffle varies the visible part. Simple mode limits this to the displayed controls.

## Reproducing the audit

Start CrowTex on a local server and a dedicated Chromium instance with a local debugging port. Run these commands with Node 22 or newer, adjusting the URL and port as needed.

```sh
node tools/audit-catalog.mjs http://127.0.0.1:5186/ 9234 audit
node tools/audit-catalog.mjs http://127.0.0.1:5186/ 9234 audit --workspace
```

The catalog check uses an isolated browser context and writes a searchable index.html, images and rows.json. Each row includes a 2D swatch, a software-rendered lit 3D thumbnail, normal, AO, roughness, normalized displacement and a 3 × 3 repeat. The numeric checks include both normal axes and a downsampled 256 versus 128 comparison. The boundary ratio is a screening metric. Regular grout, borders and cutouts need visual interpretation. A uniform displacement map can be correct for smooth glass. Range checks cannot judge artistic quality.

The workspace test covers project recovery, truncated files, layers, original bytes, pins, custom colors, camera, keyboard-accessible controls, design shuffles and the raw preview cache. Its final probe reports milliseconds for one WebGL band function including readback, equivalent CPU math, a column lookup, and maximum byte deviation. It does not measure the entire rendering pipeline.

## Connected materials and interactive previews

Open **Layers** and select a placed material. Its thumbnail shows the embedded material with its own settings. Enable **Wrap across tile edges** to continue it across either edge, including corners. Existing placements stay clipped until enabled. The stack holds up to 16 layers. Each active layer adds generation work.

During a drag, CrowTex reuses the background and moves a projected copy of the object. When available, WebGL samples the previous lit view for the visible parts of an opaque placement. Covered areas use the original material color. Shadows and material maps update on release.

Camera and relief changes share a draw per animation frame. Memory and processor hints set the initial preview budget. Sustained slow or fast frames adjust the next gesture's viewport and placement preview limits. The viewport returns to normal after movement stops. These limits do not change project settings or export resolution.

**Height (mm)** moves a placed material up or down by up to 50 mm at the default physical scale. Negative values recess it. **Relief** scales the object's own surface detail independently. Height is baked into the composed map, so a recessed object stays visible and cannot create an undercut.

### GPU acceleration

CrowTex tests WebGL 2 during idle time. It checks four periodic noise fields, normal and roughness generation, and ambient occlusion separately against CPU results. The timing includes transfers. Unsupported, inaccurate or slow passes use the CPU. The 512 px worker preview caches the shared noise by seed. Smaller previews and larger native generations calculate noise directly in workers.

The GPU handles eligible maps up to 2048 px, with a 1024 px memory limit on smaller devices or where memory is unknown. Glass with individual pane tilt uses the CPU normal calculation. Height encoding, physical displacement and mesh edge reductions stay on the CPU. Small rounding differences in the 8-bit maps are possible.

**Contact shadows** controls shading underneath ivy and raised placements. It affects the color and occlusion maps. Set it to zero for unshaded color. Flush paint decals do not cast a shadow.

### Background rendering

At 1K and 2K, CrowTex keeps the preview available while a worker processes the full image, counts colors and builds material maps. For a single 3D object the worker can also prepare displacement and lighting. Changing a material cancels stale work. Export waits for the current full-resolution result. Browsers without worker support use local processing.

## Substance 3D Painter

Choose **Export > Material maps > Format**. The Designer ZIP includes a linked .sbs graph and PNG maps. Extract the whole ZIP before opening the graph in Designer. Keep the maps folder next to the graph. To retain editable seeds, layers and imported images, check **Include .crowtex project** and reopen that file in CrowTex. Share the project only if you intend to share those sources.

On Windows, run `python tools/preview.py` with Node.js on PATH and Adobe Substance 3D Designer installed in its default location. Open http://127.0.0.1:5186/ to enable direct .sbsar publishing. The local publisher sends the maps to your own machine and runs Designer's sbscooker in a temporary folder. The public site and LAN clients can use the Designer ZIP.

Import the .sbsar as a base material in Painter. Match the normal convention to your project. Use Tint mix and Override mix to blend in the chosen color and roughness. Adjust normal, height, metallic and ambient occlusion strength independently. For materials with transparency or glow, enable the corresponding opacity or emissive channel in Painter. The default graph uses baked textures, so choose a suitable resolution before exporting.

### Layer adjustments in Painter

**Separate layer colors and roughness** adds masked controls to a single Substance material. Use **Base material** for the exposed substrate and **Layer 1 - Ivy** (for example) for the leaves and stems. Raise **Tint mix** or **Roughness mix** to apply the corresponding target. Layers are numbered from the bottom up. Hidden and empty masks are skipped.

For individual Painter fill layers, extract the Designer ZIP, import the layer mask PNGs as textures and use them in grayscale mask fills above the material. Masks represent coverage over a baked composite. They do not reconstruct hidden pixels, change growth, or let you remove a layer.
