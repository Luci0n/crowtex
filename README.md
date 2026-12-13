# CrowTex

Free browser-based PSX texture generator and retro material editor by CrowBite.

**[Launch CrowTex](https://luci0n.github.io/crowtex/)**

- Generate and customize seamless materials or convert existing images into retro textures.
- Start from 310 built-in presets, including 49 Creator essentials for architecture, industrial spaces, interiors, terrain and foliage.
- Combine layers, noise, gradients, palettes and dithering.
- Choose from 16 fixed palettes, including handheld, neon, pastel and environment color sets, or make a custom palette.
- Build detailed doors with 16 construction styles, adaptive glazing shapes, hardware, frames and relief. Doors and windows can align to the bottom edge.
- Create graffiti using bundled Permanent Marker lettering, including clean curves and natural brush shapes.
- Generate 30 road marking layouts including lane lines, intersections, crossings, arrows, parking bays and road lettering.
- Preview materials in interactive 3D scenes and first-person mode, with perspective/orthographic projection, clickable axes and snapped rotation.
- Export textures, normal maps, height maps and roughness maps.
- Runs locally in your browser, with no installation required.

Open **Make → Presets** to see presets for the current surface. Choose **Categories** to browse thumbnail folders, including **Creator essentials**. All presets remain editable, including their layers, seed and surface detail.

**Search presets** matches names, materials, patterns and layers within the open folder. Search from **Categories** to look across the library. Star a preset and enable **Favorites** to narrow results. Search and favorites also work in **My presets**. Favorites stay in the current browser. Back up saved presets using **Export JSON**.

CrowTex automatically saves the current workspace in this browser and recovers it after refreshing or reopening the site. This includes generator settings, layers, custom and fixed palettes, processing and map settings, the current preview, imported images at the editor's working resolution, and pinned scene materials. Imported images are stored locally using IndexedDB. The previous save is retained as a recovery fallback.

Check **More options → Session** for save status or to start a new session. Work stays on the current browser/device; clearing site storage removes it. Export presets and textures for portable backups. **More options → Check for updates** shows the installed version and offers a save-before-update action when a newer release is available. The current release can also be opened directly at [CrowTex 0.9.0-beta.16](https://luci0n.github.io/crowtex/?v=0.9.0-beta.16).

CrowTex is a companion to [CrowPSX for Unity](https://luci0n.github.io/crowpsx/).

Marker lettering uses [Permanent Marker by Font Diner](https://github.com/google/fonts/tree/main/apache/permanentmarker), bundled under the Apache 2.0 license. See [font notices](assets/fonts/NOTICE.md).

### Procedural plant references

- Curved secondary veins and finer branches in the foliage and litter textures draw on the vein hierarchy described by Runions et al. [Modeling and Visualization of Leaf Venation Patterns](https://www.algorithmicbotany.org/papers/venation.sig2005.pdf).
- Daisy disc florets use Vogel's golden-angle layout with square-root radial spacing. The wildflower foliage also uses spiral leaf placement around the shoot. [The Algorithmic Beauty of Plants, Chapter 4](https://www.algorithmicbotany.org/papers/abop/abop-ch4.pdf).
