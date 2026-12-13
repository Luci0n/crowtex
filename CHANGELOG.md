# Changelog

## 0.9.0-beta.2 — 2026-12-13

- Added a door generator with 16 presets: panelled timber, planks, flush, steel, glazed, double, arched, Gothic, louvered, garage, roll-up, fire and service doors. The library now contains 310 presets.
- Added 19 door detail controls plus configurable leaf material, head shape, glazing, hardware, hinge side, wall/hardware/glass colors and transparent cutouts. Doors provide relief, roughness, metallic, glass transmission, emission and material-ID data for map export and 3D previews.
- Replaced angular marker handstyle strokes with bundled Permanent Marker glyph outlines, proper letter spacing, smoother curves and restrained ink variation. Lettering works offline and in background rendering workers.
- Preserved door controls and lettering through preset saving and session recovery.
- Completed the approved one-time history squash: Beta 1 is a single baseline commit, with all 51 original commits retained on the archive branch.

Validation includes deterministic rendering and material/cutout checks for all 16 doors at 64, 128 and 256 pixels, marker lettering, preset search/favorites, session recovery, and desktop/mobile browser checks.

## 0.9.0-beta.1 — 2026-12-13

First formal public beta, bringing the earlier development work into one release.

- Hybrid interface with responsive desktop and mobile workspaces.
- Crossfades between completed texture and 3D updates, including rapid successive edits and reduced-motion support.
- 294 built-in material presets, including 49 Creator essentials covering architecture, industrial spaces, interiors, terrain, and foliage.
- Preset search, persistent favorites, category/collection filters, and thumbnails loaded near the visible area.
- Automatic local workspace saving and recovery after refresh or reopening, including imported images, layers, palettes, map settings, preview state, and pinned materials.
- A previous-save fallback and explicit status for storage/recovery failures.
- 16 fixed palettes: the original four plus 12 retro, stylized, and environment color sets.
- Visible version and update checks that save work before loading an available release.

### Validation and limitations

Recovery, storage failure, palette quantization, preset quality, desktop/mobile layout, and export checks were run during development. Browser checks include procedural and imported-image recovery after refresh and reopening.

Workspace recovery and favorites stay in the current browser/device. Imported images recover at the editor's working resolution (up to 2048 pixels on the longest edge). Clearing site storage removes local work; portable presets and texture exports remain available. Undo history starts fresh after recovery.
