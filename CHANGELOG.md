# Changelog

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
