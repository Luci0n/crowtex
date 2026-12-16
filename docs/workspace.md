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
