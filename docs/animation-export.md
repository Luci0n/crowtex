# Animated material maps

Select Water, an extractor fan, or a ceiling with fans. In **Texture**, use **Animate** below the map and choose a playback speed. Switching between Texture and 3D reuses prepared frames. **Stop** restores the static image.

**Playback quality** is shared by Texture and 3D. Fast keeps the initial lightweight loop. Auto refines to 320 px on desktop or 224 px on smaller devices. High refines to 512 px or 320 px respectively. Playback never exceeds the texture resolution. The preview stays within these limits for smooth playback even on 1K and 2K projects. Animation exports use the frame size you choose at export.

To spin a fan in a game engine, use **Design > Rotor > Fan parts**. Export **Housing + grille** and **Blades + hub** as separate transparent textures. For a fixed hub, pair **Housing + grille + hub** with **Blades only**. Keep both textures the same size, place the grille in front, and rotate the blades around the center. A dark background behind both parts can represent the duct.

Choose **Export loop** on the texture, **Export animation** in 3D settings, or **Export → Material maps → Format**. Set the frame size, frame count and frame rate independently of the preview speed.

For sprite sheets and PNG sequences, press **3D** to play the selected material channels together. The preview uses an angled floor for water and an upright plane for fans. It combines color, normals, height, roughness, AO, metallic, emission and opacity when selected. Packed maps, IDs, thickness and baked lighting remain separate. The 3D view does not change the files you export.

Select a map thumbnail to inspect it. For sprite sheets, use **Frame** to scrub individual frames and **Grid** to inspect page layout. Empty cells are transparent. GIF and WebP previews apply the selected palette size or quality. Export previews render at up to 320 px per frame, with lower limits for long loops and smaller devices. File sizes are estimates and fine detail may differ at export resolution.

- **Animated GIF** exports one map with 32 to 256 colors per frame, binary transparency and up to 50 fps.
- **Animated WebP** exports one map with adjustable quality and smooth transparency in browsers that support WebP encoding.
- Both image formats support looping forever or playing once. For game engine maps where precision matters, use the PNG options below.

For **Sprite sheets** or **PNG sequence**, choose the output layout and maps. Each map uses the same frame times and page boundaries. The export renders the material at the chosen frame size and excludes viewport lighting and post-processing.

A 24-frame loop played at 12 fps lasts two seconds. The first frame is not repeated at the end. Frame count controls sampling and fps controls playback speed.

## Reading animation.json

1. Compute the zero-based frame index with `floor(seconds * fps) % frameCount`.
2. For each map, find the entry in `files` where `firstFrame <= index < firstFrame + frames`. Load the PNG at `file`. Sequences have one frame per file.
3. Set `i = index - firstFrame`. From the top left, the column is `i % columns` and the row is `floor(i / columns)`. For a bottom-left UV origin, use `rows - 1 - row` instead.
4. For local UVs between zero and one, sample `(uv + vec2(column, row)) / vec2(columns, rows)`. Ignore unused cells at the end of the last page. Sheets have no gutters. Clamp sampling inside each cell or use texture arrays for mipmapped playback.

Select **Lit texture** to bake shading into each frame for an unlit shader. In **Maps → Lit texture**, choose **Custom 2D** or **Use 3D settings**. The latter uses the 3D lights, skybox and material maps. The sky stays outside the exported image. The lighting settings stay fixed throughout the loop.

**Match preview** uses a horizontal plane for the floor preview and an upright plane otherwise. **3D view angle** uses the view direction for shading while keeping the texture square to the camera. A view behind the plane falls back to straight on. **Color only** applies grading and color balance. **All enabled** includes screen effects such as vignette and bloom, which can show seams when tiled.

Import color and lit textures as sRGB and scalar, normal and packed maps as linear data. Check `normalFormat` and `packedChannels` before wiring the material. Preserve 16-bit samples for calibrated height maps. The file entries include bit depth.

Large sheets split across pages to bound working memory. If a single frame consumes the sheet budget, use a sequence, select fewer maps or reduce frame size. The ZIP is assembled in memory, so smaller batches also help on mobile.
